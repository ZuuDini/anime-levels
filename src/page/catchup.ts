import { popularIn, type Popular } from '../api/anilist';
import { finishShow, previewShow } from '../client';
import { h } from '../dom';
import type { State } from '../state';

const eps = (n: number) => `${n} ${n === 1 ? 'episode' : 'episodes'}`;

/** Pick shows you finished long ago, review the exact changes, then send them one by one. */
export function catchup(box: HTMLElement, state: () => State, refresh: () => Promise<void>) {
  const picked = new Map<number, Popular>();
  const thisYear = new Date().getFullYear();
  let year = thisYear - 1;
  let page = 1;
  let backedUp = false;
  let request = 0;

  const grid = h('div', { className: 'shows' });
  const note = h('p', { className: 'dim' });
  const count = h('span');
  const tray = h('div', { className: 'tray', hidden: true }, count, h('button', { onclick: review }, 'Review changes'));
  const more = h('button', { className: 'quiet', hidden: true, onclick: () => { page += 1; void load(); } }, 'Show more');
  const years = h('select', { onchange: () => { year = Number(years.value); page = 1; grid.replaceChildren(); void load(); } },
    ...Array.from({ length: thisYear - 1969 }, (_, i) => h('option', { value: String(thisYear - i), selected: thisYear - i === year }, thisYear - i)));
  years.setAttribute('aria-label', 'Year');

  box.replaceChildren(
    h('div', { className: 'row between' }, h('h2', {}, 'Catch up on old anime'), years),
    h('p', { className: 'dim' }, 'Tick what you finished. Nothing changes on MyAnimeList until you review and confirm.'),
    grid, note, h('div', {}, more), tray);

  const mine = (id: number) => state().list?.find(e => e.id === id);

  function card(p: Popular): HTMLElement {
    const have = mine(p.id);
    const done = have?.status === 'completed';
    const tick = h('input', {
      type: 'checkbox', checked: done || picked.has(p.id), disabled: done,
      onchange: () => {
        if (tick.checked && !state().catchupTested && picked.size) {
          tick.checked = false;
          note.textContent = 'For the first try, pick just one show. After it works you can pick as many as you like.';
          return;
        }
        if (tick.checked) picked.set(p.id, p); else picked.delete(p.id);
        note.textContent = '';
        showTray();
      },
    });
    return h('label', { className: done ? 'show done' : 'show' },
      tick, h('img', { src: p.cover, alt: '', loading: 'lazy' }), h('span', {}, p.title),
      h('span', { className: 'dim' }, done ? 'Finished' : have?.watched ? `${have.watched} watched so far` : p.episodes ? eps(p.episodes) : ''));
  }

  function showTray() {
    tray.hidden = picked.size === 0;
    count.textContent = `${picked.size} ${picked.size === 1 ? 'show' : 'shows'} picked`;
  }

  async function load() {
    const me = ++request;
    note.textContent = 'Loading…';
    more.hidden = true;
    try {
      const found = await popularIn(year, page);
      if (me !== request) return;
      grid.append(...found.map(card));
      more.hidden = found.length === 0;
      note.textContent = found.length || page > 1 ? '' : 'No finished shows found for this year.';
    } catch (e) { if (me === request) note.textContent = (e as Error).message; }
  }

  function backup() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(state().list, null, 2)], { type: 'application/json' }));
    h('a', { href: url, download: `myanimelist-backup-${new Date().toISOString().slice(0, 10)}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    backedUp = true;
  }

  async function review() {
    const body = h('ul');
    const lead = h('p', { className: 'dim' }, 'Checking MyAnimeList…');
    const confirm = h('button', { disabled: true, onclick: send }, 'Change on MyAnimeList');
    const close = h('button', { className: 'quiet', onclick: () => dialog.close() }, 'Cancel');
    const save = h('button', { className: 'quiet', onclick: () => { backup(); update(); } }, 'Save a copy of my list');
    const dialog = h('dialog', { onclose: () => dialog.remove() }, h('div', { className: 'stack' },
      h('h2', {}, 'Review changes'), body, lead, h('div', { className: 'row' }, save, confirm, close)));
    document.body.append(dialog);
    dialog.showModal();

    const ready: { p: Popular; result: HTMLElement }[] = [];
    let checked = false;
    const update = () => {
      confirm.disabled = !checked || !backedUp || ready.length === 0;
      if (checked) confirm.textContent = `Change ${ready.length} on MyAnimeList`;
    };
    // Ask MyAnimeList itself, so what you see here is exactly what will be sent.
    for (const p of [...picked.values()]) {
      if (!dialog.open) return;
      const result = h('span', { className: 'dim' });
      let title = p.title;
      try {
        const { title: theirs, mine: have, decision } = await previewShow(p.id);
        title = theirs || p.title;
        if (decision.write) {
          const from = have ? `${have.status.replaceAll('_', ' ')}, ${eps(have.watched)}` : 'not on your list';
          result.textContent = `${from} → completed, ${eps(decision.body.num_watched_episodes)}`;
          ready.push({ p, result });
        } else result.textContent = `Will be skipped: ${decision.reason}`;
      } catch (e) {
        result.textContent = `Will be skipped: ${(e as Error).message}`;
        result.className = 'bad';
      }
      body.append(h('li', {}, h('div', {}, title), result));
    }
    checked = true;
    lead.textContent = 'Scores are not touched. Save a copy of your list before you confirm.';
    update();

    async function send() {
      confirm.disabled = save.disabled = close.disabled = true;
      for (const { p, result } of ready) {
        try {
          const r = await finishShow(p.id);
          result.textContent = r.ok ? 'Saved' : `Skipped: ${r.reason}`;
          picked.delete(p.id);
        } catch (e) {
          result.textContent = (e as Error).message;
          result.className = 'bad';
        }
      }
      close.disabled = false;
      close.textContent = 'Done';
      showTray();
      await refresh();
      grid.replaceChildren();
      page = 1;
      await load();
    }
  }

  void load();
}
