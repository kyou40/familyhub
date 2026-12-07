import { useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { WifiOff, RefreshCw } from 'lucide-react';
import { useConnectionState } from '@/lib/connection';
import { PushOffer } from '@/features/notifications/PushOffer';
import { LocationSharer } from '@/features/location/LocationSharer';

function subscribeOnline(cb: () => void) {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
}

export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

export function Banner({
  icon,
  children,
  urgent = false,
}: {
  icon?: ReactNode;
  children: ReactNode;
  urgent?: boolean;
}) {
  return (
    <div
      role={urgent ? 'alert' : 'status'}
      className="flex items-center gap-2 border-b border-border bg-amber-100 px-4 py-2 text-text"
    >
      {icon}
      <span>{children}</span>
    </div>
  );
}

/** Conditions that stay until they end (E.8): offline, reconnecting, and feature banners. */
export function Banners({ extra }: { extra?: ReactNode }) {
  const { t } = useTranslation();
  const online = useOnline();
  const connection = useConnectionState();
  return (
    <>
      {!online ? (
        <Banner icon={<WifiOff className="h-5 w-5" aria-hidden />} urgent>
          {t('banners.offline')}
        </Banner>
      ) : connection === 'reconnecting' ? (
        <Banner icon={<RefreshCw className="h-5 w-5" aria-hidden />}>
          {t('banners.reconnecting')}
        </Banner>
      ) : null}
      <LocationSharer />
      <PushOffer />
      {extra}
    </>
  );
}
