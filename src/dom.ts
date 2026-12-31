type Child = Node | string | number | false | null | undefined;

/** Tiny element builder. Text always goes in as text, never as HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K, props: Partial<Omit<HTMLElementTagNameMap[K], 'style'>> & { style?: string } = {}, ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  const { style, ...rest } = props;
  Object.assign(el, rest);
  if (style) el.style.cssText = style;
  el.append(...children.filter((c): c is Node | string | number => c !== false && c != null).map(c =>
    c instanceof Node ? c : String(c)));
  return el;
}

export function bar(into: number, needed: number, label: string): HTMLElement {
  const el = h('div', { className: 'bar' }, h('i', { style: `width:${Math.min(100, (into / needed) * 100)}%` }));
  el.setAttribute('role', 'progressbar');
  el.setAttribute('aria-label', label);
  el.setAttribute('aria-valuenow', String(Math.floor(into)));
  el.setAttribute('aria-valuemax', String(needed));
  return el;
}
