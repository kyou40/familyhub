import { supabase } from '@/lib/supabase';
import { toAppError } from '@/lib/errors';
import { invokeFunction, rpc } from '@/lib/rpc';
import type { SignupInput } from './schema';

export function appBaseUrl(): string {
  return `${window.location.origin}${import.meta.env.BASE_URL}`;
}

export async function signUp(input: SignupInput, captchaToken?: string): Promise<void> {
  await invokeFunction<{ status: string }>('signup', { ...input, captcha_token: captchaToken });
}

/** Email and password login (DEC-20: no phone login in v0). */
export async function signIn(email: string, password: string, captchaToken?: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
    options: { captchaToken },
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

export async function requestReset(email: string, captchaToken?: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
    redirectTo: `${appBaseUrl()}reset`,
    captchaToken,
  });
  // The same confirmation is always shown (FR-006); only rate limits surface.
  if (error && error.status === 429) throw toAppError(error);
}

export async function setNewPassword(password: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw toAppError(error);
  // FR-007: using a reset ends all other sessions.
  await supabase.auth.signOut({ scope: 'others' });
}

/** FR-083: logging out stops location sharing first, so the position is deleted. */
export async function signOut(): Promise<void> {
  try {
    await rpc<void>('stop_location_share');
  } catch {
    // No family or no share: nothing to stop.
  }
  await supabase.auth.signOut();
}

/** Refresh the session so the email confirmation flag is current. */
export async function refreshUser(): Promise<void> {
  const { data } = await supabase.auth.getSession();
  if (data.session) await supabase.auth.refreshSession();
}
