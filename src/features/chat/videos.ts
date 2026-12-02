import { useQuery } from '@tanstack/react-query';
import { LIMITS } from '@shared/limits';
import { supabase } from '@/lib/supabase';
import { makeError, toAppError } from '@/lib/errors';
import { unwrap } from '@/lib/rpc';
import type { ChatMessage } from './api';

// Videos in the chat (DEC-25): sent as recorded, up to 50 MB, with a poster image made
// in the browser, in the private chat-video bucket under <family>/<me>/<id>.<ext>.

export const CHAT_VIDEO_BUCKET = 'chat-video';

/** The file's extension and type as stored; iPhones label .mov files video/quicktime. */
export function videoUploadType(f: File): { ext: string; contentType: string } {
  const ext = (/\.([a-z0-9]+)$/i.exec(f.name)?.[1] ?? '').toLowerCase();
  if (f.type === 'video/webm' || ext === 'webm') return { ext: 'webm', contentType: 'video/webm' };
  if (f.type === 'video/quicktime' || ext === 'mov') return { ext: 'mov', contentType: 'video/quicktime' };
  if (f.type === 'video/3gpp' || ext === '3gp') return { ext: '3gp', contentType: 'video/3gpp' };
  return { ext: 'mp4', contentType: 'video/mp4' };
}

/** The first frame as a JPEG poster, plus the video's size and length. */
export async function videoPoster(file: File): Promise<{ poster: Blob; width: number; height: number; ms: number }> {
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = url;
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve();
      video.onerror = () => reject(makeError('validation_error', 'video_unreadable'));
    });
    // A frame a little in avoids a black first frame.
    await new Promise<void>((resolve) => {
      video.onseeked = () => resolve();
      video.currentTime = Math.min(0.5, (video.duration || 1) / 2);
    });
    const width = video.videoWidth || 640;
    const height = video.videoHeight || 360;
    const scale = Math.min(1, 480 / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
    const poster = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('poster'))), 'image/jpeg', 0.8),
    );
    const ms = Number.isFinite(video.duration) ? Math.round(video.duration * 1000) : 0;
    return { poster, width, height, ms: Math.min(ms, 3_600_000) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function sendVideoMessage(a: {
  familyId: string;
  userId: string;
  file: File;
  caption?: string | null;
  replyTo?: string | null;
  mentions?: string[];
}): Promise<void> {
  if (a.file.size > LIMITS.chatVideoBytes) {
    throw makeError('validation_error', 'video_too_big');
  }
  const { poster, width, height, ms } = await videoPoster(a.file);
  const { ext, contentType } = videoUploadType(a.file);
  const dir = `${a.familyId}/${a.userId}/${crypto.randomUUID()}`;
  const paths = [`${dir}.${ext}`, `${dir}_poster.jpg`];
  const store = supabase.storage.from(CHAT_VIDEO_BUCKET);
  const up = await store.upload(paths[0]!, a.file, { contentType });
  if (up.error) throw toAppError(up.error);
  const p = await store.upload(paths[1]!, poster, { contentType: 'image/jpeg' });
  if (p.error) {
    await store.remove([paths[0]!]);
    throw toAppError(p.error);
  }
  try {
    unwrap(
      await supabase.from('chat_messages').insert({
        family_id: a.familyId,
        video_path: paths[0],
        video_thumb_path: paths[1],
        video_ms: ms,
        video_w: width,
        video_h: height,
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

export async function removeChatVideoFiles(m: Pick<ChatMessage, 'video_path' | 'video_thumb_path'>): Promise<void> {
  const paths = [m.video_path, m.video_thumb_path].filter((p): p is string => Boolean(p));
  if (paths.length) await supabase.storage.from(CHAT_VIDEO_BUCKET).remove(paths);
}

/** A signed link to a chat video or its poster, kept for 50 minutes. */
export function useChatVideoUrl(path: string | null | undefined) {
  return useQuery({
    queryKey: ['chat_video_url', path],
    enabled: Boolean(path),
    staleTime: 50 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(CHAT_VIDEO_BUCKET).createSignedUrl(path!, 3600);
      if (error) throw toAppError(error);
      return data.signedUrl;
    },
  });
}
