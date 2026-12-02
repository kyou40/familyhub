import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Mic, SendHorizontal, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatDuration, pickMimeType, VOICE_MAX_MS } from './voice';

type Recording = { recorder: MediaRecorder; stream: MediaStream; started: number; chunks: Blob[]; ext: string };

/**
 * Tap the microphone to record, then Send or Cancel (DEC-21). Recording stops by
 * itself at 2 minutes. The browser asks for the microphone only on the first tap.
 */
export function VoiceRecorder({
  onSend,
  onError,
}: {
  onSend: (blob: Blob, ext: string, durationMs: number) => Promise<void>;
  onError: (message: string) => void;
}) {
  const { t } = useTranslation();
  const [rec, setRec] = useState<Recording | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [sending, setSending] = useState(false);
  const stopping = useRef<'send' | 'cancel' | null>(null);
  const supported =
    typeof window !== 'undefined' && 'MediaRecorder' in window && Boolean(navigator.mediaDevices?.getUserMedia);

  useEffect(() => {
    if (!rec) return;
    const id = window.setInterval(() => {
      const ms = Date.now() - rec.started;
      setElapsed(ms);
      if (ms >= VOICE_MAX_MS && rec.recorder.state === 'recording') finish('send');
    }, 250);
    return () => window.clearInterval(id);
    // finish is stable enough for this timer; it reads the latest state through rec.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rec]);

  useEffect(
    () => () => {
      rec?.stream.getTracks().forEach((tr) => tr.stop());
    },
    [rec],
  );

  if (!supported) return null;

  const start = async () => {
    const type = pickMimeType((m) => MediaRecorder.isTypeSupported(m));
    if (!type) {
      onError(t('chat.voice.errors.unsupported'));
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      onError(t('chat.voice.errors.not-allowed'));
      return;
    }
    const recorder = new MediaRecorder(stream, { mimeType: type.mime, audioBitsPerSecond: 32_000 });
    const r: Recording = { recorder, stream, started: Date.now(), chunks: [], ext: type.ext };
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) r.chunks.push(e.data);
    };
    recorder.onstop = () => {
      stream.getTracks().forEach((tr) => tr.stop());
      const action = stopping.current;
      stopping.current = null;
      const duration = Math.min(VOICE_MAX_MS, Date.now() - r.started);
      setRec(null);
      setElapsed(0);
      if (action !== 'send' || r.chunks.length === 0 || duration < 500) return;
      const blob = new Blob(r.chunks, { type: type.mime });
      setSending(true);
      onSend(blob, r.ext, duration)
        .catch(() => onError(t('chat.voice.errors.upload')))
        .finally(() => setSending(false));
    };
    recorder.start(250);
    setRec(r);
  };

  function finish(action: 'send' | 'cancel') {
    if (!rec || rec.recorder.state !== 'recording') return;
    stopping.current = action;
    rec.recorder.stop();
  }

  if (rec) {
    return (
      <div className="absolute inset-0 z-10 flex items-center gap-2 bg-surface px-2 sm:px-3">
        <Button variant="ghost" size="icon" aria-label={t('chat.voice.cancel')} onClick={() => finish('cancel')}>
          <Trash2 className="h-5 w-5 text-danger" aria-hidden />
        </Button>
        <p role="status" className="flex flex-1 items-center gap-2 font-semibold">
          <span className="h-3 w-3 animate-pulse rounded-full bg-danger" aria-hidden />
          {t('chat.voice.recording', { time: formatDuration(elapsed) })}
          <span className="text-sm font-normal text-muted">/ {formatDuration(VOICE_MAX_MS)}</span>
        </p>
        <Button aria-label={t('chat.voice.stopAndSend')} onClick={() => finish('send')}>
          <SendHorizontal className="h-5 w-5" aria-hidden />
        </Button>
      </div>
    );
  }

  return (
    <Button
      className="shrink-0"
      aria-label={sending ? t('chat.voice.uploading') : t('chat.voice.record')}
      title={t('chat.voice.record')}
      loading={sending}
      onClick={() => void start()}
    >
      {sending ? null : <Mic className="h-5 w-5" aria-hidden />}
    </Button>
  );
}
