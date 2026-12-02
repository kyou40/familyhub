import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import * as Dialog from '@radix-ui/react-dialog';
import { ChevronLeft, ChevronRight, ImagePlus, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';
import { EmptyState } from '@/components/feedback/EmptyState';
import { useToast } from '@/components/feedback/Toaster';
import { useReturnFocus } from '@/components/ui/useReturnFocus';
import { useMe } from '@/features/auth/SessionContext';
import { useMembers } from '@/features/family/api';
import { toAppError } from '@/lib/errors';
import { formatDateTime } from '@/lib/time';
import { deletePhoto, setCaption, uploadPhoto, useAlbum, useSignedUrls, type AlbumPhoto } from './api';

const MAX_FILES = 20;

/** The family's shared photo album (DEC-21): everyone in the family sees every photo. */
export function AlbumPage() {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const queryClient = useQueryClient();
  const members = useMembers();
  const album = useAlbum();
  const photos = useMemo(() => album.data ?? [], [album.data]);
  const thumbs = useSignedUrls(photos.map((p) => p.thumb_path));
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<{ done: number; total: number } | null>(null);
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  const nameOf = (id: string | null) =>
    members.data?.find((m) => m.user_id === id)?.display_name ?? t('common.formerMember');

  const onFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).filter((f) => f.type.startsWith('image/') || f.type === '');
    e.target.value = '';
    if (!me.familyId || files.length === 0) return;
    if (files.length > MAX_FILES) toast.error(t('album.tooMany', { max: MAX_FILES }));
    const batch = files.slice(0, MAX_FILES);
    setUploading({ done: 0, total: batch.length });
    let failed = 0;
    for (const file of batch) {
      try {
        await uploadPhoto({ file, familyId: me.familyId, userId: me.id });
      } catch (err) {
        failed += 1;
        const appErr = toAppError(err);
        if (appErr.reason === 'album_full') {
          toast.error(t('album.full'));
          break;
        }
      }
      setUploading((u) => (u ? { ...u, done: u.done + 1 } : u));
    }
    setUploading(null);
    await queryClient.invalidateQueries({ queryKey: ['album_photos'] });
    if (failed) toast.error(t('album.someFailed', { count: failed }));
    else toast.success(t('album.added', { count: batch.length }));
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t('album.title')}</h1>
        <Button onClick={() => input.current?.click()} loading={Boolean(uploading)}>
          {uploading ? null : <ImagePlus className="h-5 w-5" aria-hidden />}
          {uploading ? t('album.uploading', uploading) : t('album.add')}
        </Button>
        <input
          ref={input}
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => void onFiles(e)}
        />
      </div>
      <p className="text-muted">{t('album.intro')}</p>

      {album.isSuccess && photos.length === 0 ? <EmptyState message={t('album.empty')} /> : null}

      <ul className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2">
        {photos.map((p, i) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => setOpenIndex(i)}
              className="group relative block aspect-square w-full overflow-hidden rounded-lg bg-macaron-lavender"
              aria-label={t('album.open', {
                caption: p.caption ?? t('album.photo'),
                name: nameOf(p.uploaded_by),
                date: formatDateTime(p.created_at, me.timeZone),
              })}
            >
              {thumbs.data?.[p.thumb_path] ? (
                <img
                  src={thumbs.data[p.thumb_path]}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform group-hover:scale-105"
                />
              ) : null}
              {p.caption ? (
                <span className="absolute inset-x-0 bottom-0 truncate bg-black/50 px-2 py-1 text-left text-xs text-white">
                  {p.caption}
                </span>
              ) : null}
            </button>
          </li>
        ))}
      </ul>

      {openIndex !== null && photos[openIndex] ? (
        <PhotoViewer
          photos={photos}
          index={openIndex}
          onIndex={setOpenIndex}
          onClose={() => setOpenIndex(null)}
          meId={me.id}
          timeZone={me.timeZone}
          nameOf={nameOf}
        />
      ) : null}
    </div>
  );
}

function PhotoViewer({
  photos,
  index,
  onIndex,
  onClose,
  meId,
  timeZone,
  nameOf,
}: {
  photos: AlbumPhoto[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
  meId: string;
  timeZone: string;
  nameOf: (id: string | null) => string;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const returnFocus = useReturnFocus(true);
  const photo = photos[index]!;
  const full = useSignedUrls([photo.path]);
  const mine = photo.uploaded_by === meId;
  const [caption, setCaptionText] = useState(photo.caption ?? '');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => setCaptionText(photo.caption ?? ''), [photo.id, photo.caption]);

  const go = (step: number) => {
    const next = index + step;
    if (next >= 0 && next < photos.length) onIndex(next);
  };

  const saveCaption = async () => {
    if ((photo.caption ?? '') === caption.trim()) return;
    try {
      await setCaption(photo.id, caption);
      await queryClient.invalidateQueries({ queryKey: ['album_photos'] });
      toast.success(t('album.captionSaved'));
    } catch (e) {
      toast.error(toAppError(e).message);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await deletePhoto(photo.id);
      setConfirming(false);
      onClose();
      await queryClient.invalidateQueries({ queryKey: ['album_photos'] });
      toast.success(t('album.deleted'));
    } catch (e) {
      toast.error(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog.Root open onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/80" />
        <Dialog.Content
          onCloseAutoFocus={returnFocus}
          aria-describedby={undefined}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') go(-1);
            if (e.key === 'ArrowRight') go(1);
          }}
          className="fixed inset-0 z-50 flex flex-col bg-black/90 text-white outline-none"
        >
          <div className="flex items-center gap-2 p-2">
            <Dialog.Title className="min-w-0 flex-1 truncate px-2 text-base font-semibold">
              {t('album.byOn', { name: nameOf(photo.uploaded_by), date: formatDateTime(photo.created_at, timeZone) })}
            </Dialog.Title>
            {mine ? (
              <button
                type="button"
                onClick={() => setConfirming(true)}
                aria-label={t('album.delete')}
                className="flex min-h-touch min-w-touch items-center justify-center rounded-full hover:bg-white/10"
              >
                <Trash2 className="h-5 w-5" aria-hidden />
              </button>
            ) : null}
            <Dialog.Close
              aria-label={t('common.close')}
              className="flex min-h-touch min-w-touch items-center justify-center rounded-full hover:bg-white/10"
            >
              <X className="h-6 w-6" aria-hidden />
            </Dialog.Close>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-2">
            {full.data?.[photo.path] ? (
              <img
                src={full.data[photo.path]}
                alt={photo.caption ?? t('album.photo')}
                className="max-h-full max-w-full object-contain"
              />
            ) : (
              <p>{t('common.loading')}</p>
            )}
            {index > 0 ? (
              <button
                type="button"
                onClick={() => go(-1)}
                aria-label={t('album.previous')}
                className="absolute left-2 flex h-12 w-12 items-center justify-center rounded-full bg-black/50 hover:bg-black/70"
              >
                <ChevronLeft className="h-7 w-7" aria-hidden />
              </button>
            ) : null}
            {index < photos.length - 1 ? (
              <button
                type="button"
                onClick={() => go(1)}
                aria-label={t('album.next')}
                className="absolute right-2 flex h-12 w-12 items-center justify-center rounded-full bg-black/50 hover:bg-black/70"
              >
                <ChevronRight className="h-7 w-7" aria-hidden />
              </button>
            ) : null}
          </div>
          <div className="p-3">
            {mine ? (
              <label className="flex flex-col gap-1 text-sm">
                {t('album.caption')}
                <input
                  value={caption}
                  maxLength={200}
                  onChange={(e) => setCaptionText(e.target.value)}
                  onBlur={() => void saveCaption()}
                  onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
                  placeholder={t('album.captionPlaceholder')}
                  className="min-h-touch rounded-lg border-2 border-white/40 bg-black/40 px-3 text-base text-white"
                />
              </label>
            ) : photo.caption ? (
              <p className="text-base">{photo.caption}</p>
            ) : null}
            <p className="mt-1 text-sm text-white/80">{t('album.position', { n: index + 1, total: photos.length })}</p>
          </div>
          <ConfirmDialog
            open={confirming}
            onOpenChange={setConfirming}
            title={t('album.deleteTitle')}
            body={t('album.deleteBody')}
            confirmLabel={t('album.delete')}
            busy={busy}
            onConfirm={() => void remove()}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
