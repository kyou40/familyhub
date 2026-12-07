// Dates a message states in words, in English, Malay and Chinese (DEC-35). The model
// miscounts days; when the text names a day plainly, the server works it out itself.
// Runtime-agnostic: Deno functions and Vitest.

const L = '(?<![\\p{L}\\p{N}])'; // word start
const R = '(?![\\p{L}\\p{N}])'; // word end

const MONTH_WORDS: string[][] = [
  ['january', 'jan', 'januari'],
  ['february', 'feb', 'februari'],
  ['march', 'mar', 'mac'],
  ['april', 'apr'],
  ['may', 'mei'],
  ['june', 'jun'],
  ['july', 'jul', 'julai'],
  ['august', 'aug', 'ogos', 'ogo'],
  ['september', 'sep', 'sept'],
  ['october', 'oct', 'oktober', 'okt'],
  ['november', 'nov'],
  ['december', 'dec', 'disember', 'dis'],
];
const MONTH = `(${MONTH_WORDS.flat().sort((a, b) => b.length - a.length).join('|')})`;
const monthIndex = (w: string) => MONTH_WORDS.findIndex((names) => names.includes(w.toLowerCase()));

/** Weekday words by day number (0 = Sunday). */
const WEEKDAY_WORDS: string[][] = [
  ['sunday', 'ahad'],
  ['monday', 'isnin'],
  ['tuesday', 'selasa'],
  ['wednesday', 'rabu'],
  ['thursday', 'khamis'],
  ['friday', 'jumaat', 'jumat'],
  ['saturday', 'sabtu'],
];
const HAN_WEEKDAY = /(?:星期|礼拜|禮拜|周|週)([日天一二三四五六])/gu;
const HAN_DAY_NUMBER: Record<string, number> = { 日: 0, 天: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6 };

const NEXT_WEEK = /(?<![\p{L}])(next|following)\s+week(?![\p{L}])|minggu\s+(depan|hadapan)|下(个|個)?(星期|礼拜|禮拜|周|週)/iu;
const LATER_WEEK = /\bweek\s+after\b|\bin\s+(two|2|three|3)\s+weeks\b|\bfortnight\b/i;

const day = (date: string) => new Date(`${date}T12:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
function addDays(date: string, n: number): string {
  const d = day(date);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
}
const weekdayOf = (date: string) => day(date).getUTCDay();

/** The date for year/month(0-11)/day, or null when it does not exist (31 June). */
function make(y: number, m: number, d: number): string | null {
  const t = new Date(Date.UTC(y, m, d, 12));
  return t.getUTCMonth() === ((m % 12) + 12) % 12 && t.getUTCDate() === d ? iso(t) : null;
}

/** The next month/day on or after today (this year or next). */
function nextMonthDay(m: number, d: number, today: string, year?: number): string | null {
  if (m < 0 || m > 11) return null;
  const y = day(today).getUTCFullYear();
  if (year) return make(year, m, d);
  const now = make(y, m, d);
  return now && now >= today ? now : make(y + 1, m, d);
}

/** The next day-of-month on or after today ("the 13th"). */
function nextDayOfMonth(d: number, today: string): string | null {
  const t = day(today);
  for (let i = 0; i < 3; i++) {
    const hit = make(t.getUTCFullYear(), t.getUTCMonth() + i, d);
    if (hit && hit >= today) return hit;
  }
  return null;
}

/** "first Monday of January", "last Friday of December", "last Saturday of this month". */
function nthWeekdayOf(nth: number, weekday: number, month: number, today: string): string | null {
  const y = day(today).getUTCFullYear();
  for (const year of [y, y + 1]) {
    let hit: string | null = null;
    if (nth > 0) {
      const first = make(year, month, 1)!;
      hit = addDays(first, ((weekday - weekdayOf(first) + 7) % 7) + 7 * (nth - 1));
      if (day(hit).getUTCMonth() !== month) hit = null;
    } else {
      const last = iso(new Date(Date.UTC(year, month + 1, 0, 12)));
      hit = addDays(last, -((weekdayOf(last) - weekday + 7) % 7));
    }
    if (hit && hit >= today) return hit;
  }
  return null;
}

const ORDINALS: Record<string, number> = { first: 1, '1st': 1, second: 2, '2nd': 2, third: 3, '3rd': 3, fourth: 4, '4th': 4, last: -1 };

/**
 * The dates the text plainly states, distinct and in order: today, tomorrow, the day
 * after tomorrow, a written date ("11 December", "17 Dis", "15/12", "12月25日", "the
 * 13th") or "the last Friday of December". A weekday on its own is not one of them.
 */
export function datesNamed(text: string, today: string): string[] {
  let t = ` ${text.toLowerCase()} `;
  const found: string[] = [];
  let lastMonth: number | null = null; // the month a date named (DEC-57)
  const take =(re: RegExp, toDate: (m: RegExpExecArray) => string | null) => {
    t = t.replace(re, (...args) => {
      const m = args.slice(0, -2) as unknown as RegExpExecArray;
      const d = toDate(m);
      if (d && !found.includes(d)) found.push(d);
      return ' · ';
    });
  };
  const weekdayAlt = WEEKDAY_WORDS.map((w) => w[0]).join('|');
  take(
    new RegExp(`${L}(first|1st|second|2nd|third|3rd|fourth|4th|last)\\s+(${weekdayAlt})\\s+(?:of|in)\\s+(?:${MONTH}|(this|next)\\s+month)${R}`, 'giu'),
    (m) => {
      const t0 = day(today);
      const month = m[3] ? monthIndex(m[3]) : (t0.getUTCMonth() + (m[4] === 'next' ? 1 : 0)) % 12;
      return nthWeekdayOf(ORDINALS[m[1]!]!, WEEKDAY_WORDS.findIndex((w) => w[0] === m[2]), month, today);
    },
  );
  take(new RegExp(`${L}(the\\s+)?day\\s+after\\s+tomorrow${R}|${L}lusa${R}|后天|後天`, 'giu'), () => addDays(today, 2));
  take(new RegExp(`${L}(tomorrow|tmr|tmrw|esok|besok)${R}|明天|明早|明晚|明日`, 'giu'), () => addDays(today, 1));
  take(
    new RegExp(`${L}(today|tonight|this\\s+(morning|afternoon|evening)|hari\\s+ini|(malam|pagi|petang|tengah\\s+hari)\\s+(ni|ini))${R}|今天|今晚|今早|今日`, 'giu'),
    () => today,
  );
  take(/(\d{1,2})\s*月\s*(\d{1,2})\s*[日号號]/gu, (m) => nextMonthDay(Number(m[1]) - 1, Number(m[2]), today));
  take(
    new RegExp(`${L}(\\d{1,2})(?:st|nd|rd|th|hb)?\\s+(?:of\\s+)?${MONTH}${R}(?:,?\\s+(\\d{4}))?`, 'giu'),
    (m) => nextMonthDay((lastMonth = monthIndex(m[2]!)), Number(m[1]), today, m[3] ? Number(m[3]) : undefined),
  );
  take(
    new RegExp(`${L}${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?${R}(?:,?\\s+(\\d{4}))?`, 'giu'),
    (m) => nextMonthDay((lastMonth = monthIndex(m[1]!)), Number(m[2]), today, m[3] ? Number(m[3]) : undefined),
  );
  take(/(?<![\p{L}\p{N}/])(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?(?![\p{N}/])/gu, (m) =>
    nextMonthDay(Number(m[2]) - 1, Number(m[1]), today, m[3] ? Number(m[3].length === 2 ? `20${m[3]}` : m[3]) : undefined),
  );
  take(new RegExp(`${L}the\\s+(\\d{1,2})(?:st|nd|rd|th)${R}`, 'giu'), (m) => nextDayOfMonth(Number(m[1]), today));
  // DEC-57: "19 Dec, we go Penang 20th": a bare ordinal is a day only in a month the text
  // already named ("Adam's 5th birthday" is not a date).
  take(new RegExp(`${L}(\\d{1,2})(?:st|nd|rd|th)${R}`, 'giu'), (m) =>
    lastMonth === null ? null : nextMonthDay(lastMonth, Number(m[1]), today),
  );
  return found;
}

/** The weekdays the text names (0 = Sunday), in English, Malay or Chinese. */
export function namedWeekdays(text: string): number[] {
  const out = new Set<number>();
  WEEKDAY_WORDS.forEach((words, i) => {
    if (new RegExp(`${L}(${words.join('|')})${R}`, 'iu').test(text)) out.add(i);
  });
  for (const m of text.matchAll(HAN_WEEKDAY)) out.add(HAN_DAY_NUMBER[m[1]!]!);
  return [...out];
}

/**
 * The date to use for an item whose text is `text`, given the model's `proposed` date:
 * a date the text states wins; otherwise a named weekday puts it on that weekday's next
 * occurrence (spec D.6: "Saturday", "this Saturday" and "next Saturday" are the first
 * one; "next week Wednesday", "下星期三" and "Rabu minggu depan" are in next week).
 * Null when the guess cannot be right (none of several named days).
 */
export function resolveDate(text: string | undefined, proposed: string, today: string): string | null {
  if (text === undefined) return proposed;
  const stated = datesNamed(text, today);
  if (stated.length === 1) return stated[0]!;
  if (stated.length > 1) return stated.includes(proposed) ? proposed : null;
  const named = namedWeekdays(text);
  if (named.length === 0) return proposed;
  const onNamedDay = named.includes(weekdayOf(proposed));
  if (named.length > 1) return onNamedDay ? proposed : null;
  const target = named[0]!;
  if (NEXT_WEEK.test(text)) {
    const isoToday = weekdayOf(today) || 7;
    return addDays(today, 8 - isoToday + ((target || 7) - 1));
  }
  if (onNamedDay && LATER_WEEK.test(text)) return proposed;
  const ahead = (target - weekdayOf(today) + 7) % 7;
  return addDays(today, ahead === 0 ? 7 : ahead);
}

// Full month names only: "may" and "mar" are also ordinary words.
const FULL_MONTHS = MONTH_WORDS.flat().filter((w) => w.length >= 4 && w !== 'mei').join('|');
const DAY_WORDS = new RegExp(
  `${L}(weekend|week|month|${FULL_MONTHS}|minggu|bulan|christmas|raya|deepavali|merdeka|new\\s+year|tahun\\s+baru|\\d{1,2}(st|nd|rd|th))${R}|周末|週末|星期|礼拜|禮拜|下周|月底|月初|过年|新年|春节|圣诞`,
  'iu',
);

/** True when the text names a day in any form: an event needs one (DEC-35). */
export function hasDayCue(text: string, today = '2000-01-01'): boolean {
  return datesNamed(text, today).length > 0 || namedWeekdays(text).length > 0 || DAY_WORDS.test(text);
}
