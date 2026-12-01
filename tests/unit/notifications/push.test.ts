import { afterEach, describe, expect, it, vi } from 'vitest';
import { pushSupport } from '@/features/notifications/push';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36';

function setEnv(ua: string, standalone: boolean, push: boolean) {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ua);
  window.matchMedia = vi.fn().mockReturnValue({ matches: standalone }) as unknown as typeof window.matchMedia;
  Object.defineProperty(navigator, 'serviceWorker', { value: push ? {} : undefined, configurable: true });
  Object.defineProperty(window, 'PushManager', { value: push ? function PushManager() {} : undefined, configurable: true });
}

afterEach(() => vi.restoreAllMocks());

describe('pushSupport (FR-091, FR-096)', () => {
  it('an iPhone outside Home Screen mode needs the app installed first', () => {
    setEnv(IPHONE, false, false);
    expect(pushSupport()).toBe('ios_needs_install');
  });
  it('an iPhone app on the Home Screen with push is supported', () => {
    setEnv(IPHONE, true, true);
    expect(pushSupport()).toBe('supported');
  });
  it('Android Chrome is supported; a browser without push is not', () => {
    setEnv(ANDROID, false, true);
    expect(pushSupport()).toBe('supported');
    setEnv(ANDROID, false, false);
    expect(pushSupport()).toBe('unsupported');
  });
});
