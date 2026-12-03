import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { toAppError } from '@/lib/errors';
import { preparePhoto } from '@/features/album/image';

// Photos on Family database items (DEC-26): private bucket family-vault, under
// <family>/<item>/<id>.jpg and <id>_thumb.jpg. Who can see them follows the item.

export const VAULT_BUCKET = 'family-vault';
export const MAX_VAULT_PHOTOS = 6;

export type VaultPhoto = { id: string; full: string; thumb: string };

const folder = (familyId: string, itemId: string) => `${familyId}/${itemId}`;

/** The item's photos, oldest first. */
export async function listVaultPhotos(familyId: string, itemId: string): Promise<VaultPhoto[]> {
  const { data, error } = await supabase.storage
    .from(VAULT_BUCKET)
    .list(folder(familyId, itemId), { sortBy: { column: 'created_at', order: 'asc' } });
  if (error) throw toAppError(error);
  return (data ?? [])
    .filter((f) => f.name.endsWith('.jpg') && !f.name.endsWith('_thumb.jpg'))
    .map((f) => {
      const id = f.name.slice(0, -4);
      return { id, full: `${folder(familyId, itemId)}/${id}.jpg`, thumb: `${folder(familyId, itemId)}/${id}_thumb.jpg` };
    });
}

export function useVaultPhotos(familyId: string | null, itemId: string | null) {
  return useQuery({
    queryKey: ['vault_photos', itemId],
    enabled: Boolean(familyId && itemId),
    queryFn: () => listVaultPhotos(familyId!, itemId!),
  });
}

/** Shrinks the photo in the browser (2048 px, plus a 480 px thumbnail) and uploads both. */
export async function uploadVaultPhoto(familyId: string, itemId: string, file: File): Promise<void> {
  const photo = await preparePhoto(file);
  const base = `${folder(familyId, itemId)}/${crypto.randomUUID()}`;
  const store = supabase.storage.from(VAULT_BUCKET);
  const full = await store.upload(`${base}.jpg`, photo.full, { contentType: 'image/jpeg' });
  if (full.error) throw toAppError(full.error);
  const thumb = await store.upload(`${base}_thumb.jpg`, photo.thumb, { contentType: 'image/jpeg' });
  if (thumb.error) {
    await store.remove([`${base}.jpg`]);
    throw toAppError(thumb.error);
  }
}

export async function removeVaultPhotos(photos: VaultPhoto[]): Promise<void> {
  const paths = photos.flatMap((p) => [p.full, p.thumb]);
  if (paths.length === 0) return;
  const { error } = await supabase.storage.from(VAULT_BUCKET).remove(paths);
  if (error) throw toAppError(error);
}

/** A link that works for one minute: these are identity documents. */
export function useVaultPhotoUrl(path: string | null) {
  return useQuery({
    queryKey: ['vault_photo_url', path],
    enabled: Boolean(path),
    staleTime: 45_000,
    gcTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(VAULT_BUCKET).createSignedUrl(path!, 60);
      if (error) throw toAppError(error);
      return data.signedUrl;
    },
  });
}
