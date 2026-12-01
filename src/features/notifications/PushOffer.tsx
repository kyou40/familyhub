import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { deviceLabel, enablePush, pushSupport, PUSH_OFFER_KEY } from './push';

/**
 * FR-091: after the first meaningful action (the first reminder saved) the app explains
 * the benefit, then asks the browser. E.7: when the browser blocks notifications, say so.
 */
export function PushOffer() {
  const { t } = useTranslation();
  const [offer, setOffer] = useState(() => localStorage.getItem(PUSH_OFFER_KEY));
  const [permission, setPermission] = useState(() =>
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
  );
  useEffect(() => {
    const sync = () => setOffer(localStorage.getItem(PUSH_OFFER_KEY));
    window.addEventListener('fh:push-offer', sync);
    return () => window.removeEventListener('fh:push-offer', sync);
  }, []);

  if (pushSupport() !== 'supported' || !offer) return null;
  if (permission === 'denied') {
    return (
      <div role="status" className="border-b-2 border-border bg-amber-50 px-4 py-2 text-text">
        {t('notifications.blocked')}
      </div>
    );
  }
  if (permission !== 'default' || offer !== 'pending') return null;
  const close = (value: string) => {
    localStorage.setItem(PUSH_OFFER_KEY, value);
    setOffer(value);
  };
  return (
    <div role="region" aria-label={t('notifications.offer.enable')} className="flex flex-wrap items-center gap-2 border-b-2 border-border bg-surface px-4 py-2">
      <span className="flex-1">{t('notifications.offer.body')}</span>
      <Button
        size="sm"
        onClick={() =>
          void enablePush(deviceLabel()).finally(() => {
            setPermission(Notification.permission);
            close('done');
          })
        }
      >
        {t('notifications.offer.enable')}
      </Button>
      <Button size="sm" variant="text" onClick={() => close('later')}>
        {t('notifications.offer.later')}
      </Button>
    </div>
  );
}

/** Called after the first reminder is saved. */
export function markPushOffer() {
  if (!localStorage.getItem(PUSH_OFFER_KEY)) {
    localStorage.setItem(PUSH_OFFER_KEY, 'pending');
    window.dispatchEvent(new Event('fh:push-offer'));
  }
}
