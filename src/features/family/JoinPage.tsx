import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { FormAlert, TextField } from '@/components/ui/field';
import { FamilyAvatar } from '@/components/ui/avatar';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { useAuth } from '@/features/auth/SessionContext';
import { PENDING_INVITE_KEY } from '@/features/auth/routeGuard';
import { messageFor, toAppError } from '@/lib/errors';
import { acceptInvite, previewInvite } from './api';
import { normaliseCode } from './code';

export function JoinPage() {
  const { t } = useTranslation();
  const { code: rawCode = '' } = useParams();
  const code = normaliseCode(rawCode);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const [another, setAnother] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const preview = useQuery({
    queryKey: ['invite_preview', code],
    queryFn: () => previewInvite(code),
    retry: false,
  });

  const forget = () => localStorage.removeItem(PENDING_INVITE_KEY);

  const onJoin = async () => {
    setBusy(true);
    setError(null);
    try {
      await acceptInvite(code);
      forget();
      await queryClient.invalidateQueries({ queryKey: ['me'] });
      navigate('/', { replace: true, state: { joined: preview.data?.family_name } });
    } catch (e) {
      setError(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };

  const p = preview.data;
  const invalidReason = preview.isError
    ? toAppError(preview.error).message
    : preview.isSuccess && !p
      ? messageFor('invite_invalid', 'not_found')
      : p && p.status !== 'valid'
        ? messageFor('invite_invalid', p.status)
        : null;

  return (
    <AuthLayout title={t('family.join.title')}>
      <div className="flex flex-col gap-4">
        {preview.isPending ? <p role="status">{t('common.loading')}</p> : null}

        {p && p.status === 'valid' ? (
          <>
            <div className="flex items-center gap-3">
              <FamilyAvatar
                name={p.family_name}
                kind={p.avatar_kind}
                value={p.avatar_value}
                size="lg"
              />
              <div>
                <p className="text-xl font-semibold">{p.family_name}</p>
                <p className="text-muted">{t('family.join.invitedBy', { name: p.inviter_name })}</p>
              </div>
            </div>
            {session ? (
              <div className="flex flex-wrap gap-2">
                <Button size="lg" onClick={onJoin} loading={busy}>
                  {t('family.join.submit')}
                </Button>
                <Button
                  size="lg"
                  variant="secondary"
                  onClick={() => {
                    forget();
                    navigate('/welcome');
                  }}
                >
                  {t('family.join.cancel')}
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button asChild size="lg">
                  <Link to="/signup">{t('family.join.signupToJoin')}</Link>
                </Button>
                <Button asChild size="lg" variant="secondary">
                  <Link to="/login">{t('family.join.loginToJoin')}</Link>
                </Button>
              </div>
            )}
          </>
        ) : null}

        <FormAlert message={error ?? invalidReason} />

        {invalidReason ? (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (another.length === 8) navigate(`/join/${another}`);
            }}
          >
            <TextField
              label={t('family.join.tryAnother')}
              value={another}
              autoComplete="off"
              maxLength={8}
              onChange={(e) => setAnother(normaliseCode(e.target.value))}
            />
            <Button type="submit" disabled={another.length !== 8}>
              {t('family.welcome.continue')}
            </Button>
          </form>
        ) : null}
      </div>
    </AuthLayout>
  );
}
