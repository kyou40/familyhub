import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { toAppError } from '@/lib/errors';
import { rpc, unwrap } from '@/lib/rpc';
import { photoFileName } from './share';

export const ALBUM_BUCKET = 'family-album';

export type AlbumPhoto = {
  id: string;
  family_id: string;
  uploaded_by: string | null;
  path: string;
  thumb_path: string;
  caption: string | null;
  width: number;
  height: number;
  created_at: string;
  folder_id: string | null;
};

export type AlbumFolder = { id: string; family_id: string; name: string; created_by: string | null; created_at: string };

export function useFolders() {
  return useQuery({
    queryKey: ['album_folders'],
    queryFn: async () =>
      unwrap(
        await supabase.from('album_folders').select('id,family_id,name,created_by,created_at').order('created_at'),
      ) as AlbumFolder[],
  });
}

export const createFolder = (name: string) => rpc<AlbumFolder>('create_album_folder', { p_name: name });
export const renameFolder = (id: string, name: string) => rpc<void>('rename_album_folder', { p_id: id, p_name: name });
export const deleteFolder = (id: string) => rpc<void>('delete_album_folder', { p_id: id });
export const setPhotoFolder = (photoId: string, folderId: string | null) =>
  rpc<void>('set_photo_folder', { p_photo: photoId, p_folder: folderId });

export function useAlbum() {
  return useQuery({
    queryKey: ['album_photos'],
    queryFn: async () =>
      unwrap(
        await supabase
          .from('album_photos')
          .select('id,family_id,uploaded_by,path,thumb_path,caption,width,height,created_at,folder_id')
          .order('created_at', { ascending: false }),
      ) as AlbumPhoto[],
  });
}

/** Signed links for a set of files, refreshed before they expire (1 hour). */
export function useSignedUrls(paths: string[]) {
  return useQuery({
    queryKey: ['album_urls', paths],
    enabled: paths.length > 0,
    staleTime: 50 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(ALBUM_BUCKET).createSignedUrls(paths, 3600);
      if (error) throw toAppError(error);
      const map: Record<string, string> = {};
      for (const row of data ?? []) if (row.path && row.signedUrl) map[row.path] = row.signedUrl;
      return map;
    },
  });
}

export async function uploadPhoto(a: {
  file: File;
  familyId: string;
  userId: string;
  caption?: string;
  folderId?: string | null;
}) {
  const { preparePhoto } = await import('./image');
  const photo = await preparePhoto(a.file);
  const id = crypto.randomUUID();
  const dir = `${a.familyId}/${a.userId}/${id}`;
  const store = supabase.storage.from(ALBUM_BUCKET);
  const full = await store.upload(`${dir}.jpg`, photo.full, { contentType: 'image/jpeg' });
  if (full.error) throw toAppError(full.error);
  const thumb = await store.upload(`${dir}_thumb.jpg`, photo.thumb, { contentType: 'image/jpeg' });
  if (thumb.error) {
    await store.remove([`${dir}.jpg`]);
    throw toAppError(thumb.error);
  }
  try {
    return await rpc<AlbumPhoto>('add_album_photo', {
      p_id: id,
      p_caption: a.caption ?? null,
      p_width: photo.width,
      p_height: photo.height,
      p_folder: a.folderId ?? null,
    });
  } catch (e) {
    await store.remove([`${dir}.jpg`, `${dir}_thumb.jpg`]);
    throw e;
  }
}

export function setCaption(id: string, caption: string) {
  return rpc<void>('set_album_caption', { p_id: id, p_caption: caption });
}

export async function deletePhoto(id: string) {
  const paths = await rpc<string[]>('delete_album_photo', { p_id: id });
  await supabase.storage.from(ALBUM_BUCKET).remove(paths);
}

/**
 * DEC-47: saves my turned or cropped photo over the old one. The new files go up under a
 * new id first; the photo keeps its id, caption and folder; the old files are removed.
 */
export async function saveEditedPhoto(a: { photo: AlbumPhoto; edited: Blob; familyId: string; userId: string }) {
  const { preparePhoto } = await import('./image');
  const photo = await preparePhoto(new File([a.edited], 'edited.jpg', { type: 'image/jpeg' }));
  const id = crypto.randomUUID();
  const paths = [`${a.familyId}/${a.userId}/${id}.jpg`, `${a.familyId}/${a.userId}/${id}_thumb.jpg`];
  const store = supabase.storage.from(ALBUM_BUCKET);
  const full = await store.upload(paths[0]!, photo.full, { contentType: 'image/jpeg' });
  if (full.error) throw toAppError(full.error);
  const thumb = await store.upload(paths[1]!, photo.thumb, { contentType: 'image/jpeg' });
  if (thumb.error) {
    await store.remove([paths[0]!]);
    throw toAppError(thumb.error);
  }
  let old: string[];
  try {
    old = await rpc<string[]>('replace_album_photo', {
      p_id: a.photo.id,
      p_new: id,
      p_width: photo.width,
      p_height: photo.height,
    });
  } catch (e) {
    await store.remove(paths);
    throw e;
  }
  await store.remove(old);
}

/** The full-size photo as a JPEG file, named for saving or sharing. */
export async function downloadAlbumPhoto(photo: Pick<AlbumPhoto, 'id' | 'path' | 'created_at'>): Promise<File> {
  const { data, error } = await supabase.storage.from(ALBUM_BUCKET).download(photo.path);
  if (error || !data) throw toAppError(error);
  return new File([data], photoFileName(photo), { type: 'image/jpeg' });
}
