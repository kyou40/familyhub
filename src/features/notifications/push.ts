// Web Push on this device (FR-091, FR-096). Opt-in only; asked after a meaningful action.
import { supabase } from '@/lib/supabase';
import { rpc, unwrap } from '@/lib/rpc';

export type PushSupport = 'supported' | 'ios_needs_install' | 'unsupported';

const isIos = () => /iPhone|iPad|iPod/i.test(navigator.userAgent);
const standalone = () =>
  typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches;

export function pushSupport(): PushSupport {
  // iOS only allows Web Push for apps added to the Home Screen.
  if (isIos() && !standalone()) return 'ios_needs_install';
  return 'serviceWorker' in navigator && navigator.serviceWorker && 'PushManager' in window && window.PushManager
    ? 'supported'
    : 'unsupported';
}

function keyBytes(base64url: string): Uint8Array {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (pushSupport() !== 'supported') return null;
  return (await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL)) ?? null;
}

export async function currentEndpoint(): Promise<string | null> {
  const reg = await registration();
  return (await reg?.pushManager.getSubscription())?.endpoint ?? null;
}

export async function enablePush(label: string): Promise<'enabled' | 'denied' | 'unsupported' | 'ios_needs_install'> {
  const support = pushSupport();
  if (support !== 'supported') return support;
  const key = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;
  if (!key) return 'unsupported';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return 'denied';
  const reg = (await registration()) ?? (await navigator.serviceWorker.ready);
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) }));
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  await rpc<void>('register_push', {
    p_endpoint: json.endpoint,
    p_p256dh: json.keys.p256dh,
    p_auth: json.keys.auth,
    p_label: label.slice(0, 60),
    p_kind: deviceKind(),
  });
  return 'enabled';
}

/** Removes a device; when it is this one, the browser subscription goes too. */
export async function removeDevice(endpoint: string): Promise<void> {
  if (endpoint === (await currentEndpoint())) {
    await (await (await registration())?.pushManager.getSubscription())?.unsubscribe();
  }
  unwrap(await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint));
}

export type DeviceKind = 'phone' | 'tablet' | 'computer';

/** What this device is (DEC-32), so the family sees a phone or a laptop icon. */
export function deviceKind(ua = navigator.userAgent, touchPoints = navigator.maxTouchPoints ?? 0): DeviceKind {
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)) return 'tablet';
  if (/iPhone|iPod/.test(ua) || (/Android/.test(ua) && /Mobile/.test(ua))) return 'phone';
  if (/Android|Tablet/.test(ua)) return 'tablet';
  return 'computer';
}

export function deviceLabel(): string {
  const ua = navigator.userAgent;
  const os = /iPhone|iPad/.test(ua) ? 'iPhone or iPad' : /Android/.test(ua) ? 'Android' : /CrOS/.test(ua) ? 'Chromebook' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'This device';
  const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  return `${browser} on ${os}`;
}

export const PUSH_OFFER_KEY = 'fh.pushOffer';
