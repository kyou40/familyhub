// How members are named to the AI and on AI cards (review M5). Each member gets a label
// no one else in the family has: the first name when it is the only one, the full name
// when two members share a first name, and a number when whole names are the same too.
// Labels map back to exactly one member. Runtime-agnostic: Edge Functions and the app.

const squash = (s: string) => s.trim().replace(/\s+/g, ' ');

export function memberLabels(people: { id: string; display_name: string }[]): Record<string, string> {
  const sorted = [...people].sort((a, b) => a.id.localeCompare(b.id));
  const firstOf = (p: { display_name: string }) => squash(p.display_name).split(' ')[0] || squash(p.display_name);
  const firstCount = new Map<string, number>();
  for (const p of sorted) {
    const k = firstOf(p).toLowerCase();
    firstCount.set(k, (firstCount.get(k) ?? 0) + 1);
  }
  const labels: Record<string, string> = {};
  const taken = new Set<string>();
  for (const p of sorted) {
    const first = firstOf(p);
    const base = (firstCount.get(first.toLowerCase()) ?? 0) > 1 ? squash(p.display_name) || first : first;
    let label = base;
    for (let n = 2; taken.has(label.toLowerCase()); n += 1) label = `${base} ${n}`;
    taken.add(label.toLowerCase());
    labels[p.id] = label;
  }
  return labels;
}
