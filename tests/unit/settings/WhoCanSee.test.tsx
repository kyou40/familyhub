import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@/i18n';
import { ToastProvider } from '@/components/feedback/Toaster';

const rpc = vi.fn();
vi.mock('@/lib/rpc', () => ({ rpc: (...a: unknown[]) => rpc(...a), unwrap: (r: { data: unknown }) => r.data }));
vi.mock('@/lib/supabase', () => ({ supabase: {} }));
vi.mock('@/features/auth/SessionContext', () => ({
  useMe: () => ({ id: 'me', timeZone: 'Asia/Kuala_Lumpur', medNoticeAckAt: 'x' }),
}));
vi.mock('@/features/family/api', () => ({
  useMembers: () => ({ data: [{ user_id: 'me', display_name: 'Mum' }, { user_id: 'dad', display_name: 'Dad' }] }),
}));
const base = { family_id: 'f1', created_by: 'me', for_user_id: 'me', note: '', category: 'other', starts_at: '2026-12-02T00:00:00Z', time_zone: 'Asia/Kuala_Lumpur', repeat_rule: null, end_date: null, visibility_locked: false, alert_scope: 'none', alert_user_id: null, created_at: '', updated_at: '' };
vi.mock('@/features/reminders/api', async (orig) => ({
  ...(await orig<typeof import('@/features/reminders/api')>()),
  useReminders: () => ({
    data: [
      { ...base, id: 'r1', title: 'Vitamins', visibility: 'everyone' },
      { ...base, id: 'r2', title: 'Dentist', visibility: 'everyone' },
      { ...base, id: 'r3', title: 'For someone else', for_user_id: 'dad', visibility: 'everyone' },
    ],
  }),
}));
vi.mock('@/features/location/api', () => ({
  useMyViewers: () => ({ data: [{ owner_id: 'me', viewer_id: 'dad' }] }),
  setLocationViewers: vi.fn(),
}));

import { WhoCanSeePage } from '@/features/settings/WhoCanSeePage';

describe('Who can see my data (D.9)', () => {
  it('lists my shared reminders and my location viewers, and switches one to Only us', async () => {
    rpc.mockResolvedValue({});
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <MemoryRouter>
            <WhoCanSeePage />
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>,
    );
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    fireEvent.click(within(rows[0]!).getByRole('button', { name: 'Switch to Only us' }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('set_reminder_visibility', { p_id: 'r1', p_visibility: 'private' }));
  });
});
