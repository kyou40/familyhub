import { useTranslation } from 'react-i18next';
import { Info } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** FR-047: shown the first time a member creates a Medication reminder. */
export function MedicationFirstNotice({ onAcknowledge }: { onAcknowledge: () => void }) {
  const { t } = useTranslation();
  return (
    <div role="note" className="flex flex-col gap-2 rounded-lg border-2 border-amber-400 bg-amber-50 p-3 text-text">
      <p className="flex items-start gap-2">
        <Info className="mt-1 h-4 w-4 shrink-0" aria-hidden />
        {t('settings.privacy.medication')}
      </p>
      <Button size="sm" variant="secondary" className="self-start" onClick={onAcknowledge}>
        {t('reminders.form.medUnderstood')}
      </Button>
    </div>
  );
}

/** FR-046: a Medication reminder shown to Everyone exposes its title and status. */
export function MedicationEveryoneNotice() {
  const { t } = useTranslation();
  return (
    <p role="note" className="rounded-lg border-2 border-amber-400 bg-amber-50 p-3 text-text">
      {t('reminders.form.medEveryone')}
    </p>
  );
}
