import { describe, expect, it } from 'vitest';
import { aiReplyText } from '@shared/ai/reply';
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
