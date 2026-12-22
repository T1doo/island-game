// Food and items on a phone: eats, glides and opens the bag with real touches, and checks that the buttons are there.
// Usage: GAME_URL=… node tools/items/phone.mjs   → shots/items-phone-*.png
import puppeteer from 'puppeteer-core';

const W = 844, H = 390;
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 600000,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars'],
});
const page = await browser.newPage();
await page.setViewport({ width: W, height: H, deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: true });
page.on('pageerror', (e) => { console.log('PAGEERROR ' + e.message); process.exitCode = 1; });
page.on('requestfailed', (r) => console.log('FAILED', r.url()));
page.on('response', (r) => { if (r.status() >= 400) { console.log(r.status(), r.url()); process.exitCode = 1; } });
await page.goto(`${process.env.GAME_URL || 'http://localhost:5173/'}?auto=1&manual=1&nosound&freeze&nowarm&fresh&give&t=15`, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction('window.__game !== undefined', { timeout: 180000 });
const cdp = await page.createCDPSession();
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y]) => ({ x, y, id: 0 })) });
const steps = (s) => page.evaluate((n) => { const g = window.__game; g.renderEnabled = false; for (let i = 0; i < n; i++) g.step(1 / 30); g.renderEnabled = true; g.step(1 / 60); g.step(1 / 60); }, Math.round(s * 30));
const shot = (name) => page.screenshot({ path: `shots/items-phone-${name}.png` });
const check = (name, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); if (!ok) process.exitCode = 1; };
/** middle of the first visible element that says `text` */
const find = (text) => page.evaluate((text) => {
  for (const e of document.querySelectorAll('button, .tc-btn, .slot, [role=button], .bag-tile')) { const r = e.getBoundingClientRect(); if (r.width && e.textContent.includes(text) && !e.classList.contains('gone')) return [r.x + r.width / 2, r.y + r.height / 2]; } return null;
}, text);
const tap = async (text) => { const p = await find(text); check(`button ${text}`, !!p); if (!p) return; await touch('touchStart', [p]); await touch('touchEnd', []); await new Promise((r) => setTimeout(r, 120)); };
const now = () => page.evaluate(() => { const g = window.__game; return { state: g.player.state, anim: g.player.anim }; });

await steps(0.5); await shot('start');
console.log(await page.evaluate(() => [...document.querySelectorAll('.tc-btn')].map((e) => e.dataset.id + ':' + e.textContent + (e.classList.contains('gone') ? '(hidden)' : '')).join(' ')));
await page.evaluate(() => window.__game.snacks.eat('juice')); await steps(1.4); await shot('juice'); await steps(6);
await page.evaluate(() => { const g = window.__game; g.player.teleport(0, 0, 160); g.rig.snap?.(); }); await steps(0.4);
await tap('滑翔'); await steps(2.5); let s = await now(); check('the glide button opens the wing', s.anim === 'glide', s.anim); await shot('glide');
await page.evaluate(() => { const g = window.__game; g.player.teleport(-20, 200); g.menu.open('bag'); }); await new Promise((r) => setTimeout(r, 1500)); await shot('bag');
const icons = await page.evaluate(() => [...document.querySelectorAll('img[src*="icons/items"]')].map((i) => [i.src.split('/').pop(), i.complete && i.naturalWidth]));
check('every picture of an item is there', icons.length > 10 && icons.every((i) => i[1] > 0), `${icons.length} pictures`);
await browser.close();
