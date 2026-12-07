import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy } from '../../../scripts/csp';

describe('contentSecurityPolicy (Task 30, DEC-19: delivered as a meta tag)', () => {
  it('is the planned policy for the hosted project, plus data: fonts and Storage media (DEC-21)', () => {
    expect(contentSecurityPolicy('https://abc.supabase.co')).toBe(
      "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; " +
        "img-src 'self' data: blob: https://tile.openstreetmap.org https://abc.supabase.co; media-src 'self' blob: https://abc.supabase.co; " +
        "font-src 'self' data:; connect-src 'self' https://abc.supabase.co wss://abc.supabase.co https://nominatim.openstreetmap.org; " +
        "frame-src https://challenges.cloudflare.com; worker-src 'self' blob:; manifest-src 'self'",
    );
  });
  it('uses ws:// for a local http project', () => {
    expect(contentSecurityPolicy('http://127.0.0.1:54321')).toContain(
      "connect-src 'self' http://127.0.0.1:54321 ws://127.0.0.1:54321 https://nominatim.openstreetmap.org;",
    );
  });
});
