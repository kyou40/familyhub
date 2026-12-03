import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { BellRing, Smartphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/feedback/Toaster';
import { useMe } from '@/features/auth/SessionContext';
import { mapsLink, reverseGeocode } from '@/features/location/address';
import { toAppError } from '@/lib/errors';
import { formatTime } from '@/lib/time';
import { requestFind, useFindableDevices, useRecentFinds, type DeviceFind, type FindableDevice } from './api';

/** After this long with no sign of the device, say why it may not answer. */
const NO_ANSWER_MS = 2 * 60_000;

function ago(iso: string, t: (k: string, o?: Record<string, unknown>) => string): string {
  const min = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  if (min < 1) return t('find.justNow');
  if (min < 60) return t('find.minutesAgo', { count: min });
  const h = Math.round(min / 60);
  return h < 48 ? t('find.hoursAgo', { count: h }) : t('find.daysAgo', { count: Math.round(h / 24) });
}

/** The place in words, looked up once per point. */
function Place({ lat, lng }: { lat: number; lng: number }) {
  const { t } = useTranslation();
  const [label, setLabel] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    void reverseGeocode(lat, lng).then((l) => on && setLabel(l));
    return () => {
      on = false;
    };
  }, [lat, lng]);
  return (
    <>
      {label ?? `${lat.toFixed(4)}, ${lng.toFixed(4)}`}{' '}
      <a href={mapsLink(lat, lng)} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
        {t('chat.location.open')}
      </a>
    </>
  );
}

function Status({ find, timeZone }: { find: DeviceFind; timeZone: string }) {
  const { t } = useTranslation();
  const [, tick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => tick((n) => n + 1), 15_000);
    return () => window.clearInterval(id);
  }, []);
  if (find.answered_at && find.lat != null && find.lng != null) {
    return (
      <p className="text-sm font-medium text-success" role="status">
        {t('find.status.found', { time: formatTime(find.answered_at, timeZone) })} <Place lat={find.lat} lng={find.lng} />
      </p>
    );
  }
  if (find.stopped_at) return <p className="text-sm" role="status">{t('find.status.stopped')}</p>;
  if (find.rang_at) return <p className="text-sm font-medium" role="status">{t('find.status.ringing')}</p>;
  const waiting = Date.now() - Date.parse(find.created_at) > NO_ANSWER_MS;
  return (
    <p className="text-sm text-muted" role="status">
      {waiting ? t('find.status.noAnswer') : t('find.status.sent')}
    </p>
  );
}

/**
 * Find my device (DEC-29): the family's devices that their owners made findable, with
 * where each was last seen. Find makes it ring and send back where it is.
 */
export function FindDevicesSection({ names }: { names: Record<string, string> }) {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const queryClient = useQueryClient();
  const devices = useFindableDevices();
  const finds = useRecentFinds();
  const [busy, setBusy] = useState<string | null>(null);

  const find = async (d: FindableDevice) => {
    setBusy(d.id);
    try {
      await requestFind(d.id);
      await queryClient.invalidateQueries({ queryKey: ['device_finds'] });
    } catch (e) {
      toast.error(toAppError(e).message);
    } finally {
      setBusy(null);
    }
  };

  const list = devices.data ?? [];
  return (
    <section aria-labelledby="find-devices" className="flex flex-col gap-3">
      <h2 id="find-devices" className="text-xl font-semibold">
        {t('find.title')}
      </h2>
      {list.length === 0 ? (
        <p className="text-muted">{t('find.none')}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {list.map((d) => {
            const latest = (finds.data ?? []).find((f) => f.device_id === d.id);
            const owner = d.user_id === me.id ? t('common.you') : (names[d.user_id] ?? t('common.formerMember'));
            return (
              <li key={d.id} className="flex flex-col gap-2 rounded-lg border-2 border-border p-3">
                <div className="flex items-start gap-3">
                  <Smartphone className="mt-0.5 h-6 w-6 shrink-0" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{t('find.device', { name: owner, label: d.label || t('find.aDevice') })}</p>
                    <p className="text-sm text-muted">
                      {d.last_seen_at && d.last_lat != null && d.last_lng != null ? (
                        <>
                          {t('find.lastSeen', { when: ago(d.last_seen_at, t) })} <Place lat={d.last_lat} lng={d.last_lng} />
                        </>
                      ) : (
                        t('find.neverSeen')
                      )}
                    </p>
                  </div>
                </div>
                {latest ? <Status find={latest} timeZone={me.timeZone} /> : null}
                <Button size="sm" className="self-start" loading={busy === d.id} onClick={() => void find(d)}>
                  <BellRing className="h-4 w-4" aria-hidden />
                  {t('find.ring.button')}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-sm text-muted">{t('find.howTo')}</p>
    </section>
  );
}
