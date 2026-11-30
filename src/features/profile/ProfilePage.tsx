import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { FormAlert, TextField } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select-field';
import { useToast } from '@/components/feedback/Toaster';
import { useMe } from '@/features/auth/SessionContext';
import { displayNameSchema } from '@/features/auth/schema';
import { toAppError } from '@/lib/errors';
import { AVATAR_COLORS, COLOR_HEX, type AvatarColor } from '@shared/limits';
import { updateMe } from './api';

function timeZones(): string[] {
  const intl = Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] };
  return intl.supportedValuesOf?.('timeZone') ?? ['Asia/Kuala_Lumpur', 'Asia/Singapore', 'UTC'];
}

/** Display name, avatar colour (8) and time zone (FR-098). */
export function ProfilePage() {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [name, setName] = useState(me.displayName);
  const [color, setColor] = useState<AvatarColor>(me.avatarColor);
  const [tz, setTz] = useState(me.timeZone);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const zones = useMemo(timeZones, []);

  const save = async () => {
    const parsed = displayNameSchema.safeParse(name);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? null);
    setBusy(true);
    setError(null);
    try {
      await updateMe(me.id, { display_name: parsed.data, avatar_color: color, time_zone: tz });
      await queryClient.invalidateQueries();
      toast.success(t('common.saved'));
    } catch (e) {
      setError(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4 p-4 sm:p-6">
      <h1 className="text-2xl font-semibold">{t('profile.title')}</h1>
      <div className="flex items-center gap-3">
        <Avatar name={name || '?'} color={color} size="lg" />
        <span className="text-lg">{name}</span>
      </div>
      <TextField
        label={t('profile.name')}
        value={name}
        autoComplete="name"
        onChange={(e) => setName(e.target.value)}
      />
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
                onChange={() => setColor(c)}
              />
              <span
                className="h-6 w-6 rounded-full"
                style={{ backgroundColor: COLOR_HEX[c] }}
                aria-hidden
              />
              <span>{t(`family.colors.${c}`)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <SelectField
        label={t('profile.timeZone')}
        value={tz}
        onChange={(e) => setTz(e.target.value)}
        options={zones.map((z) => ({ value: z, label: z }))}
      />
      {tz !== me.timeZone ? (
        <p className="text-sm text-muted">{t('profile.timeZoneNotice')}</p>
      ) : null}
      <FormAlert message={error} />
      <Button className="self-start" loading={busy} onClick={() => void save()}>
        {t('profile.save')}
      </Button>
    </div>
  );
}
