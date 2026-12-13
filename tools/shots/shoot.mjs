// Headless screenshots for visual review. Usage:
//   node tools/shots/shoot.mjs <name> "<query>" [frames] [width] [height]
// The page runs in manual-step mode so shots are deterministic.
import puppeteer from 'puppeteer-core';

const [name = 'shot', query = '', frames = '40', width = '1280', height = '720'] = process.argv.slice(2);
const url = `${process.env.GAME_URL || 'http://localhost:5173/'}?auto=1&manual=1&${query}`;
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: 'new',
  protocolTimeout: 600000,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', `--window-size=${width},${height}`, '--hide-scrollbars'],
});
const page = await browser.newPage();
await page.setViewport({ width: +width, height: +height, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
const t0 = Date.now();
await page.goto(url, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction('window.__game !== undefined', { timeout: 180000 });
const script = process.env.SCRIPT || '';
const info = await page.evaluate(async (n, script) => {
  const g = window.__game;
  if (script) await (new Function('g', `return (async () => { ${script} })()`))(g);
  const t = performance.now();
  for (let i = 0; i < n; i++) g.step(1 / 30);
  const p = g.player.pos;
  return { ms: (performance.now() - t) / n, pos: [p.x.toFixed(1), p.y.toFixed(2), p.z.toFixed(1)], state: g.player.state, anim: g.player.anim, calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles, time: g.sky.clock };
}, +frames, script);
await page.screenshot({ path: `shots/${name}.png` });
console.log(name, JSON.stringify(info), `total ${((Date.now() - t0) / 1000).toFixed(1)}s`);
if (errors.length) console.log('console:', [...new Set(errors)].slice(0, 12).join('\n'));
await browser.close();
