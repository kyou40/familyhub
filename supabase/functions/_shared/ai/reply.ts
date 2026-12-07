// The @AI answer (DEC-25): the model's reply is untrusted text, checked before it is posted.
import { LIMITS, charLength } from '../limits.ts';

/** Plain text, at most aiReplyMax characters; null when the reply holds no answer. */
export function aiReplyText(raw: unknown): string | null {
  const value = (raw as { reply?: unknown } | null)?.reply;
  if (typeof value !== 'string') return null;
  let text = value
    .replace(/\r\n?/g, '\n')
    .replace(/^#{1,6}\s+/gm, '') // headings
    .replace(/\*\*(.+?)\*\*/g, '$1') // bold
    .replace(/^\s*[*•]\s+/gm, '- ') // list bullets
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!text) return null;
  if (charLength(text) > LIMITS.aiReplyMax) {
    text = [...text].slice(0, LIMITS.aiReplyMax - 1).join('').trimEnd() + '…';
  }
  return text;
}

/**
 * FR-075: messages written while AI suggestions were off never reach the AI service, not
 * even later as @AI context or as the message an @AI request quotes (review I2).
 */
export function sinceAiOn<T extends { created_at: string }>(a: {
  recent: T[];
  quoted: T | null;
  enabledSince: string | null;
}): { recent: T[]; quoted: T | null } {
  if (!a.enabledSince) return { recent: a.recent, quoted: a.quoted };
  const since = Date.parse(a.enabledSince);
  const after = (m: T) => Date.parse(m.created_at) > since;
  return { recent: a.recent.filter(after), quoted: a.quoted && after(a.quoted) ? a.quoted : null };
}

/** The answer to @AI while AI is off (review M6): any member can switch it back on. */
export const AI_SWITCHED_OFF =
  'AI is switched off for this family, so I cannot answer. Any member can switch it on: tap the family name at the top to open the family settings, then AI suggestions.';
