import { useTranslation } from 'react-i18next';
import { Pin } from 'lucide-react';
import type { ChatMessage } from './api';

export function firstLine(body: string | null): string {
  return (body ?? '').split('\n')[0]?.trim() ?? '';
}

/** Up to 3 pinned messages above the chat; tapping one scrolls to it (FR-028). */
export function PinnedBanner({
  pinned,
  onJump,
}: {
  pinned: ChatMessage[];
  onJump: (id: string) => void;
}) {
  const { t } = useTranslation();
  if (pinned.length === 0) return null;
  return (
    <section
      aria-label={t('chat.pinnedHeading')}
      className="flex flex-col border-b-2 border-accent bg-orange-50 px-3 py-1"
    >
      {pinned.map((m) => (
        <button
          key={m.id}
          type="button"
          onClick={() => onJump(m.id)}
          className="flex min-h-8 items-center gap-2 rounded-md px-2 py-0.5 text-left text-sm hover:bg-black/5"
        >
          <Pin className="h-4 w-4 shrink-0 text-accent" aria-hidden />
          <span className="sr-only">{t('status.pinned')}: </span>
          <span className="truncate">{firstLine(m.body)}</span>
        </button>
      ))}
    </section>
  );
}
