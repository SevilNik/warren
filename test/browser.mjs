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

  const was = links(await read()); await ctx.close(); ctx = await launch('--restore-last-session'); sw = await worker();
  await until('map restored after restart', async () => { const now = links(await read()); return Object.keys(tree['lighthouse-map']).length && Object.entries(was).filter(([k]) => !/new tab/i.test(k)).every(([k, v]) => k in now && now[k] === v); }); ok('after quitting and reopening the browser, the whole map is back');
} catch (e) { console.error(e); process.exitCode = 1; } finally { await ctx.close(); server.close(); for (const d of [data, ext]) fs.rmSync(d, { recursive: true, force: true }); }
