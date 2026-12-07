import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { RemindersPanel } from '@/features/reminders/RemindersPanel';
import type { ReminderRow } from '@/features/reminders/selectors';

// Reminders are saved to the minute.
const inTwoDays = new Date(Math.floor((Date.now() + 2 * 86_400_000) / 60_000) * 60_000).toISOString();
const row = (r: Partial<ReminderRow>): ReminderRow => ({
  id: 'r1',
  family_id: 'f1',
  created_by: 'me',
  for_user_id: 'me',
  title: 'Reminder',
  note: '',
  category: 'other',
  starts_at: inTwoDays,
  time_zone: 'Asia/Kuala_Lumpur',
  repeat_rule: null,
  end_date: null,
  visibility: 'private',
  visibility_locked: false,
  alert_scope: 'none',
  alert_user_id: null,
  created_at: '2026-11-30T00:00:00Z',
  updated_at: '2026-11-30T00:00:00Z',
  ...r,
});
const reminders = [
  row({ id: 'mine', title: 'Dentist in two days' }),
  row({ id: 'gran', title: 'Gran physio', for_user_id: 'gran', created_by: 'gran', visibility: 'everyone' }),
];

vi.mock('@/lib/supabase', () => ({ supabase: { from: () => ({ select: () => Promise.resolve({ data: [] }) }) } }));
vi.mock('@/lib/rpc', () => ({ rpc: vi.fn().mockResolvedValue(undefined) }));
vi.mock('@/features/auth/SessionContext', () => ({ useMe: () => ({ id: 'me', timeZone: 'Asia/Kuala_Lumpur' }) }));
vi.mock('@/features/family/api', () => ({ useMembers: () => ({ data: [] }) }));
vi.mock('@/components/feedback/Toaster', () => ({ useToast: () => ({ error: vi.fn() }) }));
vi.mock('@/features/reminders/api', () => ({
  useReminders: () => ({ data: reminders, isLoading: false }),
  useReminderLogs: () => ({ data: [], isLoading: false }),
  actOnOccurrence: vi.fn(),
}));
const wrap = (ui: ReactNode) => <QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>;

describe("Home's Reminders panel", () => {
  beforeEach(() => localStorage.clear());

  it('shows Today and Family, and my next 7 days folded away with a count (DEC-62)', async () => {
    render(wrap(<RemindersPanel />));
    expect(screen.getByRole('heading', { name: 'Today' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Family' })).toBeInTheDocument();
    expect(screen.getByText('Gran physio')).toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: /next 7 days \(1\)/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Dentist in two days')).not.toBeInTheDocument();
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Dentist in two days')).toBeInTheDocument();
  });

  it('remembers an opened Next 7 days on this device', () => {
    localStorage.setItem('fh.open.homeNext7', '1');
    render(wrap(<RemindersPanel />));
    expect(screen.getByText('Dentist in two days')).toBeInTheDocument();
  });
});
