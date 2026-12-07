/** Microphone, camera and the speaking meter for the family space (DEC-45). */
export type MediaErrorKey = 'denied' | 'notFound' | 'busy' | 'unsupported' | 'failed';

export function mediaErrorKey(err: unknown): MediaErrorKey {
  const name = (err as { name?: string } | null)?.name ?? '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'notFound';
  if (name === 'NotReadableError' || name === 'AbortError') return 'busy';
  if ((err as { message?: string } | null)?.message === 'unsupported') return 'unsupported';
  return 'failed';
}

function devices(): MediaDevices {
  if (typeof RTCPeerConnection === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('unsupported');
  }
  return navigator.mediaDevices;
}

export async function openMic(): Promise<MediaStream> {
  return devices().getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    video: false,
  });
}

export async function openCamera(): Promise<MediaStreamTrack> {
  const stream = await devices().getUserMedia({
    audio: false,
    video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
  });
  const track = stream.getVideoTracks()[0];
  if (!track) throw Object.assign(new Error('no camera'), { name: 'NotFoundError' });
  return track;
}

/** Louder than this (RMS of the waveform, 0 to 1) counts as speaking. */
const SPEAKING_LEVEL = 0.03;
/** Speaking stays on this long after the sound drops, so the ring does not flicker. */
const HOLD_MS = 600;
/** Each check reads the last ~170 ms of sound (8192 samples at 48 kHz), every 150 ms, so no sound falls between checks. */
const WINDOW = 8192;
const EVERY_MS = 150;

let shared: AudioContext | null = null;
function audioContext(): AudioContext | null {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!shared || shared.state === 'closed') shared = new Ctx();
  if (shared.state === 'suspended') void shared.resume().catch(() => undefined);
  return shared;
}

/** Calls onChange(true/false) as the stream's sound starts and stops. Returns a stop function. */
export function watchSpeaking(stream: MediaStream, onChange: (speaking: boolean) => void): () => void {
  const ctx = audioContext();
  if (!ctx || stream.getAudioTracks().length === 0) return () => undefined;
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = WINDOW;
  source.connect(analyser);
  const data = new Uint8Array(analyser.fftSize);
  let speaking = false;
  let lastLoud = 0;
  const id = window.setInterval(() => {
    analyser.getByteTimeDomainData(data);
    let sum = 0;
    for (const v of data) sum += ((v - 128) / 128) ** 2;
    const loud = Math.sqrt(sum / data.length) > SPEAKING_LEVEL;
    const now = Date.now();
    if (loud) lastLoud = now;
    const next = loud || now - lastLoud < HOLD_MS;
    if (next !== speaking) onChange((speaking = next));
  }, EVERY_MS);
  return () => {
    window.clearInterval(id);
    source.disconnect();
    if (speaking) onChange(false);
  };
}
