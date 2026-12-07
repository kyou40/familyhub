import { createContext, useContext } from 'react';
import type { SpaceMember } from './mesh';
import type { MediaErrorKey } from './media';

export type SpaceError = { key: MediaErrorKey; device: 'mic' | 'camera' } | null;

export type SpaceValue = {
  /** Everyone in the room, me included once I've joined. */
  members: SpaceMember[];
  /** This join's sid, or null when I'm not in the room. */
  mySid: string | null;
  ready: boolean;
  joining: boolean;
  muted: boolean;
  camera: MediaStreamTrack | null;
  error: SpaceError;
  speaking: ReadonlySet<string>;
  /** Whether a TURN relay is set up, for calls between networks that block direct paths. */
  relay: boolean;
  panelOpen: boolean;
  setPanelOpen: (open: boolean) => void;
  join: () => Promise<void>;
  leave: () => void;
  toggleMute: () => void;
  toggleCamera: () => Promise<void>;
  remoteStream: (sid: string) => MediaStream | undefined;
  peerState: (sid: string) => RTCPeerConnectionState | undefined;
};

export const SpaceContext = createContext<SpaceValue | null>(null);

export function useSpace(): SpaceValue {
  const v = useContext(SpaceContext);
  if (!v) throw new Error('useSpace() used outside SpaceProvider');
  return v;
}
