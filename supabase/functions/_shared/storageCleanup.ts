// Removes the storage folders queued in storage_removals (review M7): the photos of
// Family database items that are gone. Runtime-agnostic: cleanup-storage and Vitest.

export const MAX_ATTEMPTS = 5;

export type Removal = { id: number; bucket: string; prefix: string; attempts: number };

export type StorageLike = {
  /** Full paths of the files directly in the folder. */
  list(bucket: string, prefix: string): Promise<string[]>;
  remove(bucket: string, paths: string[]): Promise<void>;
};

/** Rows that are finished (removed, or given up on) and rows to try again later. */
export async function runRemovals(rows: Removal[], storage: StorageLike): Promise<{ done: number[]; retry: number[] }> {
  const done: number[] = [];
  const retry: number[] = [];
  for (const r of rows) {
    // A folder is always <family>/<item>; anything else is never removed.
    if (!/^[^/]+\/[^/]+$/.test(r.prefix)) {
      done.push(r.id);
      continue;
    }
    try {
      const paths = await storage.list(r.bucket, r.prefix);
      if (paths.length > 0) await storage.remove(r.bucket, paths);
      done.push(r.id);
    } catch {
      (r.attempts + 1 >= MAX_ATTEMPTS ? done : retry).push(r.id);
    }
  }
  return { done, retry };
}
