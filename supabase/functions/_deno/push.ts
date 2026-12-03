// Deno-only helpers shared by Edge Functions (not type-checked with the web app).
// Web Push sender (Deno only: the library is a jsr package). VAPID keys come from the
// VAPID_KEYS_JSON secret ({publicKey, privateKey} as JWK) and VAPID_SUBJECT.
import * as webpush from 'webpush';

export type Subscription = { id: string; endpoint: string; p256dh: string; auth: string };
export type PushResult = { ok: true } | { ok: false; gone: boolean; retry: boolean; error: string };

let server: Promise<webpush.ApplicationServer> | null = null;

export function pushConfigured(env: (name: string) => string | undefined): boolean {
  return Boolean(env('VAPID_KEYS_JSON') && env('VAPID_SUBJECT'));
}

function appServer(keysJson: string, subject: string) {
  server ??= webpush
    .importVapidKeys(JSON.parse(keysJson) as webpush.ExportedVapidKeys)
    .then((vapidKeys) => webpush.ApplicationServer.new({ contactInformation: subject, vapidKeys }));
  return server;
}

export async function sendWebPush(
  sub: Subscription,
  payload: unknown,
  vapid: { keysJson: string; subject: string },
): Promise<PushResult> {
  try {
    const as = await appServer(vapid.keysJson, vapid.subject);
    const subscriber = as.subscribe({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } });
    await subscriber.pushTextMessage(JSON.stringify(payload), { ttl: 3600, urgency: webpush.Urgency.High });
    return { ok: true };
  } catch (e) {
    if (e instanceof webpush.PushMessageError) {
      const status = e.response.status;
      // 404 and 410: the browser dropped the subscription. 429 and 5xx: try again later.
      return {
        ok: false,
        gone: status === 404 || status === 410,
        retry: status === 429 || status >= 500,
        error: `HTTP ${status}`,
      };
    }
    return { ok: false, gone: false, retry: true, error: String(e).slice(0, 200) };
  }
}
