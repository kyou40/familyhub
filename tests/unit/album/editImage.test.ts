import {
  FULL_CROP,
  clampCrop,
  cropPixels,
  isEdited,
  moveCrop,
  renderEdit,
  resizeCrop,
  rotatedSize,
  turnCrop,
} from '@/features/album/editImage';

describe('album photo edit maths (DEC-47)', () => {
  it('a quarter turn swaps width and height; a half turn does not', () => {
    expect(rotatedSize(1600, 1200, 1)).toEqual({ width: 1200, height: 1600 });
    expect(rotatedSize(1600, 1200, 2)).toEqual({ width: 1600, height: 1200 });
    expect(rotatedSize(1600, 1200, 3)).toEqual({ width: 1200, height: 1600 });
  });

  it('keeps the crop inside the photo', () => {
    expect(clampCrop({ x: -0.1, y: 0.5, w: 0.5, h: 0.8 })).toEqual({ x: 0, y: 0.2, w: 0.5, h: 0.8 });
    expect(clampCrop({ x: 0, y: 0, w: 1.4, h: 1 })).toEqual(FULL_CROP);
  });

  it('moving stops at the edges', () => {
    expect(moveCrop({ x: 0.2, y: 0.2, w: 0.5, h: 0.5 }, 0.9, -0.9)).toEqual({ x: 0.5, y: 0, w: 0.5, h: 0.5 });
  });

  it('dragging a corner resizes from the opposite corner, never below the minimum', () => {
    const c = { x: 0.2, y: 0.2, w: 0.5, h: 0.5 };
    const se = resizeCrop(c, 'se', 0.1, 0.1);
    expect(se.x).toBeCloseTo(0.2);
    expect(se.w).toBeCloseTo(0.6);
    expect(se.h).toBeCloseTo(0.6);
    const nw = resizeCrop(c, 'nw', 0.1, 0.2);
    expect(nw.x).toBeCloseTo(0.3);
    expect(nw.y).toBeCloseTo(0.4);
    expect(nw.w).toBeCloseTo(0.4);
    expect(nw.h).toBeCloseTo(0.3);
    const tiny = resizeCrop(c, 'ne', -0.9, 0.9);
    expect(tiny.w).toBeCloseTo(0.1);
    expect(tiny.h).toBeCloseTo(0.1);
    expect(tiny.x).toBeCloseTo(0.2);
    expect(tiny.y + tiny.h).toBeCloseTo(0.7);
  });

  it('turning the photo turns the crop with it', () => {
    const c = { x: 0.1, y: 0.2, w: 0.3, h: 0.4 };
    const right = turnCrop(c, 1);
    expect(right.x).toBeCloseTo(0.4);
    expect(right.y).toBeCloseTo(0.1);
    expect(right.w).toBeCloseTo(0.4);
    expect(right.h).toBeCloseTo(0.3);
    const back = turnCrop(right, -1);
    expect(back.x).toBeCloseTo(0.1);
    expect(back.y).toBeCloseTo(0.2);
    expect(back.w).toBeCloseTo(0.3);
    expect(back.h).toBeCloseTo(0.4);
  });

  it('turns the crop into whole pixels of the turned photo', () => {
    expect(cropPixels(1200, 1600, { x: 0.25, y: 0, w: 0.5, h: 0.5 })).toEqual({ sx: 300, sy: 0, sw: 600, sh: 800 });
  });

  it('knows when nothing was changed', () => {
    expect(isEdited(0, FULL_CROP)).toBe(false);
    expect(isEdited(4, FULL_CROP)).toBe(false);
    expect(isEdited(1, FULL_CROP)).toBe(true);
    expect(isEdited(0, { x: 0.1, y: 0, w: 0.9, h: 1 })).toBe(true);
  });

  it('draws the photo turned, then cut to the crop', async () => {
    const calls: unknown[][] = [];
    const ctx = {
      translate: (...a: unknown[]) => calls.push(['translate', ...a]),
      rotate: (...a: unknown[]) => calls.push(['rotate', ...a]),
      drawImage: (...a: unknown[]) => calls.push(['drawImage', ...a]),
    };
    const canvases: { width: number; height: number }[] = [];
    const make = () => {
      const c = {
        width: 0,
        height: 0,
        getContext: () => ctx,
        toBlob: (cb: (b: Blob | null) => void) => cb(new Blob(['x'], { type: 'image/jpeg' })),
      };
      canvases.push(c);
      return c as unknown as HTMLCanvasElement;
    };
    const img = { naturalWidth: 1600, naturalHeight: 1200 } as HTMLImageElement;
    const blob = await renderEdit(img, 1, { x: 0, y: 0.5, w: 1, h: 0.5 }, make);
    expect(blob.type).toBe('image/jpeg');
    // First the whole photo turned a quarter: 1200 x 1600.
    expect(canvases[0]).toMatchObject({ width: 1200, height: 1600 });
    expect(calls).toContainEqual(['rotate', Math.PI / 2]);
    expect(calls).toContainEqual(['drawImage', img, -800, -600]);
    // Then the bottom half of it: 1200 x 800.
    expect(canvases[1]).toMatchObject({ width: 1200, height: 800 });
    expect(calls).toContainEqual(['drawImage', canvases[0], 0, 800, 1200, 800, 0, 0, 1200, 800]);
  });
});
