import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { toAppError } from '@/lib/errors';
import type { TextSize, AvatarColor, Theme } from '@shared/limits';

export type NotificationPrefs = {
  missed: boolean;
  event: boolean;
  chat: boolean;
  chat_muted: boolean;
};
export type QuietHours = { start: string; end: string } | null;

export type Me = {
  id: string;
  email: string | null;
  displayName: string;
  avatarColor: AvatarColor;
  timeZone: string;
  textSize: TextSize;
  theme: Theme;
  emailConfirmed: boolean;
  familyId: string | null;
  isDemo: boolean;
  prefs: NotificationPrefs;
  quietHours: QuietHours;
  showMedTitlesInPush: boolean;
  hideAiCards: boolean;
  aiEventsWithoutAsking: boolean;
  medNoticeAckAt: string | null;
};

type ProfileRow = {
  id: string;
  display_name: string;
  avatar_color: AvatarColor;
  time_zone: string;
  text_size: TextSize;
  theme?: Theme;
  notification_prefs: NotificationPrefs;
  quiet_hours: QuietHours;
  show_med_titles_in_push: boolean;
  hide_ai_cards: boolean;
  ai_events_without_asking: boolean;
  med_notice_ack_at: string | null;
  is_demo: boolean;
};

export async function fetchMe(session: Session): Promise<Me> {
  const user = session.user;
  const [profile, member] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
    supabase.from('family_members').select('family_id, families(theme)').eq('user_id', user.id).maybeSingle(),
  ]);
  if (profile.error) throw toAppError(profile.error);
  if (member.error) throw toAppError(member.error);
  const p = profile.data as ProfileRow | null;
  return {
    id: user.id,
    email: user.email ?? null,
    displayName: p?.display_name ?? 'Member',
    avatarColor: p?.avatar_color ?? 'sky',
    timeZone: p?.time_zone ?? 'Asia/Kuala_Lumpur',
    textSize: p?.text_size ?? 'normal',
    // DEC-30: the colour theme is the family's.
    theme: (member.data as { families?: { theme?: Theme } | null } | null)?.families?.theme ?? p?.theme ?? 'blue',
    emailConfirmed: Boolean(user.email_confirmed_at),
    familyId: (member.data as { family_id: string } | null)?.family_id ?? null,
    isDemo: p?.is_demo ?? false,
    prefs: p?.notification_prefs ?? { missed: true, event: true, chat: true, chat_muted: false },
    quietHours: p?.quiet_hours ?? null,
    showMedTitlesInPush: p?.show_med_titles_in_push ?? false,
    hideAiCards: p?.hide_ai_cards ?? false,
    aiEventsWithoutAsking: p?.ai_events_without_asking ?? false,
    medNoticeAckAt: p?.med_notice_ack_at ?? null,
  };
}

/** The current session and the signed-in member's profile and family. */
export function useSession(): { session: Session | null; me: Me | null; loading: boolean } {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const queryClient = useQueryClient();

  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setReady(true);
      void queryClient.invalidateQueries({ queryKey: ['me'] });
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [queryClient]);

  const meQuery = useQuery({
    queryKey: ['me', session?.user.id ?? null],
    queryFn: () => fetchMe(session as Session),
    enabled: Boolean(session),
    staleTime: 30_000,
  });

  return {
    session,
    me: meQuery.data ?? null,
    loading: !ready || (Boolean(session) && meQuery.isPending),
  };
}
