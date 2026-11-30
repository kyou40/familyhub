import type { ReactNode } from 'react';

/** Explains what belongs here and offers the primary action (E.8). */
export function EmptyState({ message, action }: { message: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border-2 border-dashed border-border p-6 text-center text-muted">
      <p>{message}</p>
      {action}
    </div>
  );
}
