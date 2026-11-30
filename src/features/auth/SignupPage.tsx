import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { Check, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FieldError, FormAlert, TextField } from '@/components/ui/field';
import { toAppError } from '@/lib/errors';
import { AuthLayout, PasswordInput } from './AuthLayout';
import { Captcha, captchaEnabled, type CaptchaHandle } from './Captcha';
import { signupSchema, type SignupInput } from './schema';
import { signUp } from './api';
import { PENDING_INVITE_KEY } from './routeGuard';

export const PENDING_VERIFY_KEY = 'fh.pendingVerify';

export function SignupPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const captcha = useRef<CaptchaHandle>(null);
  const pendingInvite = localStorage.getItem(PENDING_INVITE_KEY) ?? '';
  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SignupInput>({
    resolver: zodResolver(signupSchema),
    mode: 'onBlur',
    defaultValues: { phone: '+60', code: pendingInvite },
  });
  const password = watch('password') ?? '';
  const rules = [
    { ok: password.length >= 8 && password.length <= 72, label: t('auth.signup.rules.length') },
    { ok: /[A-Za-z]/.test(password), label: t('auth.signup.rules.letter') },
    { ok: /[0-9]/.test(password), label: t('auth.signup.rules.number') },
  ];

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    if (captchaEnabled && !captchaToken) {
      setFormError(t('auth.login.captchaNeeded'));
      return;
    }
    try {
      await signUp(values, captchaToken);
      sessionStorage.setItem(
        PENDING_VERIFY_KEY,
        JSON.stringify({ email: values.email, phone: values.phone }),
      );
      if (/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/i.test(values.code)) {
        localStorage.setItem(PENDING_INVITE_KEY, values.code.toUpperCase());
      }
      navigate('/verify');
    } catch (e) {
      const err = toAppError(e);
      if (err.fields) {
        for (const [field, message] of Object.entries(err.fields)) {
          setError(field as keyof SignupInput, { message });
        }
      }
      setFormError(err.message);
      captcha.current?.reset();
    }
  });

  return (
    <AuthLayout title={t('auth.signup.title')}>
      <p className="mb-4 text-muted">{t('auth.signup.intro')}</p>
      <form className="flex flex-col gap-4" onSubmit={onSubmit} noValidate>
        <TextField
          label={t('auth.signup.displayName')}
          hint={t('auth.signup.displayNameHint')}
          autoComplete="name"
          error={errors.display_name?.message}
          required
          {...register('display_name')}
        />
        <TextField
          label={t('auth.signup.email')}
          type="email"
          autoComplete="email"
          inputMode="email"
          error={errors.email?.message}
          required
          {...register('email')}
        />
        <TextField
          label={t('auth.signup.phone')}
          hint={t('auth.signup.phoneHint')}
          type="tel"
          autoComplete="tel"
          inputMode="tel"
          error={errors.phone?.message}
          required
          {...register('phone')}
        />
        <TextField
          id="signup-password"
          label={t('auth.signup.password')}
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          error={errors.password?.message}
          required
          {...register('password')}
        />
        <PasswordInput
          id="signup-password"
          show={showPassword}
          onToggle={() => setShowPassword((s) => !s)}
        />
        <ul className="flex flex-col gap-1 text-sm" aria-label={t('auth.signup.password')}>
          {rules.map((r) => (
            <li key={r.label} className="flex items-center gap-2">
              {r.ok ? (
                <Check className="h-4 w-4 text-success" aria-hidden />
              ) : (
                <X className="h-4 w-4 text-muted" aria-hidden />
              )}
              <span>{r.label}</span>
              <span className="sr-only">{r.ok ? '(met)' : '(not met)'}</span>
            </li>
          ))}
        </ul>
        <TextField
          label={t('auth.signup.code')}
          autoComplete="off"
          error={errors.code?.message}
          required
          {...register('code')}
        />
        <details className="rounded-lg border border-border p-3">
          <summary className="cursor-pointer underline underline-offset-4">
            {t('auth.signup.privacyLink')}
          </summary>
          <p className="mt-2 text-sm">{t('auth.privacy.body')}</p>
        </details>
        <div className="flex flex-col gap-1">
          <label className="flex items-start gap-3">
            <input type="checkbox" className="mt-1 h-6 w-6 shrink-0" {...register('consent')} />
            <span>{t('auth.signup.consent')}</span>
          </label>
          <FieldError message={errors.consent?.message} />
        </div>
        <Captcha ref={captcha} onToken={setCaptchaToken} />
        <FormAlert message={formError} />
        <Button type="submit" size="lg" loading={isSubmitting}>
          {t('auth.signup.submit')}
        </Button>
        <p>
          {t('auth.signup.haveAccount')}{' '}
          <Link className="underline underline-offset-4" to="/login">
            {t('auth.signup.login')}
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
