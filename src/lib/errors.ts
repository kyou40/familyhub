import { t } from '@/i18n';

/** The app's error shape (spec I.1), produced from any platform error. */
export type AppError = {
  code: string;
  message: string;
  reason?: string;
  fields?: Record<string, string>;
  status: number;
};

const STATUS: Record<string, number> = {
  validation_error: 400,
  unauthenticated: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  invite_invalid: 409,
  rate_limited: 429,
  ai_unavailable: 503,
  offline: 0,
};

function has(key: string): boolean {
  return t(key) !== key;
}

export function messageFor(code: string, reason?: string): string {
  if (reason && has(`errors.${code}.${reason}`)) return t(`errors.${code}.${reason}`);
  if (has(`errors.${code}.default`)) return t(`errors.${code}.default`);
  return t('errors.internal_error.default');
}

export function makeError(
  code: string,
  reason?: string,
  fields?: Record<string, string>,
): AppError {
  const e: AppError = { code, status: STATUS[code] ?? 500, message: messageFor(code, reason) };
  if (reason) e.reason = reason;
  if (fields) e.fields = fields;
  return e;
}

type Loose = Record<string, unknown>;

export function isAppError(e: unknown): e is AppError {
  if (typeof e !== 'object' || e === null) return false;
  const o = e as Loose;
  return (
    typeof o.code === 'string' && typeof o.status === 'number' && typeof o.message === 'string'
  );
}

export function toAppError(e: unknown): AppError {
  if (isAppError(e)) return e;

  if (e instanceof TypeError && /fetch|network/i.test(e.message)) return makeError('offline');

  if (typeof e === 'object' && e !== null) {
    const o = e as Loose;

    // Edge Function body: { error: { code, message, reason, fields } }
    const body = o.error as Loose | undefined;
    if (body && typeof body === 'object' && typeof body.code === 'string') {
      return makeError(
        body.code,
        (body.reason as string | null) ?? undefined,
        (body.fields as Record<string, string> | null) ?? undefined,
      );
    }

    // PostgREST and Postgres errors
    if (typeof o.code === 'string') {
      const msg = typeof o.message === 'string' ? o.message : '';
      if (o.code === 'P0001') {
        const [code, reason] = msg.split(':', 2);
        return makeError(code || 'internal_error', reason || undefined);
      }
      if (['23514', '23502', '22P02', '22001', '23503', '22023'].includes(o.code)) {
        return makeError('validation_error');
      }
      if (o.code === '23505') return makeError('conflict');
      if (o.code === '42501') return makeError('forbidden');
      if (o.code === 'PGRST301' || o.code === 'PGRST303') return makeError('unauthenticated');
    }

    // Supabase Auth errors
    if (o.name === 'AuthApiError' || o.name === 'AuthRetryableFetchError' || o.__isAuthError) {
      if (o.status === 429) return makeError('rate_limited');
      if (o.status === 0) return makeError('offline');
      if (typeof o.message === 'string' && /invalid login credentials/i.test(o.message)) {
        return makeError('unauthenticated', 'invalid_credentials');
      }
      if (o.status === 401) return makeError('unauthenticated');
    }
  }

  return makeError('internal_error');
}
