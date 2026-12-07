import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * A section whose heading folds it open or closed (DEC-62). The choice is remembered on
 * this device under `fh.open.<storageKey>`.
 */
export function CollapsibleSection({
  id,
  title,
  storageKey,
  defaultOpen,
  level = 2,
  headingClassName,
  children,
}: {
  id: string;
  title: string;
  storageKey: string;
  defaultOpen: boolean;
  level?: 2 | 3;
  headingClassName?: string;
  children: ReactNode;
}) {
  const key = `fh.open.${storageKey}`;
  const [open, setOpen] = useState(() => {
    const saved = localStorage.getItem(key);
    return saved === null ? defaultOpen : saved === '1';
  });
  const toggle = () =>
    setOpen((o) => {
      localStorage.setItem(key, o ? '0' : '1');
      return !o;
    });
  const Heading = level === 2 ? 'h2' : 'h3';

  return (
    <section aria-labelledby={`${id}-heading`} className="flex flex-col gap-2">
      <Heading id={`${id}-heading`} className={headingClassName}>
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-controls={id}
          className="flex min-h-touch w-full items-center gap-2 text-left"
        >
          <span className="flex-1">{title}</span>
          <ChevronDown className={cn('h-5 w-5 shrink-0 transition-transform', open && 'rotate-180')} aria-hidden />
        </button>
      </Heading>
      {open ? <div id={id}>{children}</div> : null}
    </section>
  );
}
