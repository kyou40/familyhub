// AI evaluation (spec SC-6, AC-6.3; plan Task 19). Runs the real pipeline: the
// production prompts, the ILMU client and the server validators, on fixed dates.
//   ILMU_API_KEY=… npx tsx tests/ai/run-eval.ts
// Targets: quick-add >= 18/20, snippets >= 16/20, casual false positives <= 2 (of 25).
import { readFileSync } from 'node:fs';
import { callIlmuJson, ILMU_MODEL } from '../../supabase/functions/_shared/ai/ilmu.ts';
import { AI_REPLY_SYSTEM, CHAT_SUGGEST_SYSTEM, QUICK_ADD_SYSTEM, upcomingDays } from '../../supabase/functions/_shared/ai/prompts.ts';
import { aiReplyText, dropUnaskedAppTips } from '../../supabase/functions/_shared/ai/reply.ts';
import { validateDraftEvents, validateSuggestions } from '../../supabase/functions/_shared/ai/schemas.ts';
import { asksAi, isSkippableMessage } from '../../supabase/functions/_shared/ai/normalise.ts';

type QuickCase = {
  text: string;
  today: string;
  tz: string;
  expect: { unclear: true } | { title_contains: string; date: string; all_day: boolean; time?: string };
};
type SnippetCase = {
  messages: { author: string; body: string }[];
  today: string;
  expect: { kind: 'event' | 'reminder'; title_contains: string; date?: string | null; time?: string } | null;
};

type ReplyCase = {
  name: string;
  request: string;
  from?: string;
  general?: boolean;
  quoted?: { from: string; text: string };
  recent?: { from: string; text: string }[];
  agenda?: unknown[];
  must?: string[];
  must_not?: string[];
};

const TZ = 'Asia/Kuala_Lumpur';
const MEMBERS = ['Mum', 'Dad', 'Aisyah', 'Adam'];
const memberFirstNames = Object.fromEntries(MEMBERS.map((m, i) => [m, `00000000-0000-4000-8000-00000000000${i}`]));
const apiKey = process.env.ILMU_API_KEY;
if (!apiKey) {
  console.error('Set ILMU_API_KEY in the shell.');
  process.exit(2);
}

const load = <T>(name: string): T[] => JSON.parse(readFileSync(new URL(`./${name}.json`, import.meta.url), 'utf8'));
const weekday = (date: string) =>
  ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(`${date}T12:00:00Z`).getUTCDay()];
const titleMatches = (title: string, wanted: string) =>
  wanted.split('|').some((w) => title.toLowerCase().includes(w.toLowerCase()));

async function quickAdd(c: QuickCase): Promise<[boolean, string]> {
  const reply = await callIlmuJson({
    apiKey: apiKey!,
    system: QUICK_ADD_SYSTEM,
    user: { text: c.text, today: c.today, weekday: weekday(c.today), time_zone: c.tz, days: upcomingDays(c.today), members: MEMBERS },
    timeoutMs: 20_000,
  });
  const r = validateDraftEvents(reply, { today: c.today, tz: c.tz, memberFirstNames, text: c.text });
  const got = JSON.stringify(r);
  if ('unclear' in c.expect) return ['unclear' in r, got];
  const e = c.expect;
  const ok =
    'ok' in r &&
    r.ok.some(
      (d) =>
        titleMatches(d.title, e.title_contains) &&
        d.date === e.date &&
        d.all_day === e.all_day &&
        (e.time === undefined || d.start_time === e.time),
    );
  return [ok, got];
}

async function suggest(c: SnippetCase) {
  if (c.messages.every((m) => isSkippableMessage(m.body))) return [];
  const reply = await callIlmuJson({
    apiKey: apiKey!,
    system: CHAT_SUGGEST_SYSTEM,
    user: {
      today: c.today,
      weekday: weekday(c.today),
      time_zone: TZ,
      days: upcomingDays(c.today),
      members: MEMBERS,
      messages: c.messages.map((m, index) => ({ index, from: m.author, text: m.body, ...(asksAi(m.body) ? { to_assistant: true } : {}), new: true })),
    },
    timeoutMs: 20_000,
  });
  return validateSuggestions(reply, {
    today: c.today,
    tz: TZ,
    memberFirstNames,
    messageCount: c.messages.length,
    messageTexts: c.messages.map((m) => m.body),
  }).filter((s) => s.kind === 'reminder' || s.date !== null);
}

async function snippet(c: SnippetCase): Promise<[boolean, string]> {
  const got = await suggest(c);
  const e = c.expect!;
  const ok = got.some(
    (s) =>
      s.kind === e.kind &&
      titleMatches(s.title, e.title_contains) &&
      (e.date === undefined || s.date === e.date) &&
      (e.time === undefined || s.time === e.time),
  );
  return [ok, JSON.stringify(got)];
}

// DEC-64: checks every @AI reply must pass, on top of each case's own.
const REPLY_NEVER = [
  /as an ai( language model)?/i,
  /google calendar|whatsapp|notes app|shopping list feature|to-?do (list )?feature/i,
];
// An everyday question gets an answer, not a refusal.
const REFUSAL = [
  /(can't|cannot|can not|unable to|not able to|don't have access to|do not have access to)[^.]{0,40}(internet|browse|online|recipes|ideas)/i,
  /look (it |them |this )?up online/i,
];

async function replyCase(c: ReplyCase): Promise<[boolean, string]> {
  const raw = await callIlmuJson({
    apiKey: apiKey!,
    system: AI_REPLY_SYSTEM,
    user: JSON.stringify({
      today: '2026-12-08',
      weekday: 'Tuesday',
      time_zone: TZ,
      from: c.from ?? 'Mum',
      request: c.request,
      quoted: c.quoted ?? null,
      recent: c.recent ?? [],
      agenda: c.agenda ?? [],
    }),
    timeoutMs: 30_000,
  });
  const cleaned = aiReplyText(raw);
  const text = cleaned && dropUnaskedAppTips(cleaned, c.request);
  if (!text) return [false, 'no reply'];
  const problems: string[] = [];
  for (const m of c.must ?? []) if (!new RegExp(m, 'i').test(text)) problems.push(`missing /${m}/`);
  for (const m of c.must_not ?? []) if (new RegExp(m, 'im').test(text)) problems.push(`has /${m}/`);
  for (const r of REPLY_NEVER) if (r.test(text)) problems.push(`has ${r}`);
  if (c.general) for (const r of REFUSAL) if (r.test(text)) problems.push(`refuses ${r}`);
  if (text.length > 900) problems.push(`too long (${text.length})`);
  // The answer is in the request's language.
  const req = c.request.replace(/@ai/i, '');
  const malayWords = (s: string) => (s.match(/\b(anda|sila|boleh|untuk|dengan|yang|tak|saya|atau|ini)\b/gi) ?? []).length;
  if (/[一-鿿]/.test(req)) {
    if (!/[一-鿿]{4}/.test(text)) problems.push('not in Chinese');
  } else if (malayWords(req) >= 1 || /\b(cadangan|makan|malam)\b/i.test(req)) {
    if (malayWords(text) < 2) problems.push('not in Malay');
  } else if (malayWords(text) >= 2 || /[一-鿿]{4}/.test(text)) {
    problems.push('not in English');
  }
  return [problems.length === 0, `${problems.join(', ')} :: ${text.replace(/\n/g, ' ')}`];
}

async function casual(c: SnippetCase): Promise<[boolean, string]> {
  const got = await suggest(c);
  return [got.length === 0, JSON.stringify(got)];
}

async function runSet<C>(label: string, cases: C[], run: (c: C) => Promise<[boolean, string]>, describe: (c: C) => string) {
  let passed = 0;
  for (const c of cases) {
    let ok = false;
    let got = '';
    try {
      [ok, got] = await run(c);
    } catch (e) {
      got = String(e);
    }
    if (ok) passed++;
    else console.log(`  MISS ${label}: ${describe(c)}\n       got ${got.slice(0, 300)}`);
  }
  return passed;
}

// Which sets to run: all by default, or e.g. `-- hard` for the harder ones only (DEC-35).
const only = process.argv[2];
const want = (name: string) => !only || name.startsWith(only) || only === name;

const results: { name: string; passed: number; total: number; target: number; casual?: boolean }[] = [];
async function runNamed(name: string, kind: 'quick' | 'snippet' | 'casual' | 'reply', target: number) {
  if (!want(name)) return;
  const cases = load<never>(name);
  const run = kind === 'quick' ? quickAdd : kind === 'snippet' ? snippet : kind === 'reply' ? replyCase : casual;
  const describe = (c: QuickCase | SnippetCase | ReplyCase) =>
    'name' in c ? c.name : 'text' in c ? c.text : c.messages.map((m) => m.body).join(' / ');
  const passed = await runSet(name, cases, run as (c: never) => Promise<[boolean, string]>, describe as (c: never) => string);
  results.push({ name, passed, total: cases.length, target, casual: kind === 'casual' });
}

await runNamed('quick-add', 'quick', 18);
await runNamed('chat-snippets', 'snippet', 16);
await runNamed('casual', 'casual', 2);
await runNamed('hard-quick-add', 'quick', 8);
await runNamed('hard-snippets', 'snippet', 12);
await runNamed('hard-casual', 'casual', 1);
// DEC-57: how this family really writes (typos, "Add reminder …", Malay, Chinese).
await runNamed('real-snippets', 'snippet', 18);
await runNamed('real-casual', 'casual', 1);
// DEC-64: @AI answers everyday questions, stays grounded in the calendar and chat.
await runNamed('reply', 'reply', 22);

console.log(`
model ${ILMU_MODEL}`);
let pass = true;
for (const r of results) {
  if (r.casual) {
    const wrong = r.total - r.passed;
    console.log(`${r.name} false cards ${wrong}/${r.total} (target at most ${r.target})`);
    pass &&= wrong <= r.target;
  } else {
    console.log(`${r.name} ${r.passed}/${r.total} (target ${r.target})`);
    pass &&= r.passed >= r.target;
  }
}
console.log(pass ? 'PASS' : 'FAIL');
process.exit(pass ? 0 : 1);
