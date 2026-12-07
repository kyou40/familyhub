import type { AlbumPhoto } from '@/features/album/api';

// One fake Storage: files per bucket, plus every call made.
const files = new Map<string, Blob>();
const log: string[] = [];
const inserted: Record<string, unknown>[] = [];
let insertError: Error | null = null;
const bucket = (name: string) => ({
  upload: vi.fn(async (path: string, body: Blob) => {
    log.push(`upload ${name}/${path}`);
    files.set(`${name}/${path}`, body);
    return { error: null };
  }),
  download: vi.fn(async (path: string) => {
    log.push(`download ${name}/${path}`);
    const data = files.get(`${name}/${path}`);
    return data ? { data, error: null } : { data: null, error: new Error('missing') };
  }),
  remove: vi.fn(async (paths: string[]) => {
    for (const p of paths) {
      log.push(`remove ${name}/${p}`);
      files.delete(`${name}/${p}`);
    }
    return { error: null };
  }),
});
vi.mock('@/lib/supabase', () => ({
  supabase: {
    storage: { from: (name: string) => bucket(name) },
    from: () => ({
      insert: async (row: Record<string, unknown>) => {
        inserted.push(row);
        return insertError ? { data: null, error: insertError } : { data: null, error: null };
      },
    }),
  },
}));
const rpc = vi.fn();
vi.mock('@/lib/rpc', () => ({ rpc: (...a: unknown[]) => rpc(...a), unwrap: (r: { data: unknown; error: unknown }) => {
  if (r.error) throw r.error;
  return r.data;
} }));
vi.mock('@/features/album/image', () => ({
  preparePhoto: vi.fn(async () => ({
    full: new Blob(['full'], { type: 'image/jpeg' }),
    thumb: new Blob(['thumb'], { type: 'image/jpeg' }),
    width: 1200,
    height: 1600,
  })),
}));

const { saveEditedPhoto, downloadAlbumPhoto } = await import('@/features/album/api');
const { sendAlbumPhotoToChat } = await import('@/features/chat/photos');
const { stageChatPhotos, takeStagedPhotos } = await import('@/features/chat/stagedPhotos');

const photo: AlbumPhoto = {
  id: 'p1',
  family_id: 'fam',
  uploaded_by: 'me',
  path: 'fam/me/old.jpg',
  thumb_path: 'fam/me/old_thumb.jpg',
  caption: 'Beach',
  width: 1600,
  height: 1200,
  created_at: '2026-12-07T03:00:00Z',
  folder_id: null,
};

beforeEach(() => {
  files.clear();
  log.length = 0;
  inserted.length = 0;
  insertError = null;
  rpc.mockReset();
  files.set('family-album/fam/me/old.jpg', new Blob(['old'], { type: 'image/jpeg' }));
  files.set('family-album/fam/me/old_thumb.jpg', new Blob(['oldt'], { type: 'image/jpeg' }));
});

describe('saving an edited album photo (DEC-47)', () => {
  it('uploads the new files, points the photo at them, then removes the old ones', async () => {
    rpc.mockResolvedValue(['fam/me/old.jpg', 'fam/me/old_thumb.jpg']);
    await saveEditedPhoto({ photo, edited: new Blob(['e'], { type: 'image/jpeg' }), familyId: 'fam', userId: 'me' });
    const [name, args] = rpc.mock.calls[0]!;
    expect(name).toBe('replace_album_photo');
    expect(args).toMatchObject({ p_id: 'p1', p_width: 1200, p_height: 1600 });
    const id = (args as { p_new: string }).p_new;
    expect(log).toEqual([
      `upload family-album/fam/me/${id}.jpg`,
      `upload family-album/fam/me/${id}_thumb.jpg`,
      'remove family-album/fam/me/old.jpg',
      'remove family-album/fam/me/old_thumb.jpg',
    ]);
  });

  it('keeps the old photo and removes the new files when saving fails', async () => {
    rpc.mockRejectedValue(new Error('forbidden'));
    await expect(
      saveEditedPhoto({ photo, edited: new Blob(['e']), familyId: 'fam', userId: 'me' }),
    ).rejects.toThrow('forbidden');
    expect(files.has('family-album/fam/me/old.jpg')).toBe(true);
    expect([...files.keys()].filter((k) => !k.includes('old'))).toEqual([]);
  });

  it('downloads the full photo as a named JPEG file', async () => {
    const file = await downloadAlbumPhoto({ ...photo, id: 'abcdef12-0000' });
    expect(file.name).toBe('familyhub-2026-12-07-abcdef12.jpg');
    expect(file.type).toBe('image/jpeg');
  });
});

describe('forwarding an album photo to the chat (DEC-47)', () => {
  it('copies both files into the chat bucket and posts them with no text', async () => {
    await sendAlbumPhotoToChat({ photo, familyId: 'fam', userId: 'me' });
    const ups = log.filter((l) => l.startsWith('upload chat-photo/fam/me/'));
    expect(ups).toHaveLength(2);
    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toMatchObject({ family_id: 'fam', photo_w: 1600, photo_h: 1200, body: null });
    expect(String(inserted[0]!.photo_path)).toMatch(/^fam\/me\/[\w-]+\.jpg$/);
    expect(String(inserted[0]!.photo_thumb_path)).toMatch(/^fam\/me\/[\w-]+_thumb\.jpg$/);
    // The album keeps its own copy.
    expect(files.has('family-album/fam/me/old.jpg')).toBe(true);
  });

  it('removes the copies when the message cannot be posted', async () => {
    insertError = new Error('offline');
    await expect(sendAlbumPhotoToChat({ photo, familyId: 'fam', userId: 'me' })).rejects.toThrow();
    expect([...files.keys()].some((k) => k.startsWith('chat-photo/'))).toBe(false);
  });
});

describe('a photo waiting for the chat box (DEC-47)', () => {
  it('is handed over once', () => {
    const f = new File(['x'], 'a.jpg', { type: 'image/jpeg' });
    stageChatPhotos([f]);
    expect(takeStagedPhotos()).toEqual([f]);
    expect(takeStagedPhotos()).toEqual([]);
  });
});
