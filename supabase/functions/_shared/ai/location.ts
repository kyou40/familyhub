// Location requests (DEC-22): when a new chat message asks where a family member is,
// the AI posts a card asking that member, in words, whether to share their location.
// Runtime-agnostic and pure. Nothing is shared without the member's own tap.

export type LocationRequest = { person: string; source: number };

export type LocationContext = {
  /** First name → user id. */
  memberFirstNames: Record<string, string>;
  /** Per message sent: its text, sender's first name, and first names it @mentions. */
  messages: { text: string; from: string | null; mentions: string[] }[];
  /** Index of the first new message; older ones were checked before. */
  firstNew: number;
};

/**
 * "Where are you" in the ways a Malaysian family writes it: English, Malay, Chinese
 * and Tamil, plus the usual chat shorthand.
 */
const CUES = [
  /\bwhere\s*(are|r|r?u|ru)\b/i,
  // Phone keyboards type a curly apostrophe (’) as often as a straight one.
  /\bwhere(['’]?re| is| you| u)\b/i,
  /\bwhere\s+(is|are)\b.*\?/i,
  /\b(reached|arrived)\s*(yet|already|home)?\s*\?/i,
  /\b(on (the|your) way|otw)\s*\?/i,
  /\b(eta|when.*(home|back|reach|arrive))\b/i,
  /\b(kat|di|dekat|dkt)\s*mana\b/i,
  /\bdah\s+sampai\b/i,
  /在哪|在哪里|在哪裡|到了吗|到了沒|到家了吗/,
  /எங்கே|எங்க இருக்க/,
];

export function asksWhereabouts(text: string): boolean {
  return CUES.some((re) => re.test(text));
}

/** The member label the AI named: the whole name first (two members may share a first name, review M5), then its first word. */
function firstNameOf(name: unknown, members: Record<string, string>): string | null {
  if (typeof name !== 'string') return null;
  const whole = name.trim().replace(/^@/, '').replace(/\s+/g, ' ');
  const find = (n: string) => Object.keys(members).find((k) => k.toLowerCase() === n.toLowerCase()) ?? null;
  return find(whole) ?? find(whole.split(' ')[0] ?? '');
}

function named(text: string, name: string): boolean {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\p{L}])@?${escaped}($|[^\\p{L}])`, 'iu').test(text);
}

/**
 * Keeps the AI's location requests that are grounded: from a new message, for a member
 * who is mentioned or named in it, who is not the sender, and the message asks where.
 */
export function validateLocationRequests(raw: unknown, ctx: LocationContext): LocationRequest[] {
  const list = (raw as { suggestions?: unknown } | null)?.suggestions;
  if (!Array.isArray(list)) return [];
  const out: LocationRequest[] = [];
  for (const s of list as Record<string, unknown>[]) {
    if (!s || s.kind !== 'location_request') continue;
    const source = typeof s.source === 'number' && Number.isInteger(s.source) ? s.source : -1;
    const msg = ctx.messages[source];
    if (!msg || source < ctx.firstNew) continue;
    const person = firstNameOf(s.person, ctx.memberFirstNames);
    if (!person || person === msg.from) continue;
    if (!msg.mentions.includes(person) && !named(msg.text, person)) continue;
    if (!asksWhereabouts(msg.text)) continue;
    if (out.some((o) => o.person === person && o.source === source)) continue;
    out.push({ person, source });
  }
  return out;
}

/** When the model misses it: a new message that @mentions someone and asks where they are. */
export function fallbackLocationRequests(ctx: LocationContext): LocationRequest[] {
  const out: LocationRequest[] = [];
  ctx.messages.forEach((m, source) => {
    if (source < ctx.firstNew || !asksWhereabouts(m.text)) return;
    for (const person of m.mentions) {
      if (person !== m.from && ctx.memberFirstNames[person]) out.push({ person, source });
    }
  });
  return out;
}

export function mergeRequests(a: LocationRequest[], b: LocationRequest[]): LocationRequest[] {
  const out = [...a];
  for (const r of b) if (!out.some((o) => o.person === r.person && o.source === r.source)) out.push(r);
  return out.slice(0, 3);
}
