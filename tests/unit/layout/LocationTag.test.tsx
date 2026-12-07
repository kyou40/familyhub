import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@/i18n';

// DEC-44: no banner while sharing; the Location tab says "Sharing" in red instead.
let sharing = false;
vi.mock('@/features/location/useAmSharing', () => ({ useAmSharing: () => sharing }));
vi.mock('@/features/location/LocationSharer', () => ({ LocationSharer: () => null }));
vi.mock('@/features/family/api', () => ({
  useFamily: () => ({ data: { id: 'f1', name: 'Tan family', avatar_kind: 'color', avatar_value: 'sky' } }),
}));
vi.mock('@/features/auth/SessionContext', () => ({
  useMe: () => ({ id: 'u1', displayName: 'Mum', avatarColor: 'rose', isDemo: false }),
  useAuth: () => ({ me: { id: 'u1', familyId: 'f1' } }),
}));
// What the location data says: I share with 4 people when `sharing` is on.
vi.mock('@/features/location/api', () => ({
  useShares: () => ({ data: sharing ? [{ user_id: 'u1' }] : [] }),
  useMyViewers: () => ({ data: sharing ? [1, 2, 3, 4] : [] }),
  stopShare: vi.fn(),
  updateLocation: vi.fn(),
}));
vi.mock('@/features/chat/useUnread', () => ({ useUnreadCount: () => 0 }));

import { AppShell } from '@/components/layout/AppShell';

const renderShell = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/']}>
        <AppShell>
          <p>page</p>
        </AppShell>
      </MemoryRouter>
    </QueryClientProvider>,
  );

describe('Location sharing in the navigation (DEC-44)', () => {
  it('marks the Location tab and sidebar link "Sharing" while I share, with no banner', () => {
    sharing = true;
    renderShell();
    for (const nav of ['Main', 'Main (phone)']) {
      const link = within(screen.getByRole('navigation', { name: nav })).getByRole('link', { name: /location/i });
      expect(link).toHaveAccessibleName('Location, sharing your location');
      const tag = within(link).getByText('Sharing');
      expect(tag).toHaveClass('bg-danger', 'text-white');
    }
    expect(screen.queryByText(/Sharing your location with/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Stop sharing' })).toBeNull();
  });

  it('shows no tag when I am not sharing', () => {
    sharing = false;
    renderShell();
    expect(screen.queryByText('Sharing')).toBeNull();
    const side = screen.getByRole('navigation', { name: 'Main' });
    expect(within(side).getByRole('link', { name: /location/i })).toHaveAccessibleName('Location');
  });
});
