import { ask, isExtension } from '../client';
import { badges } from '../core/badges';
import { skillLevels } from '../core/skills';
import { levelFor, titleFor, totalXp } from '../core/xp';
import { bar, h } from '../dom';
import type { State } from '../state';

const app = document.getElementById('app')!;
const openPage = () => (isExtension ? chrome.runtime.openOptionsPage() : location.assign('/page.html'));

function render(s: State) {
  const error = s.error && h('p', { className: 'bad' }, s.error);
  if (!s.signedIn || !s.list) {
    app.replaceChildren(h('div', { className: 'stack' },
      h('h2', {}, 'Anime Levels'),
      error,
      h('p', {}, s.signedIn ? 'Reading your list…' : 'Connect MyAnimeList to see your level.'),
      h('button', { onclick: openPage }, s.signedIn ? 'Open full page' : 'Set up')));
    return;
  }
  const lv = levelFor(totalXp(s.list));
  const newest = badges(s.list, s.tags, s.history).filter(b => b.earned)
    .sort((a, b) => (s.history.badgeDates[b.id] ?? '').localeCompare(s.history.badgeDates[a.id] ?? ''))[0];
  app.replaceChildren(h('div', { className: 'stack' },
    h('div', { className: 'row between' },
      h('div', { className: 'level' }, `Level ${lv.level}`), h('span', {}, titleFor(lv.level))),
    bar(lv.into, lv.needed, 'XP to next level'),
    h('p', { className: 'dim' }, `${lv.needed - lv.into} XP to level ${lv.level + 1}`),
    h('div', { className: 'skill3' }, ...skillLevels(s.list).slice(0, 3).map(k =>
      h('div', {}, h('b', {}, k.level), h('span', { className: 'dim' }, k.skill)))),
    newest && h('p', {}, 'Newest badge: ', h('strong', {}, newest.name)),
    error,
    h('button', { onclick: openPage }, 'Open full page')));
}

const fail = (e: Error) => app.replaceChildren(h('p', { className: 'bad' }, e.message));
ask({ type: 'state' }).then(s => { render(s); return s.signedIn ? ask({ type: 'refresh' }).then(render) : undefined; }).catch(fail);
