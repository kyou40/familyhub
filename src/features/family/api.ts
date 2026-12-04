import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { rpc, unwrap } from '@/lib/rpc';
import type { AvatarColor, Theme } from '@shared/limits';

export type Family = {
  id: string;
  name: string;
  avatar_kind: 'color' | 'emoji';
  avatar_value: string;
  ai_suggestions_enabled: boolean;
  /** The family's colour theme (DEC-30). */
  theme: Theme;
  created_at: string;
};

export type Member = {
  family_id: string;
  user_id: string;
  display_name: string;
  avatar_color: AvatarColor;
  joined_at: string;
};

export type Invite = {
  id: string;
  code: string;
  expires_at: string;
  created_by: string | null;
  used_at: string | null;
  revoked_at: string | null;
};

export type InvitePreview = {
  family_name: string;
  avatar_kind: 'color' | 'emoji';
  avatar_value: string;
  inviter_name: string;
  status: 'valid' | 'expired' | 'used' | 'revoked';
};

export function useFamily(enabled = true) {
  return useQuery({
    queryKey: ['families'],
    enabled,
    queryFn: async () =>
      unwrap(await supabase.from('families').select('*').maybeSingle()) as Family | null,
  });
}

export function useMembers(enabled = true) {
  return useQuery({
    queryKey: ['family_members'],
    enabled,
    queryFn: async () =>
      unwrap(await supabase.from('family_member_list').select('*').order('joined_at')) as Member[],
  });
}

/** The caller's own active invites (FR-014). */
export function useMyInvites(userId: string) {
  return useQuery({
    queryKey: ['invites', userId],
    queryFn: async () =>
      unwrap(
        await supabase
          .from('invites')
          .select('*')
          .eq('created_by', userId)
          .is('used_at', null)
          .is('revoked_at', null)
          .gt('expires_at', new Date().toISOString())
          .order('created_at', { ascending: false }),
      ) as Invite[],
  });
}

export function createFamily(name: string, avatarKind: 'color' | 'emoji', avatarValue: string) {
  return rpc<Family>('create_family', {
    p_name: name,
    p_avatar_kind: avatarKind,
    p_avatar_value: avatarValue,
  });
}

export async function createInvite(): Promise<{ id: string; code: string; expires_at: string }> {
  const rows = await rpc<{ id: string; code: string; expires_at: string }[]>('create_invite');
  const row = rows[0];
  if (!row) throw new Error('create_invite returned no row');
  return row;
}

export function revokeInvite(id: string) {
  return rpc<void>('revoke_invite', { p_id: id });
}

export async function previewInvite(code: string): Promise<InvitePreview | null> {
  const rows = await rpc<InvitePreview[]>('preview_invite', { p_code: code });
  return rows[0] ?? null;
}

export function acceptInvite(code: string) {
  return rpc<Family>('accept_invite', { p_code: code });
}

export function leaveFamily() {
  return rpc<void>('leave_family');
}

export function updateFamily(
  patch: Partial<Pick<Family, 'name' | 'avatar_kind' | 'avatar_value' | 'ai_suggestions_enabled' | 'theme'>>,
  id: string,
) {
  return supabase
    .from('families')
    .update(patch)
    .eq('id', id)
    .select()
    .single()
    .then(unwrap) as Promise<Family>;
}

export function joinLink(code: string): string {
  return `${window.location.origin}${import.meta.env.BASE_URL}join/${code}`;
}
