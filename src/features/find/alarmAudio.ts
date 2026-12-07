// DEC-63: one shared sound output for the Find my device alarm. Browsers (above all on
// computers) only play sound after a tap or key press on the page, so the first one
// anywhere in FamilyHub unlocks it and a later ring can sound without another tap.
let ctx: AudioContext | null = null;

export function alarmAudio(): AudioContext {
  ctx ??= new AudioContext();
  return ctx;
}

/** Unlocks the alarm on the next tap or key press. Returns a function that stops listening. */
export function unlockAlarmOnGesture(): () => void {
  const events = ['pointerdown', 'keydown'] as const;
  const stop = () => events.forEach((e) => window.removeEventListener(e, unlock, true));
  function unlock() {
    stop();
    void alarmAudio()
      .resume()
      .catch(() => undefined);
  }
  events.forEach((e) => window.addEventListener(e, unlock, true));
  return stop;
}

/** Tests start from no sound output. */
export function resetAlarmAudio(): void {
  ctx = null;
}
