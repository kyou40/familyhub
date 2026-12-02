import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { toAppError } from '@/lib/errors';
import { unwrap } from '@/lib/rpc';

// Voice messages (DEC-21): the recording goes to the private chat-voice bucket under
// <family>/<me>/<id>.<ext>; the message row points at it. Playback uses a signed URL.

export const VOICE_BUCKET = 'chat-voice';
export const VOICE_MAX_MS = 120_000;

/** The best recording format this browser offers: Opus in WebM (Chrome, Firefox) or MP4/AAC (Safari). */
export function pickMimeType(isSupported: (t: string) => boolean): { mime: string; ext: string } | null {
  const options = [
    { mime: 'audio/webm;codecs=opus', ext: 'webm' },
    { mime: 'audio/webm', ext: 'webm' },
    { mime: 'audio/mp4', ext: 'm4a' },
    { mime: 'audio/ogg;codecs=opus', ext: 'ogg' },
  ];
  return options.find((o) => isSupported(o.mime)) ?? null;
}

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function voicePath(familyId: string, userId: string, ext: string, id = crypto.randomUUID()): string {
  return `${familyId}/${userId}/${id}.${ext}`;
}

export async function sendVoiceMessage(a: {
  familyId: string;
  userId: string;
  blob: Blob;
  ext: string;
  durationMs: number;
  replyTo?: string | null;
}): Promise<void> {
  const path = voicePath(a.familyId, a.userId, a.ext);
  const contentType = a.blob.type.split(';')[0] || 'audio/webm';
  const up = await supabase.storage.from(VOICE_BUCKET).upload(path, a.blob, { contentType, upsert: false });
  if (up.error) throw toAppError(up.error);
  try {
    unwrap(
      await supabase.from('chat_messages').insert({
        family_id: a.familyId,
        voice_path: path,
        voice_ms: Math.min(VOICE_MAX_MS, Math.max(1, Math.round(a.durationMs))),
        reply_to_id: a.replyTo ?? null,
      }),
    );
  } catch (e) {
    await supabase.storage.from(VOICE_BUCKET).remove([path]);
    throw e;
  }
}

/** Removes my recording after its message was deleted. */
export async function removeVoiceFile(path: string): Promise<void> {
  await supabase.storage.from(VOICE_BUCKET).remove([path]);
}

export function useVoiceUrl(path: string | null) {
  return useQuery({
    queryKey: ['voice_url', path],
    enabled: Boolean(path),
    staleTime: 50 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(VOICE_BUCKET).createSignedUrl(path!, 3600);
      if (error) throw toAppError(error);
      return data.signedUrl;
    },
  });
}
