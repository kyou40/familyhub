import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { toAppError } from '@/lib/errors';
import { rpc, unwrap } from '@/lib/rpc';
import { ALBUM_BUCKET, type AlbumPhoto } from '@/features/album/api';
import type { ChatMessage } from './api';

// Photos in the chat (DEC-23): shrunk in the browser like album photos, stored in the
// private chat-photo bucket under <family>/<me>/<id>.jpg (+ _thumb.jpg).

export const CHAT_PHOTO_BUCKET = 'chat-photo';
export const MAX_PHOTOS_PER_SEND = 10;

/** A video picked with the photos (DEC-25); sent by ./videos, loaded on demand. */
export const isVideoFile = (f: File) => f.type.startsWith('video/') || /\.(mp4|m4v|mov|webm|3gp)$/i.test(f.name);

export async function sendPhotoMessage(a: {
  familyId: string;
  userId: string;
  file: File;
  caption?: string | null;
  replyTo?: string | null;
  mentions?: string[];
}): Promise<void> {
  const { preparePhoto } = await import('@/features/album/image');
  const photo = await preparePhoto(a.file);
  const dir = `${a.familyId}/${a.userId}/${crypto.randomUUID()}`;
  const store = supabase.storage.from(CHAT_PHOTO_BUCKET);
  const paths = [`${dir}.jpg`, `${dir}_thumb.jpg`];
  const full = await store.upload(paths[0]!, photo.full, { contentType: 'image/jpeg' });
  if (full.error) throw toAppError(full.error);
  const thumb = await store.upload(paths[1]!, photo.thumb, { contentType: 'image/jpeg' });
  if (thumb.error) {
    await store.remove([paths[0]!]);
    throw toAppError(thumb.error);
  }
  try {
    unwrap(
      await supabase.from('chat_messages').insert({
        family_id: a.familyId,
        photo_path: paths[0],
        photo_thumb_path: paths[1],
        photo_w: photo.width,
        photo_h: photo.height,
        body: a.caption?.trim() || null,
        reply_to_id: a.replyTo ?? null,
        mentions: a.mentions ?? [],
      }),
    );
  } catch (e) {
    await store.remove(paths);
    throw e;
  }
}

/**
 * DEC-47: forwards an album photo to the family chat, with no text. The chat gets its own
 * copy of both files (as sendPhotoMessage stores them), so deleting either never breaks the other.
 */
export async function sendAlbumPhotoToChat(a: { photo: AlbumPhoto; familyId: string; userId: string }): Promise<void> {
  const album = supabase.storage.from(ALBUM_BUCKET);
  const [full, thumb] = await Promise.all([album.download(a.photo.path), album.download(a.photo.thumb_path)]);
  if (full.error || thumb.error || !full.data || !thumb.data) throw toAppError(full.error ?? thumb.error);
  const dir = `${a.familyId}/${a.userId}/${crypto.randomUUID()}`;
  const store = supabase.storage.from(CHAT_PHOTO_BUCKET);
  const paths = [`${dir}.jpg`, `${dir}_thumb.jpg`];
  const up1 = await store.upload(paths[0]!, full.data, { contentType: 'image/jpeg' });
  if (up1.error) throw toAppError(up1.error);
  const up2 = await store.upload(paths[1]!, thumb.data, { contentType: 'image/jpeg' });
  if (up2.error) {
    await store.remove([paths[0]!]);
    throw toAppError(up2.error);
  }
  try {
    unwrap(
      await supabase.from('chat_messages').insert({
        family_id: a.familyId,
        photo_path: paths[0],
        photo_thumb_path: paths[1],
        photo_w: a.photo.width,
        photo_h: a.photo.height,
        body: null,
        mentions: [],
      }),
    );
  } catch (e) {
    await store.remove(paths);
    throw e;
  }
}

export async function removeChatPhotoFiles(m: Pick<ChatMessage, 'photo_path' | 'photo_thumb_path'>): Promise<void> {
  const paths = [m.photo_path, m.photo_thumb_path].filter((p): p is string => Boolean(p));
  if (paths.length) await supabase.storage.from(CHAT_PHOTO_BUCKET).remove(paths);
}

/** A signed link to a chat photo, kept for 50 minutes. */
export function useChatPhotoUrl(path: string | null | undefined) {
  return useQuery({
    queryKey: ['chat_photo_url', path],
    enabled: Boolean(path),
    staleTime: 50 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(CHAT_PHOTO_BUCKET).createSignedUrl(path!, 3600);
      if (error) throw toAppError(error);
      return data.signedUrl;
    },
  });
}

/**
 * Copies a chat photo into the family album (my own copy, so deleting either one never
 * breaks the other), optionally into a folder.
 */
export async function addChatPhotoToAlbum(a: {
  message: ChatMessage;
  familyId: string;
  userId: string;
  folderId: string | null;
}): Promise<AlbumPhoto> {
  const { message: m } = a;
  if (!m.photo_path || !m.photo_thumb_path || !m.photo_w || !m.photo_h) throw new Error('not a photo');
  const chat = supabase.storage.from(CHAT_PHOTO_BUCKET);
  const [full, thumb] = await Promise.all([chat.download(m.photo_path), chat.download(m.photo_thumb_path)]);
  if (full.error || thumb.error) throw toAppError(full.error ?? thumb.error);
  const id = crypto.randomUUID();
  const dir = `${a.familyId}/${a.userId}/${id}`;
  const album = supabase.storage.from(ALBUM_BUCKET);
  const up1 = await album.upload(`${dir}.jpg`, full.data, { contentType: 'image/jpeg' });
  if (up1.error) throw toAppError(up1.error);
  const up2 = await album.upload(`${dir}_thumb.jpg`, thumb.data, { contentType: 'image/jpeg' });
  if (up2.error) {
    await album.remove([`${dir}.jpg`]);
    throw toAppError(up2.error);
  }
  try {
    return await rpc<AlbumPhoto>('add_album_photo', {
      p_id: id,
      p_caption: m.body ?? null,
      p_width: m.photo_w,
      p_height: m.photo_h,
      p_folder: a.folderId,
    });
  } catch (e) {
    await album.remove([`${dir}.jpg`, `${dir}_thumb.jpg`]);
    throw e;
  }
}
