import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@/i18n';

vi.mock('@/features/family/api', () => ({
  useFamily: () => ({
    data: { id: 'f1', name: 'Tan family', avatar_kind: 'color', avatar_value: 'sky' },
  }),
}));
vi.mock('@/features/auth/SessionContext', () => ({
  useMe: () => ({ id: 'u1', displayName: 'Mum', avatarColor: 'rose', isDemo: false }),
}));
vi.mock('@/features/chat/useUnread', () => ({ useUnreadCount: () => 3 }));
// Location sharing has its own data; this test is about navigation.
vi.mock('@/features/location/LocationSharer', () => ({ LocationSharer: () => null }));
vi.mock('@/features/location/useAmSharing', () => ({ useAmSharing: () => false }));

import { AppShell } from '@/components/layout/AppShell';

function renderShell() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/calendar']}>
        <AppShell>
          <p>page</p>
        </AppShell>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('AppShell (F.2)', () => {
  it('has a phone tab bar with Home, Dashboard, Calendar, Location and More', () => {
    renderShell();
    const tabs = screen.getByRole('navigation', { name: 'Main (phone)' });
    for (const name of [/home/i, /dashboard/i, /calendar/i, /location/i]) {
      expect(within(tabs).getByRole('link', { name })).toBeInTheDocument();
    }
    expect(within(tabs).getByRole('button', { name: /more/i })).toBeInTheDocument();
  });

  it('has a sidebar with Dashboard, Calendar, Location, Album and Family database, and no Settings or Profile (DEC-28)', () => {
    renderShell();
    const side = screen.getByRole('navigation', { name: 'Main' });
    for (const name of [/dashboard/i, /calendar/i, /location/i, /album/i, /family database/i]) {
      expect(within(side).getByRole('link', { name })).toBeInTheDocument();
    }
    for (const name of [/settings/i, /profile/i]) {
      expect(within(side).queryByRole('link', { name })).not.toBeInTheDocument();
    }
  });

  it('links the family picture to the family settings and marks the active page (DEC-28)', () => {
    renderShell();
    const family = screen.getByRole('link', { name: /tan family: family settings/i });
    expect(family).toHaveAttribute('href', '/family');
    const side = screen.getByRole('navigation', { name: 'Main' });
    expect(within(side).getByRole('link', { name: /calendar/i })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('shows the unread count on Home', () => {
    renderShell();
    const tabs = screen.getByRole('navigation', { name: 'Main (phone)' });
    expect(within(tabs).getByRole('link', { name: /home.*3 unread/i })).toBeInTheDocument();
  });
});
