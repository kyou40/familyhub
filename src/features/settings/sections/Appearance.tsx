import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { useMe } from '@/features/auth/SessionContext';
import { updateMe } from '@/features/profile/api';
import { useToast } from '@/components/feedback/Toaster';
import { toAppError } from '@/lib/errors';
import { TEXT_SIZES, type TextSize } from '@shared/limits';

/** Normal, Large (125%) and Extra large (150%); applies at once and persists (FR-100). */
export function AppearanceSection() {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [size, setSize] = useState<TextSize>(me.textSize);

  const choose = async (next: TextSize) => {
    setSize(next);
    document.documentElement.dataset.textSize = next;
    try {
      await updateMe(me.id, { text_size: next });
      await queryClient.invalidateQueries({ queryKey: ['me'] });
      toast.success(t('common.saved'));
    } catch (e) {
      toast.error(toAppError(e).message);
    }
  };

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 font-medium">{t('settings.appearance.textSize')}</legend>
      {TEXT_SIZES.map((s) => (
        <label key={s} className="flex min-h-touch items-center gap-3">
          <input
            type="radio"
            name="text-size"
            className="h-5 w-5"
            checked={size === s}
            onChange={() => void choose(s)}
          />
          <span>{t(`settings.appearance.${s}`)}</span>
        </label>
      ))}
    </fieldset>
  );
}
