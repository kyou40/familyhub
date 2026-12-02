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
