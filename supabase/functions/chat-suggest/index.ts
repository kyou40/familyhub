// POST /functions/v1/chat-suggest {message_id}, header x-cron-secret.
// Called by the chat insert trigger (pg_net). Waits ~5 s, hands over to a newer
// message for up to 15 s, then checks the latest message with up to 10 earlier
// ones (FR-065 to FR-073). Only validated cards are stored; the AI changes nothing.
import { z } from 'zod';
import { formatInTimeZone } from 'date-fns-tz';
import { adminClient, env } from '../_shared/admin.ts';
import { memberNames, timeZoneOf } from '../_shared/caller.ts';
import { corsHeaders, errorResponse, json, safeEqual } from '../_shared/http.ts';
import { LIMITS } from '../_shared/limits.ts';
import { AiUnavailableError, callIlmuJson } from '../_shared/ai/ilmu.ts';
import { fakeIlmu } from '../_shared/ai/fake.ts';
import { CHAT_SUGGEST_SYSTEM, upcomingDays } from '../_shared/ai/prompts.ts';
import { validatePlaceSuggestions, validateSuggestions } from '../_shared/ai/schemas.ts';
import { asksAi, dedupeKey, isSkippableMessage, normaliseTitle, planCards } from '../_shared/ai/normalise.ts';
import { shouldHandOver } from '../_shared/ai/handover.ts';
import { placeCardFromText } from '../_shared/mapLink.ts';
import {
  asksWhereabouts,
  fallbackLocationRequests,
  mergeRequests,
  validateLocationRequests,
} from '../_shared/ai/location.ts';

declare const Deno: { env: { get(name: string): string | undefined }; serve: (h: (r: Request) => Promise<Response>) => void };

// edited: the author changed the words (DEC-56); only that message is checked again.
const Body = z.object({ message_id: z.string().uuid(), edited: z.boolean().optional() });
type Msg = { id: string; author_id: string | null; body: string | null; created_at: string; mentions?: string[] | null; voice_text?: string | null };
/** Typed text (or a caption) and the words of a voice note or video (DEC-24, DEC-26). */
const textOf = (m: Msg) => [m.body, m.voice_text].filter(Boolean).join(' — ') || null;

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

  // Unchecked, live messages, oldest first; after an edit (DEC-56), only the edited one.
  const edited = parsed.data.edited === true;
  let uncheckedQuery = admin
    .from('chat_messages')
    .select('id, author_id, body, created_at, mentions, voice_text')
    .eq('family_id', familyId)
    .eq('kind', 'message')
    .eq('ai', false)
    .is('deleted_at', null);
  uncheckedQuery = edited
    ? uncheckedQuery.eq('id', msg.id).gt('created_at', enabledSince)
    : uncheckedQuery.gt('created_at', checkedUntil);
  const { data: uncheckedRows } = await uncheckedQuery.order('created_at', { ascending: true });
  const unchecked = (uncheckedRows ?? []) as Msg[];
  const latest = unchecked[unchecked.length - 1];
  if (!latest) return done(0, 'nothing_new');

  if (
    !edited &&
    shouldHandOver({
      thisCreatedAt: msg.created_at as string,
      latestCreatedAt: latest.created_at,
      firstUncheckedCreatedAt: unchecked[0]!.created_at,
      now: new Date().toISOString(),
    })
  ) {
    return done(0, 'handed_over');
  }

  // An edit checks an older message again; the family's check mark stays where it is.
  const markChecked = async () => {
    if (!edited) await admin.from('families').update({ ai_checked_until: latest.created_at }).eq('id', familyId);
  };

  // DEC-54: a Google Maps link always gets a place card, read from the link (its name and
  // address), whatever the AI makes of it, unless the family already saved that place.
  const linkSources = new Set<string>();
  let linked = 0;
  const linkCards: { m: Msg; card: NonNullable<Awaited<ReturnType<typeof placeCardFromText>>> }[] = [];
  for (const m of unchecked) {
    if (asksAi(textOf(m))) continue;
    const card = await placeCardFromText(textOf(m) ?? '', (u, init) => fetch(u, init));
    if (card) {
      linkCards.push({ m, card });
      linkSources.add(m.id);
    }
  }
  if (linkCards.length > 0) {
    const { data: saved } = await admin.from('family_places').select('name').eq('family_id', familyId);
    const known = new Set(((saved ?? []) as { name: string }[]).map((p) => normaliseTitle(p.name)));
    const rows = linkCards
      .filter(({ card }) => !known.has(normaliseTitle(card.title)))
      .map(({ m, card }) => ({
        family_id: familyId,
        source_message_id: m.id,
        kind: 'place',
        title: card.title,
        details: { address: card.address ?? card.link, icon: 'pin', link: card.link },
        dedupe_key: `place|${normaliseTitle(card.title)}`,
      }));
    if (rows.length > 0) {
      const { data: placed, error: linkError } = await admin
        .from('ai_suggestions')
        .upsert(rows, { onConflict: 'family_id,dedupe_key', ignoreDuplicates: true })
        .select('id');
      if (linkError) console.error('chat-suggest: link place insert failed', linkError.message);
      linked = placed?.length ?? 0;
    }
  }

  // Requests to @AI are answered by ai-reply; with nothing else new there is nothing to check.
  if (unchecked.every((m) => isSkippableMessage(textOf(m)) || asksAi(textOf(m)))) {
    await markChecked();
    return done(linked, 'skippable');
  }

  // "Tomorrow" and "at 7" mean the sender's own day and clock (review M2).
  const tz = await timeZoneOf(admin, latest.author_id);
  const { data: used } = await admin.rpc('ai_usage_today', {
    p_family: familyId,
    p_user: null,
    p_kind: 'chat_check',
    p_tz: tz,
  });
  if ((used as number) >= LIMITS.aiChecksPerFamilyPerDay) return done(linked, 'daily_cap');

  const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
  const { count: lastHour } = await admin
    .from('ai_suggestions')
    .select('id', { count: 'exact', head: true })
    .eq('family_id', familyId)
    .gte('created_at', hourAgo);
  const room = Math.max(0, Math.min(LIMITS.cardsPerCheck, LIMITS.cardsPerFamilyPerHour - (lastHour ?? 0)));
  // DEC-22: a member asking where someone is always gets through; only event and
  // reminder cards count against the hourly limit.
  const asksWhere = unchecked.some((m) => (m.mentions?.length ?? 0) > 0 && asksWhereabouts(textOf(m) ?? ''));
  if (room <= 0 && !asksWhere) return done(linked, 'hourly_cap');

  // The latest message plus up to 10 earlier ones (FR-066, FR-067: nothing else is sent).
  const { data: contextRows } = await admin
    .from('chat_messages')
    .select('id, author_id, body, created_at, mentions, voice_text')
    .eq('family_id', familyId)
    .eq('kind', 'message')
    .eq('ai', false) // FamilyHub AI's own answers are never a source of cards (DEC-25)
    .is('deleted_at', null)
    .lte('created_at', latest.created_at)
    .gt('created_at', enabledSince)
    .order('created_at', { ascending: false })
    .limit(LIMITS.aiContextMessages + 1);
  const context = ((contextRows ?? []) as Msg[]).reverse();
  // Messages after the last check are new; earlier ones are context only.
  const firstNewAt = edited
    ? context.findIndex((m) => m.id === latest.id)
    : context.findIndex((m) => m.created_at > checkedUntil);
  const firstNew = firstNewAt < 0 ? context.length - 1 : firstNewAt;
  const { byName, byId } = await memberNames(admin, familyId);
  const now = new Date();
  const today = formatInTimeZone(now, tz, 'yyyy-MM-dd');

  await admin.from('ai_usage').insert({ family_id: familyId, user_id: null, kind: 'chat_check' });
  let reply: unknown;
  try {
    reply = await askAi({
      today,
      weekday: formatInTimeZone(now, tz, 'EEEE'),
      time_zone: tz,
      days: upcomingDays(today),
      members: Object.keys(byName),
      messages: context.map((m, index) => ({
        index,
        from: (m.author_id && byId[m.author_id]) || 'Former member',
        text: textOf(m) ?? '',
        mentions: (m.mentions ?? []).map((id) => byId[id]).filter(Boolean),
        ...(asksAi(textOf(m)) ? { to_assistant: true } : {}),
        new: index >= firstNew,
      })),
    });
  } catch (e) {
    // FR-076: the chat works normally; the next message will try again.
    if (!(e instanceof AiUnavailableError)) console.error('chat-suggest: unexpected', e);
    return done(linked, 'ai_unavailable');
  }
  await markChecked();

  // DEC-22: location requests, from the AI or, if it missed one, from an @mention.
  const locationCtx = {
    memberFirstNames: byName,
    messages: context.map((m) => ({
      text: textOf(m) ?? '',
      from: (m.author_id && byId[m.author_id]) || null,
      mentions: (m.mentions ?? []).map((id) => byId[id]).filter((n): n is string => Boolean(n)),
    })),
    firstNew,
  };
  const asks = mergeRequests(validateLocationRequests(reply, locationCtx), fallbackLocationRequests(locationCtx));
  let asked = linked;
  if (asks.length > 0) {
    const askRows = asks.map((a) => {
      const source = context[a.source]!;
      const askerId = source.author_id;
      const asker = (askerId && byId[askerId]) || 'Someone';
      return {
        family_id: familyId,
        source_message_id: source.id,
        kind: 'location_request',
        title: `Share your location with ${asker}?`,
        details: { person: a.person, person_id: byName[a.person], asker, asker_id: askerId },
        dedupe_key: `loc:${source.id}:${byName[a.person]}`,
      };
    });
    const { data: askInserted, error: askError } = await admin
      .from('ai_suggestions')
      .upsert(askRows, { onConflict: 'family_id,dedupe_key', ignoreDuplicates: true })
      .select('id');
    if (askError) console.error('chat-suggest: location request insert failed', askError.message);
    asked = askInserted?.length ?? 0;
  }
  // DEC-26: a recommended place with its address, unless the family already saved it.
  // A message with a Google Maps link already has its card (DEC-54).
  const placeIdeas = validatePlaceSuggestions(reply, { messageTexts: context.map((m) => textOf(m) ?? ''), firstNew }).filter(
    (p) => !linkSources.has(context[p.source]!.id),
  );
  if (placeIdeas.length > 0) {
    const { data: saved } = await admin.from('family_places').select('name').eq('family_id', familyId);
    const known = new Set(((saved ?? []) as { name: string }[]).map((p) => normaliseTitle(p.name)));
    const rows = placeIdeas
      .filter((p) => !known.has(normaliseTitle(p.title)))
      .map((p) => ({
        family_id: familyId,
        source_message_id: context[p.source]!.id,
        kind: 'place',
        title: p.title,
        details: { address: p.address, icon: p.icon },
        dedupe_key: `place|${normaliseTitle(p.title)}`,
      }));
    if (rows.length > 0) {
      const { data: placed, error: placeError } = await admin
        .from('ai_suggestions')
        .upsert(rows, { onConflict: 'family_id,dedupe_key', ignoreDuplicates: true })
        .select('id');
      if (placeError) console.error('chat-suggest: place insert failed', placeError.message);
      asked += placed?.length ?? 0;
    }
  }
  if (room <= 0) return done(asked);

  const suggestions = validateSuggestions(reply, {
    today,
    tz,
    memberFirstNames: byName,
    messageCount: context.length,
    messageTexts: context.map((m) => textOf(m) ?? ''),
    firstNew,
  }).filter((s) => s.kind === 'reminder' || s.date !== null);
  // The reason is kept with pg_net's response, so a missing card can be explained.
  if (suggestions.length === 0) return done(asked, 'no_suggestion');

  // FR-073: no repeats, nothing already on the calendar. DEC-60: only reminders set up
  // during this conversation (since its first message) count as already done.
  const conversationStart = context[0]!.created_at;
  const [{ data: keys }, { data: events }, reminders] = await Promise.all([
    admin.from('ai_suggestions').select('id, dedupe_key, status, source_message_id').eq('family_id', familyId),
    admin.from('events').select('title, all_day, start_date, starts_at').eq('family_id', familyId),
    admin.from('reminders').select('title').eq('family_id', familyId).gte('created_at', conversationStart),
  ]);
  const onCalendar = new Set(
    ((events ?? []) as { title: string; all_day: boolean; start_date: string | null; starts_at: string | null }[]).map(
      (e) =>
        `${normaliseTitle(e.title)}|${e.all_day ? e.start_date : formatInTimeZone(new Date(e.starts_at!), tz, 'yyyy-MM-dd')}`,
    ),
  );
  const recentReminders = new Set(
    ((reminders.error ? [] : reminders.data) as { title: string }[]).map((r) => normaliseTitle(r.title)),
  );

  // FR-073, DEC-60: a still-open duplicate moves under the new message instead; a card the
  // family answered earlier in this conversation is not repeated, but an older one is.
  const candidates = suggestions
    .filter((s) => !(s.kind === 'event' && onCalendar.has(`${normaliseTitle(s.title)}|${s.date}`)))
    .filter((s) => !(s.kind === 'reminder' && recentReminders.has(normaliseTitle(s.title))))
    .map((s) => ({ s, base: dedupeKey(s.kind, s.title, s.date), sourceMessageId: context[s.source]!.id }));
  const existing = (
    (keys ?? []) as { id: string; dedupe_key: string; status: 'open' | 'accepted' | 'dismissed'; source_message_id: string | null }[]
  ).map((k) => ({ id: k.id, key: k.dedupe_key, status: k.status, sourceMessageId: k.source_message_id }));
  const plan = planCards(candidates, existing, new Set(context.map((m) => m.id)), room);
  for (const m of plan.move) {
    await admin.from('ai_suggestions').update({ source_message_id: m.sourceMessageId }).eq('id', m.id).eq('status', 'open');
  }
  const rows = plan.insert.map(({ s, key, sourceMessageId }) => ({
    family_id: familyId,
    source_message_id: sourceMessageId,
    kind: s.kind,
    title: s.title,
    details: { date: s.date, time: s.time, person: s.person, person_id: s.person ? byName[s.person] ?? null : null },
    dedupe_key: key,
  }));
  if (rows.length === 0) return done(asked, plan.move.length ? 'moved' : undefined);

  const { data: inserted, error } = await admin
    .from('ai_suggestions')
    .upsert(rows, { onConflict: 'family_id,dedupe_key', ignoreDuplicates: true })
    .select('id');
  if (error) {
    console.error('chat-suggest: insert failed', error.message);
    return done(0, 'insert_failed');
  }
  return done(asked + (inserted?.length ?? 0));
});
