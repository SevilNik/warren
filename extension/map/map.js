import { $, h, s as svg, icon, iconButton, siteIcon } from './dom.js';
import * as M from './model.js';
import { arrange, boundsOf, sideOf } from './layout.js';
import { drawEdges, STACK } from './edges.js';
import { createSettings } from './settings.js';
import { LOOKS, getLook } from '../looks/index.js';

const LABEL_ZOOM = 0.3; const MIN_Z = 0.04; const MAX_Z = 1.5;
const root = document.documentElement;
const canvas = $('#canvas'); const world = $('#world'); const edges = $('#edges'); const stacks = $('#stacks'); const map = $('#map'); const search = $('#search-input');
const darkMode = matchMedia('(prefers-color-scheme: dark)'); const calm = matchMedia('(prefers-reduced-motion: reduce)');
const ask = (type, data = {}) => chrome.runtime.sendMessage({ type, ...data });

let state = M.emptyState(); let currentId = null; let space = null; let cam = { x: 0, y: 0, z: 0.5 };
let frame = 0; let flight = 0; let dirty = true; let gesture = null; let spaceHeld = false; let query = '';
const placed = new Map(); // where cards were just put, until the background script has saved it
const picked = new Set(); // cards chosen with Shift, by id
const cards = new Map(); const shots = new Map();

const openSpaces = () => state.spaces.filter((s) => s.windowId != null && s.nodes.some((n) => n.tabId != null));
const nameOf = (s) => s.name || (openSpaces().length > 1 ? `Window ${openSpaces().indexOf(s) + 1}` : 'All tabs');
const node = (id) => space && M.find(space, id);
const look = () => getLook(space?.look ?? state.settings.look);
const tones = () => look()[darkMode.matches ? 'dark' : 'light'];
const colorOf = (n) => (n.color < 0 ? tones().main : tones().colors[n.color % tones().colors.length]);
const clampZ = (z) => Math.min(MAX_Z, Math.max(MIN_Z, z));
const box = (n) => ({ x: n.x * cam.z + cam.x, y: n.y * cam.z + cam.y, w: n.w * cam.z, h: n.h * cam.z });
const area = () => { const i = look().inset; return { x: i.left, y: i.top, w: Math.max(200, innerWidth - i.left - i.right), h: Math.max(160, innerHeight - i.top - i.bottom) }; };
const matches = (n) => !query || `${n.title} ${n.url}`.toLowerCase().includes(query);

/* ---------- Reading what the background script saved ---------- */
function take(next, wanted = currentId) {
  state = next;
  const spaces = openSpaces(); const chosen = spaces.find((s) => s.id === wanted) ?? spaces[0] ?? null;
  const switched = (chosen?.id ?? null) !== currentId; currentId = chosen?.id ?? null;
  // While something is being dragged, keep it under the pointer.
  const held = new Map(placed); if (gesture?.moved && gesture.kind === 'move') for (const id of gesture.group.keys()) { const n = node(id); if (n) held.set(id, { x: n.x, y: n.y }); }
  space = M.shown(chosen ?? M.newSpace(null));
  for (const [id, at] of held) { const n = node(id); if (n) Object.assign(n, at); }
  for (const [id, c] of cards) if (!node(id)) { c.el.remove(); cards.delete(id); }
  for (const id of picked) if (!node(id)) picked.delete(id);
  if (switched) loadCamera();
  applyLook(); drawAsk();
}
const camKey = () => `camera:${currentId}`;
function loadCamera() {
  try { const c = JSON.parse(localStorage.getItem(camKey())); if ([c.x, c.y, c.z].every(Number.isFinite)) { cam = { ...c, z: clampZ(c.z) }; return; } } catch { /* first visit */ }
  if (space.nodes.length) cam = frameBox(boundsOf(M.visibleNodes(space)), 0.6);
}
function show(id) { stopFlight(); picked.clear(); for (const c of cards.values()) c.el.remove(); cards.clear(); currentId = null; take(state, id); }

/* ---------- Drawing ---------- */
function render() { frame ||= requestAnimationFrame(draw); }
function build(id) {
  const el = h('section', { class: 'node', 'data-id': id }); const c = { el, title: h('span', { class: 'title' }), site: h('span', { class: 'site' }), ico: h('span', { class: 'ico' }), label: h('div', { class: 'label', 'aria-hidden': 'true' }), shield: h('button', { class: 'shield', type: 'button' }), thumb: h('img', { class: 'thumb', alt: '', hidden: true, draggable: 'false' }) };
  c.fold = iconButton('fold', 'Fold this branch', () => toggleFold(id));
  el.append(h('header', { class: 'head' }, c.ico, h('span', { class: 'names' }, c.title, c.site), h('span', { class: 'tools' }, c.fold, iconButton('close', 'Close tab', () => close(id)))), h('div', { class: 'frame' }, c.thumb, c.label, c.shield));
  world.append(el); cards.set(id, c);
  chrome.storage.local.get(`shot:${id}`).then((r) => setShot(id, r[`shot:${id}`]));
  return c;
}
function setShot(id, src) { if (src) shots.set(id, src); else shots.delete(id); const c = cards.get(id); if (!c) return; c.thumb.hidden = !src; if (src) c.thumb.src = src; else c.thumb.removeAttribute('src'); c.el.classList.toggle('pictured', !!src); }

function paint(n) {
  const c = cards.get(n.id) ?? build(n.id); const st = c.el.style;
  st.left = `${n.x}px`; st.top = `${n.y}px`; st.width = `${n.w}px`; st.height = `${n.h}px`;
  st.setProperty('--w', n.w); st.setProperty('--h', n.h); st.setProperty('--c', colorOf(n));
  c.el.classList.toggle('selected', n.id === space.active); c.el.classList.toggle('main', !n.parent); c.el.classList.toggle('dim', !matches(n));
  c.el.classList.toggle('picked', picked.has(n.id)); c.shield.setAttribute('aria-pressed', picked.has(n.id));
  c.fold.hidden = !M.childrenOf(space, n.id).length; c.fold.title = n.folded ? 'Unfold this branch' : 'Fold this branch'; c.fold.setAttribute('aria-label', c.fold.title);
  const key = `${n.title}\n${n.url}\n${n.icon}`; if (c.key === key) return; c.key = key;
  c.title.textContent = n.title; c.site.textContent = M.hostOf(n.url); c.ico.replaceChildren(siteIcon(n));
  c.label.replaceChildren(h('div', { class: 'label-in' }, siteIcon(n), h('span', {}, n.title))); c.shield.setAttribute('aria-label', `Go to ${n.title}`); c.shield.title = n.title;
}

function draw() {
  frame = 0; if (!space) return; const shown = M.visibleNodes(space);
  if (dirty) {
    dirty = false; const ids = new Set(shown.map((n) => n.id)); shown.forEach(paint);
    for (const [id, c] of cards) c.el.classList.toggle('away', !ids.has(id));
    drawStrip(); drawSpaces(); drawPicked(); $('#empty').hidden = shown.length > 0;
  }
  world.style.transform = `translate(${cam.x}px, ${cam.y}px) scale(${cam.z})`;
  root.style.setProperty('--z', cam.z); root.style.setProperty('--cx', `${cam.x}px`); root.style.setProperty('--cy', `${cam.y}px`);
  root.classList.toggle('labels', cam.z < LABEL_ZOOM); $('#zoom output').textContent = `${Math.round(cam.z * 100)}%`;
  drawLinks(shown); drawMap(shown);
  if (currentId) localStorage.setItem(camKey(), JSON.stringify(cam));
}

function drawLinks(shown) {
  const links = []; const piles = [];
  for (const n of shown) {
    if (n.parent) links.push({ id: n.parent, from: box(node(n.parent)), to: box(n), color: colorOf(n) });
    if (!n.folded) continue;
    const inside = M.descendantsOf(space, n.id); if (!inside.length) continue;
    const b = box(n); const right = sideOf(space, n) > 0; const color = colorOf(inside[0]);
    const pile = { x: right ? b.x + b.w + STACK.gap : b.x - STACK.gap - STACK.w, y: b.y + b.h / 2 - STACK.h / 2, w: STACK.w, h: STACK.h };
    links.push({ id: n.id, from: b, to: pile, color }); piles.push({ n, pile, count: inside.length, color, hit: query && inside.some(matches), chosen: inside.every((k) => picked.has(k.id)) });
  }
  drawEdges(edges, $('#ends'), links, look());
  while (stacks.children.length > piles.length) stacks.lastChild.remove();
  piles.forEach(({ n, pile, count, color, hit, chosen }, i) => {
    let el = stacks.children[i];
    if (!el) { el = h('button', { class: 'stack', type: 'button', title: 'Unfold this branch' }, icon('plus'), h('span')); el.addEventListener('click', (e) => { if (e.shiftKey) pick(M.descendantsOf(space, el.dataset.id)); else toggleFold(el.dataset.id); }); stacks.append(el); }
    el.dataset.id = n.id; el.style.transform = `translate(${pile.x}px, ${pile.y}px)`; el.style.setProperty('--c', color); el.classList.toggle('dim', !!query && !hit); el.classList.toggle('picked', chosen);
    el.lastChild.textContent = `${count} ${count === 1 ? 'tab' : 'tabs'}`;
  });
}
function drawStrip() {
  const list = $('#strip-list'); const top = list.scrollTop; const focused = document.activeElement?.closest?.('#strip-list button')?.dataset.id;
  const here = state.spaces.find((s) => s.id === currentId); const rows = M.treeOrder(space, { skipFolded: true }).filter((e) => matches(e.node));
  $('#strip-title').replaceChildren(here ? h('button', { type: 'button', title: 'Change name or look', onclick: () => settings.openSpace(here, nameOf(here)) }, nameOf(here)) : 'Tabs');
  list.replaceChildren(route(rows), ...rows.map(({ node: n, depth }) => {
    const b = h('button', { type: 'button', 'data-id': n.id, title: n.title, 'aria-label': `Show ${n.title}`, 'aria-current': n.id === space.active ? 'true' : null, onclick: () => point(n) }, h('span', { class: 'dot' }, siteIcon(n)), h('span', { class: 'name' }, n.title));
    b.style.setProperty('--c', colorOf(n)); b.style.setProperty('--d', Math.min(depth, 4)); return b;
  }));
  list.scrollTop = top; if (focused) list.querySelector(`[data-id="${focused}"]`)?.focus();
}
/** The colored route beside the names in the Metro look. */
function route(rows) {
  const at = new Map(rows.map(({ node: n, depth }, i) => [n.id, { x: 20 + Math.min(depth, 4) * 16, y: 22 + i * 44 }])); const lines = [];
  for (const { node: n } of rows) {
    const a = at.get(n.parent); const b = at.get(n.id); if (!a) continue; const d = b.x - a.x;
    lines.unshift(svg('path', { d: `M${a.x} ${a.y} V${b.y - d} L${b.x} ${b.y}`, fill: 'none', stroke: colorOf(n), 'stroke-width': 6, 'stroke-linejoin': 'round' }));
  }
  return svg('svg', { class: 'route', width: 120, height: rows.length * 44, 'aria-hidden': 'true' }, ...lines);
}
function drawSpaces() {
  $('#spaces').classList.toggle('single', openSpaces().length < 2);
  $('#spaces').replaceChildren(...openSpaces().sort((a, b) => a.windowId - b.windowId).map((s) => h('button', { type: 'button', class: 'space', 'aria-current': s.id === currentId ? 'true' : null, title: s.id === currentId ? 'Change name or look' : 'Show this window’s tabs', onclick: () => (s.id === currentId ? settings.openSpace(s, nameOf(s)) : show(s.id)) }, nameOf(s))));
}
let mapView = null;
function drawMap(shown) {
  const inside = (b) => b.x >= -2 && b.y >= -2 && b.x + b.w <= innerWidth + 2 && b.y + b.h <= innerHeight + 2;
  map.hidden = shown.length < 2 || shown.every((n) => inside(box(n))); if (map.hidden) return;
  const W = 208; const H = 134; const dpr = devicePixelRatio; if (map.width !== Math.round(W * dpr)) { map.width = Math.round(W * dpr); map.height = Math.round(H * dpr); }
  const all = boundsOf(shown); const k = Math.min((W - 20) / all.w, (H - 20) / all.h); const ox = (W - all.w * k) / 2 - all.x * k; const oy = (H - all.h * k) / 2 - all.y * k; mapView = { k, ox, oy };
  const g = map.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  for (const n of shown) { g.globalAlpha = matches(n) ? 1 : 0.25; g.fillStyle = colorOf(n); g.fillRect(n.x * k + ox, n.y * k + oy, Math.max(3, n.w * k), Math.max(2, n.h * k)); }
  g.globalAlpha = 1; g.strokeStyle = tones().ink; g.lineWidth = 1.5;
  const x = Math.min(W - 6, Math.max(1, -cam.x / cam.z * k + ox)); const y = Math.min(H - 6, Math.max(1, -cam.y / cam.z * k + oy));
  g.strokeRect(x, y, Math.max(4, Math.min(W - 1, (innerWidth - cam.x) / cam.z * k + ox) - x), Math.max(4, Math.min(H - 1, (innerHeight - cam.y) / cam.z * k + oy) - y));
}
function applyLook() { root.dataset.look = look().id; root.dataset.mode = darkMode.matches ? 'dark' : 'light'; dirty = true; render(); }

/* ---------- Camera ---------- */
const stopFlight = () => cancelAnimationFrame(flight);
function flyTo(to) {
  stopFlight(); if (calm.matches || document.hidden) { cam = { ...to }; return render(); }
  const from = { ...cam }; const start = performance.now(); const mx = innerWidth / 2; const my = innerHeight / 2; const mid = (c) => ({ x: (mx - c.x) / c.z, y: (my - c.y) / c.z }); const a = mid(from); const b = mid(to);
  const step = (now) => {
    const t = Math.min(1, (now - start) / 320); const e = 1 - (1 - t) ** 3; const z = from.z * (to.z / from.z) ** e;
    cam = t === 1 ? { ...to } : { z, x: mx - (a.x + (b.x - a.x) * e) * z, y: my - (a.y + (b.y - a.y) * e) * z }; draw(); if (t < 1) flight = requestAnimationFrame(step);
  };
  flight = requestAnimationFrame(step);
}
const wheelFactor = (dy) => Math.exp(-Math.max(-40, Math.min(40, dy)) * 0.01);
function zoomAt(x, y, factor) { stopFlight(); const z = clampZ(cam.z * factor); cam = { z, x: x - (x - cam.x) * (z / cam.z), y: y - (y - cam.y) * (z / cam.z) }; render(); }
function zoomStep(factor) { const a = area(); const x = a.x + a.w / 2; const y = a.y + a.h / 2; const z = clampZ(cam.z * factor); flyTo({ z, x: x - (x - cam.x) * (z / cam.z), y: y - (y - cam.y) * (z / cam.z) }); }
function frameBox(b, maxZ) { const a = area(); const z = clampZ(Math.min(maxZ, a.w / b.w, a.h / b.h)); return { z, x: a.x + a.w / 2 - (b.x + b.w / 2) * z, y: a.y + a.h / 2 - (b.y + b.h / 2) * z }; }
function fit() { const v = M.visibleNodes(space); if (v.length) flyTo(frameBox(boundsOf(v), 0.6)); }
/** Flies to a card and flashes it, without leaving the map. */
function point(n) {
  const z = Math.max(cam.z, 0.36); const a = area(); flyTo({ z, x: a.x + a.w / 2 - (n.x + n.w / 2) * z, y: a.y + a.h / 2 - (n.y + n.h / 2) * z });
  const el = cards.get(n.id)?.el; el?.classList.remove('flash'); void el?.offsetWidth; el?.classList.add('flash');
}

/* ---------- Actions ---------- */
async function goTo(id) {
  const n = node(id); if (!n) return;
  try { const tab = await chrome.tabs.update(n.tabId, { active: true }); await chrome.windows.update(tab.windowId, { focused: true }); } catch { toast('That tab is already closed.'); }
}
/** Browsers refuse to close tabs at busy moments, such as during a tab drag, so try a few times. */
async function shut(tabId) {
  for (let i = 0; i < 6; i++) {
    try { await chrome.tabs.remove(tabId); return; } catch { if (!await chrome.tabs.get(tabId).catch(() => null)) return; }
    await new Promise((r) => setTimeout(r, 250));
  }
}
/** Closes tabs, and offers to bring exactly those tabs back. */
async function closeAll(nodes) {
  const going = new Map(nodes.map((n) => [n.id, n]));
  if (state.settings.closing === 'branch') for (const n of nodes) for (const k of M.descendantsOf(space, n.id)) going.set(k.id, k);
  const list = [...going.values()]; if (!list.length) return;
  picked.clear(); dirty = true; render();
  await ask('closing', { ids: list.map((n) => n.id) });
  // One at a time, so a tab that is already gone cannot stop the rest from closing.
  await Promise.all(list.map((n) => shut(n.tabId)));
  toast(list.length > 1 ? `Closed ${list.length} tabs` : `Closed ${list[0].title}`, 'Undo', () => ask('undo'), list.length > 1 ? 15000 : 7000);
}
const close = (id) => { const n = node(id); if (n) closeAll([n]); };

/* ---------- Choosing several tabs ---------- */
/** Adds tabs to the selection, or removes them if all were already in it. */
function pick(nodes) { const all = nodes.every((n) => picked.has(n.id)); for (const n of nodes) if (all) picked.delete(n.id); else picked.add(n.id); dirty = true; render(); }
function unpick() { if (!picked.size) return; picked.clear(); dirty = true; render(); }
const closePicked = () => closeAll([...picked].map(node).filter(Boolean));
function drawPicked() {
  const el = $('#picked'); el.hidden = !picked.size; if (el.hidden) return el.replaceChildren(); $('#toast').hidden = true;
  const all = new Set(picked); if (state.settings.closing === 'branch') for (const id of picked) for (const k of M.descendantsOf(space, id)) all.add(k.id);
  const n = all.size; const extra = n - picked.size; if (el.dataset.key === `${n} ${extra}` && el.firstChild) return; el.dataset.key = `${n} ${extra}`;
  el.replaceChildren(h('span', {}, `${picked.size} selected${extra ? `, plus ${extra} opened from ${picked.size === 1 ? 'it' : 'them'}` : picked.size > 1 ? '. Drag one to move them all' : ''}`), h('button', { type: 'button', onclick: unpick }, 'Cancel'), h('button', { type: 'button', class: 'danger', title: 'Close them (Delete)', onclick: closePicked }, `Close ${n} ${n === 1 ? 'tab' : 'tabs'}`));
}
function drawBox(e) {
  const b = { x: Math.min(gesture.x, e.clientX), y: Math.min(gesture.y, e.clientY), w: Math.abs(e.clientX - gesture.x), h: Math.abs(e.clientY - gesture.y) };
  const el = $('#box'); el.hidden = false; Object.assign(el.style, { left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px` });
  const touches = (r) => r.x < b.x + b.w && r.x + r.w > b.x && r.y < b.y + b.h && r.y + r.h > b.y;
  picked.clear(); for (const id of gesture.before) picked.add(id);
  for (const n of M.visibleNodes(space)) if (matches(n) && touches(box(n))) picked.add(n.id);
  // A stack in the box stands for every tab folded into it.
  for (const s of stacks.children) { const r = s.getBoundingClientRect(); if (touches({ x: r.x, y: r.y, w: r.width, h: r.height })) for (const k of M.descendantsOf(space, s.dataset.id)) if (matches(k)) picked.add(k.id); }
  dirty = true; render();
}
function toggleFold(id) { const n = node(id); if (!n) return; n.folded = !n.folded; dirty = true; render(); ask('fold', { id, folded: n.folded }); }
/** Puts cards somewhere and keeps them there. Only Arrange, or another drag, moves them again. */
async function place(spots) {
  for (const [id, at] of spots) { const n = node(id); if (n) Object.assign(n, at); placed.set(id, at); }
  dirty = true; render(); await ask('move', { places: [...spots].map(([id, at]) => [id, at.x, at.y]) });
  for (const [id, at] of spots) if (placed.get(id) === at) placed.delete(id);
}
/** What moves with a card: the whole selection if it is in it, and anything folded into those cards. */
function groupOf(n) {
  const cards = picked.has(n.id) ? [...picked].map(node).filter(Boolean) : [n]; const all = new Set(cards);
  for (const c of cards) if (c.folded) for (const k of M.descendantsOf(space, c.id)) all.add(k);
  return new Map([...all].map((k) => [k.id, { x: k.x, y: k.y }]));
}
function tidy() {
  if (!space.nodes.length) return; place(arrange(space)); fit();
}
async function setPreviews(on) {
  // The browser shows its own permission question here. Without a yes, nothing changes.
  const ok = on && await chrome.permissions.request({ origins: ['<all_urls>'] }).catch(() => false);
  if (!on) await chrome.permissions.remove({ origins: ['<all_urls>'] }).catch(() => {});
  await ask('settings', { values: { previews: ok, asked: true } }); return ok;
}
function drawAsk() {
  const el = $('#ask'); el.hidden = state.settings.asked || !space.nodes.length; if (el.hidden || el.firstChild) return;
  el.append(h('p', {}, h('b', {}, 'What Warren keeps')), h('p', {}, 'To draw this map, Warren saves the titles and addresses of your open tabs, and which tab opened which. It stays on this computer and is never sent anywhere.'), h('p', { class: 'next' }, h('b', {}, 'Show pictures of your tabs too?')), h('p', {}, 'Your browser will ask for access to the sites you visit. Warren only pictures tabs you look at.'), h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => ask('settings', { values: { asked: true } }) }, 'Not now'), h('button', { type: 'button', class: 'primary', onclick: () => setPreviews(true) }, 'Show pictures')));
}
let toastTimer;
function toast(text, action, fn, time = 7000) {
  const el = $('#toast'); el.replaceChildren(h('span', {}, text), ...(action ? [h('button', { type: 'button', onclick: () => { el.hidden = true; fn(); } }, action)] : []));
  el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, time);
}
const settings = createSettings({ state: () => state, LOOKS, darkMode, ask, setPreviews });

/* ---------- Mouse, trackpad and keyboard ---------- */
canvas.addEventListener('wheel', (e) => {
  e.preventDefault(); if (e.ctrlKey || e.metaKey) return zoomAt(e.clientX, e.clientY, wheelFactor(e.deltaY));
  stopFlight(); const k = e.deltaMode === 1 ? 20 : 1; cam = { ...cam, x: cam.x - e.deltaX * k, y: cam.y - e.deltaY * k }; render();
}, { passive: false });
canvas.addEventListener('pointerdown', (e) => {
  if (e.button > 1 || e.target.closest('.tools, .stack')) return; const n = node(e.target.closest('.node')?.dataset.id);
  stopFlight(); const kind = e.shiftKey && e.button === 0 ? 'box' : e.button === 1 || spaceHeld || !n ? 'pan' : 'move';
  gesture = { kind, id: n?.id, x: e.clientX, y: e.clientY, moved: false, before: new Set(picked), start: { ...cam }, group: kind === 'move' ? groupOf(n) : null };
  canvas.setPointerCapture(e.pointerId); document.activeElement?.blur?.(); e.preventDefault();
});
canvas.addEventListener('pointermove', (e) => {
  if (!gesture) return; const dx = e.clientX - gesture.x; const dy = e.clientY - gesture.y; if (!gesture.moved && Math.hypot(dx, dy) < 4) return;
  gesture.moved = true; if (gesture.kind === 'box') { root.classList.add('boxing'); return drawBox(e); } root.classList.add('busy'); const { start } = gesture;
  if (gesture.kind === 'pan') cam = { ...cam, x: start.x + dx, y: start.y + dy };
  else { for (const [id, from] of gesture.group) { const n = node(id); if (n) { n.x = Math.round(from.x + dx / cam.z); n.y = Math.round(from.y + dy / cam.z); } } dirty = true; }
  render();
});
const endBox = () => { $('#box').hidden = true; root.classList.remove('boxing'); };
canvas.addEventListener('pointerup', () => {
  if (!gesture) return; const g = gesture; gesture = null; endBox(); root.classList.remove('busy');
  if (g.kind === 'box') { if (!g.moved && node(g.id)) pick([node(g.id)]); return; }
  if (g.kind === 'pan') { if (!g.moved) unpick(); return; }
  const n = node(g.id); if (!n) return; if (!g.moved) return goTo(n.id);
  place(new Map([...g.group.keys()].map(node).filter(Boolean).map((k) => [k.id, { x: k.x, y: k.y }])));
});
canvas.addEventListener('pointercancel', () => { gesture = null; endBox(); root.classList.remove('busy'); });
canvas.addEventListener('click', (e) => { if (e.detail !== 0 || !e.target.classList.contains('shield')) return; const { id } = e.target.closest('.node').dataset; if (e.shiftKey) pick([node(id)]); else goTo(id); });
// Tabbing to a card that is off screen brings it into view.
world.addEventListener('focusin', (e) => { const n = node(e.target.closest('.node')?.dataset.id); canvas.scrollTo(0, 0); if (!n || gesture) return; const b = box(n); if (b.x < 0 || b.y < 0 || b.x + b.w > innerWidth || b.y + b.h > innerHeight) point(n); });

let mapDrag = false;
const mapMove = (e) => { const r = map.getBoundingClientRect(); stopFlight(); cam = { ...cam, x: innerWidth / 2 - (e.clientX - r.left - mapView.ox) / mapView.k * cam.z, y: innerHeight / 2 - (e.clientY - r.top - mapView.oy) / mapView.k * cam.z }; render(); };
map.addEventListener('pointerdown', (e) => { mapDrag = true; map.setPointerCapture(e.pointerId); mapMove(e); });
map.addEventListener('pointermove', (e) => { if (mapDrag) mapMove(e); });
map.addEventListener('pointerup', () => { mapDrag = false; });

search.addEventListener('input', () => { query = search.value.trim().toLowerCase(); const c = query ? space.nodes.filter(matches).length : 0; $('#search-count').textContent = query ? (c ? `${c} found` : 'None found') : ''; dirty = true; render(); });
const clearSearch = () => { search.value = ''; query = ''; $('#search-count').textContent = ''; dirty = true; render(); };
$('#search').addEventListener('submit', (e) => { e.preventDefault(); const hit = query && M.treeOrder(space).find((x) => matches(x.node)); if (hit) { clearSearch(); goTo(hit.node.id); } });
addEventListener('keydown', (e) => {
  if ($('dialog[open]')) return; const typing = document.activeElement === search;
  if (e.key === 'Escape' && (typing || query)) { clearSearch(); search.blur(); return; }
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); $('#toast').hidden = true; ask('undo'); return; }
  if (picked.size && !typing) { if (e.key === 'Escape') return unpick(); if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); return closePicked(); } }
  if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === ' ' && !document.activeElement?.matches('button')) { spaceHeld = true; root.classList.add('hand'); e.preventDefault(); }
  const keys = { '/': () => search.focus(), '+': () => zoomStep(1.25), '=': () => zoomStep(1.25), '-': () => zoomStep(0.8), 0: fit, a: tidy }; if (keys[e.key]) { e.preventDefault(); keys[e.key](); }
});
const release = () => { spaceHeld = false; root.classList.remove('hand'); };
addEventListener('keyup', (e) => { if (e.key === ' ') release(); }); addEventListener('blur', release); addEventListener('resize', render); darkMode.addEventListener('change', applyLook);

/* ---------- Start ---------- */
$('#search-icon').append(icon('search'));
$('#actions').append(h('button', { type: 'button', class: 'arrange', title: 'Tidy all tabs into a tree (A)', onclick: tidy }, icon('tree'), h('span', {}, 'Arrange')), iconButton('settings', 'Settings', () => settings.open(), 'gear'));
$('#zoom').append(iconButton('minus', 'Zoom out', () => zoomStep(0.8)), h('output', { title: 'Zoom level' }), iconButton('plus', 'Zoom in', () => zoomStep(1.25)), iconButton('fit', 'See everything (0)', fit));
chrome.storage.onChanged.addListener((changes, where) => {
  if (where !== 'local') return;
  for (const [key, { newValue }] of Object.entries(changes)) if (key.startsWith('shot:')) setShot(key.slice(5), newValue);
  if (changes.state?.newValue) take(changes.state.newValue);
});
await ask('ready');
const here = await chrome.windows.getCurrent(); const first = (await chrome.storage.local.get('state')).state ?? M.emptyState();
take(first, first.spaces.find((s) => s.windowId === here.id)?.id);
