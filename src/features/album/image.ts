// Photos are shrunk in the browser before upload (DEC-21): a full view of at most
// 2048 px and a 480 px thumbnail, both JPEG. This keeps uploads quick on phones,
// strips location data and other metadata, and keeps the family inside the storage quota.
// Any format the browser opens works; iPhone photos (HEIC/HEIF), which only Safari opens,
// are converted in the page first (DEC-41).
import { isHeicFile } from '@/lib/imageTypes';

export { IMAGE_ACCEPT, isHeicFile } from '@/lib/imageTypes';

export const FULL_MAX = 2048;
export const THUMB_MAX = 480;

/** Scales width × height to fit inside a max × max box, never enlarging. */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Opens a picture: with the browser itself, or with the HEIC converter for an iPhone photo it cannot open. */
export async function decodeImage(file: File): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await decodeNative(file);
  } catch (e) {
    if (!isHeicFile(file)) throw e;
    // Loaded only when needed: it is large (DEC-41). The CSP build needs no eval.
    const { heicTo } = await import('heic-to/csp');
    return heicTo({ blob: file, type: 'bitmap', options: { imageOrientation: 'from-image' } });
  }
}

async function decodeNative(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      // Fall back to an <img>, which some browsers decode more formats with.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function encode(source: CanvasImageSource, w: number, h: number, quality: number): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no canvas');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, w, h);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode failed'))), 'image/jpeg', quality),
  );
}

export type PreparedPhoto = { full: Blob; thumb: Blob; width: number; height: number };

export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  const img = await decodeImage(file);
  const w = 'naturalWidth' in img ? img.naturalWidth : img.width;
  const h = 'naturalHeight' in img ? img.naturalHeight : img.height;
  const full = fitWithin(w, h, FULL_MAX);
  const thumb = fitWithin(w, h, THUMB_MAX);
  const [fullBlob, thumbBlob] = await Promise.all([
    encode(img, full.width, full.height, 0.85),
    encode(img, thumb.width, thumb.height, 0.8),
  ]);
  if ('close' in img) img.close();
  return { full: fullBlob, thumb: thumbBlob, width: full.width, height: full.height };
}
