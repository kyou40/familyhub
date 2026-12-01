import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { useMe } from '@/features/auth/SessionContext';
import { LazyReminderForm } from '@/components/forms/LazyForms';
import { ReminderRowView, useFirstNames, usePanelData, useTick } from './RemindersPanel';

/** Phone and tablet: the next three reminders at the top of the chat (FR-051). */
export function RemindersStrip() {
  const { t } = useTranslation();
  const me = useMe();
  const { panel } = usePanelData();
  const { act, busy } = useTick();
  const names = useFirstNames();
  const [adding, setAdding] = useState(false);
  const next = [...panel.today.filter((i) => i.status !== 'done' && i.status !== 'skipped'), ...panel.upcoming].slice(0, 3);

  return (
    <section aria-label={t('reminders.title')} className="flex flex-col gap-2 border-b-2 border-border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{t('reminders.title')}</h2>
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm" variant="secondary" onClick={() => setAdding(true)}>
            <Plus className="h-4 w-4" aria-hidden />
            {t('reminders.add')}
          </Button>
          <Link to="/dashboard" className="underline underline-offset-4">
            {t('reminders.seeAll')}
          </Link>
        </div>
      </div>
      {next.length === 0 ? (
        <p className="text-sm text-muted">{t('reminders.empty')}</p>
      ) : (
        <ul className="flex gap-2 overflow-x-auto pb-1 [&>li]:min-w-[14rem]">
          {next.map((i) => (
            <ReminderRowView key={`${i.reminderId}-${i.at}`} item={i} meId={me.id} timeZone={me.timeZone} names={names} act={(x, a) => void act(x, a)} busy={busy} />
          ))}
        </ul>
      )}
      <Sheet open={adding} onOpenChange={setAdding} title={t('reminders.form.newTitle')}>
        {adding ? <LazyReminderForm reminder={null} onSaved={() => setAdding(false)} /> : null}
      </Sheet>
    </section>
  );
}
