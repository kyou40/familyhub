import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Sheet } from '@/components/ui/sheet';
import { ResizableAside } from '@/components/layout/ResizableAside';
import { useMe } from '@/features/auth/SessionContext';
import { useSuggestions } from '@/features/ai/api';
import { SuggestionCard, type SuggestionRow } from '@/features/ai/SuggestionCard';
// Loaded the first time a location request card appears (NFR-02).
const LocationRequestCard = lazy(() =>
  import('@/features/ai/LocationRequestCard').then((m) => ({ default: m.LocationRequestCard })),
);
const PlaceSuggestionCard = lazy(() =>
  import('@/features/ai/PlaceSuggestionCard').then((m) => ({ default: m.PlaceSuggestionCard })),
);
import type { EventFormValues } from '@/features/calendar/schema';
import { LazyEventForm, LazyReminderForm } from '@/components/forms/LazyForms';
import { RemindersPanel } from '@/features/reminders/RemindersPanel';
import { RemindersStrip } from '@/features/reminders/RemindersStrip';
import type { ReminderFormValues } from '@/features/reminders/schema';
import { AiNotice } from './AiNotice';
import { HomePage } from './HomePage';
import { PinnedBanner } from './PinnedBanner';
import { useMessages, usePinned } from './api';
import { usePinning } from './usePinning';

/** Home: the chat, the pinned banner, AI cards and the Reminders panel (strip below 1024 px). */
export function ChatHome() {
  const { t } = useTranslation();
  const me = useMe();
  const pinned = usePinned();
  const messages = useMessages();
  const suggestions = useSuggestions();
  const { toggle, dialog } = usePinning(pinned.data ?? []);
  const [editing, setEditing] = useState<{ initial: Partial<EventFormValues>; suggestionId: string } | null>(null);
  const [reminding, setReminding] = useState<{ initial: Partial<ReminderFormValues>; suggestionId: string } | null>(null);
  const [params, setParams] = useSearchParams();

  const byMessage = useMemo(() => {
    const map = new Map<string, SuggestionRow[]>();
    for (const s of suggestions.data ?? []) {
      const list = map.get(s.source_message_id) ?? [];
      list.unshift(s);
      map.set(s.source_message_id, list);
    }
    return map;
  }, [suggestions.data]);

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

  // A mention notification opens Home at the message (DEC-22).
  const target = params.get('message');
  useEffect(() => {
    if (!target || !messages.isSuccess) return;
    void jump(target);
    setParams((p) => {
      p.delete('message');
      return p;
    }, { replace: true });
  }, [target, messages.isSuccess, jump, setParams]);

  return (
    <>
      <HomePage
        banner={
          <div className="flex flex-col gap-2">
            <div className="lg:hidden">
              <RemindersStrip />
            </div>
            <AiNotice />
            <PinnedBanner pinned={pinned.data ?? []} onJump={(id) => void jump(id)} />
          </div>
        }
        onPinToggle={(m) => void toggle(m)}
        onJump={(id) => void jump(id)}
        side={
          <ResizableAside label={t('reminders.title')}>
            <RemindersPanel />
          </ResizableAside>
        }
        renderBelow={(m) =>
          byMessage.get(m.id)?.map((s) =>
            s.kind === 'location_request' ? (
              <Suspense key={s.id} fallback={null}>
                <LocationRequestCard suggestion={s} messageDeleted={Boolean(m.deleted_at)} />
              </Suspense>
            ) : s.kind === 'place' ? (
              <Suspense key={s.id} fallback={null}>
                <PlaceSuggestionCard suggestion={s} messageDeleted={Boolean(m.deleted_at)} />
              </Suspense>
            ) : (
            <SuggestionCard
              key={s.id}
              suggestion={s}
              messageDeleted={Boolean(m.deleted_at)}
              onEditEvent={(initial, suggestionId) => setEditing({ initial, suggestionId })}
              onAddReminder={(initial, suggestionId) => setReminding({ initial, suggestionId })}
            />
            ),
          )
        }
      />
      {dialog}
      <Sheet
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title={t('calendar.form.newTitle')}
      >
        {editing ? (
          <LazyEventForm
            event={null}
            initial={editing.initial}
            suggestionId={editing.suggestionId}
            timeZone={me.timeZone}
            onSaved={() => setEditing(null)}
          />
        ) : null}
      </Sheet>
      <Sheet
        open={reminding !== null}
        onOpenChange={(o) => !o && setReminding(null)}
        title={t('reminders.form.newTitle')}
      >
        {reminding ? (
          <LazyReminderForm
            reminder={null}
            initial={reminding.initial}
            suggestionId={reminding.suggestionId}
            onSaved={() => setReminding(null)}
          />
        ) : null}
      </Sheet>
    </>
  );
}
