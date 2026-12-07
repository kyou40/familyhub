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

// DEC-64: the model sometimes adds "check the Album for recipes" to an everyday answer.
const APP_TIP = /\balbum\b|family database|pangkalan data|相册|相簿|数据库/i;
const ASKS_ABOUT_APP =
  /album|photo|picture|\bpics?\b|gambar|foto|database|password|log ?in|document|dokumen|wi-?fi|kata laluan|\bapp\b|aplikasi|familyhub|相册|相簿|照片|图片|密码|文件|数据库|应用/i;

/** Drops sentences that steer to the Album or Family database when the request is not about them. */
export function dropUnaskedAppTips(text: string, request: string): string {
  if (ASKS_ABOUT_APP.test(request) || !APP_TIP.test(text)) return text;
  const lines = text.split('\n').flatMap((line) => {
    if (!APP_TIP.test(line)) return [line];
    const kept = line
      .split(/(?<=[.!?。！？])\s*/)
      .filter((s) => s && !APP_TIP.test(s))
      .join(/[。！？]/.test(line) ? '' : ' ')
      .trim();
    return kept && !/^[-–]\s*$/.test(kept) ? [kept] : [];
  });
  const out = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return out || text;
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
