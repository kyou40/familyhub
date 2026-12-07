import { useEffect, useRef } from 'react';
import { updateLocation } from './api';
import { useAmSharing } from './useAmSharing';

/**
 * FR-080 and FR-088: while I share, my position is sent at most once a minute, only while
 * the app is open. It shows nothing: the Location tab says "Sharing", and the Location page
 * shows who sees me, with Stop sharing (DEC-44; this replaced the FR-082 banner).
 */
export function LocationSharer() {
  const sharing = useAmSharing();
  const lastSent = useRef(0);

  useEffect(() => {
    if (!sharing || !('geolocation' in navigator)) return;
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        if (Date.now() - lastSent.current < 60_000) return;
        lastSent.current = Date.now();
        void updateLocation(pos);
      },
      () => undefined,
      { enableHighAccuracy: true, maximumAge: 30_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [sharing]);

  return null;
}
