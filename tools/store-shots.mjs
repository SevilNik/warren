// Makes the Chrome Web Store images in store/, using invented demo pages.
import { chromium } from 'playwright-core';
import fs from 'node:fs'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path';
const root = path.join(import.meta.dirname, '..'); const out = path.join(root, 'store');
const ext = fs.mkdtempSync(path.join(os.tmpdir(), 'wx-')); const data = fs.mkdtempSync(path.join(os.tmpdir(), 'wd-'));
fs.cpSync(path.join(root, 'extension'), ext, { recursive: true }); const m = JSON.parse(fs.readFileSync(`${ext}/manifest.json`)); delete m.optional_host_permissions; m.host_permissions = ['<all_urls>']; fs.writeFileSync(`${ext}/manifest.json`, JSON.stringify(m));
const P = { // page: [title, site, color, text, links]
  lisbon: ['A week in Lisbon', 'slowtrips', '#c2410c', 'Seven days of tiled streets, steep trams and long lunches. Start with the neighborhoods, then plan the food around them.', ['alfama', 'food', 'trams', 'sintra', 'stay']],
  alfama: ['Alfama on foot', 'slowtrips', '#c2410c', 'The oldest quarter is best without a plan. Go up in the morning and come down at dusk.', ['tiles', 'fado']],
  tiles: ['How azulejo tiles are made', 'craftnotes', '#1d4ed8', 'Each tile is glazed white, painted by hand and fired again.', []], fado: ['Where to hear fado', 'nightlisten', '#7e22ce', 'Small rooms, low lights, no talking during the songs.', []],
  food: ['What to eat in Lisbon', 'tablefinds', '#15803d', 'Grilled sardines in June, clams in garlic all year, and a custard tart every day.', ['pastel', 'market', 'sardines']],
  pastel: ['Custard tarts at home', 'tablefinds', '#15803d', 'A very hot oven is the whole secret.', []], market: ['The market hall guide', 'tablefinds', '#15803d', 'Go before noon. Share everything.', []], sardines: ['Sardine season', 'craftnotes', '#1d4ed8', 'The best ones arrive in early summer.', []],
  trams: ['Riding the old trams', 'railfans', '#a16207', 'Board at the first stop if you want a seat by the window.', ['tickets']], tickets: ['Day passes explained', 'railfans', '#a16207', 'One card works on trams, buses and the metro.', []],
  sintra: ['Day trip to Sintra', 'slowtrips', '#c2410c', 'Palaces in the fog, forty minutes by train.', ['palace']], palace: ['The palace on the hill', 'craftnotes', '#1d4ed8', 'Walk up through the gardens instead of taking the bus.', []],
  stay: ['Choosing where to stay', 'slowtrips', '#c2410c', 'Flat streets are worth paying for.', []],
};
const art = (c, n) => `<svg viewBox="0 0 400 260" style="width:46%;float:right;margin:0 0 20px 32px;border-radius:8px"><rect width="400" height="260" fill="${c}" opacity=".16"/><circle cx="${90 + n * 17 % 220}" cy="80" r="38" fill="${c}" opacity=".55"/>${[0, 1, 2, 3, 4].map((i) => `<path d="M${i * 84} 260V${140 + (i * 37 + n * 23) % 70}l42-34 42 34V260Z" fill="${c}" opacity="${0.35 + i * 0.13}"/>`).join('')}</svg>`;
const server = http.createServer((q, r) => {
  const k = q.url.slice(1); if (k.startsWith('icon')) { r.setHeader('content-type', 'image/svg+xml'); return r.end(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#${k.split('-')[1]}"/><text x="16" y="23" font-size="20" font-family="Georgia" font-weight="700" fill="#fff" text-anchor="middle">${k.split('-')[2]}</text></svg>`); }
  const p = P[k]; if (!p) { r.statusCode = 404; return r.end(); } const [t, site, c, text, links] = p; r.setHeader('content-type', 'text/html; charset=utf-8');
  r.end(`<!doctype html><title>${t}</title><link rel="icon" href="/icon-${c.slice(1)}-${site[0].toUpperCase()}"><body style="margin:0;font:21px/1.55 Georgia;color:#1c1c1c;background:#fff"><div style="background:${c};color:#fff;padding:16px 56px;font:700 22px system-ui">${site}</div><div style="padding:36px 56px">${art(c, t.length)}<h1 style="font-size:50px;line-height:1.1;margin:0 0 20px">${t}</h1><p>${text}</p>${links.map((l) => `<p><a id="${l}" style="color:${c}" target="_blank" href="http://${P[l][1]}.example/${l}">${P[l][0]}</a></p>`).join('')}</div>`);
}); await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const c = await chromium.launchPersistentContext(data, { channel: 'chromium', headless: true, viewport: { width: 1280, height: 800 }, args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, `--host-resolver-rules=MAP *.example 127.0.0.1:${server.address().port}`] });
try {
  const w = c.serviceWorkers()[0] ?? await c.waitForEvent('serviceworker'); const base = `chrome-extension://${new URL(w.url()).host}/map/map.html`;
  const map = await c.newPage(); await map.goto(base); await map.evaluate(() => chrome.runtime.sendMessage({ type: 'settings', values: { previews: true, asked: true } }));
  const first = c.pages()[0]; await first.bringToFront(); await first.goto('http://slowtrips.example/lisbon'); await first.waitForTimeout(1500);
  const visit = async (page, k) => { for (const l of P[k][4]) { await page.bringToFront(); const [n] = await Promise.all([c.waitForEvent('page'), page.click(`#${l}`)]); await n.waitForLoadState(); await n.bringToFront(); await n.waitForTimeout(1500); await visit(n, l); } };
  await visit(first, 'lisbon'); await first.bringToFront(); await first.waitForTimeout(300); await map.bringToFront();
  const look = async (id) => { await map.evaluate((v) => chrome.runtime.sendMessage({ type: 'settings', values: { look: v } }), id); await map.waitForTimeout(200); await map.keyboard.press('a'); await map.waitForTimeout(1500); };
  const snap = (n) => map.screenshot({ path: path.join(out, n) });
  await look('quiet'); for (let i = 0; i < 3; i++) { await map.keyboard.press('+'); await map.waitForTimeout(900); } await map.mouse.move(640, 640); await map.mouse.wheel(345, 0); await map.waitForTimeout(400); await snap('1-pictures.png');
  await map.emulateMedia({ colorScheme: 'dark' }); await look('quiet'); await snap('2-quiet-dark.png');
  await look('metro'); await snap('3-metro.png'); await look('sky'); await snap('4-night-sky.png'); await look('paper'); await snap('5-paper.png');
  const icon = fs.readFileSync(path.join(root, 'tools/icon.svg'), 'utf8'); const tile = await c.newPage(); await tile.setViewportSize({ width: 440, height: 280 });
  await tile.setContent(`<body style="margin:0;height:280px;background:#25282d;display:grid;place-items:center"><svg viewBox="0 0 440 280" width="440" height="280" fill="none" stroke-width="5" stroke-linecap="round"><path d="M186 140C250 140 230 70 292 70M186 140H292M186 140C250 140 230 210 292 210" stroke="#737a84"/><path d="M186 140C250 140 230 70 292 70" stroke="#7fb2f0"/><path d="M186 140H292" stroke="#8ccf9a"/><path d="M186 140C250 140 230 210 292 210" stroke="#f0a56b"/><rect x="62" y="92" width="124" height="96" rx="16" fill="#f2f4f6"/><rect x="294" y="42" width="84" height="56" rx="12" fill="#7fb2f0"/><rect x="294" y="112" width="84" height="56" rx="12" fill="#8ccf9a"/><rect x="294" y="182" width="84" height="56" rx="12" fill="#f0a56b"/></svg>`); await tile.screenshot({ path: path.join(out, 'promo-440x280.png') });
} finally { await c.close(); server.close(); for (const d of [ext, data]) fs.rmSync(d, { recursive: true, force: true }); }
