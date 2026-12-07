import { useAuth } from '@/features/auth/SessionContext';
import { useShares } from './api';

/** True while I am sharing my location with anyone (DEC-44: the Location tab says so). */
export function useAmSharing(): boolean {
  const { me } = useAuth();
  const shares = useShares();
  return Boolean(me?.familyId && shares.data?.some((s) => s.user_id === me.id));
}
