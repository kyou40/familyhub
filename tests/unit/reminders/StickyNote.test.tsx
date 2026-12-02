import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { StickyNote } from '@/features/reminders/StickyNote';
import type { ReminderItem } from '@/features/reminders/selectors';

const item: ReminderItem = {
  reminderId: 'r1',
  logId: 'l1',
  title: 'Take vitamins',
  category: 'medication',
  forUserId: 'me',
  at: '2026-12-02T01:00:00Z',
  status: 'due',
  late: false,
  actedBy: null,
  actedAt: null,
  visibility: 'private',
};

const renderNote = (over: Partial<ReminderItem> = {}, act = vi.fn(), onTear = vi.fn()) => {
  render(
    <ul>
      <StickyNote
        item={{ ...item, ...over }}
        meId="me"
        timeZone="Asia/Kuala_Lumpur"
        names={{ me: 'Mum', dad: 'Dad' }}
        act={act}
        busy={null}
        onTear={onTear}
      />
    </ul>,
  );
  return { act, onTear };
};

describe('StickyNote (DEC-21)', () => {
  it('ticks the note as Taken for a medication reminder', async () => {
    const { act } = renderNote();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Taken: Take vitamins' }));
    expect(act).toHaveBeenCalledWith(expect.objectContaining({ logId: 'l1' }), 'done');
  });

  it('shows a ticked, struck-through note once done, and it cannot be unticked', () => {
    renderNote({ status: 'done', actedAt: '2026-12-02T01:05:00Z' });
    const box = screen.getByRole('checkbox', { name: 'Taken: Take vitamins' });
    expect(box).toBeChecked();
    expect(box).toBeDisabled();
  });

  it('has no tick box on someone else\'s note that is not done', () => {
    renderNote({ forUserId: 'dad' });
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.getByText(/for Dad/)).toBeInTheDocument();
  });

  it('tears off with the button too, not only by swiping', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { onTear } = renderNote();
      await userEvent.click(screen.getByRole('button', { name: 'Tear off Take vitamins' }));
      await vi.advanceTimersByTimeAsync(300);
      expect(onTear).toHaveBeenCalledWith(expect.objectContaining({ reminderId: 'r1' }));
    } finally {
      vi.useRealTimers();
    }
  });
});
