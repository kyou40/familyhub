import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { useMe } from '@/features/auth/SessionContext';
import { updateMe } from '@/features/profile/api';
import { useToast } from '@/components/feedback/Toaster';
import { toAppError } from '@/lib/errors';
import { TEXT_SIZES, THEME_HEX, THEMES, type TextSize, type Theme } from '@shared/limits';
import { applyTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';

/**
 * Colour theme (DEC-23) and text size: Normal, Large (125%) and Extra large (150%).
 * Both apply at once and persist on the account (FR-100).
 */
export function AppearanceSection() {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [size, setSize] = useState<TextSize>(me.textSize);
  const [theme, setTheme] = useState<Theme>(me.theme);

  const chooseTheme = async (next: Theme) => {
    setTheme(next);
    applyTheme(next);
    try {
      await updateMe(me.id, { theme: next });
      await queryClient.invalidateQueries({ queryKey: ['me'] });
      toast.success(t('common.saved'));
    } catch (e) {
      toast.error(toAppError(e).message);
    }
  };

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
    <div className="flex flex-col gap-6">
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 font-medium">{t('settings.appearance.theme')}</legend>
      <div className="flex flex-wrap gap-3">
        {THEMES.map((th) => (
          <label
            key={th}
            className={cn(
              'flex min-h-touch cursor-pointer items-center gap-2 rounded-full border-2 py-1 pl-1 pr-3',
              theme === th ? 'border-text' : 'border-border',
            )}
          >
            <input
              type="radio"
              name="theme"
              className="sr-only"
              checked={theme === th}
              onChange={() => void chooseTheme(th)}
            />
            <span aria-hidden className="h-8 w-8 rounded-full border border-black/10" style={{ backgroundColor: THEME_HEX[th] }} />
            <span>{t(`settings.appearance.themes.${th}`)}</span>
          </label>
        ))}
      </div>
    </fieldset>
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
    </div>
  );
}
