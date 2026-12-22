// The tab tree. Pure data and functions, so it can be tested without a browser.
export const CARD_W = 1000;
export const CARD_H = 520;
export const COLORS = 6;
export const DEFAULTS = { look: 'quiet', closing: 'reconnect', previews: false, asked: false };

export const newId = () => crypto.randomUUID();
/** A space is one browser window. windowId is null once that window is closed. */
export const newSpace = (windowId, name = '') => ({ id: newId(), windowId, name, look: null, nodes: [] });
export const emptyState = () => ({ version: 1, settings: { ...DEFAULTS }, spaces: [], closed: [] });
export const find = (space, id) => space.nodes.find((n) => n.id === id);
export const childrenOf = (space, id) => space.nodes.filter((n) => n.parent === id);

export function descendantsOf(space, id) {
  const out = [];
  const walk = (p) => childrenOf(space, p).forEach((n) => { out.push(n); walk(n.id); });
  walk(id);
  return out;
}

/** Tabs in reading order: each tab is followed by the tabs opened from it. */
export function treeOrder(space, { skipFolded = false } = {}) {
  const out = [];
  const walk = (parent, depth) => childrenOf(space, parent).forEach((n) => {
    out.push({ node: n, depth });
    if (!(skipFolded && n.folded)) walk(n.id, depth + 1);
  });
  walk(null, 0);
  return out;
}
export const visibleNodes = (space) => treeOrder(space, { skipFolded: true }).map((e) => e.node);

/** Every branch off a main tab gets the next free color; deeper tabs keep it. */
export function colorFor(space, parent) {
  if (!parent) return -1;
  if (parent.color >= 0) return parent.color;
  const used = childrenOf(space, parent.id).map((n) => n.color);
  for (let i = 0; i < COLORS; i++) if (!used.includes(i)) return i;
  return used.length % COLORS;
}

/** Removes a tab. Its children join its parent, or stand alone when mode is 'leave'. */
export function removeNode(space, id, mode) {
  const node = find(space, id);
  if (!node) return null;
  for (const n of childrenOf(space, id)) n.parent = mode === 'leave' ? null : node.parent;
  space.nodes = space.nodes.filter((n) => n !== node);
  return node;
}

/** What to show: a copy without tabs that are still waiting to be restored. */
export function shown(space) {
  const copy = { ...space, nodes: space.nodes.map((n) => ({ ...n })) };
  for (const n of [...copy.nodes]) if (n.tabId == null) removeNode(copy, n.id, 'reconnect');
  return copy;
}

export const isBlank = (url) => !url || /^(about:blank|(chrome|brave|edge|vivaldi|opera):\/\/(newtab|new-tab-page|startpage)\/?)/i.test(url);
export const hostOf = (url) => { try { const u = new URL(url); return u.protocol === 'file:' ? 'File' : u.host.replace(/^www\./, ''); } catch { return url; } };
