import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CollapsibleHeader } from '@/components/ui/collapsible';
import { useRememberedOpen } from '@/components/ui/useRememberedOpen';

// The saved places list folds away under its heading (DEC-43) and remembers the choice.
function Demo({ storageKey = 'fh.test.open', initial = true }: { storageKey?: string; initial?: boolean }) {
  const [open, setOpen] = useRememberedOpen(storageKey, initial);
  return (
    <div>
      <CollapsibleHeader open={open} onToggle={() => setOpen(!open)} controls="body" count={3}>
        Saved places
      </CollapsibleHeader>
      {open ? <ul id="body"><li>Home</li></ul> : null}
    </div>
  );
}

describe('CollapsibleHeader (DEC-43)', () => {
  beforeEach(() => localStorage.clear());

  it('folds and unfolds the section, saying whether it is open', async () => {
    render(<Demo />);
    const button = screen.getByRole('button', { name: /Saved places/ });
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(button).toHaveAttribute('aria-controls', 'body');
    expect(button).toHaveTextContent('3');
    expect(screen.getByText('Home')).toBeInTheDocument();
    await userEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Home')).toBeNull();
    await userEvent.click(button);
    expect(screen.getByText('Home')).toBeInTheDocument();
  });

  it('remembers the choice on this device', async () => {
    const { unmount } = render(<Demo />);
    await userEvent.click(screen.getByRole('button', { name: /Saved places/ }));
    unmount();
    render(<Demo />);
    expect(screen.getByRole('button', { name: /Saved places/ })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Home')).toBeNull();
  });

  it('starts as asked when nothing is remembered', () => {
    render(<Demo initial={false} />);
    expect(screen.getByRole('button', { name: /Saved places/ })).toHaveAttribute('aria-expanded', 'false');
  });
});
