import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { Toggle } from '@/components/ui/toggle';
import { useToast } from '@/components/feedback/Toaster';
import { useMe } from '@/features/auth/SessionContext';
import type { NotificationPrefs } from '@/features/auth/useSession';
import { updateMe, type ProfilePatch } from '@/features/profile/api';
import { toAppError } from '@/lib/errors';

/** Per-type push toggles, quiet hours and devices (FR-093 to FR-096). */
export function NotificationsSection({ devices }: { devices?: ReactNode }) {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [start, setStart] = useState(me.quietHours?.start ?? '22:00');
  const [end, setEnd] = useState(me.quietHours?.end ?? '07:00');

  const save = async (patch: ProfilePatch) => {
    try {
      await updateMe(me.id, patch);
      await queryClient.invalidateQueries({ queryKey: ['me'] });
      toast.success(t('common.saved'));
    } catch (e) {
      toast.error(toAppError(e).message);
    }
  };
  const setPref = (key: keyof NotificationPrefs, value: boolean) =>
    save({ notification_prefs: { ...me.prefs, [key]: value } });

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted">{t('settings.notifications.due')}</p>
      <Toggle
        label={t('settings.notifications.missed')}
        checked={me.prefs.missed}
        onChange={(v) => void setPref('missed', v)}
      />
      <Toggle
        label={t('settings.notifications.event')}
        checked={me.prefs.event}
        onChange={(v) => void setPref('event', v)}
      />
      <Toggle
        label={t('settings.notifications.chat')}
        checked={me.prefs.chat}
        onChange={(v) => void setPref('chat', v)}
      />
      <Toggle
        label={t('settings.notifications.chatMuted')}
        checked={me.prefs.chat_muted}
        onChange={(v) => void setPref('chat_muted', v)}
      />
      <fieldset className="mt-2 flex flex-col gap-3">
        <legend className="font-medium">{t('settings.notifications.quiet')}</legend>
        {!me.quietHours ? (
          <p className="text-sm text-muted">{t('settings.notifications.quietOff')}</p>
        ) : null}
        <div className="flex flex-wrap gap-3">
          <TextField
            label={t('settings.notifications.quietStart')}
            type="time"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
          <TextField
            label={t('settings.notifications.quietEnd')}
            type="time"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            disabled={!start || !end || start === end}
            onClick={() => void save({ quiet_hours: { start, end } })}
          >
            {t('settings.notifications.quietSave')}
          </Button>
          {me.quietHours ? (
            <Button variant="text" onClick={() => void save({ quiet_hours: null })}>
              {t('settings.notifications.quietClear')}
            </Button>
          ) : null}
        </div>
      </fieldset>
      {devices}
      <p className="text-sm text-muted">{t('settings.notifications.late')}</p>
    </div>
  );
}
