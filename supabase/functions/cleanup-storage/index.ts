// POST /functions/v1/cleanup-storage, header x-cron-secret. pg_cron calls it every 10
// minutes while storage_removals has rows (review M7): it removes the photo folders of
// Family database items that are gone, through the Storage API.
import { adminClient, env } from '../_shared/admin.ts';
import { corsHeaders, errorResponse, json, safeEqual } from '../_shared/http.ts';
import { MAX_ATTEMPTS, runRemovals, type Removal, type StorageLike } from '../_shared/storageCleanup.ts';

declare const Deno: { serve: (h: (r: Request) => Promise<Response>) => void };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (!safeEqual(req.headers.get('x-cron-secret') ?? '', env('CRON_SECRET'))) {
    return errorResponse(401, 'unauthenticated', 'Not allowed.');
  }
  const db = adminClient();
  const { data: rows, error } = await db
    .from('storage_removals')
    .select('id, bucket, prefix, attempts')
    .lt('attempts', MAX_ATTEMPTS)
    .order('id')
    .limit(25);
  if (error) return errorResponse(500, 'internal', 'Could not read the queue.');

  const storage: StorageLike = {
    async list(bucket, prefix) {
      const { data, error: e } = await db.storage.from(bucket).list(prefix, { limit: 1000 });
      if (e) throw e;
      return (data ?? []).filter((f) => f.id !== null).map((f) => `${prefix}/${f.name}`);
    },
    async remove(bucket, paths) {
      const { error: e } = await db.storage.from(bucket).remove(paths);
      if (e) throw e;
    },
  };
  const { done, retry } = await runRemovals((rows ?? []) as Removal[], storage);
  if (done.length) await db.from('storage_removals').delete().in('id', done);
  for (const id of retry) {
    const attempts = ((rows ?? []) as Removal[]).find((r) => r.id === id)!.attempts + 1;
    await db.from('storage_removals').update({ attempts }).eq('id', id);
  }
  return json(200, { removed: done.length, retry: retry.length });
});
