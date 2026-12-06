import { render } from '@testing-library/react';
import { useRef } from 'react';
import { useStickToBottom } from '@/features/chat/useStickToBottom';

// jsdom has no layout: a fake ResizeObserver stands in for photos and videos loading.
let onResize: () => void = () => {};
class FakeResizeObserver {
  constructor(cb: () => void) {
    onResize = cb;
  }
  observe() {}
  disconnect() {}
}

function Harness({ onBottom, expose }: { onBottom: () => void; expose: (s: { current: boolean }, el: HTMLDivElement) => void }) {
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLOListElement>(null);
  const stuck = useStickToBottom(scroller, content, onBottom);
  return (
    <div ref={(el) => { (scroller as { current: HTMLDivElement | null }).current = el; if (el) expose(stuck, el); }}>
      <ol ref={content} />
    </div>
  );
}

describe('useStickToBottom (DEC-34)', () => {
  beforeEach(() => vi.stubGlobal('ResizeObserver', FakeResizeObserver));
  afterEach(() => vi.unstubAllGlobals());

  it('stays at the newest message while photos and videos above it load', () => {
    const onBottom = vi.fn();
    let el!: HTMLDivElement;
    render(<Harness onBottom={onBottom} expose={(_s, e) => (el = e)} />);
    Object.defineProperty(el, 'scrollHeight', { configurable: true, value: 1800 });
    onResize();
    expect(el.scrollTop).toBe(1800);
    expect(onBottom).toHaveBeenCalledTimes(1);
  });

  it('leaves the reader alone once they scroll up', () => {
    const onBottom = vi.fn();
    let el!: HTMLDivElement;
    let stuck!: { current: boolean };
    render(<Harness onBottom={onBottom} expose={(s, e) => ((stuck = s), (el = e))} />);
    stuck.current = false;
    el.scrollTop = 200;
    Object.defineProperty(el, 'scrollHeight', { configurable: true, value: 2400 });
    onResize();
    expect(el.scrollTop).toBe(200);
    expect(onBottom).not.toHaveBeenCalled();
  });
});
