import { THEME_HEX, THEMES, type Theme } from '@shared/limits';

const STORE = 'fh.theme';

/** Switches the colour theme at once (DEC-23) and keeps it for the next load on this device. */
export function applyTheme(theme: Theme): void {
  const t = THEMES.includes(theme) ? theme : 'blue';
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_HEX[t]);
  try {
    localStorage.setItem(STORE, t);
  } catch {
    // Not remembered: the profile still brings it back after login.
  }
}
