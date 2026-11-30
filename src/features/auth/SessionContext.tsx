import { createContext, useContext, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { useSession, type Me } from './useSession';

type SessionValue = { session: Session | null; me: Me | null; loading: boolean };

const SessionContext = createContext<SessionValue>({ session: null, me: null, loading: true });

export function SessionProvider({ children }: { children: ReactNode }) {
  const value = useSession();
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useAuth(): SessionValue {
  return useContext(SessionContext);
}

/** The signed-in member; only call inside routes that require a session. */
export function useMe(): Me {
  const { me } = useContext(SessionContext);
  if (!me) throw new Error('useMe() used outside a signed-in route');
  return me;
}
