// Draws the lines between pages, in screen space so they stay crisp at any zoom.
import { s } from './dom.js';

export const STACK = { w: 150, h: 44, gap: 56 };

const middle = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

/** Picks the facing sides of two boxes. */
export function facing(a, b) {
  const ca = middle(a); const cb = middle(b);
  const gapX = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w));
  const gapY = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
  if (gapX >= 0 || gapX >= gapY) return cb.x >= ca.x ? 'right' : 'left';
  return cb.y >= ca.y ? 'bottom' : 'top';
}
const DIR = { right: [1, 0], left: [-1, 0], bottom: [0, 1], top: [0, -1] };

export function endpoints(a, b, side, slot = 0.5) {
  const [dx, dy] = DIR[side]; const cb = middle(b);
  const from = dx ? { x: dx > 0 ? a.x + a.w : a.x, y: a.y + a.h * slot } : { x: a.x + a.w * slot, y: dy > 0 ? a.y + a.h : a.y };
  const to = dx ? { x: dx > 0 ? b.x : b.x + b.w, y: cb.y } : { x: cb.x, y: dy > 0 ? b.y : b.y + b.h };
  return [{ ...from, dx, dy }, { ...to, dx, dy }];
}

/** links: [{from, to, color}] with boxes in screen pixels. */
export function drawEdges(under, over, links, look) {
  const groups = new Map();
  for (const l of links) {
    l.side = facing(l.from, l.to);
    const key = `${l.id}|${l.side}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(l);
  }
  const lines = []; const ends = [];
  for (const group of groups.values()) {
    const across = DIR[group[0].side][0];
    group.sort((p, q) => (across ? middle(p.to).y - middle(q.to).y : middle(p.to).x - middle(q.to).x));
    group.forEach((l, i) => {
      const slot = group.length === 1 ? 0.5 : 0.25 + (0.5 * i) / (group.length - 1);
      const [a, b] = endpoints(l.from, l.to, l.side, slot);
      // Lines run under the cards; dots, stars and arrowheads sit on top.
      for (const [tag, attrs] of look.edge(a, b, l.color)) (attrs.fill ? ends : lines).push(s(tag, { fill: 'none', ...attrs }));
    });
  }
  under.replaceChildren(...lines); over.replaceChildren(...ends);
}
