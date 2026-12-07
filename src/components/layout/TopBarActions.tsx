import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/ui/avatar';
import { useMe } from '@/features/auth/SessionContext';
import { Bell } from '@/features/notifications/Bell';
import { SpaceButton } from '@/features/space/SpaceButton';

/** Family space (DEC-45), bell with unread count, and the member's avatar, which opens Profile and settings (F.2, DEC-28). */
export function TopBarActions() {
  const { t } = useTranslation();
  const me = useMe();
  return (
    <>
      {me.familyId ? <SpaceButton /> : null}
      {me.familyId ? <Bell /> : null}
      <Link
        to="/profile"
        className="flex min-h-touch min-w-touch items-center justify-center rounded-full"
        aria-label={`${t('nav.account')}: ${me.displayName}`}
      >
        <Avatar name={me.displayName} color={me.avatarColor} size="sm" />
      </Link>
    </>
  );
}
