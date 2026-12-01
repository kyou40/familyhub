// Dedupe keys (FR-073) and the skip rule for chat messages (FR-068). Runtime-agnostic.
import { charLength } from '../limits.ts';

export function normaliseTitle(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/^(?:(?:a|an|the)\s+)+/, '');
}

export function dedupeKey(kind: 'event' | 'reminder', title: string, date: string | null): string {
  return `${kind}|${normaliseTitle(title)}|${date ?? ''}`;
}

const EMOJI_ONLY = /^[\p{Extended_Pictographic}\p{Emoji_Component}\s]+$/u;

/** Null, fewer than 4 characters, or only emoji and spaces: not worth an AI check. */
export function isSkippableMessage(body: string | null): boolean {
  if (body === null) return true;
  const t = body.trim();
  return charLength(t) < 4 || EMOJI_ONLY.test(t);
}
