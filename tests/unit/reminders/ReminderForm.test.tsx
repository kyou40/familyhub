import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@/i18n';
import { ToastProvider } from '@/components/feedback/Toaster';

const createReminder = vi.fn();
let medNoticeAckAt: string | null = null;
vi.mock('@/features/reminders/api', () => ({
  createReminder: (...a: unknown[]) => createReminder(...a),
  updateReminder: vi.fn(),
  setReminderVisibility: vi.fn(),
}));
vi.mock('@/features/profile/api', () => ({ updateMe: vi.fn().mockResolvedValue(undefined) }));
vi.mock('@/features/auth/SessionContext', () => ({
  useMe: () => ({ id: 'me', timeZone: 'Asia/Kuala_Lumpur', medNoticeAckAt }),
}));
vi.mock('@/features/family/api', () => ({
  useMembers: () => ({
    data: [
      { user_id: 'me', display_name: 'Mum' },
      { user_id: 'dad', display_name: 'Dad' },
    ],
  }),
}));

import { ReminderForm } from '@/features/reminders/ReminderForm';

function show(props: Partial<Parameters<typeof ReminderForm>[0]> = {}) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <ReminderForm reminder={null} onSaved={vi.fn()} {...props} />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  createReminder.mockReset().mockResolvedValue({ id: 'r1' });
  medNoticeAckAt = null;
});

describe('ReminderForm (FR-034 to FR-047)', () => {
  it('has no Category field (DEC-25)', () => {
    show();
    expect(screen.queryByLabelText('Category')).not.toBeInTheDocument();
  });

  it('defaults the alert to the setter for someone else (FR-037)', () => {
    show();
    fireEvent.change(screen.getByLabelText('For'), { target: { value: 'dad' } });
    expect(screen.getByLabelText('Alert if missed')).toHaveValue('member');
  });

  it('offers an Everyone alert only when everyone can see the reminder (review I4)', () => {
    show();
    const alert = screen.getByLabelText('Alert if missed');
    const options = () => Array.from((alert as HTMLSelectElement).options).map((o) => o.value);
    fireEvent.change(screen.getByLabelText('Who can see it'), { target: { value: 'everyone' } });
    expect(alert).toHaveValue('everyone');
    fireEvent.change(alert, { target: { value: 'everyone' } });
    fireEvent.change(screen.getByLabelText('For'), { target: { value: 'dad' } });
    fireEvent.change(screen.getByLabelText('Who can see it'), { target: { value: 'private' } });
    expect(options()).not.toContain('everyone');
    expect(alert).toHaveValue('member');
  });

  it('saves a pre-filled AI reminder with the card id (FR-052)', async () => {
    show({ initial: { title: 'Buy milk', date: '2026-12-02', time: '18:00' }, suggestionId: 's1' });
    fireEvent.click(screen.getByRole('button', { name: 'Save reminder' }));
    await waitFor(() => expect(createReminder).toHaveBeenCalledTimes(1));
    const [payload, suggestionId] = createReminder.mock.calls[0]!;
    expect(payload).toMatchObject({ title: 'Buy milk', starts_at: '2026-12-02T10:00:00.000Z', for_user_id: 'me', repeat_rule: null });
    expect(suggestionId).toBe('s1');
  });

  describe('a new reminder never starts at night (DEC-65)', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-12-08T02:54:00+08:00'));
    });
    afterEach(() => vi.useRealTimers());

    it('Add reminder after midnight starts at 9 AM, not 3 AM', () => {
      show();
      expect(screen.getByLabelText(/^Date/)).toHaveValue('2026-12-08');
      expect(screen.getByLabelText(/^Time/)).toHaveValue('09:00');
    });
    it('an AI card with a day but no time starts at 9 AM that day', () => {
      show({ initial: { title: 'Buy orange', date: '2026-12-09' }, suggestionId: 's1' });
      expect(screen.getByLabelText(/^Date/)).toHaveValue('2026-12-09');
      expect(screen.getByLabelText(/^Time/)).toHaveValue('09:00');
    });
    it('keeps a time the card gives', () => {
      show({ initial: { title: 'Pill', date: '2026-12-09', time: '07:30' }, suggestionId: 's1' });
      expect(screen.getByLabelText(/^Time/)).toHaveValue('07:30');
    });
  });
});
