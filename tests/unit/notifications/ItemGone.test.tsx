import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@/i18n';

vi.mock('@/features/auth/SessionContext', () => ({ useMe: () => ({ id: 'me', timeZone: 'Asia/Kuala_Lumpur', textSize: 'normal' }) }));
vi.mock('@/features/calendar/api', () => ({ useEvents: () => ({ data: [], isLoading: false }) }));
vi.mock('@/features/ai/QuickAddBox', () => ({ QuickAddBox: () => null }));

import { CalendarPage } from '@/features/calendar/CalendarPage';

describe('a notification target that was deleted', () => {
  it('shows This item no longer exists.', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/calendar?event=gone']}>
          <CalendarPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByText('This item no longer exists.')).toBeInTheDocument();
  });
});
