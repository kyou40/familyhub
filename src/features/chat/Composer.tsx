import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AudioLines, AudioLinesOff, SendHorizontal, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/field';
import { useOnline } from '@/components/layout/Banners';
import { toAppError } from '@/lib/errors';
import { cn } from '@/lib/utils';
import { charLength } from '@shared/limits';
import { messageSchema } from './schema';
import { dictationSupported, useDictation, type DictationError } from './useDictation';

/**
 * Multi-line message box: Enter sends, Shift+Enter adds a line. The message shows in the
 * chat at once; if it cannot be sent its text comes back here with Retry (FR-023).
 * The microphone turns speech into text in the box (DEC-21).
 */
export function Composer({
  onSend,
  replyTo = null,
  onCancelReply,
  extras,
}: {
  onSend: (body: string) => Promise<void>;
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
  const box = useRef<HTMLTextAreaElement>(null);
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

  const send = async () => {
    const parsed = messageSchema.safeParse(text);
    if (!parsed.success) return;
    dictation.stop();
    setError(null);
    setText('');
    box.current?.focus();
    try {
      await onSend(parsed.data);
    } catch (e) {
      const err = toAppError(e);
      setText((now) => (now ? now : parsed.data));
      setError(err.code === 'offline' ? t('errors.offline.message') : err.message);
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    }
  };

  const empty = charLength(text.trim()) === 0;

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
      {dictation.listening ? (
        <p role="status" className="flex items-center gap-2 text-sm font-semibold">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-danger" aria-hidden />
          {t('chat.dictation.listening')}
        </p>
      ) : null}
      <div className="flex items-end gap-2">
        <label htmlFor="chat-composer" className="sr-only">
          {t('chat.label')}
        </label>
        <textarea
          id="chat-composer"
          ref={box}
          value={text}
          rows={1}
          maxLength={4000}
          placeholder={t('chat.label')}
          aria-describedby={length > 900 ? 'chat-counter' : undefined}
          className="max-h-40 min-h-touch min-w-0 flex-1 resize-none rounded-lg border-2 border-border bg-surface px-3 py-2 text-base"
          onChange={(e) => setText(e.target.value)}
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
