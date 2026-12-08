import { toAppError } from '@/lib/errors';

describe('toAppError', () => {
  it('parses a database error with a reason', () => {
    expect(toAppError({ code: 'P0001', message: 'invite_invalid:expired' })).toEqual({
      code: 'invite_invalid',
      reason: 'expired',
      status: 409,
      message: 'This invite has expired. Ask a family member for a new one.',
    });
  });
  it('parses a database error without a reason', () => {
    const e = toAppError({ code: 'P0001', message: 'rate_limited' });
    expect(e.code).toBe('rate_limited');
    expect(e.status).toBe(429);
    expect(e.message).toBe('You are doing that too quickly. Try again in a few minutes.');
  });
  it('maps a check constraint violation to validation_error', () => {
    expect(toAppError({ code: '23514', message: 'new row violates check constraint' }).code).toBe(
      'validation_error',
    );
  });
  it('maps an Edge Function error body', () => {
    const e = toAppError({
      error: { code: 'forbidden', message: 'x', reason: 'bad_code', fields: null },
    });
    expect(e).toMatchObject({ code: 'forbidden', reason: 'bad_code', status: 403 });
  });
  it('maps a network failure to offline', () => {
    expect(toAppError(new TypeError('Failed to fetch')).code).toBe('offline');
  });
  it('maps an auth rate limit to rate_limited', () => {
    expect(toAppError({ name: 'AuthApiError', status: 429, message: 'too many' }).code).toBe(
      'rate_limited',
    );
  });
  it('explains a used or expired CAPTCHA instead of "something went wrong" (DEC-66)', () => {
    const e = toAppError({
      name: 'AuthApiError',
      status: 400,
      code: 'captcha_failed',
      message: 'captcha protection: request disallowed (timeout-or-duplicate)',
    });
    expect(e).toMatchObject({ code: 'unauthenticated', reason: 'captcha' });
    expect(e.message).toBe('The security check ran out. Please try again when it has finished.');
  });
  it('turns a real sign-in error (with code and status) into the friendly message (DEC-66)', () => {
    const e = toAppError({
      name: 'AuthApiError',
      __isAuthError: true,
      status: 400,
      code: 'invalid_credentials',
      message: 'Invalid login credentials',
    });
    expect(e).toMatchObject({ code: 'unauthenticated', reason: 'invalid_credentials' });
    expect(e.message).toBe('Email address or password is incorrect.');
  });
  it('asks to confirm the email when signing in before verifying', () => {
    const e = toAppError({ name: 'AuthApiError', __isAuthError: true, status: 400, code: 'email_not_confirmed', message: 'Email not confirmed' });
    expect(e.message).toBe('Confirm your email address first.');
  });
  it('keeps the server wording for other sign-in errors, as before', () => {
    const msg = 'New password should be different from the old password.';
    const e = toAppError({ name: 'AuthApiError', __isAuthError: true, status: 422, code: 'same_password', message: msg });
    expect(e).toMatchObject({ code: 'same_password', status: 422, message: msg });
  });
  it('falls back to internal_error with a safe message', () => {
    const e = toAppError(new Error('boom: secret details'));
    expect(e.code).toBe('internal_error');
    expect(e.message).toBe('Something went wrong on our side. Please try again.');
  });
});
