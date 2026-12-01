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
  it('shows the medication notice the first time Medication is chosen (FR-047)', () => {
    show();
    expect(screen.queryByText(/reminder aid, not a medical device/i)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'medication' } });
    expect(screen.getByText(/reminder aid, not a medical device/i)).toBeInTheDocument();
  });

  it('does not repeat the medication notice once acknowledged', () => {
    medNoticeAckAt = '2026-11-30T00:00:00Z';
    show();
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'medication' } });
    expect(screen.queryByText(/reminder aid, not a medical device/i)).not.toBeInTheDocument();
  });

  it('warns before a Medication reminder is shown to everyone (FR-046)', () => {
    medNoticeAckAt = '2026-11-30T00:00:00Z';
    show();
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'medication' } });
    expect(screen.queryByText(/whole family will see/i)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Who can see it'), { target: { value: 'everyone' } });
    expect(screen.getByText(/whole family will see/i)).toBeInTheDocument();
  });

  it('defaults the alert to the setter for someone else (FR-037)', () => {
    show();
    fireEvent.change(screen.getByLabelText('For'), { target: { value: 'dad' } });
    expect(screen.getByLabelText('Alert if missed')).toHaveValue('member');
  });

  it('saves a pre-filled AI reminder with the card id (FR-052)', async () => {
    show({ initial: { title: 'Buy milk', date: '2026-12-02', time: '18:00' }, suggestionId: 's1' });
    fireEvent.click(screen.getByRole('button', { name: 'Save reminder' }));
    await waitFor(() => expect(createReminder).toHaveBeenCalledTimes(1));
    const [payload, suggestionId] = createReminder.mock.calls[0]!;
    expect(payload).toMatchObject({ title: 'Buy milk', starts_at: '2026-12-02T10:00:00.000Z', for_user_id: 'me', repeat_rule: null });
    expect(suggestionId).toBe('s1');
  });
});
