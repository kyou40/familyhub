// The content security policy (plan Task 30). GitHub Pages cannot send headers, so it
// is a <meta> tag (DEC-19). Only the Supabase project, Turnstile and OSM tiles are allowed.
export function contentSecurityPolicy(supabaseUrl: string): string {
  const api = new URL(supabaseUrl);
  const ws = `${api.protocol === 'https:' ? 'wss:' : 'ws:'}//${api.host}`;
  return [
    "default-src 'self'",
    "script-src 'self' https://challenges.cloudflare.com",
    "style-src 'self' 'unsafe-inline'",
    // Album photos and voice messages come from Supabase Storage (signed URLs) or blob: previews.
    `img-src 'self' data: blob: https://tile.openstreetmap.org ${api.origin}`,
    `media-src 'self' blob: ${api.origin}`,
    // FullCalendar embeds its arrow icons as a data: font.
    "font-src 'self' data:",
    // Nominatim turns a shared position into a one-line address (DEC-23).
    `connect-src 'self' ${api.origin} ${ws} https://nominatim.openstreetmap.org`,
    'frame-src https://challenges.cloudflare.com',
    // The HEIC converter (DEC-41) runs in a worker it starts from a blob: URL.
    "worker-src 'self' blob:",
    "manifest-src 'self'",
  ].join('; ');
}
