import { describe, expect, it } from 'vitest';
import { MAX_ATTEMPTS, runRemovals, type StorageLike } from '@shared/storageCleanup';

const fakeStorage = (files: Record<string, string[]>, failOn: string[] = []): StorageLike & { removed: string[] } => {
  const removed: string[] = [];
  return {
    removed,
    async list(bucket, prefix) {
      if (failOn.includes(prefix)) throw new Error('storage down');
      return (files[`${bucket}:${prefix}`] ?? []).map((name) => `${prefix}/${name}`);
    },
    async remove(_bucket, paths) {
      removed.push(...paths);
    },
  };
};

describe('runRemovals (review M7: photos of items that are gone)', () => {
  it("removes every file in each queued folder and reports the rows as done", async () => {
    const storage = fakeStorage({ 'family-vault:f1/i1': ['a.jpg', 'a_thumb.jpg'], 'family-vault:f1/i2': [] });
    const result = await runRemovals(
      [
        { id: 1, bucket: 'family-vault', prefix: 'f1/i1', attempts: 0 },
        { id: 2, bucket: 'family-vault', prefix: 'f1/i2', attempts: 0 },
      ],
      storage,
    );
    expect(storage.removed).toEqual(['f1/i1/a.jpg', 'f1/i1/a_thumb.jpg']);
    expect(result).toEqual({ done: [1, 2], retry: [] });
  });

  it('keeps a row to try again when storage fails, and gives up after a few tries', async () => {
    const storage = fakeStorage({}, ['f1/i3', 'f1/i4']);
    const result = await runRemovals(
      [
        { id: 3, bucket: 'family-vault', prefix: 'f1/i3', attempts: 0 },
        { id: 4, bucket: 'family-vault', prefix: 'f1/i4', attempts: MAX_ATTEMPTS - 1 },
      ],
      storage,
    );
    expect(result).toEqual({ done: [4], retry: [3] });
  });

  it('never removes outside a folder: an empty or root prefix is skipped', async () => {
    const storage = fakeStorage({ 'family-vault:': ['x.jpg'] });
    const result = await runRemovals([{ id: 5, bucket: 'family-vault', prefix: '', attempts: 0 }], storage);
    expect(storage.removed).toEqual([]);
    expect(result).toEqual({ done: [5], retry: [] });
  });
});
