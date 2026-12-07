import { afterEach, describe, expect, it, vi } from 'vitest';
import { decodeImage, fitWithin, FULL_MAX, isHeicFile, THUMB_MAX } from '@/features/album/image';

const heicTo = vi.fn();
vi.mock('heic-to/csp', () => ({ heicTo: (...a: unknown[]) => heicTo(...a) }));

describe('album photo sizes', () => {
  it('shrinks a large phone photo to fit 2048 px, keeping its shape', () => {
    expect(fitWithin(4032, 3024, FULL_MAX)).toEqual({ width: 2048, height: 1536 });
    expect(fitWithin(3024, 4032, FULL_MAX)).toEqual({ width: 1536, height: 2048 });
  });

  it('makes a 480 px thumbnail', () => {
    expect(fitWithin(4032, 3024, THUMB_MAX)).toEqual({ width: 480, height: 360 });
  });

  it('never enlarges a small picture', () => {
    expect(fitWithin(300, 200, FULL_MAX)).toEqual({ width: 300, height: 200 });
  });

  it('keeps at least one pixel on a very thin picture', () => {
    expect(fitWithin(10000, 1, THUMB_MAX)).toEqual({ width: 480, height: 1 });
  });
});

// DEC-41: iPhone photos (HEIC/HEIF) open in browsers that cannot decode them natively.
describe('other image formats', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    heicTo.mockReset();
  });
  const failNative = () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('cannot decode')));
    // jsdom has no object URLs or image decoding: stand-ins that fail as a browser would.
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() });
    Object.defineProperty(HTMLImageElement.prototype, 'decode', {
      configurable: true,
      value: vi.fn().mockRejectedValue(new Error('cannot decode')),
    });
  };

  it('knows a HEIC or HEIF photo by its type or, with no type, its name', () => {
    expect(isHeicFile(new File([], 'a.jpg', { type: 'image/heic' }))).toBe(true);
    expect(isHeicFile(new File([], 'a', { type: 'image/heif' }))).toBe(true);
    expect(isHeicFile(new File([], 'IMG_0001.HEIC', { type: '' }))).toBe(true);
    expect(isHeicFile(new File([], 'b.heif', { type: '' }))).toBe(true);
    expect(isHeicFile(new File([], 'c.jpg', { type: 'image/jpeg' }))).toBe(false);
  });

  it('converts a HEIC photo the browser cannot open', async () => {
    failNative();
    const bitmap = { width: 4032, height: 3024, close: vi.fn() };
    heicTo.mockResolvedValue(bitmap);
    const file = new File([new Uint8Array([1])], 'IMG_0001.HEIC', { type: '' });
    await expect(decodeImage(file)).resolves.toBe(bitmap);
    expect(heicTo).toHaveBeenCalledWith({ blob: file, type: 'bitmap', options: { imageOrientation: 'from-image' } });
  });

  it('uses the browser itself when it can open the photo (Safari opens HEIC)', async () => {
    const native = { width: 10, height: 10, close: vi.fn() };
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue(native));
    await expect(decodeImage(new File([new Uint8Array([1])], 'a.heic', { type: 'image/heic' }))).resolves.toBe(native);
    expect(heicTo).not.toHaveBeenCalled();
  });

  it('does not try the HEIC converter on other files the browser cannot open', async () => {
    failNative();
    await expect(decodeImage(new File([new Uint8Array([1])], 'scan.tiff', { type: 'image/tiff' }))).rejects.toThrow();
    expect(heicTo).not.toHaveBeenCalled();
  });
});
