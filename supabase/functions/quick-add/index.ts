// POST /functions/v1/quick-add {text} — calendar quick-add (FR-061 to FR-064).
// The sentence is data: the AI can only propose events, every field is validated,
// and nothing is saved unless the member taps Add (or turned on Add without asking).
import { z } from 'zod';
import { formatInTimeZone } from 'date-fns-tz';
import { env } from '../_shared/admin.ts';
import { memberNames, resolveCaller } from '../_shared/caller.ts';
import { corsHeaders, errorResponse, json } from '../_shared/http.ts';
import { LIMITS, charLength } from '../_shared/limits.ts';
import { AiUnavailableError, callIlmuJson } from '../_shared/ai/ilmu.ts';
import { fakeIlmu } from '../_shared/ai/fake.ts';
import { QUICK_ADD_SYSTEM, upcomingDays } from '../_shared/ai/prompts.ts';
import { validateDraftEvents, type DraftEvent } from '../_shared/ai/schemas.ts';
import { describeEvent } from '../_shared/ai/describe.ts';
import { draftToPayload } from '../_shared/ai/draft.ts';
import { normaliseTitle } from '../_shared/ai/normalise.ts';

declare const Deno: { env: { get(name: string): string | undefined }; serve: (h: (r: Request) => Promise<Response>) => void };

const Body = z.object({
  text: z
    .string()
    .trim()
    .refine((s) => charLength(s) >= LIMITS.quickAddText.min && charLength(s) <= LIMITS.quickAddText.max),
});

async function askAi(system: string, user: unknown): Promise<unknown> {
  if (Deno.env.get('AI_FAKE') === '1') return fakeIlmu(system, user);
  return callIlmuJson({ apiKey: env('ILMU_API_KEY'), system, user });
}

/** Same normalised title already on that local date (FR-064 hint, not a block). */
async function similarFlags(
  caller: Awaited<ReturnType<typeof resolveCaller>> & { familyId: string },
  events: DraftEvent[],
): Promise<boolean[]> {
  const { data } = await caller.admin
    .from('events')
    .select('title, all_day, start_date, starts_at, time_zone')
    .eq('family_id', caller.familyId);
  const existing = new Set(
    ((data ?? []) as { title: string; all_day: boolean; start_date: string | null; starts_at: string | null }[]).map(
      (e) =>
        `${normaliseTitle(e.title)}|${e.all_day ? e.start_date : formatInTimeZone(new Date(e.starts_at!), caller.timeZone, 'yyyy-MM-dd')}`,
    ),
  );
  return events.map((d) => existing.has(`${normaliseTitle(d.title)}|${d.date}`));
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return errorResponse(405, 'validation_error', 'Use POST.');

  const caller = await resolveCaller(req);
  if (caller instanceof Response) return caller;

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return errorResponse(400, 'validation_error', 'Invalid JSON.');
  }
  const parsed = Body.safeParse(raw);
  if (!parsed.success) {
    return errorResponse(400, 'validation_error', 'Type 1 to 300 characters.', undefined, {
      text: 'Type 1 to 300 characters.',
    });
  }
  const text = parsed.data.text;

  // FR-064: 20 quick-adds per member per local day.
  const { data: used, error: usageError } = await caller.admin.rpc('ai_usage_today', {
    p_family: caller.familyId,
    p_user: caller.userId,
    p_kind: 'quick_add',
    p_tz: caller.timeZone,
  });
  if (usageError) return errorResponse(500, 'internal_error', 'Something went wrong on our side. Please try again.');
  if ((used as number) >= LIMITS.quickAddPerMemberPerDay) {
    return errorResponse(429, 'rate_limited', 'You have used quick-add 20 times today. Try again tomorrow.', 'quick_add_daily');
  }
  await caller.admin.from('ai_usage').insert({ family_id: caller.familyId, user_id: caller.userId, kind: 'quick_add' });

  const { byName, byId } = await memberNames(caller.admin, caller.familyId);
  const now = new Date();
  const today = formatInTimeZone(now, caller.timeZone, 'yyyy-MM-dd');
  let reply: unknown;
  try {
    reply = await askAi(QUICK_ADD_SYSTEM, {
      text,
      today,
      weekday: formatInTimeZone(now, caller.timeZone, 'EEEE'),
      time_zone: caller.timeZone,
      days: upcomingDays(today),
      members: Object.keys(byName),
    });
  } catch (e) {
    if (!(e instanceof AiUnavailableError)) console.error('quick-add: unexpected', e);
    return errorResponse(503, 'ai_unavailable', 'The assistant is not available right now.');
  }

  const result = validateDraftEvents(reply, { today, tz: caller.timeZone, memberFirstNames: byName, text });
  if ('unclear' in result) return json(200, { status: 'unclear', question: result.unclear });
  if ('invalid' in result) return errorResponse(503, 'ai_unavailable', 'The assistant is not available right now.', 'invalid_reply');

  const events = result.ok;
  const summaries = events.map((d) => describeEvent(d, byId));

  if (caller.aiEventsWithoutAsking) {
    const saved = [];
    for (const d of events) {
      const { payload, participantIds } = draftToPayload(d, caller.timeZone);
      const { data, error } = await caller.db.rpc('create_event', {
        p_event: payload,
        p_participant_ids: participantIds,
        p_suggestion_id: null,
      });
      if (error) return errorResponse(400, 'validation_error', 'That event could not be saved.');
      saved.push(data);
    }
    return json(201, { status: 'saved', events: saved, summaries });
  }

  return json(200, { status: 'preview', events, summaries, similar: await similarFlags(caller, events) });
});
