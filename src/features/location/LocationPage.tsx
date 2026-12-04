import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Navigation } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { useToast } from '@/components/feedback/Toaster';
import { useMe } from '@/features/auth/SessionContext';
import { useMembers } from '@/features/family/api';
import { FindDevicesSection } from '@/features/find/FindDevicesSection';
import { toAppError } from '@/lib/errors';
import { formatDateTime } from '@/lib/time';
import { setLocationViewers, stopShare, useMyViewers, useShares } from './api';
import { PlacesSection } from './PlacesSection';
import { ShareSheet } from './ShareSheet';
import { pinState } from './staleness';

/**
 * Location (D.7, DEC-30): the family map with its saved places and the pins of members
 * sharing with me. Share location sits beside Add place (its explanation is in the
 * sheet); who is sharing is listed right under the map; Find a device is at the bottom.
 */
export function LocationPage() {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const queryClient = useQueryClient();
  const members = useMembers();
  const shares = useShares();
  const viewers = useMyViewers(me.id);
  const [starting, setStarting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [now, setNow] = useState(() => new Date().toISOString());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date().toISOString()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const names = useMemo(() => {
    const n: Record<string, string> = {};
    for (const m of members.data ?? []) n[m.user_id] = m.display_name;
    return n;
  }, [members.data]);
  const visible = shares.data ?? [];
  const mine = visible.find((s) => s.user_id === me.id);
  const others = visible.filter((s) => s.user_id !== me.id);
  const myViewerIds = (viewers.data ?? []).map((v) => v.viewer_id);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['location'] });

  const toggleViewer = async (id: string) => {
    const next = myViewerIds.includes(id) ? myViewerIds.filter((v) => v !== id) : [...myViewerIds, id];
    try {
      await setLocationViewers(next);
      await refresh();
    } catch (e) {
      toast.error(toAppError(e).message);
    }
  };

  const sharing = (
    <div className="flex flex-col gap-2" aria-live="polite">
      {others.map((s) => {
        const pin = pinState(s.updated_at, now);
        return (
          <p key={s.user_id} className={pin.stale ? 'text-muted' : ''}>
            <span className="font-semibold">{t('location.isSharing', { name: names[s.user_id] ?? t('common.formerMember') })}</span>
            {' · '}
            {pin.label}
            {s.accuracy_m > 100 ? `, ${t('location.accuracy', { metres: Math.round(s.accuracy_m) })}` : ''}
          </p>
        );
      })}
      {mine ? (
        <div className="flex flex-col gap-2 rounded-lg border-2 border-primary/40 p-3">
          <p>
            <span className="font-semibold">{t('location.youShare')}</span>{' '}
            {mine.expires_at
              ? t('location.until', { when: formatDateTime(mine.expires_at, me.timeZone) })
              : t('location.untilStopped')}{' '}
            {t('location.with', { names: myViewerIds.map((id) => names[id] ?? t('common.formerMember')).join(', ') })}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => setEditing((e) => !e)} aria-expanded={editing}>
              {t('location.editViewers')}
            </Button>
            <Button size="sm" variant="destructive" onClick={() => void stopShare().then(refresh)}>
              {t('location.stop')}
            </Button>
          </div>
          {editing ? (
            <fieldset className="flex flex-col gap-2">
              <legend className="font-medium">{t('location.viewers')}</legend>
              {(members.data ?? [])
                .filter((m) => m.user_id !== me.id)
                .map((m) => (
                  <label key={m.user_id} className="flex min-h-touch items-center gap-3">
                    <input type="checkbox" checked={myViewerIds.includes(m.user_id)} onChange={() => void toggleViewer(m.user_id)} />
                    {m.display_name}
                  </label>
                ))}
              <p className="text-sm text-muted">{t('location.lastViewer')}</p>
            </fieldset>
          ) : null}
        </div>
      ) : null}
    </div>
  );

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 sm:p-6">
      <h1 className="text-2xl font-semibold">{t('nav.location')}</h1>

      <PlacesSection
        shares={visible}
        names={names}
        now={now}
        actions={
          mine ? null : (
            <Button variant="secondary" onClick={() => setStarting(true)}>
              <Navigation className="h-5 w-5" aria-hidden />
              {t('location.shareButton')}
            </Button>
          )
        }
        belowMap={sharing}
      />

      <FindDevicesSection names={names} />

      <Sheet open={starting} onOpenChange={setStarting} title={t('location.shareButton')}>
        {starting ? (
          <ShareSheet
            onStarted={() => {
              setStarting(false);
              void refresh();
            }}
          />
        ) : null}
      </Sheet>
    </div>
  );
}
