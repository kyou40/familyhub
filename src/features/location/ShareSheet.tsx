import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select-field';
import { useMe } from '@/features/auth/SessionContext';
import { useMembers } from '@/features/family/api';
import { toAppError } from '@/lib/errors';
import { currentPosition, startShare, type Duration } from './api';

const DURATIONS: Duration[] = ['1h', '4h', 'midnight', 'until_stopped'];

/** FR-079: at least one viewer and a duration before sharing starts; FR-087 explains failures. */
export function ShareSheet({
  onStarted,
  initialViewers = [],
}: {
  onStarted: () => void;
  /** Pre-ticked viewers, such as the member who asked where you are (DEC-22). */
  initialViewers?: string[];
}) {
  const { t } = useTranslation();
  const me = useMe();
  const members = useMembers();
  const [viewers, setViewers] = useState<string[]>(initialViewers);
  const [duration, setDuration] = useState<Duration>('1h');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const others = (members.data ?? []).filter((m) => m.user_id !== me.id);

  const start = async () => {
    if (viewers.length === 0) {
      setError(t('location.chooseViewer'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      // FR-078: the browser is asked only now, after Start sharing.
      const pos = await currentPosition();
      await startShare(viewers, duration, pos);
      onStarted();
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      setError(
        msg === 'denied' ? t('location.denied') : msg === 'unavailable' ? t('location.unavailable') : toAppError(e).message,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <ul className="list-disc pl-6 text-sm text-muted">
        <li>{t('location.explain1')}</li>
        <li>{t('location.explain2')}</li>
        <li>{t('location.explain3')}</li>
      </ul>
      <fieldset className="flex flex-col gap-2">
        <legend className="font-medium">{t('location.viewers')}</legend>
        {others.length === 0 ? <p className="text-muted">{t('location.noOthers')}</p> : null}
        {others.map((m) => (
          <label key={m.user_id} className="flex min-h-touch items-center gap-3">
            <input
              type="checkbox"
              checked={viewers.includes(m.user_id)}
              onChange={() =>
                setViewers((v) => (v.includes(m.user_id) ? v.filter((x) => x !== m.user_id) : [...v, m.user_id]))
              }
            />
            {m.display_name}
          </label>
        ))}
      </fieldset>
      <SelectField
        label={t('location.duration')}
        value={duration}
        onChange={(e) => setDuration(e.target.value as Duration)}
        options={DURATIONS.map((d) => ({ value: d, label: t(`location.durations.${d}`) }))}
      />
      <FormAlert message={error} />
      <Button onClick={() => void start()} loading={busy} disabled={others.length === 0}>
        {t('location.start')}
      </Button>
    </div>
  );
}
