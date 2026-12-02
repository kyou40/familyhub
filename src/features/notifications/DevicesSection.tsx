import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/feedback/Toaster';
import { toAppError } from '@/lib/errors';
import { listDevices } from './api';
import { IosInstallGuide } from './IosInstallGuide';
import { currentEndpoint, deviceLabel, enablePush, pushSupport, removeDevice } from './push';

/** Settings > Notifications: this device and the others with push (FR-091, FR-096). */
export function DevicesSection() {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const devices = useQuery({ queryKey: ['push_devices'], queryFn: listDevices });
  const [mine, setMine] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const support = pushSupport();

  useEffect(() => {
    void currentEndpoint().then(setMine);
  }, [devices.data]);

  const enable = async () => {
    setBusy(true);
    try {
      const r = await enablePush(deviceLabel());
      if (r !== 'enabled') toast.error(t(`notifications.devices.${r === 'ios_needs_install' ? 'unsupported' : r}`));
      await queryClient.invalidateQueries({ queryKey: ['push_devices'] });
    } catch (e) {
      const err = toAppError(e);
      toast.error(err.reason === 'device_limit' ? t('notifications.devices.limit') : err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="devices-heading" className="flex flex-col gap-2">
      <h3 id="devices-heading" className="text-lg font-semibold">
        {t('notifications.devices.title')}
      </h3>
      {support === 'ios_needs_install' ? <IosInstallGuide /> : null}
      {support === 'unsupported' ? <p className="text-sm text-muted">{t('notifications.devices.unsupported')}</p> : null}
      {support === 'supported' && !(devices.data ?? []).some((d) => d.endpoint === mine) ? (
        <Button className="self-start" loading={busy} onClick={() => void enable()}>
          {t('notifications.devices.enable')}
        </Button>
      ) : null}
      {(devices.data ?? []).length === 0 ? (
        <p className="text-sm text-muted">{t('notifications.devices.none')}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {(devices.data ?? []).map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border-2 border-border p-2">
              <span>
                {d.label || deviceLabel()}
                {d.endpoint === mine ? ` (${t('notifications.devices.thisDevice')})` : ''}
              </span>
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  void removeDevice(d.endpoint)
                    .then(() => queryClient.invalidateQueries({ queryKey: ['push_devices'] }))
                    .catch((e) => toast.error(toAppError(e).message))
                }
              >
                {t('notifications.devices.remove')}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
