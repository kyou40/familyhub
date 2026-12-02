import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

export const ASIDE_MIN = 260;
export const ASIDE_MAX = 560;
export const ASIDE_DEFAULT = 320;
const STORE = 'fh.asideWidth';

export const clampWidth = (w: number) => Math.round(Math.min(ASIDE_MAX, Math.max(ASIDE_MIN, w)));

function loadWidth(): number {
  const saved = Number(localStorage.getItem(STORE));
  return Number.isFinite(saved) && saved > 0 ? clampWidth(saved) : ASIDE_DEFAULT;
}

/**
 * The right-hand column on wide screens (≥1024 px). Drag its left edge, or focus the
 * edge and use the arrow keys, to change the width; the width is kept on this device.
 */
export function ResizableAside({ label, children }: { label: string; children: ReactNode }) {
  const { t } = useTranslation();
  const [width, setWidth] = useState(loadWidth);
  const drag = useRef<{ x: number; w: number } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORE, String(width));
    } catch {
      // Not saved: the default width comes back next time.
    }
  }, [width]);

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    drag.current = { x: e.clientX, w: width };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current) setWidth(clampWidth(drag.current.w + (drag.current.x - e.clientX)));
  };
  const onPointerUp = () => {
    drag.current = null;
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 64 : 16;
    if (e.key === 'ArrowLeft') setWidth((w) => clampWidth(w + step));
    else if (e.key === 'ArrowRight') setWidth((w) => clampWidth(w - step));
    else if (e.key === 'Home') setWidth(ASIDE_MIN);
    else if (e.key === 'End') setWidth(ASIDE_MAX);
    else return;
    e.preventDefault();
  };

  return (
    <aside
      aria-label={label}
      className="relative hidden shrink-0 border-l-2 border-border lg:block"
      style={{ width }}
    >
      {/* WAI-ARIA window splitter: a focusable separator with a value is interactive by design. */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/no-noninteractive-tabindex */}
      <div tabIndex={0}
        role="separator"
        aria-orientation="vertical"
        aria-label={t('layout.resizePanel')}
        aria-valuemin={ASIDE_MIN}
        aria-valuemax={ASIDE_MAX}
        aria-valuenow={width}
        className="group absolute -left-2 top-0 z-10 flex h-full w-4 cursor-col-resize touch-none justify-center"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
        onDoubleClick={() => setWidth(ASIDE_DEFAULT)}
      >
        <span className="h-full w-1 rounded-full bg-transparent transition-colors group-hover:bg-primary group-focus-visible:bg-primary" />
      </div>
      <div className="h-full overflow-y-auto py-4 pl-4 pr-0">{children}</div>
    </aside>
  );
}
