// POST /functions/v1/space-ice — the network servers for a family space call (DEC-45):
// STUN, plus TURN relay credentials when a relay is set up. Members of a family only,
// so the relay cannot be used by anyone else.
import { resolveCaller } from '../_shared/caller.ts';
import { corsHeaders, errorResponse, json } from '../_shared/http.ts';
import { iceConfig } from '../_shared/iceServers.ts';

declare const Deno: {
  serve: (h: (r: Request) => Promise<Response>) => void;
  env: { get(name: string): string | undefined };
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return errorResponse(405, 'validation_error', 'Use POST.');
  const caller = await resolveCaller(req);
  if (caller instanceof Response) return caller;
  const config = await iceConfig((name) => Deno.env.get(name), (url, init) => fetch(url, init));
  return json(200, config, { 'Cache-Control': 'no-store' });
});
