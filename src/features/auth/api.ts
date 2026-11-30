import { supabase } from '@/lib/supabase';
import { toAppError } from '@/lib/errors';
import { invokeFunction } from '@/lib/rpc';
import type { SignupInput } from './schema';

export function appBaseUrl(): string {
  return `${window.location.origin}${import.meta.env.BASE_URL}`;
}

export function isEmail(identifier: string): boolean {
  return identifier.includes('@');
}

/** Normalise a phone number to +digits. */
export function normalisePhone(phone: string): string {
  const digits = phone.replace(/[^0-9+]/g, '');
  return digits.startsWith('+') ? digits : `+${digits}`;
}

export async function signUp(input: SignupInput, captchaToken?: string): Promise<void> {
  await invokeFunction<{ status: string }>('signup', { ...input, captcha_token: captchaToken });
}

export async function signIn(
  identifier: string,
  password: string,
  captchaToken?: string,
): Promise<void> {
  const options = { captchaToken };
  const { error } = isEmail(identifier)
    ? await supabase.auth.signInWithPassword({
        email: identifier.trim().toLowerCase(),
        password,
        options,
      })
    : await supabase.auth.signInWithPassword({
        phone: normalisePhone(identifier),
        password,
        options,
      });
  if (error) throw toAppError(error);
}

export async function resendEmail(email: string, captchaToken?: string): Promise<void> {
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: `${appBaseUrl()}verify`, captchaToken },
  });
  if (error) throw toAppError(error);
}

export async function sendPhoneCode(phone: string, captchaToken?: string): Promise<void> {
  const { error } = await supabase.auth.resend({
    type: 'sms',
    phone: normalisePhone(phone),
    options: { captchaToken },
  });
  if (error) throw toAppError(error);
}

export async function verifyPhoneCode(phone: string, token: string): Promise<void> {
  const { error } = await supabase.auth.verifyOtp({
    phone: normalisePhone(phone),
    token,
    type: 'sms',
  });
  if (error) throw toAppError(error);
}

export async function requestReset(
  identifier: string,
  captchaToken?: string,
): Promise<'email' | 'phone'> {
  if (isEmail(identifier)) {
    const { error } = await supabase.auth.resetPasswordForEmail(identifier.trim().toLowerCase(), {
      redirectTo: `${appBaseUrl()}reset`,
      captchaToken,
    });
    // The same confirmation is always shown (FR-006); only rate limits surface.
    if (error && error.status === 429) throw toAppError(error);
    return 'email';
  }
  const { error } = await supabase.auth.signInWithOtp({
    phone: normalisePhone(identifier),
    options: { shouldCreateUser: false, captchaToken },
  });
  if (error && error.status === 429) throw toAppError(error);
  return 'phone';
}

export async function setNewPassword(password: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw toAppError(error);
  // FR-007: using a reset ends all other sessions.
  await supabase.auth.signOut({ scope: 'others' });
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut();
}

/** Refresh the session so email and phone confirmation flags are current. */
export async function refreshUser(): Promise<void> {
  const { data } = await supabase.auth.getSession();
  if (data.session) await supabase.auth.refreshSession();
}
