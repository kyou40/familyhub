// POST /functions/v1/find-device {device_id} — Find my device (DEC-29).
// A family member asks one of the family's findable devices to ring. The request is
// stored (so the device's open app sees it too) and a push goes to that device at once,
// not on the next Scheduler minute. At most 6 requests per member per 10 minutes.
import { z } from 'zod';
import { adminClient, env } from '../_shared/admin.ts';
import { resolveCaller } from '../_shared/caller.ts';
import { corsHeaders, errorResponse, json } from '../_shared/http.ts';
import { pushConfigured, sendWebPush } from '../_deno/push.ts';

declare const Deno: { env: { get(name: string): string | undefined }; serve: (h: (r: Request) => Promise<Response>) => void };

const Body = z.object({ device_id: z.string().uuid() });
const PER_10_MIN = 6;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return errorResponse(405, 'validation_error', 'Use POST.');
  const caller = await resolveCaller(req);
  if (caller instanceof Response) return caller;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return errorResponse(400, 'validation_error', 'device_id is required.');
  const admin = adminClient();

  const { data: device } = await admin
    .from('push_subscriptions')
    .select('id, user_id, endpoint, p256dh, auth, label, findable')
    .eq('id', parsed.data.device_id)
    .maybeSingle();
  const { data: owner } = device
    ? await admin.from('family_members').select('family_id').eq('user_id', device.user_id).maybeSingle()
    : { data: null };
  if (!device || !device.findable || owner?.family_id !== caller.familyId) {
    return errorResponse(404, 'not_found', 'That device cannot be found any more.');
  }

  const since = new Date(Date.now() - 10 * 60_000).toISOString();
  const { count } = await admin
    .from('device_finds')
    .select('id', { count: 'exact', head: true })
    .eq('requested_by', caller.userId)
    .gte('created_at', since);
  if ((count ?? 0) >= PER_10_MIN) {
    return errorResponse(429, 'rate_limited', 'You have asked several times. Wait a few minutes and try again.', 'find_device');
  }

  const { data: find, error } = await admin
    .from('device_finds')
    .insert({ family_id: caller.familyId, device_id: device.id, owner_id: device.user_id, requested_by: caller.userId })
    .select('*')
    .single();
  if (error || !find) {
    console.error('find-device: insert failed', error?.message);
    return errorResponse(500, 'internal_error', 'Something went wrong on our side. Please try again.');
  }

  const { data: asker } = await admin.from('profiles').select('display_name').eq('id', caller.userId).maybeSingle();
  const who = (asker?.display_name as string | undefined)?.split(/\s+/)[0] ?? 'Someone';
  let pushed = false;
  if (pushConfigured((n) => Deno.env.get(n))) {
    const r = await sendWebPush(
      { id: device.id, endpoint: device.endpoint, p256dh: device.p256dh, auth: device.auth },
      {
        title: 'Find my device',
        body: `${who} is looking for this ${device.label || 'device'}. Tap to make it ring.`,
        url: `/?find=${find.id}`,
        tag: `find-${find.id}`,
        kind: 'find_device',
        find_id: find.id,
      },
      { keysJson: env('VAPID_KEYS_JSON'), subject: env('VAPID_SUBJECT') },
    );
    pushed = r.ok;
    if (!r.ok && r.gone) await admin.from('push_subscriptions').delete().eq('id', device.id);
  }
  return json(200, { find, pushed });
});
