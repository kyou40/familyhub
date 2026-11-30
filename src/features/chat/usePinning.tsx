import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';
import { useToast } from '@/components/feedback/Toaster';
import { toAppError } from '@/lib/errors';
import { setPin, type ChatMessage } from './api';
import { firstLine } from './PinnedBanner';

/** Pin or unpin; a fourth pin asks which pinned message to unpin first (FR-027). */
export function usePinning(pinned: ChatMessage[]): {
  toggle: (m: ChatMessage) => Promise<void>;
  dialog: ReactNode;
} {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<ChatMessage | null>(null);
  const [choice, setChoice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['chat_messages'] });

  const toggle = async (m: ChatMessage) => {
    try {
      await setPin(m.id, !m.pinned);
      await refresh();
    } catch (e) {
      const err = toAppError(e);
      if (err.code === 'conflict' && err.reason === 'pin_limit') {
        setChoice(null);
        setPending(m);
      } else {
        toast.error(err.message);
      }
    }
  };

  const confirm = async () => {
    if (!pending || !choice) return;
    setBusy(true);
    try {
      await setPin(pending.id, true, choice);
      setPending(null);
      await refresh();
    } catch (e) {
      toast.error(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };

  const dialog = (
    <ConfirmDialog
      open={Boolean(pending)}
      onOpenChange={(o) => !o && setPending(null)}
      title={t('chat.replaceTitle')}
      body={t('chat.replaceBody')}
      confirmLabel={t('chat.replaceConfirm')}
      destructive={false}
      busy={busy}
      onConfirm={() => void confirm()}
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">{t('chat.pinnedHeading')}</legend>
        {pinned.map((p) => (
          <label
            key={p.id}
            className="flex min-h-touch items-center gap-3 rounded-lg border-2 border-border px-3"
          >
            <input
              type="radio"
              name="unpin-choice"
              className="h-5 w-5"
              checked={choice === p.id}
              onChange={() => setChoice(p.id)}
            />
            <span className="truncate">{firstLine(p.body)}</span>
          </label>
        ))}
      </fieldset>
    </ConfirmDialog>
  );

  return { toggle, dialog };
}
