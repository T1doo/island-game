// Several shots from one page load. Usage: node tools/shots/session.mjs <script.mjs> ["<query>"]
// The script exports `default async ({ page, shot, run })`:
//   run(fn, ...args)  evaluates fn(game, ...args) in the page
//   shot(name)        saves shots/<name>.png
// and, if it needs to, `prepare(page)`, called before the game is loaded
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const [file, query = ''] = process.argv.slice(2);
const mod = await import(path.resolve(file));
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: 'new',
  protocolTimeout: 600000,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--window-size=1280,720', '--hide-scrollbars'],
});
const page = await browser.newPage();
const [width, height] = (process.env.SIZE || '1280x720').split('x').map(Number);      // a small window makes counting runs much faster
await page.setViewport({ width, height, deviceScaleFactor: 1 });
page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text()); });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await mod.prepare?.(page);
await page.goto(`${process.env.GAME_URL || 'http://localhost:5173/'}?auto=1&manual=1&${query}`, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction('window.__game !== undefined', { timeout: 180000 });
const run = (fn, ...args) => page.evaluate(`(${fn.toString()})(window.__game, ...${JSON.stringify(args)})`);
const shot = (name) => page.screenshot({ path: `shots/${name}.png` });
try { await mod.default({ page, shot, run }); } finally { await browser.close(); }
