// Voice to text (DEC-24) with ILMU's speech recognition: OpenAI-compatible
// /v1/audio/transcriptions, model ilmu-asr-v4.2. Runtime-agnostic.
import { AiUnavailableError } from './ilmu.ts';

export const ILMU_ASR_URL = 'https://api.ilmu.ai/v1/audio/transcriptions';
export const ILMU_ASR_MODEL = 'ilmu-asr-v4.2';

/** The file name tells the service the format: webm (Chrome), m4a (Safari), ogg, mp3 or wav. */
export function audioFileName(path: string): string {
  const found = /\.([a-z0-9]{2,4})$/i.exec(path)?.[1]?.toLowerCase() ?? 'webm';
  // Phone videos (DEC-26): QuickTime and 3GP are MP4-family files.
  const ext = ['mov', 'm4v', '3gp'].includes(found) ? 'mp4' : found;
  return `voice.${['webm', 'm4a', 'mp4', 'ogg', 'mp3', 'wav', 'aac'].includes(ext) ? ext : 'webm'}`;
}

/** A tidy transcript: trimmed, single spaces, first letter capitalised, at most 4000 characters. */
export function cleanTranscript(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const t = raw.replace(/\s+/g, ' ').trim();
  if (!t) return null;
  return (t[0]!.toUpperCase() + t.slice(1)).slice(0, 4000);
}

export async function transcribeAudio(a: {
  apiKey: string;
  audio: Blob;
  fileName: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<string | null> {
  const form = new FormData();
  form.append('model', ILMU_ASR_MODEL);
  form.append('file', a.audio, a.fileName);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), a.timeoutMs ?? 20_000);
  try {
    const res = await (a.fetchImpl ?? fetch)(ILMU_ASR_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: { authorization: `Bearer ${a.apiKey}` },
      body: form,
    });
    if (!res.ok) throw new AiUnavailableError(`asr status ${res.status}`);
    const body = (await res.json()) as { text?: unknown };
    return cleanTranscript(body.text);
  } catch (e) {
    if (e instanceof AiUnavailableError) throw e;
    throw new AiUnavailableError(e instanceof Error ? e.message : 'asr failed');
  } finally {
    clearTimeout(timer);
  }
}
