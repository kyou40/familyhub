import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { useToast } from '@/components/feedback/Toaster';
import { useMe } from '@/features/auth/SessionContext';
import { useMembers } from '@/features/family/api';
import { toAppError } from '@/lib/errors';
import { formatDateTime } from '@/lib/time';
import { setLocationViewers, stopShare, useMyViewers, useShares } from './api';
import { ShareSheet } from './ShareSheet';
import { pinState } from './staleness';

const MapView = lazy(() => import('./MapView'));

/** Location sharing (D.7): explanation first, opt-in, time-limited, chosen viewers only. */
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
  const mine = shares.data?.find((s) => s.user_id === me.id);
  const visible = shares.data ?? [];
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

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 sm:p-6">
      <h1 className="text-2xl font-semibold">{t('nav.location')}</h1>

      {mine ? (
        <section aria-labelledby="loc-mine" className="flex flex-col gap-3 rounded-lg border-2 border-primary/40 p-4">
          <h2 id="loc-mine" className="text-xl font-semibold">
            {t('location.youShare')}
          </h2>
          <p>
            {mine.expires_at
              ? t('location.until', { when: formatDateTime(mine.expires_at, me.timeZone) })
              : t('location.untilStopped')}
          </p>
          <p>{t('location.with', { names: myViewerIds.map((id) => names[id] ?? t('common.formerMember')).join(', ') })}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setEditing((e) => !e)}>
              {t('location.editViewers')}
            </Button>
            <Button variant="destructive" onClick={() => void stopShare().then(refresh)}>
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
        </section>
      ) : (
        <section aria-labelledby="loc-explain" className="flex flex-col gap-3 rounded-lg border-2 border-border p-4">
          <h2 id="loc-explain" className="flex items-center gap-2 text-xl font-semibold">
            <MapPin className="h-5 w-5" aria-hidden />
            {t('location.explainTitle')}
          </h2>
          <ul className="list-disc pl-6">
            <li>{t('location.explain1')}</li>
            <li>{t('location.explain2')}</li>
            <li>{t('location.explain3')}</li>
          </ul>
          <Button className="self-start" onClick={() => setStarting(true)}>
            {t('location.startSharing')}
          </Button>
        </section>
      )}

      <section aria-labelledby="loc-list" className="flex flex-col gap-3">
        <h2 id="loc-list" className="text-xl font-semibold">
          {t('location.shared')}
        </h2>
        {visible.length === 0 ? (
          <p className="text-muted">{t('location.nobody')}</p>
        ) : (
          <>
            <Suspense fallback={<p role="status">{t('common.loading')}</p>}>
              <MapView shares={visible} names={names} now={now} />
            </Suspense>
            <ul className="flex flex-col gap-2">
              {visible.map((s) => {
                const pin = pinState(s.updated_at, now);
                return (
                  <li key={s.user_id} className="flex flex-wrap justify-between gap-2 rounded-lg border-2 border-border p-2">
                    <span className="font-medium">
                      {s.user_id === me.id ? t('common.you') : (names[s.user_id] ?? t('common.formerMember'))}
                    </span>
                    <span className={pin.stale ? 'text-muted' : ''}>
                      {pin.label}
                      {s.accuracy_m > 100 ? `, ${t('location.accuracy', { metres: Math.round(s.accuracy_m) })}` : ''}
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>

      <Sheet open={starting} onOpenChange={setStarting} title={t('location.startSharing')}>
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
