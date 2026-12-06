// A deterministic stand-in for the AI service when AI_FAKE=1 (local runs, e2e,
// demos without the key). It understands just enough English to exercise the flow:
// today/tomorrow, weekday names, "at 7 PM" / "19:00", and "[ai-down]" to simulate an outage.
import { AiUnavailableError } from './ilmu.ts';
import { AI_REPLY_SYSTEM, CHAT_SUGGEST_SYSTEM, TRANSLATE_SYSTEM } from './prompts.ts';

type User = { text?: string; today: string; weekday?: string; members?: string[]; messages?: { index: number; text: string }[] };

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function findDate(text: string, today: string): string | null {
  const t = text.toLowerCase();
  if (/\btomorrow\b/.test(t)) return addDays(today, 1);
  if (/\btoday\b|\btonight\b/.test(t)) return today;
  const todayDow = new Date(`${today}T12:00:00Z`).getUTCDay();
  for (const [i, day] of DAYS.entries()) {
    if (new RegExp(`\\b${day}\\b`).test(t)) return addDays(today, ((i - todayDow + 7) % 7) || 7);
  }
  return null;
}

function findTime(text: string): string | null {
  const m = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i.exec(text) ?? /\b(\d{1,2}):(\d{2})\b/.exec(text);
  if (!m) return null;
  let h = Number(m[1]);
  const min = m[2] ?? '00';
  const ampm = m[3]?.toLowerCase();
  if (ampm === 'pm' && h < 12) h += 12;
  if (ampm === 'am' && h === 12) h = 0;
  return h <= 23 ? `${String(h).padStart(2, '0')}:${min}` : null;
}

function titleOf(text: string): string {
  const cut = text.split(/\b(?:next|this|on|at|tomorrow|today|tonight|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i)[0] ?? text;
  const t = cut.trim().replace(/[.,!?]+$/, '');
  return t ? t[0]!.toUpperCase() + t.slice(1) : 'Event';
}

export async function fakeIlmu(system: string, user: unknown): Promise<unknown> {
  const u = user as User;
  const all = [u.text ?? '', ...(u.messages ?? []).map((m) => m.text)].join(' ');
  if (all.includes('[ai-down]')) throw new AiUnavailableError('fake outage');

  if (system === AI_REPLY_SYSTEM) {
    const r = user as { request: string; quoted: string | null; agenda?: { date: string; time: string | null; title: string }[] };
    // DEC-35: a question about plans is answered from the agenda.
    if (/\b(what'?s on|plans?|schedule|coming up)\b/i.test(r.request) && r.agenda) {
      const list = r.agenda.slice(0, 3).map((i) => `- ${i.title}, ${i.date}${i.time ? ` ${i.time}` : ''}`);
      return { reply: list.length ? `Coming up:\n${list.join('\n')}` : 'I do not see anything in the calendar.' };
    }
    return { reply: `You asked: ${r.request.replace(/@ai\b/gi, '').trim()}${r.quoted ? ` (about: ${r.quoted})` : ''}` };
  }

  if (system === TRANSLATE_SYSTEM) {
    const t = user as { text: string; target_language: string };
    return { text: `[${t.target_language}] ${t.text}` };
  }

  if (system === CHAT_SUGGEST_SYSTEM) {
    const msgs = u.messages ?? [];
    const last = msgs[msgs.length - 1];
    if (!last) return { suggestions: [] };
    const date = findDate(last.text, u.today);
    if (/\b(remind|buy|bring|call)\b/i.test(last.text)) {
      return { suggestions: [{ kind: 'reminder', title: titleOf(last.text.replace(/^remind (me|us) to /i, '')), date, time: findTime(last.text), person: null, source: last.index }] };
    }
    if (date) {
      return { suggestions: [{ kind: 'event', title: titleOf(last.text), date, time: findTime(last.text), person: null, source: last.index }] };
    }
    return { suggestions: [] };
  }

  const text = u.text ?? '';
  const date = findDate(text, u.today);
  if (!date) return { status: 'unclear', question: 'Which day? Try: Dinner next Saturday at 7 PM' };
  return {
    status: 'ok',
    events: [{ title: titleOf(text), date, start_time: findTime(text), end_time: null, place: null, participants: [], category: 'other', repeat: 'none', reminder_minutes: null }],
  };
}
