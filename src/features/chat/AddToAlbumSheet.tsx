import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { ImagePlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { useToast } from '@/components/feedback/Toaster';
import { useMe } from '@/features/auth/SessionContext';
import { FolderPicker } from '@/features/album/FolderPicker';
import { toAppError } from '@/lib/errors';
import type { ChatMessage } from './api';
import { addChatPhotoToAlbum, useChatPhotoUrl } from './photos';

/** "Add to album": choose a folder (or none) and copy the chat photo there (DEC-23). */
export function AddToAlbumSheet({ message, onClose }: { message: ChatMessage | null; onClose: () => void }) {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [folder, setFolder] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const thumb = useChatPhotoUrl(message?.photo_thumb_path);

  const add = async () => {
    if (!message || !me.familyId) return;
    setBusy(true);
    try {
      await addChatPhotoToAlbum({ message, familyId: me.familyId, userId: me.id, folderId: folder });
      await queryClient.invalidateQueries({ queryKey: ['album_photos'] });
      toast.success(t('album.addedFromChat'));
      onClose();
    } catch (e) {
      toast.error(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={Boolean(message)} onOpenChange={(o) => !o && onClose()} title={t('album.addToAlbum')}>
      {message ? (
        <div className="flex flex-col gap-4">
          {thumb.data ? <img src={thumb.data} alt="" className="max-h-48 self-start rounded-lg object-contain" /> : null}
          <FolderPicker value={folder} onChange={setFolder} id="add-to-album-folder" />
          <div className="flex flex-wrap gap-2">
            <Button loading={busy} onClick={() => void add()}>
              <ImagePlus className="h-5 w-5" aria-hidden />
              {t('album.addToAlbum')}
            </Button>
            <Button variant="secondary" onClick={onClose}>
              {t('common.cancel')}
            </Button>
          </div>
          <Link to="/album" className="text-sm underline underline-offset-4">
            {t('album.openAlbum')}
          </Link>
        </div>
      ) : null}
    </Sheet>
  );
}
