// Network paths for the family space (DEC-45). STUN lets two devices find a direct path;
// a TURN relay carries the call when no direct path exists (most mobile data and many
// routers). The relay is Cloudflare's TURN service (short-lived credentials minted per
// request) or any TURN server given as plain settings. Without either, STUN only.
export type IceServer = { urls: string | string[]; username?: string; credential?: string };
export type IceConfig = { iceServers: IceServer[]; relay: boolean };

export const STUN_SERVERS: IceServer[] = [
  { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] },
];

/** Credentials last a day; a call is joined with fresh ones each time. */
const TTL_SECONDS = 86400;

type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

// Browsers block port 53, and trying it only slows the call down (Cloudflare's advice).
const noPort53 = (s: IceServer): IceServer | null => {
  const urls = (Array.isArray(s.urls) ? s.urls : [s.urls]).filter((u) => !/:53(\?|$)/.test(u));
  return urls.length ? { ...s, urls } : null;
};

export async function iceConfig(env: (name: string) => string | undefined, fetcher: Fetcher): Promise<IceConfig> {
  const keyId = env('CF_TURN_KEY_ID');
  const token = env('CF_TURN_KEY_API_TOKEN');
  if (keyId && token) {
    try {
      const res = await fetcher(
        `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ ttl: TTL_SECONDS }),
        },
      );
      if (res.ok) {
        const body = (await res.json()) as { iceServers?: IceServer[] };
        const servers = (body.iceServers ?? []).map(noPort53).filter((s): s is IceServer => s !== null);
        if (servers.some((s) => s.username)) return { iceServers: servers, relay: true };
      }
    } catch {
      // Fall through to the plain settings or STUN only.
    }
  }
  const urls = (env('TURN_URLS') ?? '').split(',').map((u) => u.trim()).filter(Boolean);
  const username = env('TURN_USERNAME');
  const credential = env('TURN_CREDENTIAL');
  if (urls.length && username && credential) {
    return { iceServers: [...STUN_SERVERS, { urls, username, credential }], relay: true };
  }
  return { iceServers: STUN_SERVERS, relay: false };
}
