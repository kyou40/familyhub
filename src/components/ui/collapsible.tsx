import { type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

/** A heading that folds the section below it; the section has the id in `controls`. */
export function CollapsibleHeader({
  open,
  onToggle,
  controls,
  count,
  children,
  className,
}: {
  open: boolean;
  onToggle: () => void;
  controls: string;
  count?: number;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      onClick={onToggle}
      className={cn(
        'flex min-h-touch w-full items-center gap-2 rounded-md text-left text-lg font-semibold hover:bg-black/5',
        className,
      )}
    >
      <ChevronDown
        className={cn('h-5 w-5 shrink-0 transition-transform', open ? '' : '-rotate-90')}
        aria-hidden
      />
      <span>{children}</span>
      {count !== undefined ? (
        <span className="text-base font-normal text-muted">({count})</span>
      ) : null}
    </button>
  );
}
