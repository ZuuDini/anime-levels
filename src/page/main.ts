import { ask, isExtension } from '../client';
import { badges } from '../core/badges';
import { skillLevels } from '../core/skills';
import type { Entry } from '../core/types';
import { episodesSeen, levelFor, titleFor, totalXp } from '../core/xp';
import { bar, h } from '../dom';
import type { State } from '../state';
import { catchup } from './catchup';

const app = document.getElementById('app')!;
const catchupBox = h('section', { className: 'section' });
let state: State;

function setup(s: State): HTMLElement {
  const input = h('input', { value: s.clientId, placeholder: 'Client ID', autocomplete: 'off' });
  input.setAttribute('aria-label', 'MyAnimeList client ID');
  const problem = h('p', { className: 'bad' }, s.error ?? '');
  const button = h('button', {
    onclick: async () => {
      button.disabled = true;
      problem.textContent = '';
      try {
        await ask({ type: 'setClientId', clientId: input.value });
        render(await ask({ type: 'signIn' }));
      } catch (e) { problem.textContent = (e as Error).message; }
      button.disabled = false;
    },
  }, 'Sign in to MyAnimeList');
  const redirect = isExtension ? chrome.identity.getRedirectURL('mal') : 'https://(extension id).chromiumapp.org/mal';
  return h('section', { className: 'setup stack' },
    h('h2', {}, 'Connect MyAnimeList'),
    h('ol', {},
      h('li', {}, 'Open ', h('a', { href: 'https://myanimelist.net/apiconfig', target: '_blank', rel: 'noreferrer', style: 'color:var(--xp)' },
        'myanimelist.net/apiconfig'), ' and choose Create ID.'),
      h('li', {}, 'App Type: ', h('code', {}, 'other')),
      h('li', {}, 'App Redirect URL: ', h('code', {}, redirect)),
      h('li', {}, 'Paste the client ID here. It stays in this browser.')),
    h('div', { className: 'row' }, input, button),
    problem);
}

function stats(list: Entry[], s: State): HTMLElement {
  const minutes = list.reduce((sum, e) => sum + episodesSeen(e) * (e.minutes || 24), 0);
  const item = (value: string | number, label: string) => h('div', {}, h('b', {}, value), h('span', { className: 'dim' }, label));
  return h('div', { className: 'stats' },
    item(list.filter(e => e.status === 'completed').length, 'shows finished'),
    item(list.reduce((sum, e) => sum + episodesSeen(e), 0).toLocaleString(), 'episodes'),
    item((minutes / 1440).toFixed(1), 'days watched'),
    item(Math.max(0, ...Object.values(s.history.daily)), 'most episodes in a day'));
}

function render(next: State) {
  state = next;
  if (!state.signedIn) { app.replaceChildren(h('h1', {}, 'Anime Levels'), setup(state)); return; }
  if (!state.list) {
    app.replaceChildren(h('h1', {}, 'Anime Levels'), h('p', { className: state.error ? 'bad' : '' }, state.error ?? 'Reading your list…'),
      h('div', {}, h('button', { onclick: refresh }, 'Try again')));
    return;
  }
  const list = state.list;
  const xp = totalXp(list);
  const lv = levelFor(xp);
  const refreshButton = h('button', { className: 'quiet', onclick: refresh }, 'Refresh');
  app.replaceChildren(
    h('header', { className: 'stack' },
      h('div', { className: 'row between' },
        h('h1', { className: 'level' }, `Level ${lv.level}`),
        h('div', { className: 'row' }, refreshButton,
          h('button', { className: 'quiet', onclick: async () => render(await ask({ type: 'signOut' })) }, 'Sign out'))),
      h('p', {}, titleFor(lv.level)),
      bar(lv.into, lv.needed, 'XP to next level'),
      h('p', { className: 'dim' }, `${lv.into} of ${lv.needed} XP to level ${lv.level + 1}. ${xp.toLocaleString()} XP in total.`),
      state.error && h('p', { className: 'bad' }, state.error)),
    stats(list, state),
    h('section', { className: 'section' }, h('h2', {}, 'Skills'),
      h('div', { className: 'skills' }, ...skillLevels(list).map(k => {
        const b = bar(k.into, k.needed, `${k.skill} progress`);
        b.classList.add('small');
        return h('div', {}, h('div', { className: 'row between' }, h('span', {}, k.skill), h('strong', {}, k.level)), b);
      }))),
    h('section', { className: 'section' }, h('h2', {}, 'Badges'),
      h('div', { className: 'badges' }, ...badges(list, state.tags, state.history).map(b =>
        h('div', { className: b.earned ? 'badge earned' : 'badge' },
          h('h3', {}, b.name), h('p', { className: 'dim' }, b.how),
          h('p', {}, b.earned ? `Earned ${state.history.badgeDates[b.id] ?? ''}` : `${b.progress} of ${b.need}`))))),
    catchupBox);
}

async function refresh() { render(await ask({ type: 'refresh' })); }

async function start() {
  render(await ask({ type: 'state' }));
  catchup(catchupBox, () => state, refresh);
  if (state.signedIn) await refresh();
}
start().catch(e => app.replaceChildren(h('p', { className: 'bad' }, e.message)));
