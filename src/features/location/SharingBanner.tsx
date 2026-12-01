import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/SessionContext';
import { stopShare, updateLocation, useMyViewers, useShares } from './api';

/**
 * FR-082: while sharing, every screen shows who sees the location, with Stop.
 * FR-080 and FR-088: positions are sent at most once a minute, only while the app is open.
 */
export function SharingBanner() {
  const { t } = useTranslation();
  const { me } = useAuth();
  const queryClient = useQueryClient();
  const shares = useShares();
  const viewers = useMyViewers(me?.id ?? '');
  const sharing = Boolean(me && shares.data?.some((s) => s.user_id === me.id));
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

  if (!me?.familyId || !sharing) return null;
  const count = viewers.data?.length ?? 0;
  return (
    <div role="status" className="flex flex-wrap items-center gap-2 border-b-2 border-border bg-accent/20 px-4 py-2">
      <MapPin className="h-5 w-5" aria-hidden />
      <Link to="/location" className="flex-1 underline-offset-4 hover:underline">
        {t('location.banner', { count })}
      </Link>
      <Button
        size="sm"
        variant="destructive"
        onClick={() => void stopShare().then(() => queryClient.invalidateQueries({ queryKey: ['location'] }))}
      >
        {t('location.stop')}
      </Button>
    </div>
  );
}
