import { LIMITS, charLength } from '@shared/limits';

/**
 * A message is 1 to 1000 characters (code points) after trimming (FR-022). Returns the
 * trimmed text, or null when it is blank or too long. Plain code, so the chat does not
 * load a validation library on the first screen.
 */
export function checkMessage(text: string): string | null {
  const s = text.trim();
  const n = charLength(s);
  return n >= LIMITS.message.min && n <= LIMITS.message.max ? s : null;
}
