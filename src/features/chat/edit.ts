// DEC-56: the author can edit the words of a typed message, or a photo or video caption.
// Voice notes, locations, AI answers and system lines have no words of their own to edit.
import { LIMITS } from '@shared/limits';

type Editable = {
  kind: 'message' | 'system';
  author_id: string | null;
  body: string | null;
  deleted_at: string | null;
  ai?: boolean;
  voice_path?: string | null;
  loc_lat?: number | null;
  photo_path?: string | null;
  video_path?: string | null;
};

export function canEdit(m: Editable, meId: string): boolean {
  return (
    m.kind === 'message' &&
    !m.deleted_at &&
    !m.ai &&
    m.author_id === meId &&
    !m.voice_path &&
    m.loc_lat == null &&
    (m.body !== null || Boolean(m.photo_path || m.video_path))
  );
}

/** The words to save, or null when there is nothing to save (unchanged, empty or too long). */
export function editedText(m: Editable, draft: string): string | null {
  const next = draft.trim();
  if (next === (m.body ?? '').trim()) return null;
  if ([...next].length > LIMITS.message.max) return null;
  if (next === '' && !(m.photo_path || m.video_path)) return null;
  return next;
}
