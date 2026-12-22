// Screenshot of the item preview page (or of PAGE=tools/characters/stage.html). Usage: node tools/items/shoot.mjs <name> "<query>" [width] [height]   → shots/<name>.png
import puppeteer from 'puppeteer-core';

const [name = 'items', query = '', width = '1280', height = '720'] = process.argv.slice(2);
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 600000,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', `--window-size=${width},${height}`, '--hide-scrollbars'],
});
const page = await browser.newPage();
await page.setViewport({ width: +width, height: +height, deviceScaleFactor: 1 });
page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text()); });
page.on('pageerror', (e) => { console.log('PAGEERROR', e.stack ?? e.message); process.exit(1); });
await page.goto(`${process.env.GAME_URL || 'http://localhost:5173/'}${process.env.PAGE || 'tools/items/preview.html'}?${query}`, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction('window.__done === true', { timeout: 180000 });
await page.screenshot({ path: `shots/${name}.png` });
await browser.close();
