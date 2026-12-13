// Renders the pictures of the ready-made islanders shown on the character page.
// Usage: npm run dev, then  node tools/characters/shoot_presets.mjs   (writes public/models/characters/presets/<id>.webp)
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';

const IDS = ['kai', 'xia', 'yan', 'shan', 'zhou', 'man'];
const YAW = { kai: 0.35, xia: -0.3, yan: 0.3, shan: -0.35, zhou: 0.3, man: -0.3 };
const out = new URL('../../public/models/characters/presets/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars'],
});
const page = await browser.newPage();
await page.setViewport({ width: 400, height: 500, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
for (const id of IDS) {
  const url = `${process.env.GAME_URL || 'http://localhost:5173/'}tools/characters/preview.html?bare&cells=${id}|idle|1|${YAW[id]}&dist=2.05&cy=1.3&elev=0.03`;
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction('window.__done === true', { timeout: 120000 });
  await page.screenshot({ path: `${out}${id}.webp`, type: 'webp', quality: 88, omitBackground: true });
  console.log(id);
}
await browser.close();
