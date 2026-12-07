import { isChunkLoadError, reloadForNewVersion } from '@/lib/chunkReload';

// DEC-40: a tab opened before a release asks for page files the release removed.
describe('isChunkLoadError', () => {
  it.each([
    'Failed to fetch dynamically imported module: https://x/familyhub/assets/DashboardPage-CJs8cdYT.js',
    'Importing a module script failed.',
    'error loading dynamically imported module: https://x/a.js',
    'Unable to preload CSS for /familyhub/assets/a.css',
  ])('knows %s', (message) => {
    expect(isChunkLoadError(new TypeError(message))).toBe(true);
  });

  it('knows a ChunkLoadError by name', () => {
    const e = new Error('Loading chunk 3 failed');
    e.name = 'ChunkLoadError';
    expect(isChunkLoadError(e)).toBe(true);
  });

  it('leaves other errors alone', () => {
    expect(isChunkLoadError(new TypeError("Cannot read properties of undefined (reading 'map')"))).toBe(false);
    expect(isChunkLoadError('Failed to fetch')).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
  });
});

describe('reloadForNewVersion', () => {
  const memory = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  };

  it('reloads the first time, not again within 30 seconds, and again after', () => {
    const storage = memory();
    const reload = vi.fn();
    expect(reloadForNewVersion({ storage, now: 1_000_000, reload })).toBe(true);
    expect(reloadForNewVersion({ storage, now: 1_000_000 + 29_000, reload })).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(reloadForNewVersion({ storage, now: 1_000_000 + 31_000, reload })).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('does not reload when the time cannot be remembered, so it never loops', () => {
    const reload = vi.fn();
    const storage = { getItem: () => null, setItem: () => { throw new Error('blocked'); } };
    expect(reloadForNewVersion({ storage, now: 1, reload })).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});
