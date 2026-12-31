import rules from '../../config/rules.json';
import type { Entry } from './types';

export interface Curve { firstCost: number; costStep: number }
export interface Level { level: number; into: number; needed: number }

/** Episodes watched at least once. During a rewatch the site's counter restarts, so use the total. */
export function episodesSeen(e: Entry): number {
  if (e.status === 'plan_to_watch' && !e.rewatching) return 0;
  if (e.status === 'completed' || e.rewatching) return Math.max(e.watched, e.episodes);
  return e.watched;
}

export function entryXp(e: Entry): number {
  const { perEpisode, standardMinutes, minScale, maxScale, finishBonus } = rules.xp;
  const scale = Math.min(maxScale, Math.max(minScale, (e.minutes || standardMinutes) / standardMinutes));
  const finished = e.status === 'completed' || e.rewatching;
  return Math.round(episodesSeen(e) * perEpisode * scale) + (finished ? finishBonus : 0);
}

export const totalXp = (list: Entry[]): number => list.reduce((sum, e) => sum + entryXp(e), 0);

export function levelFor(xp: number, curve: Curve = rules.level): Level {
  let level = 1;
  let into = Math.floor(xp);
  let needed = curve.firstCost;
  while (into >= needed) {
    into -= needed;
    level += 1;
    needed += curve.costStep;
  }
  return { level, into, needed };
}

export const titleFor = (level: number): string =>
  rules.titles.filter(t => t.level <= level).at(-1)?.title ?? '';
