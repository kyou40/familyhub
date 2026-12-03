import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/feedback/Toaster';
import { toAppError } from '@/lib/errors';
import { listDevices } from './api';
import { IosInstallGuide } from './IosInstallGuide';
import { currentEndpoint, deviceLabel, enablePush, pushSupport, removeDevice } from './push';
import { setFindable, reportLocation } from '@/features/find/api';
import { currentPosition } from '@/features/location/api';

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

  // DEC-29: Find my device, for this device only. Switching on asks for location once,
  // so the family sees where it was last; switching off forgets it.
  const toggleFindable = async (endpoint: string, on: boolean) => {
    setBusy(true);
    try {
      await setFindable(endpoint, on);
      if (on) {
        await currentPosition()
          .then((pos) => reportLocation(endpoint, pos))
          .catch(() => toast.error(t('find.locationOff')));
      }
      await queryClient.invalidateQueries({ queryKey: ['push_devices'] });
      await queryClient.invalidateQueries({ queryKey: ['findable_devices'] });
    } catch (e) {
      toast.error(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };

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
                {d.findable ? <span className="block text-sm text-muted">{t('find.on')}</span> : null}
              </span>
              {d.endpoint === mine ? (
                <label className="flex min-h-touch basis-full items-start gap-2">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={d.findable}
                    disabled={busy}
                    onChange={(e) => void toggleFindable(d.endpoint, e.target.checked)}
                  />
                  <span>
                    {t('find.optIn')}
                    <span className="block text-sm text-muted">{t('find.optInHint')}</span>
                  </span>
                </label>
              ) : null}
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
