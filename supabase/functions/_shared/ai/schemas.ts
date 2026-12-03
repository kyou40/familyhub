// Fixed reply shapes for the AI service and their server-side validation
// (FR-062, FR-064, FR-069, FR-077). Runtime-agnostic: Deno functions and Vitest.
// The model's reply is untrusted data: every field is checked, anything invalid is dropped.
import { z } from 'zod';
import { LIMITS, charLength } from '../limits.ts';
import { asksAi, hasTaskCue } from './normalise.ts';
import type { EventRepeat } from '../recurrence.ts';

export const EVENT_CATEGORIES = ['medical', 'family', 'work_school', 'birthday', 'other'] as const;
export type Category = (typeof EVENT_CATEGORIES)[number];
const REPEATS: readonly EventRepeat[] = ['none', 'weekly', 'monthly', 'yearly'];
const REMINDER_MINUTES = [15, 60, 1440] as const;

export type DraftEvent = {
  title: string;
  all_day: boolean;
  date: string;
  start_time: string | null;
  end_time: string | null;
  place: string | null;
  /** Member user ids; empty means Everyone. */
  participants: string[];
  category: Category;
  repeat: EventRepeat;
  reminder_minutes: 15 | 60 | 1440 | null;
};

export type Suggestion = {
  kind: 'event' | 'reminder';
  title: string;
  date: string | null;
  time: string | null;
  /** The member's first name as known to the family, or null. */
  person: string | null;
  /** Index into the messages sent with the check (0 = oldest). */
  source: number;
};

export type AiContext = {
  /** The member's local date, YYYY-MM-DD. */
  today: string;
  tz: string;
  /** First name → user id. */
  memberFirstNames: Record<string, string>;
  /** The member's sentence; when given, only members named in it become participants (FR-062). */
  text?: string;
};

function namedIn(text: string | undefined, name: string): boolean {
  if (text === undefined) return true;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\p{L}])${escaped}($|[^\\p{L}])`, 'iu').test(text);
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/**
 * Models miscount weekdays even with a day table. When the text names weekdays, the
 * date must fall on one of them. With exactly one named, a miscounted date moves to
 * that weekday's next occurrence (today only when the text says today or tonight);
 * with several, a mismatched date is dropped (null).
 */
function alignToWeekday(text: string | undefined, date: string, today: string): string | null {
  if (text === undefined) return date;
  const named = WEEKDAYS.filter((d) => new RegExp(`\\b${d}\\b`, 'i').test(text));
  // "tonight", "today" and "tomorrow" (without a weekday) name exactly one day.
  if (named.length === 0) {
    const soon = /\btomorrow\b/i.test(text);
    const now = /\b(today|tonight)\b/i.test(text);
    if (soon !== now) {
      const d = new Date(`${today}T12:00:00Z`);
      d.setUTCDate(d.getUTCDate() + (soon ? 1 : 0));
      return d.toISOString().slice(0, 10);
    }
  }
  if (named.length === 0) return date;
  const onNamedDay = named.includes(WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()]!);
  if (named.length > 1) return onNamedDay ? date : null;
  const start = new Date(`${today}T12:00:00Z`);
  const ahead = (WEEKDAYS.indexOf(named[0]!) - start.getUTCDay() + 7) % 7;
  start.setUTCDate(start.getUTCDate() + (ahead === 0 && !/\b(today|tonight)\b/i.test(text) ? 7 : ahead));
  const first = start.toISOString().slice(0, 10);
  // A weekday on its own, "this X" and "next X" all mean the first such day (spec D.6);
  // models sometimes skip a week (DEC-24). A written date or "next week" keeps the later one.
  if (onNamedDay && (EXPLICIT_DATE.test(text) || LATER_WEEK.test(text))) return date;
  return first;
}

const MONTHS = 'jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sep(t(ember)?)?|oct(ober)?|nov(ember)?|dec(ember)?';
const EXPLICIT_DATE = new RegExp(
  `\\b\\d{1,2}(st|nd|rd|th)?\\s+(${MONTHS})\\b|\\b(${MONTHS})\\s+\\d{1,2}\\b|\\b\\d{1,2}[/.-]\\d{1,2}\\b|\\bthe\\s+\\d{1,2}(st|nd|rd|th)\\b`,
  'i',
);
const LATER_WEEK = /\b(next|following)\s+week\b|\bweek\s+after\b|\bin\s+(two|2|three|3)\s+weeks\b/i;

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'our', 'your', 'have', 'has', 'had', 'will', 'can', 'need', 'needs', 'want',
  'get', 'let', 'lets', 'some', 'more', 'later', 'today', 'tonight', 'tomorrow', 'from', 'this', 'that',
  'there', 'please', 'someone', 'help', 'remind', 'reminder', 'don', 'forget',
]);
const words = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .replace(/['\u2019]s\b/g, '')
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length >= 3 && !STOPWORDS.has(w))
      .map((w) => (w.length > 4 && w.endsWith('s') ? w.slice(0, -1) : w)),
  );

/** A suggestion must share a real word with the message it cites, so it cannot come from elsewhere. */
function grounded(title: string, text: string): boolean {
  const source = words(text);
  return [...words(title)].some((w) => source.has(w));
}

const loose = z.object({}).passthrough();
const quickAddReply = z.union([
  z.object({ status: z.literal('ok'), events: z.array(loose) }),
  z.object({ status: z.literal('unclear'), question: z.string().optional() }),
]);
const chatSuggestReply = z.object({ suggestions: z.array(loose) });

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function dayNumber(date: string): number | null {
  if (!DATE_RE.test(date)) return null;
  const ms = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== date) return null;
  return Math.round(ms / 86_400_000);
}

/** A real date between yesterday and today + 2 years (FR-064). */
function dateInWindow(value: unknown, today: string): string | null {
  if (typeof value !== 'string') return null;
  const d = dayNumber(value);
  const t = dayNumber(today);
  if (d === null || t === null) return null;
  const [y, m, day] = today.split('-');
  const limit = dayNumber(`${Number(y) + LIMITS.reminderMaxYearsAhead}-${m}-${day}`) ?? t + 730;
  return d >= t - 1 && d <= limit ? value : null;
}

function time(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const v = value.trim().padStart(5, '0');
  return TIME_RE.test(v) ? v : null;
}

function text(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const v = value.trim().replace(/\s+/g, ' ');
  return v && charLength(v) <= max ? v : null;
}

function findMember(name: unknown, members: Record<string, string>): [string, string] | null {
  if (typeof name !== 'string') return null;
  const wanted = name.trim().toLowerCase();
  const hit = Object.entries(members).find(([first]) => first.toLowerCase() === wanted);
  return hit ?? null;
}

/** FR-062: a card's time must come from the message: a number, or a word for a time of day. */
const TIME_CUE = /\d|\b(noon|midday|midnight|morning|afternoon|evening|tonight|night|pagi|tengah hari|petang|malam)\b|点|早上|中午|下午|晚上/i;

const REPEAT_CUE = /\b(every|each|weekly|monthly|yearly|annually|annual|fortnightly)\b/i;
const REMINDER_CUE = /\b(remind|reminder|alert|notify)\b/i;

function draftEvent(raw: Record<string, unknown>, ctx: AiContext): DraftEvent | null {
  const title = text(raw.title, LIMITS.eventTitle.max);
  const proposed = dateInWindow(raw.date, ctx.today);
  const date = proposed && alignToWeekday(ctx.text, proposed, ctx.today);
  if (!title || !date) return null;
  const start = time(raw.start_time);
  let end = start ? time(raw.end_time) : null;
  if (start && end && end <= start) end = null;
  const ids = Array.isArray(raw.participants)
    ? raw.participants
        .map((n) => findMember(n, ctx.memberFirstNames))
        .filter((m): m is [string, string] => m !== null && namedIn(ctx.text, m[0]))
        .map(([, id]) => id)
    : [];
  const category = EVENT_CATEGORIES.includes(raw.category as Category) ? (raw.category as Category) : 'family'; // DEC-26: the event form's default
  // FR-062: no invented details. A repeat or reminder needs words for it in the sentence.
  const asksRepeat = ctx.text === undefined || REPEAT_CUE.test(ctx.text);
  const asksReminder = ctx.text === undefined || REMINDER_CUE.test(ctx.text);
  const repeat =
    asksRepeat && REPEATS.includes(raw.repeat as EventRepeat) ? (raw.repeat as EventRepeat) : 'none';
  const reminder = asksReminder ? (REMINDER_MINUTES.find((m) => m === raw.reminder_minutes) ?? null) : null;
  return {
    title,
    // FR-062: no time means all-day; the AI never invents one.
    all_day: start === null,
    date,
    start_time: start,
    end_time: end,
    place: text(raw.place, LIMITS.eventPlace.max),
    participants: [...new Set(ids)],
    category,
    repeat,
    reminder_minutes: reminder,
  };
}

export function validateDraftEvents(
  raw: unknown,
  ctx: AiContext,
): { ok: DraftEvent[] } | { unclear: string } | { invalid: true } {
  const parsed = quickAddReply.safeParse(raw);
  if (!parsed.success) return { invalid: true };
  if (parsed.data.status === 'unclear') {
    return { unclear: text(parsed.data.question, 200) ?? 'Which day?' };
  }
  const events = parsed.data.events
    .map((e) => draftEvent(e, ctx))
    .filter((e): e is DraftEvent => e !== null)
    .slice(0, LIMITS.quickAddEventsMax);
  return events.length > 0 ? { ok: events } : { invalid: true };
}

export const PLACE_ICONS = ['pin', 'home', 'school', 'work', 'shop', 'food', 'health', 'heart'] as const;
export type PlaceSuggestion = { title: string; address: string; icon: (typeof PLACE_ICONS)[number]; source: number };

/**
 * DEC-26: a place worth saving on the family map, recommended in a new message (typed,
 * a voice note or a video's words). Its name and its address must both be in the text,
 * so nothing is made up; at most one per check.
 */
export function validatePlaceSuggestions(
  raw: unknown,
  ctx: { messageTexts: string[]; firstNew: number },
): PlaceSuggestion[] {
  const parsed = chatSuggestReply.safeParse(raw);
  if (!parsed.success) return [];
  for (const s of parsed.data.suggestions) {
    if (s.kind !== 'place') continue;
    const title = text(s.title, 60);
    const address = text(s.address, 200);
    if (!title || !address) continue;
    const source = typeof s.source === 'number' && Number.isInteger(s.source) ? s.source : -1;
    if (source < ctx.firstNew || source >= ctx.messageTexts.length) continue;
    const said = ctx.messageTexts[source]!;
    if (!grounded(title, said) || !grounded(address, said)) continue;
    const icon = PLACE_ICONS.includes(s.category as PlaceSuggestion['icon']) ? (s.category as PlaceSuggestion['icon']) : 'pin';
    return [{ title, address, icon, source }];
  }
  return [];
}

export function validateSuggestions(
  raw: unknown,
  ctx: AiContext & {
    messageCount: number;
    /** Texts sent, by index: person and weekday checks. */
    messageTexts?: string[];
    /** Index of the first message not checked before; older ones are context only. */
    firstNew?: number;
  },
): Suggestion[] {
  const parsed = chatSuggestReply.safeParse(raw);
  if (!parsed.success || ctx.messageCount < 1) return [];
  const latest = ctx.messageCount - 1;
  const out: Suggestion[] = [];
  for (const s of parsed.data.suggestions) {
    if (s.kind !== 'event' && s.kind !== 'reminder') continue;
    const title = text(s.title, LIMITS.eventTitle.max);
    if (!title) continue;
    let source =
      typeof s.source === 'number' && Number.isInteger(s.source) && s.source >= 0 && s.source <= latest
        ? s.source
        : latest;
    // Earlier messages were checked before. A suggestion citing one counts only when a
    // new message repeats it (a voice note saying again what was typed): it moves to the
    // newest such message (DEC-25). Otherwise it would be a repeat.
    if (ctx.firstNew !== undefined && source < ctx.firstNew) {
      let repeatedAt = -1;
      for (let i = latest; i >= ctx.firstNew && ctx.messageTexts; i--) {
        if (grounded(title, ctx.messageTexts[i] ?? '')) {
          repeatedAt = i;
          break;
        }
      }
      if (repeatedAt < 0) continue;
      source = repeatedAt;
    }
    const sourceText = ctx.messageTexts?.[source];
    if (sourceText !== undefined && !grounded(title, sourceText)) continue;
    // DEC-27: a message to @AI is answered by FamilyHub AI, never turned into a card;
    // a reminder needs words that ask for something to be done.
    if (sourceText !== undefined && asksAi(sourceText)) continue;
    if (s.kind === 'reminder' && sourceText !== undefined && !hasTaskCue(sourceText)) continue;
    const proposed = s.date == null ? null : dateInWindow(s.date, ctx.today);
    const date = proposed && alignToWeekday(sourceText, proposed, ctx.today);
    if (s.date != null && !date) continue;
    const person = findMember(s.person, ctx.memberFirstNames)?.[0] ?? null;
    out.push({
      kind: s.kind,
      title,
      date,
      time: sourceText !== undefined && !TIME_CUE.test(sourceText) ? null : time(s.time),
      // FR-062 applies to cards too: a person only when the message names them.
      person: person && namedIn(ctx.messageTexts ? sourceText ?? '' : undefined, person) ? person : null,
      source,
    });
    if (out.length === LIMITS.cardsPerCheck) break;
  }
  return out;
}
