import { supabase } from '@/lib/supabase';
import { toAppError } from '@/lib/errors';

/** Call a database function; throws an AppError. */
export async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args ?? {});
  if (error) throw toAppError(error);
  return data as T;
}

/** Call an Edge Function; throws an AppError built from the I.1 error body. */
export async function invokeFunction<T>(name: string, body: unknown): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, {
    body: body as Record<string, unknown>,
  });
  if (error) {
    const ctx = (error as { context?: unknown }).context;
    if (ctx instanceof Response) {
      try {
        throw toAppError(await ctx.clone().json());
      } catch (e) {
        throw toAppError(e);
      }
    }
    throw toAppError(error);
  }
  return data as T;
}

/** Unwrap a PostgREST query result; throws an AppError. */
export function unwrap<T>(result: { data: T | null; error: unknown }): T {
  if (result.error) throw toAppError(result.error);
  return result.data as T;
}
