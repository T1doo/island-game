// Phone check for 回声洞: as a touch device, walk in the cave with the joystick, climb a ladder with the
// interact button, and save shots/cave-touch-*.png. Needs the dev server. Usage: node tools/cave/touch.mjs
import puppeteer from 'puppeteer-core';

const W = 844, H = 390;
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 600000,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars'],
});
const page = await browser.newPage();
await page.setViewport({ width: W, height: H, deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: true });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
await page.goto(`${process.env.GAME_URL || 'http://localhost:5173/'}?auto=1&manual=1&nosound&freeze&t=11`, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction('window.__game !== undefined', { timeout: 180000 });
const cdp = await page.createCDPSession();
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
const step = (n = 1) => page.evaluate((n) => { const g = window.__game; g.renderEnabled = false; for (let i = 0; i < n; i++) g.step(1 / 30); g.renderEnabled = true; }, n);
const frame = () => page.evaluate(() => window.__game.step(1 / 30));
const state = () => page.evaluate(() => { const g = window.__game, p = g.player; return { x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2), state: p.state, under: g.cave.under.active, zone: g.cave.zoneName(p.pos), prompt: g.interact.prompt?.text ?? '', touch: g.touch.active }; });
const centre = (sel) => page.evaluate((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
const shot = (name) => page.screenshot({ path: `shots/cave-touch-${name}.png` });
const check = (name, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); if (!ok) process.exitCode = 1; };

// walk in through the big mouth with the joystick
await page.evaluate(() => { const g = window.__game; g.player.teleport(-84, -242); g.rig.yaw = Math.atan2(-0.96, -0.29); g.rig.pitch = 0.1; g.rig.snap(); });
await step(10);
const a = await state();
await touch('touchStart', [[120, H - 110]]); await touch('touchMove', [[120, H - 200]]);
await step(150); await frame(); await shot('walk');
const b = await state();
await touch('touchEnd', []);
check('joystick walks into the cave', a.touch && !a.under && b.under && Math.hypot(b.x - a.x, b.z - a.z) > 8, `${JSON.stringify(a)} -> ${JSON.stringify(b)}`);

// the ladder to the balcony in the great hall: interact button, then the joystick climbs
await page.evaluate(() => { const g = window.__game, l = g.route.ladders[g.route.ladders.length - g.cave.data.ladders.length]; g.player.teleport(l.foot.x, l.foot.z, l.foot.y); g.rig.snap(); });
await step(10);
const c = await state();
check('ladder offers a prompt', c.prompt === '爬梯子', JSON.stringify(c));
{ const [x, y] = await centre('.tc-btn[data-id=interact]'); await touch('touchStart', [[x, y, 5]]); await touch('touchEnd', []); }
await step(5);
const d = await state();
check('interact button grabs the ladder', d.state === 'tree', JSON.stringify(d));
await touch('touchStart', [[120, H - 110]]); await touch('touchMove', [[120, H - 200]]);
await step(60); await frame(); await shot('ladder');
await step(120);
const e = await state();
await touch('touchEnd', []);
check('joystick climbs to the balcony', e.y > c.y + 6 && e.state !== 'tree', JSON.stringify(e));

// the lake, for a look at the phone layout in the dark
await page.evaluate(() => { const g = window.__game; g.player.teleport(-10, -204, 38.7); g.rig.yaw = -2.2; g.rig.pitch = 0.12; g.rig.snap(); });
await step(20); await frame(); await shot('lake');
check('no errors', errors.length === 0, errors.join(' | '));
await browser.close();
