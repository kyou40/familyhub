import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { useMe } from '@/features/auth/SessionContext';
import { updateMe } from '@/features/profile/api';
import { useToast } from '@/components/feedback/Toaster';
import { toAppError } from '@/lib/errors';
import { AVATAR_COLORS, COLOR_HEX, TEXT_SIZES, type AvatarColor, type TextSize } from '@shared/limits';

/**
 * My appearance (DEC-30): my avatar colour, and text size (Normal, Large 125%, Extra
 * large 150%). Both apply at once and persist on the account (FR-100). The colour theme
 * is the family's, in family settings.
 */
export function AppearanceSection() {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [size, setSize] = useState<TextSize>(me.textSize);
  const [color, setColor] = useState<AvatarColor>(me.avatarColor);

  const save = async (patch: { text_size?: TextSize; avatar_color?: AvatarColor }) => {
    try {
      await updateMe(me.id, patch);
      await queryClient.invalidateQueries({ queryKey: ['me'] });
      await queryClient.invalidateQueries({ queryKey: ['family_members'] });
    } catch (e) {
      toast.error(toAppError(e).message);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-medium">{t('profile.color')}</legend>
        <div className="flex flex-wrap gap-2">
          {AVATAR_COLORS.map((c) => (
            <label
              key={c}
              className="flex min-h-touch cursor-pointer items-center gap-2 rounded-lg border-2 border-border px-2 has-[:checked]:border-text"
            >
              <input
                type="radio"
                name="avatar-color"
                className="sr-only"
                checked={color === c}
                onChange={() => {
                  setColor(c);
                  void save({ avatar_color: c });
                }}
              />
              <span className="h-6 w-6 rounded-full" style={{ backgroundColor: COLOR_HEX[c] }} aria-hidden />
              <span>{t(`family.colors.${c}`)}</span>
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
              onChange={() => {
                setSize(s);
                document.documentElement.dataset.textSize = s;
                void save({ text_size: s });
              }}
            />
            <span>{t(`settings.appearance.${s}`)}</span>
          </label>
        ))}
      </fieldset>
    </div>
  );
}
