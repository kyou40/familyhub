import type { TFunction } from 'i18next';
import type { ChatMessage } from './api';

/** A one-line stand-in for a message in quotes, the reply bar and the starred list. */
export function messagePreview(m: ChatMessage, t: TFunction): string {
  if (m.deleted_at) return t('chat.deleted');
  if (m.body) return m.body;
  if (m.photo_path) return t('chat.photo.label');
  if (m.video_path) return t('chat.video.label');
  if (m.loc_lat != null) return `📍 ${m.loc_label ?? t('chat.location.pin')}`;
  if (m.voice_path) return m.voice_text ? `🎤 ${m.voice_text}` : t('chat.voice.label');
  return '';
}
