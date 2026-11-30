import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FormAlert, TextField } from '@/components/ui/field';
import { toAppError } from '@/lib/errors';
import { AuthLayout } from './AuthLayout';
import { Captcha, captchaEnabled, type CaptchaHandle } from './Captcha';
import { useAuth } from './SessionContext';
import { refreshUser, resendEmail, sendPhoneCode, signOut, verifyPhoneCode } from './api';
import { otpSchema } from './schema';
import { useCountdown } from './useCountdown';
import { PENDING_VERIFY_KEY } from './SignupPage';

function pendingContact(): { email: string | null; phone: string | null } {
  try {
    const raw = sessionStorage.getItem(PENDING_VERIFY_KEY);
    if (raw) return JSON.parse(raw) as { email: string; phone: string };
  } catch {
    /* ignore */
  }
  return { email: null, phone: null };
}

export function VerifyPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { me } = useAuth();
  const pending = pendingContact();
  const email = me?.email ?? pending.email;
  const phone = me?.phone ?? pending.phone;
  const emailConfirmed = me?.emailConfirmed ?? false;
  const phoneConfirmed = me?.phoneConfirmed ?? false;

  const [captchaToken, setCaptchaToken] = useState<string | undefined>();
  const captcha = useRef<CaptchaHandle>(null);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<'email' | 'sms' | 'verify' | null>(null);
  const emailTimer = useCountdown();
  const smsTimer = useCountdown();

  // Poll so a link opened on another device moves this page on (FR-010).
  useEffect(() => {
    const id = window.setInterval(() => {
      void refreshUser().then(() => queryClient.invalidateQueries({ queryKey: ['me'] }));
    }, 5000);
    return () => window.clearInterval(id);
  }, [queryClient]);

  const needCaptcha = () => {
    if (captchaEnabled && !captchaToken) {
      setError(t('auth.login.captchaNeeded'));
      return true;
    }
    return false;
  };

  const onResendEmail = async () => {
    if (!email || needCaptcha()) return;
    setBusy('email');
    setError(null);
    try {
      await resendEmail(email, captchaToken);
      emailTimer.start();
      setNotice(t('auth.verify.emailSent', { email }));
    } catch (e) {
      setError(toAppError(e).message);
    } finally {
      setBusy(null);
      captcha.current?.reset();
    }
  };

  const onSendCode = async () => {
    if (!phone || needCaptcha()) return;
    setBusy('sms');
    setError(null);
    try {
      await sendPhoneCode(phone, captchaToken);
      smsTimer.start();
      setNotice(t('auth.verify.codeSent'));
    } catch (e) {
      const err = toAppError(e);
      if (err.code === 'rate_limited') {
        // A code went out less than 60 s ago; it is still valid.
        smsTimer.start();
        setNotice(t('auth.verify.codeRecent'));
      } else {
        setError(err.message);
      }
    } finally {
      setBusy(null);
      captcha.current?.reset();
    }
  };

  const onVerify = async () => {
    const parsed = otpSchema.safeParse(code);
    if (!parsed.success) {
      setCodeError(parsed.error.issues[0]?.message);
      return;
    }
    if (!phone) return;
    setBusy('verify');
    setCodeError(undefined);
    setError(null);
    try {
      await verifyPhoneCode(phone, parsed.data);
      await queryClient.invalidateQueries({ queryKey: ['me'] });
      setCode('');
    } catch (e) {
      setError(toAppError(e).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <AuthLayout title={t('auth.verify.title')}>
      <p className="mb-4 text-muted">{t('auth.verify.intro')}</p>
      <div className="flex flex-col gap-6">
        <section aria-labelledby="verify-email" className="flex flex-col gap-2">
          <h2 id="verify-email" className="text-lg font-semibold">
            {t('auth.verify.emailHeading')}
          </h2>
          {emailConfirmed ? (
            <p className="flex items-center gap-2 text-success">
              <CheckCircle2 className="h-5 w-5" aria-hidden /> {t('auth.verify.emailConfirmed')}
            </p>
          ) : (
            <>
              <p>{t('auth.verify.emailSent', { email: email ?? '' })}</p>
              <Button
                variant="secondary"
                onClick={onResendEmail}
                loading={busy === 'email'}
                disabled={emailTimer.secondsLeft > 0 || !email}
              >
                {emailTimer.secondsLeft > 0
                  ? t('auth.verify.resendIn', { seconds: emailTimer.secondsLeft })
                  : t('auth.verify.resendEmail')}
              </Button>
            </>
          )}
        </section>

        <section aria-labelledby="verify-phone" className="flex flex-col gap-2">
          <h2 id="verify-phone" className="text-lg font-semibold">
            {t('auth.verify.phoneHeading')}
          </h2>
          {phoneConfirmed ? (
            <p className="flex items-center gap-2 text-success">
              <CheckCircle2 className="h-5 w-5" aria-hidden /> {t('auth.verify.phoneConfirmed')}
            </p>
          ) : !emailConfirmed ? (
            // Email first: confirming the phone replaces the pending email link (auth spike).
            <p className="text-muted">{t('auth.verify.emailFirst')}</p>
          ) : (
            <>
              <Button
                variant="secondary"
                onClick={onSendCode}
                loading={busy === 'sms'}
                disabled={smsTimer.secondsLeft > 0 || !phone}
              >
                {smsTimer.secondsLeft > 0
                  ? t('auth.verify.resendIn', { seconds: smsTimer.secondsLeft })
                  : t('auth.verify.sendCode')}
              </Button>
              <TextField
                label={t('auth.verify.code', { phone: phone ?? '' })}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                error={codeError}
                onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, ''))}
              />
              <Button onClick={onVerify} loading={busy === 'verify'}>
                {t('auth.verify.confirmCode')}
              </Button>
            </>
          )}
        </section>

        <Captcha ref={captcha} onToken={setCaptchaToken} />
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
