import { LIMITS } from '@shared/limits';

/** FR-085: a pin older than 15 minutes is grey and says Last seen. */
export function pinState(updatedAt: string, now: string): { stale: boolean; label: string } {
  const minutes = Math.max(0, Math.floor((Date.parse(now) - Date.parse(updatedAt)) / 60_000));
  const ago = minutes === 0 ? 'just now' : `${minutes} minute${minutes === 1 ? '' : 's'} ago`;
  const stale = minutes > LIMITS.locationStaleMinutes;
  return { stale, label: stale ? `Last seen ${ago}` : `Updated ${ago}` };
}
