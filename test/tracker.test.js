import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../extension/tracker.js';
import { emptyState, shown, treeOrder } from '../extension/map/model.js';
import { arrange, placeChild } from '../extension/map/layout.js';

const tab = (id, url, extra = {}) => ({ id, windowId: 1, url: url && `https://${url}.example/`, title: url, ...extra });
const n = (st, id) => T.nodeForTab(st, id)?.node;
const parentTab = (st, id) => { const { space, node } = T.nodeForTab(st, id); return space.nodes.find((p) => p.id === node.parent)?.tabId ?? null; };
function family() { // 1 opened 2 and 3; 2 opened 4 and 5
  const st = emptyState();
  T.addTab(st, tab(1, 'a')); T.addTab(st, tab(2, 'b', { openerTabId: 1 })); T.addTab(st, tab(3, 'c', { openerTabId: 1 }));
  T.addTab(st, tab(4, 'd'), 2); T.addTab(st, tab(5, 'e', { openerTabId: 2 }));
  return st;
}
const noOverlap = (list) => list.forEach((p, i) => list.slice(i + 1).forEach((q) => assert.ok(!(p.x < q.x + q.w && p.x + p.w > q.x && p.y < q.y + q.h && p.y + p.h > q.y), `${p.url} over ${q.url}`)));

test('links connect tabs; colors follow branches; nothing overlaps', () => {
  const st = family();
  assert.deepEqual([1, 2, 3, 4, 5].map((i) => parentTab(st, i)), [null, 1, 1, 2, 2]);
  assert.equal(n(st, 1).color, -1); assert.notEqual(n(st, 2).color, n(st, 3).color); assert.equal(n(st, 4).color, n(st, 2).color);
  noOverlap(st.spaces[0].nodes);
});
test('a tab from Cmd+T stands alone even though the browser names an opener', () => {
  const st = family(); T.addTab(st, { id: 9, windowId: 1, pendingUrl: 'chrome://newtab/', openerTabId: 1 });
  assert.equal(parentTab(st, 9), null); assert.equal(n(st, 9).title, 'New tab');
});
test('a late "opened from" message still connects, and never makes a loop', () => {
  const st = family(); T.addTab(st, tab(6, 'f')); T.connect(st, 6, 3); assert.equal(parentTab(st, 6), 3);
  T.connect(st, 1, 4); assert.equal(parentTab(st, 1), null); T.connect(st, 6, 1); assert.equal(parentTab(st, 6), 3);
});
test('closing reconnects children, and reopening puts everything back', () => {
  const st = family(); const at = { ...n(st, 2) };
  assert.deepEqual(T.removeTab(st, 2, false), []); assert.equal(parentTab(st, 4), 1);
  T.addTab(st, tab(20, 'b'));
  assert.equal(parentTab(st, 20), 1); assert.equal(parentTab(st, 4), 20); assert.equal(n(st, 20).x, at.x); assert.equal(st.spaces[0].nodes[1].tabId, 20);
});
test('closing can leave children alone or name the whole branch', () => {
  let st = family(); st.settings.closing = 'leave'; T.removeTab(st, 2, false); assert.equal(parentTab(st, 4), null);
  st = family(); st.settings.closing = 'branch'; assert.deepEqual(T.removeTab(st, 2, false).sort(), [4, 5]);
});
test('moving a tab to another window keeps both trees whole', () => {
  const st = family(); T.moveTab(st, tab(2, 'b', { windowId: 7 }));
  assert.equal(st.spaces.length, 2); assert.equal(parentTab(st, 4), 1); assert.equal(parentTab(st, 2), null);
});
test('the map comes back after quitting and restarting', () => {
  const st = family(); st.spaces[0].name = 'Trip'; n(st, 3).x = 5555;
  for (const i of [1, 2, 3, 4, 5]) T.removeTab(st, i, true);
  T.forgetTabIds(st);
  // Same numbers, different tabs, one new tab, restored in pieces.
  const back = [tab(3, 'a', { windowId: 50 }), tab(1, 'b', { windowId: 50 }), tab(2, 'c', { windowId: 50 }), tab(8, 'd', { windowId: 50 }), tab(9, 'new', { windowId: 50 })];
  T.reconcile(st, back);
  assert.equal(st.spaces.length, 1); assert.equal(st.spaces[0].name, 'Trip'); assert.equal(shown(st.spaces[0]).nodes.length, 5);
  T.reconcile(st, [...back, tab(10, 'e', { windowId: 50 })], { settle: true });
  assert.equal(parentTab(st, 1), 3); assert.equal(parentTab(st, 8), 1); assert.equal(parentTab(st, 10), 1); assert.equal(n(st, 2).x, 5555);
  assert.equal(st.spaces[0].nodes.length, 6);
});
test('a window whose tabs arrive one at a time still gets its map back', () => {
  const st = family(); for (const i of [1, 2, 3, 4, 5]) T.removeTab(st, i, true);
  const back = ['a', 'b', 'c', 'd', 'e'].map((u, i) => tab(30 + i, u, { windowId: 9 })); back.forEach((t) => T.addTab(st, t));
  T.reconcile(st, back, { settle: true });
  assert.equal(st.spaces.length, 1); assert.equal(parentTab(st, 33), 31);
});
test('an unrelated new window does not take over an old map', () => {
  const st = family(); for (const i of [1, 2, 3, 4, 5]) T.removeTab(st, i, true);
  T.reconcile(st, [tab(40, 'a', { windowId: 9 })], { settle: true });
  assert.equal(T.spaceForWindow(st, 9).nodes.length, 1); assert.equal(st.spaces.length, 2);
});
test('installing with tabs already open maps them, whatever their order', () => {
  const st = emptyState(); T.reconcile(st, [tab(2, 'b', { openerTabId: 1 }), tab(1, 'a'), ...Array.from({ length: 20 }, (_, i) => tab(100 + i, `s${i}`))], { settle: true });
  assert.equal(parentTab(st, 2), 1); noOverlap(st.spaces[0].nodes);
});
test('tabs closed while the extension was asleep are dropped, children kept', () => {
  const st = family(); T.reconcile(st, [tab(1, 'a'), tab(4, 'd'), tab(3, 'c')], { settle: true });
  assert.equal(st.spaces[0].nodes.length, 3); assert.equal(parentTab(st, 4), 1);
});
test('arranging 80 tabs never overlaps, folded branches travel along', () => {
  const st = family(); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const sp = st.spaces[0];
  for (let i = 0; i < 75; i++) T.addTab(st, tab(200 + i, `r${i}`), rnd() < 0.2 ? null : sp.nodes[Math.floor(rnd() * sp.nodes.length)].tabId);
  noOverlap(sp.nodes);
  for (const [id, p] of arrange(sp)) Object.assign(sp.nodes.find((q) => q.id === id), p);
  noOverlap(sp.nodes); assert.equal(treeOrder(sp).length, 80);
  const b = n(st, 2); const d = n(st, 4); b.folded = true; const off = d.y - b.y; b.y += 900; d.y += 900;
  for (const [id, p] of arrange(sp)) Object.assign(sp.nodes.find((q) => q.id === id), p);
  assert.equal(d.y - b.y, off); assert.ok(placeChild(sp, n(st, 1)));
});
test('undo rebuilds the same tree, whatever order the tabs return in', () => {
  const orders = [[1, 2, 4, 5], [5, 4, 2, 1], [2, 5, 1, 4], [4, 1, 2], [1, 2, 3, 4, 5]];
  for (const shut of orders) for (const back of orders.filter((o) => o.length === shut.length)) {
    const st = family(); const links = st.spaces[0].nodes.map((x) => [x.id, x.parent]); const url = Object.fromEntries([1, 2, 3, 4, 5].map((i) => [i, n(st, i).url]));
    shut.forEach((i) => T.removeTab(st, i, false)); st.plan = { links, until: Date.now() + 9999 };
    back.forEach((i) => { T.addTab(st, { id: 60 + i, windowId: 1, url: url[i], title: 'x' }); T.followPlan(st); });
    assert.deepEqual(new Map(st.spaces[0].nodes.map((x) => [x.id, x.parent])), new Map(links), `${shut} / ${back}`); assert.equal(st.plan, undefined);
  }
});
test('an undo that can never finish is dropped', () => { const st = family(); st.plan = { links: [['gone', null]], until: 5 }; T.followPlan(st, 6); assert.equal(st.plan, undefined); });
test('only a real "reopen closed tab" brings the group back, not the same address opened again', () => {
  const setup = () => { const st = family(); const ids = [2, 4, 5].map((i) => n(st, i).id); T.rememberBatch(st, ids, 1000); [2, 4, 5].forEach((i) => T.removeTab(st, i, false)); return st; };
  const all = ['b', 'd', 'e'].map((u) => `https://${u}.example/`);
  let st = setup(); let back = T.addTab(st, tab(50, 'e'));
  assert.equal(T.returnedFromBatch(st, back, all, 2000), false); assert.equal(T.returnedFromBatch(st, back, all.slice(0, 2), 2000), true); assert.equal(T.returnedFromBatch(st, back, all.slice(0, 2), 1000 + 31 * 60000), false);
  assert.deepEqual(T.startReturn(st).urls, all.slice(0, 2)); assert.equal(T.startReturn(st), null);
  st = setup(); back = T.addTab(st, tab(51, 'other')); assert.equal(T.returnedFromBatch(st, back, [], 2000), false);
});
