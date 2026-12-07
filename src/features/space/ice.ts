import { ICE_SERVERS } from './mesh';

export type IceConfig = { iceServers: RTCIceServer[]; relay: boolean };

type Invoke = (name: string, body: unknown) => Promise<unknown>;

/**
 * The network servers for a call (DEC-45), from the space-ice function: STUN plus, when one
 * is set up, a TURN relay for networks where a direct call cannot connect. If the function
 * cannot be reached, the call still tries a direct connection with STUN.
 */
export async function loadIceServers(invoke: Invoke): Promise<IceConfig> {
  try {
    const cfg = (await invoke('space-ice', {})) as Partial<IceConfig> | null;
    if (cfg && Array.isArray(cfg.iceServers) && cfg.iceServers.length > 0) {
      return { iceServers: cfg.iceServers, relay: Boolean(cfg.relay) };
    }
  } catch {
    // Use STUN below.
  }
  return { iceServers: ICE_SERVERS, relay: false };
}
