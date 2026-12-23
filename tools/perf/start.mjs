// A real start: the splash, the start button, the game's own loop. Every other script steps the game by hand and never
// sees what goes wrong between the button and the first frames. Fails if a frame throws or the frames stop.
// Usage: serve a built copy, then  GAME_URL=http://localhost:4174/ node tools/perf/start.mjs ["<query>"]
//   SECONDS=40 sets how long it is watched after the button; SIZE=640x360 the picture (software drawing is slow).
//   PHONE=1 starts it as a phone, NEW=1 as somebody's first visit. The query "noshell" leaves out the outer page.
import puppeteer from 'puppeteer-core';
import { island } from '../app/frame.mjs';
const [width, height] = (process.env.SIZE || '640x360').split('x').map(Number), seconds = Number(process.env.SECONDS || 30);
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 900000,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info'],
});
const page = await browser.newPage(), errors = [], t0 = Date.now(), at = () => ((Date.now() - t0) / 1000).toFixed(1);
await page.setViewport(process.env.PHONE ? { width: 844, height: 390, deviceScaleFactor: 0.6, isMobile: true, hasTouch: true, isLandscape: true } : { width, height });
page.on('pageerror', (e) => { errors.push(e.message); console.log(at(), 'PAGEERROR', (e.stack || e.message).slice(0, 600)); });
page.on('error', (e) => { errors.push(e.message); console.log(at(), 'CRASH', e.message); });
// somebody who has been here before: a first visit opens the choice of a character instead of the flight
if (!process.env.NEW) await page.evaluateOnNewDocument(() => { if (!localStorage.getItem('island.look.v1')) localStorage.setItem('island.look.v1', '{}'); });
await page.goto(`${process.env.GAME_URL || 'http://localhost:4174/'}${process.argv[2] ? `?${process.argv[2]}` : ''}`, { timeout: 300000 });
await page.waitForFunction('window.__game !== undefined', { timeout: 900000, polling: 250 });
const game = island(page);
const state = () => game.evaluate(() => { const g = window.__game, i = g.renderer.info; return { frame: g.frame, programs: i.programs.length, textures: i.memory.textures, heapMB: Math.round(performance.memory.usedJSHeapSize / 1e6), lost: g.renderer.getContext().isContextLost(), camera: g.camera.position.toArray().map(Math.round).join(), body: document.body.className }; });
console.log(at(), 'ready', game === page.mainFrame() ? 'as a page of its own' : 'inside the outer page', JSON.stringify(await state()));
await new Promise((r) => setTimeout(r, 1500));
await game.evaluate(() => document.querySelector('#start-btn').click());
let before = (await state()).frame, still = 0;
for (let t = 0; t < seconds; t += 5) {
  await new Promise((r) => setTimeout(r, 5000));
  const s = await state();
  console.log(at(), JSON.stringify(s));
  if (s.frame === before) still++;
  before = s.frame;
}
await browser.close();
const bad = errors.length > 0 || still > 1;
console.log(bad ? `FAILED: ${errors.length} error(s), frames stood still ${still} time(s)` : 'OK');
process.exit(bad ? 1 : 0);
