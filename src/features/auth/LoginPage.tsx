import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { FormAlert, TextField } from '@/components/ui/field';
import { toAppError } from '@/lib/errors';
import { AuthLayout, PasswordInput } from './AuthLayout';
import { Captcha, captchaEnabled, type CaptchaHandle } from './Captcha';
import { loginSchema, type LoginInput } from './schema';
import { signIn } from './api';
import { DemoLogin } from './DemoLogin';

export function LoginPage() {
  const { t } = useTranslation();
  const [showPassword, setShowPassword] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const captcha = useRef<CaptchaHandle>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });

  const onSubmit = handleSubmit(async ({ identifier, password }) => {
    setFormError(null);
    if (captchaEnabled && !captchaToken) {
      setFormError(t('auth.login.captchaNeeded'));
      return;
    }
    try {
      await signIn(identifier, password, captchaToken);
      // The route guard moves the member on once the session arrives.
    } catch (e) {
      setFormError(toAppError(e).message);
      captcha.current?.reset();
    }
  });

  return (
    <AuthLayout title={t('auth.login.title')}>
      <form className="flex flex-col gap-4" onSubmit={onSubmit} noValidate>
        <TextField
          label={t('auth.login.email')}
          type="email"
          autoComplete="email"
          inputMode="email"
          error={errors.identifier?.message}
          required
          {...register('identifier')}
        />
        <TextField
          id="login-password"
          label={t('auth.login.password')}
          type={showPassword ? 'text' : 'password'}
          autoComplete="current-password"
          error={errors.password?.message}
          required
          {...register('password')}
        />
        <PasswordInput
          id="login-password"
          show={showPassword}
          onToggle={() => setShowPassword((s) => !s)}
        />
        <Captcha ref={captcha} onToken={setCaptchaToken} />
        <FormAlert message={formError} />
        <Button type="submit" size="lg" loading={isSubmitting}>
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
      <DemoLogin captchaToken={captchaToken} />
    </AuthLayout>
  );
}
