export type Status = 'watching' | 'completed' | 'on_hold' | 'dropped' | 'plan_to_watch';

export interface Entry {
  id: number;
  title: string;
  /** 0 when MyAnimeList doesn't know the total yet. */
  episodes: number;
  minutes: number;
  genres: string[];
  year: number | null;
  status: Status;
  watched: number;
  rewatching: boolean;
  score: number;
  updatedAt: string;
}

export interface Tag { name: string; rank: number; spoiler: boolean }
export type TagMap = Record<number, Tag[]>;

/** Things a single snapshot of the list can't tell us. */
export interface History {
  pausedIds: number[];
  /** Local day (YYYY-MM-DD) -> episodes watched that day. */
  daily: Record<string, number>;
  /** Shows added through the catch-up screen: never recent, never a marathon. */
  importedIds: number[];
  badgeDates: Record<string, string>;
}

export const emptyHistory = (): History => ({ pausedIds: [], daily: {}, importedIds: [], badgeDates: {} });
