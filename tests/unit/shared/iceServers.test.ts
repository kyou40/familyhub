import { describe, expect, it, vi } from 'vitest';
import { iceConfig, STUN_SERVERS } from '@shared/iceServers';

const env = (vars: Record<string, string>) => (name: string) => vars[name];

describe('iceConfig (DEC-45: network paths for the family space)', () => {
  it('gives STUN only when no relay is set up', async () => {
    const fetcher = vi.fn();
    expect(await iceConfig(env({}), fetcher)).toEqual({ iceServers: STUN_SERVERS, relay: false });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('adds a TURN relay given as plain settings', async () => {
    const cfg = await iceConfig(
      env({ TURN_URLS: 'turn:turn.example.org:3478, turns:turn.example.org:5349', TURN_USERNAME: 'u', TURN_CREDENTIAL: 'p' }),
      vi.fn(),
    );
    expect(cfg.relay).toBe(true);
    expect(cfg.iceServers).toEqual([
      ...STUN_SERVERS,
      { urls: ['turn:turn.example.org:3478', 'turns:turn.example.org:5349'], username: 'u', credential: 'p' },
    ]);
  });

  it('mints short-lived Cloudflare TURN credentials, leaving out port 53, which browsers block', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          iceServers: [
            { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:53'] },
            {
              urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turn:turn.cloudflare.com:53?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp'],
              username: 'cu',
              credential: 'cp',
            },
          ],
        }),
        { status: 201 },
      ),
    );
    const cfg = await iceConfig(env({ CF_TURN_KEY_ID: 'key1', CF_TURN_KEY_API_TOKEN: 'tok' }), fetcher);
    expect(fetcher).toHaveBeenCalledWith(
      'https://rtc.live.cloudflare.com/v1/turn/keys/key1/credentials/generate-ice-servers',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer tok' }),
        body: JSON.stringify({ ttl: 86400 }),
      }),
    );
    expect(cfg).toEqual({
      relay: true,
      iceServers: [
        { urls: ['stun:stun.cloudflare.com:3478'] },
        {
          urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp'],
          username: 'cu',
          credential: 'cp',
        },
      ],
    });
  });

  it('falls back to STUN when Cloudflare does not answer', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response('nope', { status: 500 }));
    expect(await iceConfig(env({ CF_TURN_KEY_ID: 'k', CF_TURN_KEY_API_TOKEN: 't' }), fetcher)).toEqual({
      iceServers: STUN_SERVERS,
      relay: false,
    });
  });
});
