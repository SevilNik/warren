// Redraws extension/icons from tools/icon.svg. Needs: npx playwright-core install chromium
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const svg = fs.readFileSync(new URL('./icon.svg', import.meta.url), 'utf8'); const b = await chromium.launch();
for (const n of [16, 32, 48, 128]) { const p = await b.newPage({ viewport: { width: n, height: n } }); await p.setContent(`<style>body{margin:0}svg{display:block;width:${n}px;box-sizing:border-box;padding:${n === 128 ? 13 : 0}px}</style>${svg}`); await p.screenshot({ path: new URL(`../extension/icons/${n}.png`, import.meta.url).pathname.replaceAll('%20', ' '), omitBackground: true }); }
await b.close();
