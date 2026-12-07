// POST /functions/v1/place-link {url} — where a Google Maps share link points (DEC-46).
// The browser cannot follow maps.app.goo.gl across origins, so a signed-in member's
// link is followed here: only to Google Maps hosts, a few redirects at most, and only
// the redirect headers are read. Nothing is stored.
import { z } from 'zod';
import { resolveCaller } from '../_shared/caller.ts';
import { corsHeaders, errorResponse, json } from '../_shared/http.ts';
import { isMapsUrl, resolveMapsLink } from '../_shared/mapLink.ts';

declare const Deno: { serve: (h: (r: Request) => Promise<Response>) => void };

const Body = z.object({ url: z.string().trim().max(2000).refine(isMapsUrl) });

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
  if (!parsed.success) return errorResponse(400, 'validation_error', 'Paste a link shared from Google Maps.');

  try {
    const place = await resolveMapsLink(parsed.data.url, (u, init) => fetch(u, init));
    if (!place) return errorResponse(404, 'not_found', 'That link did not lead to a place.');
    return json(200, place);
  } catch {
    return errorResponse(502, 'unavailable', 'Google Maps did not answer. Please try again.');
  }
});
