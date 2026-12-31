import type { Entry, Status } from '../core/types';
import { planWrite, type Current, type Decision } from '../core/catchup';

const API = 'https://api.myanimelist.net/v2';
const AUTH = 'https://myanimelist.net/v1/oauth2';
const FIELDS = 'list_status,num_episodes,average_episode_duration,genres,start_season,start_date';

export interface Tokens { access: string; refresh: string; expiresAt: number }
export interface TokenStore {
  clientId(): Promise<string>;
  get(): Promise<Tokens | null>;
  set(t: Tokens | null): Promise<void>;
}
export interface Preview { title: string; mine: Current['mine']; decision: Decision }
export class SignInNeeded extends Error {
  constructor() { super('Please sign in to MyAnimeList again.'); }
}

export function authorizeUrl(clientId: string, redirect: string, verifier: string, state: string): string {
  // MyAnimeList only supports the "plain" method, so the challenge is the verifier itself.
  return `${AUTH}/authorize?` + new URLSearchParams({
    response_type: 'code', client_id: clientId, redirect_uri: redirect, state,
    code_challenge: verifier, code_challenge_method: 'plain',
  });
}

export function codeFromRedirect(url: string, state: string): string {
  const q = new URL(url).searchParams;
  if (q.get('error')) throw new Error(`MyAnimeList refused the sign-in: ${q.get('error')}`);
  if (q.get('state') !== state) throw new Error('Sign-in reply did not match the request. Try again.');
  const code = q.get('code');
  if (!code) throw new Error('MyAnimeList sent no sign-in code.');
  return code;
}

export class Mal {
  private refreshing: Promise<Tokens> | null = null;
  constructor(private store: TokenStore, private http: typeof fetch = (...a) => fetch(...a), private now = Date.now) {}

  exchange(code: string, verifier: string, redirect: string): Promise<Tokens> {
    return this.token({ grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: redirect });
  }

  private async token(extra: Record<string, string>): Promise<Tokens> {
    const res = await this.http(`${AUTH}/token`, {
      method: 'POST', body: new URLSearchParams({ client_id: await this.store.clientId(), ...extra }),
    });
    if (!res.ok) {
      if (extra.grant_type === 'refresh_token' && (res.status === 400 || res.status === 401)) {
        await this.store.set(null);
        throw new SignInNeeded();
      }
      throw new Error(`MyAnimeList sign-in failed (${res.status}).`);
    }
    const t = await res.json();
    // The docs disagree on how long this lasts, so trust the number in the reply.
    const tokens = { access: t.access_token, refresh: t.refresh_token, expiresAt: this.now() + t.expires_in * 1000 };
    await this.store.set(tokens);
    return tokens;
  }

  /** Refreshing cancels the old token, so only one refresh may run at a time. */
  private refresh(old: Tokens): Promise<Tokens> {
    this.refreshing ??= this.token({ grant_type: 'refresh_token', refresh_token: old.refresh })
      .finally(() => { this.refreshing = null; });
    return this.refreshing;
  }

  private async call(url: string, init: RequestInit = {}): Promise<any> {
    if (!url.startsWith(`${API}/`)) throw new Error('Unexpected address from MyAnimeList.');
    let t = await this.store.get();
    if (!t) throw new SignInNeeded();
    if (t.expiresAt - this.now() < 60_000) t = await this.refresh(t);
    const send = (access: string) => this.http(url, { ...init, headers: { Authorization: `Bearer ${access}` } });
    let res = await send(t.access);
    if (res.status === 401) res = await send((await this.refresh(t)).access);
    if (!res.ok) throw new Error(`MyAnimeList answered with error ${res.status}.`);
    return res.json();
  }

  async list(): Promise<Entry[]> {
    const out: Entry[] = [];
    let url: string | undefined = `${API}/users/@me/animelist?limit=1000&nsfw=true&fields=${FIELDS}`;
    while (url) {
      const page: any = await this.call(url);
      out.push(...page.data.map(toEntry));
      url = page.paging?.next;
    }
    return out;
  }

  async current(id: number): Promise<Current> {
    const a = await this.call(`${API}/anime/${id}?fields=num_episodes,status,my_list_status`);
    const m = a.my_list_status;
    return {
      title: a.title ?? '', total: a.num_episodes ?? 0, airing: a.status,
      mine: m ? { status: m.status, watched: m.num_episodes_watched ?? 0, rewatching: !!m.is_rewatching } : null,
    };
  }

  /** What finish() would do, without changing anything. */
  async preview(id: number): Promise<Preview> {
    const now = await this.current(id);
    return { title: now.title, mine: now.mine, decision: planWrite(now) };
  }

  /** Re-reads the show, writes only if that is safe, then checks the reply. */
  async finish(id: number): Promise<Decision> {
    const decision = planWrite(await this.current(id));
    if (!decision.write) return decision;
    const saved = await this.call(`${API}/anime/${id}/my_list_status`, {
      method: 'PATCH',
      body: new URLSearchParams({
        status: decision.body.status, num_watched_episodes: String(decision.body.num_watched_episodes),
      }),
    });
    if (saved.status !== 'completed') throw new Error('MyAnimeList did not save the change.');
    return decision;
  }
}

export function toEntry({ node, list_status: s }: any): Entry {
  const year = node.start_season?.year ?? (node.start_date ? Number(node.start_date.slice(0, 4)) : null);
  return {
    id: node.id, title: node.title, episodes: node.num_episodes ?? 0,
    minutes: Math.round((node.average_episode_duration ?? 0) / 60),
    genres: (node.genres ?? []).map((g: any) => g.name), year,
    status: s.status as Status, watched: s.num_episodes_watched ?? 0,
    rewatching: !!s.is_rewatching, score: s.score ?? 0, updatedAt: s.updated_at ?? '',
  };
}
