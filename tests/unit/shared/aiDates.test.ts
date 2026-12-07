import { describe, expect, it } from 'vitest';
import { datesNamed, hasDayCue, resolveDate } from '@shared/ai/dates';
import { validateDraftEvents, validateSuggestions } from '@shared/ai/schemas';

// 2026-12-01 is a Tuesday.
const TODAY = '2026-12-01';

describe('datesNamed (DEC-35: dates the text states, in English, Malay and Chinese)', () => {
  it.each([
    ['lunch day after tomorrow', '2026-12-03'],
    ['lusa pukul 10 pagi servis kereta', '2026-12-03'],
    ['后天去看医生', '2026-12-03'],
    ['dinner tomorrow', '2026-12-02'],
    ['Esok pagi pukul 8 Adam ada appointment', '2026-12-02'],
    ['明天记得带雨伞', '2026-12-02'],
    ['makan malam ni', '2026-12-01'],
    ['今晚吃火锅', '2026-12-01'],
    ['Parents day at school Friday 11 December', '2026-12-11'],
    ['Christmas lunch on 22 Dec at 1pm', '2026-12-22'],
    ['Hari Sukan sekolah 17 Dis', '2026-12-17'],
    ['Road tax expires 15/12', '2026-12-15'],
    ['Open house on the 13th from 11am', '2026-12-13'],
    ['recital on the 20th', '2026-12-20'],
    ['school party on the last Friday of December', '2026-12-25'],
    ['first Monday of January', '2027-01-04'],
    ['12月25日圣诞节', '2026-12-25'],
    ['New year trip on 2 January', '2027-01-02'],
  ])('%s → %s', (text, date) => {
    expect(datesNamed(text, TODAY)).toEqual([date]);
  });

  it('names nothing for a weekday alone or no day at all', () => {
    expect(datesNamed('dinner on Saturday', TODAY)).toEqual([]);
    expect(datesNamed('see you at dinner later', TODAY)).toEqual([]);
  });

  it('does not read a time as a date', () => {
    expect(datesNamed('pickup at 1.30 tomorrow', TODAY)).toEqual(['2026-12-02']);
  });
});

describe('resolveDate (DEC-35)', () => {
  it('trusts a written date over a weekday the model guessed', () => {
    expect(resolveDate('Parents day Friday 11 December', '2026-12-04', TODAY)).toBe('2026-12-11');
  });
  it('puts Malay and Chinese weekdays on the right day', () => {
    expect(resolveDate('hari Rabu ada latihan', '2026-12-03', TODAY)).toBe('2026-12-02');
    expect(resolveDate('Sabtu ni makan malam', '2026-12-12', TODAY)).toBe('2026-12-05');
    expect(resolveDate('星期六晚上7点吃饭', '2026-12-06', TODAY)).toBe('2026-12-05');
  });
  it("puts 'next week' weekdays in next week", () => {
    expect(resolveDate('下星期三下午三点看牙医', '2026-12-02', TODAY)).toBe('2026-12-09');
    expect(resolveDate('dentist next week Wednesday', '2026-12-02', TODAY)).toBe('2026-12-09');
    expect(resolveDate('Rabu minggu depan', '2026-12-02', TODAY)).toBe('2026-12-09');
  });
  it('keeps the guess when the text names no day', () => {
    expect(resolveDate('end of the month', '2026-12-31', TODAY)).toBe('2026-12-31');
  });
});

describe('hasDayCue (DEC-35: an event needs a day in the words)', () => {
  it.each(['dinner on Saturday', 'Sabtu ni', '星期六', 'this weekend', 'tomorrow', 'on the 13th', '17 Dis', 'next week', 'tonight'])(
    '%s has a day',
    (t) => expect(hasDayCue(t)).toBe(true),
  );
  it.each(['Looking forward to seeing everyone at dinner later!', 'see you soon', 'Thanks for the flowers'])('%s has none', (t) =>
    expect(hasDayCue(t)).toBe(false),
  );
});

const members = { Mum: 'u-mum', Dad: 'u-dad', Adam: 'u-adam' };
const ctx = { today: TODAY, tz: 'Asia/Kuala_Lumpur', memberFirstNames: members };
const one = (s: Record<string, unknown>, texts: string[]) =>
  validateSuggestions({ suggestions: [{ source: texts.length - 1, person: null, time: null, ...s }] }, {
    ...ctx,
    messageCount: texts.length,
    messageTexts: texts,
  });

describe('validateSuggestions, DEC-35', () => {
  it('keeps Chinese titles taken from a Chinese message', () => {
    expect(one({ kind: 'reminder', title: '带雨伞', date: '2026-12-02' }, ['明天记得带雨伞'])).toHaveLength(1);
    expect(one({ kind: 'event', title: '去外婆家吃饭', date: '2026-12-05', time: '19:00' }, ['星期六晚上7点去外婆家吃饭'])[0]).toMatchObject({
      date: '2026-12-05',
      time: '19:00',
    });
  });
  it('drops a reminder for something already done or not needed', () => {
    expect(one({ kind: 'reminder', title: 'Buy milk', date: null }, ['I already bought the milk, no need'])).toEqual([]);
    expect(one({ kind: 'reminder', title: 'Buy eggs', date: null }, ['No need to buy eggs, we still have plenty'])).toEqual([]);
    expect(one({ kind: 'reminder', title: 'Beli susu', date: null }, ['Susu dah beli, tak payah'])).toEqual([]);
  });
  it('drops an event that was called off', () => {
    expect(one({ kind: 'event', title: 'Dinner', date: '2026-12-06' }, ["Sunday's dinner is cancelled, Grandma is not well"])).toEqual([]);
  });
  it('drops an event whose message names no day', () => {
    expect(one({ kind: 'event', title: 'Dinner', date: '2026-12-01' }, ['Looking forward to seeing everyone at dinner later!'])).toEqual([]);
  });
  it('takes the day for an event from earlier in the same exchange', () => {
    const r = validateSuggestions(
      { suggestions: [{ kind: 'event', title: 'Dinner', date: '2026-12-05', time: '19:00', source: 1 }] },
      { ...ctx, messageCount: 2, messageTexts: ['Dinner at Gran on Saturday?', 'Yes, dinner at 7 works'] },
    );
    expect(r[0]?.date).toBe('2026-12-05');
  });
  it('accepts a task asked as "who is picking … up"', () => {
    const texts = ["Who's picking Adam up from school on Friday?", 'I cannot, meeting at 4', "ok I'll do it then"];
    const r = validateSuggestions(
      { suggestions: [{ kind: 'reminder', title: 'Pick up Adam from school', date: '2026-12-04', time: null, source: 0 }] },
      { ...ctx, messageCount: 3, messageTexts: texts },
    );
    expect(r[0]).toMatchObject({ kind: 'reminder', date: '2026-12-04' });
  });
});

describe('validateDraftEvents, DEC-35', () => {
  const draft = (text: string, date: string) =>
    validateDraftEvents({ status: 'ok', events: [{ title: 'X', date }] }, { ...ctx, text });
  it.each([
    ['lunch day after tomorrow 12.30pm', '2026-12-02', '2026-12-03'],
    ['lusa pukul 10 pagi servis kereta', '2026-12-01', '2026-12-03'],
    ['school party on the last Friday of December at 2pm', '2026-12-04', '2026-12-25'],
  ])('%s', (text, guessed, want) => {
    const r = draft(text, guessed);
    expect('ok' in r && r.ok[0]?.date).toBe(want);
  });
});

// DEC-42: "Dun take my cats" asks someone not to do something, and "Need to fetch you?"
// only offers; neither is a task until someone asks for it or agrees.
describe('validateSuggestions, DEC-42', () => {
  it.each([
    ['Dun take my cats', 'Dun take my cats'],
    ['Dun take my cats', 'Take cats'],
    ["Don't touch my chocolate in the fridge", 'Touch chocolate'],
    ['Do not open the door for strangers', 'Open the door'],
    ['Jangan ambil kucing saya', 'Ambil kucing'],
    ['别拿我的猫', '拿我的猫'],
  ])('drops a reminder from a message telling someone not to do something: %s', (said, title) => {
    expect(one({ kind: 'reminder', title, date: null }, [said])).toEqual([]);
  });

  it.each([
    ["Don't forget to feed the cats", 'Feed the cats'],
    ['Jangan lupa beli susu', 'Beli susu'],
    ['别忘了带雨伞', '带雨伞'],
    ["Don't take my cats, take the dog to the vet", 'Take the dog to the vet'],
    ['Can someone buy milk?', 'Buy milk'],
  ])('keeps a real task: %s', (said, title) => {
    expect(one({ kind: 'reminder', title, date: null }, [said])).toHaveLength(1);
  });

  it.each([
    ['Need to fetch you?', 'Fetch KY'],
    ['Want me to buy bread?', 'Buy bread'],
    ['Should I pick up Adam?', 'Pick up Adam'],
    ['Nak saya ambil?', 'Ambil'],
  ])('drops a reminder from a question that only offers: %s', (said, title) => {
    expect(one({ kind: 'reminder', title, date: null }, [said])).toEqual([]);
  });

  it('suggests the task once the offer is accepted', () => {
    expect(one({ kind: 'reminder', title: 'Fetch Aisyah', date: null }, ['Need to fetch you?', 'Yes please'])).toHaveLength(1);
  });
});

// DEC-50: "Take..with yun yun" leaves out what to take; it is time with someone, not a
// task. A reminder needs something to act on, not only who it is with.
describe('validateSuggestions, DEC-50', () => {
  it.each([
    ['Take..with yun yun', 'Take with yun yun'],
    ['Take..with yun yun', 'Take dinner with Yun Yun'],
    ['Take… with Adam', 'Take with Adam'],
    ['Go with Adam', 'Go with Adam'],
    ['Makan dengan Yun Yun', 'Makan dengan Yun Yun'],
  ])('drops a reminder with nothing to act on: %s → %s', (said, title) => {
    expect(one({ kind: 'reminder', title, date: null }, [said])).toEqual([]);
  });

  it.each([
    ['Take the cake to Gran with Adam', 'Take the cake to Gran'],
    ['Pick up Adam with Yun Yun at 5', 'Pick up Adam'],
    ['Buy milk... and eggs please', 'Buy milk and eggs'],
    ['Please take Yun Yun to the dentist', 'Take Yun Yun to the dentist'],
  ])('keeps a task that says what to do: %s', (said, title) => {
    expect(one({ kind: 'reminder', title, date: null }, [said])).toHaveLength(1);
  });
});

// DEC-55: "Add reminder me daily exercise" asks for a reminder in so many words; the word
// "reminder" is a request, like "remind".
describe('validateSuggestions, DEC-55', () => {
  it.each([
    ['Add reminder me  daily exercise', 'Daily exercise'],
    ['Add reminder exercise...', 'Exercise'],
    ['Set a reminder to water the plants', 'Water the plants'],
    ['Reminder: dentist for Adam', 'Dentist for Adam'],
  ])('keeps a reminder the message asks for: %s', (said, title) => {
    expect(one({ kind: 'reminder', title, date: null }, [said])).toHaveLength(1);
  });

  it('still drops a reminder from a message with no request', () => {
    expect(one({ kind: 'reminder', title: 'Exercise', date: null }, ['Exercise was fun today'])).toEqual([]);
  });
});

// DEC-57: found by the realistic eval set (tests/ai/real-*.json).
describe('DEC-57: dates and threads from real family chat', () => {
  it('reads a bare "20th" in the month the message already named', () => {
    expect(datesNamed('Cuti sekolah start 19 Dec, we go Penang 20th', '2026-12-01')).toEqual(['2026-12-19', '2026-12-20']);
    expect(resolveDate('Cuti sekolah start 19 Dec, we go Penang 20th', '2026-12-20', '2026-12-01')).toBe('2026-12-20');
  });
  it('a bare ordinal with no month named is not a date', () => {
    expect(datesNamed("Adam's 5th birthday party", '2026-12-01')).toEqual([]);
    expect(resolveDate("Adam's 5th birthday party on Saturday", '2026-12-05', '2026-12-01')).toBe('2026-12-05');
  });
  it('an answer to "what to buy?" is a task', () => {
    const texts = ['Anyone going to the market?', 'I can go, what to buy?', 'Eggs and bread'];
    expect(one({ kind: 'reminder', title: 'Buy eggs', date: null }, texts)).toHaveLength(1);
  });
  it('a card citing the question is moved to the answer that names the thing', () => {
    const texts = ['Anyone going to the market?', 'I can go, what to buy?', 'Eggs and bread'];
    expect(one({ kind: 'reminder', title: 'Buy eggs', date: null, source: 0 }, texts)).toMatchObject([{ source: 2 }]);
  });
  it('an answer to a question that asks for nothing is not', () => {
    const texts = ['How was school?', 'Eggs and bread for lunch'];
    expect(one({ kind: 'reminder', title: 'Buy eggs', date: null }, texts)).toEqual([]);
  });
});
