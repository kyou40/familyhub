import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { rpc, unwrap } from '@/lib/rpc';

// The Family database (DEC-25). The list holds titles only; the details are encrypted in
// the database and come back one item at a time through vault_reveal. They are kept in
// the page's own state while shown, never in the query cache.

export const VAULT_KINDS = ['ic', 'passport', 'bank', 'login', 'other'] as const;
export type VaultKind = (typeof VAULT_KINDS)[number];
export type VaultVisibility = 'private' | 'family';
export type VaultField = 'name' | 'number' | 'issuer' | 'expiry' | 'website' | 'username' | 'password' | 'notes';
export type VaultFields = Partial<Record<VaultField, string>>;

/** The fields each kind asks for, in order. */
export const KIND_FIELDS: Record<VaultKind, VaultField[]> = {
  ic: ['name', 'number', 'notes'],
  passport: ['name', 'number', 'issuer', 'expiry', 'notes'],
  bank: ['issuer', 'name', 'number', 'notes'],
  login: ['website', 'username', 'password', 'notes'],
  other: ['notes'],
};

/** Shown as dots until the member asks to see them. */
export const SECRET_FIELDS: ReadonlySet<VaultField> = new Set(['number', 'password']);

export type VaultItem = {
  id: string;
  family_id: string;
  owner_id: string;
  kind: VaultKind;
  title: string;
  visibility: VaultVisibility;
  last_opened_by: string | null;
  last_opened_at: string | null;
  created_at: string;
  updated_at: string;
};

// The encrypted column cannot be selected; list the readable ones.
const COLUMNS = 'id,family_id,owner_id,kind,title,visibility,last_opened_by,last_opened_at,created_at,updated_at';

export function useVaultItems() {
  return useQuery({
    queryKey: ['family_vault_items'],
    queryFn: async () =>
      unwrap(await supabase.from('family_vault_items').select(COLUMNS).order('title')) as VaultItem[],
  });
}

/** Only the fields this kind uses, trimmed; empty ones are left out. */
export function fieldsFor(kind: VaultKind, values: VaultFields): VaultFields {
  const out: VaultFields = {};
  for (const f of KIND_FIELDS[kind]) {
    const v = values[f]?.trim();
    if (v) out[f] = v;
  }
  return out;
}

export const saveVaultItem = (a: {
  id: string | null;
  kind: VaultKind;
  title: string;
  visibility: VaultVisibility;
  fields: VaultFields;
}) =>
  rpc<string>('vault_save', {
    p_id: a.id,
    p_kind: a.kind,
    p_title: a.title.trim(),
    p_visibility: a.visibility,
    p_fields: fieldsFor(a.kind, a.fields),
  });

export const revealVaultItem = (id: string) => rpc<VaultFields>('vault_reveal', { p_id: id });
export const deleteVaultItem = (id: string) => rpc<void>('vault_delete', { p_id: id });
