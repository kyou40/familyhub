import { MeshCall, shouldOffer, type Signal, type SpaceMember } from '@/features/space/mesh';

type Transceiver = {
  kind: 'audio' | 'video';
  direction: string;
  sender: { track: unknown; replaceTrack: ReturnType<typeof vi.fn> };
  receiver: { track: { kind: string } };
};

class FakePeer {
  static all: FakePeer[] = [];
  transceivers: Transceiver[] = [];
  localDescription: { type: string; sdp: string } | null = null;
  remoteDescription: { type: string; sdp: string } | null = null;
  connectionState = 'new';
  candidates: unknown[] = [];
  closed = false;
  onicecandidate: ((e: { candidate: { toJSON(): unknown } | null }) => void) | null = null;
  ontrack: ((e: { track: unknown }) => void) | null = null;
  onconnectionstatechange: (() => void) | null = null;
  constructor() {
    FakePeer.all.push(this);
  }
  private add(kind: 'audio' | 'video', track: unknown, direction: string): Transceiver {
    const t: Transceiver = {
      kind,
      direction,
      sender: { track, replaceTrack: vi.fn(async (next: unknown) => void (t.sender.track = next)) },
      receiver: { track: { kind } },
    };
    this.transceivers.push(t);
    return t;
  }
  addTransceiver(trackOrKind: unknown, init: { direction: string }) {
    const kind =
      typeof trackOrKind === 'string' ? trackOrKind : (trackOrKind as { kind: 'audio' | 'video' }).kind;
    return this.add(kind as 'audio' | 'video', typeof trackOrKind === 'string' ? null : trackOrKind, init.direction);
  }
  getTransceivers() {
    return this.transceivers;
  }
  async createOffer() {
    return { type: 'offer', sdp: `offer-${this.transceivers.length}` };
  }
  async createAnswer() {
    return { type: 'answer', sdp: 'answer' };
  }
  async setLocalDescription(d: { type: string; sdp: string }) {
    this.localDescription = d;
  }
  async setRemoteDescription(d: { type: string; sdp: string }) {
    this.remoteDescription = d;
    if (d.type === 'offer') {
      this.add('audio', null, 'recvonly');
      this.add('video', null, 'recvonly');
    }
  }
  async addIceCandidate(c: unknown) {
    this.candidates.push(c);
  }
  close() {
    this.closed = true;
  }
}

const mic = { kind: 'audio', id: 'mic' };
const local = { getAudioTracks: () => [mic] } as unknown as MediaStream;
const member = (sid: string): SpaceMember => ({
  sid,
  userId: `u-${sid}`,
  name: sid,
  color: 'sky',
  muted: false,
  camera: false,
});
const flush = () => new Promise((r) => setTimeout(r, 0));

function makeCall(sid: string) {
  const sent: Signal[] = [];
  const onChange = vi.fn();
  const call = new MeshCall({
    sid,
    local,
    send: (s) => sent.push(s),
    makePeer: () => new FakePeer() as unknown as RTCPeerConnection,
    makeStream: () => ({ addTrack: vi.fn(), getTracks: () => [] }) as unknown as MediaStream,
    onChange,
  });
  return { call, sent, onChange };
}

beforeEach(() => {
  FakePeer.all = [];
});

describe('shouldOffer', () => {
  it('lets the smaller id send the offer', () => {
    expect(shouldOffer('a', 'b')).toBe(true);
    expect(shouldOffer('b', 'a')).toBe(false);
  });
});

describe('MeshCall', () => {
  it('builds each connection with the network servers it was given (STUN and the TURN relay)', async () => {
    const configs: unknown[] = [];
    const iceServers = [{ urls: 'turn:relay.example:3478', username: 'u', credential: 'p' }];
    const call = new MeshCall({
      sid: 'a',
      local,
      send: () => undefined,
      iceServers,
      makePeer: (config) => {
        configs.push(config);
        return new FakePeer() as unknown as RTCPeerConnection;
      },
      makeStream: () => ({ addTrack: vi.fn(), getTracks: () => [] }) as unknown as MediaStream,
      onChange: () => undefined,
    });
    call.sync([member('a'), member('b')]);
    await flush();
    expect(configs).toEqual([{ iceServers }]);
  });

  it('sends an offer with an audio and a video channel to a member with a larger id', async () => {
    const { call, sent } = makeCall('a');
    call.sync([member('a'), member('b')]);
    await flush();
    expect(sent).toEqual([{ from: 'a', to: 'b', kind: 'offer', sdp: 'offer-2' }]);
    const pc = FakePeer.all[0]!;
    expect(pc.transceivers.map((t) => [t.kind, t.direction])).toEqual([
      ['audio', 'sendrecv'],
      ['video', 'sendrecv'],
    ]);
    expect(pc.transceivers[0]!.sender.track).toBe(mic);
  });

  it('waits for the offer from a member with a smaller id', async () => {
    const { call, sent } = makeCall('b');
    call.sync([member('a'), member('b')]);
    await flush();
    expect(sent).toEqual([]);
    expect(FakePeer.all).toHaveLength(0);
  });

  it('answers an offer, sending its microphone back', async () => {
    const { call, sent } = makeCall('b');
    await call.receive({ from: 'a', to: 'b', kind: 'offer', sdp: 'offer-2' });
    expect(sent).toEqual([{ from: 'b', to: 'a', kind: 'answer', sdp: 'answer' }]);
    const pc = FakePeer.all[0]!;
    expect(pc.transceivers.every((t) => t.direction === 'sendrecv')).toBe(true);
    expect(pc.transceivers.find((t) => t.kind === 'audio')!.sender.replaceTrack).toHaveBeenCalledWith(mic);
  });

  it('ignores signals meant for someone else', async () => {
    const { call, sent } = makeCall('b');
    await call.receive({ from: 'a', to: 'c', kind: 'offer', sdp: 'x' });
    expect(sent).toEqual([]);
    expect(FakePeer.all).toHaveLength(0);
  });

  it('keeps network candidates that arrive before the offer and adds them after it', async () => {
    const { call } = makeCall('b');
    await call.receive({ from: 'a', to: 'b', kind: 'ice', candidate: { candidate: 'c1' } });
    await call.receive({ from: 'a', to: 'b', kind: 'offer', sdp: 'offer-2' });
    await call.receive({ from: 'a', to: 'b', kind: 'ice', candidate: { candidate: 'c2' } });
    expect(FakePeer.all[0]!.candidates).toEqual([{ candidate: 'c1' }, { candidate: 'c2' }]);
  });

  it('applies the answer and sends its own candidates to the other member', async () => {
    const { call, sent } = makeCall('a');
    call.sync([member('a'), member('b')]);
    await flush();
    const pc = FakePeer.all[0]!;
    await call.receive({ from: 'b', to: 'a', kind: 'answer', sdp: 'answer' });
    expect(pc.remoteDescription).toEqual({ type: 'answer', sdp: 'answer' });
    pc.onicecandidate!({ candidate: { toJSON: () => ({ candidate: 'mine' }) } });
    expect(sent.at(-1)).toEqual({ from: 'a', to: 'b', kind: 'ice', candidate: { candidate: 'mine' } });
  });

  it('closes the connection when a member leaves the space', async () => {
    const { call } = makeCall('a');
    call.sync([member('a'), member('b')]);
    await flush();
    call.sync([member('a')]);
    expect(FakePeer.all[0]!.closed).toBe(true);
    expect(call.peerState('b')).toBeUndefined();
  });

  it('keeps a connection opened by an offer from a member not yet seen in the space', async () => {
    const { call } = makeCall('b');
    await call.receive({ from: 'a', to: 'b', kind: 'offer', sdp: 'offer-2' });
    call.sync([member('b')]);
    expect(FakePeer.all[0]!.closed).toBe(false);
  });

  it('turns the camera on and off for everyone without a new offer', async () => {
    const { call, sent } = makeCall('a');
    call.sync([member('a'), member('b'), member('c')]);
    await flush();
    const cam = { kind: 'video', id: 'cam' } as unknown as MediaStreamTrack;
    const before = sent.length;
    await call.setCamera(cam);
    for (const pc of FakePeer.all) {
      expect(pc.transceivers.find((t) => t.kind === 'video')!.sender.replaceTrack).toHaveBeenCalledWith(cam);
    }
    await call.setCamera(null);
    expect(FakePeer.all[0]!.transceivers.find((t) => t.kind === 'video')!.sender.track).toBeNull();
    expect(sent.length).toBe(before);
  });

  it('sends the camera to a member who joins after it was turned on', async () => {
    const { call } = makeCall('b');
    const cam = { kind: 'video', id: 'cam' } as unknown as MediaStreamTrack;
    await call.setCamera(cam);
    await call.receive({ from: 'a', to: 'b', kind: 'offer', sdp: 'offer-2' });
    expect(FakePeer.all[0]!.transceivers.find((t) => t.kind === 'video')!.sender.replaceTrack).toHaveBeenCalledWith(cam);
  });

  it('collects the other member’s sound and picture into one stream and closes everything on leave', async () => {
    const { call, onChange } = makeCall('a');
    call.sync([member('a'), member('b')]);
    await flush();
    const pc = FakePeer.all[0]!;
    pc.ontrack!({ track: { kind: 'audio' } });
    expect(call.remoteStream('b')!.addTrack).toHaveBeenCalledWith({ kind: 'audio' });
    expect(onChange).toHaveBeenCalled();
    call.close();
    expect(pc.closed).toBe(true);
    expect(call.remoteStream('b')).toBeUndefined();
  });
});
