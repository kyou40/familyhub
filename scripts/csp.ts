// The content security policy (plan Task 30). GitHub Pages cannot send headers, so it
// is a <meta> tag (DEC-19). Only the Supabase project, Turnstile and OSM tiles are allowed.
export function contentSecurityPolicy(supabaseUrl: string): string {
  const api = new URL(supabaseUrl);
  const ws = `${api.protocol === 'https:' ? 'wss:' : 'ws:'}//${api.host}`;
  return [
    "default-src 'self'",
    "script-src 'self' https://challenges.cloudflare.com",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https://tile.openstreetmap.org",
    // FullCalendar embeds its arrow icons as a data: font.
    "font-src 'self' data:",
    `connect-src 'self' ${api.origin} ${ws}`,
    'frame-src https://challenges.cloudflare.com',
    "worker-src 'self'",
    "manifest-src 'self'",
  ].join('; ');
}
