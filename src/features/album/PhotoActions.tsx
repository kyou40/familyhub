import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Crop, Download, Forward, Reply, Share2, Trash2 } from 'lucide-react';
import { useToast } from '@/components/feedback/Toaster';
import { useMe } from '@/features/auth/SessionContext';
import { sendAlbumPhotoToChat } from '@/features/chat/photos';
import { stageChatPhotos } from '@/features/chat/stagedPhotos';
import { addStrings } from '@/i18n';
import strings from '@/i18n/albumActions.en.json';
import { toAppError } from '@/lib/errors';
import { downloadAlbumPhoto, type AlbumPhoto } from './api';
import { canShareFiles, shareOrDownload } from './share';

addStrings(strings);

type Action = 'reply' | 'forward' | 'share' | 'download';

/**
 * DEC-47: what a member can do with a photo in the album viewer. Everyone can reply in
 * the chat with it, forward it to the chat, share it to another app or download it; the
 * person who added it can also edit (turn, crop) and delete it.
 */
export function PhotoActions({
  photo,
  mine,
  onEdit,
  onDelete,
}: {
  photo: AlbumPhoto;
  mine: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState<Action | null>(null);
  const [sentId, setSentId] = useState<string | null>(null);
  const [canShare] = useState(() => canShareFiles());

  const run = async (action: Action, work: () => Promise<void>) => {
    setBusy(action);
    try {
      await work();
    } catch (e) {
      toast.error(toAppError(e).message);
    } finally {
      setBusy(null);
    }
  };

  const reply = () =>
    run('reply', async () => {
      stageChatPhotos([await downloadAlbumPhoto(photo)]);
      navigate('/');
    });
  const forward = () =>
    run('forward', async () => {
      if (!me.familyId) return;
      await sendAlbumPhotoToChat({ photo, familyId: me.familyId, userId: me.id });
      setSentId(photo.id);
    });
  const share = (download: boolean) =>
    run(download ? 'download' : 'share', async () => {
      await shareOrDownload(await downloadAlbumPhoto(photo), { download });
    });

  const item = (key: string, label: string, icon: ReactNode, onClick: () => void, action?: Action) => (
    <button
      key={key}
      type="button"
      onClick={onClick}
      disabled={busy !== null}
      aria-busy={action !== undefined && busy === action}
      className="flex min-h-touch min-w-[4.5rem] shrink-0 flex-col items-center justify-center gap-1 rounded-lg px-2 py-1 text-xs font-medium hover:bg-white/10 disabled:opacity-60"
    >
      {icon}
      {action !== undefined && busy === action ? t('album.actions.working') : label}
    </button>
  );
  const icon = 'h-5 w-5';

  return (
    <div>
      <div role="group" aria-label={t('album.actions.label')} className="flex flex-wrap gap-1">
        {item('reply', t('album.actions.reply'), <Reply className={icon} aria-hidden />, () => void reply(), 'reply')}
        {item('forward', t('album.actions.forward'), <Forward className={icon} aria-hidden />, () => void forward(), 'forward')}
        {canShare
          ? item('share', t('album.actions.share'), <Share2 className={icon} aria-hidden />, () => void share(false), 'share')
          : null}
        {item('download', t('album.actions.download'), <Download className={icon} aria-hidden />, () => void share(true), 'download')}
        {mine ? item('edit', t('album.actions.edit'), <Crop className={icon} aria-hidden />, onEdit) : null}
        {mine ? item('delete', t('album.actions.delete'), <Trash2 className={icon} aria-hidden />, onDelete) : null}
      </div>
      <p role="status" className="min-h-[1.25rem] px-2 text-sm text-white/90">
        {sentId === photo.id ? t('album.actions.forwarded') : ''}
      </p>
    </div>
  );
}
