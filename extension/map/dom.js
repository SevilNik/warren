export const $ = (sel, root = document) => root.querySelector(sel);

/** Builds an element. Text is always added as text, never as HTML. */
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  el.append(...kids.filter((x) => x != null && x !== false));
  return el;
}
export function s(tag, attrs = {}, ...kids) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...kids);
  return el;
}
const PATHS = {
  back: 'M10 3 L5 8 L10 13', forward: 'M6 3 L11 8 L6 13', reload: 'M13 8 A5 5 0 1 1 11.2 4.2 M11.5 1.5 V4.5 H8.5', stop: 'M4 4 H12 V12 H4 Z',
  fill: 'M9.5 2.5 H13.5 V6.5 M6.5 13.5 H2.5 V9.5 M13.5 2.5 L9 7 M2.5 13.5 L7 9', unfill: 'M13 6.5 H9.5 V3 M3 9.5 H6.5 V13 M9.5 6.5 L14 2 M6.5 9.5 L2 14',
  close: 'M4 4 L12 12 M12 4 L4 12', plus: 'M8 3 V13 M3 8 H13', minus: 'M3 8 H13', fold: 'M2.5 5 H13.5 M4.5 8 H11.5 M6.5 11 H9.5',
  tree: 'M2 6 H5 V10 H2 Z M11 2 H14 V5 H11 Z M11 11 H14 V14 H11 Z M5 8 H8 M11 3.5 H8 V12.5 H11', search: 'M7 2.5 A4.5 4.5 0 1 0 7 11.5 A4.5 4.5 0 1 0 7 2.5 M10.5 10.5 L14 14',
  settings: 'M2 4.5 H8 M12 4.5 H14 M10 2.5 A2 2 0 1 0 10 6.5 A2 2 0 1 0 10 2.5 M2 11.5 H4 M8 11.5 H14 M6 9.5 A2 2 0 1 0 6 13.5 A2 2 0 1 0 6 9.5', more: 'M3 8 H3.01 M8 8 H8.01 M13 8 H13.01', fit: 'M2.5 5.5 V2.5 H5.5 M10.5 2.5 H13.5 V5.5 M13.5 10.5 V13.5 H10.5 M5.5 13.5 H2.5 V10.5',
};
export const icon = (name) => s('svg', { viewBox: '0 0 16 16', class: 'i', 'aria-hidden': 'true' }, s('path', { d: PATHS[name] }));
export const iconButton = (name, label, onclick, cls = '') => h('button', { class: `ib ${cls}`, type: 'button', 'aria-label': label, title: label, onclick }, icon(name));

/** The site icon the browser already has, or the title's first letter. */
export function siteIcon(node) {
  const letter = h('span', { class: 'letter', 'aria-hidden': 'true' }, (node.title || '?').trim().charAt(0).toUpperCase());
  if (!node.icon || !/^https?:/i.test(node.url)) return letter;
  const img = h('img', { class: 'favicon', alt: '', draggable: 'false', src: `/_favicon/?pageUrl=${encodeURIComponent(node.url)}&size=32` });
  img.addEventListener('error', () => img.replaceWith(letter), { once: true });
  return img;
}
