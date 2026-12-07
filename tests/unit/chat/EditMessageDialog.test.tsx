import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { EditMessageDialog } from '@/features/chat/EditMessageDialog';

// DEC-56: the edit box starts with the words as sent; Save sends the new words.
const msg = {
  id: 'm1', family_id: 'f', kind: 'message' as const, body: 'Add reminder exercise...', author_id: 'mum',
  pinned: false, pinned_at: null, created_at: '2026-12-07T13:16:00Z', deleted_at: null, reply_to_id: null,
};

describe('EditMessageDialog (DEC-56)', () => {
  it('starts with the words as sent and saves the new ones', async () => {
    const onSave = vi.fn();
    render(<EditMessageDialog message={msg} busy={false} onSave={onSave} onClose={vi.fn()} />);
    const box = screen.getByRole('textbox', { name: 'Message' });
    expect(box).toHaveValue('Add reminder exercise...');
    expect(box).toHaveFocus();
    await userEvent.clear(box);
    await userEvent.type(box, 'Add reminder me daily exercise');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledWith('Add reminder me daily exercise');
  });

  it('Save waits for a change, and for words', async () => {
    render(<EditMessageDialog message={msg} busy={false} onSave={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    await userEvent.clear(screen.getByRole('textbox', { name: 'Message' }));
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('Cancel closes without saving', async () => {
    const onSave = vi.fn();
    const onClose = vi.fn();
    render(<EditMessageDialog message={msg} busy={false} onSave={onSave} onClose={onClose} />);
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
  });
});
