import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error -- plain .mjs script without type declarations
import { hostedConfig, parseJsonc } from '../../../scripts/hosted-config.mjs';

describe('hosted-config', () => {
  it('parses JSONC without touching // inside strings', () => {
    const parsed = parseJsonc('{\n  // note\n  "url": "https://a.b/c", /* x */ "list": [1, 2,],\n}');
    expect(parsed).toEqual({ url: 'https://a.b/c', list: [1, 2] });
  });

  it('drops the local-only test_otp map and keeps everything else', () => {
    const config = parseJsonc(readFileSync('supabase/config.jsonc', 'utf8'));
    expect(Object.keys(config.auth.sms.test_otp).length).toBeGreaterThan(0);
    const hosted = hostedConfig(config);
    expect(hosted.auth.sms.test_otp).toBeUndefined();
    expect(config.auth.sms.test_otp).toBeDefined();
    expect(hosted.auth.enable_signup).toBe(false);
    expect(hosted.remotes.production.auth.site_url).toBe('https://kyou40.github.io/familyhub/');
    expect(hosted.remotes.production.auth.sms.twilio.enabled).toBe(false);
  });
});
