import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Toggle } from '@/components/ui/toggle';
import { useToast } from '@/components/feedback/Toaster';
import { useMe } from '@/features/auth/SessionContext';
import { updateFamily, useFamily } from '@/features/family/api';
import { updateMe } from '@/features/profile/api';
import { toAppError } from '@/lib/errors';

/** Family switch (FR-075), hide cards for me, add AI events without asking (FR-102). */
export function AiSuggestionsSection() {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const queryClient = useQueryClient();
  const family = useFamily();

  const run = async (fn: () => Promise<unknown>, key: string) => {
    try {
      await fn();
      await queryClient.invalidateQueries({ queryKey: [key] });
      toast.success(t('common.saved'));
    } catch (e) {
      toast.error(toAppError(e).message);
    }
  };

  return (
    <div className="flex flex-col gap-1">
      {family.data ? (
        <Toggle
          label={t('settings.ai.family')}
          hint={t('settings.ai.familyHint')}
          checked={family.data.ai_suggestions_enabled}
          onChange={(v) =>
            void run(() => updateFamily({ ai_suggestions_enabled: v }, family.data!.id), 'families')
          }
        />
      ) : null}
      <Toggle
        label={t('settings.ai.hide')}
        checked={me.hideAiCards}
        onChange={(v) => void run(() => updateMe(me.id, { hide_ai_cards: v }), 'me')}
      />
      <Toggle
        label={t('settings.ai.withoutAsking')}
        hint={t('settings.ai.withoutAskingHint')}
        checked={me.aiEventsWithoutAsking}
        onChange={(v) => void run(() => updateMe(me.id, { ai_events_without_asking: v }), 'me')}
      />
    </div>
  );
}
