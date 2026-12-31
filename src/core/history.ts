import type { Entry, History } from './types';
import { episodesSeen } from './xp';

/** More than this much watching per real minute means the list was edited in bulk, not watched. */
const MAX_SPEED = 2;

export function dayKey(d: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/** Compare two looks at the list and record what only a comparison can show. */
export function updateHistory(
  history: History, before: Entry[] | null, after: Entry[], lastLook: Date | null, now: Date,
): History {
  const paused = new Set(history.pausedIds);
  for (const e of after) if (e.status === 'on_hold' || e.status === 'dropped') paused.add(e.id);

  const daily = { ...history.daily };
  if (before && lastLook) {
    const old = new Map(before.map(e => [e.id, episodesSeen(e)]));
    const elapsed = (now.getTime() - lastLook.getTime()) / 60000;
    let gained = 0;
    for (const e of after) {
      if (history.importedIds.includes(e.id)) continue;
      const delta = episodesSeen(e) - (old.get(e.id) ?? 0);
      // The +1 covers an episode that started before the last look.
      if (delta > 0 && (delta - 1) * (e.minutes || 24) <= elapsed * MAX_SPEED) gained += delta;
    }
    if (gained) daily[dayKey(now)] = (daily[dayKey(now)] ?? 0) + gained;
  }
  return { ...history, pausedIds: [...paused], daily };
}
