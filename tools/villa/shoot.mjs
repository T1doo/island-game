// Screenshots of a villa in the preview page (needs `npm run dev`, or GAME_URL pointing at a served build):
//   node tools/villa/shoot.mjs <out dir> name=x,y,z,tx,ty,tz[@hour[L]] ...     e.g. living=-3,1.7,7,-12,2.5,2@20L
//   name=P,<height>,<centre x>,<centre z>,<half width> draws a floor plan cut at that height.
// A trailing L turns the lamps on, O opens every door. VILLA=a picks the villa.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const [out = 'shots', ...shots] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const id = process.env.VILLA || 'a';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 600000,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--window-size=1280,720', '--hide-scrollbars'],
});
const page = await browser.newPage();
await page.setViewport({ width: +(process.env.W || 1280), height: +(process.env.H || 720), deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => { if (['error', 'warning', 'warn'].includes(m.type())) errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
await page.goto(`${process.env.GAME_URL || 'http://localhost:5173/'}tools/villa/preview.html?id=${id}`, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction('window.__ready === true', { timeout: 300000 });
for (const s of shots) {
  const [name, rest] = s.split('=');
  const [cam, mod = ''] = rest.split('@');
  const hour = parseFloat(mod) || 12;
  const opts = { hour, lamp: mod.includes('L') ? 1 : mod.includes('N') ? 0 : null, open: mod.includes('O') ? 1 : 0, frames: 60 };
  const nums = cam.replace(/^P,/, '').split(',').map(Number);
  const draw = cam.startsWith('P,')        // P,<height>,<centre x>,<centre z>,<half width>: floor plan
    ? (o) => page.evaluate((n, o2) => window.__plan(n[0], n[1], n[2], n[3], o2), nums, o)
    : (o) => page.evaluate((c, o2) => window.__view(c, o2), nums, o);
  const info = await draw(opts);
  await new Promise((r) => setTimeout(r, 400));
  await draw({ frames: 2 });
  await page.screenshot({ path: `${out}/${id}_${name}.jpg`, type: 'jpeg', quality: 88 });
  console.log(name, JSON.stringify(info));
}
if (errors.length) console.log('console:', [...new Set(errors)].slice(0, 12).join('\n'));
await browser.close();
