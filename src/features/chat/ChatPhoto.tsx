import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import * as Dialog from '@radix-ui/react-dialog';
import { ImagePlus, MapPin, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useReturnFocus } from '@/components/ui/useReturnFocus';
import { mapsLink } from '@/features/location/address';
import type { ChatMessage } from './api';
import { useChatPhotoUrl } from './photos';

/** A photo inside a chat bubble; tap to see it large, with Add to album. */
export function ChatPhoto({ message, onAddToAlbum }: { message: ChatMessage; onAddToAlbum: () => void }) {
  const { t } = useTranslation();
  const thumb = useChatPhotoUrl(message.photo_thumb_path);
  const [open, setOpen] = useState(false);
  const full = useChatPhotoUrl(open ? message.photo_path : null);
  const returnFocus = useReturnFocus(open);
  const w = message.photo_w ?? 4;
  const h = message.photo_h ?? 3;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t('chat.photo.open')}
        className="mb-1 block overflow-hidden rounded-xl bg-black/5"
        style={{ width: 'min(15rem, 60vw)', aspectRatio: `${w} / ${h}`, maxHeight: '20rem' }}
      >
        {thumb.data ? <img src={thumb.data} alt="" className="h-full w-full object-cover" /> : null}
      </button>
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/80" />
          <Dialog.Content
            onCloseAutoFocus={returnFocus}
            aria-describedby={undefined}
            className="fixed inset-0 z-50 flex flex-col bg-black/90 text-white outline-none"
          >
            <div className="flex items-center gap-2 p-2">
              <Dialog.Title className="flex-1 px-2 font-semibold">{t('chat.photo.title')}</Dialog.Title>
              <Button
                size="sm"
                onClick={() => {
                  setOpen(false);
                  onAddToAlbum();
                }}
              >
                <ImagePlus className="h-4 w-4" aria-hidden />
                {t('album.addToAlbum')}
              </Button>
              <Dialog.Close
                aria-label={t('common.close')}
                className="flex min-h-touch min-w-touch items-center justify-center rounded-full hover:bg-white/10"
              >
                <X className="h-6 w-6" aria-hidden />
              </Dialog.Close>
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center p-2">
              {full.data ? (
                <img src={full.data} alt={message.body ?? t('chat.photo.title')} className="max-h-full max-w-full object-contain" />
              ) : (
                <p>{t('common.loading')}</p>
              )}
            </div>
            {message.body ? <p className="p-3 text-base">{message.body}</p> : null}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}

/** A shared location inside a chat bubble: the one-line address and a maps link. */
export function ChatLocation({ message }: { message: ChatMessage }) {
  const { t } = useTranslation();
  if (message.loc_lat == null || message.loc_lng == null) return null;
  return (
    <div className="flex min-w-[12rem] flex-col gap-1 py-1 pr-5">
      <p className="flex items-start gap-2 font-medium">
        <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-danger" aria-hidden />
        <span className="break-words">{message.loc_label ?? t('chat.location.pin')}</span>
      </p>
      <a
        href={mapsLink(message.loc_lat, message.loc_lng)}
        target="_blank"
        rel="noopener noreferrer"
        className="self-start text-sm underline underline-offset-4"
      >
        {t('chat.location.open')}
      </a>
    </div>
  );
}
