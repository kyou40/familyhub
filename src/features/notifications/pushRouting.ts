/**
 * Whether a push becomes a system notification. With the app on screen a toast is
 * enough, except for Find my device (DEC-63): a computer's browser blocks the app's alarm
 * until someone taps the page, so the system notification (with its sound) always shows.
 */
export function showsSystemNotification(kind: string | undefined, appVisible: boolean): boolean {
  return !appVisible || kind === 'find_device';
}
