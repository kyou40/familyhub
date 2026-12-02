import { describe, expect, it, vi } from 'vitest';
import { fieldsFor, KIND_FIELDS, SECRET_FIELDS } from '@/features/vault/api';

vi.mock('@/lib/supabase', () => ({ supabase: {} }));

describe('Family database fields (DEC-25)', () => {
  it('keeps only the fields the kind uses, trimmed, without empty ones', () => {
    expect(fieldsFor('login', { website: ' unifi.com.my ', username: 'tan', password: 'x', number: '123', notes: '  ' })).toEqual({
      website: 'unifi.com.my',
      username: 'tan',
      password: 'x',
    });
  });
  it('never offers card PINs or codes, and hides numbers and passwords by default', () => {
    const all = new Set(Object.values(KIND_FIELDS).flat());
    expect([...all].sort()).toEqual(['expiry', 'issuer', 'name', 'notes', 'number', 'password', 'username', 'website']);
    expect([...SECRET_FIELDS].sort()).toEqual(['number', 'password']);
  });
});
