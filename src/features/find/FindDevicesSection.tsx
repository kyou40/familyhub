import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing, ExternalLink, Search, Smartphone, SmartphoneNfc } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/feedback/Toaster';
import { useMe } from '@/features/auth/SessionContext';
import { mapsLink, reverseGeocode } from '@/features/location/address';
import { toAppError } from '@/lib/errors';
import { formatTime } from '@/lib/time';
import { TextField } from '@/components/ui/field';
import { currentPosition } from '@/features/location/api';
import { listDevices } from '@/features/notifications/api';
import { currentEndpoint, deviceLabel, enablePush, pushSupport } from '@/features/notifications/push';
import {
  reportLocation,
  requestFind,
  setFindable,
  useFindableDevices,
  useMemberEmails,
  useRecentFinds,
  type DeviceFind,
  type FindableDevice,
} from './api';

/** Google's own finder for Android phones (switched off, or without FamilyHub). */
const GOOGLE_FIND_HUB = 'https://www.google.com/android/find';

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
 * Find my device (DEC-29, DEC-30), at the bottom of Location: devices are listed under
 * the account (login email, e.g. Gmail) they are signed in with. Search an email or a
 * name, then make a device ring and see where it is. Register this device switches
 * notifications and Find my device on here, in one step.
 */
export function FindDevicesSection({ names }: { names: Record<string, string> }) {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const queryClient = useQueryClient();
  const devices = useFindableDevices();
  const finds = useRecentFinds();
  const emails = useMemberEmails();
  const mine = useQuery({ queryKey: ['push_devices'], queryFn: listDevices });
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    void currentEndpoint().then(setEndpoint);
  }, [mine.data]);
  const registered = Boolean(mine.data?.some((d) => d.endpoint === endpoint && d.findable));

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

  const register = async () => {
    setBusy('register');
    try {
      const support = pushSupport();
      if (support !== 'supported') {
        toast.error(t(support === 'ios_needs_install' ? 'find.register.iosInstall' : 'find.register.unsupported'));
        return;
      }
      const r = await enablePush(deviceLabel());
      if (r !== 'enabled') {
        toast.error(t(r === 'denied' ? 'find.register.denied' : 'find.register.unsupported'));
        return;
      }
      const ep = await currentEndpoint();
      if (!ep) return;
      await setFindable(ep, true);
      await currentPosition()
        .then((pos) => reportLocation(ep, pos))
        .catch(() => toast.error(t('find.locationOff')));
      setEndpoint(ep);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['push_devices'] }),
        queryClient.invalidateQueries({ queryKey: ['findable_devices'] }),
      ]);
    } catch (e) {
      toast.error(toAppError(e).message);
    } finally {
      setBusy(null);
    }
  };

  // Accounts: every member, with their email and their findable devices.
  const accounts = useMemo(() => {
    const byUser = new Map<string, FindableDevice[]>();
    for (const d of devices.data ?? []) byUser.set(d.user_id, [...(byUser.get(d.user_id) ?? []), d]);
    const q = query.trim().toLowerCase();
    return (emails.data ?? [])
      .map((e) => ({ ...e, name: e.user_id === me.id ? t('common.you') : (names[e.user_id] ?? t('common.formerMember')), devices: byUser.get(e.user_id) ?? [] }))
      .filter((a) => !q || a.email.toLowerCase().includes(q) || a.name.toLowerCase().includes(q))
      .sort((a, b) => b.devices.length - a.devices.length || a.name.localeCompare(b.name));
  }, [devices.data, emails.data, query, names, me.id, t]);

  return (
    <section aria-labelledby="find-devices" className="flex flex-col gap-3 border-t-2 border-border pt-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="find-devices" className="text-xl font-semibold">
          {t('find.title')}
        </h2>
        {!registered ? (
          <Button variant="secondary" loading={busy === 'register'} onClick={() => void register()}>
            <SmartphoneNfc className="h-5 w-5" aria-hidden />
            {t('find.register.button')}
          </Button>
        ) : (
          <span className="text-sm text-muted">{t('find.register.done')}</span>
        )}
      </div>
      <TextField
        label={t('find.search')}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="name@gmail.com"
        autoComplete="off"
      />
      {accounts.length === 0 ? <p className="text-muted">{t('find.noAccount')}</p> : null}
      <ul className="flex flex-col gap-3">
        {accounts.map((a) => (
          <li key={a.user_id} className="flex flex-col gap-2 rounded-lg border-2 border-border p-3">
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-semibold">{a.name}</span>
              <span className="break-all text-sm text-muted">{a.email}</span>
            </p>
            {a.devices.length === 0 ? (
              <p className="text-sm text-muted">{a.user_id === me.id ? t('find.noneMine') : t('find.noneTheirs')}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {a.devices.map((d) => {
                  const latest = (finds.data ?? []).find((f) => f.device_id === d.id);
                  return (
                    <li key={d.id} className="flex flex-col gap-2 rounded-md bg-black/[0.03] p-2">
                      <div className="flex items-start gap-3">
                        <Smartphone className="mt-0.5 h-6 w-6 shrink-0" aria-hidden />
                        <div className="min-w-0 flex-1">
                          <p className="font-medium">{d.label || t('find.aDevice')}</p>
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
                      <Button
                        size="sm"
                        className="self-start"
                        loading={busy === d.id}
                        aria-label={t('find.ring.buttonNamed', { name: a.name, label: d.label || t('find.aDevice') })}
                        onClick={() => void find(d)}
                      >
                        <BellRing className="h-4 w-4" aria-hidden />
                        {t('find.ring.button')}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </li>
        ))}
      </ul>
      <p className="flex flex-wrap items-center gap-1 text-sm text-muted">
        <Search className="h-4 w-4" aria-hidden />
        {t('find.google')}{' '}
        <a href={GOOGLE_FIND_HUB} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline underline-offset-4">
          {t('find.googleLink')}
          <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </a>
      </p>
    </section>
  );
}
