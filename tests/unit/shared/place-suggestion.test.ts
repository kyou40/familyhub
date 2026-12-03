import { describe, expect, it } from 'vitest';
import { validatePlaceSuggestions } from '@shared/ai/schemas';
import { audioFileName } from '@shared/ai/asr';
import { CHAT_SUGGEST_SYSTEM } from '@shared/ai/prompts';

const text = 'Hi everyone, you must try Village Park Restaurant, at Jalan SS 21/37, Damansara Utama, Petaling Jaya. Their nasi lemak is the best!';

describe('place cards (DEC-26)', () => {
  it('keeps a recommended place whose name and address are in the message', () => {
    const raw = { suggestions: [{ kind: 'place', title: 'Village Park Restaurant', address: 'Jalan SS 21/37, Damansara Utama, Petaling Jaya', category: 'food', source: 0 }] };
    expect(validatePlaceSuggestions(raw, { messageTexts: [text], firstNew: 0 })).toEqual([
      { title: 'Village Park Restaurant', address: 'Jalan SS 21/37, Damansara Utama, Petaling Jaya', icon: 'food', source: 0 },
    ]);
  });
  it('drops places not in the message, without an address, from old messages, and keeps at most one', () => {
    const raw = {
      suggestions: [
        { kind: 'place', title: 'Sushi Zanmai', address: 'Pavilion KL', category: 'food', source: 1 },
        { kind: 'place', title: 'Village Park Restaurant', address: '', source: 1 },
        { kind: 'place', title: 'Village Park Restaurant', address: 'Damansara Utama', source: 0 },
        { kind: 'place', title: 'Village Park Restaurant', address: 'Damansara Utama', category: 'spa', source: 1 },
        { kind: 'place', title: 'Village Park', address: 'Petaling Jaya', category: 'food', source: 1 },
      ],
    };
    expect(validatePlaceSuggestions(raw, { messageTexts: ['older', text], firstNew: 1 })).toEqual([
      { title: 'Village Park Restaurant', address: 'Damansara Utama', icon: 'pin', source: 1 },
    ]);
  });
  it('asks the model for places with addresses', () => {
    expect(CHAT_SUGGEST_SYSTEM).toMatch(/"kind":"place"/);
  });
  it('sends video sound tracks under a name the speech service reads', () => {
    expect(audioFileName('f/u/clip.mov')).toBe('voice.mp4');
    expect(audioFileName('f/u/clip.webm')).toBe('voice.webm');
  });
});
