import { useTranslation } from 'react-i18next';
import { Headphones } from 'lucide-react';
import { Avatar } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import { useSpace } from './context';

/** Top-right header button (DEC-45): who is in the family space, and the way in. */
export function SpaceButton() {
  const { t } = useTranslation();
  const space = useSpace();
  const joined = Boolean(space.mySid);
  const count = space.members.length;
  const label = joined
    ? t('space.buttonJoined', { count: count - 1 })
    : t('space.buttonCount', { count });
  const faces = space.members.slice(0, 3);
  return (
    <button
      type="button"
      onClick={() => space.setPanelOpen(true)}
      aria-label={label}
      title={t('space.title')}
      data-testid="space-button"
      className={cn(
        'relative inline-flex min-h-touch min-w-touch items-center justify-center gap-1 rounded-lg px-2',
        joined ? 'bg-primary text-primary-foreground' : 'hover:bg-primary/10',
      )}
    >
      <Headphones className="h-6 w-6" aria-hidden />
      {count > 0 ? (
        <>
          <span aria-hidden className="hidden -space-x-2 sm:flex">
            {faces.map((m) => (
              <Avatar key={m.sid} name={m.name} color={m.color} size="sm" className="h-7 w-7 ring-2 ring-surface" />
            ))}
          </span>
          <span
            aria-hidden
            className="absolute -right-1 -top-1 min-w-[1.5rem] rounded-full bg-success px-1 text-center text-sm font-semibold text-white sm:static sm:bg-transparent sm:px-0 sm:text-inherit"
          >
            {count}
          </span>
        </>
      ) : null}
    </button>
  );
}
