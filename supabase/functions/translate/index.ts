// POST /functions/v1/translate {message_id, target} — translate one chat message (DEC-21).
// Only that message's text and the target language go to the AI service; the message
// is read as the caller, so row-level security decides whether they may see it.
import { z } from 'zod';
import { env } from '../_shared/admin.ts';
import { resolveCaller } from '../_shared/caller.ts';
import { corsHeaders, errorResponse, json } from '../_shared/http.ts';
import { LIMITS } from '../_shared/limits.ts';
import { AiUnavailableError, callIlmuJson } from '../_shared/ai/ilmu.ts';
import { fakeIlmu } from '../_shared/ai/fake.ts';
import { TRANSLATE_LANGUAGES, TRANSLATE_SYSTEM } from '../_shared/ai/prompts.ts';

declare const Deno: { env: { get(name: string): string | undefined }; serve: (h: (r: Request) => Promise<Response>) => void };

const Body = z.object({
  message_id: z.string().uuid(),
  target: z.enum(['en', 'ms', 'zh', 'ta']),
});
const Reply = z.object({ text: z.string().trim().min(1).max(4000) });

async function askAi(user: unknown): Promise<unknown> {
  if (Deno.env.get('AI_FAKE') === '1') return fakeIlmu(TRANSLATE_SYSTEM, user);
  return callIlmuJson({ apiKey: env('ILMU_API_KEY'), system: TRANSLATE_SYSTEM, user });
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
  if (!parsed.success) return errorResponse(400, 'validation_error', 'Choose a message and a language.');
  const { message_id, target } = parsed.data;

  const { data: message } = await caller.db
    .from('chat_messages')
    .select('body, voice_text, kind, deleted_at')
    .eq('id', message_id)
    .maybeSingle();
  // A voice message is translated from its transcript (DEC-24).
  const row = message as { body: string | null; voice_text: string | null; kind: string } | null;
  const body = row?.body ?? row?.voice_text ?? null;
  if (!message || !body || (message as { kind: string }).kind !== 'message') {
    return errorResponse(404, 'not_found', 'That message is no longer there.');
  }

  const { data: used, error: usageError } = await caller.admin.rpc('ai_usage_today', {
    p_family: caller.familyId,
    p_user: caller.userId,
    p_kind: 'translate',
    p_tz: caller.timeZone,
  });
  if (usageError) return errorResponse(500, 'internal_error', 'Something went wrong on our side. Please try again.');
  if ((used as number) >= LIMITS.translatePerMemberPerDay) {
    return errorResponse(429, 'rate_limited', 'You have translated 50 messages today. Try again tomorrow.', 'translate_daily');
  }

  try {
    const reply = Reply.safeParse(await askAi({ text: body, target_language: TRANSLATE_LANGUAGES[target] }));
    await caller.admin.from('ai_usage').insert({ family_id: caller.familyId, user_id: caller.userId, kind: 'translate' });
    if (!reply.success) throw new AiUnavailableError('bad translation reply');
    return json(200, { text: reply.data.text, target });
  } catch (e) {
    if (e instanceof AiUnavailableError) {
      return errorResponse(503, 'ai_unavailable', 'Translation is not available right now. Please try again later.');
    }
    throw e;
  }
});
