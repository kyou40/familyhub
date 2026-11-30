import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/feedback/EmptyState';
import { FormAlert } from '@/components/ui/field';
import { localDate } from '@/lib/time';
import { markRead, useLastRead, useMessages, type ChatMessage } from './api';
import { MessageBubble, type Author } from './MessageBubble';

const NEAR_BOTTOM_PX = 120;

function dayLabel(
  date: string,
  today: string,
  yesterday: string,
  t: (k: string) => string,
): string {
  if (date === today) return t('chat.today');
  if (date === yesterday) return t('chat.yesterday');
  const [y, m, d] = date.split('-').map(Number);
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date(y!, m! - 1, d!));
}

export function MessageList({
  meId,
  timeZone,
  authorOf,
  onDelete,
  onPinToggle,
  renderBelow,
}: {
  meId: string;
  timeZone: string;
  authorOf: (id: string | null) => Author;
  onDelete: (m: ChatMessage) => void;
  onPinToggle?: (m: ChatMessage) => void;
  renderBelow?: (m: ChatMessage) => ReactNode;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const query = useMessages();
  const lastRead = useLastRead(meId);
  const scroller = useRef<HTMLDivElement>(null);
  const topSentinel = useRef<HTMLDivElement>(null);
  const prevHeight = useRef<number | null>(null);
  const lastId = useRef<string | null>(null);
  const markedUpTo = useRef<string>('');
  const [showJump, setShowJump] = useState(false);

  const messages = useMemo(() => (query.data?.pages.flat() ?? []).slice().reverse(), [query.data]);
  const newest = messages[messages.length - 1];

  const nearBottom = () => {
    const el = scroller.current;
    return !el || el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
  };
  const scrollToBottom = () => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
    setShowJump(false);
  };

  const markLatestRead = useCallback(() => {
    if (!newest || document.visibilityState !== 'visible' || !nearBottom()) return;
    if (newest.created_at <= markedUpTo.current) return;
    markedUpTo.current = newest.created_at;
    void markRead(newest.created_at).then(() =>
      queryClient.invalidateQueries({ queryKey: ['chat_unread'] }),
    );
  }, [newest, queryClient]);

  // Keep the reading position when older messages load; follow new ones at the bottom.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !newest) return;
    if (prevHeight.current !== null) {
      el.scrollTop += el.scrollHeight - prevHeight.current;
      prevHeight.current = null;
    } else if (lastId.current === null) {
      scrollToBottom();
    } else if (newest.id !== lastId.current) {
      if (newest.author_id === meId || nearBottom()) scrollToBottom();
      else setShowJump(true);
    }
    lastId.current = newest.id;
  }, [newest, meId, messages.length]);

  useEffect(() => {
    markLatestRead();
  }, [markLatestRead]);

  // Load 30 older messages when the top comes into view (FR-024).
  useEffect(() => {
    const el = topSentinel.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting) && query.hasNextPage && !query.isFetchingNextPage) {
        prevHeight.current = scroller.current?.scrollHeight ?? null;
        void query.fetchNextPage();
      }
    });
    io.observe(el);
    return () => io.disconnect();
  }, [query]);

  const loadOlder = () => {
    prevHeight.current = scroller.current?.scrollHeight ?? null;
    void query.fetchNextPage();
  };

  if (query.isError) {
    return (
      <div className="p-4">
        <FormAlert message={t('chat.loadError')}>
          <Button
            size="sm"
            variant="secondary"
            className="self-start"
            onClick={() => void query.refetch()}
          >
            {t('common.retry')}
          </Button>
        </FormAlert>
      </div>
    );
  }

  const today = localDate(new Date().toISOString(), timeZone);
  const yesterday = localDate(new Date(Date.now() - 86_400_000).toISOString(), timeZone);
  const readMarker = lastRead.data ?? null;
  const firstUnread = lastRead.isSuccess
    ? messages.find(
        (m) =>
          m.kind === 'message' &&
          m.author_id !== meId &&
          (readMarker === null || m.created_at > readMarker),
      )?.id
    : undefined;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={scroller}
        className="min-h-0 flex-1 overflow-y-auto py-2"
        onScroll={() => {
          if (nearBottom()) {
            setShowJump(false);
            markLatestRead();
          }
        }}
      >
        <div ref={topSentinel} />
        {query.hasNextPage ? (
          <div className="flex justify-center p-2">
            <Button size="sm" variant="text" onClick={loadOlder} loading={query.isFetchingNextPage}>
              {query.isFetchingNextPage ? t('chat.loadingOlder') : t('chat.loadOlder')}
            </Button>
          </div>
        ) : messages.length > 0 ? (
          <p className="p-2 text-center text-sm text-muted">{t('chat.start')}</p>
        ) : null}
        {query.isSuccess && messages.length === 0 ? (
          <div className="p-4">
            <EmptyState message={t('chat.empty')} />
          </div>
        ) : null}
        <ol role="log" aria-live="polite" aria-label={t('chat.title')} className="flex flex-col">
          {messages.map((m, i) => {
            const day = localDate(m.created_at, timeZone);
            const prevDay = i > 0 ? localDate(messages[i - 1]!.created_at, timeZone) : null;
            return (
              <Fragment key={m.id}>
                {day !== prevDay ? (
                  <li className="my-2 text-center text-sm font-medium text-muted" aria-hidden>
                    {dayLabel(day, today, yesterday, t)}
                  </li>
                ) : null}
                {m.id === firstUnread ? (
                  <li className="my-2 flex items-center gap-2 px-3 text-sm font-semibold text-accent">
                    <span className="h-px flex-1 bg-accent" aria-hidden />
                    {t('chat.newMessages')}
                    <span className="h-px flex-1 bg-accent" aria-hidden />
                  </li>
                ) : null}
                <MessageBubble
                  message={m}
                  author={authorOf(m.author_id)}
                  mine={m.author_id === meId}
                  timeZone={timeZone}
                  onDelete={m.author_id === meId ? () => onDelete(m) : undefined}
                  onPinToggle={onPinToggle ? () => onPinToggle(m) : undefined}
                >
                  {renderBelow?.(m)}
                </MessageBubble>
              </Fragment>
            );
          })}
        </ol>
      </div>
      {showJump ? (
        <Button size="sm" className="absolute bottom-3 right-3 shadow-lg" onClick={scrollToBottom}>
          <ArrowDown className="h-4 w-4" aria-hidden />
          {t('chat.jumpLatest')}
        </Button>
      ) : null}
    </div>
  );
}
