// HTTP helpers for Edge Functions. The error body is the I.1 format.

export const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function json(status: number, body: unknown, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders, ...headers },
  });
}

export function errorResponse(
  status: number,
  code: string,
  message: string,
  reason?: string,
  fields?: Record<string, string>,
): Response {
  return json(status, { error: { code, message, reason: reason ?? null, fields: fields ?? null } });
}

/** Constant-time string comparison for secrets. */
export function safeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/**
 * Upper case without spaces or invisible format characters (\p{Cf}: zero-width
 * spaces and joiners, byte-order marks), which copy and paste brings along.
 */
function normaliseCode(s: string): string {
  return s.replace(/[\s\p{Cf}]/gu, '').toUpperCase();
}

/** The owner's registration code, compared like invite codes: case, spaces and invisible characters do not matter. */
export function registrationCodeMatches(input: string, secret: string): boolean {
  const want = normaliseCode(secret);
  return want.length > 0 && safeEqual(normaliseCode(input), want);
}
