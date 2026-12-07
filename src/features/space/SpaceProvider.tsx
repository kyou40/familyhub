import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { invokeFunction } from '@/lib/rpc';
import { addStrings } from '@/i18n';
import { useMe } from '@/features/auth/SessionContext';
import strings from '@/i18n/space.en.json';
import type { MeshCall, Signal, SpaceMember } from './mesh';
import { SpaceContext, type SpaceError, type SpaceValue } from './context';
import { batchSignals, presenceMembers } from './presence';

addStrings(strings);

const SpacePanel = lazy(() => import('./SpacePanel'));

/** Plays one member's sound. Lives in the shell, so it keeps playing on every page. */
function RemoteAudio({ stream, tracks }: { stream: MediaStream; tracks: number }) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.srcObject = null;
    el.srcObject = stream;
    void el.play().catch(() => undefined);
  }, [stream, tracks]);
  // A live call has no captions to offer.
  // eslint-disable-next-line jsx-a11y/media-has-caption
  return <audio ref={ref} autoPlay data-space-audio />;
}

/**
 * The family space (DEC-45): a drop-in voice and video room. It sits in the app shell,
 * which stays mounted across pages, so moving around the app never ends the call.
 */
export function SpaceProvider({ familyId, children }: { familyId: string; children: ReactNode }) {
  const me = useMe();
  const [members, setMembers] = useState<SpaceMember[]>([]);
  const [ready, setReady] = useState(false);
  const [mySid, setMySid] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [muted, setMuted] = useState(false);
  const [camera, setCamera] = useState<MediaStreamTrack | null>(null);
  const [error, setError] = useState<SpaceError>(null);
  const [speaking, setSpeaking] = useState<ReadonlySet<string>>(new Set());
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelLoaded, setPanelLoaded] = useState(false);
  const [relay, setRelay] = useState(true);
  const [, setTick] = useState(0);

  const channel = useRef<RealtimeChannel | null>(null);
  const call = useRef<MeshCall | null>(null);
  const mic = useRef<MediaStream | null>(null);
  const meta = useRef<SpaceMember | null>(null);

  // Everyone in the family watches the room, so the header can show who is in it.
  useEffect(() => {
    let cancelled = false;
    let ch: RealtimeChannel | null = null;
    void (async () => {
      await supabase.realtime.setAuth();
      if (cancelled) return;
      ch = supabase.channel(`space:${familyId}`, { config: { private: true } });
      channel.current = ch;
      ch.on('presence', { event: 'sync' }, () => {
        setMembers(presenceMembers(ch!.presenceState() as Record<string, Partial<SpaceMember>[]>));
      })
        .on('broadcast', { event: 'signal' }, (msg: { payload?: { signals?: Signal[] } }) => {
          for (const s of msg.payload?.signals ?? []) void call.current?.receive(s);
        })
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            setReady(true);
            // Back after a dropped connection: be in the room again.
            if (meta.current) void ch!.track(meta.current);
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            setReady(false);
          }
        });
    })();
    return () => {
      cancelled = true;
      setReady(false);
      setMembers([]);
      channel.current = null;
      if (ch) void supabase.removeChannel(ch);
    };
  }, [familyId]);

  const publish = useCallback((patch: Partial<SpaceMember>) => {
    if (!meta.current) return;
    meta.current = { ...meta.current, ...patch };
    void channel.current?.track(meta.current);
  }, []);

  const leave = useCallback(() => {
    call.current?.close();
    call.current = null;
    for (const t of mic.current?.getTracks() ?? []) t.stop();
    mic.current = null;
    setCamera((cam) => {
      cam?.stop();
      return null;
    });
    if (meta.current) void channel.current?.untrack();
    meta.current = null;
    setMySid(null);
    setMuted(false);
    setSpeaking(new Set());
  }, []);

  // Signed out or the shell went away: leave the room.
  useEffect(() => leave, [leave]);

  const join = useCallback(async () => {
    const ch = channel.current;
    if (!ch || !ready || call.current || joining) return;
    setJoining(true);
    setError(null);
    try {
      const media = await import('./media');
      // The relay credentials are fetched while the microphone permission is asked for.
      const ice = import('./ice').then(({ loadIceServers }) => loadIceServers(invokeFunction));
      let stream: MediaStream;
      try {
        stream = await media.openMic();
      } catch (e) {
        setError({ key: media.mediaErrorKey(e), device: 'mic' });
        return;
      }
      const { iceServers, relay: hasRelay } = await ice;
      setRelay(hasRelay);
      const { MeshCall } = await import('./mesh');
      const sid = crypto.randomUUID();
      const send = batchSignals((signals) => {
        void ch.send({ type: 'broadcast', event: 'signal', payload: { signals } });
      });
      mic.current = stream;
      call.current = new MeshCall({ sid, local: stream, send, iceServers, onChange: () => setTick((n) => n + 1) });
      meta.current = { sid, userId: me.id, name: me.displayName, color: me.avatarColor, muted: false, camera: false };
      setMySid(sid);
      await ch.track(meta.current);
    } finally {
      setJoining(false);
    }
  }, [ready, joining, me.id, me.displayName, me.avatarColor]);

  // Connect to whoever is in the room, and let go of whoever left.
  useEffect(() => {
    call.current?.sync(members);
  }, [members, mySid]);

  const toggleMute = useCallback(() => {
    const next = !muted;
    for (const t of mic.current?.getAudioTracks() ?? []) t.enabled = !next;
    setMuted(next);
    publish({ muted: next });
  }, [muted, publish]);

  const toggleCamera = useCallback(async () => {
    if (!call.current) return;
    if (camera) {
      camera.stop();
      setCamera(null);
      await call.current.setCamera(null);
      publish({ camera: false });
      return;
    }
    const media = await import('./media');
    setError(null);
    try {
      const track = await media.openCamera();
      if (!call.current) return track.stop();
      // The system can take the camera away (a phone app in the background): show it as off.
      track.addEventListener('ended', () => {
        setCamera((cur) => (cur === track ? null : cur));
        void call.current?.setCamera(null);
        publish({ camera: false });
      });
      setCamera(track);
      await call.current.setCamera(track);
      publish({ camera: true });
    } catch (e) {
      setError({ key: media.mediaErrorKey(e), device: 'camera' });
    }
  }, [camera, publish]);

  const others = useMemo(() => members.filter((m) => m.sid !== mySid), [members, mySid]);
  const remoteStream = useCallback((sid: string) => call.current?.remoteStream(sid), []);
  const peerState = useCallback((sid: string) => call.current?.peerState(sid), []);

  // Who is speaking: my microphone (when not muted) and each member's sound.
  const audioKey = others.map((m) => `${m.sid}:${remoteStream(m.sid)?.getAudioTracks().length ?? 0}`).join(',');
  useEffect(() => {
    if (!mySid) return;
    let stops: (() => void)[] = [];
    let alive = true;
    const mark = (sid: string) => (on: boolean) =>
      setSpeaking((cur) => {
        if (cur.has(sid) === on) return cur;
        const next = new Set(cur);
        if (on) next.add(sid);
        else next.delete(sid);
        return next;
      });
    void import('./media').then(({ watchSpeaking }) => {
      if (!alive) return;
      if (mic.current) stops.push(watchSpeaking(mic.current, mark(mySid)));
      for (const m of others) {
        const s = remoteStream(m.sid);
        if (s) stops.push(watchSpeaking(s, mark(m.sid)));
      }
    });
    return () => {
      alive = false;
      for (const stop of stops) stop();
      stops = [];
    };
    // audioKey changes when someone joins, leaves or their sound arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mySid, audioKey]);

  const openPanel = useCallback((open: boolean) => {
    if (open) setPanelLoaded(true);
    setPanelOpen(open);
  }, []);

  const value: SpaceValue = {
    members,
    mySid,
    ready,
    joining,
    muted,
    camera,
    error,
    speaking,
    relay,
    panelOpen,
    setPanelOpen: openPanel,
    join,
    leave,
    toggleMute,
    toggleCamera,
    remoteStream,
    peerState,
  };

  return (
    <SpaceContext.Provider value={value}>
      {children}
      {mySid
        ? others.map((m) => {
            const s = remoteStream(m.sid);
            return s ? <RemoteAudio key={m.sid} stream={s} tracks={s.getAudioTracks().length} /> : null;
          })
        : null}
      {panelLoaded ? (
        <Suspense fallback={null}>
          <SpacePanel />
        </Suspense>
      ) : null}
    </SpaceContext.Provider>
  );
}
