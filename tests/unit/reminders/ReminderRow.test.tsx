import { render, screen } from '@testing-library/react';
import '@/i18n';
import { ReminderRowView } from '@/features/reminders/RemindersPanel';
import type { ReminderItem } from '@/features/reminders/selectors';

vi.mock('@/lib/supabase', () => ({ supabase: {} }));

const item: ReminderItem = {
  reminderId: 'r1',
  logId: 'l1',
  title: 'Buy milk',
  category: 'other',
  forUserId: 'kid',
  at: '2026-12-01T02:00:00Z',
  status: 'done',
  late: false,
  actedBy: 'kid',
  actedAt: '2026-12-01T02:42:00Z',
  visibility: 'everyone',
};

describe('ReminderRowView (TS-10)', () => {
  it('says who ticked it and when', () => {
    render(
      <ul>
        <ReminderRowView item={item} meId="mum" timeZone="Asia/Kuala_Lumpur" names={{ kid: 'Kid' }} act={vi.fn()} busy={null} />
      </ul>,
    );
    expect(screen.getByText(/Done by Kid, 10:42/)).toBeInTheDocument();
  });
});
