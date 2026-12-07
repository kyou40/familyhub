import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/feedback/Toaster';
import { useMe } from '@/features/auth/SessionContext';
import { createEvent } from '@/features/calendar/api';
import type { EventFormValues } from '@/features/calendar/schema';
import type { ReminderFormValues } from '@/features/reminders/schema';
import { memberLabels } from '@shared/names';
import { formatInTimeZone } from '@shared/tz';
import { useMembers } from '@/features/family/api';
import { rpc } from '@/lib/rpc';
import { toAppError } from '@/lib/errors';
import { dateWords, describeEvent, timeWords } from '@shared/ai/describe';
import { draftToFormValues, draftToPayload } from '@shared/ai/draft';
import type { DraftEvent } from '@shared/ai/schemas';
import { EventPreviewCard } from './EventPreviewCard';

export type SuggestionRow = {
  id: string;
  family_id: string;
  source_message_id: string;
  kind: 'event' | 'reminder' | 'location_request' | 'place';
  title: string;
  details: {
    date?: string | null;
    time?: string | null;
    person: string | null;
    person_id?: string | null;
    /** Location requests (DEC-22): who asked. */
    asker?: string | null;
    asker_id?: string | null;
    /** Place cards (DEC-26): where it is, and its kind of place. */
    address?: string | null;
    icon?: string | null;
  };
  status: 'open' | 'accepted' | 'dismissed';
  acted_by: string | null;
  acted_at: string | null;
  created_at: string;
};

function toDraft(s: SuggestionRow): DraftEvent {
  const { date, time, person_id } = s.details;
  return {
    title: s.title,
    all_day: !time,
    date: date ?? '',
    start_time: time ?? null,
    end_time: null,
    place: null,
    participants: person_id ? [person_id] : [],
    category: 'family', // DEC-26: the event form's default
    repeat: 'none',
    reminder_minutes: null,
  };
}

/** An AI card under the message it came from (FR-070 to FR-072). */
export function SuggestionCard({
  suggestion: s,
  messageDeleted,
  onEditEvent,
  onAddReminder,
}: {
  suggestion: SuggestionRow;
  messageDeleted: boolean;
  onEditEvent: (initial: Partial<EventFormValues>, suggestionId: string) => void;
  onAddReminder: (initial: Partial<ReminderFormValues>, suggestionId: string) => void;
}) {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const queryClient = useQueryClient();
  const members = useMembers();
  const [busy, setBusy] = useState(false);
  const [previewing, setPreviewing] = useState(false);

  if (me.hideAiCards) return null;

  // The same labels the AI was given, so two members with one first name stay apart (review M5).
  const firstNames = memberLabels((members.data ?? []).map((m) => ({ id: m.user_id, display_name: m.display_name })));
  const draft = toDraft(s);
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['ai_suggestions'] }),
      queryClient.invalidateQueries({ queryKey: ['events'] }),
    ]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast.error(toAppError(e).message);
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  // DEC-51: a dismissed card leaves the chat for everyone.
  if (s.status === 'dismissed') return null;
  if (s.status !== 'open') {
    const name = s.acted_by ? (firstNames[s.acted_by] ?? t('common.formerMember')) : t('common.formerMember');
    const key = s.kind === 'event' ? 'ai.card.addedBy' : 'ai.card.reminderBy';
    return (
      <p className="mt-1 flex items-center gap-2 text-sm text-muted">
        <Sparkles className="h-4 w-4" aria-hidden />
        {t(key, { name })}
      </p>
    );
  }

  const text =
    s.kind === 'event'
      ? t('ai.card.eventText', { summary: s.details.date ? describeEvent(draft, firstNames) : s.title })
      : s.details.time && s.details.date
        ? t('ai.card.reminderWhen', { title: s.title, when: `${dateWords(s.details.date)}, ${timeWords(s.details.time)}` })
        : t('ai.card.timeToChoose', { title: s.title });

  const addToCalendar = () =>
    run(async () => {
      const r = await rpc<{ preview?: unknown; event?: { id: string } }>('accept_suggestion', {
        p_id: s.id,
        p_action: 'event',
      });
      if (r?.event) {
        await refresh();
      } else {
        setPreviewing(true);
      }
    });

  const addFromPreview = () =>
    run(async () => {
      const { payload, participantIds } = draftToPayload(draft, me.timeZone);
      await createEvent(payload, participantIds, s.id);
      setPreviewing(false);
      await refresh();
    });

  // FR-052: the form opens filled in; nothing is saved until the member taps Save.
  const addReminder = () =>
    run(async () => {
      const r = await rpc<{
        form: { title: string; category: ReminderFormValues['category']; for_user_id: string; starts_at: string | null };
      }>('accept_suggestion', { p_id: s.id, p_action: 'reminder' });
      const at = r.form.starts_at ? new Date(r.form.starts_at) : null;
      onAddReminder(
        {
          title: r.form.title,
          category: r.form.category,
          for_user_id: r.form.for_user_id,
          ...(at
            ? { date: formatInTimeZone(at, me.timeZone, 'yyyy-MM-dd'), time: formatInTimeZone(at, me.timeZone, 'HH:mm') }
            : s.details.date
              ? { date: s.details.date }
              : {}),
        },
        s.id,
      );
    });

  const dismiss = () =>
    run(async () => {
      await rpc('dismiss_suggestion', { p_id: s.id });
      await refresh();
    });

  return (
    <section
      aria-label={t('ai.card.label')}
      className="mt-2 flex max-w-prose flex-col gap-2 rounded-lg border-2 border-dashed border-primary/50 bg-surface p-3"
    >
      <p className="flex items-start gap-2">
        <Sparkles className="mt-1 h-4 w-4 shrink-0" aria-hidden />
        <span>{text}</span>
      </p>
      {messageDeleted ? <p className="text-sm text-muted">{t('ai.card.messageDeleted')}</p> : null}
      {previewing ? (
        <EventPreviewCard
          summary={describeEvent(draft, firstNames)}
          busy={busy}
          onAdd={() => void addFromPreview()}
          onEdit={() => {
            setPreviewing(false);
            onEditEvent(draftToFormValues(draft), s.id);
          }}
          onCancel={() => setPreviewing(false)}
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          {s.kind === 'event' ? (
            <Button size="sm" loading={busy} disabled={messageDeleted} onClick={() => void addToCalendar()}>
              {t('ai.card.addToCalendar')}
            </Button>
          ) : (
            <Button size="sm" loading={busy} disabled={messageDeleted} onClick={() => void addReminder()}>
              {t('ai.card.addReminder')}
            </Button>
          )}
          <Button size="sm" variant="secondary" disabled={busy || messageDeleted} onClick={() => void dismiss()}>
            {t('ai.card.dismiss')}
          </Button>
        </div>
      )}
    </section>
  );
}
