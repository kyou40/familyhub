-- Colour themes (DEC-23): each member picks a macaron colour; macaron blue is the default.
alter table public.profiles
  add column theme text not null default 'blue'
  check (theme in ('blue', 'rose', 'mint', 'lavender', 'peach', 'lemon'));

grant update (display_name, avatar_color, time_zone, language, text_size, theme, notification_prefs,
              quiet_hours, show_med_titles_in_push, hide_ai_cards, ai_events_without_asking,
              med_notice_ack_at)
  on public.profiles to authenticated;
