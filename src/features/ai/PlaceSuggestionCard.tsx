import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { MapPin, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/feedback/Toaster';
import { useMe } from '@/features/auth/SessionContext';
import { useMembers } from '@/features/family/api';
import { rpc } from '@/lib/rpc';
import { toAppError } from '@/lib/errors';
import { looksLikeMapsLink } from '@shared/mapLink';
import type { SuggestionRow } from './SuggestionCard';

/**
 * DEC-26: a message (or what was said in a video) recommended a place with its address.
 * Add to places opens the Location page with the place form filled in; the card is
 * marked done when the place is saved there.
 */
export function PlaceSuggestionCard({ suggestion: s, messageDeleted }: { suggestion: SuggestionRow; messageDeleted: boolean }) {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const members = useMembers();
  const [busy, setBusy] = useState(false);
  // DEC-51: a dismissed card leaves the chat for everyone.
  if (me.hideAiCards || s.status === 'dismissed') return null;

  if (s.status !== 'open') {
    const who = members.data?.find((m) => m.user_id === s.acted_by)?.display_name ?? t('common.formerMember');
    return (
      <p className="mt-1 flex items-center gap-2 text-sm text-muted">
        <Sparkles className="h-4 w-4" aria-hidden />
        {t('ai.place.addedBy', { name: who })}
      </p>
    );
  }

  const dismiss = async () => {
    setBusy(true);
    try {
      await rpc('dismiss_suggestion', { p_id: s.id });
      await queryClient.invalidateQueries({ queryKey: ['ai_suggestions'] });
    } catch (e) {
      toast.error(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label={t('ai.card.label')}
      className="mt-2 flex max-w-prose flex-col gap-2 rounded-lg border-2 border-dashed border-primary/50 bg-surface p-3"
    >
      <p className="flex items-start gap-2">
        <Sparkles className="mt-1 h-4 w-4 shrink-0" aria-hidden />
        <span>
          {/* DEC-46: a card named by its Google Maps link asks about the place, not the link. */}
          {looksLikeMapsLink(s.title) ? t('ai.place.askLink') : t('ai.place.ask', { name: s.title })}
          {s.details.address ? <span className="block text-sm text-muted">{s.details.address}</span> : null}
        </span>
      </p>
      {messageDeleted ? <p className="text-sm text-muted">{t('ai.card.messageDeleted')}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={messageDeleted || busy} onClick={() => navigate(`/location?suggestion=${s.id}`)}>
          <MapPin className="h-4 w-4" aria-hidden />
          {t('ai.place.add')}
        </Button>
        <Button size="sm" variant="secondary" loading={busy} disabled={messageDeleted} onClick={() => void dismiss()}>
          {t('ai.card.dismiss')}
        </Button>
      </div>
    </section>
  );
}
