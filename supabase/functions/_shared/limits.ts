// Every product limit in one place (spec Global Constraints). Runtime-agnostic:
// imported by the browser (via @shared), Edge Functions and tests.

export const LIMITS = {
  displayName: { min: 2, max: 50 },
  familyName: { min: 2, max: 60 },
  message: { min: 1, max: 1000 },
  reminderTitle: { min: 1, max: 120 },
  reminderNote: { max: 300 },
  eventTitle: { min: 1, max: 120 },
  eventDescription: { max: 1000 },
  eventPlace: { max: 120 },
  quickAddText: { min: 1, max: 300 },
  password: { min: 8, max: 72 },
  pinnedMessages: 3,
  familyMembers: 20,
  activeInvites: 10,
  inviteDays: 7,
  inviteCodeLength: 8,
  wrongInviteCodesPerHour: 5,
  chatMessagesPerMinute: 30,
  chatPageSize: 30,
  quickAddPerMemberPerDay: 20,
  quickAddEventsMax: 3,
  translatePerMemberPerDay: 50,
  /** @AI answers (DEC-25). */
  aiRepliesPerMemberPerDay: 30,
  aiRepliesPerFamilyPerDay: 100,
  aiReplyMax: 1000,
  voiceMaxSeconds: 120,
  albumPhotosPerFamily: 1000,
  albumUploadBytes: 15 * 1024 * 1024,
  /** Chat videos are sent as recorded (DEC-25); matches the chat-video bucket limit. */
  chatVideoBytes: 50 * 1024 * 1024,
  aiChecksPerFamilyPerDay: 200,
  cardsPerFamilyPerHour: 5,
  cardsPerCheck: 2,
  aiContextMessages: 10,
  aiDebounceMs: 5000,
  aiHandOverMaxMs: 15000,
  pushDevicesPerMember: 5,
  openRemindersPerFamily: 300,
  missedAfterMinutes: 30,
  doneLateHours: 24,
  schedulerCatchUpMinutes: 15,
  pushRetryMinutes: [1, 5, 15] as const,
  locationMinIntervalMs: 60_000,
  locationStaleMinutes: 15,
  locationAccuracyCircleMeters: 100,
  resendCooldownSeconds: 60,
  reminderMaxYearsAhead: 2,
  intervalDays: { min: 2, max: 30 },
} as const;

export const INVITE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export const AVATAR_COLORS = [
  'sky',
  'teal',
  'green',
  'amber',
  'orange',
  'rose',
  'violet',
  'slate',
] as const;
export const FAMILY_COLORS = [...AVATAR_COLORS, 'blue', 'lime', 'pink', 'stone'] as const;
export type AvatarColor = (typeof AVATAR_COLORS)[number];
export type FamilyColor = (typeof FAMILY_COLORS)[number];

/** Background colours for avatars; text on them is always #1F2933. */
export const COLOR_HEX: Record<FamilyColor, string> = {
  sky: '#7DD3FC',
  teal: '#5EEAD4',
  green: '#86EFAC',
  amber: '#FCD34D',
  orange: '#FDBA74',
  rose: '#FDA4AF',
  violet: '#C4B5FD',
  slate: '#CBD5E1',
  blue: '#93C5FD',
  lime: '#BEF264',
  pink: '#F9A8D4',
  stone: '#D6D3D1',
};

export const DEFAULT_TIME_ZONE = 'Asia/Kuala_Lumpur';
export const TEXT_SIZES = ['normal', 'large', 'xlarge'] as const;
export type TextSize = (typeof TEXT_SIZES)[number];
/** Macaron colour themes (DEC-23); blue is the default. */
export const THEMES = ['blue', 'rose', 'mint', 'lavender', 'peach', 'lemon'] as const;
export type Theme = (typeof THEMES)[number];
export const THEME_HEX: Record<Theme, string> = {
  blue: '#9FCFF2',
  rose: '#F4B6CB',
  mint: '#9DDFC0',
  lavender: '#C7B5EE',
  peach: '#FFBF94',
  lemon: '#F5DF6B',
};

/** Character count in Unicode code points, matching Postgres char_length. */
export function charLength(s: string): number {
  return [...s].length;
}
