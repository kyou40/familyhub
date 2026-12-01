import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { FormAlert, TextField } from '@/components/ui/field';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';
import { useToast } from '@/components/feedback/Toaster';
import { useMe } from '@/features/auth/SessionContext';
import { leaveFamily, updateFamily, useFamily, useMembers } from '@/features/family/api';
import { AvatarPicker, emojiValid, familyNameValid } from '@/features/family/CreateFamilyForm';
import { InvitesPanel } from '@/features/family/InvitesPanel';
import { toAppError } from '@/lib/errors';
import { formatDateTime } from '@/lib/time';

export function FamilySection() {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const family = useFamily();
  const members = useMembers();
  const f = family.data;
  const [name, setName] = useState<string | null>(null);
  const [avatar, setAvatar] = useState<{ kind: 'color' | 'emoji'; value: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);

  if (!f) return null;
  const currentName = name ?? f.name;
  const currentAvatar = avatar ?? { kind: f.avatar_kind, value: f.avatar_value };
  const isLast = (members.data?.length ?? 0) <= 1;

  const save = async () => {
    if (!familyNameValid(currentName)) return setError(t('family.create.nameError'));
    if (currentAvatar.kind === 'emoji' && !emojiValid(currentAvatar.value)) {
      return setError(t('family.create.emojiError'));
    }
    setBusy(true);
    setError(null);
    try {
      await updateFamily(
        {
          name: currentName.trim(),
          avatar_kind: currentAvatar.kind,
          avatar_value: currentAvatar.value.trim(),
        },
        f.id,
      );
      await queryClient.invalidateQueries({ queryKey: ['families'] });
      setName(null);
      setAvatar(null);
      toast.success(t('common.saved'));
    } catch (e) {
      setError(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };

  const leave = async () => {
    setBusy(true);
    try {
      await leaveFamily();
      await queryClient.invalidateQueries();
      // Without a family the member's next step is to create or join one (C.1).
      navigate('/welcome', { replace: true });
    } catch (e) {
      toast.error(toAppError(e).message);
    } finally {
      setBusy(false);
      setLeaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        <TextField
          label={t('settings.family.name')}
          value={currentName}
          onChange={(e) => setName(e.target.value)}
        />
        <AvatarPicker
          name={currentName}
          kind={currentAvatar.kind}
          value={currentAvatar.value}
          onChange={(kind, value) => setAvatar({ kind, value })}
        />
        <FormAlert message={error} />
        <Button className="self-start" onClick={() => void save()} loading={busy}>
          {t('settings.family.save')}
        </Button>
      </div>
      <section aria-labelledby="members-heading" className="flex flex-col gap-2">
        <h3 id="members-heading" className="text-lg font-semibold">
          {t('family.members.title')}
        </h3>
        <ul className="flex flex-col gap-2">
          {members.data?.map((m) => (
            <li key={m.user_id} className="flex flex-wrap items-center gap-3">
              <Avatar name={m.display_name} color={m.avatar_color} />
              <span>
                {m.display_name}
                {m.user_id === me.id ? ` (${t('common.you')})` : ''}
              </span>
              <span className="text-sm text-muted">
                {t('family.members.joined', { date: formatDateTime(m.joined_at, me.timeZone) })}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <InvitesPanel userId={me.id} timeZone={me.timeZone} />
      <Button variant="destructive" className="self-start" onClick={() => setLeaving(true)}>
        {t('family.leave.button')}
      </Button>
      <ConfirmDialog
        open={leaving}
        onOpenChange={setLeaving}
        title={
          isLast
            ? t('family.leave.lastTitle', { family: f.name })
            : t('family.leave.title', { family: f.name })
        }
        body={isLast ? t('family.leave.lastBody') : t('family.leave.body')}
        confirmLabel={isLast ? t('family.leave.confirmLast') : t('family.leave.confirm')}
        busy={busy}
        onConfirm={() => void leave()}
      />
    </div>
  );
}
