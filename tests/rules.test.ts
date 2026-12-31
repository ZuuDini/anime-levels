import { describe, expect, it } from 'vitest';
import { entryXp, episodesSeen, levelFor, totalXp, titleFor } from '../src/core/xp';
import { skillXp } from '../src/core/skills';
import { badges } from '../src/core/badges';
import { updateHistory } from '../src/core/history';
import { emptyHistory } from '../src/core/types';
import { show } from './helpers';

describe('xp', () => {
  it('gives 10 per normal episode plus 50 for finishing', () => {
    expect(entryXp(show())).toBe(170);
    expect(entryXp(show({ status: 'watching', watched: 5 }))).toBe(50);
  });
  it('scales by length, so a movie beats one episode', () => {
    expect(entryXp(show({ episodes: 1, watched: 1, minutes: 120 }))).toBe(100);
  });
  it('uses the normal length when the length is unknown', () => {
    expect(entryXp(show({ minutes: 0 }))).toBe(170);
  });
  it('gives nothing for planned shows and keeps dropped episodes', () => {
    expect(entryXp(show({ status: 'plan_to_watch', watched: 0 }))).toBe(0);
    expect(entryXp(show({ status: 'dropped', watched: 3 }))).toBe(30);
  });
  it('does not lose or gain XP on a rewatch', () => {
    expect(entryXp(show({ rewatching: true, watched: 2 }))).toBe(170);
    expect(episodesSeen(show({ rewatching: true, watched: 2 }))).toBe(12);
  });
  it('gives the same total however often it is calculated', () => {
    const list = [show(), show({ id: 2, status: 'watching', watched: 1 })];
    expect(totalXp(list)).toBe(180);
    expect(totalXp(list)).toBe(180);
  });
});

describe('levels', () => {
  const curve = { firstCost: 100, costStep: 15 };
  it('starts at 1 and each level costs more', () => {
    expect(levelFor(0, curve)).toEqual({ level: 1, into: 0, needed: 100 });
    expect(levelFor(99, curve).level).toBe(1);
    expect(levelFor(100, curve)).toEqual({ level: 2, into: 0, needed: 115 });
    expect(levelFor(215, curve).level).toBe(3);
  });
  it('picks the highest title reached', () => {
    expect(titleFor(1)).toBe('Newcomer');
    expect(titleFor(12)).toBe('Night Owl');
  });
});

describe('skills', () => {
  it('splits XP between skills without losing any', () => {
    const xp = skillXp([show({ genres: ['Action', 'Mecha', 'Sci-Fi', 'Drama', 'Shounen'] })]);
    expect(xp.Tech).toBeCloseTo(170 / 3);
    expect(Object.values(xp).reduce((a, b) => a + b, 0)).toBeCloseTo(170);
  });
  it('ignores shows with no matching genre', () => {
    expect(Object.values(skillXp([show({ genres: ['Gourmet'] })])).every(v => v === 0)).toBe(true);
  });
});

describe('badges', () => {
  const get = (id: string, list = [show()], tags = {}, h = emptyHistory()) =>
    badges(list, tags, h).find(b => b.id === id)!;
  const many = (n: number, over = {}) => Array.from({ length: n }, (_, i) => show({ id: i + 1, ...over }));

  it('Mecha Convert needs 3 finished mecha shows', () => {
    expect(get('mecha-convert', many(2, { genres: ['Mecha'] })).earned).toBe(false);
    expect(get('mecha-convert', many(3, { genres: ['Mecha'] })).earned).toBe(true);
    expect(get('mecha-convert', many(3, { genres: ['Mecha'], status: 'watching' })).earned).toBe(false);
  });
  it('Everyone Dies needs 5 strong Tragedy tags', () => {
    const tags = (rank: number) => Object.fromEntries([1, 2, 3, 4, 5].map(i => [i, [{ name: 'Tragedy', rank, spoiler: false }]]));
    expect(get('everyone-dies', many(5), tags(92)).earned).toBe(true);
    expect(get('everyone-dies', many(5), tags(30)).earned).toBe(false);
  });
  it('Centurion needs 100', () => {
    expect(get('centurion', many(99)).earned).toBe(false);
    expect(get('centurion', many(100)).earned).toBe(true);
  });
  it('Time Traveler needs 4 decades', () => {
    const years = (ys: number[]) => ys.map((year, i) => show({ id: i, year }));
    expect(get('time-traveler', years([1995, 1999, 2007, 2015])).earned).toBe(false);
    expect(get('time-traveler', years([1995, 2007, 2015, 2021])).earned).toBe(true);
  });
  it('Second Chance needs a real comeback, not a catch-up entry', () => {
    const h = { ...emptyHistory(), pausedIds: [1] };
    expect(get('second-chance', [show()], {}, h).earned).toBe(true);
    expect(get('second-chance', [show()], {}, { ...h, importedIds: [1] }).earned).toBe(false);
    expect(get('second-chance', [show({ status: 'dropped' })], {}, h).earned).toBe(false);
  });
  it('Marathoner uses the best single day', () => {
    expect(get('marathoner', [], {}, { ...emptyHistory(), daily: { a: 7, b: 7 } }).progress).toBe(7);
    expect(get('marathoner', [], {}, { ...emptyHistory(), daily: { a: 12 } }).earned).toBe(true);
  });
});

describe('history', () => {
  const t0 = new Date(2026, 0, 5, 12, 0);
  const later = (min: number) => new Date(t0.getTime() + min * 60000);
  const at = (watched: number, over = {}) => [show({ status: 'watching', watched, episodes: 24, ...over })];

  it('counts nothing on the first look', () => {
    expect(updateHistory(emptyHistory(), null, at(10), null, t0).daily).toEqual({});
  });
  it('adds new episodes to today', () => {
    const h = updateHistory(emptyHistory(), at(3), at(4), t0, later(30));
    expect(h.daily).toEqual({ '2026-01-05': 1 });
    expect(updateHistory(h, at(4), at(4), later(30), later(60)).daily).toEqual({ '2026-01-05': 1 });
  });
  it('ignores jumps nobody could have watched in the time', () => {
    expect(updateHistory(emptyHistory(), at(0), at(24), t0, later(30)).daily).toEqual({});
  });
  it('ignores catch-up entries', () => {
    const h = { ...emptyHistory(), importedIds: [1] };
    expect(updateHistory(h, [], at(1), t0, later(30)).daily).toEqual({});
  });
  it('remembers paused shows after they are finished', () => {
    const h = updateHistory(emptyHistory(), null, at(2, { status: 'dropped' }), null, t0);
    expect(updateHistory(h, at(2, { status: 'dropped' }), at(3), t0, later(30)).pausedIds).toEqual([1]);
  });
});
