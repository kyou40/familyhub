import { describe, expect, it, vi } from 'vitest';

const calls: string[] = [];
vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { signOut: vi.fn(async () => void calls.push('signOut')) } },
}));
vi.mock('@/lib/rpc', () => ({
  rpc: vi.fn(async (fn: string) => void calls.push(fn)),
  invokeFunction: vi.fn(),
}));

import { signOut } from '@/features/auth/api';

describe('signOut (FR-083)', () => {
  it('stops location sharing before logging out', async () => {
    await signOut();
    expect(calls).toEqual(['stop_location_share', 'signOut']);
  });
});
