// POST /functions/v1/transcribe {message_id} — voice to text (DEC-24).
// Two callers:
// - the chat trigger (header x-cron-secret) for every new voice or video message while
//   AI suggestions are on; once the words are stored it hands the message to chat-suggest,
//   so the assistant reads voice notes and what is said in videos like typed text
//   (DEC-24, DEC-26). The hand-off happens even when no words were heard, so a video's
//   caption is still read;
// - a member tapping Convert to text (user session), up to 50 a day.
// Only that recording goes to the AI service; the transcript is stored on the message.
import { z } from 'zod';
import { adminClient, env } from '../_shared/admin.ts';
import { resolveCaller } from '../_shared/caller.ts';
import { corsHeaders, errorResponse, json, safeEqual } from '../_shared/http.ts';
import { AiUnavailableError } from '../_shared/ai/ilmu.ts';
import { audioFileName, transcribeAudio } from '../_shared/ai/asr.ts';

declare const Deno: { env: { get(name: string): string | undefined }; serve: (h: (r: Request) => Promise<Response>) => void };
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

const Body = z.object({ message_id: z.string().uuid() });
const MEMBER_PER_DAY = 50;
const FAMILY_AUTO_PER_DAY = 200;
const FAMILY_TZ = 'Asia/Kuala_Lumpur';
/** Larger videos are not sent for their sound; their caption is still read. */
const MAX_ASR_BYTES = 24 * 1024 * 1024;

async function speechToText(audio: Blob, path: string): Promise<string | null> {
  if (Deno.env.get('AI_FAKE') === '1') return 'Voice note (fake transcript)';
  return transcribeAudio({ apiKey: env('ILMU_API_KEY'), audio, fileName: audioFileName(path) });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return errorResponse(405, 'validation_error', 'Use POST.');

  const fromTrigger = safeEqual(req.headers.get('x-cron-secret') ?? '', env('CRON_SECRET'));
  const caller = fromTrigger ? null : await resolveCaller(req);
  if (caller instanceof Response) return caller;

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return errorResponse(400, 'validation_error', 'message_id is required.');
  const admin = adminClient();

  const { data: msg } = await admin
    .from('chat_messages')
    .select('id, family_id, voice_path, video_path, voice_text, deleted_at')
    .eq('id', parsed.data.message_id)
    .maybeSingle();
  const path = (msg?.voice_path ?? msg?.video_path ?? null) as string | null;
  if (!msg || !path || msg.deleted_at) return errorResponse(404, 'not_found', 'That voice message is no longer there.');
  // Members convert voice notes on demand; videos are transcribed only for the assistant.
  if (caller && !msg.voice_path) return errorResponse(404, 'not_found', 'That voice message is no longer there.');
  const bucket = msg.voice_path ? 'chat-voice' : 'chat-video';

  // Hand the words (or just the caption) to the assistant, as the trigger would for text.
  const handOff = async () => {
    if (!fromTrigger) return;
    const next = fetch(`${env('SUPABASE_URL')}/functions/v1/chat-suggest`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-cron-secret': env('CRON_SECRET') },
      body: JSON.stringify({ message_id: msg.id }),
    }).catch((e) => console.error('transcribe: chat-suggest hand-off failed', e));
    if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(next);
    else await next;
  };
  if (caller && caller.familyId !== msg.family_id) {
    return errorResponse(404, 'not_found', 'That voice message is no longer there.');
  }
  if (msg.voice_text) {
    await handOff();
    return json(200, { text: msg.voice_text });
  }

  // Daily limits: per member on demand, per family for automatic transcripts.
  const { data: used } = await admin.rpc('ai_usage_today', {
    p_family: msg.family_id,
    p_user: caller ? caller.userId : null,
    p_kind: 'transcribe',
    p_tz: caller?.timeZone ?? FAMILY_TZ,
  });
  if (caller && (used as number) >= MEMBER_PER_DAY) {
    return errorResponse(429, 'rate_limited', 'You have converted 50 voice messages today. Try again tomorrow.', 'transcribe_daily');
  }
  if (!caller) {
    const { data: fam } = await admin.from('families').select('ai_suggestions_enabled').eq('id', msg.family_id).maybeSingle();
    if (!fam?.ai_suggestions_enabled) return json(200, { skipped: 'switched_off' });
    if ((used as number) >= FAMILY_AUTO_PER_DAY) {
      await handOff();
      return json(200, { skipped: 'daily_cap' });
    }
  }

  const { data: audio, error: dlError } = await admin.storage.from(bucket).download(path);
  if (dlError || !audio) {
    await handOff();
    return errorResponse(404, 'not_found', 'That voice message could not be loaded.');
  }
  if (audio.size > MAX_ASR_BYTES) {
    await handOff();
    return json(200, { skipped: 'too_big' });
  }

  let text: string | null;
  try {
    text = await speechToText(audio, path);
  } catch (e) {
    if (!(e instanceof AiUnavailableError)) console.error('transcribe: unexpected', e);
    await handOff();
    return errorResponse(503, 'ai_unavailable', 'Voice to text is not available right now. Please try again later.');
  } finally {
    await admin.from('ai_usage').insert({ family_id: msg.family_id, user_id: caller?.userId ?? null, kind: 'transcribe' });
  }
  if (!text) {
    await handOff();
    return errorResponse(422, 'validation_error', 'No words were heard in this voice message.', 'no_speech');
  }

  await admin.from('chat_messages').update({ voice_text: text }).eq('id', msg.id).is('deleted_at', null);
  await handOff();
  return json(200, { text });
});
