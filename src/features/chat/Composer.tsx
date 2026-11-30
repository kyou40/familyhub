import { useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { SendHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/field';
import { useOnline } from '@/components/layout/Banners';
import { toAppError } from '@/lib/errors';
import { charLength } from '@shared/limits';
import { messageSchema } from './schema';

/** Multi-line message box: Enter sends, Shift+Enter adds a line; failed text stays (FR-023). */
export function Composer({ onSend }: { onSend: (body: string) => Promise<void> }) {
  const { t } = useTranslation();
  const online = useOnline();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const length = charLength(text);

  const send = async () => {
    const parsed = messageSchema.safeParse(text);
    if (!parsed.success || sending) return;
    setSending(true);
    setError(null);
    try {
      await onSend(parsed.data);
      setText('');
    } catch (e) {
      const err = toAppError(e);
      setError(err.code === 'offline' ? t('errors.offline.message') : err.message);
    } finally {
      setSending(false);
      box.current?.focus();
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    }
  };

  return (
    <div className="flex flex-col gap-2 border-t border-border bg-surface p-2 sm:p-3">
      {error ? (
        <FormAlert message={error}>
          <Button size="sm" variant="secondary" className="self-start" onClick={() => void send()}>
            {t('common.retry')}
          </Button>
        </FormAlert>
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
          className="max-h-40 min-h-touch flex-1 resize-none rounded-lg border-2 border-border bg-surface px-3 py-2 text-base"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
        />
        <Button
          onClick={() => void send()}
          loading={sending}
          disabled={!online || charLength(text.trim()) === 0 || length > 1000}
          aria-label={t('chat.send')}
        >
          <SendHorizontal className="h-5 w-5" aria-hidden />
          <span className="hidden sm:inline">{t('chat.send')}</span>
        </Button>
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
