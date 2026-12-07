// Resolves the signed-in caller for user-facing Edge Functions: a verified member
// of a family. Returns a Response to send back when the caller is not allowed.
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, userClient } from './admin.ts';
import { errorResponse } from './http.ts';
import { memberLabels } from './names.ts';
import { zoneOr } from './tz.ts';

export type Caller = {
  userId: string;
  familyId: string;
  timeZone: string;
  aiEventsWithoutAsking: boolean;
  /** Acts as the caller, so row-level security and auth.uid() apply. */
  db: SupabaseClient;
  admin: SupabaseClient;
};

export async function resolveCaller(req: Request): Promise<Caller | Response> {
  const authorization = req.headers.get('authorization') ?? '';
  if (!authorization.toLowerCase().startsWith('bearer ')) {
    return errorResponse(401, 'unauthenticated', 'Please log in again.');
  }
  const db = userClient(authorization);
  const { data, error } = await db.auth.getUser(authorization.slice(7));
  if (error || !data.user) return errorResponse(401, 'unauthenticated', 'Please log in again.');
  if (!data.user.email_confirmed_at) {
    return errorResponse(403, 'forbidden', 'Confirm your email address first.', 'unverified');
  }
  const admin = adminClient();
  const [profile, member] = await Promise.all([
    admin.from('profiles').select('time_zone, ai_events_without_asking').eq('id', data.user.id).maybeSingle(),
    admin.from('family_members').select('family_id').eq('user_id', data.user.id).maybeSingle(),
  ]);
  if (!member.data) return errorResponse(403, 'forbidden', 'Join a family first.', 'not_member');
  return {
    userId: data.user.id,
    familyId: member.data.family_id as string,
    timeZone: (profile.data?.time_zone as string | undefined) ?? 'Asia/Kuala_Lumpur',
    aiEventsWithoutAsking: Boolean(profile.data?.ai_events_without_asking),
    db,
    admin,
  };
}

/** The time zone of the member the AI is working for (review M2). */
export async function timeZoneOf(admin: SupabaseClient, userId: string | null): Promise<string> {
  if (!userId) return zoneOr(null);
  const { data } = await admin.from('profiles').select('time_zone').eq('id', userId).maybeSingle();
  return zoneOr((data?.time_zone as string | undefined) ?? null);
}

/** Each member's label (their first name, or full name when shared, review M5) → user id, and the reverse. */
export async function memberNames(admin: SupabaseClient, familyId: string) {
  // family_member_list filters by auth.uid(), so the service client reads the tables.
  const { data: rows } = await admin.from('family_members').select('user_id').eq('family_id', familyId);
  const ids = ((rows ?? []) as { user_id: string }[]).map((r) => r.user_id);
  const { data } = ids.length
    ? await admin.from('profiles').select('id, display_name').in('id', ids)
    : { data: [] };
  const byId = memberLabels((data ?? []) as { id: string; display_name: string }[]);
  const byName: Record<string, string> = {};
  for (const [id, label] of Object.entries(byId)) byName[label] = id;
  return { byName, byId };
}
