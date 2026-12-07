import { describe, expect, it } from 'vitest';
import { memberLabels } from '@shared/names';
import { validateLocationRequests } from '@shared/ai/location';

describe('memberLabels (review M5: members sharing a first name)', () => {
  it('uses the first name when it is the only one in the family', () => {
    expect(memberLabels([{ id: 'u1', display_name: 'Aisha Rahman' }, { id: 'u2', display_name: 'Dad' }])).toEqual({
      u1: 'Aisha',
      u2: 'Dad',
    });
  });

  it('uses the full name for members who share a first name, so each label is one person', () => {
    const labels = memberLabels([
      { id: 'u1', display_name: 'Sarah  Tan' },
      { id: 'u2', display_name: 'Sarah Lim' },
      { id: 'u3', display_name: 'Ben' },
    ]);
    expect(labels).toEqual({ u1: 'Sarah Tan', u2: 'Sarah Lim', u3: 'Ben' });
  });

  it('numbers members whose whole names are the same, in a fixed order', () => {
    const labels = memberLabels([
      { id: 'b', display_name: 'Mum' },
      { id: 'a', display_name: 'mum' },
    ]);
    expect(labels).toEqual({ a: 'mum', b: 'Mum 2' });
  });

  it('keeps every label different whatever the case', () => {
    const labels = Object.values(
      memberLabels([
        { id: 'a', display_name: 'Sarah' },
        { id: 'b', display_name: 'Sarah Lim' },
        { id: 'c', display_name: 'sarah' },
      ]),
    ).map((l) => l.toLowerCase());
    expect(new Set(labels).size).toBe(3);
  });
});

describe('location requests with two members of the same first name (review M5)', () => {
  const memberFirstNames = { 'Sarah Tan': 'u1', 'Sarah Lim': 'u2' };
  it('the person the AI names in full is the one asked, not the first Sarah', () => {
    const c = { memberFirstNames, firstNew: 0, messages: [{ text: '@Sarah Lim where are you?', from: 'Ben', mentions: ['Sarah Lim'] }] };
    expect(validateLocationRequests({ suggestions: [{ kind: 'location_request', person: 'Sarah Lim', source: 0 }] }, c)).toEqual([
      { person: 'Sarah Lim', source: 0 },
    ]);
  });
  it('a bare "Sarah" that could be either is not guessed', () => {
    const c = { memberFirstNames, firstNew: 0, messages: [{ text: 'Sarah where are you?', from: 'Ben', mentions: [] }] };
    expect(validateLocationRequests({ suggestions: [{ kind: 'location_request', person: 'Sarah', source: 0 }] }, c)).toEqual([]);
  });
});
