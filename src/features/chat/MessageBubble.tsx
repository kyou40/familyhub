import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import * as Menu from '@radix-ui/react-dropdown-menu';
import { MoreVertical, Pin, PinOff, Trash2 } from 'lucide-react';
import { Avatar } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import { formatTime } from '@/lib/time';
import type { ChatMessage } from './api';

export type Author = { name: string; color: string };

export function MessageBubble({
  message,
  author,
  mine,
  timeZone,
  onDelete,
  onPinToggle,
  children,
}: {
  message: ChatMessage;
  author: Author;
  mine: boolean;
  timeZone: string;
  onDelete?: () => void;
  onPinToggle?: () => void;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const time = formatTime(message.created_at, timeZone);

  if (message.kind === 'system') {
    return (
      <li id={`msg-${message.id}`} className="my-1 px-4 text-center text-sm text-muted">
        {message.body} · <time dateTime={message.created_at}>{time}</time>
      </li>
    );
  }

  const deleted = Boolean(message.deleted_at);
  return (
    <li
      id={`msg-${message.id}`}
      className={cn('flex gap-2 px-3 py-1', mine ? 'flex-row-reverse' : 'flex-row')}
    >
      <Avatar name={author.name} color={author.color} size="sm" className="mt-1" />
      <div className={cn('flex max-w-[80%] flex-col gap-1', mine ? 'items-end' : 'items-start')}>
        <div className={cn('flex items-center gap-1', mine && 'flex-row-reverse')}>
          <div
            className={cn(
              'rounded-lg px-3 py-2',
              mine ? 'bg-primary text-primary-foreground' : 'border border-border bg-surface',
              deleted && 'italic text-muted',
            )}
          >
            <p className="text-sm font-semibold">{author.name}</p>
            {deleted ? (
              <p>{t('chat.deleted')}</p>
            ) : (
              // Plain text, line breaks kept, links not clickable (FR-022).
              <p className="whitespace-pre-wrap break-words">{message.body}</p>
            )}
            <p className="mt-1 flex items-center gap-1 text-xs opacity-80">
              {message.pinned ? <Pin className="h-3 w-3" aria-label={t('status.pinned')} /> : null}
              <time dateTime={message.created_at}>{time}</time>
            </p>
          </div>
          {!deleted && (onDelete || onPinToggle) ? (
            <Menu.Root>
              <Menu.Trigger
                className="flex min-h-touch min-w-touch items-center justify-center rounded-full text-muted hover:bg-black/5"
                aria-label={t('chat.menu', { name: author.name })}
              >
                <MoreVertical className="h-5 w-5" aria-hidden />
              </Menu.Trigger>
              <Menu.Portal>
                <Menu.Content
                  align={mine ? 'end' : 'start'}
                  className="z-50 min-w-[10rem] rounded-lg border border-border bg-surface p-1 shadow-lg"
                >
                  {onPinToggle ? (
                    <Menu.Item
                      onSelect={onPinToggle}
                      className="flex min-h-touch cursor-pointer items-center gap-3 rounded-md px-3 outline-none data-[highlighted]:bg-black/5"
                    >
                      {message.pinned ? (
                        <PinOff className="h-5 w-5" aria-hidden />
                      ) : (
                        <Pin className="h-5 w-5" aria-hidden />
                      )}
                      {message.pinned ? t('chat.unpin') : t('chat.pin')}
                    </Menu.Item>
                  ) : null}
                  {onDelete ? (
                    <Menu.Item
                      onSelect={onDelete}
                      className="flex min-h-touch cursor-pointer items-center gap-3 rounded-md px-3 text-danger outline-none data-[highlighted]:bg-black/5"
                    >
                      <Trash2 className="h-5 w-5" aria-hidden />
                      {t('chat.delete')}
                    </Menu.Item>
                  ) : null}
                </Menu.Content>
              </Menu.Portal>
            </Menu.Root>
          ) : null}
        </div>
        {children}
      </div>
    </li>
  );
}
