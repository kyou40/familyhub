import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FormAlert, TextField } from '@/components/ui/field';
import { useToast } from '@/components/feedback/Toaster';
import { useMe } from '@/features/auth/SessionContext';
import { createEvent, deleteEvent } from '@/features/calendar/api';
import type { EventFormValues } from '@/features/calendar/schema';
import { toAppError } from '@/lib/errors';
import { LIMITS } from '@shared/limits';
import { draftToFormValues, draftToPayload } from '@shared/ai/draft';
import type { DraftEvent } from '@shared/ai/schemas';
import { quickAdd } from './api';
import { EventPreviewCard } from './EventPreviewCard';

type Draft = { event: DraftEvent; summary: string; similar: boolean };

/** One sentence in, a preview out (FR-061 to FR-064). */
export function QuickAddBox({ onOpenForm }: { onOpenForm: (initial: Partial<EventFormValues>) => void }) {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState<number | null>(null);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [question, setQuestion] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['events'] });
  const drop = (i: number) => setDrafts((d) => d.filter((_, j) => j !== i));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const sentence = text.trim();
    if (!sentence) return;
    setBusy(true);
    setError(null);
    setQuestion(null);
    setDrafts([]);
    try {
      const r = await quickAdd(sentence);
      if (r.status === 'unclear') {
        setQuestion(r.question);
      } else if (r.status === 'preview') {
        setDrafts(r.events.map((event, i) => ({ event, summary: r.summaries[i] ?? event.title, similar: Boolean(r.similar[i]) })));
        setText('');
      } else {
        setText('');
        await refresh();
        const ids = r.events.map((ev) => ev.id);
        // FR-061: saved at once, with Undo.
        toast.undo(t('ai.quickAdd.added', { summary: r.summaries.join('; ') }), () => {
          void Promise.all(ids.map((id) => deleteEvent(id))).then(refresh);
        });
      }
    } catch (err) {
      const appError = toAppError(err);
      setError(appError.message);
      // FR-063: without the assistant, the member still gets the form.
      if (appError.code === 'ai_unavailable') onOpenForm({ title: sentence });
    } finally {
      setBusy(false);
    }
  };

  const add = async (i: number) => {
    const d = drafts[i];
    if (!d) return;
    setAdding(i);
    try {
      const { payload, participantIds } = draftToPayload(d.event, me.timeZone);
      await createEvent(payload, participantIds);
      drop(i);
      await refresh();
      toast.success(t('ai.quickAdd.saved'));
    } catch (err) {
      setError(toAppError(err).message);
    } finally {
      setAdding(null);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <form onSubmit={(e) => void submit(e)} className="flex flex-wrap items-end gap-2">
        <TextField
          className="w-full sm:w-auto sm:min-w-[16rem] sm:flex-1"
          label={t('ai.quickAdd.label')}
          hint={t('ai.quickAdd.hint')}
          value={text}
          maxLength={LIMITS.quickAddText.max}
          onChange={(e) => setText(e.target.value)}
        />
        <Button type="submit" loading={busy} disabled={!text.trim()}>
          <Sparkles className="h-5 w-5" aria-hidden />
          {t('ai.quickAdd.submit')}
        </Button>
      </form>
      {question ? <p role="status">{question}</p> : null}
      <FormAlert message={error} />
      {drafts.map((d, i) => (
        <EventPreviewCard
          key={`${d.event.title}-${d.event.date}-${i}`}
          summary={d.summary}
          similar={d.similar}
          busy={adding === i}
          onAdd={() => void add(i)}
          onEdit={() => {
            drop(i);
            onOpenForm(draftToFormValues(d.event));
          }}
          onCancel={() => drop(i)}
        />
      ))}
    </div>
  );
}
