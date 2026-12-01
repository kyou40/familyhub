import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { invokeFunction, unwrap } from '@/lib/rpc';
import type { SuggestionRow } from './SuggestionCard';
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

/** The family's AI cards, newest first; members read them through RLS (FR-070). */
export function useSuggestions() {
  return useQuery({
    queryKey: ['ai_suggestions'],
    queryFn: async () =>
      unwrap(
        await supabase.from('ai_suggestions').select('*').order('created_at', { ascending: false }).limit(200),
      ) as SuggestionRow[],
  });
}
