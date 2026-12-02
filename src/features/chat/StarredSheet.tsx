import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { formatTime, localDate } from '@/lib/time';
import { useStarredMessages, useStars } from './api';
import type { Author } from './MessageBubble';
import { authorKey } from './mentions';
import { messagePreview } from './preview';

/** My starred messages (DEC-21): a button above the chat and a sheet that lists them. */
export function StarredButton({
  timeZone,
  authorOf,
  onJump,
}: {
  timeZone: string;
  authorOf: (id: string | null) => Author;
  onJump: (id: string) => void;
}) {
  const { t } = useTranslation();
  const stars = useStars();
  const [open, setOpen] = useState(false);
  const starred = useStarredMessages(open);
  const count = stars.data?.length ?? 0;
  if (count === 0) return null;

  return (
    <>
      <Button size="sm" variant="ghost" className="self-end" onClick={() => setOpen(true)}>
        <Star className="h-4 w-4" aria-hidden />
        {t('chat.starredList.open', { count })}
      </Button>
      <Sheet open={open} onOpenChange={setOpen} title={t('chat.starredList.title')}>
        {starred.data && starred.data.length === 0 ? <p className="text-muted">{t('chat.starredList.empty')}</p> : null}
        <ul className="flex flex-col gap-3">
          {(starred.data ?? []).map((m) => (
            <li key={m.id} className="flex flex-col gap-1 rounded-lg bg-macaron-lemon/60 p-3">
              <p className="text-sm font-semibold">
                {authorOf(authorKey(m)).name} · {localDate(m.created_at, timeZone)} {formatTime(m.created_at, timeZone)}
              </p>
              <p className="whitespace-pre-wrap break-words">{messagePreview(m, t)}</p>
              <Button
                size="sm"
                variant="secondary"
                className="self-start"
                onClick={() => {
                  setOpen(false);
                  window.setTimeout(() => onJump(m.id), 250);
                }}
              >
                {t('chat.starredList.show')}
              </Button>
            </li>
          ))}
        </ul>
      </Sheet>
    </>
  );
}
