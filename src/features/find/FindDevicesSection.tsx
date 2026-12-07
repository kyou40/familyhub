import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing, Check, Copy, ExternalLink, Laptop, Pencil, Search, Smartphone, SmartphoneNfc, Tablet, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/feedback/Toaster';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';
import { useMe } from '@/features/auth/SessionContext';
import { mapsLink, reverseGeocode } from '@/features/location/address';
import { toAppError } from '@/lib/errors';
import { formatTime } from '@/lib/time';
import { cn } from '@/lib/utils';
import { TextField } from '@/components/ui/field';
import { currentPosition } from '@/features/location/api';
import { listDevices, type Device } from '@/features/notifications/api';
import { currentEndpoint, deviceLabel, enablePush, pushSupport, removeDevice } from '@/features/notifications/push';
import {
  renameDevice,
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

/** FR-091: devices per account. */
const DEVICE_LIMIT = 5;

type Kind = FindableDevice['kind'];
type Show = 'all' | 'mine' | 'others';

function ago(iso: string, t: (k: string, o?: Record<string, unknown>) => string): string {
  const min = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  if (min < 1) return t('find.justNow');
  if (min < 60) return t('find.minutesAgo', { count: min });
  const h = Math.round(min / 60);
  return h < 48 ? t('find.hoursAgo', { count: h }) : t('find.daysAgo', { count: Math.round(h / 24) });
}

/** Phone, tablet or laptop; devices from before DEC-32 are guessed from their name. */
function KindIcon({ kind, label }: { kind: Kind; label: string }) {
  const k = kind ?? (/Windows|Mac|Linux|Chromebook/.test(label) ? 'computer' : /iPad/.test(label) ? 'tablet' : 'phone');
  const Icon = k === 'computer' ? Laptop : k === 'tablet' ? Tablet : Smartphone;
  return <Icon className="mt-0.5 h-6 w-6 shrink-0" aria-hidden />;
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

/** Rename one of my devices in place. */
function RenameForm({ id, label, onDone }: { id: string; label: string; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [value, setValue] = useState(label);
  const [saving, setSaving] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!value.trim()) return;
    setSaving(true);
    try {
      await renameDevice(id, value.trim());
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['push_devices'] }),
        queryClient.invalidateQueries({ queryKey: ['findable_devices'] }),
      ]);
      onDone();
    } catch (err) {
      toast.error(toAppError(err).message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-wrap items-end gap-2">
      <div className="min-w-0 flex-1">
        <TextField label={t('find.name')} value={value} maxLength={60} onChange={(e) => setValue(e.target.value)} />
      </div>
      <Button type="submit" size="sm" loading={saving} disabled={!value.trim()}>
        {t('common.save')}
      </Button>
      <Button type="button" size="sm" variant="ghost" onClick={onDone}>
        {t('common.cancel')}
      </Button>
    </form>
  );
}

/**
 * Find my device (DEC-29, DEC-30, DEC-32), at the bottom of Location: devices are listed
 * under the account (login email, e.g. Gmail) they are signed in with. One account can
 * have several devices (a phone and a laptop, up to 5); each one registers itself with
 * Register this device. Show all, only mine, or only others; search by email or name.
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
  const [show, setShow] = useState<Show>('all');
  const [busy, setBusy] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [removing, setRemoving] = useState<Device | null>(null);
  useEffect(() => {
    void currentEndpoint().then(setEndpoint);
  }, [mine.data]);
  const registered = Boolean(mine.data?.some((d) => d.endpoint === endpoint && d.findable));

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['push_devices'] }),
      queryClient.invalidateQueries({ queryKey: ['findable_devices'] }),
    ]);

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
      await refresh();
    } catch (e) {
      toast.error(toAppError(e).message);
    } finally {
      setBusy(null);
    }
  };

  /** Switch Find my device on or off for one of my devices, from any of them. */
  const toggle = async (d: Device, on: boolean) => {
    setBusy(d.id);
    try {
      await setFindable(d.endpoint, on);
      await refresh();
    } catch (e) {
      toast.error(toAppError(e).message);
    } finally {
      setBusy(null);
    }
  };

  /** DEC-63: take one of my devices off the list for good (an old phone, a shared laptop). */
  const remove = async (d: Device) => {
    setBusy(d.id);
    try {
      await removeDevice(d.endpoint);
      if (d.endpoint === endpoint) setEndpoint(null);
      await refresh();
      setRemoving(null);
    } catch (e) {
      toast.error(toAppError(e).message);
    } finally {
      setBusy(null);
    }
  };

  const removeButton = (d: Device) => {
    const label = d.label || t('find.aDevice');
    return (
      <Button size="sm" variant="ghost" aria-label={t('find.removeNamed', { label })} onClick={() => setRemoving(d)}>
        <Trash2 className="h-4 w-4" aria-hidden />
        {t('find.remove')}
      </Button>
    );
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${import.meta.env.BASE_URL}location#find-devices`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error(t('find.copyFailed'));
    }
  };

  // Accounts: every member, with their email and their findable devices.
  const accounts = useMemo(() => {
    const byUser = new Map<string, FindableDevice[]>();
    for (const d of devices.data ?? []) byUser.set(d.user_id, [...(byUser.get(d.user_id) ?? []), d]);
    return (emails.data ?? []).map((e) => ({
      ...e,
      isMe: e.user_id === me.id,
      name: e.user_id === me.id ? t('common.you') : (names[e.user_id] ?? t('common.formerMember')),
      devices: byUser.get(e.user_id) ?? [],
    }));
  }, [devices.data, emails.data, names, me.id, t]);

  const counts = {
    all: (devices.data ?? []).length,
    mine: (devices.data ?? []).filter((d) => d.user_id === me.id).length,
    others: (devices.data ?? []).filter((d) => d.user_id !== me.id).length,
  };
  const q = query.trim().toLowerCase();
  const shown = accounts
    .filter((a) => (show === 'mine' ? a.isMe : show === 'others' ? !a.isMe : true))
    .filter((a) => show === 'mine' || !q || a.email.toLowerCase().includes(q) || a.name.toLowerCase().includes(q))
    .sort((a, b) => Number(b.isMe) - Number(a.isMe) || b.devices.length - a.devices.length || a.name.localeCompare(b.name));

  // My devices that get notifications but cannot be found yet: switch them on from here.
  const myOff = (mine.data ?? []).filter((d) => !d.findable);
  const myTotal = (mine.data ?? []).length;

  const deviceRow = (d: FindableDevice, ownerName: string, isMe: boolean) => {
    const latest = (finds.data ?? []).find((f) => f.device_id === d.id);
    const own = isMe ? mine.data?.find((m) => m.id === d.id) : undefined;
    const label = d.label || t('find.aDevice');
    return (
      <li key={d.id} className="flex flex-col gap-2 rounded-md bg-black/[0.03] p-2">
        {renaming === d.id ? (
          <RenameForm id={d.id} label={d.label} onDone={() => setRenaming(null)} />
        ) : (
          <div className="flex items-start gap-3">
            <KindIcon kind={d.kind} label={d.label} />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 font-medium">
                {label}
                {own && own.endpoint === endpoint ? (
                  <span className="rounded-full bg-primary-soft px-2 text-xs font-semibold">{t('find.thisDevice')}</span>
                ) : null}
              </p>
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
        )}
        {latest ? <Status find={latest} timeZone={me.timeZone} /> : null}
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            loading={busy === d.id}
            aria-label={t('find.ring.buttonNamed', { name: ownerName, label })}
            onClick={() => void find(d)}
          >
            <BellRing className="h-4 w-4" aria-hidden />
            {t('find.ring.button')}
          </Button>
          {own && renaming !== d.id ? (
            <>
              <Button size="sm" variant="ghost" aria-label={t('find.renameNamed', { label })} onClick={() => setRenaming(d.id)}>
                <Pencil className="h-4 w-4" aria-hidden />
                {t('find.rename')}
              </Button>
              <Button size="sm" variant="ghost" aria-label={t('find.stopNamed', { label })} onClick={() => void toggle(own, false)}>
                {t('find.stop')}
              </Button>
              {removeButton(own)}
            </>
          ) : null}
        </div>
      </li>
    );
  };

  return (
    <section id="find-devices" aria-labelledby="find-devices-title" className="flex scroll-mt-20 flex-col gap-3 border-t-2 border-border pt-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="find-devices-title" className="text-xl font-semibold">
          {t('find.title')}
        </h2>
        {!registered ? (
          <Button variant="secondary" loading={busy === 'register'} onClick={() => void register()}>
            <SmartphoneNfc className="h-5 w-5" aria-hidden />
            {t('find.register.button')}
          </Button>
        ) : (
          <span className="flex items-center gap-1 text-sm text-muted">
            <Check className="h-4 w-4" aria-hidden />
            {t('find.register.done')}
          </span>
        )}
      </div>

      <div role="group" aria-label={t('find.filter')} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {(['all', 'mine', 'others'] as const).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={show === k}
            onClick={() => setShow(k)}
            className={cn(
              'flex min-h-touch shrink-0 items-center gap-1.5 rounded-full border-2 px-3 text-sm',
              show === k ? 'border-primary bg-primary-soft font-semibold' : 'border-border',
            )}
          >
            {t(`find.show.${k}`)}
            <span className="text-muted">{counts[k]}</span>
          </button>
        ))}
      </div>

      {show !== 'mine' ? (
        <TextField
          label={t('find.search')}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="name@gmail.com"
          autoComplete="off"
        />
      ) : null}

      {shown.length === 0 ? <p className="text-muted">{t('find.noAccount')}</p> : null}
      <ul className="flex flex-col gap-3">
        {shown.map((a) => (
          <li key={a.user_id} className="flex flex-col gap-2 rounded-lg border-2 border-border p-3">
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-semibold">{a.name}</span>
              <span className="break-all text-sm text-muted">{a.email}</span>
            </p>
            {a.devices.length === 0 ? (
              <p className="text-sm text-muted">{a.isMe ? t('find.noneMine') : t('find.noneTheirs')}</p>
            ) : (
              <ul className="flex flex-col gap-2" aria-label={a.isMe ? t('find.show.mine') : t('find.devicesOf', { name: a.name })}>
                {a.devices.map((d) => deviceRow(d, a.name, a.isMe))}
              </ul>
            )}
            {a.isMe ? (
              <>
                {myOff.length > 0 ? (
                  <ul className="flex flex-col gap-2" aria-label={t('find.notFindableList')}>
                    {myOff.map((d) => (
                      <li key={d.id} className="flex flex-wrap items-center gap-3 rounded-md border-2 border-dashed border-border p-2">
                        <KindIcon kind={d.kind} label={d.label} />
                        <div className="min-w-0 flex-1">
                          <p className="font-medium">
                            {d.label || t('find.aDevice')}
                            {d.endpoint === endpoint ? <span className="ml-2 text-xs font-semibold">{t('find.thisDevice')}</span> : null}
                          </p>
                          <p className="text-sm text-muted">{t('find.notFindable')}</p>
                        </div>
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={busy === d.id}
                          aria-label={t('find.makeFindableNamed', { label: d.label || t('find.aDevice') })}
                          onClick={() => void toggle(d, true)}
                        >
                          {t('find.makeFindable')}
                        </Button>
                        {removeButton(d)}
                      </li>
                    ))}
                  </ul>
                ) : null}
                <div className="flex flex-col gap-2 rounded-md bg-primary-soft/40 p-3 text-sm">
                  <p>
                    {myTotal >= DEVICE_LIMIT
                      ? t('find.add.full', { count: DEVICE_LIMIT })
                      : t('find.add.how', { email: a.email, count: DEVICE_LIMIT })}
                  </p>
                  <p className="text-muted">{t('find.add.laptop')}</p>
                  {myTotal < DEVICE_LIMIT ? (
                    <Button size="sm" variant="secondary" className="self-start" onClick={() => void copyLink()}>
                      {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
                      {copied ? t('find.add.copied') : t('find.add.copy')}
                    </Button>
                  ) : null}
                </div>
              </>
            ) : null}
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
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={t('find.removeTitle', { label: removing?.label || t('find.aDevice') })}
        body={t(removing?.endpoint === endpoint ? 'find.removeBodyThis' : 'find.removeBody')}
        confirmLabel={t('find.remove')}
        busy={removing !== null && busy === removing.id}
        onConfirm={() => removing && void remove(removing)}
      />
    </section>
  );
}
