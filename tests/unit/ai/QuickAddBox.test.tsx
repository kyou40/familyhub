import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@/i18n';
import { ToastProvider } from '@/components/feedback/Toaster';
import { makeError } from '@/lib/errors';
import type { DraftEvent } from '@shared/ai/schemas';

const quickAdd = vi.fn();
const createEvent = vi.fn();
const deleteEvent = vi.fn();
vi.mock('@/features/ai/api', () => ({ quickAdd: (t: string) => quickAdd(t) }));
vi.mock('@/features/calendar/api', () => ({
  createEvent: (...a: unknown[]) => createEvent(...a),
  deleteEvent: (id: string) => deleteEvent(id),
}));
vi.mock('@/features/auth/SessionContext', () => ({
  useMe: () => ({ id: 'u1', timeZone: 'Asia/Kuala_Lumpur' }),
}));

import { QuickAddBox } from '@/features/ai/QuickAddBox';

const dinner: DraftEvent = {
  title: 'Dinner',
  all_day: true,
  date: '2026-12-05',
  start_time: null,
  end_time: null,
  place: null,
  participants: [],
  category: 'family',
  repeat: 'none',
  reminder_minutes: null,
};
const SUMMARY = 'Dinner, Saturday 5 December, all day, everyone';

function setup() {
  const onOpenForm = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <QuickAddBox onOpenForm={onOpenForm} />
      </ToastProvider>
    </QueryClientProvider>,
  );
  const send = (text: string) => {
    fireEvent.change(screen.getByRole('textbox'), { target: { value: text } });
    fireEvent.click(screen.getByRole('button', { name: /add with ai/i }));
  };
  return { onOpenForm, send };
}

beforeEach(() => {
  quickAdd.mockReset();
  createEvent.mockReset().mockResolvedValue({ id: 'e1' });
  deleteEvent.mockReset().mockResolvedValue(undefined);
});

describe('QuickAddBox (FR-061, FR-063)', () => {
  it('quick-add falls back to form on ai_unavailable', async () => {
    quickAdd.mockRejectedValue(makeError('ai_unavailable'));
    const { onOpenForm, send } = setup();
    send('dinner next Saturday at 7 PM');
    expect(await screen.findByRole('alert')).toHaveTextContent('The assistant is not available right now.');
    expect(onOpenForm).toHaveBeenCalledWith({ title: 'dinner next Saturday at 7 PM' });
  });

  it('shows the preview in words; Cancel saves nothing and Add saves an AI event', async () => {
    quickAdd.mockResolvedValue({ status: 'preview', events: [dinner], summaries: [SUMMARY], similar: [false] });
    const { send } = setup();
    send('dinner on saturday');
    expect(await screen.findByText(SUMMARY)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText(SUMMARY)).not.toBeInTheDocument();
    expect(createEvent).not.toHaveBeenCalled();

    send('dinner on saturday');
    fireEvent.click(await screen.findByRole('button', { name: 'Add' }));
    await waitFor(() => expect(createEvent).toHaveBeenCalledTimes(1));
    const [payload, participants] = createEvent.mock.calls[0]!;
    expect(payload).toMatchObject({ title: 'Dinner', all_day: true, start_date: '2026-12-05', source: 'ai_quick_add' });
    expect(participants).toEqual([]);
  });

  it('Edit opens the event form filled in from the draft', async () => {
    quickAdd.mockResolvedValue({ status: 'preview', events: [dinner], summaries: [SUMMARY], similar: [true] });
    const { onOpenForm, send } = setup();
    send('dinner on saturday');
    expect(await screen.findByText(/similar/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(onOpenForm).toHaveBeenCalledWith(expect.objectContaining({ title: 'Dinner', all_day: true, date: '2026-12-05' }));
  });

  it('asks for clarification and adds nothing when the date is unclear', async () => {
    quickAdd.mockResolvedValue({ status: 'unclear', question: 'Which day? Try: Dinner next Saturday at 7 PM' });
    const { send } = setup();
    send('dinner sometime');
    expect(await screen.findByText('Which day? Try: Dinner next Saturday at 7 PM')).toBeInTheDocument();
    expect(createEvent).not.toHaveBeenCalled();
  });

  it('a saved result clears the box without a pop-up (DEC-25)', async () => {
    quickAdd.mockResolvedValue({ status: 'saved', events: [{ id: 'e9' }], summaries: [SUMMARY] });
    const { send } = setup();
    send('dinner on saturday');
    await waitFor(() => expect(quickAdd).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByText(new RegExp(SUMMARY))).not.toBeInTheDocument());
    expect(screen.queryByRole('button', { name: /undo/i })).not.toBeInTheDocument();
  });
});
