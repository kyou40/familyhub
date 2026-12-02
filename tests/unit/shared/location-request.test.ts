import { describe, expect, it } from 'vitest';
import {
  asksWhereabouts,
  fallbackLocationRequests,
  mergeRequests,
  validateLocationRequests,
  type LocationContext,
} from '@shared/ai/location';

const members = { Mum: 'u-mum', Dad: 'u-dad', Kid: 'u-kid' };
const ctx = (messages: LocationContext['messages'], firstNew = 0): LocationContext => ({
  memberFirstNames: members,
  messages,
  firstNew,
});

describe('location requests (DEC-22)', () => {
  it('recognises "where are you" in the ways the family writes it', () => {
    for (const t of [
      '@Dad, where are you?',
      'Dad where r u',
      'Where’re you?',
      'Dad reached yet?',
      'otw?',
      'Dad kat mana?',
      'Abah di mana sekarang',
      'dah sampai?',
      '爸爸你在哪里？',
      'நீங்க எங்கே?',
    ]) {
      expect(asksWhereabouts(t), t).toBe(true);
    }
    for (const t of ['Dinner at 7', 'Where shall we eat', 'Thanks Dad', 'Buy milk please']) {
      expect(asksWhereabouts(t), t).toBe(false);
    }
  });

  it('keeps an AI request for the mentioned member who is asked', () => {
    const c = ctx([{ text: '@Dad, where are you?', from: 'Mum', mentions: ['Dad'] }]);
    expect(validateLocationRequests({ suggestions: [{ kind: 'location_request', person: 'Dad', source: 0 }] }, c)).toEqual([
      { person: 'Dad', source: 0 },
    ]);
  });

  it('drops requests that are not grounded', () => {
    const c = ctx(
      [
        { text: 'Where are you, Dad?', from: 'Mum', mentions: [] },
        { text: 'Dinner at 7', from: 'Kid', mentions: ['Dad'] },
        { text: 'Where are you?', from: 'Dad', mentions: [] },
      ],
      1,
    );
    const raw = {
      suggestions: [
        { kind: 'location_request', person: 'Dad', source: 0 }, // an old message
        { kind: 'location_request', person: 'Dad', source: 1 }, // does not ask where
        { kind: 'location_request', person: 'Dad', source: 2 }, // Dad asking himself
        { kind: 'location_request', person: 'Grandpa', source: 2 }, // not a member
        { kind: 'event', person: 'Dad', source: 2 },
      ],
    };
    expect(validateLocationRequests(raw, c)).toEqual([]);
  });

  it('falls back to the @mention when the model says nothing', () => {
    const c = ctx([
      { text: 'old: where are you', from: 'Mum', mentions: ['Kid'] },
      { text: '@Dad @Kid where are you both?', from: 'Mum', mentions: ['Dad', 'Kid', 'Mum'] },
    ], 1);
    expect(fallbackLocationRequests(c)).toEqual([
      { person: 'Dad', source: 1 },
      { person: 'Kid', source: 1 },
    ]);
  });

  it('merges without duplicates, at most three', () => {
    expect(
      mergeRequests(
        [{ person: 'Dad', source: 1 }],
        [
          { person: 'Dad', source: 1 },
          { person: 'Kid', source: 1 },
          { person: 'Mum', source: 2 },
          { person: 'Kid', source: 2 },
        ],
      ),
    ).toEqual([
      { person: 'Dad', source: 1 },
      { person: 'Kid', source: 1 },
      { person: 'Mum', source: 2 },
    ]);
  });
});
