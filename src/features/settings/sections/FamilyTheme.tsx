import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/feedback/Toaster';
import { updateFamily, useFamily } from '@/features/family/api';
import { toAppError } from '@/lib/errors';
import { applyTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';
import { THEME_HEX, THEMES, type Theme } from '@shared/limits';

/** The family's colour theme (DEC-30): one choice, seen by every member. */
export function FamilyThemeSection() {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const family = useFamily();
  const f = family.data;
  if (!f) return null;

  const choose = async (next: Theme) => {
    applyTheme(next);
    try {
      await updateFamily({ theme: next }, f.id);
      await queryClient.invalidateQueries({ queryKey: ['families'] });
      await queryClient.invalidateQueries({ queryKey: ['me'] });
    } catch (e) {
      applyTheme(f.theme);
      toast.error(toAppError(e).message);
    }
  };

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="sr-only">{t('settings.appearance.theme')}</legend>
      <p className="text-sm text-muted">{t('settings.familyTheme.hint')}</p>
      <div className="flex flex-wrap gap-3">
        {THEMES.map((th) => (
          <label
            key={th}
            className={cn(
              'flex min-h-touch cursor-pointer items-center gap-2 rounded-full border-2 py-1 pl-1 pr-3',
              f.theme === th ? 'border-text' : 'border-border',
            )}
          >
            <input
              type="radio"
              name="family-theme"
              className="sr-only"
              checked={f.theme === th}
              onChange={() => void choose(th)}
            />
            <span aria-hidden className="h-8 w-8 rounded-full border border-black/10" style={{ backgroundColor: THEME_HEX[th] }} />
            <span>{t(`settings.appearance.themes.${th}`)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
