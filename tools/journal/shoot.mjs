// The pictures on the stamps of the travel journal, taken from the game itself.
//   npx vite --port 5173 &   then   node tools/journal/shoot.mjs [cutouts|views] [id,id…]   and   python3 tools/journal/pack.py
// Pictures land in tools/journal/raw (not in the repository). A new site, resident, animal, fish or find and a place that was rebuilt, needs
// a run for its own id only: pack.py keeps the other pictures. Everything takes about ten minutes without a graphics card.
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
import { VIEWS, view } from './views.mjs';

const [what = 'all', ids = ''] = process.argv.slice(2), only = ids.split(',').filter(Boolean), OUT = 'tools/journal/raw/', URL = process.env.GAME_URL || 'http://localhost:5173';
fs.mkdirSync(OUT, { recursive: true });
const save = (id, url) => fs.writeFileSync(`${OUT}${id}.${url.startsWith('data:image/png') ? 'png' : 'jpg'}`, Buffer.from(url.split(',')[1], 'base64'));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], protocolTimeout: 600000 });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => { console.log('ERR', e.message); process.exit(1); });
  if (what !== 'views') {
    await page.goto(`${URL}/tools/journal/cutouts.html?only=${only.join(',')}`);
    await page.waitForFunction('window.__done === true', { timeout: 550000, polling: 500 });
    const out = await page.evaluate('window.__out');
    for (const id in out) save(id, out[id]);
    console.log(`${Object.keys(out).length} cut-outs`);
  }
  if (what !== 'cutouts') {
    await page.setViewport({ width: 720, height: 540 });
    await page.goto(`${URL}/?auto=1&manual=1&fresh&nosound&t=9.5&freeze&nowarm&dpr=1`);
    await page.waitForFunction('window.__game !== undefined', { timeout: 180000 });
    for (const id of only.length ? only : Object.keys(VIEWS)) { save(id, await page.evaluate(view, id, VIEWS[id])); console.log(id); }
  }
} finally { await browser.close(); }
