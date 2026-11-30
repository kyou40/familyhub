import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { FormAlert, TextField } from '@/components/ui/field';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';
import { useToast } from '@/components/feedback/Toaster';
import { useMe } from '@/features/auth/SessionContext';
import { signOut, normalisePhone, appBaseUrl } from '@/features/auth/api';
import { passwordSchema, phoneSchema } from '@/features/auth/schema';
import { useMembers } from '@/features/family/api';
import { supabase } from '@/lib/supabase';
import { rpc } from '@/lib/rpc';
import { toAppError } from '@/lib/errors';

/** Password, email, phone, log out and delete (FR-007 to FR-009). */
export function AccountSection() {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const members = useMembers();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+60');
  const [contactNote, setContactNote] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const changePassword = async () => {
    const parsed = passwordSchema.safeParse(next);
    if (!parsed.success) return setPwError(parsed.error.issues[0]?.message ?? null);
    setBusy('pw');
    setPwError(null);
    try {
      // FR-008: the current password is required.
      if (!(await rpc<boolean>('verify_password', { p_password: current }))) {
        setPwError(t('errors.validation_error.password'));
        return;
      }
      const { error } = await supabase.auth.updateUser({ password: parsed.data });
      if (error) throw error;
      await supabase.auth.signOut({ scope: 'others' });
      setCurrent('');
      setNext('');
      toast.success(t('settings.account.passwordChanged'));
    } catch (e) {
      setPwError(toAppError(e).message);
    } finally {
      setBusy(null);
    }
  };

  const changeContact = async (kind: 'email' | 'phone') => {
    setBusy(kind);
    setContactNote(null);
    try {
      if (kind === 'phone' && !phoneSchema.safeParse(phone).success) {
        setContactNote(t('errors.validation_error.default'));
        return;
      }
      const { error } =
        kind === 'email'
          ? await supabase.auth.updateUser(
              { email: email.trim() },
              { emailRedirectTo: `${appBaseUrl()}settings` },
            )
          : await supabase.auth.updateUser({ phone: normalisePhone(phone) });
      if (error) throw error;
      setContactNote(t('settings.account.contactPending'));
    } catch (e) {
      setContactNote(toAppError(e).message);
    } finally {
      setBusy(null);
    }
  };

  const deleteAccount = async () => {
    setBusy('delete');
    setDeleteError(null);
    try {
      await rpc<void>('delete_my_account', { p_password: deletePassword });
      await supabase.auth.signOut({ scope: 'local' });
    } catch (e) {
      setDeleteError(toAppError(e).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-1">
        <dt className="text-muted">{t('settings.account.email')}</dt>
        <dd className="break-all">{me.email}</dd>
        <dt className="text-muted">{t('settings.account.phone')}</dt>
        <dd>{me.phone}</dd>
      </dl>

      {me.isDemo ? (
        <p className="rounded-lg bg-amber-100 p-3">{t('settings.account.demo')}</p>
      ) : (
        <>
          <section className="flex flex-col gap-3" aria-labelledby="pw-heading">
            <h3 id="pw-heading" className="text-lg font-semibold">
              {t('settings.account.changePassword')}
            </h3>
            <TextField
              label={t('settings.account.currentPassword')}
              type="password"
              autoComplete="current-password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
            />
            <TextField
              label={t('settings.account.newPassword')}
              type="password"
              autoComplete="new-password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
            />
            <FormAlert message={pwError} />
            <Button
              className="self-start"
              loading={busy === 'pw'}
              onClick={() => void changePassword()}
            >
              {t('settings.account.savePassword')}
            </Button>
          </section>

          <section className="flex flex-col gap-3" aria-labelledby="contact-heading">
            <h3 id="contact-heading" className="text-lg font-semibold">
              {t('settings.account.changeEmail')}
            </h3>
            <TextField
              label={t('settings.account.newEmail')}
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Button
              variant="secondary"
              className="self-start"
              loading={busy === 'email'}
              disabled={!email.includes('@')}
              onClick={() => void changeContact('email')}
            >
              {t('settings.account.saveContact')}
            </Button>
            <h3 className="text-lg font-semibold">{t('settings.account.changePhone')}</h3>
            <TextField
              label={t('settings.account.newPhone')}
              type="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            <Button
              variant="secondary"
              className="self-start"
              loading={busy === 'phone'}
              onClick={() => void changeContact('phone')}
            >
              {t('settings.account.saveContact')}
            </Button>
            {contactNote ? <p role="status">{contactNote}</p> : null}
          </section>
        </>
      )}

      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => void signOut()}>
          {t('settings.account.logout')}
        </Button>
        {!me.isDemo ? (
          <Button variant="destructive" onClick={() => setDeleting(true)}>
            {t('settings.account.delete')}
          </Button>
        ) : null}
      </div>

      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={t('settings.account.deleteTitle')}
        body={
          <>
            <p>{t('settings.account.deleteBody')}</p>
            {(members.data?.length ?? 0) <= 1 ? (
              <p className="mt-2 font-semibold">{t('settings.account.deleteLast')}</p>
            ) : null}
          </>
        }
        confirmLabel={t('settings.account.delete')}
        busy={busy === 'delete'}
        onConfirm={() => {
          if (confirmText.trim() === 'DELETE' && deletePassword) void deleteAccount();
        }}
      >
        <TextField
          label={t('settings.account.deletePassword')}
          type="password"
          value={deletePassword}
          onChange={(e) => setDeletePassword(e.target.value)}
        />
        <TextField
          label={t('settings.account.deleteConfirmLabel')}
          value={confirmText}
          autoComplete="off"
          onChange={(e) => setConfirmText(e.target.value)}
        />
        <FormAlert message={deleteError} />
      </ConfirmDialog>
    </div>
  );
}
