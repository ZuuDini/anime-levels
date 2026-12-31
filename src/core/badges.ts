import rules from '../../config/rules.json';
import type { Entry, History, TagMap } from './types';

export interface Badge { id: string; name: string; how: string; progress: number; need: number; earned: boolean }

type Rule = { id: string; name: string; how: string; kind: string; need: number; value?: string; minRank?: number };

function progressOf(rule: Rule, finished: Entry[], tags: TagMap, history: History): number {
  switch (rule.kind) {
    case 'genre':
      return finished.filter(e => e.genres.includes(rule.value!)).length;
    case 'tag':
      return finished.filter(e =>
        tags[e.id]?.some(t => t.name === rule.value && t.rank >= (rule.minRank ?? 0))).length;
    case 'finished':
      return finished.length;
    case 'decades':
      return new Set(finished.filter(e => e.year).map(e => Math.floor(e.year! / 10))).size;
    case 'comeback':
      return finished.filter(e => history.pausedIds.includes(e.id) && !history.importedIds.includes(e.id)).length;
    case 'day':
      return Math.max(0, ...Object.values(history.daily));
    default:
      throw new Error(`Unknown badge kind: ${rule.kind}`);
  }
}

export function badges(list: Entry[], tags: TagMap, history: History): Badge[] {
  const finished = list.filter(e => e.status === 'completed' || e.rewatching);
  return (rules.badges as Rule[]).map(rule => {
    const progress = progressOf(rule, finished, tags, history);
    return { id: rule.id, name: rule.name, how: rule.how, need: rule.need, progress, earned: progress >= rule.need };
  });
}
