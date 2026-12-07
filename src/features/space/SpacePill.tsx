import { useTranslation } from 'react-i18next';
import { Headphones, MicOff, PhoneOff } from 'lucide-react';
import { useSpace } from './context';

/**
 * While in the room with the panel closed, a small pill just under the header (clear of the
 * chat box and the phone tab bar) to go back in or to leave (DEC-45).
 */
export function SpacePill() {
  const { t } = useTranslation();
  const space = useSpace();
  if (!space.mySid || space.panelOpen) return null;
  const count = space.members.length;
  return (
    <div
      role="region"
      aria-label={t('space.title')}
      className="fixed left-1/2 top-[4.25rem] z-30 flex -translate-x-1/2 items-center gap-1 rounded-full border border-border bg-surface p-1 shadow-lg"
    >
      <button
        type="button"
        onClick={() => space.setPanelOpen(true)}
        aria-label={t('space.open')}
        className="flex min-h-touch items-center gap-2 whitespace-nowrap rounded-full px-3 font-medium hover:bg-primary/10"
      >
        <Headphones className="h-5 w-5" aria-hidden />
        <span>{t('space.pill', { count })}</span>
        {space.muted ? <MicOff className="h-4 w-4 text-danger" aria-label={t('space.muted')} /> : null}
      </button>
      <button
        type="button"
        onClick={space.leave}
        aria-label={t('space.leave')}
        className="flex min-h-touch min-w-touch items-center justify-center rounded-full bg-danger text-white hover:brightness-95"
      >
        <PhoneOff className="h-5 w-5" aria-hidden />
      </button>
    </div>
  );
}
