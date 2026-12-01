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

const EMOJI_ONLY = /^[\p{Extended_Pictographic}\p{Emoji_Component}\s]+$/u;

/** Null, fewer than 4 characters, or only emoji and spaces: not worth an AI check. */
export function isSkippableMessage(body: string | null): boolean {
  if (body === null) return true;
  const t = body.trim();
  return charLength(t) < 4 || EMOJI_ONLY.test(t);
}
