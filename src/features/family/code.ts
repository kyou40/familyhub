import { INVITE_ALPHABET } from '@shared/limits';

/** Upper-cases as you type and keeps only invite alphabet characters (F.3 Welcome). */
export function normaliseCode(input: string): string {
  return [...input.toUpperCase()]
    .filter((c) => INVITE_ALPHABET.includes(c))
    .join('')
    .slice(0, 8);
}
