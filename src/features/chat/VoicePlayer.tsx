import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2, Pause, Play } from 'lucide-react';
import { toAppError } from '@/lib/errors';
import { transcribeMessage } from './api';
import { formatDuration, useVoiceUrl } from './voice';

/** Convert to text (DEC-24): shows the transcript, asking the server for it if needed. */
function VoiceText({ messageId, text }: { messageId?: string; text?: string | null }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fetched, setFetched] = useState<string | null>(null);
  const words = text ?? fetched;
  if (!messageId) return null;

  const show = async () => {
    setOpen(true);
    if (words) return;
    setBusy(true);
    setError(null);
    try {
      const r = await transcribeMessage(messageId);
      setFetched(r.text);
      void queryClient.invalidateQueries({ queryKey: ['chat_messages'] });
    } catch (e) {
      setError(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pr-1 text-sm" aria-live="polite">
      {open && (words || busy || error) ? (
        <p className={error ? 'text-danger' : 'whitespace-pre-wrap break-words'}>
          {busy ? t('chat.voice.converting') : (error ?? words)}
        </p>
      ) : null}
      <button
        type="button"
        className="text-xs underline underline-offset-2"
        onClick={() => (open && words ? setOpen(false) : void show())}
      >
        {open && words ? t('chat.voice.hideText') : t('chat.voice.toText')}
      </button>
    </div>
  );
}

/** Play button, progress bar and length of a voice message inside its bubble. */
export function VoicePlayer({
  path,
  durationMs,
  messageId,
  text,
}: {
  path: string;
  durationMs: number;
  messageId?: string;
  text?: string | null;
}) {
  const { t } = useTranslation();
  const url = useVoiceUrl(path);
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);

  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    const onTime = () => setPosition(a.currentTime * 1000);
    const onEnd = () => {
      setPlaying(false);
      setPosition(0);
    };
    const onPause = () => setPlaying(false);
    const onPlay = () => setPlaying(true);
    a.addEventListener('timeupdate', onTime);
    a.addEventListener('ended', onEnd);
    a.addEventListener('pause', onPause);
    a.addEventListener('play', onPlay);
    return () => {
      a.removeEventListener('timeupdate', onTime);
      a.removeEventListener('ended', onEnd);
      a.removeEventListener('pause', onPause);
      a.removeEventListener('play', onPlay);
    };
  }, [url.data]);

  const toggle = () => {
    const a = audio.current;
    if (!a) return;
    if (a.paused) void a.play().catch(() => setPlaying(false));
    else a.pause();
  };

  const pct = Math.min(100, (position / durationMs) * 100);
  return (
    <div className="flex flex-col gap-1">
    <div className="flex min-w-[12rem] items-center gap-2 py-1 pr-5">
      <button
        type="button"
        onClick={toggle}
        disabled={!url.data}
        aria-label={playing ? t('chat.voice.pause') : t('chat.voice.play')}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/80 shadow-sm disabled:opacity-60"
      >
        {url.isLoading ? (
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
        ) : playing ? (
          <Pause className="h-5 w-5" aria-hidden />
        ) : (
          <Play className="h-5 w-5" aria-hidden />
        )}
      </button>
      <div className="flex flex-1 flex-col gap-1">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/10" aria-hidden>
          <div className="h-full rounded-full bg-seen" style={{ width: `${pct}%` }} />
        </div>
        <span className="text-xs text-muted">
          {url.isError ? t('chat.voice.errors.load') : formatDuration(playing || position ? position : durationMs)}
        </span>
      </div>
      {url.data ? (
        // Family voice notes are recorded in the moment; there is no caption file to offer.
        // eslint-disable-next-line jsx-a11y/media-has-caption
        <audio ref={audio} src={url.data} preload="metadata" className="hidden" />
      ) : null}
    </div>
    <VoiceText messageId={messageId} text={text} />
    </div>
  );
}
