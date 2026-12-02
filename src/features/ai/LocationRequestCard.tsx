import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { MapPin, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { useToast } from '@/components/feedback/Toaster';
import { useMe } from '@/features/auth/SessionContext';
import { useMembers } from '@/features/family/api';
import { ShareSheet } from '@/features/location/ShareSheet';
import { rpc } from '@/lib/rpc';
import { toAppError } from '@/lib/errors';
import type { SuggestionRow } from './SuggestionCard';

/**
 * DEC-22: someone asked where a member is. The AI asks that member, in words, whether
 * they want to share their location. Only they can answer, and sharing still goes
 * through the usual Start sharing step (viewer and duration, FR-078/079).
 */
export function LocationRequestCard({ suggestion: s, messageDeleted }: { suggestion: SuggestionRow; messageDeleted: boolean }) {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const queryClient = useQueryClient();
  const members = useMembers();
  const [sharing, setSharing] = useState(false);
  const [busy, setBusy] = useState(false);

  const askedId = s.details.person_id ?? null;
  const askerId = s.details.asker_id ?? null;
  const first = (id: string | null) => {
    const m = members.data?.find((x) => x.user_id === id);
    return m ? (m.display_name.split(/\s+/)[0] ?? m.display_name) : t('common.formerMember');
  };
  const isAsked = askedId === me.id;
  if (!isAsked && me.hideAiCards) return null;

  const answer = async (shared: boolean) => {
    setBusy(true);
    try {
      await rpc('answer_location_request', { p_id: s.id, p_shared: shared });
      await queryClient.invalidateQueries({ queryKey: ['ai_suggestions'] });
      if (shared) toast.success(t('ai.location.sharedToast', { name: first(askerId) }));
    } catch (e) {
      toast.error(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };

  const shell = (children: React.ReactNode) => (
    <div className="mt-1 flex max-w-sm flex-col gap-2 rounded-lg border-2 border-dashed border-macaron-sky bg-macaron-sky/30 p-3 text-sm">
      <p className="flex items-center gap-1 text-xs font-semibold text-muted">
        <Sparkles className="h-3.5 w-3.5" aria-hidden />
        {t('ai.location.label')}
      </p>
      {children}
    </div>
  );

  if (s.status !== 'open') {
    return shell(
      <p className="flex flex-wrap items-center gap-2">
        <MapPin className="h-4 w-4 shrink-0" aria-hidden />
        {s.status === 'accepted'
          ? t(isAsked ? 'ai.location.youShared' : 'ai.location.shared', { name: first(askedId), asker: first(askerId) })
          : t(isAsked ? 'ai.location.youDeclined' : 'ai.location.declined', { name: first(askedId) })}
        {s.status === 'accepted' && askerId === me.id ? (
          <Link to="/location" className="underline underline-offset-4">
            {t('ai.location.seeMap')}
          </Link>
        ) : null}
      </p>,
    );
  }

  if (!isAsked || messageDeleted) {
    return shell(<p>{t('ai.location.waiting', { name: first(askedId), asker: first(askerId) })}</p>);
  }

  return (
    <>
      {shell(
        <>
          <p className="text-base">{t('ai.location.ask', { name: first(askedId), asker: first(askerId) })}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setSharing(true)} disabled={busy}>
              <MapPin className="h-4 w-4" aria-hidden />
              {t('ai.location.share')}
            </Button>
            <Button size="sm" variant="secondary" loading={busy} onClick={() => void answer(false)}>
              {t('ai.location.notNow')}
            </Button>
          </div>
        </>,
      )}
      <Sheet open={sharing} onOpenChange={setSharing} title={t('location.startSharing')}>
        {sharing ? (
          <ShareSheet
            initialViewers={askerId ? [askerId] : []}
            onStarted={() => {
              setSharing(false);
              void queryClient.invalidateQueries({ queryKey: ['location'] });
              void answer(true);
            }}
          />
        ) : null}
      </Sheet>
    </>
  );
}
