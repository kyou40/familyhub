import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@/i18n';
import { makeError } from '@/lib/errors';
import type { ChatMessage } from '@/features/chat/api';

const rpcMock = vi.fn();
vi.mock('@/lib/rpc', () => ({
  rpc: (...args: unknown[]) => rpcMock(...args),
  unwrap: (r: { data: unknown }) => r.data,
}));

import { PinnedBanner } from '@/features/chat/PinnedBanner';
import { usePinning } from '@/features/chat/usePinning';

const msg = (id: string, body: string, pinned = true): ChatMessage => ({
  id,
  family_id: 'f',
  kind: 'message',
  body,
  author_id: 'u',
  pinned,
  pinned_at: pinned ? '2026-12-01T00:00:00Z' : null,
  created_at: '2026-12-01T00:00:00Z',
  deleted_at: null,
  reply_to_id: null,
});
const pinned = [
  msg('a', 'Dinner Sunday 7 PM\nat home'),
  msg('b', 'Gate code 1234'),
  msg('c', 'Bins on Tuesday'),
];

function Harness({ target }: { target: ChatMessage }) {
  const { toggle, dialog } = usePinning(pinned);
  return (
    <>
      <button onClick={() => void toggle(target)}>pin it</button>
      {dialog}
    </>
  );
}

const wrap = (ui: React.ReactNode) =>
  render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

describe('Pinned messages (FR-027, FR-028)', () => {
  beforeEach(() => rpcMock.mockReset());

  it('shows the first line of each pinned message and jumps on tap', async () => {
    const onJump = vi.fn();
    wrap(<PinnedBanner pinned={pinned} onJump={onJump} />);
    expect(screen.getByRole('button', { name: /dinner sunday 7 pm/i })).toBeInTheDocument();
    expect(screen.queryByText(/at home/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /gate code/i }));
    expect(onJump).toHaveBeenCalledWith('b');
  });

  it('a fourth pin asks which pinned message to unpin', async () => {
    rpcMock.mockRejectedValueOnce(makeError('conflict', 'pin_limit')).mockResolvedValueOnce({});
    wrap(<Harness target={msg('d', 'New rule', false)} />);
    await userEvent.click(screen.getByRole('button', { name: 'pin it' }));
    expect(rpcMock).toHaveBeenCalledWith('set_pin', {
      p_id: 'd',
      p_pinned: true,
      p_unpin_id: null,
    });
    const radios = await screen.findAllByRole('radio');
    expect(radios).toHaveLength(3);
    await userEvent.click(screen.getByRole('radio', { name: /gate code 1234/i }));
    await userEvent.click(screen.getByRole('button', { name: /unpin and pin/i }));
    expect(rpcMock).toHaveBeenLastCalledWith('set_pin', {
      p_id: 'd',
      p_pinned: true,
      p_unpin_id: 'b',
    });
  });
});

describe('PinnedBanner height', () => {
  it('keeps each pinned line short (one compact row, still easy to tap)', () => {
    render(<PinnedBanner pinned={[msg('a', 'Dun take my cats')]} onJump={() => undefined} />);
    const row = screen.getByRole('button', { name: /Dun take my cats/ });
    expect(row).toHaveClass('min-h-8');
    expect(row).not.toHaveClass('min-h-touch');
    expect(row.closest('section')).toHaveClass('py-1');
  });
});
