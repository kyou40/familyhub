import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { useToast } from '@/components/feedback/Toaster';
import { useMe } from '@/features/auth/SessionContext';
import { useMembers } from '@/features/family/api';
import { setLocationViewers, useMyViewers } from '@/features/location/api';
import { setReminderVisibility, useReminders } from '@/features/reminders/api';
import { ReminderForm } from '@/features/reminders/ReminderForm';
import type { ReminderRow } from '@/features/reminders/selectors';
import { toAppError } from '@/lib/errors';

/**
 * One place to review and reduce what others can see about me (D.9): my reminders
 * shown to everyone, my reminders that alert someone, and who sees my location.
 */
export function WhoCanSeePage() {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const queryClient = useQueryClient();
  const reminders = useReminders();
  const viewers = useMyViewers(me.id);
  const members = useMembers();
  const [editing, setEditing] = useState<ReminderRow | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const nameOf = (id: string | null) =>
    members.data?.find((m) => m.user_id === id)?.display_name ?? t('common.formerMember');
  const mine = (reminders.data ?? []).filter((r) => r.for_user_id === me.id);
  const shared = mine.filter((r) => r.visibility === 'everyone');
  const alerting = mine.filter((r) => r.visibility === 'private' && r.alert_user_id && r.alert_user_id !== me.id);
  const myViewers = viewers.data ?? [];

  const run = async (key: string, fn: () => Promise<unknown>, invalidate: unknown[]) => {
    setBusy(key);
    try {
      await fn();
      await queryClient.invalidateQueries({ queryKey: invalidate });
      toast.success(t('common.saved'));
    } catch (e) {
      toast.error(toAppError(e).message);
    } finally {
      setBusy(null);
    }
  };

  const row = (key: string, text: string, action: ReactNode) => (
    <li key={key} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border-2 border-border p-3">
      <span>{text}</span>
      {action}
    </li>
  );

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 p-4 sm:p-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">{t('whoCanSee.title')}</h1>
        <p className="text-muted">{t('whoCanSee.intro')}</p>
      </div>

      <section aria-labelledby="wcs-reminders" className="flex flex-col gap-2">
        <h2 id="wcs-reminders" className="text-xl font-semibold">
          {t('whoCanSee.reminders')}
        </h2>
        {shared.length + alerting.length === 0 ? <p className="text-muted">{t('whoCanSee.noReminders')}</p> : null}
        <ul className="flex flex-col gap-2">
          {shared.map((r) =>
            row(
              r.id,
              t('whoCanSee.everyoneSees', { title: r.title }),
              <Button
                size="sm"
                variant="secondary"
                loading={busy === r.id}
                onClick={() => void run(r.id, () => setReminderVisibility(r.id, 'private'), ['reminders'])}
              >
                {t('whoCanSee.makePrivate')}
              </Button>,
            ),
          )}
          {alerting.map((r) =>
            row(
              r.id,
              t('whoCanSee.alerts', { title: r.title, name: nameOf(r.alert_user_id) }),
              <Button size="sm" variant="secondary" onClick={() => setEditing(r)}>
                {t('dashboard.edit')}
              </Button>,
            ),
          )}
        </ul>
      </section>

      <section aria-labelledby="wcs-location" className="flex flex-col gap-2">
        <h2 id="wcs-location" className="text-xl font-semibold">
          {t('whoCanSee.location')}
        </h2>
        {myViewers.length === 0 ? <p className="text-muted">{t('whoCanSee.noViewers')}</p> : null}
        <ul className="flex flex-col gap-2">
          {myViewers.map((v) =>
            row(
              `viewer-${v.viewer_id}`,
              t('whoCanSee.viewer', { name: nameOf(v.viewer_id) }),
              <Button
                size="sm"
                variant="secondary"
                loading={busy === v.viewer_id}
                onClick={() =>
                  void run(
                    v.viewer_id,
                    () => setLocationViewers(myViewers.filter((x) => x.viewer_id !== v.viewer_id).map((x) => x.viewer_id)),
                    ['location'],
                  )
                }
              >
                {t('whoCanSee.revoke')}
              </Button>,
            ),
          )}
        </ul>
      </section>

      <p className="text-sm text-muted">
        {t('whoCanSee.family')}{' '}
        <Link to="/settings#family" className="underline underline-offset-4">
          {t('settings.sections.family')}
        </Link>
      </p>

      <Sheet open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} title={t('reminders.form.editTitle')}>
        {editing ? <ReminderForm reminder={editing} onSaved={() => setEditing(null)} /> : null}
      </Sheet>
    </div>
  );
}
