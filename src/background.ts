import { fetchTags } from './api/anilist';
import { authorizeUrl, codeFromRedirect, Mal, SignInNeeded, type Preview, type Tokens } from './api/mal';
import { badges } from './core/badges';
import { dayKey, updateHistory } from './core/history';
import { emptyHistory, type Entry, type History, type TagMap } from './core/types';
import type { FinishResult, Request, State } from './state';

const REFRESH_MINUTES = 30;
const local = chrome.storage.local;
const read = async <T>(key: string, fallback: T): Promise<T> => ((await local.get(key))[key] as T) ?? fallback;

const mal = new Mal({
  clientId: () => read('clientId', ''),
  get: () => read<Tokens | null>('tokens', null),
  set: t => local.set({ tokens: t }),
});

/** Refreshes and catch-up writes both change the history, so they take turns. */
let queue: Promise<unknown> = Promise.resolve();
function inTurn<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job, job);
  queue = run.catch(() => {});
  return run;
}

async function state(): Promise<State> {
  return {
    clientId: await read('clientId', ''),
    signedIn: !!(await read('tokens', null)),
    list: await read<Entry[] | null>('list', null),
    tags: await read<TagMap>('tags', {}),
    history: await read('history', emptyHistory()),
    lastLook: await read<string | null>('lastLook', null),
    error: await read<string | null>('error', null),
    catchupTested: await read('catchupTested', false),
  };
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

async function refresh(): Promise<void> {
  const before = await state();
  if (!before.signedIn) return;
  try {
    const list = await mal.list();
    const now = new Date();
    const history = updateHistory(
      before.history, before.list, list, before.lastLook ? new Date(before.lastLook) : null, now);
    await local.set({ list, history, lastLook: now.toISOString(), error: null });

    // Tags only affect one badge, so a problem at AniList must not hide the list.
    let tags = before.tags;
    try {
      tags = await fetchTags(list.map(e => e.id), before.tags);
      await local.set({ tags });
    } catch (e) {
      await local.set({ error: `Your list is up to date, but some badges may lag: ${message(e)}` });
    }
    const badgeDates = { ...history.badgeDates };
    for (const b of badges(list, tags, history)) if (b.earned) badgeDates[b.id] ??= dayKey(now);
    await local.set({ history: { ...history, badgeDates } });
  } catch (e) {
    await local.set({ error: message(e) });
  }
}

async function signIn(): Promise<void> {
  const clientId = await read('clientId', '');
  if (!clientId) throw new Error('Add your client ID first.');
  const redirect = chrome.identity.getRedirectURL('mal');
  const verifier = random(64);
  const check = random(24);
  const url = await chrome.identity.launchWebAuthFlow({
    url: authorizeUrl(clientId, redirect, verifier, check), interactive: true,
  });
  if (!url) throw new Error('The sign-in window was closed.');
  await mal.exchange(codeFromRedirect(url, check), verifier, redirect);
}

function random(length: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('').slice(0, length);
}

async function finish(id: number): Promise<FinishResult> {
  const history = await read<History>('history', emptyHistory());
  // Marked before the write, so a crash in between can't turn it into a "marathon".
  await local.set({ history: { ...history, importedIds: [...new Set([...history.importedIds, id])] } });
  const undo = () => local.set({ history });
  let decision;
  try {
    decision = await mal.finish(id);
  } catch (e) {
    // The write may have landed even though the reply failed, so keep the mark unless we never got in.
    if (e instanceof SignInNeeded) await undo();
    throw e;
  }
  if (!decision.write) {
    await undo();
    return { ok: false, reason: decision.reason };
  }
  await local.set({ catchupTested: true });
  return { ok: true };
}

async function handle(req: Request): Promise<State | FinishResult | Preview> {
  switch (req.type) {
    case 'state': break;
    case 'refresh': await inTurn(refresh); break;
    case 'setClientId': await local.set({ clientId: req.clientId.trim() }); break;
    case 'signIn': await signIn(); await inTurn(refresh); break;
    case 'signOut':
      // XP comes from the list itself, so this is safe to clear. History stays.
      await local.remove(['tokens', 'list', 'lastLook', 'error']); break;
    case 'preview': return mal.preview(req.id);
    case 'finish': return inTurn(() => finish(req.id));
  }
  return state();
}

chrome.runtime.onMessage.addListener((req: Request, sender, respond) => {
  if (sender.id !== chrome.runtime.id) return;
  handle(req).then(value => respond({ value }), e => respond({ error: message(e) }));
  return true;
});

chrome.runtime.onInstalled.addListener(({ reason }) => {
  chrome.alarms.create('refresh', { periodInMinutes: REFRESH_MINUTES });
  if (reason === 'install') chrome.runtime.openOptionsPage();
});
chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create('refresh', { periodInMinutes: REFRESH_MINUTES });
  void inTurn(refresh);
});
chrome.alarms.onAlarm.addListener(() => { void inTurn(refresh); });
