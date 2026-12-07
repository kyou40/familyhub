import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import * as Menu from '@radix-ui/react-dropdown-menu';
import {
  Check,
  CheckCheck,
  ChevronDown,
  Copy,
  ImagePlus,
  Languages,
  Pencil,
  Pin,
  PinOff,
  Reply,
  Sparkles,
  Star,
  StarOff,
  Trash2,
} from 'lucide-react';
import { Avatar } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import { formatTime } from '@/lib/time';
import { REACTIONS, TRANSLATE_TARGETS, type ChatMessage, type TranslateTarget } from './api';
import type { TickState } from './ticks';
import { splitMentions } from './mentions';

export type Author = { name: string; color: string; /** FamilyHub AI (DEC-25). */ ai?: boolean };

export type BubbleMessage = ChatMessage & { pending?: boolean; previewUrl?: string; previewVideo?: boolean };

export type ReactionSummary = { emoji: string; count: number; mine: boolean; names: string[] };

export type BubbleActions = {
  onReply?: () => void;
  onCopy?: () => void;
  /** My own words (DEC-56). */
  onEdit?: () => void;
  onPinToggle?: () => void;
  onTranslate?: (target: TranslateTarget) => void;
  onStar?: () => void;
  onReact?: (emoji: string) => void;
  /** Photos only (DEC-23). */
  onAddToAlbum?: () => void;
  onDelete?: () => void;
};

const LONG_PRESS_MS = 450;
const itemClass =
  'flex min-h-touch cursor-pointer items-center gap-3 rounded-md px-3 outline-none data-[highlighted]:bg-black/5';

/** The message menu: a hover button on PC, a long press on phones (DEC-21). */
function MessageMenu({
  open,
  onOpenChange,
  mine,
  pinned,
  starred,
  myReaction,
  authorName,
  actions,
  hasText,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mine: boolean;
  pinned: boolean;
  starred: boolean;
  myReaction: string | null;
  authorName: string;
  actions: BubbleActions;
  hasText: boolean;
}) {
  const { t } = useTranslation();
  return (
    <Menu.Root open={open} onOpenChange={onOpenChange} modal={false}>
      <Menu.Trigger
        className={cn(
          'absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-white/80 text-muted shadow-sm',
          'opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100',
          '[@media(hover:none)]:pointer-events-none',
        )}
        aria-label={t('chat.menu', { name: authorName })}
      >
        <ChevronDown className="h-4 w-4" aria-hidden />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          align={mine ? 'end' : 'start'}
          sideOffset={4}
          collisionPadding={8}
          className="z-50 min-w-[13rem] rounded-lg border border-border bg-surface p-1 shadow-lg"
        >
          {actions.onReply ? (
            <Menu.Item onSelect={actions.onReply} className={itemClass}>
              <Reply className="h-5 w-5" aria-hidden />
              {t('chat.actions.reply')}
            </Menu.Item>
          ) : null}
          {actions.onCopy && hasText ? (
            <Menu.Item onSelect={actions.onCopy} className={itemClass}>
              <Copy className="h-5 w-5" aria-hidden />
              {t('chat.actions.copy')}
            </Menu.Item>
          ) : null}
          {actions.onEdit ? (
            <Menu.Item onSelect={actions.onEdit} className={itemClass}>
              <Pencil className="h-5 w-5" aria-hidden />
              {t('chat.actions.edit')}
            </Menu.Item>
          ) : null}
          {actions.onPinToggle ? (
            <Menu.Item onSelect={actions.onPinToggle} className={itemClass}>
              {pinned ? <PinOff className="h-5 w-5" aria-hidden /> : <Pin className="h-5 w-5" aria-hidden />}
              {pinned ? t('chat.unpin') : t('chat.pin')}
            </Menu.Item>
          ) : null}
          {actions.onTranslate && hasText ? (
            <Menu.Sub>
              <Menu.SubTrigger className={itemClass}>
                <Languages className="h-5 w-5" aria-hidden />
                {t('chat.actions.translate')}
              </Menu.SubTrigger>
              <Menu.Portal>
                <Menu.SubContent
                  sideOffset={4}
                  collisionPadding={8}
                  className="z-50 min-w-[11rem] rounded-lg border border-border bg-surface p-1 shadow-lg"
                >
                  {TRANSLATE_TARGETS.map((target) => (
                    <Menu.Item key={target} onSelect={() => actions.onTranslate?.(target)} className={itemClass}>
                      {t(`chat.languages.${target}`)}
                    </Menu.Item>
                  ))}
                </Menu.SubContent>
              </Menu.Portal>
            </Menu.Sub>
          ) : null}
          {actions.onStar ? (
            <Menu.Item onSelect={actions.onStar} className={itemClass}>
              {starred ? <StarOff className="h-5 w-5" aria-hidden /> : <Star className="h-5 w-5" aria-hidden />}
              {starred ? t('chat.actions.unstar') : t('chat.actions.star')}
            </Menu.Item>
          ) : null}
          {actions.onReact ? (
            <Menu.Group aria-label={t('chat.actions.react')} className="flex justify-between gap-0.5 px-1 py-1">
              {REACTIONS.map((emoji) => (
                <Menu.Item
                  key={emoji}
                  onSelect={() => actions.onReact?.(emoji)}
                  aria-label={t('chat.actions.reactWith', { emoji })}
                  className={cn(
                    'flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-xl outline-none data-[highlighted]:bg-black/5',
                    myReaction === emoji && 'bg-macaron-sky',
                  )}
                >
                  {emoji}
                </Menu.Item>
              ))}
            </Menu.Group>
          ) : null}
          {actions.onAddToAlbum ? (
            <Menu.Item onSelect={actions.onAddToAlbum} className={itemClass}>
              <ImagePlus className="h-5 w-5" aria-hidden />
              {t('album.addToAlbum')}
            </Menu.Item>
          ) : null}
          {actions.onDelete ? (
            <Menu.Item onSelect={actions.onDelete} className={cn(itemClass, 'text-danger')}>
              <Trash2 className="h-5 w-5" aria-hidden />
              {t('chat.delete')}
            </Menu.Item>
          ) : null}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

function Ticks({ state, seenNames }: { state: TickState; seenNames: string[] }) {
  const { t } = useTranslation();
  const label =
    state === 'sending'
      ? t('chat.ticks.sending')
      : state === 'seen'
        ? t('chat.ticks.seen')
        : seenNames.length
          ? t('chat.ticks.seenBy', { names: seenNames.join(', ') })
          : t('chat.ticks.sent');
  const Icon = state === 'sending' ? Check : CheckCheck;
  return (
    <span role="img" aria-label={label} title={label} className="inline-flex">
      <Icon className={cn('h-4 w-4', state === 'seen' ? 'text-seen' : 'text-muted')} aria-hidden />
    </span>
  );
}

export function MessageBubble({
  message,
  author,
  mine,
  timeZone,
  tick,
  seenNames = [],
  starred = false,
  reactions = [],
  quote,
  translation,
  media,
  mentionNames = [],
  mentionsMe = false,
  actions = {},
  onToggleReaction,
  deletedBy,
  children,
}: {
  message: BubbleMessage;
  author: Author;
  mine: boolean;
  timeZone: string;
  /** Ticks on my own messages. */
  tick?: TickState;
  seenNames?: string[];
  starred?: boolean;
  reactions?: ReactionSummary[];
  /** The quoted message, when this one is a reply. */
  quote?: ReactNode;
  translation?: ReactNode;
  /** A voice message player, shown inside the bubble. */
  media?: ReactNode;
  /** Names of the members @mentioned, highlighted in the text (DEC-22). */
  mentionNames?: string[];
  mentionsMe?: boolean;
  actions?: BubbleActions;
  onToggleReaction?: (emoji: string) => void;
  /** Who deleted it, when someone other than its author did (DEC-53). */
  deletedBy?: string;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const press = useRef<{ timer: number; x: number; y: number } | null>(null);
  const time = formatTime(message.created_at, timeZone);

  if (message.kind === 'system') {
    return (
      <li id={`msg-${message.id}`} className="my-1 px-4 text-center text-sm text-muted">
        {message.body} · <time dateTime={message.created_at}>{time}</time>
      </li>
    );
  }

  const deleted = Boolean(message.deleted_at);
  const edited = Boolean(message.edited_at) && !deleted;
  const hasMenu = !deleted && !message.pending && Object.values(actions).some(Boolean);
  const isPhoto = Boolean(message.photo_path || message.video_path || message.previewUrl);
  // The time sits inside the last line of text, as in WhatsApp (DEC-24); a spacer the
  // width of the time keeps the text from running under it.
  const footer = (
    <span className="absolute bottom-1 right-2 flex items-center gap-1 whitespace-nowrap text-[0.6875rem] leading-none text-muted">
      {message.pinned ? <Pin className="h-3 w-3" aria-label={t('status.pinned')} /> : null}
      {starred ? <Star className="h-3 w-3 fill-current" aria-label={t('chat.starred')} /> : null}
      {edited ? <span>{t('chat.edited')}</span> : null}
      <time dateTime={message.created_at}>{time}</time>
      {mine && tick && !deleted ? <Ticks state={tick} seenNames={seenNames} /> : null}
    </span>
  );
  const spacerWidth = (mine ? 4.9 : 3.6) + (message.pinned ? 0.9 : 0) + (starred ? 0.9 : 0) + (edited ? 2.4 : 0);
  const spacer = <span aria-hidden className="inline-block" style={{ width: `${spacerWidth}rem` }} />;
  const myReaction = reactions.find((r) => r.mine)?.emoji ?? null;

  const cancelPress = () => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
  };
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!hasMenu || e.pointerType === 'mouse') return;
    if ((e.target as HTMLElement).closest('button, a, audio')) return;
    const timer = window.setTimeout(() => {
      press.current = null;
      navigator.vibrate?.(10);
      setMenuOpen(true);
    }, LONG_PRESS_MS);
    press.current = { timer, x: e.clientX, y: e.clientY };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (press.current && Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) > 10) cancelPress();
  };

  return (
    <li
      id={`msg-${message.id}`}
      className={cn('flex gap-2 px-3 py-0.5', mine ? 'flex-row-reverse' : 'flex-row')}
    >
      {mine ? null : author.ai ? (
        <span aria-hidden className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-macaron-lavender text-text">
          <Sparkles className="h-4 w-4" />
        </span>
      ) : (
        <Avatar name={author.name} color={author.color} size="sm" className="mt-0.5" />
      )}
      <div className={cn('flex max-w-[80%] flex-col gap-1', mine ? 'items-end' : 'items-start')}>
        <div
          className={cn(
            'group relative rounded-lg px-2 pb-1.5 pt-1 shadow-sm',
            '[@media(hover:none)]:select-none [-webkit-touch-callout:none]',
            mine ? 'rounded-tr-none bg-bubble-mine' : 'rounded-tl-none bg-bubble-other',
            mentionsMe && 'ring-2 ring-macaron-peach',
            deleted && 'italic text-muted',
            message.pending && 'opacity-80',
          )}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={cancelPress}
          onPointerCancel={cancelPress}
          onPointerLeave={cancelPress}
          onContextMenu={(e) => {
            if (hasMenu && window.matchMedia?.('(hover: none)').matches) e.preventDefault();
          }}
        >
          {/* The tail: a small corner pointing at the sender. */}
          <span
            aria-hidden
            className={cn(
              'absolute top-0 h-3 w-2',
              mine
                ? '-right-2 bg-bubble-mine [clip-path:polygon(0_0,100%_0,0_100%)]'
                : '-left-2 bg-bubble-other [clip-path:polygon(100%_0,0_0,100%_100%)]',
            )}
          />
          {mine ? (
            <span className="sr-only">{t('chat.you')}</span>
          ) : (
            <p className="pr-6 text-[0.8125rem] font-semibold leading-snug">{author.name}</p>
          )}
          {quote}
          {/* A photo comes first and its caption below it (DEC-23). */}
          {isPhoto ? media : null}
          {deleted ? (
            <p className="italic">
              {deletedBy ? t('chat.deletedBy', { name: deletedBy }) : t('chat.deleted')}
              {spacer}
            </p>
          ) : message.body ? (
            // Plain text, line breaks kept, links not clickable (FR-022).
            <p className="whitespace-pre-wrap break-words">
              {splitMentions(message.body, mentionNames).map((part, i) =>
                part.mention ? (
                  <span key={i} className="rounded bg-white/70 px-0.5 font-semibold text-seen">
                    {part.text}
                  </span>
                ) : (
                  part.text
                ),
              )}
              {spacer}
            </p>
          ) : null}
          {isPhoto ? null : media}
          {translation}
          {/* Media without text needs a line of its own for the time. */}
          {!message.body && !deleted ? <span aria-hidden className="block h-3.5" /> : null}
          {footer}
          {hasMenu ? (
            <MessageMenu
              open={menuOpen}
              onOpenChange={setMenuOpen}
              mine={mine}
              pinned={message.pinned}
              starred={starred}
              myReaction={myReaction}
              authorName={author.name}
              actions={actions}
              hasText={Boolean(message.body ?? message.voice_text)}
            />
          ) : null}
        </div>
        {reactions.length > 0 && !deleted ? (
          <ul className={cn('-mt-2 flex flex-wrap gap-1', mine ? 'mr-2 justify-end' : 'ml-2')}>
            {reactions.map((r) => (
              <li key={r.emoji}>
                <button
                  type="button"
                  onClick={() => onToggleReaction?.(r.emoji)}
                  title={r.names.join(', ')}
                  aria-label={t('chat.reactionChip', { emoji: r.emoji, count: r.count, names: r.names.join(', ') })}
                  aria-pressed={r.mine}
                  className={cn(
                    'flex min-h-[32px] items-center gap-1 rounded-full border bg-surface px-2 text-sm shadow-sm',
                    r.mine ? 'border-seen' : 'border-border',
                  )}
                >
                  <span aria-hidden>{r.emoji}</span>
                  {r.count > 1 ? <span>{r.count}</span> : null}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {children}
      </div>
    </li>
  );
}
