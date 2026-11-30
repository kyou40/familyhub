import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { FormAlert, TextField } from '@/components/ui/field';
import { toAppError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { AuthLayout } from './AuthLayout';
import { Captcha, captchaEnabled, type CaptchaHandle } from './Captcha';
import { requestReset, setNewPassword, verifyPhoneCode } from './api';
import { otpSchema, passwordSchema } from './schema';

type Step = 'request' | 'code' | 'password' | 'done';

export function ResetPage() {
  const { t } = useTranslation();
  const [step, setStep] = useState<Step>('request');
  const [identifier, setIdentifier] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | undefined>();
  const captcha = useRef<CaptchaHandle>(null);

  // The emailed link signs the user in for recovery.
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setStep('password');
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };

  const onRequest = () =>
    run(async () => {
      if (!identifier.trim()) {
        setFieldError(t('auth.reset.identifier'));
        return;
      }
      if (captchaEnabled && !captchaToken) {
        setError(t('auth.login.captchaNeeded'));
        return;
      }
      setFieldError(undefined);
      const kind = await requestReset(identifier, captchaToken);
      captcha.current?.reset();
      setNotice(t('auth.reset.sent'));
      if (kind === 'phone') setStep('code');
    });

  const onCode = () =>
    run(async () => {
      const parsed = otpSchema.safeParse(code);
      if (!parsed.success) {
        setFieldError(parsed.error.issues[0]?.message);
        return;
      }
      setFieldError(undefined);
      await verifyPhoneCode(identifier, parsed.data);
      setStep('password');
    });

  const onPassword = () =>
    run(async () => {
      const parsed = passwordSchema.safeParse(password);
      if (!parsed.success) {
        setFieldError(parsed.error.issues[0]?.message);
        return;
      }
      setFieldError(undefined);
      await setNewPassword(parsed.data);
      setStep('done');
    });

  return (
    <AuthLayout title={t('auth.reset.title')}>
      <div className="flex flex-col gap-4">
        {step === 'request' ? (
          <>
            <TextField
              label={t('auth.reset.identifier')}
              autoComplete="username"
              value={identifier}
              error={fieldError}
              onChange={(e) => setIdentifier(e.target.value)}
            />
            <Captcha ref={captcha} onToken={setCaptchaToken} />
            <Button onClick={onRequest} loading={busy}>
              {t('auth.reset.submit')}
            </Button>
          </>
        ) : null}
        {step === 'code' ? (
          <>
            <TextField
              label={t('auth.reset.code')}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              error={fieldError}
              onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, ''))}
            />
            <Button onClick={onCode} loading={busy}>
              {t('auth.reset.confirmCode')}
            </Button>
          </>
        ) : null}
        {step === 'password' ? (
          <>
            <TextField
              label={t('auth.reset.newPassword')}
              type="password"
              autoComplete="new-password"
              value={password}
              error={fieldError}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Button onClick={onPassword} loading={busy}>
              {t('auth.reset.setPassword')}
            </Button>
          </>
        ) : null}
        {step === 'done' ? <p role="status">{t('auth.reset.done')}</p> : null}
        {notice && step !== 'done' ? <p role="status">{notice}</p> : null}
        <FormAlert message={error} />
        <Link className="underline underline-offset-4" to="/login">
          {t('auth.reset.backToLogin')}
        </Link>
      </div>
    </AuthLayout>
  );
}
