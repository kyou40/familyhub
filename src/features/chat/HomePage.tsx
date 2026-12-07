import { lazy, Suspense, useCallback, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';
import { useToast } from '@/components/feedback/Toaster';
import { useMe } from '@/features/auth/SessionContext';
import { useMembers } from '@/features/family/api';
import { toAppError, type AppError } from '@/lib/errors';
import { deleteMessage, editMessage, sendMessage, type ChatMessage } from './api';
import { Composer } from './Composer';
import { UnsentPhotos } from './unsent';
import { MessageList } from './MessageList';
import type { Author, BubbleMessage } from './MessageBubble';
import { removeVoiceFile, sendVoiceMessage } from './voice';

// Loaded on first use (NFR-02): the Starred list and the Add to album sheet.
const StarredButton = lazy(() => import('./StarredSheet').then((m) => ({ default: m.StarredButton })));
const AddToAlbumSheet = lazy(() => import('./AddToAlbumSheet').then((m) => ({ default: m.AddToAlbumSheet })));
import { isVideoFile, removeChatPhotoFiles, sendPhotoMessage } from './photos';
import { AI_MENTION, authorKey } from './mentions';

// NFR-02: the recorder loads just after Home appears; the mic button shows a moment later.
const EditMessageDialog = lazy(async () => ({ default: (await import('./EditMessageDialog')).EditMessageDialog }));
const VoiceRecorder = lazy(async () => ({ default: (await import('./VoiceRecorder')).VoiceRecorder }));
const ChatVideo = lazy(async () => ({ default: (await import('./ChatVideo')).ChatVideo }));
// NFR-02: media bubbles load on first use, keeping Home's first load within budget.
const ChatPhoto = lazy(async () => ({ default: (await import('./ChatPhoto')).ChatPhoto }));
const ChatLocation = lazy(async () => ({ default: (await import('./ChatPhoto')).ChatLocation }));
const VoicePlayer = lazy(async () => ({ default: (await import('./VoicePlayer')).VoicePlayer }));
import { messagePreview } from './preview';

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
  const [deleting, setDeleting] = useState<ChatMessage | null>(null);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [busy, setBusy] = useState(false);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [pending, setPending] = useState<BubbleMessage[]>([]);
  const [albumFor, setAlbumFor] = useState<ChatMessage | null>(null);
  const memberIds = (members.data ?? []).map((m) => m.user_id);

  const authorOf = useCallback(
    (id: string | null): Author => {
      if (id === AI_MENTION.id) return { name: t('chat.ai.name'), color: 'violet', ai: true };
      const m = members.data?.find((x) => x.user_id === id);
      return m
        ? { name: m.display_name, color: m.avatar_color }
        : { name: t('common.formerMember'), color: 'slate' };
    },
    [members.data, t],
  );

  // The message shows at once with one grey tick; on failure it goes back into the box (FR-023).
  const onSend = async (body: string, mentions: string[], photos?: File[]) => {
    if (!me.familyId) return;
    if (photos?.length) return onSendPhotos(body, mentions, photos);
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

  // Each photo or video shows at once with one tick; the text goes with the first one as its caption.
  const onSendPhotos = async (caption: string, mentions: string[], photos: File[]) => {
    if (!me.familyId) return;
    const familyId = me.familyId;
    const quoted = replyTo;
    setReplyTo(null);
    const temps: BubbleMessage[] = photos.map((file, i) => ({
      id: `pending-${Date.now()}-${i}-${Math.random().toString(36).slice(2)}`,
      family_id: familyId,
      kind: 'message',
      body: i === 0 && caption ? caption : null,
      author_id: me.id,
      pinned: false,
      pinned_at: null,
      created_at: new Date(Date.now() + i).toISOString(),
      deleted_at: null,
      reply_to_id: i === 0 ? (quoted?.id ?? null) : null,
      mentions: i === 0 ? mentions : [],
      pending: true,
      previewUrl: URL.createObjectURL(file),
      previewVideo: isVideoFile(file),
    }));
    setPending((p) => [...p, ...temps]);
    const failedFiles: File[] = [];
    let captionLost = false;
    let lastError: AppError | null = null;
    try {
      for (const [i, file] of photos.entries()) {
        try {
          const send = isVideoFile(file) ? (await import('./videos')).sendVideoMessage : sendPhotoMessage;
          await send({
            familyId,
            userId: me.id,
            file,
            caption: i === 0 ? caption : null,
            replyTo: i === 0 ? quoted?.id : null,
            mentions: i === 0 ? mentions : [],
          });
        } catch (e) {
          failedFiles.push(file);
          if (i === 0) captionLost = true;
          lastError = toAppError(e);
        }
      }
      await queryClient.invalidateQueries({ queryKey: ['chat_messages'] });
    } finally {
      setPending((p) => p.filter((m) => !temps.some((x) => x.id === m.id)));
      temps.forEach((x) => x.previewUrl && URL.revokeObjectURL(x.previewUrl));
    }
    // The files that did not go return to the tray, with the caption if it went with them.
    // A single file that failed says why (too big, unreadable); several give a count.
    if (failedFiles.length) {
      const why = lastError!;
      const reason: AppError =
        (failedFiles.length === 1 && why.reason) || why.code === 'offline'
          ? why
          : { ...why, message: t('chat.photo.someFailed', { count: failedFiles.length }) };
      throw new UnsentPhotos(failedFiles, captionLost && caption ? caption : null, reason);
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

  const renderMedia = (m: ChatMessage) => {
    let media: ReactNode = null;
    if (m.voice_path && m.voice_ms) {
      media = <VoicePlayer path={m.voice_path} durationMs={m.voice_ms} messageId={m.id} text={m.voice_text} />;
    } else if (m.photo_path) media = <ChatPhoto message={m} onAddToAlbum={() => setAlbumFor(m)} />;
    else if (m.video_path) media = <ChatVideo message={m} />;
    else if (m.loc_lat != null) media = <ChatLocation message={m} />;
    return media ? <Suspense fallback={null}>{media}</Suspense> : null;
  };

  const onEdit = async (body: string) => {
    if (!editing) return;
    setBusy(true);
    try {
      await editMessage(editing.id, body);
      setEditing(null);
      await queryClient.invalidateQueries({ queryKey: ['chat_messages'] });
    } catch (e) {
      toast.error(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await deleteMessage(deleting.id);
      if (deleting.voice_path) await removeVoiceFile(deleting.voice_path).catch(() => undefined);
      if (deleting.photo_path) await removeChatPhotoFiles(deleting).catch(() => undefined);
      if (deleting.video_path) {
        const { removeChatVideoFiles } = await import('./videos');
        await removeChatVideoFiles(deleting).catch(() => undefined);
      }
      setDeleting(null);
      await queryClient.invalidateQueries({ queryKey: ['chat_messages'] });
    } catch (e) {
      toast.error(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-0 flex-1">
      <section aria-label={t('chat.title')} className="flex min-w-0 flex-1 flex-col">
        <h1 className="sr-only">{t('chat.title')}</h1>
        {banner}
        {onJump ? (
          <div className="flex justify-end px-2 empty:hidden">
            <Suspense fallback={null}>
              <StarredButton timeZone={me.timeZone} authorOf={authorOf} onJump={onJump} />
            </Suspense>
          </div>
        ) : null}
        <MessageList
          meId={me.id}
          timeZone={me.timeZone}
          authorOf={authorOf}
          memberIds={memberIds}
          pending={pending}
          onDelete={setDeleting}
          onEdit={setEditing}
          onPinToggle={onPinToggle}
          onReply={setReplyTo}
          onAddToAlbum={setAlbumFor}
          onJump={onJump}
          renderBelow={renderBelow}
          renderMedia={renderMedia}
        />
        <Composer
          onSend={onSend}
          replyTo={replyTo ? { name: authorOf(authorKey(replyTo)).name, text: messagePreview(replyTo, t) } : null}
          onCancelReply={() => setReplyTo(null)}
          members={[
            { ...AI_MENTION, color: 'violet' },
            ...(members.data ?? [])
              .filter((m) => m.user_id !== me.id)
              .map((m) => ({ id: m.user_id, name: m.display_name, color: m.avatar_color })),
          ]}
          extras={
            <Suspense fallback={null}>
              <VoiceRecorder onSend={onSendVoice} onError={(msg) => toast.error(msg)} />
            </Suspense>
          }
        />
      </section>
      {side}
      {albumFor ? (
        <Suspense fallback={null}>
          <AddToAlbumSheet message={albumFor} onClose={() => setAlbumFor(null)} />
        </Suspense>
      ) : null}
      {editing ? (
        <Suspense fallback={null}>
          <EditMessageDialog
            message={editing}
            busy={busy}
            onSave={(body) => void onEdit(body)}
            onClose={() => setEditing(null)}
          />
        </Suspense>
      ) : null}
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={t('chat.deleteTitle')}
        body={t(deleting?.author_id === me.id ? 'chat.deleteBody' : 'chat.deleteOtherBody')}
        confirmLabel={t('chat.delete')}
        busy={busy}
        onConfirm={() => void onDelete()}
      />
    </div>
  );
}
