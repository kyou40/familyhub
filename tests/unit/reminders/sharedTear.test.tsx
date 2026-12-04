import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useTornNotes } from '@/features/reminders/StickyNote';
import type { ReminderItem } from '@/features/reminders/selectors';

const rpc = vi.fn().mockResolvedValue(undefined);
let rows: { reminder_id: string; occurrence_at: string }[] = [];
vi.mock('@/lib/rpc', () => ({ rpc: (...a: unknown[]) => rpc(...a) }));
vi.mock('@/lib/supabase', () => ({
  supabase: { from: () => ({ select: () => Promise.resolve({ data: rows }) }) },
}));

const base: ReminderItem = {
  reminderId: 'r1', logId: null, title: 'Bins out', category: 'other', forUserId: 'mum',
  at: '2026-12-05T12:00:00.000Z', status: 'upcoming', late: false, actedBy: null, actedAt: null, visibility: 'everyone',
};
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);

describe('shared tear-off (DEC-31)', () => {
  beforeEach(() => {
    localStorage.clear();
    rpc.mockClear();
    rows = [];
  });

  it('hides a note another member tore off, whatever the time format', async () => {
    rows = [{ reminder_id: 'r1', occurrence_at: '2026-12-05T12:00:00+00:00' }];
    const { result } = renderHook(() => useTornNotes(), { wrapper });
    await waitFor(() => expect(result.current.visible([base])).toEqual([]));
  });

  it('tearing off a note everyone sees tells the family; a private one stays on this device', () => {
    const { result } = renderHook(() => useTornNotes(), { wrapper });
    act(() => result.current.tear(base));
    expect(rpc).toHaveBeenCalledWith('tear_off_reminder', { p_reminder: 'r1', p_at: base.at });
    act(() => result.current.tear({ ...base, reminderId: 'r2', visibility: 'private' }));
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(result.current.visible([base, { ...base, reminderId: 'r2' }])).toEqual([]);
  });
});
