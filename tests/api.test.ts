import { describe, expect, it, vi } from 'vitest';
import { authorizeUrl, codeFromRedirect, Mal, SignInNeeded, toEntry, type Tokens } from '../src/api/mal';
import { fetchTags } from '../src/api/anilist';
import { planWrite } from '../src/core/catchup';

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const store = (t: Tokens | null) => {
  let cur = t;
  return { clientId: async () => 'cid', get: async () => cur, set: async (n: Tokens | null) => { cur = n; }, peek: () => cur };
};
const good: Tokens = { access: 'A', refresh: 'R', expiresAt: 1e15 };

describe('safe writes', () => {
  const base = { total: 12, airing: 'finished_airing', mine: null };
  it('finishes a show that is missing or part way', () => {
    const body = { status: 'completed', num_watched_episodes: 12 };
    expect(planWrite(base)).toEqual({ write: true, body });
    expect(planWrite({ ...base, mine: { status: 'dropped', watched: 3, rewatching: false } })).toEqual({ write: true, body });
  });
  it.each([
    ['finished already', { mine: { status: 'completed' as const, watched: 12, rewatching: false } }],
    ['rewatching', { mine: { status: 'completed' as const, watched: 2, rewatching: true } }],
    ['would lower progress', { mine: { status: 'watching' as const, watched: 13, rewatching: false } }],
    ['still airing', { airing: 'currently_airing' }],
    ['unknown total', { total: 0 }],
  ])('skips when %s', (_n, over) => { expect(planWrite({ ...base, ...over }).write).toBe(false); });

  it('reads first, then sends only status and episode count', async () => {
    const http = vi.fn()
      .mockResolvedValueOnce(reply({ num_episodes: 12, status: 'finished_airing' }))
      .mockResolvedValueOnce(reply({ status: 'completed' }));
    await new Mal(store(good), http as any).finish(5);
    expect(http.mock.calls[0]![1].method).toBeUndefined();
    expect(http.mock.calls[1]![1].method).toBe('PATCH');
    expect(String(http.mock.calls[1]![1].body)).toBe('status=completed&num_watched_episodes=12');
  });
  it('previews the exact change without writing', async () => {
    const http = vi.fn().mockResolvedValue(reply({ title: 'T', num_episodes: 13, status: 'finished_airing' }));
    const p = await new Mal(store(good), http as any).preview(5);
    expect(p).toMatchObject({ title: 'T', mine: null, decision: { write: true, body: { num_watched_episodes: 13 } } });
    expect(http.mock.calls.every(c => c[1].method === undefined)).toBe(true);
  });
  it('sends no write when the fresh read says it is finished', async () => {
    const http = vi.fn().mockResolvedValue(reply({
      num_episodes: 12, status: 'finished_airing', my_list_status: { status: 'completed', num_episodes_watched: 12 } }));
    expect((await new Mal(store(good), http as any).finish(5)).write).toBe(false);
    expect(http).toHaveBeenCalledTimes(1);
  });
});

describe('sign-in', () => {
  it('uses the plain method', () => {
    const q = new URL(authorizeUrl('cid', 'https://x.chromiumapp.org/mal', 'v'.repeat(64), 's')).searchParams;
    expect(q.get('code_challenge')).toBe('v'.repeat(64));
    expect(q.get('code_challenge_method')).toBe('plain');
  });
  it('rejects a reply with the wrong state', () => {
    expect(codeFromRedirect('https://x/?code=c&state=s', 's')).toBe('c');
    expect(() => codeFromRedirect('https://x/?code=c&state=bad', 's')).toThrow();
  });
  it('renews an expired token once, even with two calls at the same time', async () => {
    const s = store({ ...good, expiresAt: 0 });
    const http = vi.fn(async (url: string) => url.endsWith('/token')
      ? reply({ access_token: 'B', refresh_token: 'R2', expires_in: 3600 }) : reply({ data: [], paging: {} }));
    const mal = new Mal(s, http as any);
    await Promise.all([mal.list(), mal.list()]);
    expect(http.mock.calls.filter(c => c[0].endsWith('/token'))).toHaveLength(1);
    expect(s.peek()).toMatchObject({ access: 'B', refresh: 'R2' });
  });
  it('asks for a new sign-in when renewal is refused', async () => {
    const s = store({ ...good, expiresAt: 0 });
    await expect(new Mal(s, (async () => reply({}, 401)) as any).list()).rejects.toBeInstanceOf(SignInNeeded);
    expect(s.peek()).toBeNull();
  });
  it('keeps you signed in when the site is only down', async () => {
    const s = store({ ...good, expiresAt: 0 });
    await expect(new Mal(s, (async () => reply({}, 503)) as any).list()).rejects.toThrow('503');
    expect(s.peek()).not.toBeNull();
  });
});

describe('reading', () => {
  it('follows every page and never sends the token elsewhere', async () => {
    const item = (id: number) => ({ node: { id, title: 't' }, list_status: { status: 'watching' } });
    const http = vi.fn()
      .mockResolvedValueOnce(reply({ data: [item(1)], paging: { next: 'https://api.myanimelist.net/v2/next' } }))
      .mockResolvedValueOnce(reply({ data: [item(2)], paging: { next: 'https://evil.example/x' } }));
    await expect(new Mal(store(good), http as any).list()).rejects.toThrow('Unexpected address');
    expect(http).toHaveBeenCalledTimes(2);
  });
  it('turns seconds into minutes and copes with missing fields', () => {
    expect(toEntry({ node: { id: 1, title: 't', average_episode_duration: 1440, start_date: '2007-04' }, list_status: { status: 'watching' } }))
      .toMatchObject({ minutes: 24, year: 2007, watched: 0, episodes: 0, genres: [] });
  });
  it('asks AniList only for unknown shows, 50 at a time', async () => {
    const http = vi.fn(async () => reply({ data: { Page: { media: [] } } }));
    const ids = Array.from({ length: 61 }, (_, i) => i + 1);
    const tags = await fetchTags(ids, { 1: [] }, http as any);
    expect(http).toHaveBeenCalledTimes(2);
    expect(tags[61]).toEqual([]);
  });
});
