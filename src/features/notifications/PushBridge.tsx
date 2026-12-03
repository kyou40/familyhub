import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/feedback/Toaster';
import { useAuth } from '@/features/auth/SessionContext';
import { actOnOccurrence } from '@/features/reminders/api';
import { toAppError } from '@/lib/errors';

/**
 * Links the service worker to the app: Done or Skip tapped on a notification opens
 * `?occurrence=<id>&action=done|skip`, and a push that arrives while the app is open
 * becomes a toast instead of a system notification.
 */
export function PushBridge() {
  const { t } = useTranslation();
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const handled = useRef<string | null>(null);

  const occurrence = params.get('occurrence');
  const action = params.get('action');
  useEffect(() => {
    if (!me || !occurrence || (action !== 'done' && action !== 'skip')) return;
    if (handled.current === occurrence) return;
    handled.current = occurrence;
    const next = new URLSearchParams(params);
    next.delete('occurrence');
    next.delete('action');
    setParams(next, { replace: true });
    actOnOccurrence(occurrence, action)
      .catch((e) => toast.error(toAppError(e).message))
      .finally(() => void queryClient.invalidateQueries({ queryKey: ['reminder_logs'] }));
  }, [me, occurrence, action, params, setParams, toast, t, queryClient]);

  useEffect(() => {
    const sw = 'serviceWorker' in navigator ? navigator.serviceWorker : undefined;
    if (!sw) return;
    const onMessage = (e: MessageEvent) => {
      const data = e.data as { type?: string; payload?: { title?: string; body?: string; kind?: string } } | undefined;
      if (data?.type !== 'push') return;
      if (data.payload?.kind === 'find_device') {
        void queryClient.invalidateQueries({ queryKey: ['device_finds'] });
        return;
      }
      // A push that arrives while the app is open is an alert, not an action confirmation.
      toast.notice([data.payload?.title, data.payload?.body].filter(Boolean).join(': '));
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    };
    sw.addEventListener('message', onMessage);
    return () => sw.removeEventListener('message', onMessage);
  }, [toast, queryClient]);

  return null;
}
