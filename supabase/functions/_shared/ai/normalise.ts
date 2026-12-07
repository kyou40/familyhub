// Dedupe keys (FR-073) and the skip rule for chat messages (FR-068). Runtime-agnostic.
import { charLength, LIMITS } from '../limits.ts';

export function normaliseTitle(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/^(?:(?:a|an|the)\s+)+/, '');
}

/** FR-073: the same card is the same kind, normalised title and date. */
export function dedupeKey(kind: 'event' | 'reminder', title: string, date: string | null): string {
  return `${kind}|${normaliseTitle(title)}|${date ?? ''}`;
}

/** DEC-60: a stored card is keyed to the message it came from, so one message never gets it twice. */
export function cardKey(base: string, sourceMessageId: string): string {
  return `${base}|m:${sourceMessageId}`;
}

/** The card a stored key stands for; older keys scoped a date-less card to a day ("on:…"). */
export function baseOfKey(key: string): string {
  return key.replace(/\|m:[^|]*$/, '').replace(/\|on:\d{4}-\d{2}-\d{2}$/, '|');
}

/**
 * Which cards to create, and which still-open duplicates to move under the new message
 * (so the card appears where the family is talking, not far up the chat). DEC-60: a card
 * the family already accepted or dismissed is not repeated while its message is still in
 * the conversation the AI reads; once it has scrolled out, the same request gets a new card.
 */
export function planCards<T extends { base: string; sourceMessageId: string }>(
  candidates: T[],
  existing: { id: string; key: string; status: 'open' | 'accepted' | 'dismissed'; sourceMessageId: string | null }[],
  conversation: Set<string>,
  room: number,
): { insert: (T & { key: string })[]; move: { id: string; sourceMessageId: string }[] } {
  const insert: (T & { key: string })[] = [];
  const move: { id: string; sourceMessageId: string }[] = [];
  const seen = new Set<string>();
  for (const c of candidates) {
    if (seen.has(c.base)) continue;
    seen.add(c.base);
    const priors = existing.filter((e) => baseOfKey(e.key) === c.base);
    const open = priors.find((e) => e.status === 'open');
    if (open) {
      move.push({ id: open.id, sourceMessageId: c.sourceMessageId });
    } else if (priors.some((e) => e.sourceMessageId !== null && conversation.has(e.sourceMessageId))) {
      continue;
    } else if (insert.length < room) {
      insert.push({ ...c, key: cardKey(c.base, c.sourceMessageId) });
    }
  }
  return { insert, move };
}

/**
 * FR-073: how many event and reminder cards this check may add. The hourly limit is there
 * so unanswered cards do not flood the chat (DEC-61): cards the family already accepted or
 * dismissed, location requests (DEC-22) and place cards do not count against it.
 */
export function cardRoom(lastHour: { kind: string; status: string }[]): number {
  const waiting = lastHour.filter((c) => (c.kind === 'event' || c.kind === 'reminder') && c.status === 'open').length;
  return Math.max(0, Math.min(LIMITS.cardsPerCheck, LIMITS.cardsPerFamilyPerHour - waiting));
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
