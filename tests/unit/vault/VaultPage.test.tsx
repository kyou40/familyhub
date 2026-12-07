import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import '@/i18n';

vi.mock('@/lib/supabase', () => ({ supabase: {} }));
const me = { id: 'u1', familyId: 'f1', isDemo: true };
vi.mock('@/features/auth/SessionContext', () => ({ useMe: () => me }));
vi.mock('@/features/family/api', () => ({ useMembers: () => ({ data: [] }) }));
vi.mock('@/features/vault/api', async (orig) => ({
  ...(await orig<typeof import('@/features/vault/api')>()),
  useVaultItems: () => ({ data: [], isLoading: false }),
}));

import { VaultPage } from '@/features/vault/VaultPage';

function wrap() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <VaultPage />
    </QueryClientProvider>,
  );
}

// DEC-58: the demo family can try the Family database, with a warning that anyone can see it.
describe('Family database in the demo family', () => {
  it('lets a demo member add items', () => {
    wrap();
    expect(screen.getByRole('button', { name: /add item/i })).toBeInTheDocument();
  });

  it('warns that anyone can see it and it is wiped every night', () => {
    wrap();
    expect(screen.getByText(/anyone.*can see/i)).toBeInTheDocument();
    expect(screen.getByText(/every night/i)).toBeInTheDocument();
    expect(screen.getByText(/real details/i)).toBeInTheDocument();
  });

  it('shows no demo warning in a real family', () => {
    me.isDemo = false;
    wrap();
    expect(screen.queryByText(/every night/i)).not.toBeInTheDocument();
    me.isDemo = true;
  });
});
