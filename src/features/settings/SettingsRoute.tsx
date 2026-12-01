import { DevicesSection } from '@/features/notifications/DevicesSection';
import { SettingsPage } from './SettingsPage';

/** Settings with this device's notification controls (one lazily loaded chunk). */
export function SettingsRoute() {
  return <SettingsPage devices={<DevicesSection />} />;
}
