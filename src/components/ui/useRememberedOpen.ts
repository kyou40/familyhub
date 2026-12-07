import { useCallback, useState } from 'react';

/** Open or folded, remembered on this device (DEC-43). */
export function useRememberedOpen(
  storageKey: string,
  initial: boolean,
): [boolean, (open: boolean) => void] {
  const [open, setOpenState] = useState(() => {
    const saved = localStorage.getItem(storageKey);
    return saved === null ? initial : saved === '1';
  });
  const setOpen = useCallback(
    (next: boolean) => {
      setOpenState(next);
      localStorage.setItem(storageKey, next ? '1' : '0');
    },
    [storageKey],
  );
  return [open, setOpen];
}
