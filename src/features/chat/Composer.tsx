import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import * as Menu from '@radix-ui/react-dropdown-menu';
import { AudioLines, AudioLinesOff, Camera, Images, Play, Plus, SendHorizontal, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/field';
import { useOnline } from '@/components/layout/Banners';
import { toAppError } from '@/lib/errors';
import { cn } from '@/lib/utils';
import { charLength } from '@shared/limits';
import { checkMessage } from './schema';
import { dictationSupported, useDictation, type DictationError } from './useDictation';
import { Avatar } from '@/components/ui/avatar';
import { AI_MENTION, insertMention, matchMembers, mentionedIds, mentionQuery, type MentionMember } from './mentions';
import { isVideoFile, MAX_PHOTOS_PER_SEND } from './photos';
import { UnsentPhotos } from './unsent';
import { takeStagedPhotos } from './stagedPhotos';
import { IMAGE_ACCEPT } from '@/lib/imageTypes';

const attachItem =
  'flex min-h-touch cursor-pointer items-center gap-3 rounded-xl px-3 text-base outline-none data-[highlighted]:bg-black/5';

/**
 * Multi-line message box: Enter sends, Shift+Enter adds a line. The message shows in the
 * chat at once; if it cannot be sent its text comes back here with Retry (FR-023).
 * The microphone turns speech into text in the box (DEC-21). Typing @ offers the
 * family members to mention (DEC-22).
 */
export function Composer({
  onSend,
  replyTo = null,
  onCancelReply,
  extras,
  members = [],
}: {
  /** Sends the text; with photos, the text is the first photo's caption (DEC-23). */
  onSend: (body: string, mentions: string[], photos?: File[]) => Promise<void>;
  /** Members who can be @mentioned (everyone but me), with their avatar colour. */
  members?: (MentionMember & { color?: string })[];
  /** The message being replied to, shown above the box with a Cancel button. */
  replyTo?: { name: string; text: string } | null;
  onCancelReply?: () => void;
  /** Buttons beside the box, such as the voice message recorder. */
  extras?: ReactNode;
}) {
  const { t } = useTranslation();
  const online = useOnline();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<MentionMember[]>([]);
  const [photos, setPhotos] = useState<{ file: File; url: string }[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const [mention, setMention] = useState<{ start: number; query: string } | null>(null);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLTextAreaElement>(null);
  const matches = mention ? matchMembers(members, mention.query) : [];
  const listOpen = matches.length > 0;
  const textRef = useRef(text);
  textRef.current = text;
  const length = charLength(text);

  const onDictationError = useCallback(
    (e: DictationError) => setError(t(`chat.dictation.errors.${e}`)),
    [t],
  );
  const dictation = useDictation({
    getText: () => textRef.current,
    setText,
    onError: onDictationError,
  });
  const [canDictate] = useState(dictationSupported);

  useEffect(() => {
    if (replyTo) box.current?.focus();
  }, [replyTo]);

  // DEC-47: a photo sent here from the album ("Reply in chat") waits in the tray.
  useEffect(() => {
    const staged = takeStagedPhotos();
    if (!staged.length) return;
    setPhotos((p) => [...p, ...staged.map((file) => ({ file, url: URL.createObjectURL(file) }))].slice(0, MAX_PHOTOS_PER_SEND));
    box.current?.focus();
  }, []);

  const addPhotos = (files: FileList | null) => {
    const list = Array.from(files ?? []).filter((f) => f.type.startsWith('image/') || isVideoFile(f) || f.type === '');
    setPhotos((p) => [...p, ...list.map((file) => ({ file, url: URL.createObjectURL(file) }))].slice(0, MAX_PHOTOS_PER_SEND));
  };
  const removePhoto = (url: string) =>
    setPhotos((p) => {
      URL.revokeObjectURL(url);
      return p.filter((x) => x.url !== url);
    });

  const send = async () => {
    const withPhotos = photos.length > 0;
    const checked = checkMessage(text);
    if (checked === null && !(withPhotos && text.trim() === '')) return;
    const body = checked ?? '';
    const files = photos.map((p) => p.file);
    dictation.stop();
    setError(null);
    setText('');
    setMention(null);
    const mentions = mentionedIds(body, picked);
    const pickedNow = picked;
    setPicked([]);
    photos.forEach((p) => URL.revokeObjectURL(p.url));
    setPhotos([]);
    box.current?.focus();
    try {
      if (withPhotos) await onSend(body, mentions, files);
      else await onSend(body, mentions);
    } catch (e) {
      // Failure keeps the member's work: the text, its mentions and any photos not sent.
      const unsent = e instanceof UnsentPhotos ? e : null;
      const err = toAppError(unsent ? unsent.reason : e);
      const lost = unsent ? unsent.caption : body;
      if (lost) {
        setText((now) => (now ? now : lost));
        setPicked((now) => (now.length ? now : pickedNow));
      }
      if (unsent?.files.length) {
        setPhotos((now) => [...unsent.files.map((file) => ({ file, url: URL.createObjectURL(file) })), ...now].slice(0, MAX_PHOTOS_PER_SEND));
      }
      setError(err.code === 'offline' ? t('errors.offline.message') : err.message);
    }
  };

  const pick = (m: MentionMember) => {
    if (!mention) return;
    const caret = box.current?.selectionStart ?? text.length;
    const next = insertMention(text, mention.start, caret, m.name);
    setText(next.text);
    setPicked((p) => (p.some((x) => x.id === m.id) ? p : [...p, m]));
    setMention(null);
    requestAnimationFrame(() => {
      box.current?.focus();
      box.current?.setSelectionRange(next.caret, next.caret);
    });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (listOpen && !e.nativeEvent.isComposing) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        setActive((i) => (i + (e.key === 'ArrowDown' ? 1 : matches.length - 1)) % matches.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        pick(matches[Math.min(active, matches.length - 1)]!);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setMention(null);
        return;
      }
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    }
  };

  const empty = charLength(text.trim()) === 0 && photos.length === 0;

  return (
    <div className="relative flex flex-col gap-2 border-t border-border bg-surface p-2 sm:p-3">
      {replyTo ? (
        <div className="flex items-start gap-2 rounded-lg border-l-4 border-seen/60 bg-macaron-sky/50 px-3 py-2">
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-semibold">{t('chat.reply.to', { name: replyTo.name })}</p>
            <p className="line-clamp-2 break-words text-muted">{replyTo.text}</p>
          </div>
          <button
            type="button"
            onClick={onCancelReply}
            aria-label={t('chat.reply.cancel')}
            className="flex min-h-touch min-w-touch items-center justify-center rounded-full hover:bg-black/5"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
      ) : null}
      {error ? (
        <FormAlert message={error}>
          {!empty ? (
            <Button size="sm" variant="secondary" className="self-start" onClick={() => void send()}>
              {t('common.retry')}
            </Button>
          ) : null}
        </FormAlert>
      ) : null}
      {photos.length > 0 ? (
        <ul aria-label={t('chat.photo.tray')} className="flex gap-2 overflow-x-auto pb-1">
          {photos.map((p, i) => (
            <li key={p.url} className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-black/5">
              {isVideoFile(p.file) ? (
                <>
                  <video src={p.url} muted playsInline preload="metadata" aria-label={t('chat.video.selected', { n: i + 1 })} className="h-full w-full object-cover" />
                  <Play className="absolute bottom-1 left-1 h-4 w-4 fill-white text-white drop-shadow" aria-hidden />
                </>
              ) : (
                <img src={p.url} alt={t('chat.photo.selected', { n: i + 1 })} className="h-full w-full object-cover" />
              )}
              <button
                type="button"
                onClick={() => removePhoto(p.url)}
                aria-label={t('chat.photo.remove', { n: i + 1 })}
                className="absolute right-0.5 top-0.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {listOpen ? (
        <ul
          id="mention-list"
          role="listbox"
          aria-label={t('chat.mention.list')}
          className="flex max-h-56 flex-col overflow-y-auto rounded-lg border border-border bg-surface p-1 shadow-lg"
        >
          {matches.map((m, i) => (
            <li
              key={m.id}
              id={`mention-${m.id}`}
              role="option"
              aria-selected={i === active}
              className={cn(
                'flex min-h-touch cursor-pointer items-center gap-2 rounded-md px-2',
                i === active ? 'bg-macaron-sky' : 'hover:bg-black/5',
              )}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(m);
              }}
              onMouseEnter={() => setActive(i)}
            >
              <Avatar name={m.name} color={(m as { color?: string }).color ?? 'slate'} size="sm" />
              {m.name}
              {m.id === AI_MENTION.id ? <span className="text-sm text-muted">{t('chat.ai.mentionHint')}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {dictation.listening ? (
        <p role="status" className="flex items-center gap-2 text-sm font-semibold">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-danger" aria-hidden />
          {t('chat.dictation.listening')}
        </p>
      ) : null}
      <div className="flex items-end gap-2">
        {/* DEC-25: the + menu, as in WhatsApp: photos and videos, or the camera. */}
        <Menu.Root modal={false}>
          <Menu.Trigger asChild>
            <Button variant="ghost" size="icon" className="shrink-0" aria-label={t('chat.attach.open')} title={t('chat.attach.open')}>
              <Plus className="h-6 w-6" aria-hidden />
            </Button>
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content
              side="top"
              align="start"
              sideOffset={8}
              collisionPadding={8}
              className="z-50 min-w-[14rem] rounded-2xl border border-border bg-surface p-1.5 shadow-lg"
            >
              <Menu.Item onSelect={() => fileInput.current?.click()} className={attachItem}>
                <Images className="h-5 w-5 text-sky-600" aria-hidden />
                {t('chat.attach.media')}
              </Menu.Item>
              <Menu.Item onSelect={() => cameraInput.current?.click()} className={attachItem}>
                <Camera className="h-5 w-5 text-rose-500" aria-hidden />
                {t('chat.attach.camera')}
              </Menu.Item>
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
        <input
          ref={fileInput}
          type="file"
          accept={`${IMAGE_ACCEPT},video/*`}
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => {
            addPhotos(e.target.files);
            e.target.value = '';
            box.current?.focus();
          }}
        />
        <input
          ref={cameraInput}
          type="file"
          accept={`${IMAGE_ACCEPT},video/*`}
          capture="environment"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => {
            addPhotos(e.target.files);
            e.target.value = '';
            box.current?.focus();
          }}
        />
        <label htmlFor="chat-composer" className="sr-only">
          {t('chat.label')}
        </label>
        <textarea
          id="chat-composer"
          ref={box}
          value={text}
          rows={1}
          maxLength={4000}
          placeholder={photos.length ? t('chat.photo.caption') : t('chat.label')}
          aria-describedby={length > 900 ? 'chat-counter' : undefined}
          aria-autocomplete="list"
          aria-controls={listOpen ? 'mention-list' : undefined}
          aria-activedescendant={listOpen ? `mention-${matches[Math.min(active, matches.length - 1)]!.id}` : undefined}
          className="max-h-40 min-h-touch min-w-0 flex-1 resize-none rounded-lg border-2 border-border bg-surface px-3 py-2 text-base"
          onChange={(e) => {
            setText(e.target.value);
            const q = members.length ? mentionQuery(e.target.value, e.target.selectionStart) : null;
            setMention(q);
            setActive(0);
          }}
          onBlur={() => setMention(null)}
          onKeyDown={onKeyDown}
        />
        {canDictate ? (
          <Button
            variant="ghost"
            size="icon"
            aria-pressed={dictation.listening}
            aria-label={dictation.listening ? t('chat.dictation.stop') : t('chat.dictation.start')}
            title={dictation.listening ? t('chat.dictation.stop') : t('chat.dictation.start')}
            className={cn('shrink-0', dictation.listening && 'bg-macaron-rose')}
            onClick={() => (dictation.listening ? dictation.stop() : dictation.start())}
          >
            {dictation.listening ? (
              <AudioLinesOff className="h-5 w-5" aria-hidden />
            ) : (
              <AudioLines className="h-5 w-5" aria-hidden />
            )}
          </Button>
        ) : null}
        {empty && extras ? (
          extras
        ) : (
          <Button
            className="shrink-0"
            onClick={() => void send()}
            disabled={!online || empty || length > 1000}
            aria-label={t('chat.send')}
          >
            <SendHorizontal className="h-5 w-5" aria-hidden />
            <span className="hidden sm:inline">{t('chat.send')}</span>
          </Button>
        )}
      </div>
      {length > 900 ? (
        <p
          id="chat-counter"
          className={length > 1000 ? 'text-sm text-danger' : 'text-sm text-muted'}
        >
          {t('chat.counter', { count: length })}
        </p>
      ) : null}
    </div>
  );
}
