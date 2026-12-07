import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { Composer } from '@/features/chat/Composer';
import { UnsentPhotos } from '@/features/chat/unsent';
import { makeError } from '@/lib/errors';

describe('Composer (FR-023)', () => {
  it('Enter sends and clears; Shift+Enter adds a new line', async () => {
    const onSend = vi.fn().mockResolvedValue(undefined);
    render(<Composer onSend={onSend} />);
    const box = screen.getByRole('textbox', { name: /message/i });
    await userEvent.type(box, 'line one{Shift>}{Enter}{/Shift}line two');
    expect(box).toHaveValue('line one\nline two');
    await userEvent.type(box, '{Enter}');
    expect(onSend).toHaveBeenCalledWith('line one\nline two', []);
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
    expect(onSend).toHaveBeenLastCalledWith('hello', []);
    expect(box).toHaveValue('');
  });

  it('photos, their caption and mentions come back when they could not be sent (review I5)', async () => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => `blob:${Math.random()}`), revokeObjectURL: vi.fn() }));
    const a = new File(['a'], 'a.jpg', { type: 'image/jpeg' });
    const b = new File(['b'], 'b.jpg', { type: 'image/jpeg' });
    const onSend = vi.fn().mockRejectedValueOnce(new UnsentPhotos([a, b], 'Party @Dad Tan', makeError('offline')));
    const { container } = render(<Composer onSend={onSend} members={[{ id: 'd', name: 'Dad Tan' }]} />);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    await userEvent.upload(input, [a, b]);
    const box = screen.getByRole('textbox', { name: /message/i });
    await userEvent.type(box, 'Party @Dad');
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard('{Enter}');
    expect(onSend).toHaveBeenCalledWith('Party @Dad Tan', ['d'], [a, b]);
    expect(await screen.findByRole('alert')).toHaveTextContent('You are offline');
    expect(box).toHaveValue('Party @Dad Tan');
    expect(within(screen.getByRole('list', { name: /photos and videos to send/i })).getAllByRole('listitem')).toHaveLength(2);
    onSend.mockResolvedValueOnce(undefined);
    await userEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(onSend).toHaveBeenLastCalledWith('Party @Dad Tan', ['d'], [a, b]);
    vi.unstubAllGlobals();
  });

  it('a photo from the album (Reply in chat) waits in the tray with the box ready to type (DEC-47)', async () => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => `blob:${Math.random()}`), revokeObjectURL: vi.fn() }));
    const { stageChatPhotos } = await import('@/features/chat/stagedPhotos');
    const a = new File(['a'], 'a.jpg', { type: 'image/jpeg' });
    stageChatPhotos([a]);
    const onSend = vi.fn().mockResolvedValue(undefined);
    render(<Composer onSend={onSend} />);
    expect(within(screen.getByRole('list', { name: /photos and videos to send/i })).getAllByRole('listitem')).toHaveLength(1);
    const box = screen.getByRole('textbox', { name: /message|caption/i });
    expect(box).toHaveFocus();
    await userEvent.type(box, 'Remember this?{Enter}');
    expect(onSend).toHaveBeenCalledWith('Remember this?', [], [a]);
    vi.unstubAllGlobals();
  });

  it('typing @ offers members; Enter picks one and the message is sent with the mention (DEC-22)', async () => {
    const onSend = vi.fn().mockResolvedValue(undefined);
    render(
      <Composer
        onSend={onSend}
        members={[
          { id: 'd', name: 'Dad Tan' },
          { id: 'g', name: 'Grandma' },
        ]}
      />,
    );
    const box = screen.getByRole('textbox', { name: /message/i });
    await userEvent.type(box, '@da');
    expect(screen.getByRole('listbox', { name: 'Mention a family member' })).toBeInTheDocument();
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['DTDad Tan']);
    await userEvent.keyboard('{Enter}');
    await new Promise((r) => requestAnimationFrame(r));
    expect(box).toHaveValue('@Dad Tan ');
    expect(screen.queryByRole('listbox')).toBeNull();
    await userEvent.type(box, 'where are you?{Enter}');
    expect(onSend).toHaveBeenCalledWith('@Dad Tan where are you?', ['d']);
  });

  it('Escape closes the list and an e-mail address is not a mention', async () => {
    render(<Composer onSend={vi.fn()} members={[{ id: 'd', name: 'Dad Tan' }]} />);
    const box = screen.getByRole('textbox', { name: /message/i });
    await userEvent.type(box, '@');
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
    await userEvent.clear(box);
    await userEvent.type(box, 'me@d');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('does not send a blank message', async () => {
    const onSend = vi.fn();
    render(<Composer onSend={onSend} />);
    await userEvent.type(screen.getByRole('textbox', { name: /message/i }), '   {Enter}');
    expect(onSend).not.toHaveBeenCalled();
  });
});
