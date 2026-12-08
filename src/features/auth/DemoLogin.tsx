import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/field';
import { supabase } from '@/lib/supabase';
import { toAppError } from '@/lib/errors';
import { captchaEnabled } from './Captcha';
import { DEMO_MEMBERS } from './demoMembers';

/** The demo family: the password is public by design, restored hourly; the family resets nightly. */
export { DEMO_MEMBERS };

/** `onFailed`: a CAPTCHA token works once, so after a failed try the page gets a new one (DEC-66). */
export function DemoLogin({ captchaToken, onFailed }: { captchaToken?: string; onFailed?: () => void }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (import.meta.env.VITE_DEMO_MODE !== 'true') return null;
  const needsCaptcha = captchaEnabled && !captchaToken;

  const signIn = async (email: string, key: string) => {
    setBusy(key);
    setError(null);
    try {
      const { error: e } = await supabase.auth.signInWithPassword({
        email,
        password: import.meta.env.VITE_DEMO_PASSWORD ?? '',
        options: { captchaToken },
      });
      if (e) throw e;
    } catch (e) {
      setError(toAppError(e).message);
      onFailed?.();
    } finally {
      setBusy(null);
    }
  };

  return (
    <section aria-labelledby="demo-heading" className="mt-6 flex flex-col gap-3 border-t-2 border-border pt-4">
      <h2 id="demo-heading" className="text-lg font-semibold">
        {t('auth.demo.title')}
      </h2>
      <p className="text-sm text-muted">{t('auth.demo.body')}</p>
      {needsCaptcha ? <p className="text-sm">{t('auth.demo.captchaFirst')}</p> : null}
      <div className="flex flex-wrap gap-2">
        {DEMO_MEMBERS.map((m) => (
          <Button
            key={m.key}
            variant="secondary"
            loading={busy === m.key}
            disabled={needsCaptcha || (busy !== null && busy !== m.key)}
            onClick={() => void signIn(m.email, m.key)}
          >
            {t(`auth.demo.${m.key}`)}
          </Button>
        ))}
      </div>
      <FormAlert message={error} />
    </section>
  );
}
