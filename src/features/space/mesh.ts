/**
 * The family space call engine (DEC-45): a WebRTC mesh, one connection per pair of people
 * in the room. Who is in the room comes from Realtime presence (sync); offers, answers and
 * network candidates come and go as broadcast signals. For each pair the smaller sid sends
 * the offer, with one audio and one video channel, so turning the camera on or off is a
 * track swap and never needs a new offer.
 */
export type SpaceMember = {
  /** A random id per join: the same member on two devices is two people in the room. */
  sid: string;
  userId: string;
  name: string;
  color: string;
  muted: boolean;
  camera: boolean;
};

export type Signal = {
  from: string;
  to: string;
  kind: 'offer' | 'answer' | 'ice';
  sdp?: string;
  candidate?: RTCIceCandidateInit;
};

/** Public STUN servers, used when the space-ice function cannot be reached (see ice.ts). */
export const ICE_SERVERS: RTCIceServer[] = [
  { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] },
];

export const shouldOffer = (mine: string, theirs: string): boolean => mine < theirs;

type Peer = {
  pc: RTCPeerConnection;
  stream: MediaStream;
  pending: RTCIceCandidateInit[];
};

export type MeshOptions = {
  sid: string;
  local: MediaStream;
  send: (s: Signal) => void;
  onChange: () => void;
  /** STUN and TURN servers; a TURN relay carries the call where no direct path exists. */
  iceServers?: RTCIceServer[];
  makePeer?: (config: RTCConfiguration) => RTCPeerConnection;
  makeStream?: () => MediaStream;
};

export class MeshCall {
  private peers = new Map<string, Peer>();
  /** Members seen in the room; a connection closes when one of them leaves it. */
  private seen = new Set<string>();
  private camera: MediaStreamTrack | null = null;
  private closed = false;
  private readonly makePeer: (config: RTCConfiguration) => RTCPeerConnection;
  private readonly makeStream: () => MediaStream;

  constructor(private readonly opts: MeshOptions) {
    this.makePeer = opts.makePeer ?? ((config) => new RTCPeerConnection(config));
    this.makeStream = opts.makeStream ?? (() => new MediaStream());
  }

  private get mic(): MediaStreamTrack | null {
    return this.opts.local.getAudioTracks()[0] ?? null;
  }

  /** Brings the connections in line with who is in the room. */
  sync(members: SpaceMember[]): void {
    if (this.closed) return;
    const present = new Set(members.map((m) => m.sid).filter((s) => s !== this.opts.sid));
    for (const sid of present) {
      this.seen.add(sid);
      if (!this.peers.has(sid) && shouldOffer(this.opts.sid, sid)) void this.offer(sid);
    }
    for (const sid of [...this.peers.keys()]) {
      if (!present.has(sid) && this.seen.has(sid)) this.drop(sid);
    }
  }

  async receive(s: Signal): Promise<void> {
    if (this.closed || s.to !== this.opts.sid || s.from === this.opts.sid) return;
    if (s.kind === 'offer' && s.sdp) {
      // A second offer from the same member (they rejoined) replaces the old connection.
      if (this.peers.get(s.from)?.pc.remoteDescription) this.drop(s.from);
      const peer = this.peers.get(s.from) ?? this.open(s.from);
      await peer.pc.setRemoteDescription({ type: 'offer', sdp: s.sdp });
      for (const t of peer.pc.getTransceivers()) {
        const kind = t.receiver.track?.kind;
        if (kind === 'audio') await t.sender.replaceTrack(this.mic);
        else if (kind === 'video') await t.sender.replaceTrack(this.camera);
        else continue;
        t.direction = 'sendrecv';
      }
      const answer = await peer.pc.createAnswer();
      await peer.pc.setLocalDescription(answer);
      this.opts.send({ from: this.opts.sid, to: s.from, kind: 'answer', sdp: answer.sdp ?? '' });
      await this.flush(peer);
    } else if (s.kind === 'answer' && s.sdp) {
      const peer = this.peers.get(s.from);
      if (!peer || peer.pc.remoteDescription) return;
      await peer.pc.setRemoteDescription({ type: 'answer', sdp: s.sdp });
      await this.flush(peer);
    } else if (s.kind === 'ice' && s.candidate) {
      // A candidate can overtake the offer: keep it until the offer is in.
      const peer = this.peers.get(s.from) ?? this.open(s.from);
      if (peer.pc.remoteDescription) await peer.pc.addIceCandidate(s.candidate).catch(() => undefined);
      else peer.pending.push(s.candidate);
    }
  }

  /** Sends the camera to everyone (or stops sending it, with null). */
  async setCamera(track: MediaStreamTrack | null): Promise<void> {
    this.camera = track;
    await Promise.all(
      [...this.peers.values()].flatMap(({ pc }) =>
        pc
          .getTransceivers()
          .filter((t) => t.receiver.track?.kind === 'video')
          .map((t) => t.sender.replaceTrack(track)),
      ),
    );
  }

  remoteStream(sid: string): MediaStream | undefined {
    return this.peers.get(sid)?.stream;
  }

  peerState(sid: string): RTCPeerConnectionState | undefined {
    return this.peers.get(sid)?.pc.connectionState;
  }

  close(): void {
    this.closed = true;
    for (const sid of [...this.peers.keys()]) this.drop(sid);
  }

  private open(sid: string): Peer {
    const pc = this.makePeer({ iceServers: this.opts.iceServers ?? ICE_SERVERS });
    const peer: Peer = { pc, stream: this.makeStream(), pending: [] };
    pc.onicecandidate = (e) => {
      if (e.candidate) {
        this.opts.send({ from: this.opts.sid, to: sid, kind: 'ice', candidate: e.candidate.toJSON() });
      }
    };
    pc.ontrack = (e) => {
      peer.stream.addTrack(e.track);
      this.opts.onChange();
    };
    pc.onconnectionstatechange = () => this.opts.onChange();
    this.peers.set(sid, peer);
    this.opts.onChange();
    return peer;
  }

  private async offer(sid: string): Promise<void> {
    const peer = this.open(sid);
    const mic = this.mic;
    peer.pc.addTransceiver(mic ?? 'audio', { direction: 'sendrecv' });
    peer.pc.addTransceiver(this.camera ?? 'video', { direction: 'sendrecv' });
    const offer = await peer.pc.createOffer();
    await peer.pc.setLocalDescription(offer);
    if (this.peers.get(sid) !== peer) return; // they left meanwhile
    this.opts.send({ from: this.opts.sid, to: sid, kind: 'offer', sdp: offer.sdp ?? '' });
  }

  private async flush(peer: Peer): Promise<void> {
    const queued = peer.pending.splice(0);
    for (const c of queued) await peer.pc.addIceCandidate(c).catch(() => undefined);
  }

  private drop(sid: string): void {
    const peer = this.peers.get(sid);
    if (!peer) return;
    this.peers.delete(sid);
    peer.pc.onicecandidate = null;
    peer.pc.ontrack = null;
    peer.pc.onconnectionstatechange = null;
    peer.pc.close();
    for (const t of peer.stream.getTracks()) t.stop?.();
    this.opts.onChange();
  }
}
