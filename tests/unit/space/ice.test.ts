import { loadIceServers } from '@/features/space/ice';
import { ICE_SERVERS } from '@/features/space/mesh';

describe('loadIceServers', () => {
  it('uses the servers the space-ice function gives', async () => {
    const servers = [{ urls: 'turn:relay.example:3478', username: 'u', credential: 'p' }];
    const invoke = vi.fn().mockResolvedValue({ iceServers: servers, relay: true });
    expect(await loadIceServers(invoke)).toEqual({ iceServers: servers, relay: true });
    expect(invoke).toHaveBeenCalledWith('space-ice', {});
  });

  it('still tries a direct call with STUN when the function fails', async () => {
    const invoke = vi.fn().mockRejectedValue(new Error('offline'));
    expect(await loadIceServers(invoke)).toEqual({ iceServers: ICE_SERVERS, relay: false });
  });

  it('ignores an answer without servers', async () => {
    const invoke = vi.fn().mockResolvedValue({ nope: true });
    expect(await loadIceServers(invoke)).toEqual({ iceServers: ICE_SERVERS, relay: false });
  });
});
