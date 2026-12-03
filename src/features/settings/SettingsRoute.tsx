import { DevicesSection } from '@/features/notifications/DevicesSection';
import { ProfileSection } from '@/features/profile/ProfilePage';
import { SettingsPage } from './SettingsPage';

/** Profile and settings, with this device's notification controls (one lazily loaded chunk, DEC-28). */
export function SettingsRoute() {
  return <SettingsPage profile={<ProfileSection />} devices={<DevicesSection />} />;
}
