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

const renderNote = (over: Partial<ReminderItem> = {}, act = vi.fn().mockResolvedValue(true), onTear = vi.fn()) => {
  render(
    <ul>
      <StickyNote
        item={{ ...item, ...over }}
        meId="me"
        timeZone="Asia/Kuala_Lumpur"
        names={{ me: 'Mum', dad: 'Dad' }}
        act={act}
        onTear={onTear}
      />
    </ul>,
  );
  return { act, onTear };
};

describe('StickyNote (DEC-21)', () => {
  it('has no tick box (DEC-25)', () => {
    renderNote();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('tearing off your own due note records it as Taken', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { act, onTear } = renderNote();
      await userEvent.click(screen.getByRole('button', { name: 'Taken and tear off Take vitamins' }));
      expect(act).toHaveBeenCalledWith(expect.objectContaining({ logId: 'l1' }), 'done');
      await vi.advanceTimersByTimeAsync(300);
      expect(onTear).toHaveBeenCalledWith(expect.objectContaining({ reminderId: 'r1' }));
    } finally {
      vi.useRealTimers();
    }
  });

  it('tearing off your own note before it is due records it as Taken, with no log yet (DEC-39)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { act, onTear } = renderNote({ status: 'upcoming', logId: null });
      await userEvent.click(screen.getByRole('button', { name: 'Taken and tear off Take vitamins' }));
      expect(act).toHaveBeenCalledWith(expect.objectContaining({ reminderId: 'r1', logId: null }), 'done');
      await vi.advanceTimersByTimeAsync(300);
      expect(onTear).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("tearing off someone else's note only takes it off this panel", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { act, onTear } = renderNote({ forUserId: 'dad' });
      expect(screen.getByText(/for Dad/)).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Tear off Take vitamins' }));
      await vi.advanceTimersByTimeAsync(300);
      expect(act).not.toHaveBeenCalled();
      expect(onTear).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('a note stays when recording Done fails, for example offline (review M4)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { act, onTear } = renderNote({}, vi.fn().mockResolvedValue(false));
      await userEvent.click(screen.getByRole('button', { name: 'Taken and tear off Take vitamins' }));
      expect(act).toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(300);
      expect(onTear).not.toHaveBeenCalled();
      expect(screen.getByRole('listitem')).not.toHaveClass('opacity-0');
    } finally {
      vi.useRealTimers();
    }
  });
});
