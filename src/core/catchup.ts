import type { Status } from './types';

/** What MyAnimeList says about one show right now. */
export interface Current {
  title: string;
  total: number;
  airing: string;
  mine: { status: Status; watched: number; rewatching: boolean } | null;
}

export type Decision =
  | { write: true; body: { status: 'completed'; num_watched_episodes: number } }
  | { write: false; reason: string };

/** Decide whether marking a show finished is safe. Never lowers progress and never sends a score. */
export function planWrite({ total, airing, mine }: Omit<Current, 'title'>): Decision {
  const skip = (reason: string): Decision => ({ write: false, reason });
  if (airing !== 'finished_airing') return skip('Still airing');
  if (!total) return skip('Episode count unknown');
  if (mine?.rewatching) return skip('You are rewatching it');
  if (mine?.status === 'completed') return skip('Already finished');
  if (mine && mine.watched > total) return skip('Your list has more episodes than the show');
  return { write: true, body: { status: 'completed', num_watched_episodes: total } };
}
