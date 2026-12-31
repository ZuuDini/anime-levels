import { emptyHistory, type Entry } from './core/types';
import type { Preview } from './api/mal';
import { planWrite } from './core/catchup';
import type { FinishResult, Request, State } from './state';

type Row = [number, string, number, string[], number, Entry['status']?, number?];
const rows: Row[] = [
  [41457, '86 EIGHTY-SIX', 11, ['Action', 'Drama', 'Mecha', 'Sci-Fi'], 2021],
  [22199, 'Akame ga Kill!', 24, ['Action', 'Fantasy'], 2014],
  [2001, 'Gurren Lagann', 27, ['Action', 'Adventure', 'Mecha', 'Sci-Fi'], 2007, 'watching', 9],
  [30, 'Neon Genesis Evangelion', 26, ['Mecha', 'Sci-Fi', 'Psychological', 'Drama'], 1995],
  [1575, 'Code Geass', 25, ['Action', 'Drama', 'Mecha', 'Sci-Fi'], 2006],
  [1535, 'Death Note', 37, ['Supernatural', 'Suspense', 'Psychological'], 2006],
  [20583, 'Haikyu!!', 25, ['Sports', 'Comedy'], 2014],
  [4224, 'Toradora!', 25, ['Romance', 'Drama', 'Comedy'], 2008, 'dropped', 4],
];
const demo: State = {
  clientId: 'demo', signedIn: true, error: null, lastLook: new Date().toISOString(), catchupTested: false,
  list: rows.map(([id, title, episodes, genres, year, status = 'completed', watched = episodes]) => ({
    id, title, episodes, minutes: 24, genres, year, status, watched, rewatching: false, score: 0, updatedAt: '',
  })),
  tags: { 41457: [{ name: 'Tragedy', rank: 92, spoiler: false }], 22199: [{ name: 'Tragedy', rank: 91, spoiler: false }] },
  history: { ...emptyHistory(), daily: { '2026-12-29': 7 }, badgeDates: { 'mecha-convert': '2026-12-29' } },
};

export async function demoSend(req: Request): Promise<State | FinishResult | Preview> {
  if (req.type === 'signOut') Object.assign(demo, { signedIn: false, list: null });
  if (req.type === 'signIn') demo.signedIn = true;
  if (req.type === 'setClientId') demo.clientId = req.clientId;
  if (req.type === 'preview') {
    const e = demo.list?.find(x => x.id === req.id);
    const mine = e ? { status: e.status, watched: e.watched, rewatching: false } : null;
    return { title: e?.title ?? `Show ${req.id}`, mine, decision: planWrite({ total: e?.episodes ?? 12, airing: 'finished_airing', mine }) };
  }
  if (req.type === 'finish') {
    demo.catchupTested = true;
    demo.history.importedIds.push(req.id);
    const mine = demo.list?.find(e => e.id === req.id);
    if (mine) Object.assign(mine, { status: 'completed', watched: mine.episodes });
    else {
      demo.list?.push({
        id: req.id, title: `Show ${req.id}`, episodes: 12, minutes: 24, genres: ['Action'], year: 2013,
        status: 'completed', watched: 12, rewatching: false, score: 0, updatedAt: '',
      });
    }
    return { ok: true };
  }
  return structuredClone(demo);
}
