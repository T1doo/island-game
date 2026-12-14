// Screenshot of set pieces on the preview page (tools/shots/models.html). Needs `npm run dev`.
//   node tools/shots/models.mjs <name> "<assets>" ["yaw=0.6&elev=0.3&zoom=1"] [width] [height]
import puppeteer from 'puppeteer-core';

const [name = 'models', assets = 'cabana', extra = '', width = '1400', height = '800'] = process.argv.slice(2);
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 300000,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', `--window-size=${width},${height}`, '--hide-scrollbars'],
});
const page = await browser.newPage();
await page.setViewport({ width: +width, height: +height, deviceScaleFactor: 1 });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('console:', m.text().slice(0, 300)); });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.goto(`${process.env.GAME_URL || 'http://localhost:5173/'}tools/shots/models.html?assets=${assets}&${extra}`, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction('window.__done === true', { timeout: 240000 });
await page.screenshot({ path: `shots/${name}.png` });
await browser.close();
