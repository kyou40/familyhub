import { renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useTick } from '@/features/reminders/RemindersPanel';
import { actOnOccurrence, actOnOccurrenceAt } from '@/features/reminders/api';
import type { ReminderItem } from '@/features/reminders/selectors';

vi.mock('@/lib/supabase', () => ({ supabase: {} }));
vi.mock('@/lib/rpc', () => ({ rpc: vi.fn() }));
vi.mock('@/features/auth/SessionContext', () => ({ useMe: () => ({ id: 'me', timeZone: 'Asia/Kuala_Lumpur' }) }));
vi.mock('@/features/family/api', () => ({ useMembers: () => ({ data: [] }) }));
vi.mock('@/components/feedback/Toaster', () => ({ useToast: () => ({ error: vi.fn() }) }));
vi.mock('@/features/reminders/api', () => ({
  useReminders: () => ({ data: [], isLoading: false }),
  useReminderLogs: () => ({ data: [], isLoading: false }),
  actOnOccurrence: vi.fn().mockResolvedValue({}),
  actOnOccurrenceAt: vi.fn().mockResolvedValue({}),
}));

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);
const item: ReminderItem = {
  reminderId: 'r1',
  logId: null,
  title: 'Take vitamins',
  category: 'medication',
  forUserId: 'me',
  at: '2026-12-07T12:00:00.000Z',
  status: 'upcoming',
  late: false,
  actedBy: null,
  actedAt: null,
  visibility: 'everyone',
};

describe('useTick (DEC-39)', () => {
  it('records Done for an occurrence the Scheduler has not logged yet, so the family sees it', async () => {
    const { result } = renderHook(() => useTick(), { wrapper });
    await expect(result.current.act(item, 'done')).resolves.toBe(true);
    expect(actOnOccurrenceAt).toHaveBeenCalledWith('r1', '2026-12-07T12:00:00.000Z', 'done');
    expect(actOnOccurrence).not.toHaveBeenCalled();
  });

  it('uses the log when there is one', async () => {
    const { result } = renderHook(() => useTick(), { wrapper });
    await expect(result.current.act({ ...item, logId: 'l1', status: 'due' }, 'done')).resolves.toBe(true);
    expect(actOnOccurrence).toHaveBeenCalledWith('l1', 'done');
  });
});
