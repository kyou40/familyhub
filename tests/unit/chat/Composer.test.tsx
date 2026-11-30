import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { Composer } from '@/features/chat/Composer';
import { makeError } from '@/lib/errors';

describe('Composer (FR-023)', () => {
  it('Enter sends and clears; Shift+Enter adds a new line', async () => {
    const onSend = vi.fn().mockResolvedValue(undefined);
    render(<Composer onSend={onSend} />);
    const box = screen.getByRole('textbox', { name: /message/i });
    await userEvent.type(box, 'line one{Shift>}{Enter}{/Shift}line two');
    expect(box).toHaveValue('line one\nline two');
    await userEvent.type(box, '{Enter}');
    expect(onSend).toHaveBeenCalledWith('line one\nline two');
    expect(box).toHaveValue('');
  });

  it('composer keeps text when send fails', async () => {
    const onSend = vi.fn().mockRejectedValue(makeError('offline'));
    render(<Composer onSend={onSend} />);
    const box = screen.getByRole('textbox', { name: /message/i });
    await userEvent.type(box, 'hello{Enter}');
    expect(box).toHaveValue('hello');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You are offline. Your message was not sent. Retry when you are connected.',
    );
    onSend.mockResolvedValueOnce(undefined);
    await userEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(onSend).toHaveBeenLastCalledWith('hello');
    expect(box).toHaveValue('');
  });

  it('does not send a blank message', async () => {
    const onSend = vi.fn();
    render(<Composer onSend={onSend} />);
    await userEvent.type(screen.getByRole('textbox', { name: /message/i }), '   {Enter}');
    expect(onSend).not.toHaveBeenCalled();
  });
});
