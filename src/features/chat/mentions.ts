// @mentions in the composer and in bubbles (DEC-22). Pure helpers.

export type MentionMember = { id: string; name: string };

/** "@AI" asks the assistant (DEC-25); it is offered first in the @ list but is not a member. */
export const AI_MENTION: MentionMember = { id: 'ai', name: 'AI' };
/** The author key of a message: 'ai' for the assistant's answers, else the member's id. */
export const authorKey = (m: { ai?: boolean; author_id: string | null }): string | null => (m.ai ? AI_MENTION.id : m.author_id);
/** Same rule as public.asks_ai: "@AI" as a word, not part of a name or an e-mail address. */
export const asksAi = (text: string | null | undefined): boolean => /(^|[^\p{L}\p{N}_@.])@ai(?![\p{L}\p{N}_])/iu.test(text ?? '');

/** The "@query" being typed just before the caret, if any. */
export function mentionQuery(text: string, caret: number): { start: number; query: string } | null {
  const before = text.slice(0, caret);
  const at = before.lastIndexOf('@');
  if (at < 0) return null;
  if (at > 0 && !/\s/.test(before[at - 1]!)) return null; // e-mail addresses are not mentions
  const query = before.slice(at + 1);
  if (query.length > 30 || /[\n@]/.test(query) || /\s{2}/.test(query)) return null;
  return { start: at, query };
}

/** Members whose name, or any word of it, starts with the query. */
export function matchMembers(members: MentionMember[], query: string, max = 6): MentionMember[] {
  const q = query.trim().toLowerCase();
  return members
    .filter((m) => {
      const name = m.name.toLowerCase();
      return !q || name.startsWith(q) || name.split(/\s+/).some((w) => w.startsWith(q));
    })
    .slice(0, max);
}

/** Replaces "@query" with "@Name " and puts the caret after it. */
export function insertMention(
  text: string,
  start: number,
  caret: number,
  name: string,
): { text: string; caret: number } {
  const inserted = `@${name} `;
  const after = text.slice(caret).replace(/^\s/, '');
  return { text: text.slice(0, start) + inserted + after, caret: start + inserted.length };
}

/** Picked members still written as "@Name" when the message is sent. */
export function mentionedIds(text: string, picked: MentionMember[]): string[] {
  return [...new Set(picked.filter((m) => m.id !== AI_MENTION.id && text.includes(`@${m.name}`)).map((m) => m.id))];
}

/** Splits a message into plain text and "@Name" pieces for highlighting. */
export function splitMentions(body: string, names: string[]): { text: string; mention: boolean }[] {
  const wanted = [...new Set(names)].filter(Boolean).sort((a, b) => b.length - a.length);
  if (wanted.length === 0) return [{ text: body, mention: false }];
  const escaped = wanted.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(`@(?:${escaped.join('|')})`, 'g');
  const out: { text: string; mention: boolean }[] = [];
  let last = 0;
  for (const m of body.matchAll(re)) {
    if (m.index! > last) out.push({ text: body.slice(last, m.index), mention: false });
    out.push({ text: m[0], mention: true });
    last = m.index! + m[0].length;
  }
  if (last < body.length) out.push({ text: body.slice(last), mention: false });
  return out;
}
