// DEC-40: each release replaces the page files (their names carry a hash) and the
// service worker drops the old ones. A tab opened before the release then fails to load
// a page it has not opened yet. Reloading once picks up the new release; a second failure
// within 30 seconds is a real problem, so it is shown instead of reloading in a loop.

const KEY = 'fh.chunkReload';
const WINDOW_MS = 30_000;

const PATTERNS = [
  /Failed to fetch dynamically imported module/i,
  /Importing a module script failed/i,
  /error loading dynamically imported module/i,
  /Unable to preload CSS/i,
];

/** True when an error means a page file could not be loaded (usually after a release). */
export function isChunkLoadError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (error.name === 'ChunkLoadError') return true;
  return PATTERNS.some((p) => p.test(error.message));
}

type Store = { getItem(key: string): string | null; setItem(key: string, value: string): void };

/** Reloads the page unless it already did so in the last 30 seconds; true when it reloads. */
export function reloadForNewVersion({
  storage = window.sessionStorage as Store,
  now = Date.now(),
  reload = () => window.location.reload(),
}: { storage?: Store; now?: number; reload?: () => void } = {}): boolean {
  try {
    const last = Number(storage.getItem(KEY) ?? 0);
    if (now - last < WINDOW_MS) return false;
    storage.setItem(KEY, String(now));
  } catch {
    return false; // cannot remember the attempt: do not risk a reload loop
  }
  reload();
  return true;
}

/** Wraps a dynamic import: on a missing page file it reloads once and waits for the reload. */
export function retryImport<T>(load: () => Promise<T>): () => Promise<T> {
  return () =>
    load().catch((error: unknown) => {
      if (isChunkLoadError(error) && reloadForNewVersion()) return new Promise<T>(() => undefined);
      throw error;
    });
}
