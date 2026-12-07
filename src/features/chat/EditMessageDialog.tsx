import { useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { TextAreaField } from '@/components/ui/field';
import { useReturnFocus } from '@/components/ui/useReturnFocus';
import { LIMITS } from '@shared/limits';
import type { ChatMessage } from './api';
import { editedText } from './edit';

/** DEC-56: the author edits the words of a message; it starts with the words as sent. */
export function EditMessageDialog({
  message,
  busy,
  onSave,
  onClose,
}: {
  message: ChatMessage;
  busy: boolean;
  onSave: (body: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(message.body ?? '');
  const box = useRef<HTMLTextAreaElement>(null);
  const returnFocus = useReturnFocus(true);
  const next = editedText(message, draft);
  const save = () => {
    if (next !== null && !busy) onSave(next);
  };
  return (
    <Dialog.Root open onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <Dialog.Content
          onCloseAutoFocus={returnFocus}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            const el = box.current;
            el?.focus();
            el?.setSelectionRange(el.value.length, el.value.length);
          }}
          className="fixed left-1/2 top-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-lg bg-surface p-6 shadow-lg"
        >
          <Dialog.Title className="text-xl font-semibold">{t('chat.editTitle')}</Dialog.Title>
          <Dialog.Description className="text-sm text-muted">{t('chat.editHint')}</Dialog.Description>
          <TextAreaField
            ref={box}
            label={t('chat.editLabel')}
            value={draft}
            maxLength={LIMITS.message.max * 2}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                save();
              }
            }}
          />
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button variant="primary" loading={busy} disabled={next === null} onClick={save}>
              {t('common.save')}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
