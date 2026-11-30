import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Copy, Share2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/field';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';
import { toAppError } from '@/lib/errors';
import { formatDateTime } from '@/lib/time';
import { createInvite, joinLink, revokeInvite, useMyInvites, type Invite } from './api';

export function InvitesPanel({ userId, timeZone }: { userId: string; timeZone: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const invites = useMyInvites(userId);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<Invite | null>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['invites'] });

  const onCreate = async () => {
    setBusy(true);
    setError(null);
    try {
      await createInvite();
      await refresh();
    } catch (e) {
      setError(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };

  const onCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
    } catch {
      setCopied(null);
    }
  };

  const onShare = async (invite: Invite) => {
    const link = joinLink(invite.code);
    const text = t('family.invites.shareText', { link, code: invite.code });
    if (navigator.share) {
      try {
        await navigator.share({ text });
      } catch {
        /* the member closed the share sheet */
      }
    } else {
      await onCopy(text, `share-${invite.id}`);
    }
  };

  const onRevoke = async () => {
    if (!revoking) return;
    setBusy(true);
    try {
      await revokeInvite(revoking.id);
      setRevoking(null);
      await refresh();
    } catch (e) {
      setError(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="invites-heading" className="flex flex-col gap-3">
      <h2 id="invites-heading" className="text-lg font-semibold">
        {t('family.invites.title')}
      </h2>
      <p className="text-muted">{t('family.invites.intro')}</p>
      <Button onClick={onCreate} loading={busy && !revoking} className="self-start">
        {t('family.invites.create')}
      </Button>
      <FormAlert message={error} />
      {invites.data && invites.data.length === 0 ? (
        <p className="text-muted">{t('family.invites.none')}</p>
      ) : null}
      <ul className="flex flex-col gap-3">
        {invites.data?.map((inv) => {
          const link = joinLink(inv.code);
          return (
            <li key={inv.id} className="flex flex-col gap-2 rounded-lg border-2 border-border p-3">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-sm text-muted">{t('family.invites.code')}</span>
                <span className="font-mono text-xl tracking-widest">{inv.code}</span>
              </div>
              <div className="break-all text-sm">
                <span className="text-muted">{t('family.invites.link')}: </span>
                {link}
              </div>
              <div className="text-sm text-muted">
                {t('family.invites.expires', { date: formatDateTime(inv.expires_at, timeZone) })}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => void onCopy(link, inv.id)}>
                  <Copy className="h-4 w-4" aria-hidden />
                  {copied === inv.id ? t('common.copied') : t('common.copy')}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => void onShare(inv)}>
                  <Share2 className="h-4 w-4" aria-hidden />
                  {t('common.share')}
                </Button>
                <Button size="sm" variant="text" onClick={() => setRevoking(inv)}>
                  <Trash2 className="h-4 w-4" aria-hidden />
                  {t('family.invites.revoke')}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
      <ConfirmDialog
        open={Boolean(revoking)}
        onOpenChange={(o) => !o && setRevoking(null)}
        title={t('family.invites.revokeTitle')}
        body={t('family.invites.revokeBody', { code: revoking?.code ?? '' })}
        confirmLabel={t('family.invites.revoke')}
        busy={busy}
        onConfirm={() => void onRevoke()}
      />
    </section>
  );
}
