import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { MapPin, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/feedback/Toaster';
import { useMe } from '@/features/auth/SessionContext';
import { useMembers } from '@/features/family/api';
import { sendLocationMessage } from '@/features/chat/api';
import { currentPosition } from '@/features/location/api';
import { reverseGeocode } from '@/features/location/address';
import { rpc } from '@/lib/rpc';
import { toAppError } from '@/lib/errors';
import type { SuggestionRow } from './SuggestionCard';

type Spot = { lat: number; lng: number; label: string };
type Step = 'idle' | 'locating' | 'ready' | 'error';

/** True when this site may already read the position, so asking shows no browser prompt. */
async function locationAllowed(): Promise<boolean> {
  try {
    const status = await navigator.permissions?.query({ name: 'geolocation' as PermissionName });
    return status?.state === 'granted';
  } catch {
    return false;
  }
}

/**
 * DEC-22/23: someone asked where a member is. The AI asks that member, in words,
 * "Share the location?" with their address on one line; Share posts the location in
 * the chat as a reply. The browser is asked for the position only after a tap, unless
 * the member already allowed it (FR-078). Only the asked member can answer.
 */
export function LocationRequestCard({ suggestion: s, messageDeleted }: { suggestion: SuggestionRow; messageDeleted: boolean }) {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const queryClient = useQueryClient();
  const members = useMembers();
  const [step, setStep] = useState<Step>('idle');
  const [spot, setSpot] = useState<Spot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const askedId = s.details.person_id ?? null;
  const askerId = s.details.asker_id ?? null;
  const isAsked = askedId === me.id;
  const open = s.status === 'open' && isAsked && !messageDeleted;
  const first = (id: string | null) => {
    const m = members.data?.find((x) => x.user_id === id);
    return m ? (m.display_name.split(/\s+/)[0] ?? m.display_name) : t('common.formerMember');
  };

  const locate = async () => {
    setStep('locating');
    setError(null);
    try {
      const pos = await currentPosition();
      const { latitude: lat, longitude: lng } = pos.coords;
      setSpot({ lat, lng, label: await reverseGeocode(lat, lng) });
      setStep('ready');
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      setError(msg === 'denied' ? t('location.denied') : t('location.unavailable'));
      setStep('error');
    }
  };

  // Already allowed: show the address in the question straight away.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void locationAllowed().then((ok) => {
      if (ok && !cancelled) void locate();
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!isAsked && me.hideAiCards) return null;

  const answer = async (shared: boolean) => {
    setBusy(true);
    try {
      if (shared && spot && me.familyId) {
        await sendLocationMessage(me.familyId, spot, s.source_message_id);
        await queryClient.invalidateQueries({ queryKey: ['chat_messages'] });
      }
      await rpc('answer_location_request', { p_id: s.id, p_shared: shared });
      await queryClient.invalidateQueries({ queryKey: ['ai_suggestions'] });
    } catch (e) {
      toast.error(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };

  const shell = (children: React.ReactNode) => (
    <div className="mt-1 flex max-w-sm flex-col gap-2 rounded-lg border-2 border-dashed border-primary bg-primary-soft/50 p-3 text-sm">
      <p className="flex items-center gap-1 text-xs font-semibold text-muted">
        <Sparkles className="h-3.5 w-3.5" aria-hidden />
        {t('ai.location.label')}
      </p>
      {children}
    </div>
  );

  if (s.status !== 'open') {
    return shell(
      <p className="flex items-center gap-2">
        <MapPin className="h-4 w-4 shrink-0" aria-hidden />
        {s.status === 'accepted'
          ? t(isAsked ? 'ai.location.youShared' : 'ai.location.shared', { name: first(askedId), asker: first(askerId) })
          : t(isAsked ? 'ai.location.youDeclined' : 'ai.location.declined', { name: first(askedId) })}
      </p>,
    );
  }

  if (!open) return shell(<p>{t('ai.location.waiting', { name: first(askedId), asker: first(askerId) })}</p>);

  return shell(
    <>
      <p className="text-base">
        {t('ai.location.ask', { name: first(askedId), asker: first(askerId) })}{' '}
        <strong>{t('ai.location.shareQuestion')}</strong>
      </p>
      {step === 'ready' && spot ? (
        <p className="flex items-start gap-2 rounded-md bg-surface px-2 py-1.5 font-medium">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span className="break-words">{spot.label}</span>
        </p>
      ) : null}
      {step === 'locating' ? <p className="text-muted">{t('ai.location.finding')}</p> : null}
      {error ? <p className="text-danger">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        {step === 'ready' ? (
          <Button size="sm" loading={busy} onClick={() => void answer(true)}>
            <MapPin className="h-4 w-4" aria-hidden />
            {t('ai.location.share')}
          </Button>
        ) : (
          <Button size="sm" loading={step === 'locating'} onClick={() => void locate()}>
            <MapPin className="h-4 w-4" aria-hidden />
            {step === 'error' ? t('common.retry') : t('ai.location.showMine')}
          </Button>
        )}
        <Button size="sm" variant="secondary" disabled={busy} onClick={() => void answer(false)}>
          {t('ai.location.notNow')}
        </Button>
      </div>
    </>,
  );
}
