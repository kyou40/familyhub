// Creates the v0 demo family once per environment (plan Task 29, spec H.5).
//   SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… DEMO_PASSWORD=… npx tsx scripts/create-demo-users.ts
// Keys come from the shell and are never written to the repository. Safe to run again:
// existing accounts are reused and the family is reset to the seed.
import { createClient } from '@supabase/supabase-js';
import { DEMO_MEMBERS } from '../src/features/auth/demoMembers';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const password = process.env.DEMO_PASSWORD;
if (!url || !key || !password) {
  console.error('Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and DEMO_PASSWORD in the shell.');
  process.exit(2);
}
const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const NAMES: Record<string, string> = { mum: 'Mum', dad: 'Dad', kid: 'Kid' };

async function userId(email: string, name: string): Promise<string> {
  const { data: list, error: listError } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (listError) throw listError;
  const existing = list.users.find((u) => u.email === email);
  if (existing) return existing.id;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { is_demo: true },
    user_metadata: { display_name: name, consent: true },
  });
  if (error) throw error;
  return data.user.id;
}

const ids: string[] = [];
for (const m of DEMO_MEMBERS) ids.push(await userId(m.email, NAMES[m.key]!));
const [mum, dad, kid] = ids as [string, string, string];

const check = (e: { message: string } | null, what: string) => {
  if (e) throw new Error(`${what}: ${e.message}`);
};
check((await admin.from('profiles').update({ is_demo: true }).in('id', ids)).error, 'profiles');

// One family, joined in order Mum, Dad, Kid (the reset assigns roles by joining order).
const { data: member } = await admin.from('family_members').select('family_id').eq('user_id', mum).maybeSingle();
let familyId = member?.family_id as string | undefined;
if (!familyId) {
  const { data: fam, error } = await admin
    .from('families')
    .insert({ name: 'Demo family', avatar_kind: 'emoji', avatar_value: '🏡', created_by: mum })
    .select('id')
    .single();
  check(error, 'family');
  familyId = fam!.id as string;
  const t0 = Date.now();
  for (const [i, user_id] of [mum, dad, kid].entries()) {
    const joined_at = new Date(t0 + i * 1000).toISOString();
    check((await admin.from('family_members').insert({ family_id: familyId, user_id, joined_at })).error, 'member');
  }
}

check(
  (await admin.from('demo_accounts').upsert(DEMO_MEMBERS.map((m, i) => ({ user_id: ids[i], email: m.email })))).error,
  'demo_accounts',
);
check((await admin.rpc('reset_demo_family')).error, 'reset_demo_family');
console.log(`Demo family ready: ${DEMO_MEMBERS.map((m) => m.email).join(', ')}`);
console.log('Remember the Vault secret demo_password (same value) for the hourly credential reset.');
