import { supabase } from '@/lib/supabase';
import { unwrap } from '@/lib/rpc';
import type { AvatarColor, TextSize, Theme } from '@shared/limits';
import type { NotificationPrefs, QuietHours } from '@/features/auth/useSession';

export type ProfilePatch = Partial<{
  display_name: string;
  avatar_color: AvatarColor;
  time_zone: string;
  text_size: TextSize;
  theme: Theme;
  notification_prefs: NotificationPrefs;
  quiet_hours: QuietHours;
  show_med_titles_in_push: boolean;
  hide_ai_cards: boolean;
  ai_events_without_asking: boolean;
  med_notice_ack_at: string;
}>;

/** Saves own profile fields; other devices refresh through the user signal (FR-105). */
export async function updateMe(userId: string, patch: ProfilePatch): Promise<void> {
  unwrap(await supabase.from('profiles').update(patch).eq('id', userId));
}
