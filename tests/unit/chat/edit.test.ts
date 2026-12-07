import { describe, expect, it } from 'vitest';
import { canEdit, editedText } from '@/features/chat/edit';

// DEC-56: the author can edit the words of a typed message or a caption.
const base = {
  kind: 'message' as const, author_id: 'mum', body: 'Add reminder exercise...', deleted_at: null,
  ai: false, voice_path: null, loc_lat: null, photo_path: null, video_path: null,
};

describe('canEdit (DEC-56)', () => {
  it('the author can edit a typed message', () => {
    expect(canEdit(base, 'mum')).toBe(true);
  });
  it('nobody else can', () => {
    expect(canEdit(base, 'dad')).toBe(false);
  });
  it('not a deleted message, a system line, an AI answer, a voice note or a location', () => {
    expect(canEdit({ ...base, deleted_at: 'x', body: null }, 'mum')).toBe(false);
    expect(canEdit({ ...base, kind: 'system' }, 'mum')).toBe(false);
    expect(canEdit({ ...base, ai: true }, 'mum')).toBe(false);
    expect(canEdit({ ...base, body: null, voice_path: 'v' }, 'mum')).toBe(false);
    expect(canEdit({ ...base, body: null, loc_lat: 3.1 }, 'mum')).toBe(false);
  });
  it('a photo or video, to add or change its caption', () => {
    expect(canEdit({ ...base, body: null, photo_path: 'p' }, 'mum')).toBe(true);
    expect(canEdit({ ...base, body: null, video_path: 'v' }, 'mum')).toBe(true);
  });
});

describe('editedText (DEC-56)', () => {
  it('gives the trimmed new words', () => {
    expect(editedText(base, '  Add reminder me daily exercise ')).toBe('Add reminder me daily exercise');
  });
  it('is null when nothing changed', () => {
    expect(editedText(base, ' Add reminder exercise... ')).toBeNull();
  });
  it('is null when a typed message would be empty', () => {
    expect(editedText(base, '   ')).toBeNull();
  });
  it('lets a caption be removed', () => {
    expect(editedText({ ...base, body: 'Cake!', photo_path: 'p' }, '  ')).toBe('');
  });
  it('is null past 1000 characters', () => {
    expect(editedText(base, 'a'.repeat(1001))).toBeNull();
  });
});
