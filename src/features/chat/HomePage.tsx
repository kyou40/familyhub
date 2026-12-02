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
import type { Author, BubbleMessage } from './MessageBubble';
import { StarredButton } from './StarredSheet';
import { VoicePlayer } from './VoicePlayer';
import { VoiceRecorder } from './VoiceRecorder';
import { removeVoiceFile, sendVoiceMessage } from './voice';

/** Home is the family chat (D.3). Slots let later tasks add the pinned banner, cards and reminders. */
export function HomePage({
  banner,
  side,
  onPinToggle,
  onJump,
  renderBelow,
}: {
  banner?: ReactNode;
  side?: ReactNode;
  onPinToggle?: (m: ChatMessage) => void;
  onJump?: (id: string) => void;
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
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [pending, setPending] = useState<BubbleMessage[]>([]);
  const memberIds = (members.data ?? []).map((m) => m.user_id);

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

  // The message shows at once with one grey tick; on failure it goes back into the box (FR-023).
  const onSend = async (body: string, mentions: string[]) => {
    if (!me.familyId) return;
    const quoted = replyTo;
    const temp: BubbleMessage = {
      id: `pending-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      family_id: me.familyId,
      kind: 'message',
      body,
      author_id: me.id,
      pinned: false,
      pinned_at: null,
      created_at: new Date().toISOString(),
      deleted_at: null,
      reply_to_id: quoted?.id ?? null,
      mentions,
      pending: true,
    };
    setPending((p) => [...p, temp]);
    setReplyTo(null);
    try {
      await sendMessage(me.familyId, body, quoted?.id, mentions);
      await queryClient.invalidateQueries({ queryKey: ['chat_messages'] });
    } catch (e) {
      setReplyTo(quoted);
      throw e;
    } finally {
      setPending((p) => p.filter((m) => m.id !== temp.id));
    }
  };

  const onSendVoice = async (blob: Blob, ext: string, durationMs: number) => {
    if (!me.familyId) return;
    const quoted = replyTo;
    const temp: BubbleMessage = {
      id: `pending-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      family_id: me.familyId,
      kind: 'message',
      body: null,
      author_id: me.id,
      pinned: false,
      pinned_at: null,
      created_at: new Date().toISOString(),
      deleted_at: null,
      reply_to_id: quoted?.id ?? null,
      voice_ms: durationMs,
      pending: true,
    };
    setPending((p) => [...p, temp]);
    setReplyTo(null);
    try {
      await sendVoiceMessage({ familyId: me.familyId, userId: me.id, blob, ext, durationMs, replyTo: quoted?.id });
      await queryClient.invalidateQueries({ queryKey: ['chat_messages'] });
    } catch (e) {
      setReplyTo(quoted);
      throw e;
    } finally {
      setPending((p) => p.filter((m) => m.id !== temp.id));
    }
  };

  const renderMedia = (m: ChatMessage) =>
    m.voice_path && m.voice_ms ? <VoicePlayer path={m.voice_path} durationMs={m.voice_ms} /> : null;

  const onDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await deleteMessage(deleting.id);
      if (deleting.voice_path) await removeVoiceFile(deleting.voice_path).catch(() => undefined);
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
        {onJump ? (
          <div className="flex justify-end px-2 empty:hidden">
            <StarredButton timeZone={me.timeZone} authorOf={authorOf} onJump={onJump} />
          </div>
        ) : null}
        <MessageList
          meId={me.id}
          timeZone={me.timeZone}
          authorOf={authorOf}
          memberIds={memberIds}
          pending={pending}
          onDelete={setDeleting}
          onPinToggle={onPinToggle}
          onReply={setReplyTo}
          onJump={onJump}
          renderBelow={renderBelow}
          renderMedia={renderMedia}
        />
        <Composer
          onSend={onSend}
          replyTo={replyTo ? { name: authorOf(replyTo.author_id).name, text: replyTo.body ?? t('chat.voice.label') } : null}
          onCancelReply={() => setReplyTo(null)}
          members={(members.data ?? [])
            .filter((m) => m.user_id !== me.id)
            .map((m) => ({ id: m.user_id, name: m.display_name, color: m.avatar_color }))}
          extras={<VoiceRecorder onSend={onSendVoice} onError={(msg) => toast.error(msg)} />}
        />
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
