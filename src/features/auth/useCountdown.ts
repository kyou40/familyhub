import { useCallback, useEffect, useState } from 'react';

/** Seconds left on a resend cooldown (60 s by default, FR-003). */
export function useCountdown(): { secondsLeft: number; start: (seconds?: number) => void } {
  const [until, setUntil] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (until === null) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [until]);

  const start = useCallback((seconds = 60) => {
    setNow(Date.now());
    setUntil(Date.now() + seconds * 1000);
  }, []);

  const secondsLeft = until === null ? 0 : Math.max(0, Math.ceil((until - now) / 1000));
  return { secondsLeft, start };
}
