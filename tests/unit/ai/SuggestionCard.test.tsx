import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@/i18n';
import { ToastProvider } from '@/components/feedback/Toaster';

const rpc = vi.fn();
const onAddReminder = vi.fn();
const createEvent = vi.fn();
let hideAiCards = false;
vi.mock('@/lib/rpc', () => ({ rpc: (...a: unknown[]) => rpc(...a) }));
vi.mock('@/features/calendar/api', () => ({
  createEvent: (...a: unknown[]) => createEvent(...a),
  deleteEvent: vi.fn(),
}));
vi.mock('@/features/auth/SessionContext', () => ({
  useMe: () => ({ id: 'dad', timeZone: 'Asia/Kuala_Lumpur', hideAiCards }),
}));
vi.mock('@/features/family/api', () => ({
  useMembers: () => ({ data: [{ user_id: 'mum', display_name: 'Mum' }, { user_id: 'dad', display_name: 'Dad' }] }),
}));

import { SuggestionCard, type SuggestionRow } from '@/features/ai/SuggestionCard';

const base: SuggestionRow = {
  id: 's1',
  family_id: 'f1',
  source_message_id: 'm1',
  kind: 'event',
  title: 'Dinner',
  details: { date: '2026-12-06', time: null, person: null },
  status: 'open',
  acted_by: null,
  acted_at: null,
  created_at: '2026-12-04T10:00:00Z',
};

function show(s: Partial<SuggestionRow>, messageDeleted = false) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <SuggestionCard
          suggestion={{ ...base, ...s }}
          messageDeleted={messageDeleted}
          onEditEvent={vi.fn()}
          onAddReminder={onAddReminder}
        />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  rpc.mockReset();
  onAddReminder.mockReset();
  createEvent.mockReset().mockResolvedValue({ id: 'e1' });
  hideAiCards = false;
});

describe('SuggestionCard (FR-070 to FR-072)', () => {
  it('an open event card asks the server and shows the preview; Add saves it with the card id', async () => {
    rpc.mockResolvedValue({ preview: { id: 's1', title: 'Dinner', date: '2026-12-06', time: null } });
    show({});
    expect(screen.getByText('Add to calendar: Dinner, Sunday 6 December, all day, everyone')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add to calendar' }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('accept_suggestion', { p_id: 's1', p_action: 'event' }));
    expect(await screen.findByText('Check this before adding')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(createEvent).toHaveBeenCalledTimes(1));
    expect(createEvent.mock.calls[0]![2]).toBe('s1');
  });

  it('an accepted card says who acted and has no buttons', () => {
    show({ status: 'accepted', acted_by: 'mum', acted_at: '2026-12-04T10:01:00Z' });
    expect(screen.getByText('Added to calendar by Mum')).toBeInTheDocument();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  // DEC-51: a dismissed card leaves the chat for everyone; nothing is left under the message.
  it('shows nothing for a dismissed card', () => {
    show({ status: 'dismissed', acted_by: 'mum' });
    expect(screen.queryByText(/Dismissed/)).toBeNull();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('a reminder card without a time asks the member to choose one', () => {
    show({ kind: 'reminder', title: 'Buy milk', details: { date: null, time: null, person: null } });
    expect(screen.getByText('Buy milk (time to choose)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add reminder' })).toBeInTheDocument();
  });

  it('Add reminder opens the reminder form filled in from the card (FR-052)', async () => {
    rpc.mockResolvedValue({ form: { title: 'Buy milk', category: 'other', for_user_id: 'dad', starts_at: null, suggestion_id: 's1' } });
    show({ kind: 'reminder', title: 'Buy milk', details: { date: null, time: null, person: null } });
    fireEvent.click(screen.getByRole('button', { name: 'Add reminder' }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('accept_suggestion', { p_id: 's1', p_action: 'reminder' }));
    expect(onAddReminder).toHaveBeenCalledWith(expect.objectContaining({ title: 'Buy milk', for_user_id: 'dad' }), 's1');
  });

  it('dismiss calls the server', async () => {
    rpc.mockResolvedValue(null);
    show({});
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('dismiss_suggestion', { p_id: 's1' }));
  });

  it('when the message was deleted the buttons are disabled', () => {
    show({}, true);
    expect(screen.getByText('Message deleted')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add to calendar' })).toBeDisabled();
  });

  it('renders nothing when the member hides AI cards', () => {
    hideAiCards = true;
    show({});
    expect(screen.queryByRole('region', { name: 'AI suggestion' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Add to calendar/)).not.toBeInTheDocument();
  });
});
