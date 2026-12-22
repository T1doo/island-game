// Vehicle checks on a phone: gets in, drives and gets out with real touch events only.
// Usage (dev server running): node tools/vehicles/phone.mjs [car|heli|boat …]   → shots/vehicles-phone-*.png
import puppeteer from 'puppeteer-core';

const kinds = process.argv.slice(2).length ? process.argv.slice(2) : ['car', 'heli', 'boat'];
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
const steps = (n) => page.evaluate((n) => { const g = window.__game; g.renderEnabled = false; for (let i = 0; i < n; i++) g.step(1 / 30); g.renderEnabled = true; }, n);
const draw = () => page.evaluate(() => { window.__game.step(1 / 30); window.__game.step(1 / 30); });
const check = (name, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); if (!ok) process.exitCode = 1; };
const at = (id) => page.evaluate((id) => { const e = document.querySelector(`.tc-btn[data-id="${id}"]`); if (!e || e.classList.contains('gone')) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, id);
const tap = async (id) => { const p = await at(id); if (!p) throw new Error(`button ${id} is not showing`); await touch('touchStart', [p]); await touch('touchEnd', []); await steps(2); };
const labels = () => page.evaluate(() => [...document.querySelectorAll('.tc-btn:not(.gone)')].map((e) => `${e.dataset.id}:${e.querySelector('.tc-label').textContent}`).join(' '));
const now = () => page.evaluate(() => { const g = window.__game, v = g.vehicles.riding, s = v?.sim; return { riding: v?.spot.id ?? '', state: g.player.state, v: s?.forward ?? 0, x: s?.x, z: s?.z, yaw: s?.yaw, y: s?.y, landed: s?.landed, clearance: s?.clearance, lights: v?.lights, stick: `${g.input.stickX.toFixed(2)},${g.input.stickY.toFixed(2)}`, hint: document.getElementById('hud-hint').textContent }; });
/** two buttons, or a button and the edge of the screen, must not lie on top of each other */
const layout = () => page.evaluate(() => {
  const b = [...document.querySelectorAll('.tc-btn:not(.gone)')].map((e) => { const r = e.getBoundingClientRect(); return { id: e.dataset.id, x: r.x + r.width / 2, y: r.y + r.height / 2, r: r.width / 2 }; }), bad = [];
  for (const p of b) if (p.x - p.r < 0 || p.x + p.r > innerWidth || p.y - p.r < 0 || p.y + p.r > innerHeight) bad.push(p.id + ' off screen');
  for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) if (Math.hypot(b[i].x - b[j].x, b[i].y - b[j].y) < (b[i].r + b[j].r) * 0.92) bad.push(b[i].id + '/' + b[j].id);
  return bad;
});
const PLACE = { car: ['car1', 0, 2.2, null], heli: ['heli1', 2.3, 0.4, 3], boat: ['boat1', 3.4, 0, 1.6] };
const WANT = { car: ['手刹', '加速', '喇叭', '开灯'], heli: ['上升', '下降', '加速', '开灯'], boat: ['汽笛', '加速', '开灯'] };

for (const kind of kinds) {
  await page.evaluate((id, dx, dz, y) => { const g = window.__game, s = g.vehicles.list.find((o) => o.spot.id === id).sim; g.player.teleport(s.x + dx, s.z + dz, y ?? undefined); g.rig.snap(); }, ...PLACE[kind]);
  await steps(12);
  await tap('interact');
  await steps(45);
  let s = await now();
  check(`${kind}: the interact button gets in`, s.riding === PLACE[kind][0], `state ${s.state}`);
  await draw();
  const l = await labels();
  check(`${kind}: the buttons are the vehicle's`, WANT[kind].every((w) => l.includes(w)), l);
  const bad = await layout();
  check(`${kind}: no button covers another`, bad.length === 0, bad.join(', '));
  check(`${kind}: the hint names no keyboard key`, !/Shift|空格|W S|A D|\bE\b|\bQ\b|\bL\b/.test(s.hint), s.hint);
  if (kind === 'heli') {
    await steps(70);
    await touch('touchStart', [await at('primary')]); await steps(110); await touch('touchEnd', []);
    s = await now();
    check('heli: holding 上升 lifts off', s.landed === false && s.clearance > 12, `clearance ${s.clearance?.toFixed(1)} m`);
  }
  await tap('sprint');
  const from = await now();
  await touch('touchStart', [[120, H - 110]]);
  await touch('touchMove', [[120, H - 190]]);
  await steps(kind === 'heli' ? 90 : 70);
  s = await now();
  check(`${kind}: the joystick drives forward`, s.v > 7, `${(s.v * 3.6).toFixed(0)} km/h`);
  await touch('touchMove', [[175, H - 165]]);
  // the browser hands touch moves over once a frame: wait for this one to arrive before stepping
  await page.waitForFunction(() => window.__game.input.stickX > 0.5, null, { timeout: 5000 }).catch(() => {});
  await steps(25);
  const turned = await now();
  check(`${kind}: and steers to the right`, turned.yaw < s.yaw - 0.15, `yaw ${s.yaw.toFixed(2)} -> ${turned.yaw.toFixed(2)}, ${(turned.v * 3.6).toFixed(0)} km/h, stick ${turned.stick}`);
  await draw(); await page.screenshot({ path: `shots/vehicles-phone-${kind}.png` });
  await touch('touchEnd', []);
  await tap('sprint');
  const lit = (await now()).lights;
  await tap('veh-lamp');
  check(`${kind}: the lamp button works`, (await now()).lights === !lit);
  if (kind === 'car') { await touch('touchStart', [await at('primary')]); await steps(70); await touch('touchEnd', []); s = await now(); check('car: 手刹 stops it', Math.abs(s.v) < 0.3, `v ${s.v.toFixed(2)}`); }
  if (kind === 'heli') {
    await page.evaluate(() => { const v = window.__game.vehicles.riding, q = v.sim; q.x = v.spot.x; q.z = v.spot.z; q.y = 9; q.vx = q.vy = q.vz = 0; });
    await touch('touchStart', [await at('veh-down')]); await steps(90); await touch('touchEnd', []);
    s = await now(); check('heli: holding 下降 lands it', s.landed === true, `y ${s.y.toFixed(2)}`);
  }
  if (kind === 'boat') { await steps(200); await page.evaluate(() => window.__game.vehicles.riding.sim.place(247.2, 322, 0)); await steps(5); }
  await steps(4);
  await tap('interact');
  await steps(30);
  s = await now();
  check(`${kind}: the interact button gets out`, s.riding === '' && s.state === 'ground' && from.riding !== '', `state ${s.state}`);
  await draw();
  check(`${kind}: the walking buttons are back`, (await labels()).includes('primary:跳'), await labels());
}
await browser.close();
