// Where tabs go: beside the tab they came from, or in a tidy tree on Arrange.
import { childrenOf, descendantsOf, find, visibleNodes, CARD_W, CARD_H } from './model.js';

export const GAP_X = 400;
export const GAP_Y = 120;
const overlaps = (a, b, gap) => a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y;

export function boundsOf(nodes) {
  const x = Math.min(...nodes.map((n) => n.x)); const y = Math.min(...nodes.map((n) => n.y));
  return { x, y, w: Math.max(...nodes.map((n) => n.x + n.w)) - x, h: Math.max(...nodes.map((n) => n.y + n.h)) - y };
}

/** Which way a branch grows: away from its main tab. */
export function sideOf(space, node) {
  const parent = find(space, node.parent);
  return parent && node.x + node.w / 2 < parent.x + parent.w / 2 ? -1 : 1;
}

export function placeChild(space, parent, self = null) {
  const side = sideOf(space, parent); const others = visibleNodes(space).filter((n) => n.id !== self);
  const kids = childrenOf(space, parent.id).filter((k) => k.id !== self && (k.x > parent.x ? 1 : -1) === side);
  const box = { x: side > 0 ? parent.x + parent.w + GAP_X : parent.x - CARD_W - GAP_X, y: kids.length ? Math.max(...kids.map((k) => k.y + k.h)) + GAP_Y : parent.y, w: CARD_W, h: CARD_H };
  for (let i = 0; i <= others.length; i++) {
    const hit = others.find((n) => overlaps(box, n, GAP_Y - 1));
    if (!hit) break;
    box.y = hit.y + hit.h + GAP_Y;
  }
  return { x: Math.round(box.x), y: Math.round(box.y) };
}

const columnsFor = (count) => Math.max(3, Math.ceil(Math.sqrt(count)));

/** Tabs without connections fill rows underneath the trees. */
export function placeRoot(space) {
  const all = space.nodes; if (!all.length) return { x: 0, y: 0 };
  const trees = all.filter((n) => n.parent || childrenOf(space, n.id).length); const b = boundsOf(all);
  const top = trees.length ? boundsOf(trees).y + boundsOf(trees).h + GAP_Y * 2 : b.y; const cols = columnsFor(all.length - trees.length + 1);
  for (let i = 0; ; i++) {
    const box = { x: b.x + (i % cols) * (CARD_W + GAP_X), y: top + Math.floor(i / cols) * (CARD_H + GAP_Y), w: CARD_W, h: CARD_H };
    if (!all.some((n) => overlaps(box, n, 20))) return { x: box.x, y: box.y };
  }
}

/** Returns a Map of id -> {x, y}. Trees stack; big ones branch both ways; lone tabs go in rows below. */
export function arrange(space) {
  const at = new Map(); const heights = new Map();
  const kidsOf = (n) => (n.folded ? [] : childrenOf(space, n.id));
  const total = (list) => list.reduce((s, k) => s + height(k), 0) + Math.max(0, list.length - 1) * GAP_Y;
  function height(n) {
    if (!heights.has(n.id)) heights.set(n.id, Math.max(n.h, total(kidsOf(n))));
    return heights.get(n.id);
  }
  function column(parent, px, list, side, mid) {
    let y = mid - total(list) / 2;
    for (const k of list) {
      const x = side > 0 ? px + parent.w + GAP_X : px - GAP_X - k.w; const m = y + height(k) / 2;
      at.set(k.id, { x: Math.round(x), y: Math.round(m - k.h / 2) });
      column(k, x, kidsOf(k), side, m);
      y += height(k) + GAP_Y;
    }
  }
  const roots = childrenOf(space, null); const trees = roots.filter((r) => childrenOf(space, r.id).length); const lone = roots.filter((r) => !trees.includes(r));
  let top = 0;
  for (const root of trees) {
    const kids = kidsOf(root); let right = kids; let left = [];
    if (kids.length >= 4) {
      const half = total(kids) / 2; right = [];
      for (const k of kids) (total(right) < half ? right : left).push(k);
    }
    const h = Math.max(root.h, total(right), total(left)); const mid = top + h / 2;
    at.set(root.id, { x: 0, y: Math.round(mid - root.h / 2) });
    column(root, 0, right, 1, mid); column(root, 0, left, -1, mid);
    top += h + GAP_Y * 2;
  }
  const cols = columnsFor(lone.length); const x0 = trees.length ? Math.min(0, ...[...at.values()].map((p) => p.x)) : 0;
  lone.forEach((n, i) => at.set(n.id, { x: x0 + (i % cols) * (CARD_W + GAP_X), y: top + Math.floor(i / cols) * (CARD_H + GAP_Y) }));
  // Tabs inside a folded branch travel with the tab they are folded into.
  for (const n of space.nodes) {
    if (!n.folded || !at.has(n.id)) continue;
    const d = { x: at.get(n.id).x - n.x, y: at.get(n.id).y - n.y };
    for (const k of descendantsOf(space, n.id)) at.set(k.id, { x: k.x + d.x, y: k.y + d.y });
  }
  return at;
}
