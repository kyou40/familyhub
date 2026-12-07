import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import * as Dialog from '@radix-ui/react-dialog';
import { RotateCcw, RotateCw, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/feedback/Toaster';
import { useMe } from '@/features/auth/SessionContext';
import { toAppError } from '@/lib/errors';
import { downloadAlbumPhoto, saveEditedPhoto, type AlbumPhoto } from './api';
import {
  FULL_CROP,
  isEdited,
  moveCrop,
  normalTurns,
  renderEdit,
  resizeCrop,
  rotatedSize,
  turnCrop,
  type Corner,
  type Crop,
} from './editImage';

const PREVIEW_MAX = 1024;
const STEP = 0.02;
const CORNERS: Corner[] = ['nw', 'ne', 'sw', 'se'];
const cornerPlace: Record<Corner, string> = {
  nw: '-left-3 -top-3 cursor-nwse-resize',
  ne: '-right-3 -top-3 cursor-nesw-resize',
  sw: '-bottom-3 -left-3 cursor-nesw-resize',
  se: '-bottom-3 -right-3 cursor-nwse-resize',
};
const arrow = (key: string): [number, number] | null =>
  ({ ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] })[key] as
    | [number, number]
    | undefined ?? null;

/**
 * DEC-47: the uploader turns a photo in quarter turns and crops it, then saves it as the
 * album photo (same id, caption and folder). Drawn in the browser; nothing leaves the
 * device until Save.
 */
export default function PhotoEditor({ photo, onClose }: { photo: AlbumPhoto; onClose: () => void }) {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [turns, setTurns] = useState(0);
  const [crop, setCrop] = useState<Crop>(FULL_CROP);
  const [saving, setSaving] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; start: Crop; corner: Corner | null } | null>(null);

  const { id, path, created_at: createdAt } = photo;
  // The photo comes down as a file, so the canvas can read it back (no cross-site taint).
  useEffect(() => {
    let url = '';
    let live = true;
    downloadAlbumPhoto({ id, path, created_at: createdAt })
      .then((file) => {
        url = URL.createObjectURL(file);
        const el = new Image();
        el.onload = () => live && setImg(el);
        el.onerror = () => live && toast.error(t('album.edit.failed'));
        el.src = url;
      })
      .catch((e) => live && toast.error(toAppError(e).message));
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, path, createdAt, t, toast]);

  // The preview: the whole photo, turned, at most 1024 px.
  useEffect(() => {
    const c = canvas.current;
    if (!img || !c) return;
    const size = rotatedSize(img.naturalWidth, img.naturalHeight, turns);
    const scale = Math.min(1, PREVIEW_MAX / Math.max(size.width, size.height));
    c.width = Math.round(size.width * scale);
    c.height = Math.round(size.height * scale);
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.translate(size.width / 2, size.height / 2);
    ctx.rotate((normalTurns(turns) * Math.PI) / 2);
    ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  }, [img, turns]);

  const turn = (dir: 1 | -1) => {
    setTurns((n) => n + dir);
    setCrop((c) => turnCrop(c, dir));
  };

  const startDrag = (e: PointerEvent<HTMLElement>, corner: Corner | null) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, start: crop, corner };
  };
  const onDrag = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    const box = frame.current?.getBoundingClientRect();
    if (!d || !box?.width || !box.height) return;
    const dx = (e.clientX - d.x) / box.width;
    const dy = (e.clientY - d.y) / box.height;
    setCrop(d.corner ? resizeCrop(d.start, d.corner, dx, dy) : moveCrop(d.start, dx, dy));
  };
  const endDrag = () => {
    drag.current = null;
  };
  const onKey = (e: KeyboardEvent<HTMLElement>, corner: Corner | null) => {
    const step = arrow(e.key);
    if (!step) return;
    e.preventDefault();
    e.stopPropagation();
    setCrop((c) => (corner ? resizeCrop(c, corner, ...step) : moveCrop(c, ...step)));
  };

  const save = async () => {
    if (!img || !me.familyId) return;
    setSaving(true);
    try {
      const edited = await renderEdit(img, turns, crop);
      await saveEditedPhoto({ photo, edited, familyId: me.familyId, userId: me.id });
      await queryClient.invalidateQueries({ queryKey: ['album_photos'] });
      onClose();
    } catch (e) {
      toast.error(toAppError(e).message);
    } finally {
      setSaving(false);
    }
  };

  const pct = (n: number) => `${n * 100}%`;
  const changed = isEdited(turns, crop);

  return (
    <Dialog.Root open onOpenChange={(o) => !o && !saving && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-black" />
        <Dialog.Content
          aria-describedby="photo-edit-hint"
          // Keys stay here: the viewer behind uses the arrow keys to change photo.
          onKeyDown={(e) => e.stopPropagation()}
          className="fixed inset-0 z-[60] flex flex-col bg-black text-white outline-none"
        >
          <div className="flex items-center gap-2 p-2">
            <Dialog.Title className="min-w-0 flex-1 px-2 text-base font-semibold">{t('album.edit.title')}</Dialog.Title>
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              {t('album.edit.cancel')}
            </Button>
            <Button onClick={() => void save()} disabled={!img || !changed || saving} aria-busy={saving}>
              {saving ? t('album.edit.saving') : t('album.edit.save')}
            </Button>
          </div>
          <p id="photo-edit-hint" className="px-4 text-sm text-white/80">
            {t('album.edit.hint')}
          </p>
          <div className="flex min-h-0 flex-1 items-center justify-center p-6">
            {img ? (
              <div ref={frame} className="relative inline-block max-h-full max-w-full touch-none select-none">
                <canvas
                  ref={canvas}
                  aria-hidden
                  className="block max-h-[calc(100dvh-14rem)] max-w-full"
                />
                <div className="pointer-events-none absolute inset-0 overflow-hidden">
                  <div
                    className="absolute shadow-[0_0_0_9999px_rgba(0,0,0,0.6)]"
                    style={{ left: pct(crop.x), top: pct(crop.y), width: pct(crop.w), height: pct(crop.h) }}
                  />
                </div>
                <div
                  className="absolute"
                  style={{ left: pct(crop.x), top: pct(crop.y), width: pct(crop.w), height: pct(crop.h) }}
                >
                  <button
                    type="button"
                    aria-label={t('album.edit.cropArea')}
                    onPointerDown={(e) => startDrag(e, null)}
                    onPointerMove={onDrag}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    onKeyDown={(e) => onKey(e, null)}
                    className="absolute inset-0 cursor-move border-2 border-white outline-none focus-visible:ring-4 focus-visible:ring-sky-400"
                  />
                  {CORNERS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={t(`album.edit.corner.${c}`)}
                      onPointerDown={(e) => startDrag(e, c)}
                      onPointerMove={onDrag}
                      onPointerUp={endDrag}
                      onPointerCancel={endDrag}
                      onKeyDown={(e) => onKey(e, c)}
                      className={`absolute h-6 w-6 rounded-full border-2 border-black bg-white outline-none focus-visible:ring-4 focus-visible:ring-sky-400 ${cornerPlace[c]}`}
                    />
                  ))}
                </div>
              </div>
            ) : (
              <p>{t('common.loading')}</p>
            )}
          </div>
          <div className="flex flex-wrap justify-center gap-2 p-3">
            <Button variant="secondary" onClick={() => turn(-1)} disabled={!img || saving}>
              <RotateCcw className="h-5 w-5" aria-hidden />
              {t('album.edit.turnLeft')}
            </Button>
            <Button variant="secondary" onClick={() => turn(1)} disabled={!img || saving}>
              <RotateCw className="h-5 w-5" aria-hidden />
              {t('album.edit.turnRight')}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setTurns(0);
                setCrop(FULL_CROP);
              }}
              disabled={!changed || saving}
            >
              <Undo2 className="h-5 w-5" aria-hidden />
              {t('album.edit.reset')}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
