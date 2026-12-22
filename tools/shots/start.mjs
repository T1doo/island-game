// Starts the game the way a visitor does: the button is pressed and the browser's own frames drive it. The other scripts
// begin by themselves (auto=1) and step by hand (manual=1), so they never see an error that only a real start runs into.
// Checks that frames go on afterwards and that nothing is thrown. Usage: GAME_URL=http://localhost:4178/ node tools/shots/start.mjs
// (PHONE=1: as a phone; NEW=1: as a first visit, where the choice of a character opens; SECONDS=20 to watch for longer)
import puppeteer from 'puppeteer-core';

const phone = !!process.env.PHONE, first = !!process.env.NEW, seconds = Number(process.env.SECONDS || 20);
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 600000,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage();
await page.setViewport(phone ? { width: 844, height: 390, deviceScaleFactor: 0.6, isMobile: true, hasTouch: true, isLandscape: true } : { width: 640, height: 360 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.stack || e.message));
page.on('error', (e) => errors.push(`the page crashed: ${e.message}`));
if (!first) await page.evaluateOnNewDocument(() => { try { localStorage.setItem('island.look.v1', localStorage.getItem('island.look.v1') ?? '{}'); } catch { /* storage unavailable */ } });
await page.goto(process.env.GAME_URL || 'http://localhost:5173/', { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction('window.__game !== undefined && document.querySelector("#splash button")?.offsetParent', { timeout: 280000 });
await page.evaluate(() => document.querySelector('#splash button').click());
const look = () => page.evaluate(() => { const g = window.__game; return { frame: g.frame, time: +g.time.toFixed(2), menu: g.menu.isOpen, flying: g.arrival.on, camera: g.camera.position.toArray().map((v) => +v.toFixed(1)) }; });
const seen = [await look()];
for (const end = Date.now() + seconds * 1000; Date.now() < end;) { await new Promise((r) => setTimeout(r, 5000)); seen.push(await look()); console.log(JSON.stringify(seen.at(-1))); }
const alive = seen.at(-1).frame > seen.at(-2).frame && seen.at(-1).time > seen[0].time;
console.log(alive ? 'PASS  frames go on after the start' : 'FAIL  the game stands still after the start');
console.log(errors.length ? `FAIL  errors:\n${errors.join('\n')}` : 'PASS  no errors');
await browser.close();
process.exit(alive && !errors.length ? 0 : 1);
