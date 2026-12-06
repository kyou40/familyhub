import { useEffect, useRef, type RefObject } from 'react';

/**
 * Keeps a scroller at its bottom while what is inside grows (photos, videos and maps
 * loading after the chat opens, or the phone keyboard opening), until the reader scrolls
 * up. The caller sets `stuck.current` from its scroll handler (true when near the bottom)
 * and to true whenever it scrolls to the bottom itself. `onBottom` runs after each
 * adjustment, e.g. to mark the newest message read.
 */
export function useStickToBottom(
  scroller: RefObject<HTMLElement>,
  content: RefObject<HTMLElement>,
  onBottom: () => void,
  ready = true,
) {
  const stuck = useRef(true);
  const latest = useRef(onBottom);
  latest.current = onBottom;

  useEffect(() => {
    const el = scroller.current;
    const inner = content.current;
    if (!ready || !el || !inner || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (!stuck.current) return;
      el.scrollTop = el.scrollHeight;
      latest.current();
    });
    ro.observe(inner);
    ro.observe(el);
    return () => ro.disconnect();
  }, [scroller, content, ready]);

  return stuck;
}
