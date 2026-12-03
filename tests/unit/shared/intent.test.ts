import { describe, expect, it } from 'vitest';
import { validateSuggestions } from '@shared/ai/schemas';
import { asksAi, hasTaskCue } from '@shared/ai/normalise';
import { CHAT_SUGGEST_SYSTEM } from '@shared/ai/prompts';

const ctx = { today: '2026-12-03', tz: 'Asia/Kuala_Lumpur', memberFirstNames: {} };
const one = (text: string, s: Record<string, unknown>) =>
  validateSuggestions({ suggestions: [{ source: 0, ...s }] }, { ...ctx, messageCount: 1, messageTexts: [text], firstNew: 0 });

describe('what counts as a task (DEC-27)', () => {
  it('a message to @AI is a request to the assistant, never a card', () => {
    expect(asksAi('@AI Suggest dinner for us later..We have fresh meat in fridge')).toBe(true);
    expect(one('@AI Suggest dinner for us later..We have fresh meat in fridge', { kind: 'reminder', title: 'Buy meat' })).toEqual([]);
    expect(one('@AI Suggest dinner for us later', { kind: 'event', title: 'Dinner', date: '2026-12-03' })).toEqual([]);
  });
  it('a wish or a pleasantry is not a reminder', () => {
    const text = "I'm glad to receive this praise from you, wish to start chatting with you all later 3pm";
    expect(hasTaskCue(text)).toBe(false);
    expect(one(text, { kind: 'reminder', title: 'Start chatting', date: '2026-12-03', time: '15:00' })).toEqual([]);
  });
  it('real tasks still are, in English, Malay and Chinese', () => {
    for (const t of [
      'Help to buy milk later',
      "Don't forget to call Grandma tomorrow",
      'I want some eggs!',
      'We are out of rice',
      'Tolong ambil baju dari dobi',
      '记得交电费',
      'Can someone pick up Adam at 5?',
      'Remember to buy me an orange tomorrow morning',
    ]) {
      expect(hasTaskCue(t), t).toBe(true);
    }
    expect(one('Help to buy milk later', { kind: 'reminder', title: 'Buy milk' })).toHaveLength(1);
  });
  it('tells the model about requests to the assistant and about wishes', () => {
    expect(CHAT_SUGGEST_SYSTEM).toMatch(/"to_assistant"/);
    expect(CHAT_SUGGEST_SYSTEM).toMatch(/wish to/);
  });
});

describe('no invented times on cards (FR-062)', () => {
  it('drops a time the message never gave', () => {
    const r = one('Dinner at Grandma later!', { kind: 'event', title: 'Dinner', date: '2026-12-03', time: '19:00' });
    expect(r[0]).toMatchObject({ title: 'Dinner', time: null });
    expect(one('Dinner at Grandma at 7pm', { kind: 'event', title: 'Dinner', date: '2026-12-03', time: '19:00' })[0]?.time).toBe('19:00');
    expect(one('Dinner tonight with Grandma', { kind: 'event', title: 'Dinner', date: '2026-12-03', time: '19:00' })[0]?.time).toBe('19:00');
  });
});
