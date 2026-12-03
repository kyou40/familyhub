import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { useReturnFocus } from '@/components/ui/useReturnFocus';
import { useVaultPhotoUrl, type VaultPhoto } from './photos';

function Thumb({ photo, label, onOpen }: { photo: VaultPhoto; label: string; onOpen: () => void }) {
  const url = useVaultPhotoUrl(photo.thumb);
  return (
    <button type="button" onClick={onOpen} aria-label={label} className="h-20 w-20 overflow-hidden rounded-lg bg-black/5">
      {url.data ? <img src={url.data} alt="" className="h-full w-full object-cover" /> : null}
    </button>
  );
}

/** The photos of an opened item (DEC-26); tap one to see it full size. */
export function VaultPhotos({ photos, title }: { photos: VaultPhoto[]; title: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<VaultPhoto | null>(null);
  const full = useVaultPhotoUrl(open?.full ?? null);
  const returnFocus = useReturnFocus(open !== null);
  if (photos.length === 0) return null;
  return (
    <>
      <ul className="flex flex-wrap gap-2" aria-label={t('vault.photos.title')}>
        {photos.map((p, i) => (
          <li key={p.id}>
            <Thumb photo={p} label={t('vault.photos.open', { n: i + 1, title })} onOpen={() => setOpen(p)} />
          </li>
        ))}
      </ul>
      <Dialog.Root open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/85" />
          <Dialog.Content
            onCloseAutoFocus={returnFocus}
            aria-describedby={undefined}
            className="fixed inset-0 z-50 flex flex-col text-white outline-none"
          >
            <div className="flex items-center gap-2 p-2">
              <Dialog.Title className="flex-1 px-2 font-semibold">{title}</Dialog.Title>
              <Dialog.Close
                aria-label={t('common.close')}
                className="flex min-h-touch min-w-touch items-center justify-center rounded-full hover:bg-white/10"
              >
                <X className="h-6 w-6" aria-hidden />
              </Dialog.Close>
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center p-2">
              {full.data ? (
                <img src={full.data} alt={title} className="max-h-full max-w-full object-contain" />
              ) : (
                <p>{t('common.loading')}</p>
              )}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
