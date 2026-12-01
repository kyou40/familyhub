// FR-066: each new message restarts the ~5 s wait, but never beyond 15 s from the
// first unchecked message, so a busy chat still gets checked. Runtime-agnostic.
import { LIMITS } from '../limits.ts';

export function shouldHandOver(a: {
  thisCreatedAt: string;
  latestCreatedAt: string;
  firstUncheckedCreatedAt: string;
  now: string;
}): boolean {
  const newer = Date.parse(a.latestCreatedAt) > Date.parse(a.thisCreatedAt);
  const waited = Date.parse(a.now) - Date.parse(a.firstUncheckedCreatedAt);
  return newer && waited < LIMITS.aiHandOverMaxMs;
}
