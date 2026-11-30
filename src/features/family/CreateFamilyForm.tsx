import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { FieldError, FormAlert, TextField } from '@/components/ui/field';
import { FamilyAvatar } from '@/components/ui/avatar';
import { toAppError } from '@/lib/errors';
import { COLOR_HEX, FAMILY_COLORS, LIMITS, charLength } from '@shared/limits';
import { createFamily, type Family } from './api';

export function familyNameValid(name: string): boolean {
  const n = charLength(name.trim());
  return n >= LIMITS.familyName.min && n <= LIMITS.familyName.max;
}

export function emojiValid(value: string): boolean {
  const v = value.trim();
  return charLength(v) >= 1 && charLength(v) <= 8 && /\p{Extended_Pictographic}/u.test(v);
}

export function AvatarPicker({
  name,
  kind,
  value,
  onChange,
}: {
  name: string;
  kind: 'color' | 'emoji';
  value: string;
  onChange: (kind: 'color' | 'emoji', value: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 font-medium">{t('family.create.avatar')}</legend>
      <div className="flex items-center gap-3">
        <FamilyAvatar name={name || '?'} kind={kind} value={value} size="lg" />
      </div>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('family.create.color')}>
        {FAMILY_COLORS.map((c) => (
          <label
            key={c}
            className="flex min-h-touch cursor-pointer items-center gap-2 rounded-lg border-2 border-border px-2 has-[:checked]:border-text"
          >
            <input
              type="radio"
              name="family-avatar"
              className="sr-only"
              checked={kind === 'color' && value === c}
              onChange={() => onChange('color', c)}
            />
            <span
              className="h-6 w-6 rounded-full"
              style={{ backgroundColor: COLOR_HEX[c] }}
              aria-hidden
            />
            <span>{t(`family.colors.${c}`)}</span>
          </label>
        ))}
        <label className="flex min-h-touch cursor-pointer items-center gap-2 rounded-lg border-2 border-border px-2 has-[:checked]:border-text">
          <input
            type="radio"
            name="family-avatar"
            className="sr-only"
            checked={kind === 'emoji'}
            onChange={() => onChange('emoji', kind === 'emoji' ? value : '🏠')}
          />
          <span>{t('family.create.emoji')}</span>
        </label>
      </div>
      {kind === 'emoji' ? (
        <TextField
          label={t('family.create.emojiLabel')}
          value={value}
          maxLength={8}
          onChange={(e) => onChange('emoji', e.target.value)}
        />
      ) : null}
    </fieldset>
  );
}

export function CreateFamilyForm({ onCreated }: { onCreated: (family: Family) => void }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'color' | 'emoji'>('color');
  const [value, setValue] = useState<string>('sky');
  const [nameError, setNameError] = useState<string | undefined>();
  const [emojiError, setEmojiError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const okName = familyNameValid(name);
    const okEmoji = kind === 'color' || emojiValid(value);
    setNameError(okName ? undefined : t('family.create.nameError'));
    setEmojiError(okEmoji ? undefined : t('family.create.emojiError'));
    if (!okName || !okEmoji) return;
    setBusy(true);
    setFormError(null);
    try {
      const family = await createFamily(name.trim(), kind, value.trim());
      await queryClient.invalidateQueries({ queryKey: ['me'] });
      onCreated(family);
    } catch (err) {
      setFormError(toAppError(err).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={onSubmit} noValidate>
      <TextField
        label={t('family.create.name')}
        value={name}
        maxLength={80}
        error={nameError}
        required
        onChange={(e) => setName(e.target.value)}
      />
      <AvatarPicker
        name={name}
        kind={kind}
        value={value}
        onChange={(k, v) => {
          setKind(k);
          setValue(v);
        }}
      />
      <FieldError message={emojiError} />
      <FormAlert message={formError} />
      <Button type="submit" size="lg" loading={busy}>
        {t('family.create.submit')}
      </Button>
    </form>
  );
}
