// A place shared from Google Maps (DEC-46): the share text gives the name, the address and
// a link; the link gives the point. Runtime-agnostic: the app reads long links itself, and
// the place-link Edge Function follows short ones (the browser cannot, across origins).

export type ShareText = { name: string | null; address: string | null; url: string | null };
export type MapsPlace = { lat: number | null; lng: number | null; name: string | null };

const GOOGLE_HOST = /^(www\.|maps\.)?google\.(com|com?\.[a-z]{2}|[a-z]{2})$/;

/** Only https links to Google Maps itself; anything else is never fetched. */
export function isMapsUrl(raw: string): boolean {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return false;
  const host = u.hostname.toLowerCase();
  if (host === 'maps.app.goo.gl') return true;
  if (host === 'goo.gl') return u.pathname.startsWith('/maps/');
  if (!GOOGLE_HOST.test(host)) return false;
  return host.startsWith('maps.') || u.pathname === '/maps' || u.pathname.startsWith('/maps/');
}

/** Split what Google Maps shares: name, address, then the link, on lines or joined by "·". */
export function parseShareText(text: string): ShareText {
  const links = text.match(/https?:\/\/\S+/g) ?? [];
  const url = links.find(isMapsUrl) ?? null;
  if (!url) return { name: null, address: null, url: null };
  const words = text
    .replace(/https?:\/\/\S+/g, '\n')
    .split(/\n|\s·\s/)
    .map((l) => l.trim().replace(/^[,·]\s*|\s*[,·]$/g, ''))
    .filter(Boolean);
  return {
    name: words[0]?.slice(0, 60) ?? null,
    address: words.length > 1 ? words.slice(1).join(', ').slice(0, 300) : null,
    url,
  };
}

const onGlobe = (lat: number, lng: number) =>
  Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

/** The place's own point (!3d…!4d…), else the map centre (@lat,lng), else q=lat,lng. */
export function coordsFromMapsUrl(raw: string): { lat: number; lng: number } | null {
  const num = '(-?\\d{1,3}(?:\\.\\d+)?)';
  let s = raw;
  try {
    s = decodeURIComponent(raw);
  } catch {
    /* keep it as it is */
  }
  const tries = [new RegExp(`!3d${num}!4d${num}`), new RegExp(`@${num},${num}`), new RegExp(`[?&](?:q|ll|query)=${num},\\s*${num}(?:&|$)`)];
  for (const re of tries) {
    const m = s.match(re);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      return onGlobe(lat, lng) ? { lat, lng } : null;
    }
  }
  return null;
}

/** The name in /maps/place/<name>/ or in ?q=<name>, when it is words and not a point. */
export function nameFromMapsUrl(raw: string): string | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  const decode = (s: string) => {
    try {
      return decodeURIComponent(s.replace(/\+/g, ' ')).trim();
    } catch {
      return s.trim();
    }
  };
  const place = u.pathname.match(/\/maps\/place\/([^/]+)/);
  const name = place ? decode(place[1]!) : (u.searchParams.get('q') ?? u.searchParams.get('query') ?? '').trim();
  if (!name || /^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/.test(name)) return null;
  return name.slice(0, 60);
}

type FetchFn = (url: string, init: RequestInit) => Promise<Response>;

/** Follow a Google Maps link (a few redirects at most, each still Google Maps) to its place. */
export async function resolveMapsLink(url: string, fetchFn: FetchFn, hops = 4): Promise<MapsPlace | null> {
  let at = url;
  for (let i = 0; ; i++) {
    if (!isMapsUrl(at)) return null;
    const point = coordsFromMapsUrl(at);
    const name = nameFromMapsUrl(at);
    if (point) return { ...point, name };
    if (!new URL(at).hostname.endsWith('goo.gl')) return { lat: null, lng: null, name };
    if (i >= hops) return null;
    const res = await fetchFn(at, { redirect: 'manual', signal: AbortSignal.timeout(8000) });
    await res.body?.cancel();
    const next = res.headers.get('location');
    if (res.status < 300 || res.status >= 400 || !next) return null;
    at = new URL(next, at).toString();
  }
}
