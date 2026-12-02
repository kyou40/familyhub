import { useEffect, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from './SessionContext';
import { PENDING_INVITE_KEY, resolveRoute } from './routeGuard';
import { applyTheme } from '@/lib/theme';

export function Splash() {
  const { t } = useTranslation();
  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center gap-2"
      role="status"
      aria-live="polite"
    >
      <span className="text-2xl font-semibold">{t('app.name')}</span>
      <span className="text-muted">{t('common.loading')}</span>
    </div>
  );
}

/** Applies FR-010 routing to every route. */
export function AuthGate({ children }: { children: ReactNode }) {
  const { session, me, loading } = useAuth();
  const location = useLocation();

  // Keep an invite code from a link so it survives sign-up and verification (FR-015).
  useEffect(() => {
    const m = /^\/join\/([A-Za-z0-9]{8})$/.exec(location.pathname);
    if (m?.[1]) localStorage.setItem(PENDING_INVITE_KEY, m[1].toUpperCase());
  }, [location.pathname]);

  useEffect(() => {
    const textSize = me?.textSize ?? 'normal';
    document.documentElement.dataset.textSize = textSize;
  }, [me?.textSize]);

  // DEC-23: the member's colour theme; remembered on the device so the next load starts in it.
  useEffect(() => {
    if (!me) return;
    applyTheme(me.theme);
  }, [me]);

  if (loading) return <Splash />;

  const target = resolveRoute({
    hasSession: Boolean(session),
    emailConfirmed: me?.emailConfirmed ?? false,
    familyId: me?.familyId ?? null,
    pendingInvite: localStorage.getItem(PENDING_INVITE_KEY),
    path: location.pathname,
  });
  if (target && target !== location.pathname) return <Navigate to={target} replace />;
  return <>{children}</>;
}
