// Drives the real extension in a real browser, against small pages served from this computer.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path';

// A copy that already has site access, because tests cannot click the browser's permission window.
const ext = fs.mkdtempSync(path.join(os.tmpdir(), 'warren-ext-')); fs.cpSync(path.join(import.meta.dirname, '../extension'), ext, { recursive: true });
const manifest = JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json'))); delete manifest.optional_host_permissions; manifest.host_permissions = ['<all_urls>']; fs.writeFileSync(path.join(ext, 'manifest.json'), JSON.stringify(manifest));
 const shots = process.env.SHOTS; const data = fs.mkdtempSync(path.join(os.tmpdir(), 'warren-'));
const tree = { lighthouses: ['fresnel-lens', 'lighthouse-map', 'pharos', 'keepers', 'fog-signals'], 'fresnel-lens': ['augustin-fresnel', 'refraction'], 'lighthouse-map': ['cordouan', 'bell-rock', 'eddystone'], pharos: ['seven-wonders', 'alexandria'], keepers: ['grace-darling'] };
const titled = (n) => n.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
const server = http.createServer((q, r) => { const n = q.url.slice(1) || 'lighthouses'; r.setHeader('content-type', 'text/html'); r.end(`<title>${titled(n)}</title><body style="font:20px Georgia;margin:60px;background:hsl(${n.length * 37} 60% 95%)"><h1>${titled(n)}</h1><p>Links open in new tabs.</p>${(tree[n] ?? []).map((k) => `<p><a id="${k}" href="/${k}" target="_blank">${titled(k)}</a>`).join('')}`); });
await new Promise((ok) => server.listen(0, '127.0.0.1', ok)); const base = `http://127.0.0.1:${server.address().port}`;
const launch = (...more) => chromium.launchPersistentContext(data, { channel: 'chromium', headless: true, viewport: { width: 1440, height: 900 }, args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, ...more] });
const errors = []; let ctx = await launch();
const worker = async () => ctx.serviceWorkers()[0] ?? ctx.waitForEvent('serviceworker');
const read = async () => (await (await worker()).evaluate(() => chrome.storage.local.get('state'))).state;
const links = (st) => Object.fromEntries(st.spaces.filter((s) => s.windowId != null).flatMap((s) => s.nodes.map((n) => [n.title, s.nodes.find((p) => p.id === n.parent)?.title ?? null])));
async function until(what, fn) { let last; for (let i = 0; i < 80; i++) { try { last = await fn(); if (last) return last; } catch (e) { last = e; } await new Promise((r) => setTimeout(r, 100)); } throw new Error(`Timed out: ${what} (${last})`); }
const ok = (text) => console.log(`  ok  ${text}`);
const snap = (page, name) => shots && page.screenshot({ path: path.join(shots, `${name}.png`) });
try {
  let sw = await worker(); const id = new URL(sw.url()).host;
  const rootPage = ctx.pages()[0]; await rootPage.goto(base); const pages = { lighthouses: rootPage };
  for (const [from, kids] of Object.entries(tree)) for (const k of kids) { const [p] = await Promise.all([ctx.waitForEvent('page'), pages[from].click(`#${k}`)]); await p.waitForLoadState(); pages[k] = p; }
  const all = Object.keys(pages).length;
  const st = await until('all tabs tracked', async () => { const s = await read(); return Object.keys(pages).every((k) => titled(k) in links(s)) && s; }); const l = links(st);
  assert.equal(l.Lighthouses, null); for (const [from, kids] of Object.entries(tree)) for (const k of kids) assert.equal(l[titled(k)], titled(from), k);
  ok(`${all} real tabs, each connected to the tab whose link opened it`);

  const map = await ctx.newPage(); map.on('pageerror', (e) => errors.push(e.message)); map.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text()} ${m.location().url}`); });
  await map.goto(`chrome-extension://${id}/map/map.html`); await map.waitForSelector('.node');
  assert.equal(await map.locator('.node').count(), all); ok('the map shows every tab, and not itself');
  await map.locator('.arrange').click(); await map.waitForTimeout(500); await snap(map, '1-prompt');
  await map.getByText('Not now').click(); await map.waitForSelector('#ask', { state: 'hidden' });

  await map.fill('#search-input', 'fresnel'); assert.equal(await map.textContent('#search-count'), '2 found'); await snap(map, '2-search'); await map.keyboard.press('Escape'); ok('search finds tabs');
  const card = (t) => map.locator('.node', { hasText: titled(t) }).filter({ has: map.locator(`.title:text-is("${titled(t)}")`) });
  await card('bell-rock').locator('.shield').click(); await until('tab in front', () => sw.evaluate(async () => (await chrome.tabs.query({ active: true }))[0].title === 'Bell Rock')); ok('clicking a card goes to the real tab');
  await map.bringToFront();
  const before = (await read()).spaces[0].nodes.find((n) => n.title === 'Eddystone'); const b = await card('eddystone').locator('.shield').boundingBox();
  await map.mouse.move(b.x + 20, b.y + 20); await map.mouse.down(); await map.mouse.move(b.x + 90, b.y + 60, { steps: 5 }); await map.mouse.up();
  await until('move saved', async () => (await read()).spaces[0].nodes.find((n) => n.title === 'Eddystone').x > before.x + 100); ok('dragging moves a card and remembers it');

  const z0 = await map.textContent('#zoom output'); await map.mouse.move(700, 450); await map.keyboard.down('Control'); await map.mouse.wheel(0, -40); await map.keyboard.up('Control'); await until('zoom', async () => await map.textContent('#zoom output') !== z0);
  const t0 = await map.evaluate(() => world.style.transform); await map.mouse.wheel(150, 90); await until('pan', async () => await map.evaluate(() => world.style.transform) !== t0); ok('scrolling moves the map both ways; Ctrl + scroll zooms');
  await map.waitForSelector('#map:not([hidden])'); await snap(map, '3-zoomed'); await map.keyboard.press('0'); await map.waitForTimeout(450);

  await card('lighthouse-map').hover(); await map.waitForTimeout(100); const foldId = (await read()).spaces[0].nodes.find((n) => n.title === 'Lighthouse Map').id;
  await map.evaluate((i) => document.querySelector(`[data-id="${i}"] [aria-label="Fold this branch"]`).click(), foldId); await until('fold', async () => (await map.locator('.stack').textContent()) === '3 tabs'); await snap(map, '4-folded'); await map.locator('.stack').click(); await until('unfold', async () => await map.locator('.stack').count() === 0); ok('a branch folds into a stack and opens again');

  const closeId = foldId; await map.evaluate((i) => document.querySelector(`[data-id="${i}"] [aria-label="Close tab"]`).click(), closeId);
  await until('reconnected', async () => links(await read()).Cordouan === 'Lighthouses'); await map.getByRole('button', { name: 'Undo' }).click();
  await until('undone', async () => { const x = links(await read()); return x['Lighthouse Map'] === 'Lighthouses' && x.Cordouan === 'Lighthouse Map'; }); ok('closing reconnects the branch; Undo reopens the tab in its place');
  await map.bringToFront();

  // Move a group together, and check that only Arrange moves it again.
  await map.keyboard.press('a'); await map.waitForTimeout(700); const spots = async () => Object.fromEntries((await read()).spaces[0].nodes.map((n) => [n.title, [n.x, n.y]])); const s0 = await spots(); const group = ['Seven Wonders', 'Alexandria', 'Pharos'];
  for (const g of group) { await map.keyboard.down('Shift'); await card(g.toLowerCase().replaceAll(' ', '-')).locator('.shield').click(); await map.keyboard.up('Shift'); }
  const g0 = await card('pharos').locator('.shield').boundingBox(); await map.mouse.move(g0.x + 40, g0.y + 30); await map.mouse.down(); await map.mouse.move(g0.x + 70, g0.y - 90, { steps: 6 }); await snap(map, '9-group'); await map.mouse.up();
  await until('group moved', async () => (await spots()).Pharos[1] !== s0.Pharos[1]); const s1 = await spots(); const by = [s1.Pharos[0] - s0.Pharos[0], s1.Pharos[1] - s0.Pharos[1]];
  for (const k of Object.keys(s0)) assert.deepEqual(s1[k], group.includes(k) ? [s0[k][0] + by[0], s0[k][1] + by[1]] : s0[k], k); ok('dragging one selected card moves the whole group, and nothing else'); await map.keyboard.press('Escape');
  const extra = await sw.evaluate(async (b) => { const from = (await chrome.tabs.query({})).find((t) => t.title === 'Pharos'); const ids = []; for (let i = 0; i < 3; i++) ids.push((await chrome.tabs.create({ url: `${b}/extra-${i}`, active: false, openerTabId: from.id })).id); return ids; }, base);
  await until('new tabs', async () => 'Extra 2' in await spots()); await pages['bell-rock'].bringToFront(); await pages['bell-rock'].reload(); await map.bringToFront(); await sw.evaluate((ids) => chrome.tabs.remove(ids), extra); await until('extras gone', async () => !('Extra 2' in await spots()));
  await map.reload(); await map.waitForSelector('.node'); await map.waitForTimeout(400); assert.deepEqual(await spots(), s1); ok('cards stay put when tabs open, close or reload, and when the map is reopened');
  await map.keyboard.press('a'); await until('arranged', async () => (await spots()).Pharos[1] !== s1.Pharos[1]); ok('only Arrange moves them back into the tree'); await map.waitForTimeout(500);

  // Close many tabs with a box.
  await map.keyboard.press('a'); await map.waitForTimeout(700); const start = links(await read()); const at = async (t) => card(t).locator('.shield').boundingBox();
  const drag = async (names) => { const r = await Promise.all(names.map(at)); const x0 = Math.min(...r.map((q) => q.x)) - 8; const y0 = Math.min(...r.map((q) => q.y)) - 8; const x1 = Math.max(...r.map((q) => q.x + q.width)) - 12; const y1 = Math.max(...r.map((q) => q.y + q.height)) - 12; await map.keyboard.down('Shift'); await map.mouse.move(x0, y0); await map.mouse.down(); await map.mouse.move(x1, y1, { steps: 6 }); };
  await drag(['cordouan', 'bell-rock', 'eddystone']); await map.waitForTimeout(100); await snap(map, '7-box'); await map.mouse.up(); assert.equal(await map.locator('.node.picked').count(), 3); assert.equal(await map.locator('#box').isVisible(), false);
  await card('fog-signals').locator('.shield').click(); await until('four picked', async () => await map.locator('.node.picked').count() === 4); await card('bell-rock').locator('.shield').click(); await until('three picked', async () => await map.locator('.node.picked').count() === 3); await map.keyboard.up('Shift');
  assert.match(await map.textContent('#picked'), /3 selected.*Close 3 tabs/); await map.keyboard.press('Escape'); await until('cleared', async () => await map.locator('.node.picked').count() === 0); ok('Shift + drag picks tabs, Shift + click changes the pick, Escape clears it');
  await sw.evaluate(() => chrome.tabs.create({ url: 'chrome://newtab/', active: false })); await until('blank tab', async () => Object.keys(links(await read())).length === all + 1);
  await map.keyboard.press('a'); await map.waitForTimeout(700); await map.keyboard.down('Shift'); await map.mouse.move(70, 60); await map.mouse.down(); await map.mouse.move(1435, 815, { steps: 8 }); await map.mouse.up(); await map.keyboard.up('Shift'); await until('all picked', async () => await map.locator('.node.picked').count() === all + 1);
  await map.keyboard.press('Delete'); await until('all closed', async () => Object.keys(links(await read())).length === 0 && await sw.evaluate(async () => (await chrome.tabs.query({})).length) === 1); await map.waitForTimeout(200); await snap(map, '8-closed');
  await map.getByRole('button', { name: 'Undo' }).click(); await until('all back', async () => { const x = links(await read()); return Object.keys(x).length === all && Object.entries(start).every(([k, v]) => x[k] === v); }); assert.equal(await sw.evaluate(async () => (await chrome.tabs.query({})).length), all + 1); ok(`closing all ${all + 1} tabs at once, then Undo, rebuilds the same map`);
  for (const k of ['cordouan', 'pharos', 'lighthouses']) pages[k] = ctx.pages().find((p) => p.url().endsWith(k === 'lighthouses' ? `${server.address().port}/` : `/${k}`)); await map.bringToFront(); await map.keyboard.press('a'); await map.waitForTimeout(600);

  await map.locator('.gear').click(); await map.waitForTimeout(150); await snap(map, '5-settings');
  for (const look of ['Paper map', 'Night sky', 'Metro map', 'Quiet and minimal']) {
    await map.locator('#settings .look', { hasText: look }).click(); await map.waitForTimeout(150); await map.keyboard.press('Escape'); await map.keyboard.press('a'); await map.waitForTimeout(550); await snap(map, `look-${look.split(' ')[0].toLowerCase()}`); await map.locator('.gear').click();
  }
  await map.keyboard.press('Escape'); await map.emulateMedia({ colorScheme: 'dark' }); await map.waitForTimeout(300); await snap(map, 'look-quiet-dark'); ok('all four looks switch from Settings');

  await map.locator('.gear').click(); await map.locator('.switch').check(); await until('pictures on', async () => (await read()).settings.previews); await map.keyboard.press('Escape');
  for (const k of ['cordouan', 'pharos', 'lighthouses']) { await pages[k].bringToFront(); await pages[k].waitForTimeout(1700); }
  await map.bringToFront(); await until('pictures', async () => await map.locator('.node.pictured').count() >= 2); await map.keyboard.press('0'); await map.waitForTimeout(400); for (let i = 0; i < 3; i++) await map.keyboard.press('+', { delay: 350 }); await map.waitForTimeout(400); await snap(map, '6-pictures'); ok('pictures appear for tabs that were looked at');
  await map.locator('.gear').click(); await map.locator('.switch').uncheck(); await until('pictures deleted', () => sw.evaluate(async () => !Object.keys(await chrome.storage.local.get(null)).some((k) => k.startsWith('shot:')))); await map.keyboard.press('Escape'); ok('turning pictures off deletes them');

  await sw.evaluate(() => chrome.tabs.create({ url: 'chrome://newtab/' })); await until('new tab stands alone', async () => { const x = links(await read()); return Object.entries(x).some(([k, v]) => /new tab/i.test(k) && v === null); }); ok('a tab from the + button stands alone');
  await until('no write errors', async () => (await read()).spaces.length === 1);
  assert.deepEqual(errors, []); ok('no errors on the map page');

  const p0 = await card('keepers').locator('.shield').boundingBox(); await map.mouse.move(p0.x + 20, p0.y + 20); await map.mouse.down(); await map.mouse.move(p0.x + 60, p0.y + 75, { steps: 4 }); await map.mouse.up(); await map.waitForTimeout(300); const placedAt = (await spots()).Keepers;
  const was = links(await read()); await ctx.close(); ctx = await launch('--restore-last-session'); sw = await worker();
  await until('map restored after restart', async () => { const now = links(await read()); return Object.keys(tree['lighthouse-map']).length && Object.entries(was).filter(([k]) => !/new tab/i.test(k)).every(([k, v]) => k in now && now[k] === v); }); assert.deepEqual((await spots()).Keepers, placedAt); ok('after quitting and reopening the browser, the whole map is back, with cards where they were put');
} catch (e) { console.error(e); process.exitCode = 1; } finally { await ctx.close(); server.close(); for (const d of [data, ext]) fs.rmSync(d, { recursive: true, force: true }); }
