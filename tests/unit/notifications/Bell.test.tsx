import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@/i18n';

let state = { items: [] as unknown[], unreadCount: 0 };
const markRead = vi.fn();
vi.mock('@/features/notifications/api', () => ({
  useNotifications: () => state,
  markRead: (id: string) => markRead(id),
  markAllRead: vi.fn(),
}));
vi.mock('@/features/auth/SessionContext', () => ({ useMe: () => ({ id: 'me', timeZone: 'Asia/Kuala_Lumpur' }) }));

import { Bell } from '@/features/notifications/Bell';
import { NotificationsPage } from '@/features/notifications/NotificationsPage';

function Where() {
  const l = useLocation();
  return <p>at {l.pathname + l.search}</p>;
}

const wrap = (ui: React.ReactNode, path = '/') =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/notifications" element={ui} />
          <Route path="*" element={<>{ui}<Where /></>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

describe('Bell (FR-090)', () => {
  it('caps the count at 99+ and updates when the data changes', () => {
    state = { items: [], unreadCount: 120 };
    const { rerender } = wrap(<Bell />);
    expect(screen.getByText('99+')).toBeInTheDocument();
    state = { items: [], unreadCount: 3 };
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <Bell />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByText('3')).toBeInTheDocument();
  });
  it('shows no badge with nothing unread', () => {
    state = { items: [], unreadCount: 0 };
    wrap(<Bell />);
    expect(screen.getByRole('link', { name: 'Notifications' })).toBeInTheDocument();
  });
});

describe('NotificationsPage (FR-089, FR-090)', () => {
  it('clicking an item marks it read and opens its target', async () => {
    markRead.mockResolvedValue(undefined);
    state = {
      unreadCount: 1,
      items: [{ id: 'n1', type: 'event_reminder', title: 'Dinner', body: 'Starts at 7:00 PM', target_url: '/calendar?event=e1', created_at: '2026-12-01T10:00:00Z', read_at: null }],
    };
    wrap(<NotificationsPage />, '/notifications');
    fireEvent.click(screen.getByRole('button', { name: /Dinner/ }));
    await waitFor(() => expect(markRead).toHaveBeenCalledWith('n1'));
    expect(await screen.findByText('at /calendar?event=e1')).toBeInTheDocument();
  });
});
