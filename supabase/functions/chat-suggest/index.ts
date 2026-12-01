// POST /functions/v1/chat-suggest {message_id}, header x-cron-secret.
// Called by the chat insert trigger (pg_net). Waits ~5 s, hands over to a newer
// message for up to 15 s, then checks the latest message with up to 10 earlier
// ones (FR-065 to FR-073). Only validated cards are stored; the AI changes nothing.
import { z } from 'zod';
import { formatInTimeZone } from 'date-fns-tz';
import { adminClient, env } from '../_shared/admin.ts';
import { memberNames } from '../_shared/caller.ts';
import { corsHeaders, errorResponse, json, safeEqual } from '../_shared/http.ts';
import { LIMITS } from '../_shared/limits.ts';
import { AiUnavailableError, callIlmuJson } from '../_shared/ai/ilmu.ts';
import { fakeIlmu } from '../_shared/ai/fake.ts';
import { CHAT_SUGGEST_SYSTEM, upcomingDays } from '../_shared/ai/prompts.ts';
import { validateSuggestions } from '../_shared/ai/schemas.ts';
import { dedupeKey, isSkippableMessage, normaliseTitle } from '../_shared/ai/normalise.ts';
import { shouldHandOver } from '../_shared/ai/handover.ts';

declare const Deno: { env: { get(name: string): string | undefined }; serve: (h: (r: Request) => Promise<Response>) => void };

const FAMILY_TZ = 'Asia/Kuala_Lumpur';
const Body = z.object({ message_id: z.string().uuid() });
type Msg = { id: string; author_id: string | null; body: string | null; created_at: string };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const done = (cards: number, why?: string) => json(200, { cards, ...(why ? { skipped: why } : {}) });

async function askAi(user: unknown): Promise<unknown> {
  if (Deno.env.get('AI_FAKE') === '1') return fakeIlmu(CHAT_SUGGEST_SYSTEM, user);
  return callIlmuJson({ apiKey: env('ILMU_API_KEY'), system: CHAT_SUGGEST_SYSTEM, user });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (!safeEqual(req.headers.get('x-cron-secret') ?? '', env('CRON_SECRET'))) {
    return errorResponse(401, 'unauthenticated', 'Not allowed.');
  }
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return errorResponse(400, 'validation_error', 'message_id is required.');

  await sleep(LIMITS.aiDebounceMs);
  const admin = adminClient();

  const { data: msg } = await admin
    .from('chat_messages')
    .select('id, family_id, kind, deleted_at, created_at')
    .eq('id', parsed.data.message_id)
    .maybeSingle();
  if (!msg || msg.kind !== 'message') return done(0, 'not_a_message');
  if (msg.deleted_at) return done(0, 'deleted');
  const familyId = msg.family_id as string;

  const { data: family } = await admin
    .from('families')
    .select('ai_suggestions_enabled, ai_checked_until, ai_enabled_since')
    .eq('id', familyId)
    .maybeSingle();
  if (!family?.ai_suggestions_enabled) return done(0, 'switched_off');
  // FR-075: nothing written while the switch was off is ever sent.
  const enabledSince = family.ai_enabled_since as string;
  const lastChecked = (family.ai_checked_until as string | null) ?? enabledSince;
  const checkedUntil = lastChecked > enabledSince ? lastChecked : enabledSince;

  // Unchecked, live messages, oldest first.
  const { data: uncheckedRows } = await admin
    .from('chat_messages')
    .select('id, author_id, body, created_at')
    .eq('family_id', familyId)
    .eq('kind', 'message')
    .is('deleted_at', null)
    .gt('created_at', checkedUntil)
    .order('created_at', { ascending: true });
  const unchecked = (uncheckedRows ?? []) as Msg[];
  const latest = unchecked[unchecked.length - 1];
  if (!latest) return done(0, 'nothing_new');

  if (
    shouldHandOver({
      thisCreatedAt: msg.created_at as string,
      latestCreatedAt: latest.created_at,
      firstUncheckedCreatedAt: unchecked[0]!.created_at,
      now: new Date().toISOString(),
    })
  ) {
    return done(0, 'handed_over');
  }

  const markChecked = () =>
    admin.from('families').update({ ai_checked_until: latest.created_at }).eq('id', familyId);

  if (unchecked.every((m) => isSkippableMessage(m.body))) {
    await markChecked();
    return done(0, 'skippable');
  }

  const { data: used } = await admin.rpc('ai_usage_today', {
    p_family: familyId,
    p_user: null,
    p_kind: 'chat_check',
    p_tz: FAMILY_TZ,
  });
  if ((used as number) >= LIMITS.aiChecksPerFamilyPerDay) return done(0, 'daily_cap');

  const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
  const { count: lastHour } = await admin
    .from('ai_suggestions')
    .select('id', { count: 'exact', head: true })
    .eq('family_id', familyId)
    .gte('created_at', hourAgo);
  const room = Math.min(LIMITS.cardsPerCheck, LIMITS.cardsPerFamilyPerHour - (lastHour ?? 0));
  if (room <= 0) return done(0, 'hourly_cap');

  // The latest message plus up to 10 earlier ones (FR-066, FR-067: nothing else is sent).
  const { data: contextRows } = await admin
    .from('chat_messages')
    .select('id, author_id, body, created_at')
    .eq('family_id', familyId)
    .eq('kind', 'message')
    .is('deleted_at', null)
    .lte('created_at', latest.created_at)
    .gt('created_at', enabledSince)
    .order('created_at', { ascending: false })
    .limit(LIMITS.aiContextMessages + 1);
  const context = ((contextRows ?? []) as Msg[]).reverse();
  const { byName, byId } = await memberNames(admin, familyId);
  const now = new Date();
  const today = formatInTimeZone(now, FAMILY_TZ, 'yyyy-MM-dd');

  await admin.from('ai_usage').insert({ family_id: familyId, user_id: null, kind: 'chat_check' });
  let reply: unknown;
  try {
    reply = await askAi({
      today,
      weekday: formatInTimeZone(now, FAMILY_TZ, 'EEEE'),
      time_zone: FAMILY_TZ,
      days: upcomingDays(today),
      members: Object.keys(byName),
      messages: context.map((m, index) => ({
        index,
        from: (m.author_id && byId[m.author_id]) || 'Former member',
        text: m.body ?? '',
      })),
    });
  } catch (e) {
    // FR-076: the chat works normally; the next message will try again.
    if (!(e instanceof AiUnavailableError)) console.error('chat-suggest: unexpected', e);
    return done(0, 'ai_unavailable');
  }
  await markChecked();

  const suggestions = validateSuggestions(reply, {
    today,
    tz: FAMILY_TZ,
    memberFirstNames: byName,
    messageCount: context.length,
    messageTexts: context.map((m) => m.body ?? ''),
  }).filter((s) => s.kind === 'reminder' || s.date !== null);
  if (suggestions.length === 0) return done(0);

  // FR-073: no repeats, nothing already on the calendar or in open reminders.
  const [{ data: keys }, { data: events }, reminders] = await Promise.all([
    admin.from('ai_suggestions').select('dedupe_key').eq('family_id', familyId),
    admin.from('events').select('title, all_day, start_date, starts_at').eq('family_id', familyId),
    admin.from('reminders').select('title').eq('family_id', familyId),
  ]);
  const usedKeys = new Set(((keys ?? []) as { dedupe_key: string }[]).map((k) => k.dedupe_key));
  const onCalendar = new Set(
    ((events ?? []) as { title: string; all_day: boolean; start_date: string | null; starts_at: string | null }[]).map(
      (e) =>
        `${normaliseTitle(e.title)}|${e.all_day ? e.start_date : formatInTimeZone(new Date(e.starts_at!), FAMILY_TZ, 'yyyy-MM-dd')}`,
    ),
  );
  // The reminders table arrives on Day 5; until then the query fails and nothing is filtered.
  const openReminders = new Set(
    ((reminders.error ? [] : reminders.data) as { title: string }[]).map((r) => normaliseTitle(r.title)),
  );

  const rows = suggestions
    .map((s) => ({ s, key: dedupeKey(s.kind, s.title, s.date) }))
    .filter(({ s, key }) => {
      if (usedKeys.has(key)) return false;
      if (s.kind === 'event' && onCalendar.has(`${normaliseTitle(s.title)}|${s.date}`)) return false;
      if (s.kind === 'reminder' && openReminders.has(normaliseTitle(s.title))) return false;
      return true;
    })
    .slice(0, room)
    .map(({ s, key }) => ({
      family_id: familyId,
      source_message_id: context[s.source]!.id,
      kind: s.kind,
      title: s.title,
      details: { date: s.date, time: s.time, person: s.person, person_id: s.person ? byName[s.person] ?? null : null },
      dedupe_key: key,
    }));
  if (rows.length === 0) return done(0);

  const { data: inserted, error } = await admin
    .from('ai_suggestions')
    .upsert(rows, { onConflict: 'family_id,dedupe_key', ignoreDuplicates: true })
    .select('id');
  if (error) {
    console.error('chat-suggest: insert failed', error.message);
    return done(0, 'insert_failed');
  }
  return done(inserted?.length ?? 0);
});
