// Takes the raw pictures of the start screen from the game itself: the island at sunset seen from the sea,
// masks of its sea and sky, and the three-master 远航号 cut out on her own.
//
//   npm run dev                      (in another terminal)
//   node tools/splash/shoot.mjs      -> shots/splash/*.png
//   python3 tools/splash/build.py    -> public/ui/splash/, the icons
//
// Env: ONLY=ship-black,ship-white takes just those pictures; SIZE=1920x1080 for a quicker look (default
// 3840x2160, scaled down by build.py for clean leaves and rigging).
import { mkdirSync, writeFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const OUT = 'shots/splash/';
mkdirSync(OUT, { recursive: true });
const [w, h] = (process.env.SIZE || '3840x2160').split('x').map(Number);
const VIEW = {
  hour: 17.8,                                 // the sun a hand above the sea
  clouds: 165,                                // seconds on the game's clock: decides where the clouds are
  cam: [600, 10, 400, -333, 54, 42], fov: 48,
  ship: { x: 351, z: 389, yaw: Math.PI * 0.86 },
};

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: 'new', protocolTimeout: 900000,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars'],
});
const page = await browser.newPage();
await page.setViewport({ width: 640, height: 360, deviceScaleFactor: 1 });       // small while it loads and settles
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.goto(`${process.env.GAME_URL || 'http://localhost:5173/'}?auto=1&manual=1&nohud&nosound&nowarm&fresh&t=${VIEW.hour}&pos=150,235`, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction('window.__game !== undefined', { timeout: 300000 });

await page.evaluate((v) => {
  const g = window.__game;
  g.sky.timeScale = 0; g.sky.time = v.hour; g.time = v.clouds;
  g.debugCam = v.cam; g.settings.data.fov = v.fov; g.camera.fov = v.fov;
  g.vegetation.drawDistanceScale = 8;         // the full models of the trees all the way
  const s = g.sail.ship;
  s.mode = 'manual'; s.pos.set(v.ship.x, 0, v.ship.z); s.yaw = v.ship.yaw; s.sail = s.want = 1; s.speed = 5;
  for (const t of g.sail.ship.guns.targets) t.x = t.z = 9000;      // the painted targets in the bay only look like litter from here
  g.renderEnabled = false;
  for (let i = 0; i < 40; i++) g.step(1 / 30);
  g.time = v.clouds; s.pos.x = v.ship.x; s.pos.z = v.ship.z; s.yaw = v.ship.yaw;
  g.step(1e-4);
  g.camera.fov = v.fov; g.camera.updateProjectionMatrix();
}, VIEW);
await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });

const only = process.env.ONLY?.split(',');
const take = async (name, before) => {
  if (only && !only.includes(name)) return;
  const url = await page.evaluate(`(() => {
    const g = window.__game;
    const undo = (${before})(g) ?? (() => {});
    g.renderEnabled = true;
    if (!undo.drawn) { g.renderEnabled = false; g.step(1e-4); g.renderEnabled = true; g.step(1e-4); }
    const url = g.renderer.domElement.toDataURL('image/png');
    undo();
    return url;
  })()`);
  writeFileSync(`${OUT}${name}.png`, Buffer.from(url.split(',')[1], 'base64'));
  console.log(name);
};
// she is sent below the horizon for these: her own update shows her again every frame,
// and far from everybody she would go back to her berth
const hide = (what) => `(g) => { const s = g.sail.ship, x = s.pos.x, yaw = s.yaw; s.pos.x = -9000; const o = ${what}; if (o) o.visible = false; return () => { s.mode = 'manual'; s.pos.set(x, 0, VIEW_Z); s.yaw = yaw; s.sail = s.want = 1; if (o) o.visible = true; }; }`.replace('VIEW_Z', String(VIEW.ship.z));
await take('view', hide('null'));
await take('nosea', hide('g.ocean.mesh'));
await take('nosky', hide('g.sky.dome'));
await take('ship', '() => {}');
// the ship alone on black and on white, straight from the renderer: the difference is her exact outline
for (const [name, clear] of [['ship-black', 0x000000], ['ship-white', 0xffffff]]) {
  await take(name, `(g) => {
    const root = g.sail.ship.root, keep = new Set([root]);
    for (let o = root.parent; o; o = o.parent) keep.add(o);
    const hidden = [];
    for (const o of keep) if (o !== root) for (const c of o.children) if (!keep.has(c) && !c.isLight && c.visible) { c.visible = false; hidden.push(c); }
    const r = g.renderer, fog = g.scene.fog; g.scene.fog = null;
    const old = r.getClearColor(root.position.constructor ? new (g.scene.children.find((c) => c.isLight).color.constructor)() : null), alpha = r.getClearAlpha();
    r.setRenderTarget(null); r.setClearColor(${clear}, 1); r.clear(); r.render(g.scene, g.camera);
    const undo = () => { hidden.forEach((c) => { c.visible = true; }); g.scene.fog = fog; r.setClearColor(old, alpha); };
    undo.drawn = true;
    return undo;
  }`);
}
await browser.close();
