import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import * as Menu from '@radix-ui/react-dropdown-menu';
import { LogOut, Settings, User } from 'lucide-react';
import { Avatar } from '@/components/ui/avatar';
import { useMe } from '@/features/auth/SessionContext';
import { signOut } from '@/features/auth/api';
import { Bell } from '@/features/notifications/Bell';

/** Bell with unread count and the member's avatar menu (F.2). */
export function TopBarActions() {
  const { t } = useTranslation();
  const me = useMe();
  return (
    <>
      {me.familyId ? <Bell /> : null}
      <Menu.Root>
        <Menu.Trigger
          className="flex min-h-touch min-w-touch items-center justify-center rounded-full"
          aria-label={`${t('nav.account')}: ${me.displayName}`}
        >
          <Avatar name={me.displayName} color={me.avatarColor} size="sm" />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content
            align="end"
            className="z-50 min-w-[12rem] rounded-lg border border-border bg-surface p-1 shadow-lg"
          >
            <Menu.Item asChild>
              <Link
                to="/profile"
                className="flex min-h-touch items-center gap-3 rounded-md px-3 outline-none data-[highlighted]:bg-black/5"
              >
                <User className="h-5 w-5" aria-hidden />
                {t('nav.profile')}
              </Link>
            </Menu.Item>
            <Menu.Item asChild>
              <Link
                to="/settings"
                className="flex min-h-touch items-center gap-3 rounded-md px-3 outline-none data-[highlighted]:bg-black/5"
              >
                <Settings className="h-5 w-5" aria-hidden />
                {t('nav.settings')}
              </Link>
            </Menu.Item>
            <Menu.Item
              className="flex min-h-touch cursor-pointer items-center gap-3 rounded-md px-3 outline-none data-[highlighted]:bg-black/5"
              onSelect={() => void signOut()}
            >
              <LogOut className="h-5 w-5" aria-hidden />
              {t('nav.logout')}
            </Menu.Item>
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
    </>
  );
}
