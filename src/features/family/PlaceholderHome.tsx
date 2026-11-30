import { useTranslation } from 'react-i18next';
import { Avatar, FamilyAvatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { useMe } from '@/features/auth/SessionContext';
import { signOut } from '@/features/auth/api';
import { formatDateTime } from '@/lib/time';
import { useFamily, useMembers } from './api';
import { InvitesPanel } from './InvitesPanel';

// Temporary Day 1 landing page: family, members and invites. The app shell
// and Home chat (Tasks 7 to 10) replace it; the pieces move to Settings.
export function PlaceholderHome() {
  const { t } = useTranslation();
  const me = useMe();
  const family = useFamily();
  const members = useMembers();
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 p-4 sm:p-6">
      {family.data ? (
        <header className="flex items-center gap-3">
          <FamilyAvatar
            name={family.data.name}
            kind={family.data.avatar_kind}
            value={family.data.avatar_value}
            size="lg"
          />
          <h1 className="text-2xl font-semibold">{family.data.name}</h1>
        </header>
      ) : null}
      <section aria-labelledby="members-heading" className="flex flex-col gap-2">
        <h2 id="members-heading" className="text-lg font-semibold">
          {t('family.members.title')}
        </h2>
        <ul className="flex flex-col gap-2">
          {members.data?.map((m) => (
            <li key={m.user_id} className="flex items-center gap-3">
              <Avatar name={m.display_name} color={m.avatar_color} />
              <span>
                {m.display_name}
                {m.user_id === me.id ? ` (${t('common.you')})` : ''}
              </span>
              <span className="text-sm text-muted">
                {t('family.members.joined', { date: formatDateTime(m.joined_at, me.timeZone) })}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <InvitesPanel userId={me.id} timeZone={me.timeZone} />
      <Button variant="secondary" className="self-start" onClick={() => void signOut()}>
        {t('auth.verify.logout')}
      </Button>
    </div>
  );
}
