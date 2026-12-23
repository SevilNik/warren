// Keeps the tree in step with the browser's tabs. Pure: it takes tab data in and
// changes `state`, so every rule here is covered by tests.
import { CARD_W, CARD_H, childrenOf, colorFor, descendantsOf, find, hostOf, isBlank, newId, newSpace, removeNode } from './map/model.js';
import { arrange, placeChild, placeRoot } from './map/layout.js';

const urlOf = (tab) => tab.pendingUrl || tab.url || '';
export const spaceForWindow = (state, windowId) => state.spaces.find((s) => s.windowId === windowId) ?? null;
export function nodeForTab(state, tabId) {
  for (const space of state.spaces) { const node = space.nodes.find((n) => n.tabId === tabId); if (node) return { space, node }; }
  return null;
}
export function nodeById(state, id) {
  for (const space of state.spaces) { const node = find(space, id); if (node) return { space, node }; }
  return null;
}
function ensureSpace(state, windowId) {
  let s = spaceForWindow(state, windowId);
  if (!s) { s = newSpace(windowId); state.spaces.push(s); }
  return s;
}
function describe(node, tab) {
  const url = urlOf(tab); if (url) node.url = url;
  node.icon = !!tab.favIconUrl;
  node.title = tab.title && tab.title !== url ? tab.title : isBlank(url) ? 'New tab' : tab.title || hostOf(url);
}

export function addTab(state, tab, sourceTabId = null) {
  const known = nodeForTab(state, tab.id);
  if (known) { if (sourceTabId != null) connect(state, tab.id, sourceTabId); return known.node; }
  const space = ensureSpace(state, tab.windowId); const url = urlOf(tab);
  // Cmd+T also names an "opener", but nobody opened that tab from a page.
  const source = sourceTabId ?? (isBlank(url) ? null : tab.openerTabId ?? null);
  const parent = source == null ? null : space.nodes.find((n) => n.tabId === source) ?? null;

  // Reopening a closed tab puts it back in its old place.
  const i = parent ? -1 : state.closed.findIndex((c) => c.spaceId === space.id && c.node.url === url && !isBlank(url));
  if (i >= 0) {
    const [{ node: old, kids, index }] = state.closed.splice(i, 1);
    const node = { ...old, tabId: tab.id, parent: old.parent && find(space, old.parent) ? old.parent : null };
    space.nodes.splice(index ?? space.nodes.length, 0, node);
    for (const k of kids) { const kid = find(space, k); if (kid && kid.parent === node.parent) kid.parent = node.id; }
    return node;
  }
  const node = { id: newId(), tabId: tab.id, parent: parent?.id ?? null, url, title: '', x: 0, y: 0, w: CARD_W, h: CARD_H, color: colorFor(space, parent), folded: false };
  describe(node, tab);
  Object.assign(node, parent ? placeChild(space, parent) : placeRoot(space));
  space.nodes.push(node);
  return node;
}

/** The browser told us which tab a link was clicked in, sometimes after the tab itself. */
export function connect(state, tabId, sourceTabId) {
  const at = nodeForTab(state, tabId); if (!at || at.node.parent) return;
  const parent = at.space.nodes.find((n) => n.tabId === sourceTabId);
  if (!parent || parent === at.node || descendantsOf(at.space, at.node.id).includes(parent)) return;
  Object.assign(at.node, { color: colorFor(at.space, parent), ...placeChild(at.space, parent, at.node.id), parent: parent.id });
}

export function updateTab(state, tab) {
  const at = nodeForTab(state, tab.id);
  if (at) describe(at.node, tab);
  return at?.node ?? null;
}

/** Returns the tabs that should close too, when the setting says branches close together. */
export function removeTab(state, tabId, windowClosing) {
  const at = nodeForTab(state, tabId); if (!at) return [];
  const { space, node } = at;
  // Quitting the browser closes every window. Keep the map, so it can come back.
  if (windowClosing) { node.tabId = null; space.windowId = null; space.closedAt = Date.now(); return []; }
  const { closing } = state.settings;
  const also = closing === 'branch' ? descendantsOf(space, node.id).map((n) => n.tabId).filter((t) => t != null) : [];
  state.closed.unshift({ spaceId: space.id, index: space.nodes.indexOf(node), node: { ...node, tabId: null }, kids: childrenOf(space, node.id).map((n) => n.id) });
  state.closed.length = Math.min(state.closed.length, 100);
  removeNode(space, node.id, closing);
  return also;
}

/** Remembers tabs that are about to be closed together, so they can return together. */
export function rememberBatch(state, ids, now = Date.now()) {
  const at = nodeById(state, ids[0]); if (!at) return;
  const tabs = ids.map((id) => find(at.space, id)).filter(Boolean).map((n) => ({ id: n.id, url: n.url }));
  state.batch = { windowId: at.space.windowId, tabs, links: at.space.nodes.map((n) => [n.id, n.parent]), at: now };
}
/** Starts bringing the group back. Returns what is still missing, or null if there is no group. */
export function startReturn(state, now = Date.now()) {
  const { batch } = state; if (!batch) return null;
  delete state.batch; state.plan = { links: batch.links, until: now + 20000 };
  return { windowId: batch.windowId, urls: batch.tabs.filter((t) => !nodeById(state, t.id) && !isBlank(t.url)).map((t) => t.url) };
}
/** Did this tab return through the browser's own "reopen closed tab"? closedUrls is what the browser can still reopen. */
export function returnedFromBatch(state, node, closedUrls, now = Date.now()) {
  const { batch } = state; if (!batch || !node || now - batch.at > 30 * 60000 || !batch.tabs.some((t) => t.id === node.id)) return false;
  // If every copy can still be reopened, this one is just the same address opened again.
  const gone = batch.tabs.filter((t) => t.url === node.url && (t.id === node.id || !nodeById(state, t.id))).length;
  return closedUrls.filter((u) => u === node.url).length < gone;
}

/** Undo: as closed tabs return, in any order, give every tab the parent it had before. */
export function followPlan(state, now = Date.now()) {
  if (!state.plan) return;
  const { links, until } = state.plan; let waiting = false;
  for (const [id, parentId] of links) {
    const at = nodeById(state, id); if (!at) { waiting = true; continue; }
    if (parentId === null || find(at.space, parentId)) at.node.parent = parentId; else waiting = true;
  }
  if (!waiting || now > until) delete state.plan;
}

export function moveTab(state, tab) {
  const at = nodeForTab(state, tab.id); if (!at) { addTab(state, tab); return; }
  if (at.space.windowId === tab.windowId) return;
  removeNode(at.space, at.node.id, 'reconnect');
  const space = ensureSpace(state, tab.windowId);
  Object.assign(at.node, { parent: null, color: -1, folded: false, ...placeRoot(space) });
  space.nodes.push(at.node);
}

export function replaceTab(state, newTabId, oldTabId) { const at = nodeForTab(state, oldTabId); if (at) at.node.tabId = newTabId; }

/** After a browser restart, tab numbers change. Forget them so tabs are matched by address. */
export function forgetTabIds(state) {
  delete state.batch; delete state.plan;
  for (const s of state.spaces) { if (s.windowId != null) s.closedAt = Date.now(); s.windowId = null; for (const n of s.nodes) n.tabId = null; }
}

/** Gives a window its old map back when most of the old tabs are in it again. */
function adopt(state, windowId, tabs) {
  const real = tabs.filter((t) => !isBlank(urlOf(t))); if (!real.length) return;
  let best = null;
  for (const s of state.spaces) {
    if (s.windowId != null || !s.nodes.length) continue;
    const pool = s.nodes.map((n) => n.url); let hits = 0;
    for (const t of real) { const i = pool.indexOf(urlOf(t)); if (i >= 0) { hits++; pool.splice(i, 1); } }
    const kept = s.nodes.filter((n) => !isBlank(n.url)).length || 1;
    if (hits / real.length >= 0.5 && hits / kept >= 0.5 && hits > (best?.hits ?? 0)) best = { s, hits };
  }
  if (!best) return;
  const old = best.s; const fresh = spaceForWindow(state, windowId);
  old.windowId = windowId; delete old.closedAt;
  if (!fresh) return;
  state.spaces = state.spaces.filter((s) => s !== fresh);
  const twin = new Map();
  for (const n of fresh.nodes) {
    const match = old.nodes.find((o) => o.tabId == null && o.url === n.url);
    if (match) { match.tabId = n.tabId; twin.set(n.id, match.id); }
  }
  for (const n of fresh.nodes) {
    if (twin.has(n.id)) continue;
    n.parent = twin.get(n.parent) ?? (fresh.nodes.some((f) => f.id === n.parent) ? n.parent : null);
    const p = n.parent && find(old, n.parent);
    Object.assign(n, p ? placeChild(old, p) : placeRoot(old)); old.nodes.push(n);
  }
}

/** Makes the tree match the real tabs. Safe to run at any time. */
export function reconcile(state, tabs, { settle = false } = {}) {
  const byWindow = new Map();
  for (const t of tabs) { if (!byWindow.has(t.windowId)) byWindow.set(t.windowId, []); byWindow.get(t.windowId).push(t); }
  const alive = new Set(tabs.map((t) => t.id));
  for (const s of state.spaces) for (const n of s.nodes) if (n.tabId != null && !alive.has(n.tabId)) n.tabId = null;
  for (const s of state.spaces) if (s.windowId != null && !byWindow.has(s.windowId)) { s.windowId = null; s.closedAt = Date.now(); }

  for (const [windowId, list] of byWindow) {
    const before = spaceForWindow(state, windowId);
    if (!before || before.nodes.every((n) => n.tabId == null) || !before.settled) adopt(state, windowId, list);
    const space = ensureSpace(state, windowId); const isNew = !space.nodes.length;
    for (const t of list) {
      if (nodeForTab(state, t.id)) { moveTab(state, t); updateTab(state, t); continue; }
      const match = space.nodes.find((n) => n.tabId == null && n.url === urlOf(t));
      if (match) { match.tabId = t.id; describe(match, t); } else addTab(state, t);
    }
    // Openers can sit later in the tab strip than the tabs opened from them.
    if (isNew) {
      for (const t of list) if (t.openerTabId != null && !isBlank(urlOf(t))) connect(state, t.id, t.openerTabId);
      for (const [id, p] of arrange(space)) Object.assign(find(space, id), p);
    }
    if (settle) {
      for (const n of [...space.nodes]) if (n.tabId == null) removeNode(space, n.id, 'reconnect');
      space.settled = true;
    }
  }
  // Remember the last few closed windows, and no more.
  const shut = state.spaces.filter((s) => s.windowId == null).sort((a, b) => (b.closedAt ?? 0) - (a.closedAt ?? 0));
  const drop = new Set(shut.filter((s, i) => i >= 10 || !s.nodes.length));
  state.spaces = state.spaces.filter((s) => !drop.has(s));
}
