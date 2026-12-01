import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Bell as BellIcon } from 'lucide-react';
import { useNotifications } from './api';

/** The top-bar bell with the unread count, capped at 99+ (FR-090). */
export function Bell() {
  const { t } = useTranslation();
  const { unreadCount } = useNotifications();
  const label = unreadCount > 0 ? t('notifications.bellUnread', { count: unreadCount }) : t('notifications.title');
  return (
    <Link
      to="/notifications"
      aria-label={label}
      className="relative inline-flex min-h-touch min-w-touch items-center justify-center rounded-lg hover:bg-primary/10"
    >
      <BellIcon className="h-6 w-6" aria-hidden />
      {unreadCount > 0 ? (
        <span
          aria-hidden
          className="absolute -right-1 -top-1 min-w-[1.5rem] rounded-full bg-danger px-1 text-center text-sm font-semibold text-white"
        >
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      ) : null}
    </Link>
  );
}
