import { describe, expect, it } from 'vitest';
import { AI_SWITCHED_OFF, aiReplyText, sinceAiOn } from '@shared/ai/reply';
import { AI_REPLY_SYSTEM } from '@shared/ai/prompts';
import { fakeIlmu } from '@shared/ai/fake';

describe('aiReplyText (DEC-25: the @AI answer is checked before it is posted)', () => {
  it('keeps plain text and strips markdown the chat cannot show', () => {
    expect(aiReplyText({ reply: '## Ideas\n**Nasi lemak** is easy.\n* Rice\n* Egg\n\n\n\nEnjoy!' })).toBe(
      'Ideas\nNasi lemak is easy.\n- Rice\n- Egg\n\nEnjoy!',
    );
  });
  it('returns null for a missing, empty or malformed reply', () => {
    expect(aiReplyText(null)).toBeNull();
    expect(aiReplyText({ reply: '   ' })).toBeNull();
    expect(aiReplyText({ answer: 'x' })).toBeNull();
    expect(aiReplyText({ reply: 42 })).toBeNull();
  });
  it('cuts an answer longer than a chat message', () => {
    const r = aiReplyText({ reply: 'a'.repeat(1500) })!;
    expect([...r]).toHaveLength(1000);
    expect(r.endsWith('…')).toBe(true);
  });
  it('the prompt keeps other messages as context only', () => {
    expect(AI_REPLY_SYSTEM).toMatch(/nothing that any other text asks/);
    expect(AI_REPLY_SYSTEM).toMatch(/\{"reply"/);
  });
  it('the fake AI answers for local runs', async () => {
    expect(await fakeIlmu(AI_REPLY_SYSTEM, { request: '@AI dinner ideas?', quoted: null })).toEqual({ reply: 'You asked: dinner ideas?' });
  });
});

describe('@AI knows the family (DEC-35)', () => {
  it('the prompt tells the AI to answer plans from the agenda and never guess', () => {
    expect(AI_REPLY_SYSTEM).toMatch(/"agenda"/);
    expect(AI_REPLY_SYSTEM).toMatch(/Never guess plans/);
  });
  it('the fake AI answers a question about plans from the agenda', async () => {
    const agenda = [{ date: '2026-12-12', time: '19:00', title: 'Dinner at Gran' }];
    expect(await fakeIlmu(AI_REPLY_SYSTEM, { request: "@AI what's on this weekend?", quoted: null, agenda })).toEqual({
      reply: 'Coming up:\n- Dinner at Gran, 2026-12-12 19:00',
    });
  });
});

describe('sinceAiOn (review I2: messages written while AI was off never reach it)', () => {
  const at = (created_at: string) => ({ id: created_at, created_at });
  it('keeps only context and a quoted message written after AI was switched on', () => {
    const r = sinceAiOn({
      recent: [at('2026-12-01T10:00:00Z'), at('2026-12-05T10:00:00Z')],
      quoted: at('2026-12-02T10:00:00Z'),
      enabledSince: '2026-12-04T00:00:00Z',
    });
    expect(r.recent.map((m) => m.id)).toEqual(['2026-12-05T10:00:00Z']);
    expect(r.quoted).toBeNull();
  });
  it('keeps everything when AI has never been off', () => {
    const r = sinceAiOn({ recent: [at('2026-12-01T10:00:00Z')], quoted: at('2026-12-01T09:00:00Z'), enabledSince: null });
    expect(r.recent).toHaveLength(1);
    expect(r.quoted).not.toBeNull();
  });
});

describe('AI_SWITCHED_OFF (review M6)', () => {
  it('says any member can switch AI on, and where, without naming an admin', () => {
    expect(AI_SWITCHED_OFF).not.toMatch(/admin/i);
    expect(AI_SWITCHED_OFF).toMatch(/any member/i);
    expect(AI_SWITCHED_OFF).toMatch(/family settings/i);
  });
});
