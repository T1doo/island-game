// Bicycle, umbrella and writing in the wet sand on a phone, with real touch events only.
// Usage (dev server running): node tools/pastimes/phone.mjs   → shots/pastimes-phone-*.png
import puppeteer from 'puppeteer-core';

const W = 844, H = 390;
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 600000,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars'],
});
const page = await browser.newPage();
await page.setViewport({ width: W, height: H, deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: true });
page.on('pageerror', (e) => { console.log('PAGEERROR ' + e.message); process.exitCode = 1; });
await page.goto(`${process.env.GAME_URL || 'http://localhost:5173/'}?auto=1&manual=1&nosound&freeze&nowarm&fresh&t=10`, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction('window.__game !== undefined', { timeout: 180000 });
const cdp = await page.createCDPSession();
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
const run = (fn, ...args) => page.evaluate(`(${fn.toString()})(window.__game, ...${JSON.stringify(args)})`);
const steps = (n) => run((g, n) => { g.renderEnabled = false; for (let i = 0; i < n; i++) g.step(1 / 30); g.renderEnabled = true; }, n);
const shot = async (name) => { await run((g) => { g.step(1 / 30); g.step(1 / 30); }); await page.screenshot({ path: `shots/pastimes-phone-${name}.png` }); };
const check = (name, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); if (!ok) process.exitCode = 1; };
const at = (id) => page.evaluate((id) => { const e = document.querySelector(`.tc-btn[data-id="${id}"]`); if (!e || e.classList.contains('gone')) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, id);
const tap = async (id) => { const p = await at(id); if (!p) { check(`button ${id} is showing`, false); return; } await touch('touchStart', [p]); await touch('touchEnd', []); await steps(2); };
const labels = () => page.evaluate(() => [...document.querySelectorAll('.tc-btn:not(.gone)')].map((e) => `${e.dataset.id}:${e.querySelector('.tc-label').textContent}`).join(' '));
const hint = () => page.evaluate(() => document.getElementById('hud-hint').textContent);
const layout = () => page.evaluate(() => {
  const b = [...document.querySelectorAll('.tc-btn:not(.gone)')].map((e) => { const r = e.getBoundingClientRect(); return { id: e.dataset.id, x: r.x + r.width / 2, y: r.y + r.height / 2, r: r.width / 2 }; }), bad = [];
  for (const p of b) if (p.x - p.r < 0 || p.x + p.r > innerWidth || p.y - p.r < 0 || p.y + p.r > innerHeight) bad.push(p.id + ' off screen');
  for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) if (Math.hypot(b[i].x - b[j].x, b[i].y - b[j].y) < (b[i].r + b[j].r) * 0.92) bad.push(b[i].id + '/' + b[j].id);
  return bad.join(', ');
});
const KEYS = /Shift|空格|左键|W S|A D|按 [A-Z]|\b[EQLRU]\b/;

// ---- the umbrella, then the bicycle under it
await run((g) => { g.weather.ask('storm', 1e9); const s = g.bikes.list[0].sim; g.player.teleport(s.x + Math.cos(s.yaw) * 0.8, s.z - Math.sin(s.yaw) * 0.8); g.rig.snap(); });
await steps(150);
await tap('umbrella'); await steps(35);
check('撑伞 opens the umbrella', await run((g) => g.umbrella.on && g.umbrella.open > 0.95), await labels());
await tap('interact'); await steps(50);
check('互动 gets on the bicycle', await run((g) => !!g.bikes.riding));
let l = await labels();
check('the buttons are the bicycle\'s', ['车铃', '开灯', '用力', '跳', '收伞'].every((w) => l.includes(w)), l);
check('no button covers another', !(await layout()), await layout());
check('the hint names no keyboard key', !KEYS.test(await hint()), await hint());
await touch('touchStart', [[120, H - 110]]); await touch('touchMove', [[120, H - 190]]);
await page.waitForFunction(() => window.__game.input.stickY > 0.5 || window.__game.input.stickY < -0.5, { timeout: 10000 });
await steps(60);
check('the joystick rides', await run((g) => g.bikes.riding.sim.speed > 2.5), `${await run((g) => g.bikes.riding.sim.speed.toFixed(1))} m/s`);
await shot('bike');
await touch('touchEnd', []); await steps(90);
await tap('umbrella'); await steps(30);
check('收伞 folds it', await run((g) => !g.umbrella.on));
await tap('interact'); await steps(45);
check('互动 gets off', await run((g) => !g.bikes.riding && g.player.state === 'ground'));

await run((g) => g.weather.ask('clear', 1e9)); await steps(200);

// ---- writing with a finger, also where the joystick was
await run((g) => { const s = g.play.sand.sheets[0]; g.player.teleport(s.page.stand.x + 0.9, s.page.stand.z + 0.3); s.fade(0); }); await steps(8);
await tap('interact'); await steps(45); await run((g) => { g.step(1 / 30); });
check('互动 takes a stick', await run((g) => g.play.sand.busy));
l = await labels();
check('the buttons are the writer\'s', l.includes('抹平') && l.includes('写好了'), l);
check('no button covers another', !(await layout()), await layout());
check('the hint names no keyboard key', !KEYS.test(await hint()), await hint());
const spot = (a, b) => run((g, a, b) => { const V = g.camera.position.clone(); g.play.sand.sheets[0].at(a, b, V); V.project(g.camera); return [(V.x + 1) / 2 * innerWidth, (1 - V.y) / 2 * innerHeight]; }, a, b);
const edges = [await spot(-2.2, -1.25), await spot(2.2, 1.25)];
check('the whole page is in the picture', edges[0][0] > 0 && edges[0][1] > 0 && edges[1][0] < W && edges[1][1] < H, JSON.stringify(edges.map((e) => e.map(Math.round))));
const pts = [[-1.8, -0.3], [-1.6, 0.5], [-1.3, -0.2], [-1, 0.5], [-0.8, -0.3], [-0.4, 0.5], [0, -0.3], [0.4, 0.5]];
await touch('touchStart', [await spot(...pts[0])]);
for (let i = 1; i < pts.length; i++) for (let k = 1; k <= 4; k++) { await touch('touchMove', [await spot(pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k / 4, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k / 4)]); await steps(1); }
await touch('touchEnd', []); await steps(3);
const drawn = await run((g) => ({ len: g.play.sand.length, stick: Math.hypot(g.input.stickX, g.input.stickY) }));
check('the finger draws and moves nobody', drawn.len > 4 && drawn.stick < 0.01, `${drawn.len.toFixed(1)} m`);
await shot('sand');
await tap('smooth'); await steps(25);
check('抹平 smooths it', await run((g) => g.play.sand.busy && !g.play.sand.sheets[0].any));
await tap('primary'); await steps(20);
check('写好了 ends it', await run((g) => !g.play.sand.busy && g.player.state === 'ground'));
await browser.close();
