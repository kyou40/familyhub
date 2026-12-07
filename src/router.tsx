import { lazy, Suspense, type ComponentType } from 'react';
import { Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AppShell } from '@/components/layout/AppShell';
import { PlaceholderPage } from '@/components/layout/PlaceholderPage';
import { useAuth } from '@/features/auth/SessionContext';
import { ChatHome } from '@/features/chat/ChatHome';
import { AppErrorBoundary } from '@/components/feedback/AppErrorBoundary';
import { retryImport } from '@/lib/chunkReload';

// NFR-02: Home loads with the app (members land there); every other page, Login
// included, is its own chunk, fetched when it is first opened. A chunk removed by a
// release reloads the app once (DEC-40).
const page = (load: () => Promise<Record<string, unknown>>, name: string) => {
  const fetchChunk = retryImport(load);
  return lazy(async () => ({ default: (await fetchChunk())[name] as ComponentType }));
};

const LoginPage = page(() => import('@/features/auth/LoginPage'), 'LoginPage');
const SignupPage = page(() => import('@/features/auth/SignupPage'), 'SignupPage');
const VerifyPage = page(() => import('@/features/auth/VerifyPage'), 'VerifyPage');
const ResetPage = page(() => import('@/features/auth/ResetPage'), 'ResetPage');
const WelcomePage = page(() => import('@/features/family/WelcomePage'), 'WelcomePage');
const JoinPage = page(() => import('@/features/family/JoinPage'), 'JoinPage');
const SettingsRoute = page(() => import('@/features/settings/SettingsRoute'), 'SettingsRoute');
const FamilySettingsPage = page(() => import('@/features/settings/FamilySettingsPage'), 'FamilySettingsPage');
const CalendarPage = page(() => import('@/features/calendar/CalendarPage'), 'CalendarPage');
const DashboardPage = page(() => import('@/features/dashboard/DashboardPage'), 'DashboardPage');
const LocationPage = page(() => import('@/features/location/LocationPage'), 'LocationPage');
const AlbumPage = page(() => import('@/features/album/AlbumPage'), 'AlbumPage');
const VaultPage = page(() => import('@/features/vault/VaultPage'), 'VaultPage');
const WhoCanSeePage = page(() => import('@/features/settings/WhoCanSeePage'), 'WhoCanSeePage');
const NotificationsPage = page(() => import('@/features/notifications/NotificationsPage'), 'NotificationsPage');

function Loading() {
  const { t } = useTranslation();
  return (
    <p role="status" className="p-6 text-muted">
      {t('common.loading')}
    </p>
  );
}

/** Family pages share the shell; a member without a family only reaches settings (C.1). */
function ShellLayout() {
  const { me } = useAuth();
  const { pathname } = useLocation();
  if (!me?.familyId) return <Outlet />;
  // Home (chat + reminders panel) fills the window; reading pages keep a comfortable width.
  return (
    <AppShell wide={pathname === '/'}>
      {/* DEC-40: a page error keeps the shell and its navigation, never a white page. */}
      <AppErrorBoundary>
        <Suspense fallback={<Loading />}>
          <Outlet />
        </Suspense>
      </AppErrorBoundary>
    </AppShell>
  );
}

export function AppRoutes() {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/verify" element={<VerifyPage />} />
        <Route path="/reset" element={<ResetPage />} />
        <Route path="/welcome" element={<WelcomePage />} />
        <Route path="/join/:code" element={<JoinPage />} />
        <Route element={<ShellLayout />}>
          <Route index element={<ChatHome />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/location" element={<LocationPage />} />
          <Route path="/album" element={<AlbumPage />} />
          <Route path="/vault" element={<VaultPage />} />
          <Route path="/profile" element={<SettingsRoute />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/settings/who-can-see" element={<WhoCanSeePage />} />
          <Route path="/settings" element={<SettingsRoute />} />
          <Route path="/family" element={<FamilySettingsPage />} />
          <Route path="*" element={<PlaceholderPage titleKey="errors.not_found.default" />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
