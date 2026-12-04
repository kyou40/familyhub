import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { FormAlert, TextField } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select-field';
import { useMe } from '@/features/auth/SessionContext';
import { displayNameSchema } from '@/features/auth/schema';
import { toAppError } from '@/lib/errors';
import { updateMe } from './api';

function timeZones(): string[] {
  const intl = Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] };
  return intl.supportedValuesOf?.('timeZone') ?? ['Asia/Kuala_Lumpur', 'Asia/Singapore', 'UTC'];
}

/** Display name and time zone (FR-098), at the top of my settings (DEC-28); the avatar colour is in Appearance (DEC-30). */
export function ProfileSection() {
  const { t } = useTranslation();
  const me = useMe();
  const queryClient = useQueryClient();
  const [name, setName] = useState(me.displayName);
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
      await updateMe(me.id, { display_name: parsed.data, time_zone: tz });
      await queryClient.invalidateQueries();
    } catch (e) {
      setError(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <Avatar name={name || '?'} color={me.avatarColor} size="lg" />
        <span className="text-lg">{name}</span>
      </div>
      <TextField
        label={t('profile.name')}
        value={name}
        autoComplete="name"
        onChange={(e) => setName(e.target.value)}
      />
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
