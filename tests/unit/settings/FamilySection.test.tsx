import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@/i18n';
import { ToastProvider } from '@/components/feedback/Toaster';

const leaveFamily = vi.fn();
vi.mock('@/features/family/api', () => ({
  useFamily: () => ({ data: { id: 'f1', name: 'Tan family', avatar_kind: 'color', avatar_value: 'sky' } }),
  useMembers: () => ({
    data: [
      { user_id: 'mum', display_name: 'Mum', avatar_color: 'rose', joined_at: '2026-12-01T00:00:00Z' },
      { user_id: 'dad', display_name: 'Dad', avatar_color: 'sky', joined_at: '2026-12-01T00:00:00Z' },
    ],
  }),
  leaveFamily: () => leaveFamily(),
  updateFamily: vi.fn(),
}));
vi.mock('@/features/family/InvitesPanel', () => ({ InvitesPanel: () => null }));
vi.mock('@/features/auth/SessionContext', () => ({
  useMe: () => ({ id: 'mum', timeZone: 'Asia/Kuala_Lumpur' }),
}));

import { FamilySection } from '@/features/settings/sections/Family';

describe('FamilySection: leaving the family', () => {
  it('goes to Welcome, where the member can create or join a family', async () => {
    leaveFamily.mockResolvedValue(undefined);
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <MemoryRouter initialEntries={['/settings']}>
            <Routes>
              <Route path="/settings" element={<FamilySection />} />
              <Route path="/welcome" element={<p>Welcome page</p>} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Leave family' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Leave' }));
    await waitFor(() => expect(leaveFamily).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Welcome page')).toBeInTheDocument();
  });
});
