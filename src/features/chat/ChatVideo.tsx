import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, Play } from 'lucide-react';
import type { ChatMessage } from './api';
import { formatDuration } from './voice';
import { useChatVideoUrl } from './videos';

/** A video inside a chat bubble (DEC-25): the poster first; tap to load and play it in place. */
export function ChatVideo({ message }: { message: ChatMessage }) {
  const { t } = useTranslation();
  const poster = useChatVideoUrl(message.video_thumb_path);
  const [playing, setPlaying] = useState(false);
  const video = useChatVideoUrl(playing ? message.video_path : null);
  const w = message.video_w ?? 16;
  const h = message.video_h ?? 9;
  const box = { width: 'min(15rem, 60vw)', aspectRatio: `${w} / ${h}`, maxHeight: '20rem' };

  if (playing && video.data) {
    return (
      // Family clips are filmed in the moment; there is no caption file to offer.
      // eslint-disable-next-line jsx-a11y/media-has-caption
      <video
        src={video.data}
        poster={poster.data}
        controls
        autoPlay
        playsInline
        className="mb-1 block rounded-xl bg-black"
        style={box}
      />
    );
  }
  return (
    <button
      type="button"
      onClick={() => setPlaying(true)}
      aria-label={t('chat.video.play')}
      className="relative mb-1 block overflow-hidden rounded-xl bg-black/80"
      style={box}
    >
      {poster.data ? <img src={poster.data} alt="" className="h-full w-full object-cover" /> : null}
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/55 text-white">
          {playing ? <Loader2 className="h-6 w-6 animate-spin" aria-hidden /> : <Play className="h-6 w-6 fill-current" aria-hidden />}
        </span>
      </span>
      {message.video_ms ? (
        <span className="absolute bottom-1.5 left-2 rounded bg-black/55 px-1.5 text-xs text-white">
          {formatDuration(message.video_ms)}
        </span>
      ) : null}
    </button>
  );
}
