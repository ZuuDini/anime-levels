import type { Entry } from '../src/core/types';

export const show = (over: Partial<Entry> = {}): Entry => ({
  id: 1, title: 'Show', episodes: 12, minutes: 24, genres: ['Action'], year: 2020,
  status: 'completed', watched: 12, rewatching: false, score: 0,
  updatedAt: '2026-01-01T00:00:00Z', ...over,
});
