import { describe, expect, it } from 'vitest';
import { registrationCodeMatches } from '@shared/http';

describe('registrationCodeMatches (sign-up gate)', () => {
  it('ignores letter case and surrounding spaces, like invite codes', () => {
    expect(registrationCodeMatches('fh-abc23', 'FH-ABC23')).toBe(true);
    expect(registrationCodeMatches('  FH-ABC23 ', 'FH-ABC23')).toBe(true);
  });
  it('ignores invisible characters that come with copy and paste', () => {
    expect(registrationCodeMatches('​FH-ABC23﻿', 'FH-ABC23')).toBe(true);
    expect(registrationCodeMatches('FH- ABC23', 'FH-ABC23')).toBe(true);
  });
  it('rejects anything else, and an unset secret', () => {
    expect(registrationCodeMatches('FH-ABC24', 'FH-ABC23')).toBe(false);
    expect(registrationCodeMatches('', '')).toBe(false);
  });
});
