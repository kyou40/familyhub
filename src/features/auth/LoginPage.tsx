import { useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { FormAlert, TextField } from '@/components/ui/field';
import { toAppError } from '@/lib/errors';
import { AuthLayout, PasswordInput } from './AuthLayout';
import { Captcha, captchaEnabled, type CaptchaHandle } from './Captcha';
import { signIn } from './api';
import { DemoLogin } from './DemoLogin';

// NFR-02: Login is the first screen for visitors, so it uses plain state rather than
// the form and validation libraries (two fields, two "required" checks).
export function LoginPage() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [showPassword, setShowPassword] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const captcha = useRef<CaptchaHandle>(null);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const next = {
      email: email.trim() ? undefined : t('auth.login.emailRequired'),
      password: password ? undefined : t('auth.login.passwordRequired'),
    };
    setErrors(next);
    if (next.email || next.password) return;
    if (captchaEnabled && !captchaToken) {
      setFormError(t('auth.login.captchaNeeded'));
      return;
    }
    setBusy(true);
    try {
      await signIn(email, password, captchaToken);
      // The route guard moves the member on once the session arrives.
    } catch (err) {
      setFormError(toAppError(err).message);
      captcha.current?.reset();
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title={t('auth.login.title')}>
      <form className="flex flex-col gap-4" onSubmit={(e) => void onSubmit(e)} noValidate>
        <TextField
          label={t('auth.login.email')}
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          error={errors.email}
          required
          onChange={(e) => setEmail(e.target.value)}
        />
        <TextField
          id="login-password"
          name="password"
          label={t('auth.login.password')}
          type={showPassword ? 'text' : 'password'}
          autoComplete="current-password"
          value={password}
          error={errors.password}
          required
          onChange={(e) => setPassword(e.target.value)}
        />
        <PasswordInput id="login-password" show={showPassword} onToggle={() => setShowPassword((s) => !s)} />
        <Captcha ref={captcha} onToken={setCaptchaToken} />
        <FormAlert message={formError} />
        <Button type="submit" size="lg" loading={busy}>
          {t('auth.login.submit')}
        </Button>
        <div className="flex flex-wrap justify-between gap-2 text-base">
          <Link className="underline underline-offset-4" to="/reset">
            {t('auth.login.forgot')}
          </Link>
          <span>
            {t('auth.login.noAccount')}{' '}
            <Link className="underline underline-offset-4" to="/signup">
              {t('auth.login.signup')}
            </Link>
          </span>
        </div>
      </form>
      <DemoLogin captchaToken={captchaToken} onFailed={() => captcha.current?.reset()} />
    </AuthLayout>
  );
}
