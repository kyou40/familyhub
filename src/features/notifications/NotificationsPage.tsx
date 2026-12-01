import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/feedback/Toaster';
import { useMe } from '@/features/auth/SessionContext';
import { toAppError } from '@/lib/errors';
import { formatDateTime } from '@/lib/time';
import { markAllRead, markRead, useNotifications, type NotificationItem } from './api';

/** The notification centre: newest first; tapping marks read and opens the target (FR-089, FR-090). */
export function NotificationsPage() {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { items, unreadCount } = useNotifications();

  const open = async (n: NotificationItem) => {
    try {
      if (!n.read_at) await markRead(n.id);
      await queryClient.invalidateQueries({ queryKey: ['notifications'] });
    } catch (e) {
      toast.error(toAppError(e).message);
    }
    navigate(n.target_url);
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">{t('notifications.title')}</h1>
        {unreadCount > 0 ? (
          <Button
            variant="secondary"
            onClick={() =>
              void markAllRead().then(() => queryClient.invalidateQueries({ queryKey: ['notifications'] }))
            }
          >
            {t('notifications.markAll')}
          </Button>
        ) : null}
      </div>
      {items.length === 0 ? <p className="text-muted">{t('notifications.empty')}</p> : null}
      <ul className="flex flex-col gap-2">
        {items.map((n) => (
          <li key={n.id}>
            <button
              type="button"
              onClick={() => void open(n)}
              className={`flex w-full flex-col gap-1 rounded-lg border-2 p-3 text-left ${n.read_at ? 'border-border' : 'border-primary bg-primary/5'}`}
            >
              <span className="flex items-baseline justify-between gap-2">
                <span className={n.read_at ? '' : 'font-semibold'}>{n.title}</span>
                <span className="shrink-0 text-sm text-muted">{formatDateTime(n.created_at, me.timeZone)}</span>
              </span>
              {n.body ? <span className="text-sm">{n.body}</span> : null}
              {!n.read_at ? <span className="sr-only">{t('notifications.unread')}</span> : null}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
