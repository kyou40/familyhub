import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/field';
import { toAppError } from '@/lib/errors';
import { AuthLayout } from './AuthLayout';
import { Captcha, captchaEnabled, type CaptchaHandle } from './Captcha';
import { useAuth } from './SessionContext';
import { refreshUser, resendEmail, signOut } from './api';
import { useCountdown } from './useCountdown';
import { PENDING_VERIFY_KEY } from './SignupPage';

function pendingEmail(): string | null {
  try {
    const raw = sessionStorage.getItem(PENDING_VERIFY_KEY);
    if (raw) return (JSON.parse(raw) as { email?: string }).email ?? null;
  } catch {
    /* ignore */
  }
  return null;
}

/** Waits for the emailed confirmation link (FR-003; DEC-20: no SMS step in v0). */
export function VerifyPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { me } = useAuth();
  const email = me?.email ?? pendingEmail();
  const emailConfirmed = me?.emailConfirmed ?? false;

  const [captchaToken, setCaptchaToken] = useState<string | undefined>();
  const captcha = useRef<CaptchaHandle>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const emailTimer = useCountdown();

  // Poll so a link opened on another device moves this page on (FR-010).
  useEffect(() => {
    const id = window.setInterval(() => {
      void refreshUser().then(() => queryClient.invalidateQueries({ queryKey: ['me'] }));
    }, 5000);
    return () => window.clearInterval(id);
  }, [queryClient]);

  const onResendEmail = async () => {
    if (!email) return;
    if (captchaEnabled && !captchaToken) {
      setError(t('auth.login.captchaNeeded'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await resendEmail(email, captchaToken);
      emailTimer.start();
      setNotice(t('auth.verify.emailSent', { email }));
    } catch (e) {
      setError(toAppError(e).message);
    } finally {
      setBusy(false);
      captcha.current?.reset();
    }
  };

  return (
    <AuthLayout title={t('auth.verify.title')}>
      <p className="mb-4 text-muted">{t('auth.verify.intro')}</p>
      <div className="flex flex-col gap-4">
        {emailConfirmed ? (
          <p className="flex items-center gap-2 text-success">
            <CheckCircle2 className="h-5 w-5" aria-hidden /> {t('auth.verify.emailConfirmed')}
          </p>
        ) : (
          <>
            <p>{t('auth.verify.emailSent', { email: email ?? '' })}</p>
            <p className="text-sm text-muted">{t('auth.verify.junkHint')}</p>
            <Captcha ref={captcha} onToken={setCaptchaToken} />
            <Button
              variant="secondary"
              onClick={onResendEmail}
              loading={busy}
              disabled={emailTimer.secondsLeft > 0 || !email}
            >
              {emailTimer.secondsLeft > 0
                ? t('auth.verify.resendIn', { seconds: emailTimer.secondsLeft })
                : t('auth.verify.resendEmail')}
            </Button>
          </>
        )}
        {notice ? (
          <p role="status" className="text-success">
            {notice}
          </p>
        ) : null}
        <FormAlert message={error} />
        <p className="text-sm text-muted">{t('auth.verify.waiting')}</p>
        <div className="flex flex-wrap gap-4">
          <Link className="underline underline-offset-4" to="/signup">
            {t('auth.verify.change')}
          </Link>
          <button
            type="button"
            className="underline underline-offset-4"
            onClick={() => void signOut()}
          >
            {t('auth.verify.logout')}
          </button>
        </div>
      </div>
    </AuthLayout>
  );
}
