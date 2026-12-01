import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@/i18n';
import { ToastProvider } from '@/components/feedback/Toaster';

vi.mock('@/features/auth/SessionContext', () => ({
  useAuth: () => ({ me: { id: 'me', familyId: null } }),
  useMe: () => ({ id: 'me', familyId: null, timeZone: 'Asia/Kuala_Lumpur', textSize: 'normal', isDemo: false, email: 'me@example.com' }),
}));
vi.mock('@/features/settings/sections/Account', () => ({ AccountSection: () => null }));
vi.mock('@/features/settings/sections/Appearance', () => ({ AppearanceSection: () => null }));

import { SettingsPage } from '@/features/settings/SettingsPage';

describe('Settings without a family (C.1)', () => {
  it('offers the way to create or join a family', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <MemoryRouter>
            <SettingsPage />
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>,
    );
    expect(screen.getByRole('link', { name: 'Create or join a family' })).toHaveAttribute('href', '/welcome');
  });
});
