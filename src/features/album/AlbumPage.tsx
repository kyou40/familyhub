import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import * as Dialog from '@radix-ui/react-dialog';
import { ChevronLeft, ChevronRight, Folder, FolderPlus, ImagePlus, Images, Pencil, Trash2, X } from 'lucide-react';
import { Sheet } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';
import { EmptyState } from '@/components/feedback/EmptyState';
import { useToast } from '@/components/feedback/Toaster';
import { useReturnFocus } from '@/components/ui/useReturnFocus';
import { useMe } from '@/features/auth/SessionContext';
import { useMembers } from '@/features/family/api';
import { toAppError } from '@/lib/errors';
import { formatDateTime } from '@/lib/time';
import {
  createFolder,
  deleteFolder,
  deletePhoto,
  renameFolder,
  setCaption,
  setPhotoFolder,
  uploadPhoto,
  useAlbum,
  useFolders,
  useSignedUrls,
  type AlbumFolder,
  type AlbumPhoto,
} from './api';

const MAX_FILES = 20;

/** New folder or rename: one name field in a sheet. */
function FolderNameSheet({
  open,
  initial,
  title,
  onClose,
  onSave,
}: {
  open: boolean;
  initial: string;
  title: string;
  onClose: () => void;
  onSave: (name: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState(initial);
  const [busy, setBusy] = useState(false);
  useEffect(() => setName(initial), [initial, open]);
  const save = async () => {
    if (!name.trim()) return;
    setBusy(true);
    try {
      await onSave(name.trim());
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()} title={title}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label htmlFor="folder-name" className="font-medium">
          {t('album.folders.name')}
        </label>
        <input
          id="folder-name"
          value={name}
          maxLength={60}
          placeholder={t('album.folders.namePlaceholder')}
          onChange={(e) => setName(e.target.value)}
          className="min-h-touch rounded-lg border-2 border-border bg-surface px-3 text-base"
        />
        <Button type="submit" loading={busy} disabled={!name.trim()} className="self-start">
          {t('common.save')}
        </Button>
      </form>
    </Sheet>
  );
}

/** The family's shared photo album (DEC-21) with folders (DEC-23): everyone in the family sees every photo. */
export function AlbumPage() {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const queryClient = useQueryClient();
  const members = useMembers();
  const album = useAlbum();
  const folders = useFolders();
  const allPhotos = useMemo(() => album.data ?? [], [album.data]);
  const [selected, setSelected] = useState<string | null>(null);
  const [naming, setNaming] = useState<'new' | 'rename' | null>(null);
  const [deletingFolder, setDeletingFolder] = useState(false);
  const current = folders.data?.find((f) => f.id === selected) ?? null;
  const photos = useMemo(
    () => (selected ? allPhotos.filter((p) => p.folder_id === selected) : allPhotos),
    [allPhotos, selected],
  );
  const thumbs = useSignedUrls(allPhotos.map((p) => p.thumb_path));
  const coverOf = (f: AlbumFolder) => allPhotos.find((p) => p.folder_id === f.id);
  const countOf = (f: AlbumFolder) => allPhotos.filter((p) => p.folder_id === f.id).length;

  const refreshFolders = () => queryClient.invalidateQueries({ queryKey: ['album_folders'] });
  const saveFolderName = async (name: string) => {
    try {
      if (naming === 'new') {
        const f = await createFolder(name);
        setSelected(f.id);
      } else if (current) {
        await renameFolder(current.id, name);
        toast.success(t('album.folders.renamed'));
      }
      setNaming(null);
      await refreshFolders();
    } catch (e) {
      toast.error(toAppError(e).message);
    }
  };
  const removeFolder = async () => {
    if (!current) return;
    try {
      await deleteFolder(current.id);
      setDeletingFolder(false);
      setSelected(null);
      await Promise.all([refreshFolders(), queryClient.invalidateQueries({ queryKey: ['album_photos'] })]);
      toast.success(t('album.folders.deleted'));
    } catch (e) {
      toast.error(toAppError(e).message);
    }
  };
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
        await uploadPhoto({ file, familyId: me.familyId, userId: me.id, folderId: selected });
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

      <section aria-labelledby="album-folders" className="flex flex-col gap-2">
        <h2 id="album-folders" className="sr-only">
          {t('album.folders.heading')}
        </h2>
        <ul className="flex gap-3 overflow-x-auto pb-2">
          <li className="shrink-0">
            <button
              type="button"
              onClick={() => setSelected(null)}
              aria-pressed={selected === null}
              className={cn(
                'flex w-32 flex-col overflow-hidden rounded-xl border-2 text-left',
                selected === null ? 'border-text' : 'border-border',
              )}
            >
              <span className="flex h-20 items-center justify-center bg-primary-soft">
                <Images className="h-8 w-8" aria-hidden />
              </span>
              <span className="px-2 pt-1 font-semibold">{t('album.folders.all')}</span>
              <span className="px-2 pb-1 text-sm text-muted">{t('album.folders.count', { count: allPhotos.length })}</span>
            </button>
          </li>
          {(folders.data ?? []).map((f) => {
            const cover = coverOf(f);
            return (
              <li key={f.id} className="shrink-0">
                <button
                  type="button"
                  onClick={() => setSelected(f.id)}
                  aria-pressed={selected === f.id}
                  className={cn(
                    'flex w-32 flex-col overflow-hidden rounded-xl border-2 text-left',
                    selected === f.id ? 'border-text' : 'border-border',
                  )}
                >
                  <span className="flex h-20 items-center justify-center overflow-hidden bg-macaron-lemon/60">
                    {cover && thumbs.data?.[cover.thumb_path] ? (
                      <img src={thumbs.data[cover.thumb_path]} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <Folder className="h-8 w-8" aria-hidden />
                    )}
                  </span>
                  <span className="truncate px-2 pt-1 font-semibold">{f.name}</span>
                  <span className="px-2 pb-1 text-sm text-muted">{t('album.folders.count', { count: countOf(f) })}</span>
                </button>
              </li>
            );
          })}
          <li className="shrink-0">
            <button
              type="button"
              onClick={() => setNaming('new')}
              className="flex h-full min-h-[8.5rem] w-32 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-border text-muted hover:bg-black/5"
            >
              <FolderPlus className="h-7 w-7" aria-hidden />
              {t('album.folders.new')}
            </button>
          </li>
        </ul>
        {current ? (
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="mr-auto text-xl font-semibold">{current.name}</h2>
            <Button size="sm" variant="secondary" onClick={() => setNaming('rename')}>
              <Pencil className="h-4 w-4" aria-hidden />
              {t('album.folders.rename')}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setDeletingFolder(true)}>
              <Trash2 className="h-4 w-4" aria-hidden />
              {t('album.folders.delete')}
            </Button>
          </div>
        ) : null}
      </section>

      {album.isSuccess && photos.length === 0 ? (
        <EmptyState message={current ? t('album.folders.empty') : t('album.empty')} />
      ) : null}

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
      <FolderNameSheet
        open={naming !== null}
        initial={naming === 'rename' ? (current?.name ?? '') : ''}
        title={naming === 'rename' ? t('album.folders.rename') : t('album.folders.new')}
        onClose={() => setNaming(null)}
        onSave={saveFolderName}
      />
      <ConfirmDialog
        open={deletingFolder}
        onOpenChange={setDeletingFolder}
        title={t('album.folders.deleteTitle')}
        body={t('album.folders.deleteBody')}
        confirmLabel={t('album.folders.delete')}
        onConfirm={() => void removeFolder()}
      />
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
  const folders = useFolders();

  useEffect(() => setCaptionText(photo.caption ?? ''), [photo.id, photo.caption]);

  const move = async (folderId: string | null) => {
    try {
      await setPhotoFolder(photo.id, folderId);
      await queryClient.invalidateQueries({ queryKey: ['album_photos'] });
      toast.success(t('album.folders.moved'));
    } catch (e) {
      toast.error(toAppError(e).message);
    }
  };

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
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-sm">
                {t('album.folders.move')}
                <select
                  value={photo.folder_id ?? ''}
                  onChange={(e) => void move(e.target.value || null)}
                  className="min-h-touch rounded-lg border-2 border-white/40 bg-black/40 px-2 text-base text-white"
                >
                  <option value="">{t('album.folders.none')}</option>
                  {(folders.data ?? []).map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-sm text-white/80">{t('album.position', { n: index + 1, total: photos.length })}</p>
            </div>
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
