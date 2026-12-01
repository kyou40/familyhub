// The one call to the AI service (spec H.3): ILMU's OpenAI-compatible endpoint,
// JSON output, temperature 0. Runtime-agnostic; the key comes from the caller.
export const ILMU_URL = 'https://api.ilmu.ai/v1/chat/completions';
export const ILMU_MODEL = 'ilmu-mini-v3.3';

export class AiUnavailableError extends Error {
  constructor(reason: string) {
    super(`AI service unavailable: ${reason}`);
    this.name = 'AiUnavailableError';
  }
}

/** Parses the reply text, or the first {...} block inside it. */
export function extractJson(content: string): unknown {
  try {
    return JSON.parse(content);
  } catch {
    const start = content.indexOf('{');
    const end = content.lastIndexOf('}');
    if (start < 0 || end <= start) throw new AiUnavailableError('reply is not JSON');
    try {
      return JSON.parse(content.slice(start, end + 1));
    } catch {
      throw new AiUnavailableError('reply is not JSON');
    }
  }
}

export async function callIlmuJson(a: {
  apiKey: string;
  system: string;
  user: unknown;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<unknown> {
  const doFetch = a.fetchImpl ?? fetch;
  const messages = [
    { role: 'system', content: a.system },
    { role: 'user', content: JSON.stringify(a.user) },
  ];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), a.timeoutMs ?? 8000);

  const post = (jsonMode: boolean) =>
    doFetch(ILMU_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: { authorization: `Bearer ${a.apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model: ILMU_MODEL,
        temperature: 0,
        ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
        messages,
      }),
    });

  try {
    let res = await post(true);
    if (res.status === 400) {
      const detail = await res.text();
      // Some deployments reject JSON mode; retry once without it.
      if (/response_format/i.test(detail)) res = await post(false);
      else throw new AiUnavailableError('HTTP 400');
    }
    if (!res.ok) throw new AiUnavailableError(`HTTP ${res.status}`);
    const body = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const content = body.choices?.[0]?.message?.content;
    if (typeof content !== 'string') throw new AiUnavailableError('empty reply');
    return extractJson(content);
  } catch (e) {
    if (e instanceof AiUnavailableError) throw e;
    throw new AiUnavailableError(controller.signal.aborted ? 'timeout' : 'network');
  } finally {
    clearTimeout(timer);
  }
}
