import { lazy, Suspense, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';

// NFR-02: the event and reminder forms (and their form libraries) load the first time a
// sheet opens, not with the first screen.
const EventFormChunk = lazy(async () => ({ default: (await import('@/features/calendar/EventForm')).EventForm }));
const ReminderFormChunk = lazy(async () => ({ default: (await import('@/features/reminders/ReminderForm')).ReminderForm }));

function Loading() {
  const { t } = useTranslation();
  return <p role="status">{t('common.loading')}</p>;
}

export function LazyEventForm(props: ComponentProps<typeof EventFormChunk>) {
  return (
    <Suspense fallback={<Loading />}>
      <EventFormChunk {...props} />
    </Suspense>
  );
}

export function LazyReminderForm(props: ComponentProps<typeof ReminderFormChunk>) {
  return (
    <Suspense fallback={<Loading />}>
      <ReminderFormChunk {...props} />
    </Suspense>
  );
}
