import { Outlet, Route, Routes } from 'react-router-dom';
import { LoginPage } from '@/features/auth/LoginPage';
import { SignupPage } from '@/features/auth/SignupPage';
import { VerifyPage } from '@/features/auth/VerifyPage';
import { ResetPage } from '@/features/auth/ResetPage';
import { WelcomePage } from '@/features/family/WelcomePage';
import { JoinPage } from '@/features/family/JoinPage';
import { AppShell } from '@/components/layout/AppShell';
import { PlaceholderPage } from '@/components/layout/PlaceholderPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { ProfilePage } from '@/features/profile/ProfilePage';
import { useAuth } from '@/features/auth/SessionContext';
import { ChatHome } from '@/features/chat/ChatHome';
import { CalendarPage } from '@/features/calendar/CalendarPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { LocationPage } from '@/features/location/LocationPage';
import { WhoCanSeePage } from '@/features/settings/WhoCanSeePage';
import { NotificationsPage } from '@/features/notifications/NotificationsPage';
import { DevicesSection } from '@/features/notifications/DevicesSection';

/** Family pages share the shell; a member without a family only reaches settings (C.1). */
function ShellLayout() {
  const { me } = useAuth();
  if (!me?.familyId) return <Outlet />;
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}

export function AppRoutes() {
  return (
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
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/settings/who-can-see" element={<WhoCanSeePage />} />
        <Route path="/settings" element={<SettingsPage devices={<DevicesSection />} />} />
        <Route path="*" element={<PlaceholderPage titleKey="errors.not_found.default" />} />
      </Route>
    </Routes>
  );
}
