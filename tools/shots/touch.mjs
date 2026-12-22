// Phone check: loads the game as a touch device, drives the on-screen controls with real touch events and
// saves screenshots to shots/touch-*.png. Usage: node tools/shots/touch.mjs [width] [height] ["<query>"]
import puppeteer from 'puppeteer-core';

const [width = '844', height = '390', query = ''] = process.argv.slice(2);
const W = +width, H = +height;
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 600000,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars'],
});
const page = await browser.newPage();
await page.setViewport({ width: W, height: H, deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: W > H });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
await page.goto(`${process.env.GAME_URL || 'http://localhost:5173/'}?auto=1&manual=1&nosound&freeze&${query}`, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction('window.__game !== undefined && document.getElementById("splash") === null || window.__game && document.getElementById("splash")?.classList.contains("hidden")', { timeout: 180000 });
const cdp = await page.createCDPSession();
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
const step = (n = 1, render = false) => page.evaluate((n, render) => { const g = window.__game; g.renderEnabled = render; for (let i = 0; i < n; i++) g.step(1 / 30); g.renderEnabled = true; }, n, render);
const frame = () => page.evaluate(() => window.__game.step(1 / 30));
const state = () => page.evaluate(() => { const g = window.__game, p = g.player; return { x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2), state: p.state, anim: p.anim, speed: +p.speed.toFixed(2), yaw: +g.rig.yaw.toFixed(3), pitch: +g.rig.pitch.toFixed(3), dist: +g.rig.dist.toFixed(2), touch: g.touch.active, mobile: g.touch.mobile, pr: g.renderer.getPixelRatio(), prompt: g.interact.prompt?.text ?? '', hint: document.getElementById('hud-hint').textContent, menu: g.menu.isOpen }; });
const centre = (sel) => page.evaluate((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
const shot = (name) => page.screenshot({ path: `shots/touch-${name}.png` });
const check = (name, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); if (!ok) process.exitCode = 1; };

await step(3);
let s0 = await state();
check('touch controls on', s0.touch && s0.mobile, JSON.stringify(s0));
await frame(); await shot('idle');

// joystick: push forward (up) for one second
await touch('touchStart', [[120, H - 110]]);
await touch('touchMove', [[120, H - 190]]);
await step(30);
let s1 = await state();
check('joystick walks forward', Math.hypot(s1.x - s0.x, s1.z - s0.z) > 2.5 && s1.anim === 'walk', `moved ${Math.hypot(s1.x - s0.x, s1.z - s0.z).toFixed(2)} m, anim ${s1.anim}, speed ${s1.speed}`);

// second finger swipes to look while the first keeps walking
await touch('touchStart', [[120, H - 190, 0], [W * 0.6, H * 0.5, 1]]);
for (let i = 1; i <= 6; i++) { await touch('touchMove', [[120, H - 190, 0], [W * 0.6 + i * 20, H * 0.5 - i * 6, 1]]); await step(1); }
let s2 = await state();
check('swipe turns the camera', Math.abs(s2.yaw - s1.yaw) > 0.4 && s2.pitch < s1.pitch, `yaw ${s1.yaw} -> ${s2.yaw}, pitch ${s1.pitch} -> ${s2.pitch}`);
await frame(); await shot('walking');
await touch('touchEnd', [[120, H - 190, 0]]);

// sprint toggle, then push again
const tapEl = async (sel) => { const [x, y] = await centre(sel); await touch('touchStart', [[x, y, 5]]); await touch('touchEnd', []); };
await touch('touchEnd', []);
await tapEl('.tc-btn[data-id=sprint]');
await touch('touchStart', [[120, H - 110]]); await touch('touchMove', [[120, H - 200]]);
await step(30);
let s3 = await state();
check('sprint toggle runs', s3.anim === 'run' && s3.speed > 6, `anim ${s3.anim}, speed ${s3.speed}`);
await touch('touchEnd', []);
await tapEl('.tc-btn[data-id=sprint]');

// half push walks slowly
await touch('touchStart', [[120, H - 110]]); await touch('touchMove', [[120, H - 110 - 28]]);
await step(30);
let s3b = await state();
check('gentle push walks slowly', s3b.speed > 0.8 && s3b.speed < 3.5, `speed ${s3b.speed}`);
await touch('touchEnd', []);
await step(10);

// jump
await tapEl('.tc-btn[data-id=primary]');
await step(4);
let s4 = await state();
check('jump button jumps', s4.state === 'air', s4.state);
await step(40);

// pinch zoom
await touch('touchStart', [[W * 0.55, H * 0.5, 0], [W * 0.75, H * 0.5, 1]]);
for (let i = 1; i <= 5; i++) { await touch('touchMove', [[W * 0.55 + i * 8, H * 0.5, 0], [W * 0.75 - i * 8, H * 0.5, 1]]); await step(1); }
await touch('touchEnd', []);
let s5 = await state();
check('pinch zooms out', s5.dist > s4.dist + 0.5, `dist ${s4.dist} -> ${s5.dist}`);

// emote list
await tapEl('.tc-btn[data-id=emote]');
await step(2); await frame(); await shot('emotes');
for (const sel of ['.ew-turn:last-child', '.ew-turn:last-child', '.ew-item']) { const [x, y] = await centre(sel); await touch('touchStart', [[x, y, 7]]); await touch('touchEnd', []); }      // two pages on, the first of the ring
await step(8);
let s6 = await state();
check('emote list dances', s6.state === 'pose' && s6.anim === 'dance', `${s6.state} ${s6.anim}`);
await step(20); await frame(); await shot('dance');
await tapEl('.tc-btn[data-id=primary]'); await step(15);
check('primary button ends a pose', (await state()).state !== 'pose');

// interact: stand next to a palm and tap the prompt button (from the start: the walking above may have led out into the bay)
const tree = await page.evaluate(() => { const g = window.__game; const s = g.world.meta.landmarks.spawn, t = g.trees.nearest(s.x, s.z, 400, (k) => k.startsWith('palm')); if (!t) return null; const v = g.camera.position.clone(); t.trunkAt(0.75, v); return { x: v.x, z: v.z }; });
if (tree) {
  // the player's own dog or cat may stand in front of the palm and ask to be petted: then from another side
  let s7;
  for (let k = 0; k < 6; k++) {
    await page.evaluate((t, a) => { const g = window.__game; g.player.teleport(t.x + 0.55 * Math.cos(a), t.z + 0.55 * Math.sin(a)); g.rig.snap(); }, tree, k * 1.05);
    await step(4);
    s7 = await state();
    if (/爬/.test(s7.prompt)) break;
  }
  check('prompt appears at a palm', !!s7.prompt, s7.prompt);
  await frame(); await shot('prompt');
  await tapEl('.tc-btn[data-id=interact]'); await step(5);
  let s8 = await state();
  check('interact button climbs the tree', s8.state === 'tree', `${s8.state}  hint: ${s8.hint}`);
  await touch('touchStart', [[120, H - 110]]); await touch('touchMove', [[120, H - 200]]);
  await step(60); await touch('touchEnd', []);
  await frame(); await shot('tree');
  let s9 = await state();
  check('joystick climbs up the trunk', s9.y > s8.y + 1, `y ${s8.y} -> ${s9.y}  hint: ${s9.hint}`);
  await tapEl('.tc-btn[data-id=primary]'); await step(50);
} else check('found a palm to test with', false);

// swimming: the primary button dives while held
await page.evaluate(() => { const g = window.__game, sp = g.world.meta.landmarks.spawn; g.player.teleport(sp.x, sp.z + 130); g.rig.snap(); });
await step(40);
let w0 = await state();
{ const [x, y] = await centre('.tc-btn[data-id=primary]'); await touch('touchStart', [[x, y, 3]]); await step(40); }
let w1 = await page.evaluate(() => ({ dive: window.__game.player.dive, label: document.querySelector('.tc-btn[data-id=primary] .tc-label').textContent }));
check('holding the primary button dives', w0.state === 'swim' && w1.dive > 0.8 && w1.label === '潜', `state ${w0.state}, dive ${w1.dive.toFixed(2)}, label ${w1.label}`);
await touch('touchEnd', []); await step(30); await frame(); await shot('swim');

// the eye button changes between third and first person, and a pinch goes in and out as well
await page.evaluate(() => { const g = window.__game, sp = g.world.meta.landmarks.spawn; g.player.teleport(sp.x, sp.z); g.rig.snap(); });
const inside = () => page.evaluate(() => { const g = window.__game, c = g.camera.position, p = g.player.pos; return { on: g.first.on, lit: document.querySelector('.tc-view').classList.contains('on'), off: +Math.hypot(c.x - p.x, c.z - p.z).toFixed(2) }; });
const pinch = async (from, to) => { for (let k = 0; k < 4; k++) { await touch('touchStart', [[W * 0.65 - from, H * 0.5, 0], [W * 0.65 + from, H * 0.5, 1]]); for (let i = 1; i <= 6; i++) { const d = from + (to - from) * i / 6; await touch('touchMove', [[W * 0.65 - d, H * 0.5, 0], [W * 0.65 + d, H * 0.5, 1]]); await step(1); } await touch('touchEnd', []); } };
await tapEl('.tc-view'); await step(20); await frame(); await shot('first');
{ const v = await inside(); check('eye button enters first person', v.on && v.lit && v.off < 0.3, JSON.stringify(v)); }
await pinch(90, 30); await step(15);
{ const v = await inside(); check('pinching together leaves it', !v.on && !v.lit && v.off > 1.5, JSON.stringify(v)); }
await pinch(30, 110); await step(15);
{ const v = await inside(); check('spreading all the way enters it', v.on, JSON.stringify(v)); }
await tapEl('.tc-view'); await step(15);
check('eye button leaves it', !(await inside()).on);

// menu from the gear, map from the minimap
await page.evaluate(() => { const g = window.__game, sp = g.world.meta.landmarks.spawn; g.player.teleport(sp.x, sp.z); g.rig.snap(); });
await step(5);
await page.tap('#hud-gear'); await step(3);
check('gear opens the menu', (await state()).menu);
for (const tab of ['play', 'look', 'keys', 'character']) {
  await page.evaluate((id) => window.__game.menu.select(id), tab);
  await new Promise((r) => setTimeout(r, 350)); await step(2); await frame(); await shot(`menu-${tab}`);
}
await page.evaluate(() => window.__game.menu.close()); await step(3);
await tapEl('#hud-mini-wrap'); await step(3); await new Promise((r) => setTimeout(r, 400)); await frame(); await shot('map');
check('minimap tap opens the atlas', await page.evaluate(() => window.__game.atlas.isOpen));
await page.evaluate(() => window.__game.atlas.close()); await step(3);

// upright phone: the rotate card covers everything
await page.setViewport({ width: H, height: W, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
await new Promise((r) => setTimeout(r, 300));
check('upright phone shows the rotate card', await page.evaluate(() => getComputedStyle(document.getElementById('rotate')).display !== 'none' && window.__game.touch.upright));
await shot('portrait');

if (errors.length) { console.log('console errors:\n' + [...new Set(errors)].slice(0, 10).join('\n')); process.exitCode = 1; }
await browser.close();
