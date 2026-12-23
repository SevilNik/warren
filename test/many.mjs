// Closes 40 tabs at once and undoes it. Browsers only remember the last 25 closed tabs.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict'; import fs from 'node:fs'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path';
const shots = process.env.SHOTS; const ext = path.join(import.meta.dirname, '../extension'); const data = fs.mkdtempSync(path.join(os.tmpdir(), 'warren-'));
const server = http.createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(`<title>Page ${q.url.slice(1)}</title>`); }); await new Promise((ok) => server.listen(0, '127.0.0.1', ok)); const base = `http://127.0.0.1:${server.address().port}/`;
const c = await chromium.launchPersistentContext(data, { channel: 'chromium', headless: true, viewport: { width: 1440, height: 900 }, args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`] });
try {
  const sw = c.serviceWorkers()[0] ?? await c.waitForEvent('serviceworker'); await c.pages()[0].goto(`${base}0`);
  await sw.evaluate(async (b) => { const ids = [(await chrome.tabs.query({}))[0].id]; for (let i = 1; i < 40; i++) ids.push((await chrome.tabs.create({ url: b + i, active: false, openerTabId: ids[Math.floor((i - 1) / 4)] })).id); }, base);
  const read = async () => { const s = (await sw.evaluate(() => chrome.storage.local.get('state'))).state.spaces[0]; return Object.fromEntries((s?.nodes ?? []).map((n) => [n.url, s.nodes.find((p) => p.id === n.parent)?.url ?? null])); };
  const until = async (what, fn) => { for (let i = 0; i < 80; i++) { if (await fn()) return; await new Promise((r) => setTimeout(r, 150)); } throw new Error(`Timed out: ${what}. Map has ${Object.keys(await read()).length} tabs, browser has ${await sw.evaluate(async () => (await chrome.tabs.query({})).length)}`); };
  await until('40 tabs', async () => Object.keys(await read()).length === 40);
  const m = await c.newPage(); await m.goto(`chrome-extension://${new URL(sw.url()).host}/map/map.html`); await m.getByText('Not now').click();
  const drag = async (x0, y0, x1, y1, name) => { await m.keyboard.press('a'); await m.waitForTimeout(800); await m.keyboard.down('Shift'); await m.mouse.move(x0, y0); await m.mouse.down(); await m.mouse.move(x1, y1, { steps: 5 }); if (shots && name) await m.screenshot({ path: path.join(shots, name) }); await m.mouse.up(); await m.keyboard.up('Shift'); };
  if (shots) for (const look of ['paper', 'sky', 'metro']) { await m.evaluate((v) => chrome.runtime.sendMessage({ type: 'settings', values: { look: v } }), look); await m.waitForTimeout(200); await drag(760, 170, 1150, 600, `pick-${look}.png`); await m.keyboard.press('Escape'); }
  await m.evaluate(() => chrome.runtime.sendMessage({ type: 'settings', values: { look: 'quiet' } })); await m.waitForTimeout(200); const was = await read();
  await drag(60, 70, 1438, 820); assert.match(await m.textContent('#picked'), /40 selected/); await m.locator('#picked .danger').click(); await until('closed', async () => Object.keys(await read()).length === 0);
  await m.getByRole('button', { name: 'Undo' }).click(); await until('all 40 back in place', async () => { const now = await read(); return Object.keys(now).length === 40 && Object.entries(was).every(([k, v]) => now[k] === v); });
  assert.equal(await sw.evaluate(async () => (await chrome.tabs.query({})).length), 41); console.log('  ok  40 tabs closed at once and brought back, each in its place');
  // The same thing Cmd+Shift+T does: ask the browser to reopen its latest closed tab, once.
  const same = async () => { const now = await read(); return Object.keys(now).length === 40 && Object.entries(was).every(([k, v]) => now[k] === v); };
  await m.waitForTimeout(700); await drag(60, 70, 1438, 820); await m.keyboard.press('Delete'); await until('closed again', async () => Object.keys(await read()).length === 0); await m.waitForTimeout(600);
  await sw.evaluate(() => chrome.sessions.restore()); await until('whole group back', same); await m.waitForTimeout(800);
  assert.equal(await sw.evaluate(async () => (await chrome.tabs.query({})).length), 41); assert.ok(await sw.evaluate(async () => (await chrome.tabs.query({ active: true }))[0].url.endsWith('map/map.html'))); console.log('  ok  reopening one closed tab from the browser brings back all 40, and returns to the map');
  await drag(60, 70, 1438, 820); await m.keyboard.press('Delete'); await until('closed a third time', async () => Object.keys(await read()).length === 0);
  await m.keyboard.press('ControlOrMeta+z'); await until('back with Cmd+Z', same); console.log('  ok  Cmd + Z on the map brings them back too');
} catch (e) { console.error(e); process.exitCode = 1; } finally { await c.close(); server.close(); fs.rmSync(data, { recursive: true, force: true }); }
