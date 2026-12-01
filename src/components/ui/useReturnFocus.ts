import { useRef } from 'react';

/**
 * Our sheets and dialogs open from state, not from a Radix trigger, so Radix does not
 * know where to send focus on close and it lands on <body>. Remember what was focused
 * when the dialog opened and return there (WCAG 2.4.3). Pass the result as onCloseAutoFocus.
 */
export function useReturnFocus(open: boolean): (event: Event) => void {
  const opener = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);
  // Captured during render, before the dialog's own focus scope moves focus inside.
  if (open && !wasOpen.current && typeof document !== 'undefined') {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }
  wasOpen.current = open;
  return (event: Event) => {
    const el = opener.current;
    if (el && el.isConnected && el !== document.body) {
      event.preventDefault();
      el.focus();
    }
  };
}
