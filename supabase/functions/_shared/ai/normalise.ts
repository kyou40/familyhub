// Dedupe keys (FR-073) and the skip rule for chat messages (FR-068). Runtime-agnostic.
import { charLength } from '../limits.ts';

export function normaliseTitle(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/^(?:(?:a|an|the)\s+)+/, '');
}

/**
 * FR-073: the same kind, normalised title and date is never suggested twice. A suggestion
 * without a date is scoped to the day it was made (`madeOn`), so "buy milk" can come back
 * another day instead of being blocked forever.
 */
export function dedupeKey(kind: 'event' | 'reminder', title: string, date: string | null, madeOn?: string): string {
  return `${kind}|${normaliseTitle(title)}|${date ?? (madeOn ? `on:${madeOn}` : '')}`;
}

/**
 * Which cards to create, and which still-open duplicates to move under the new message
 * (so the card appears where the family is talking, not far up the chat). A duplicate
 * someone already acted on is never repeated.
 */
export function planCards<T extends { key: string; sourceMessageId: string }>(
  candidates: T[],
  existing: { id: string; key: string; status: 'open' | 'accepted' | 'dismissed' }[],
  room: number,
): { insert: T[]; move: { id: string; sourceMessageId: string }[] } {
  const byKey = new Map(existing.map((e) => [e.key, e]));
  const insert: T[] = [];
  const move: { id: string; sourceMessageId: string }[] = [];
  const seen = new Set<string>();
  for (const c of candidates) {
    if (seen.has(c.key)) continue;
    seen.add(c.key);
    const prior = byKey.get(c.key);
    if (prior) {
      if (prior.status === 'open') move.push({ id: prior.id, sourceMessageId: c.sourceMessageId });
    } else if (insert.length < room) {
      insert.push(c);
    }
  }
  return { insert, move };
}

/** "@AI" as a word: the message asks FamilyHub AI, which answers it itself (DEC-25, DEC-27). */
export function asksAi(text: string | null | undefined): boolean {
  return /(^|[^\p{L}\p{N}_@.])@ai(?![\p{L}\p{N}_])/iu.test(text ?? '');
}

// Words that ask for something to be done, or say something is needed (DEC-27). A
// reminder card needs one in its message: "wish to start chatting at 3pm" has none.
const TASK_WORDS = [
  'need', 'needs', 'needed', 'have to', 'has to', 'must', 'should', 'remember', 'remind', 'reminder', 'reminders', 'forget', 'forgot',
  'buy', 'get', 'grab', 'pick up', 'pick', 'bring', 'take', 'pay', 'call', 'phone', 'book', 'renew', 'return',
  'send', 'fetch', 'collect', 'order', 'fix', 'clean', 'cook', 'prepare', 'wash', 'feed', 'water', 'check',
  'submit', 'sign', 'top up', 'refill', 'want', 'wants', 'out of', 'run out', 'running out', 'ran out',
  'finished', 'empty', 'please', 'pls', 'plz', 'help', "don't", 'dont', 'do not', 'can someone', 'can anyone',
  'can you', 'could someone', 'could you', 'tolong', 'beli', 'ambil', 'jangan lupa', 'ingat', 'perlu', 'kena',
  'nak', 'bayar', 'hantar', 'habis', 'picking', 'buying', 'getting', 'bringing', 'paying', 'calling', 'collecting',
  'fetching', 'taking', 'sending', 'booking', 'renewing',
];
const TASK_CUE = new RegExp(`(^|[^\\p{L}])(${TASK_WORDS.map((w) => w.replace(/['\s]/g, (c) => (c === ' ' ? '\\s+' : "['’]?"))).join('|')})(?![\\p{L}])|记得|别忘|不要忘|需要|帮忙|帮我|要买|买|提醒`, 'iu');

/** True when the text asks for something to be done or says something is needed. */
export function hasTaskCue(text: string | null | undefined): boolean {
  return TASK_CUE.test(text ?? '');
}

const EMOJI_ONLY = /^[\p{Extended_Pictographic}\p{Emoji_Component}\s]+$/u;

/** Null, fewer than 4 characters, or only emoji and spaces: not worth an AI check. */
export function isSkippableMessage(body: string | null): boolean {
  if (body === null) return true;
  const t = body.trim();
  return charLength(t) < 4 || EMOJI_ONLY.test(t);
}
