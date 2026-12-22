// Audio smoke test: visits places around the island and prints the mix, the one-shots fired and the output level.
//   npm run dev   then   node tools/audio/smoke.mjs
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const exe = fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : '/opt/pw-browsers/chromium';
const browser = await puppeteer.launch({ executablePath: exe, headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--window-size=640,360'] });
const page = await browser.newPage();
await page.setViewport({ width: 640, height: 360, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
page.on('requestfailed', (r) => errors.push('REQFAIL ' + r.url()));
await page.goto((process.env.GAME_URL || 'http://localhost:5173/') + '?auto=1&manual=1&dpr=0.3' + (process.env.NOMUSIC ? '&nomusic=1' : ''), { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction('window.__game !== undefined', { timeout: 180000 });
await page.evaluate(() => {
  const g = window.__game; window.__plays = [];
  const orig = g.audio.engine.play.bind(g.audio.engine);
  g.audio.engine.play = (n, o) => { window.__plays.push(n); orig(n, o); };
  g.sky.timeScale = 0;
  if (new URLSearchParams(location.search).has('nomusic')) g.audio.engine.settings.music = 0;   // measure the world on its own
  g.renderEnabled = false;       // sound only: skip drawing so the steps are quick
  // nearest spot to (x, z) with `len` metres of the wanted ground ahead (towards +x), so a walk stays on it
  window.__go = (surface, len, x0 = 0, z0 = 0, t = 10) => {
    const gr = g.audio.scape.ground, w = g.world;
    const ok = (x, z) => { for (let k = 0; k <= len; k += 1) { const h = w.heightAt(x + k, z); if (gr.probe(x + k, z, h, 0).surface !== surface || w.steepAt(x + k, z) < 0.78) return false; } return true; };
    let best = null, bd = 1e9;
    for (let z = -780; z <= 780; z += 2) for (let x = -780; x <= 780; x += 2) { const d = (x - x0) ** 2 + (z - z0) ** 2; if (d < bd && ok(x, z)) { bd = d; best = [x, z]; } }
    if (!best) throw new Error('no ' + surface + ' anywhere');
    g.player.teleport(best[0], best[1]); g.sky.time = t;
  };
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
async function scene(label, setup, frames = 90, move = null) {
  if (only && !only.test(label)) return;
  await page.evaluate((setup, move) => { const g = window.__game; new Function('g', setup)(g); g.player.autoMove = move; window.__plays.length = 0; g.audio.scape.lastSurface = ''; g.audio.engine.settings.muted = false; }, setup, move);
  // simulate, let samples load in real time, simulate more
  for (let r = 0; r < 3; r++) { await page.evaluate((n) => { const g = window.__game; for (let i = 0; i < n; i++) g.step(1 / 30); }, frames / 3 | 0); await sleep(700); }
  const out = await page.evaluate(() => {
    const g = window.__game, d = g.audio.scape.debug, o = {};
    for (const [k, v] of Object.entries(d)) if (v > 0.004) o[k] = +v.toFixed(2);
    const c = {}; for (const n of window.__plays) c[n] = (c[n] || 0) + 1;
    return { mix: o, plays: c, surface: g.audio.scape.lastSurface, ctx: g.audio.engine.ctx && g.audio.engine.ctx.state, state: g.player.state, y: +g.player.pos.y.toFixed(1), zone: g.world.meta.zoneNames[g.world.zoneAt(g.player.pos.x, g.player.pos.z)], music: g.audio.music.nowPlaying };
  });
  // loudness of what is actually coming out, averaged over two seconds
  let sum = 0;
  for (let i = 0; i < 16; i++) { sum += (await page.evaluate(() => window.__game.audio.engine.outputLevel())) ** 2; await sleep(125); }
  out.out = +(10 * Math.log10(sum / 16 + 1e-12)).toFixed(1);
  console.log(label.padEnd(16), JSON.stringify(out));
}
const tp = (x, z, t = 10) => `g.player.teleport(${x}, ${z}); g.sky.time = ${t};`;
await scene('beach day', tp(-20, 205));
await scene('beach walk', tp(-20, 200), 90, { x: 1, z: 0 });
await scene('beach run', tp(-20, 200), 90, { x: 1, z: 0, sprint: true });
await scene('into sea', tp(-20, 212), 150, { x: 0, z: 1, sprint: true });
await scene('clearing day', tp(-80, 95));
await scene('clearing walk', tp(-80, 95), 90, { x: 1, z: 0 });
await scene('clearing night', tp(-80, 95, 23));
await scene('jungle dawn', tp(-30, 20, 6.7));
await scene('pool', tp(15, -30));
await scene('pool night', tp(15, -30, 22));
await scene('river', tp(41, -19));
await scene('cliff top', tp(-372, -196));
await scene('hill 55m', tp(-57.6, -57.9));
await scene('hill 75m', tp(-83.3, -99.7));
await scene('summit', tp(48.4, -196.9));
await scene('cave', tp(-74, -239));
await scene('surf beach', tp(540, 70));
await scene('pier walk', tp(252, 301), 90, { x: 0, z: 1 });
await scene('lagoon', tp(-428, 257));
await scene('jump', tp(-20, 200) + 'g.player.vel.y = 7.4; g.player.state = "air";', 60);
await scene('rock climb', tp(-74, -239) + 'g.player.grab && g.player.grab();', 90, { x: 0.96, z: 0.28 });
await scene('tree climb', tp(-20, 200) + 'const t = g.trees.nearest(-20, 200, 60, (k) => k.startsWith("palm")); if (t) g.player.startClimb(t); g.input.axis = (n, p) => p.includes("KeyW") ? 1 : 0;', 90);
await page.evaluate(() => { delete window.__game.input.axis; window.__game.player.teleport(-20, 200); });
// ---- finer foley: one scene per kind of ground, then plants, slopes and sliding
await scene('wet sand walk', 'let z = 205; while (g.world.heightAt(-20, z) > 0.45) z += 0.25; g.player.teleport(-20, z); g.sky.time = 10;', 90, { x: 1, z: 0 });
for (const [s, len] of [['grass', 10], ['leaves', 10], ['dirt', 6], ['mud', 2], ['gravel', 3], ['rock', 6]]) await scene(s + ' walk', `__go('${s}', ${len});`, len > 5 ? 75 : 45, { x: 1, z: 0 });
await scene('stream wade', tp(183, 89), 120, { x: 0, z: 1 });
// straight through the middle of a plant of each kind
const through = (key, n) => `const a = g.vegetation.instances.${key}, k = ${n} * 6; g.player.teleport(a[k] - 2.5, a[k + 2]); g.sky.time = 10;`;
await scene('bush walk', through('bush', 2092), 90, { x: 1, z: 0 });
await scene('bush run', through('bush', 1000), 60, { x: 1, z: 0, sprint: true });
await scene('fern walk', through('fernA', 800), 90, { x: 1, z: 0 });
await scene('shrub walk', through('shrubA', 100), 90, { x: 1, z: 0 });
await scene('flower walk', through('flowerA', 100), 90, { x: 1, z: 0 });
await scene('branch walk', through('branch', 300), 90, { x: 1, z: 0 });
await scene('jungle run', tp(-200, -96), 150, { x: 1, z: 0, sprint: true });
await scene('uphill walk', tp(-156, -245), 90, { x: -1, z: -0.1 });
await scene('downhill walk', tp(-156, -245), 90, { x: 1, z: 0.1 });
await scene('slide', tp(-53, -316) + 'g.player.autoClimb = false;', 90);
await page.evaluate(() => { window.__game.player.autoClimb = true; });
// ---- snacks (the bag is filled by hand; key 1 drinks a coconut, key 2 eats a banana)
const snack = (code) => tp(-20, 200) + `g.interact.bag.coconut = 1; g.interact.bag.banana = 1; g.step(1 / 30); const hit = g.input.hit; g.input.hit = (c) => c === '${code}'; g.step(1 / 30); g.input.hit = hit;`;
await scene('drink coconut', snack('Digit1'), 150);
await scene('eat banana', snack('Digit2'), 120);
await scene('swim out', tp(-20, 330), 120, { x: 0, z: 1, sprint: true });
await scene('dive', tp(-20, 330) + 'g.input.down = (c) => c === "KeyC";', 150);
await page.evaluate(() => { delete window.__game.input.down; });
await scene('summit night', tp(48.4, -196.9, 1));
// ---- weather. (Nothing is drawn here, so the map of roofs is empty: `cover` stands in for it)
const sky = (kind, cover = 0) => `g.weather.ask('${kind}', 1e9); g.weather.settle(); g.roofs.cover = () => ${cover};`;
await scene('rain beach', tp(-20, 205) + sky('shower'));
await scene('rain jungle', tp(-30, 20) + sky('shower'));
await scene('rain roof', tp(-20, 205) + sky('shower', 1));
await scene('storm beach', tp(-20, 205) + sky('storm') + 'g.audio.thunder(300, 200, 300);');
await scene('after rain', tp(-30, 20) + sky('clear') + 'g.weather.wet = 1;');
if (errors.length) console.log('console:\n' + [...new Set(errors)].slice(0, 15).join('\n'));
await browser.close();
