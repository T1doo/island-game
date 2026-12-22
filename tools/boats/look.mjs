// Pictures of the sail pack, joined into one sheet. Needs `npm run dev`.
//   node tools/boats/look.mjs out.jpg "x,y,z:tx,ty,tz:fov" ... [--q "asset=dinghy&sun=1,2,3"] [--size 960x600]
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';

const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf(`--${n}`); return i < 0 ? d : args.splice(i, 2)[1]; };
const query = opt('q', ''), [w, h] = opt('size', '960x600').split('x').map(Number), cols = +opt('cols', '2');
const [out, ...views] = args;
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 300000,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', `--window-size=${w},${h}`],
});
const page = await browser.newPage();
await page.setViewport({ width: w, height: h });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('console:', m.text().slice(0, 900)); });
const fail = (why) => { console.log('FAILED', why); browser.close().finally(() => process.exit(1)); };
page.on('pageerror', (e) => fail(e.message));
page.on('response', (r) => { if (r.status() >= 500) fail(`${r.status()} ${r.url()}`); });
await page.goto(`${process.env.GAME_URL || 'http://localhost:5173/'}tools/boats/look.html?${query}`, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction('window.__done === true', { timeout: 40000 });
const shots = [];
for (const v of views) {
  const [c, t, fov] = v.split(':');
  shots.push(await page.evaluate((a, b, f) => window.__view(a, b, f), c.split(',').map(Number), t.split(',').map(Number), +fov));
}
const sheet = await page.evaluate(async (list, w, h, cols) => {
  const cv = document.createElement('canvas'); cv.width = w * Math.min(cols, list.length); cv.height = h * Math.ceil(list.length / cols);
  const g = cv.getContext('2d');
  for (let i = 0; i < list.length; i++) { const im = new Image(); im.src = list[i]; await im.decode(); g.drawImage(im, (i % cols) * w, Math.floor(i / cols) * h); }
  return cv.toDataURL('image/jpeg', 0.9);
}, shots, w, h, cols);
fs.writeFileSync(out, Buffer.from(sheet.split(',')[1], 'base64'));
await browser.close();
