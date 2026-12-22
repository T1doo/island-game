// Screenshot of the vehicle preview page. Usage: node tools/vehicles/shoot.mjs <name> "<query>" [width] [height]   → shots/<name>.png
import puppeteer from 'puppeteer-core';

const [name = 'vehicle', query = '', width = '1600', height = '900'] = process.argv.slice(2);
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 600000,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', `--window-size=${width},${height}`, '--hide-scrollbars'],
});
const page = await browser.newPage();
await page.setViewport({ width: +width, height: +height, deviceScaleFactor: 1 });
page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text()); });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.goto(`${process.env.GAME_URL || 'http://localhost:5173/'}tools/vehicles/preview.html?${query}`, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction('window.__done === true', { timeout: 180000 });
await page.screenshot({ path: `shots/${name}.png` });
await browser.close();
