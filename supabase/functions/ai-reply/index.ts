// POST /functions/v1/ai-reply {message_id}, header x-cron-secret (DEC-25).
// Called by the chat insert trigger when a message says @AI. Sends the request, the
// message it replies to, the 12 messages before it and the family's plans for the next
// month that everyone in the family can see (DEC-35) to the AI service, then posts the
// answer as a FamilyHub AI message replying to the request. With AI switched off for the
// family, or a daily limit reached, it answers with a fixed sentence and sends nothing.
import { z } from 'zod';
import { formatInTimeZone } from 'date-fns-tz';
import { adminClient, env } from '../_shared/admin.ts';
import { memberNames } from '../_shared/caller.ts';
import { corsHeaders, errorResponse, json, safeEqual } from '../_shared/http.ts';
import { LIMITS } from '../_shared/limits.ts';
import { AiUnavailableError, callIlmuJson } from '../_shared/ai/ilmu.ts';
import { fakeIlmu } from '../_shared/ai/fake.ts';
import { AI_REPLY_SYSTEM } from '../_shared/ai/prompts.ts';
import { aiReplyText, sinceAiOn } from '../_shared/ai/reply.ts';
import { buildAgenda, type AgendaEvent, type AgendaReminder } from '../_shared/ai/agenda.ts';

declare const Deno: { env: { get(name: string): string | undefined }; serve: (h: (r: Request) => Promise<Response>) => void };

const FAMILY_TZ = 'Asia/Kuala_Lumpur';
const CONTEXT = 12;
const AGENDA_DAYS = 31; // DEC-35: @AI sees the family's plans for the next month
const Body = z.object({ message_id: z.string().uuid() });
type Row = {
  id: string;
  family_id: string;
  author_id: string | null;
  ai: boolean;
  body: string | null;
  voice_text: string | null;
  photo_path: string | null;
  loc_label: string | null;
  loc_lat: number | null;
  reply_to_id: string | null;
  deleted_at: string | null;
  created_at: string;
};
const COLS = 'id, family_id, author_id, ai, body, voice_text, photo_path, loc_label, loc_lat, reply_to_id, deleted_at, created_at';

const SWITCHED_OFF =
  'AI is switched off for this family, so I cannot answer. A family admin can switch it on in Settings, AI suggestions.';
const MEMBER_CAP = `You have asked me ${LIMITS.aiRepliesPerMemberPerDay} times today. Please try again tomorrow.`;
const FAMILY_CAP = 'Your family has reached today\'s limit for questions to AI. Please try again tomorrow.';
const UNAVAILABLE = 'Sorry, I cannot answer right now. Please try again in a few minutes.';

/** What a message says, in words the AI can read. */
function textOf(m: Row): string {
  if (m.deleted_at) return '(deleted message)';
  if (m.body) return m.photo_path ? `(photo) ${m.body}` : m.body;
  if (m.voice_text) return `(voice note) ${m.voice_text}`;
  if (m.photo_path) return '(photo)';
  if (m.loc_lat !== null) return `(location) ${m.loc_label ?? ''}`.trim();
  return '(voice note)';
}

async function askAi(user: unknown): Promise<unknown> {
  if (Deno.env.get('AI_FAKE') === '1') return fakeIlmu(AI_REPLY_SYSTEM, user);
  return callIlmuJson({ apiKey: env('ILMU_API_KEY'), system: AI_REPLY_SYSTEM, user, timeoutMs: 20_000 });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (!safeEqual(req.headers.get('x-cron-secret') ?? '', env('CRON_SECRET'))) {
    return errorResponse(401, 'unauthenticated', 'Not allowed.');
  }
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return errorResponse(400, 'validation_error', 'message_id is required.');
  const admin = adminClient();

  const { data: found } = await admin.from('chat_messages').select(COLS).eq('id', parsed.data.message_id).maybeSingle();
  const msg = found as Row | null;
  if (!msg || msg.ai || msg.deleted_at || !msg.author_id) return json(200, { skipped: 'not_a_request' });
  const familyId = msg.family_id;

  const answer = async (body: string) => {
    const { error } = await admin
      .from('chat_messages')
      .insert({ family_id: familyId, kind: 'message', ai: true, body, reply_to_id: msg.id });
    if (error) console.error('ai-reply: insert failed', error.message);
    return json(200, { answered: !error });
  };

  // Answer once per request, even if the trigger fires twice.
  const { count: already } = await admin
    .from('chat_messages')
    .select('id', { count: 'exact', head: true })
    .eq('reply_to_id', msg.id)
    .eq('ai', true);
  if ((already ?? 0) > 0) return json(200, { skipped: 'answered' });

  const { data: family } = await admin
    .from('families')
    .select('ai_suggestions_enabled, ai_enabled_since')
    .eq('id', familyId)
    .maybeSingle();
  if (!family?.ai_suggestions_enabled) return answer(SWITCHED_OFF);

  const usage = (user: string | null) =>
    admin.rpc('ai_usage_today', { p_family: familyId, p_user: user, p_kind: 'reply', p_tz: FAMILY_TZ });
  const [{ data: mine }, { data: family_used }] = await Promise.all([usage(msg.author_id), usage(null)]);
  if ((mine as number) >= LIMITS.aiRepliesPerMemberPerDay) return answer(MEMBER_CAP);
  if ((family_used as number) >= LIMITS.aiRepliesPerFamilyPerDay) return answer(FAMILY_CAP);

  const now = new Date();
  const fromIso = new Date(now.getTime() - 86_400_000).toISOString();
  const yesterday = fromIso.slice(0, 10);
  const [{ data: before }, quotedRow, { byId }, { data: eventRows }, { data: reminderRows }] = await Promise.all([
    admin
      .from('chat_messages')
      .select(COLS)
      .eq('family_id', familyId)
      .eq('kind', 'message')
      .lt('created_at', msg.created_at)
      .order('created_at', { ascending: false })
      .limit(CONTEXT),
    msg.reply_to_id
      ? admin.from('chat_messages').select(COLS).eq('id', msg.reply_to_id).eq('family_id', familyId).maybeSingle()
      : Promise.resolve({ data: null }),
    memberNames(admin, familyId),
    // Events every member can see; repeating ones, and one-off ones not yet over.
    admin
      .from('events')
      .select('title, place, all_day, starts_at, start_date, end_date, repeat, time_zone, everyone, event_participants(user_id)')
      .eq('family_id', familyId)
      .or(`repeat.neq.none,starts_at.gte.${fromIso},start_date.gte.${yesterday},end_date.gte.${yesterday}`)
      .limit(500),
    // Only reminders everyone can see: the answer is posted to the whole family (review I1).
    admin
      .from('reminders')
      .select('title, starts_at, time_zone, repeat_rule, end_date, for_user_id, created_by, alert_user_id, visibility')
      .eq('family_id', familyId)
      .eq('visibility', 'everyone')
      .or(`repeat_rule.not.is.null,starts_at.gte.${fromIso}`)
      .limit(500),
  ]);
  const nameOf = (m: Row) => (m.ai ? 'FamilyHub AI' : (m.author_id && byId[m.author_id]) || 'Former member');
  // FR-075: nothing written while AI was off goes to the AI service (review I2).
  const { recent, quoted } = sinceAiOn({
    recent: ((before ?? []) as Row[]).reverse(),
    quoted: quotedRow.data as Row | null,
    enabledSince: (family.ai_enabled_since as string | null) ?? null,
  });
  const agenda = buildAgenda({
    events: ((eventRows ?? []) as (Omit<AgendaEvent, 'participants'> & { event_participants: { user_id: string }[] })[]).map(
      ({ event_participants, ...e }) => ({ ...e, participants: event_participants.map((p) => p.user_id) }),
    ),
    reminders: (reminderRows ?? []) as AgendaReminder[],
    now,
    tz: FAMILY_TZ,
    days: AGENDA_DAYS,
    names: byId,
  });

  await admin.from('ai_usage').insert({ family_id: familyId, user_id: msg.author_id, kind: 'reply' });
  let reply: unknown;
  try {
    reply = await askAi({
      today: formatInTimeZone(now, FAMILY_TZ, 'yyyy-MM-dd'),
      weekday: formatInTimeZone(now, FAMILY_TZ, 'EEEE'),
      time_zone: FAMILY_TZ,
      from: nameOf(msg),
      request: textOf(msg),
      quoted: quoted ? { from: nameOf(quoted), text: textOf(quoted) } : null,
      recent: recent.map((m) => ({ from: nameOf(m), text: textOf(m) })),
      agenda,
    });
  } catch (e) {
    if (!(e instanceof AiUnavailableError)) console.error('ai-reply: unexpected', e);
    return answer(UNAVAILABLE);
  }
  return answer(aiReplyText(reply) ?? UNAVAILABLE);
});
