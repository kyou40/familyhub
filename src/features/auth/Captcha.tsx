import { forwardRef, useImperativeHandle, useRef } from 'react';
import { Turnstile, type TurnstileInstance } from '@marsidev/react-turnstile';

export const CAPTCHA_SITE_KEY =
  (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) ?? '';
export const captchaEnabled = CAPTCHA_SITE_KEY.length > 0;

export type CaptchaHandle = { reset: () => void };

/**
 * Cloudflare Turnstile (FR-003, FR-005). Renders nothing when no site key is
 * configured (local development, where Auth CAPTCHA is also off).
 */
export const Captcha = forwardRef<CaptchaHandle, { onToken: (token: string | undefined) => void }>(
  function Captcha({ onToken }, ref) {
    const widget = useRef<TurnstileInstance | undefined>(undefined);
    useImperativeHandle(ref, () => ({
      reset: () => {
        onToken(undefined);
        widget.current?.reset();
      },
    }));
    if (!captchaEnabled) return null;
    return (
      <Turnstile
        ref={widget}
        siteKey={CAPTCHA_SITE_KEY}
        options={{ size: 'flexible', theme: 'light' }}
        onSuccess={(token) => onToken(token)}
        onExpire={() => onToken(undefined)}
        onError={() => onToken(undefined)}
      />
    );
  },
);
