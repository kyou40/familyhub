import { lazy, Suspense, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import * as Menu from '@radix-ui/react-dropdown-menu';
import { Calendar, Home, Images, KeyRound, LayoutDashboard, MapPin, MoreHorizontal } from 'lucide-react';
import { FamilyAvatar } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import { useFamily } from '@/features/family/api';
import { useUnreadCount } from '@/features/chat/useUnread';
import { TopBarActions } from './TopBarActions';
import { Banners } from './Banners';
import { useAmSharing } from '@/features/location/useAmSharing';
import { SpaceProvider } from '@/features/space/SpaceProvider';
import { SpacePill } from '@/features/space/SpacePill';
import { useMe } from '@/features/auth/SessionContext';

type Item = { to: string; label: string; icon: typeof Home; badge?: number; sharing?: boolean };

/** DEC-44: while I share my location, the Location icon carries a red "Sharing" tag. */
function SharingTag({ className }: { className: string }) {
  const { t } = useTranslation();
  return (
    <span className={cn('whitespace-nowrap rounded-full bg-danger px-1.5 text-[10px] font-semibold leading-4 text-white', className)}>
      {t('nav.sharing')}
    </span>
  );
}

function Badge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="ml-auto min-w-[1.5rem] rounded-full bg-accent px-1.5 text-center text-sm font-semibold text-text">
      {count > 99 ? '99+' : count}
    </span>
  );
}

function SideLink({ item }: { item: Item }) {
  const { t } = useTranslation();
  const Icon = item.icon;
  const label = item.sharing
    ? t('nav.sharingLabel', { label: item.label })
    : item.badge
      ? `${item.label}, ${t('nav.unread', { count: item.badge })}`
      : item.label;
  return (
    <NavLink
      to={item.to}
      end={item.to === '/'}
      title={item.label}
      aria-label={label}
      className={({ isActive }) =>
        cn(
          'relative flex min-h-touch items-center gap-3 rounded-lg px-3 py-2 text-base',
          isActive ? 'bg-primary font-semibold text-primary-foreground' : 'hover:bg-black/5',
        )
      }
    >
      <Icon className="h-5 w-5 shrink-0" aria-hidden />
      <span className="sm:sr-only lg:not-sr-only">{item.label}</span>
      {item.badge ? <Badge count={item.badge} /> : null}
      {item.sharing ? (
        <SharingTag className="absolute left-[1.375rem] top-7 -translate-x-1/2 lg:static lg:ml-auto lg:translate-x-0" />
      ) : null}
    </NavLink>
  );
}

function TabLink({ item }: { item: Item }) {
  const { t } = useTranslation();
  const Icon = item.icon;
  const label = item.sharing
    ? t('nav.sharingLabel', { label: item.label })
    : item.badge
      ? `${item.label}, ${t('nav.unread', { count: item.badge })}`
      : item.label;
  return (
    <NavLink
      to={item.to}
      end={item.to === '/'}
      aria-label={label}
      className={({ isActive }) =>
        cn(
          'relative flex min-h-touch min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 py-1 text-xs',
          isActive ? 'font-semibold text-text' : 'text-muted',
        )
      }
    >
      {({ isActive }) => (
        <>
          <span className={cn('relative rounded-full px-2 py-0.5', isActive && 'bg-primary')}>
            <Icon className="h-5 w-5" aria-hidden />
            {item.sharing ? <SharingTag className="absolute left-1/2 top-2 -translate-x-1/2" /> : null}
          </span>
          <span className="max-w-full truncate">{item.label}</span>
          {item.badge ? (
            <span className="absolute right-2 top-0 min-w-[1.25rem] rounded-full bg-accent px-1 text-center text-xs font-semibold text-text">
              {item.badge > 99 ? '99+' : item.badge}
            </span>
          ) : null}
        </>
      )}
    </NavLink>
  );
}

/** Top bar, left sidebar (≥640 px) and bottom tab bar (<640 px), spec F.2 and F.6. */
const FindMeListener = lazy(() => import('@/features/find/FindMeListener'));

export function AppShell({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  const me = useMe();
  if (!me.familyId) return <ShellFrame wide={wide}>{children}</ShellFrame>;
  // DEC-45: the family space lives in the shell, which every page shares, so a call carries
  // on while the member moves between pages.
  return (
    <SpaceProvider familyId={me.familyId}>
      <ShellFrame wide={wide}>{children}</ShellFrame>
      <SpacePill />
    </SpaceProvider>
  );
}

function ShellFrame({ children, wide }: { children: ReactNode; wide: boolean }) {
  const { t } = useTranslation();
  const family = useFamily();
  const unread = useUnreadCount();
  const sharing = useAmSharing();

  const home: Item = { to: '/', label: t('nav.home'), icon: Home, badge: unread };
  const main: Item[] = [
    { to: '/dashboard', label: t('nav.dashboard'), icon: LayoutDashboard },
    { to: '/calendar', label: t('nav.calendar'), icon: Calendar },
    { to: '/location', label: t('nav.location'), icon: MapPin, sharing },
  ];
  // The phone tab bar keeps four tabs plus More; the album sits in More there.
  const album: Item = { to: '/album', label: t('nav.album'), icon: Images };
  const vault: Item = { to: '/vault', label: t('nav.vault'), icon: KeyRound };
  const f = family.data;

  return (
    // Home (wide) is one screen tall: the chat scrolls inside it and, on phones, the tab bar
    // sits in the flow right under the chat box, so nothing can be dragged up or leave a gap.
    <div className={cn('flex flex-col bg-background', wide ? 'h-[100dvh] overflow-hidden overscroll-none' : 'min-h-screen')}>
      <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-border bg-surface px-3 py-2">
        {/* DEC-28: the family picture and name open the family's settings. */}
        <Link
          to={f ? '/family' : '/'}
          className="flex min-h-touch min-w-0 items-center gap-2 rounded-lg px-1"
          aria-label={f ? t('nav.familySettings', { family: f.name }) : t('nav.home')}
        >
          {f ? (
            <span className="shrink-0">
              <FamilyAvatar name={f.name} kind={f.avatar_kind} value={f.avatar_value} size="md" />
            </span>
          ) : null}
          <span className="truncate text-lg font-semibold">{f?.name ?? t('app.name')}</span>
        </Link>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <TopBarActions />
        </div>
      </header>
      <Banners />
      {/* DEC-29: rings this device when a family member is looking for it. */}
      <Suspense fallback={null}>
        <FindMeListener />
      </Suspense>
      <div className={cn('flex flex-1', wide && 'min-h-0')}>
        <nav
          aria-label={t('nav.main')}
          className={cn(
            'hidden w-16 shrink-0 flex-col gap-1 border-r border-border bg-surface p-2 sm:flex lg:w-60',
            wide ? 'overflow-y-auto' : 'sticky top-[61px] h-[calc(100vh-61px)]',
          )}
        >
          <SideLink item={home} />
          {main.map((item) => (
            <SideLink key={item.to} item={item} />
          ))}
          <SideLink item={album} />
          <SideLink item={vault} />
        </nav>
        <main
          id="main"
          className={cn(
            'flex min-w-0 flex-1 flex-col',
            wide ? 'min-h-0' : 'mx-auto w-full max-w-5xl pb-20 sm:pb-0',
          )}
        >
          {children}
        </main>
      </div>
      <nav
        aria-label={t('nav.mainPhone')}
        className={cn(
          'z-30 flex border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] sm:hidden',
          wide ? 'shrink-0' : 'fixed inset-x-0 bottom-0',
        )}
      >
        <TabLink item={home} />
        {main.map((item) => (
          <TabLink key={item.to} item={item} />
        ))}
        <Menu.Root>
          <Menu.Trigger className="flex min-h-touch min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 py-1 text-xs text-muted">
            <span className="rounded-full px-2 py-0.5">
              <MoreHorizontal className="h-5 w-5" aria-hidden />
            </span>
            <span className="max-w-full truncate">{t('nav.more')}</span>
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content
              side="top"
              align="end"
              className="z-50 min-w-[12rem] rounded-lg border border-border bg-surface p-1 shadow-lg"
            >
              {[album, vault].map((item) => (
                <Menu.Item key={item.to} asChild>
                  <Link
                    to={item.to}
                    className="flex min-h-touch items-center gap-3 rounded-md px-3 outline-none data-[highlighted]:bg-black/5"
                  >
                    <item.icon className="h-5 w-5" aria-hidden />
                    {item.label}
                  </Link>
                </Menu.Item>
              ))}
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      </nav>
    </div>
  );
}
