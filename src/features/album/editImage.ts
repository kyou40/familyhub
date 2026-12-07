// DEC-47: turn and crop an album photo in the browser. The crop is kept as fractions
// (0 to 1) of the turned photo, so it does not change when the preview is resized.

export type Crop = { x: number; y: number; w: number; h: number };
export type Corner = 'nw' | 'ne' | 'sw' | 'se';

export const FULL_CROP: Crop = { x: 0, y: 0, w: 1, h: 1 };
/** The smallest crop: a tenth of the photo each way. */
export const MIN_CROP = 0.1;

const round = (n: number) => Math.round(n * 1e6) / 1e6;
const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), hi);
export const normalTurns = (turns: number) => ((turns % 4) + 4) % 4;

export function rotatedSize(width: number, height: number, turns: number) {
  return normalTurns(turns) % 2 ? { width: height, height: width } : { width, height };
}

export function clampCrop(c: Crop): Crop {
  const w = clamp(c.w, MIN_CROP, 1);
  const h = clamp(c.h, MIN_CROP, 1);
  return { x: round(clamp(c.x, 0, 1 - w)), y: round(clamp(c.y, 0, 1 - h)), w: round(w), h: round(h) };
}

export function moveCrop(c: Crop, dx: number, dy: number): Crop {
  return clampCrop({ ...c, x: c.x + dx, y: c.y + dy });
}

/** Drags one corner; the opposite corner stays where it is. */
export function resizeCrop(c: Crop, corner: Corner, dx: number, dy: number): Crop {
  let left = c.x;
  let top = c.y;
  let right = c.x + c.w;
  let bottom = c.y + c.h;
  if (corner.includes('w')) left = clamp(left + dx, 0, right - MIN_CROP);
  else right = clamp(right + dx, left + MIN_CROP, 1);
  if (corner.includes('n')) top = clamp(top + dy, 0, bottom - MIN_CROP);
  else bottom = clamp(bottom + dy, top + MIN_CROP, 1);
  return { x: round(left), y: round(top), w: round(right - left), h: round(bottom - top) };
}

/** The same crop after a quarter turn of the photo: 1 clockwise, -1 anticlockwise. */
export function turnCrop(c: Crop, dir: 1 | -1): Crop {
  return dir === 1
    ? { x: round(1 - (c.y + c.h)), y: round(c.x), w: c.h, h: c.w }
    : { x: round(c.y), y: round(1 - (c.x + c.w)), w: c.h, h: c.w };
}

export function cropPixels(width: number, height: number, c: Crop) {
  const sx = Math.round(c.x * width);
  const sy = Math.round(c.y * height);
  return {
    sx,
    sy,
    sw: clamp(Math.round(c.w * width), 1, width - sx),
    sh: clamp(Math.round(c.h * height), 1, height - sy),
  };
}

export function isEdited(turns: number, c: Crop): boolean {
  const near = (a: number, b: number) => Math.abs(a - b) < 0.001;
  return normalTurns(turns) !== 0 || !(near(c.x, 0) && near(c.y, 0) && near(c.w, 1) && near(c.h, 1));
}

/** Draws the photo turned by quarter turns (clockwise), cuts it to the crop, as a JPEG. */
export async function renderEdit(
  img: HTMLImageElement,
  turns: number,
  crop: Crop,
  makeCanvas: () => HTMLCanvasElement = () => document.createElement('canvas'),
): Promise<Blob> {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const size = rotatedSize(w, h, turns);
  const turned = makeCanvas();
  turned.width = size.width;
  turned.height = size.height;
  const tctx = turned.getContext('2d');
  if (!tctx) throw new Error('canvas');
  tctx.translate(size.width / 2, size.height / 2);
  tctx.rotate((normalTurns(turns) * Math.PI) / 2);
  tctx.drawImage(img, -w / 2, -h / 2);

  const { sx, sy, sw, sh } = cropPixels(size.width, size.height, crop);
  const out = makeCanvas();
  out.width = sw;
  out.height = sh;
  const octx = out.getContext('2d');
  if (!octx) throw new Error('canvas');
  octx.drawImage(turned, sx, sy, sw, sh, 0, 0, sw, sh);
  return new Promise((resolve, reject) =>
    out.toBlob((b) => (b ? resolve(b) : reject(new Error('encode'))), 'image/jpeg', 0.92),
  );
}
