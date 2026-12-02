import { describe, expect, it } from 'vitest';
import { fitWithin, FULL_MAX, THUMB_MAX } from '@/features/album/image';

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
