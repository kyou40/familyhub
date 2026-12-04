import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { RemindersStrip } from '@/features/reminders/RemindersStrip';

vi.mock('@/lib/supabase', () => ({ supabase: { from: () => ({ select: () => Promise.resolve({ data: [] }) }) } }));
const wrap = (ui: ReactNode) => <QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>;

vi.mock('@/features/auth/SessionContext', () => ({ useMe: () => ({ id: 'me', timeZone: 'Asia/Kuala_Lumpur' }) }));
vi.mock('@/features/reminders/RemindersPanel', () => ({
  usePanelData: () => ({ panel: { today: [], upcoming: [], family: [] } }),
  useTick: () => ({ act: vi.fn() }),
  useFirstNames: () => ({}),
}));

describe('RemindersStrip (DEC-26)', () => {
  beforeEach(() => localStorage.clear());
  it('folds away and remembers it', async () => {
    const { unmount } = render(wrap(<RemindersStrip />));
    const toggle = screen.getByRole('button', { name: /Reminders/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(/Nothing for today/)).not.toBeVisible();
    unmount();
    render(wrap(<RemindersStrip />));
    expect(screen.getByRole('button', { name: /Reminders/ })).toHaveAttribute('aria-expanded', 'false');
  });
});
