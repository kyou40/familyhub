import { describe, expect, it } from 'vitest';
import { insertMention, matchMembers, mentionedIds, mentionQuery, splitMentions } from '@/features/chat/mentions';

const members = [
  { id: 'd', name: 'Dad Tan' },
  { id: 'k', name: 'Kid Tan' },
  { id: 'g', name: 'Grandma' },
];

describe('@mentions (DEC-22)', () => {
  it('finds the @ being typed before the caret', () => {
    expect(mentionQuery('@', 1)).toEqual({ start: 0, query: '' });
    expect(mentionQuery('Hi @Da', 6)).toEqual({ start: 3, query: 'Da' });
    expect(mentionQuery('Hi @Dad T', 9)).toEqual({ start: 3, query: 'Dad T' });
    expect(mentionQuery('mail me@home.com', 16)).toBeNull();
    expect(mentionQuery('@Dad\nwhere', 10)).toBeNull();
    expect(mentionQuery('no at here', 10)).toBeNull();
  });

  it('matches by the start of any word of the name', () => {
    expect(matchMembers(members, 'da').map((m) => m.id)).toEqual(['d']);
    expect(matchMembers(members, 'tan').map((m) => m.id)).toEqual(['d', 'k']);
    expect(matchMembers(members, '').map((m) => m.id)).toEqual(['d', 'k', 'g']);
    expect(matchMembers(members, 'zz')).toEqual([]);
  });

  it('inserts "@Name " and moves the caret after it', () => {
    expect(insertMention('Hi @Da where', 3, 6, 'Dad Tan')).toEqual({ text: 'Hi @Dad Tan where', caret: 12 });
  });

  it('sends only mentions still written in the text', () => {
    expect(mentionedIds('@Dad Tan where are you?', members)).toEqual(['d']);
    expect(mentionedIds('where are you?', members)).toEqual([]);
  });

  it('splits a message so mentions can be highlighted, longest name first', () => {
    expect(splitMentions('@Dad Tan, where are you? @Grandma too', ['Dad', 'Dad Tan', 'Grandma'])).toEqual([
      { text: '@Dad Tan', mention: true },
      { text: ', where are you? ', mention: false },
      { text: '@Grandma', mention: true },
      { text: ' too', mention: false },
    ]);
    expect(splitMentions('plain', [])).toEqual([{ text: 'plain', mention: false }]);
  });
});

describe('@AI (DEC-25)', () => {
  it('asks the assistant only for @AI as a word', async () => {
    const { asksAi } = await import('@/features/chat/mentions');
    expect(asksAi('@AI what should we cook?')).toBe(true);
    expect(asksAi('ok @ai, summarise this')).toBe(true);
    expect(asksAi('@Aisyah dinner?')).toBe(false);
    expect(asksAi('mail x@ai.com')).toBe(false);
    expect(asksAi(null)).toBe(false);
  });
  it('is never sent as a member mention', async () => {
    const { AI_MENTION, mentionedIds } = await import('@/features/chat/mentions');
    expect(mentionedIds('@AI and @Dad', [AI_MENTION, { id: 'd1', name: 'Dad' }])).toEqual(['d1']);
  });
});
