import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useMe } from '@/features/auth/SessionContext';
import { listDevices } from '@/features/notifications/api';
import { currentEndpoint } from '@/features/notifications/push';
import { currentPosition } from '@/features/location/api';
import { unlockAlarmOnGesture } from './alarmAudio';
import { FIND_WINDOW_MS, locationAllowed, reportLocation, useRecentFinds } from './api';

const RingOverlay = lazy(() => import('./RingOverlay'));

/** A find newer than this rings on its own; an older one rings when its notification is tapped. */
const RING_FRESH_MS = 3 * 60_000;
/** How often an open app refreshes this device's last seen place. */
const LAST_SEEN_EVERY_MS = 15 * 60_000;

/**
 * Runs on every page (DEC-29). When this device has Find my device on, it keeps the
 * last seen place fresh (only if location is already allowed, so no prompt appears),
 * and rings when a family member is looking for it.
 */
export default function FindMeListener() {
  const me = useMe();
  const [params, setParams] = useSearchParams();
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [silenced, setSilenced] = useState<Set<string>>(new Set());
  useEffect(() => {
    void currentEndpoint().then(setEndpoint);
  }, []);
  const devices = useQuery({ queryKey: ['push_devices'], queryFn: listDevices, enabled: Boolean(endpoint) });
  const mine = devices.data?.find((d) => d.endpoint === endpoint && d.findable);
  const finds = useRecentFinds(Boolean(mine));

  // DEC-63: on a findable device, the first tap or key press unlocks the alarm's sound.
  useEffect(() => (mine ? unlockAlarmOnGesture() : undefined), [mine]);

  // Last seen: now, then every 15 minutes while the app is open.
  useEffect(() => {
    if (!mine || !endpoint) return;
    const update = async () => {
      if (document.visibilityState !== 'visible' || !(await locationAllowed())) return;
      try {
        await reportLocation(endpoint, await currentPosition());
      } catch {
        // No position this time; the last one stays.
      }
    };
    void update();
    const id = window.setInterval(() => void update(), LAST_SEEN_EVERY_MS);
    return () => window.clearInterval(id);
  }, [mine, endpoint]);

  const tapped = params.get('find');
  const ringing = useMemo(() => {
    if (!mine) return null;
    return (
      (finds.data ?? []).find(
        (f) =>
          f.device_id === mine.id &&
          !f.stopped_at &&
          !silenced.has(f.id) &&
          (f.id === tapped || Date.now() - Date.parse(f.created_at) < RING_FRESH_MS) &&
          Date.now() - Date.parse(f.created_at) < FIND_WINDOW_MS,
      ) ?? null
    );
  }, [finds.data, mine, tapped, silenced]);

  if (!ringing || !endpoint) return null;
  return (
    <Suspense fallback={null}>
      <RingOverlay
        find={ringing}
        endpoint={endpoint}
        meId={me.id}
        onStop={() => {
          setSilenced((s) => new Set(s).add(ringing.id));
          if (tapped) {
            const next = new URLSearchParams(params);
            next.delete('find');
            setParams(next, { replace: true });
          }
        }}
      />
    </Suspense>
  );
}
