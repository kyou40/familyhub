import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useMe } from '@/features/auth/SessionContext';
import { useFirstNames, usePanelData, useTick } from './RemindersPanel';
import { StickyNote, useTornNotes } from './StickyNote';

const OPEN_KEY = 'fh.remindersStripOpen';

/**
 * Phone and tablet: the next three reminders as sticky notes above the chat (FR-051);
 * swipe up to tear one off. The header folds the strip away to give the chat room
 * (DEC-26); the choice is remembered on this device.
 */
export function RemindersStrip() {
  const { t } = useTranslation();
  const me = useMe();
  const { panel } = usePanelData();
  const { act } = useTick();
  const { tear, visible } = useTornNotes();
  const names = useFirstNames();
  const [open, setOpen] = useState(() => localStorage.getItem(OPEN_KEY) !== '0');
  const next = visible([...panel.today.filter((i) => i.status !== 'done' && i.status !== 'skipped'), ...panel.upcoming]).slice(0, 3);

  const toggle = () =>
    setOpen((o) => {
      localStorage.setItem(OPEN_KEY, o ? '0' : '1');
      return !o;
    });

  return (
    <section aria-label={t('reminders.title')} className="flex flex-col border-b-2 border-border px-3 py-1">
      <h2>
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-controls="reminders-strip"
          className="flex min-h-touch w-full items-center gap-2 text-left font-semibold"
        >
          <span className="flex-1">
            {t('reminders.title')}
            {next.length > 0 ? <span className="ml-1 font-normal text-muted">({next.length})</span> : null}
          </span>
          <ChevronDown className={cn('h-5 w-5 transition-transform', open && 'rotate-180')} aria-hidden />
        </button>
      </h2>
      <div id="reminders-strip" hidden={!open} className="pb-2">
        {next.length === 0 ? (
          <p className="text-sm text-muted">{t('reminders.empty')}</p>
        ) : (
          <ul className="flex gap-4 overflow-x-auto px-1 pb-2 pt-3 [&>li]:w-[12rem] [&>li]:shrink-0">
            {next.map((i) => (
              <StickyNote
                key={`${i.reminderId}-${i.at}`}
                item={i}
                meId={me.id}
                timeZone={me.timeZone}
                names={names}
                act={(x, a) => void act(x, a)}
                axis="y"
                onTear={tear}
              />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
