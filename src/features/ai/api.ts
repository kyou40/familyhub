import { invokeFunction } from '@/lib/rpc';
import type { DraftEvent } from '@shared/ai/schemas';
import type { EventRow } from '@/features/calendar/expand';

export type QuickAddResult =
  | { status: 'unclear'; question: string }
  | { status: 'preview'; events: DraftEvent[]; summaries: string[]; similar: boolean[] }
  | { status: 'saved'; events: EventRow[]; summaries: string[] };

/** Calendar quick-add (FR-061): the server asks the AI and validates its reply. */
export function quickAdd(text: string): Promise<QuickAddResult> {
  return invokeFunction<QuickAddResult>('quick-add', { text });
}
