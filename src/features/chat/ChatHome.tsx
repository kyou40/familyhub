import { useCallback } from 'react';
import { HomePage } from './HomePage';
import { PinnedBanner } from './PinnedBanner';
import { useMessages, usePinned } from './api';
import { usePinning } from './usePinning';

/** Home: the chat plus the pinned banner. Later tasks add cards and the reminders panel. */
export function ChatHome() {
  const pinned = usePinned();
  const messages = useMessages();
  const { toggle, dialog } = usePinning(pinned.data ?? []);

  // Scroll to a pinned message, loading older pages until it is on screen (FR-028).
  const jump = useCallback(
    async (id: string) => {
      for (let i = 0; i < 20; i++) {
        const el = document.getElementById(`msg-${id}`);
        if (el) {
          el.scrollIntoView({ block: 'center', behavior: 'smooth' });
          el.classList.add('ring-4', 'ring-accent');
          window.setTimeout(() => el.classList.remove('ring-4', 'ring-accent'), 2000);
          return;
        }
        if (!messages.hasNextPage) return;
        await messages.fetchNextPage();
        await new Promise((r) => requestAnimationFrame(() => r(null)));
      }
    },
    [messages],
  );

  return (
    <>
      <HomePage
        banner={<PinnedBanner pinned={pinned.data ?? []} onJump={(id) => void jump(id)} />}
        onPinToggle={(m) => void toggle(m)}
      />
      {dialog}
    </>
  );
}
