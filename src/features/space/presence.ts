import type { Signal, SpaceMember } from './mesh';

/** Everyone in the family space, from Realtime presence state, once each, by name. */
export function presenceMembers(state: Record<string, Partial<SpaceMember>[]>): SpaceMember[] {
  const bySid = new Map<string, SpaceMember>();
  for (const metas of Object.values(state)) {
    for (const meta of metas) {
      if (!meta.sid || !meta.userId || !meta.name) continue;
      bySid.set(meta.sid, {
        sid: meta.sid,
        userId: meta.userId,
        name: meta.name,
        color: meta.color ?? 'slate',
        muted: Boolean(meta.muted),
        camera: Boolean(meta.camera),
      });
    }
  }
  return [...bySid.values()].sort((a, b) => a.name.localeCompare(b.name) || a.sid.localeCompare(b.sid));
}

/**
 * Signals made close together (network candidates come in bursts) go out as one Realtime
 * message, to stay well under the per-second message limits.
 */
export function batchSignals(send: (batch: Signal[]) => void, ms = 100): (s: Signal) => void {
  let queue: Signal[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  return (s) => {
    queue.push(s);
    timer ??= setTimeout(() => {
      timer = null;
      const batch = queue;
      queue = [];
      send(batch);
    }, ms);
  };
}
