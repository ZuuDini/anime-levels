import type { Preview } from './api/mal';
import type { Entry, History, TagMap } from './core/types';

export interface State {
  clientId: string;
  signedIn: boolean;
  list: Entry[] | null;
  tags: TagMap;
  history: History;
  lastLook: string | null;
  error: string | null;
  /** True once one catch-up write has worked, which unlocks picking several shows. */
  catchupTested: boolean;
}

export type Request =
  | { type: 'state' }
  | { type: 'refresh' }
  | { type: 'setClientId'; clientId: string }
  | { type: 'signIn' }
  | { type: 'signOut' }
  | { type: 'preview'; id: number }
  | { type: 'finish'; id: number };

export type FinishResult = { ok: true } | { ok: false; reason: string };
