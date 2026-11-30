import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';
import { useToast } from '@/components/feedback/Toaster';
import { useMe } from '@/features/auth/SessionContext';
import { useMembers } from '@/features/family/api';
import { toAppError } from '@/lib/errors';
import { deleteMessage, sendMessage, type ChatMessage } from './api';
import { Composer } from './Composer';
import { MessageList } from './MessageList';
import type { Author } from './MessageBubble';

/** Home is the family chat (D.3). Slots let later tasks add the pinned banner, cards and reminders. */
export function HomePage({
  banner,
  side,
  onPinToggle,
  renderBelow,
}: {
  banner?: ReactNode;
  side?: ReactNode;
  onPinToggle?: (m: ChatMessage) => void;
  renderBelow?: (m: ChatMessage) => ReactNode;
}) {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const queryClient = useQueryClient();
  const members = useMembers();
  const location = useLocation();
  const [deleting, setDeleting] = useState<ChatMessage | null>(null);
  const [busy, setBusy] = useState(false);

  const joined = (location.state as { joined?: string } | null)?.joined;
  useEffect(() => {
    if (joined) toast.success(t('family.join.joined', { family: joined }));
  }, [joined, toast, t]);

  const authorOf = useCallback(
    (id: string | null): Author => {
      const m = members.data?.find((x) => x.user_id === id);
      return m
        ? { name: m.display_name, color: m.avatar_color }
        : { name: t('common.formerMember'), color: 'slate' };
    },
    [members.data, t],
  );

  const onSend = async (body: string) => {
    if (!me.familyId) return;
    await sendMessage(me.familyId, body);
    await queryClient.invalidateQueries({ queryKey: ['chat_messages'] });
  };

  const onDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await deleteMessage(deleting.id);
      setDeleting(null);
      await queryClient.invalidateQueries({ queryKey: ['chat_messages'] });
    } catch (e) {
      toast.error(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex h-[calc(100dvh-61px-5rem)] min-h-0 sm:h-[calc(100dvh-61px)]">
      <section aria-label={t('chat.title')} className="flex min-w-0 flex-1 flex-col">
        <h1 className="sr-only">{t('chat.title')}</h1>
        {banner}
        <MessageList
          meId={me.id}
          timeZone={me.timeZone}
          authorOf={authorOf}
          onDelete={setDeleting}
          onPinToggle={onPinToggle}
          renderBelow={renderBelow}
        />
        <Composer onSend={onSend} />
      </section>
      {side}
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={t('chat.deleteTitle')}
        body={t('chat.deleteBody')}
        confirmLabel={t('chat.delete')}
        busy={busy}
        onConfirm={() => void onDelete()}
      />
    </div>
  );
}
