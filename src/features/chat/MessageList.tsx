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
import { useStickToBottom } from './useStickToBottom';
import { useToast } from '@/components/feedback/Toaster';
import { toAppError } from '@/lib/errors';
import { cn } from '@/lib/utils';
import {
  markRead,
  setReaction,
  toggleStar,
  translateMessage,
  useLastRead,
  useMessage,
  useMessages,
  useReactions,
  useReads,
  useStars,
  type ChatMessage,
  type TranslateTarget,
} from './api';
import { MessageBubble, type Author, type BubbleMessage, type ReactionSummary } from './MessageBubble';
import { AI_MENTION, asksAi, authorKey } from './mentions';

/** "@AI" is highlighted like a member mention (DEC-25). */
const withAi = (body: string | null, names: string[]) => (asksAi(body) ? [...names, AI_MENTION.name] : names);
import { seenBy, tickState } from './ticks';
import { messagePreview } from './preview';
import { deletionOf } from './deleted';
import { canEdit } from './edit';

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

type Translation = { status: 'loading' | 'done' | 'error'; target: TranslateTarget; text?: string; hidden?: boolean };

/** The quoted message at the top of a reply; tapping it jumps to the original. */
function QuoteBlock({
  id,
  loaded,
  authorOf,
  onJump,
}: {
  id: string;
  loaded: ChatMessage | undefined;
  authorOf: (id: string | null) => Author;
  onJump?: (id: string) => void;
}) {
  const { t } = useTranslation();
  const fetched = useMessage(loaded ? null : id);
  const q = loaded ?? fetched.data ?? null;
  const text = !q ? t('chat.quote.unavailable') : messagePreview(q, t);
  return (
    <button
      type="button"
      onClick={() => q && onJump?.(q.id)}
      className="mb-1 flex w-full flex-col rounded-md border-l-4 border-seen/60 bg-white/60 px-2 py-1 text-left text-sm"
    >
      <span className="font-semibold">{q ? authorOf(authorKey(q)).name : t('chat.quote.title')}</span>
      <span className="line-clamp-2 break-words text-muted">{text}</span>
    </button>
  );
}

export function MessageList({
  meId,
  timeZone,
  authorOf,
  memberIds,
  pending = [],
  onDelete,
  onEdit,
  onPinToggle,
  onReply,
  onAddToAlbum,
  onJump,
  renderBelow,
  renderMedia,
}: {
  meId: string;
  timeZone: string;
  authorOf: (id: string | null) => Author;
  memberIds: string[];
  /** My messages still on their way to the server (one grey tick). */
  pending?: BubbleMessage[];
  onDelete: (m: ChatMessage) => void;
  /** DEC-56: my own words. */
  onEdit?: (m: ChatMessage) => void;
  onPinToggle?: (m: ChatMessage) => void;
  onReply?: (m: ChatMessage) => void;
  onAddToAlbum?: (m: ChatMessage) => void;
  onJump?: (id: string) => void;
  renderBelow?: (m: ChatMessage) => ReactNode;
  renderMedia?: (m: ChatMessage) => ReactNode;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const query = useMessages();
  const reads = useReads();
  const reactions = useReactions();
  const stars = useStars();
  const [translations, setTranslations] = useState<Record<string, Translation>>({});
  const lastRead = useLastRead(meId);
  const scroller = useRef<HTMLDivElement>(null);
  const topSentinel = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLOListElement>(null);
  const lastTop = useRef(0);
  const prevHeight = useRef<number | null>(null);
  const lastId = useRef<string | null>(null);
  const markedUpTo = useRef<string>('');
  const [showJump, setShowJump] = useState(false);

  const messages = useMemo(
    () =>
      (query.data?.pages.flat() ?? [])
        .slice()
        .reverse()
        // DEC-53: a message its author deleted leaves the chat for everyone.
        .filter((m) => deletionOf(m) !== 'gone'),
    [query.data],
  );
  const byId = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages]);
  /** Who deleted someone else's message (DEC-53): "you" for me, else their name. */
  const deletedByName = (m: ChatMessage): string | undefined => {
    const d = deletionOf(m);
    if (typeof d !== 'object' || !d.by) return undefined;
    return d.by === meId ? t('chat.deleterYou') : authorOf(d.by).name;
  };
  const starred = useMemo(() => new Set((stars.data ?? []).map((s) => s.message_id)), [stars.data]);
  const reactionsOf = useMemo(() => {
    const map = new Map<string, ReactionSummary[]>();
    for (const r of reactions.data ?? []) {
      const list = map.get(r.message_id) ?? [];
      let chip = list.find((c) => c.emoji === r.emoji);
      if (!chip) {
        chip = { emoji: r.emoji, count: 0, mine: false, names: [] };
        list.push(chip);
      }
      chip.count += 1;
      chip.mine ||= r.user_id === meId;
      chip.names.push(r.user_id === meId ? t('chat.you') : authorOf(r.user_id).name);
      map.set(r.message_id, list);
    }
    return map;
  }, [reactions.data, meId, authorOf, t]);
  const newest = messages[messages.length - 1];

  // A sending copy hides as soon as the saved message is on screen, so it never shows twice.
  const savedTwin = (p: BubbleMessage) =>
    messages.some(
      (m) =>
        m.author_id === meId &&
        m.body === p.body &&
        (m.voice_ms ?? null) === (p.voice_ms ?? null) &&
        Boolean(m.photo_path || m.video_path) === Boolean(p.previewUrl) &&
        Date.parse(m.created_at) >= Date.parse(p.created_at) - 30_000,
    );

  const react = async (m: ChatMessage, emoji: string) => {
    try {
      await setReaction(m.id, emoji);
      await queryClient.invalidateQueries({ queryKey: ['chat_reactions'] });
    } catch (e) {
      toast.error(toAppError(e).message);
    }
  };
  const star = async (m: ChatMessage) => {
    try {
      await toggleStar(m.id);
      await queryClient.invalidateQueries({ queryKey: ['chat_stars'] });
    } catch (e) {
      toast.error(toAppError(e).message);
    }
  };
  const copy = async (m: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(m.body ?? m.voice_text ?? '');
    } catch {
      toast.error(t('chat.actions.copyFailed'));
    }
  };
  const translate = async (m: ChatMessage, target: TranslateTarget) => {
    setTranslations((s) => ({ ...s, [m.id]: { status: 'loading', target } }));
    try {
      const r = await translateMessage(m.id, target);
      setTranslations((s) => ({ ...s, [m.id]: { status: 'done', target, text: r.text } }));
    } catch (e) {
      setTranslations((s) => ({ ...s, [m.id]: { status: 'error', target, text: toAppError(e).message } }));
    }
  };
  const translationOf = (m: ChatMessage) => {
    const tr = translations[m.id];
    if (!tr || tr.hidden) return null;
    return (
      <div className="mt-1 border-t border-black/10 pt-1 text-sm" aria-live="polite">
        <p className="text-xs font-semibold text-muted">
          {t('chat.translation.label', { language: t(`chat.languages.${tr.target}`) })}
        </p>
        <p className={cn('whitespace-pre-wrap break-words', tr.status === 'error' && 'text-danger')}>
          {tr.status === 'loading' ? t('chat.translation.loading') : tr.text}
        </p>
        {tr.status !== 'loading' ? (
          <button
            type="button"
            className="text-xs underline underline-offset-2"
            onClick={() => setTranslations((s) => ({ ...s, [m.id]: { ...tr, hidden: true } }))}
          >
            {t('chat.translation.hide')}
          </button>
        ) : null}
      </div>
    );
  };

  const nearBottom = () => {
    const el = scroller.current;
    return !el || el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
  };
  const scrollToBottom = () => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
    stuck.current = true;
    setShowJump(false);
  };

  const markLatestRead = useCallback(() => {
    if (!newest || document.visibilityState !== 'visible' || !nearBottom()) return;
    if (newest.created_at <= markedUpTo.current) return;
    markedUpTo.current = newest.created_at;
    // DEC-33: the chat notices for what I have now seen are marked read with it.
    void markRead(newest.created_at).then(() =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['chat_unread'] }),
        queryClient.invalidateQueries({ queryKey: ['notifications'] }),
      ]),
    );
  }, [newest, queryClient]);

  // DEC-34: stay at the newest message while photos, videos and maps above it load.
  const stuck = useStickToBottom(scroller, content, markLatestRead, !query.isError);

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
      if (newest.author_id === meId || stuck.current || nearBottom()) scrollToBottom();
      else setShowJump(true);
    }
    lastId.current = newest.id;
  }, [newest, meId, messages.length]);

  useEffect(() => {
    markLatestRead();
  }, [markLatestRead]);

  // My own message appears at the bottom at once, with one tick, while it is sent.
  useEffect(() => {
    if (pending.length > 0) scrollToBottom();
  }, [pending.length]);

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
          // Only the reader scrolling up stops following the newest message: the browser
          // moving the view down as photos load above (scroll anchoring) does not.
          const top = scroller.current?.scrollTop ?? 0;
          if (top < lastTop.current - 2) stuck.current = false;
          lastTop.current = top;
          if (nearBottom()) {
            stuck.current = true;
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
        <ol ref={content} role="log" aria-live="polite" aria-label={t('chat.title')} className="flex flex-col">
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
                  <li className="my-2 flex items-center gap-2 px-3 text-sm font-semibold text-text">
                    <span className="h-px flex-1 bg-accent" aria-hidden />
                    {t('chat.newMessages')}
                    <span className="h-px flex-1 bg-accent" aria-hidden />
                  </li>
                ) : null}
                <MessageBubble
                  message={m}
                  author={authorOf(authorKey(m))}
                  deletedBy={deletedByName(m)}
                  mine={m.author_id === meId}
                  timeZone={timeZone}
                  tick={m.author_id === meId ? tickState(m, meId, memberIds, reads.data ?? []) : undefined}
                  seenNames={
                    m.author_id === meId ? seenBy(m.created_at, meId, reads.data ?? [], (id) => authorOf(id).name) : []
                  }
                  starred={starred.has(m.id)}
                  reactions={reactionsOf.get(m.id) ?? []}
                  onToggleReaction={(emoji) => void react(m, emoji)}
                  quote={
                    m.reply_to_id ? (
                      <QuoteBlock id={m.reply_to_id} loaded={byId.get(m.reply_to_id)} authorOf={authorOf} onJump={onJump} />
                    ) : undefined
                  }
                  media={renderMedia?.(m)}
                  mentionNames={withAi(m.body, (m.mentions ?? []).map((id) => authorOf(id).name))}
                  mentionsMe={(m.mentions ?? []).includes(meId)}
                  translation={translationOf(m)}
                  actions={{
                    onReply: onReply ? () => onReply(m) : undefined,
                    onCopy: () => void copy(m),
                    onEdit: onEdit && canEdit(m, meId) ? () => onEdit(m) : undefined,
                    onPinToggle: onPinToggle ? () => onPinToggle(m) : undefined,
                    onTranslate: (target) => void translate(m, target),
                    onStar: () => void star(m),
                    onReact: (emoji) => void react(m, emoji),
                    onAddToAlbum: m.photo_path && onAddToAlbum ? () => onAddToAlbum(m) : undefined,
                    // DEC-53: any member can delete any message.
                    onDelete: () => onDelete(m),
                  }}
                >
                  {renderBelow?.(m)}
                </MessageBubble>
              </Fragment>
            );
          })}
          {pending.filter((p) => !savedTwin(p)).map((m) => (
            <MessageBubble
              key={m.id}
              message={m}
              author={authorOf(meId)}
              mine
              timeZone={timeZone}
              mentionNames={withAi(m.body, (m.mentions ?? []).map((id) => authorOf(id).name))}
              tick="sending"
              media={
                m.previewUrl && m.previewVideo ? (
                  <video src={m.previewUrl} muted playsInline className="mb-1 max-h-60 w-60 rounded-xl object-cover opacity-80" />
                ) : m.previewUrl ? (
                  <img src={m.previewUrl} alt="" className="mb-1 max-h-60 w-60 rounded-xl object-cover opacity-80" />
                ) : m.voice_ms ? (
                  <p className="py-1 pr-5 text-sm italic">{t('chat.voice.uploading')}</p>
                ) : undefined
              }
              quote={
                m.reply_to_id ? (
                  <QuoteBlock id={m.reply_to_id} loaded={byId.get(m.reply_to_id)} authorOf={authorOf} />
                ) : undefined
              }
            />
          ))}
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
