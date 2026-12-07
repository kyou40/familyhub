import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { MessageBubble, type BubbleMessage } from '@/features/chat/MessageBubble';

const message: BubbleMessage = {
  id: 'm1',
  family_id: 'f',
  kind: 'message',
  body: 'Dinner at 7?',
  author_id: 'dad',
  pinned: false,
  pinned_at: null,
  created_at: '2026-12-02T10:00:00Z',
  deleted_at: null,
  reply_to_id: null,
};

const renderBubble = (props: Partial<Parameters<typeof MessageBubble>[0]> = {}) =>
  render(
    <ul>
      <MessageBubble
        message={message}
        author={{ name: 'Dad', color: 'sky' }}
        mine={false}
        timeZone="Asia/Kuala_Lumpur"
        actions={{
          onReply: vi.fn(),
          onCopy: vi.fn(),
          onPinToggle: vi.fn(),
          onTranslate: vi.fn(),
          onStar: vi.fn(),
          onReact: vi.fn(),
        }}
        {...props}
      />
    </ul>,
  );

describe('MessageBubble (DEC-21)', () => {
  it('opens the menu from the hover button with the actions in order, and no Delete on others', async () => {
    renderBubble();
    await userEvent.click(screen.getByRole('button', { name: 'Message options for Dad' }));
    const items = screen.getAllByRole('menuitem').map((i) => i.getAttribute('aria-label') ?? i.textContent);
    expect(items.slice(0, 5)).toEqual(['Reply', 'Copy', 'Pin', 'Translate', 'Star']);
    expect(items).toContain('React with 👍');
    expect(screen.queryByRole('menuitem', { name: 'Delete' })).toBeNull();
  });

  it('offers Delete on my own message and reports the reaction chosen', async () => {
    const onReact = vi.fn();
    const onDelete = vi.fn();
    renderBubble({ mine: true, author: { name: 'Mum', color: 'rose' }, actions: { onReact, onDelete } });
    await userEvent.click(screen.getByRole('button', { name: 'Message options for Mum' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'React with ❤️' }));
    expect(onReact).toHaveBeenCalledWith('❤️');
    await userEvent.click(screen.getByRole('button', { name: 'Message options for Mum' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    expect(onDelete).toHaveBeenCalled();
  });

  it('opens the same menu with a long press on a phone', () => {
    vi.useFakeTimers();
    try {
      renderBubble();
      const text = screen.getByText('Dinner at 7?');
      fireEvent.pointerDown(text, { pointerType: 'touch', clientX: 10, clientY: 10 });
      act(() => {
        vi.advanceTimersByTime(500);
      });
      expect(screen.getByRole('menuitem', { name: 'Reply' })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('a short tap or a scroll does not open the menu', () => {
    vi.useFakeTimers();
    try {
      renderBubble();
      const text = screen.getByText('Dinner at 7?');
      fireEvent.pointerDown(text, { pointerType: 'touch', clientX: 10, clientY: 10 });
      fireEvent.pointerMove(text, { pointerType: 'touch', clientX: 10, clientY: 60 });
      act(() => {
        vi.advanceTimersByTime(500);
      });
      expect(screen.queryByRole('menuitem', { name: 'Reply' })).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows the time and the ticks on my messages', () => {
    const { rerender } = renderBubble({ mine: true, tick: 'sending' });
    expect(screen.getByRole('img', { name: 'Sending' })).toBeInTheDocument();
    rerender(
      <ul>
        <MessageBubble message={message} author={{ name: 'Mum', color: 'rose' }} mine timeZone="Asia/Kuala_Lumpur" tick="seen" />
      </ul>,
    );
    expect(screen.getByRole('img', { name: 'Seen by everyone' })).toBeInTheDocument();
    expect(screen.getByText('6:00 PM')).toBeInTheDocument();
  });

  it('a message still sending has no menu', () => {
    renderBubble({ mine: true, message: { ...message, pending: true }, tick: 'sending' });
    expect(screen.queryByRole('button', { name: /message options/i })).toBeNull();
  });
});

describe('a deleted message (DEC-53)', () => {
  const gone = { ...message, body: null, deleted_at: '2026-12-02T10:05:00Z' };
  it('names who deleted it', () => {
    renderBubble({ message: gone, deletedBy: 'Mum' });
    expect(screen.getByText('Message deleted by Mum')).toBeInTheDocument();
  });
  it('says only Message deleted when it is not known who did', () => {
    renderBubble({ message: gone });
    expect(screen.getByText('Message deleted')).toBeInTheDocument();
  });
});

describe('editing a message (DEC-56)', () => {
  it('offers Edit when the message can be edited', async () => {
    const onEdit = vi.fn();
    renderBubble({ mine: true, author: { name: 'Mum', color: 'rose' }, actions: { onEdit } });
    await userEvent.click(screen.getByRole('button', { name: 'Message options for Mum' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
    expect(onEdit).toHaveBeenCalled();
  });
  it('shows that a message was edited', () => {
    renderBubble({ message: { ...message, edited_at: '2026-12-02T10:03:00Z' } });
    expect(screen.getByText('edited')).toBeInTheDocument();
  });
  it('an unedited message says nothing about it', () => {
    renderBubble();
    expect(screen.queryByText('edited')).toBeNull();
  });
});
