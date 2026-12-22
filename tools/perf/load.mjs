// What starting the game costs: bytes fetched, seconds per loading phase, and memory once it is ready
// (JavaScript heap, geometry on the graphics card, an estimate for textures and render targets).
// Usage: GAME_URL=http://localhost:4174/ node tools/perf/load.mjs ["<query>"]   (phone: add PHONE=1)
// DIST=<the built folder> also adds up what the live site really sends: GitHub Pages compresses models, data and scripts on
// the way (about half their size), a plain local server does not.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import puppeteer from 'puppeteer-core';
const phone = !!process.env.PHONE;
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 900000,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc'],
});
const page = await browser.newPage();
await page.setViewport(phone ? { width: 844, height: 390, deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: true } : { width: 1280, height: 720, deviceScaleFactor: 1 });
const cdp = await page.createCDPSession();
await cdp.send('Network.enable');
const urls = new Map(); const files = []; let ready = false;
cdp.on('Network.responseReceived', (e) => urls.set(e.requestId, e.response.url));
cdp.on('Network.loadingFinished', (e) => files.push([decodeURIComponent((urls.get(e.requestId) ?? '?').replace(/^https?:\/\/[^/]+/, '').split('?')[0]), e.encodedDataLength, ready]));
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
// the loading label tells the phases apart
await page.evaluateOnNewDocument(() => {
  window.__phases = [];
  document.addEventListener('DOMContentLoaded', () => {
    const el = document.getElementById('load-label'); let last = '';
    const note = () => { const t = el.textContent.replace(/[…].*/, '').replace(/^正在加载.*/, '加载文件'); if (t !== last) { last = t; window.__phases.push([t, performance.now()]); } };
    note(); new MutationObserver(note).observe(el, { childList: true, characterData: true, subtree: true });
  });
  window.__long = [];
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); } catch { /* not there */ }
});
await page.goto(`${process.env.GAME_URL || 'http://localhost:4174/'}?auto=1&manual=1&nosound&fresh&${process.argv[2] ?? ''}`, { waitUntil: 'load', timeout: 300000 });
await page.waitForFunction('window.__game !== undefined', { timeout: 900000, polling: 250 });
ready = true;
const r = await page.evaluate((TOP) => {
  const g = window.__game, now = performance.now();
  globalThis.gc?.();
  const attrs = new Map(), tex = new Map();
  const owner = (o) => { let t = o; while (t.parent && t.parent !== g.scene) t = t.parent; for (const [k, v] of Object.entries(g)) if (v && typeof v === 'object') { if (v === t) return k; for (const x of Object.values(v)) if (x === t) return k; } return t.name || t.type; };
  const bytes = (t) => {
    const im = t.image; if (!im) return 0;
    const w = im.width ?? im.videoWidth ?? 0, h = im.height ?? im.videoHeight ?? 0, d = im.depth ?? 1;
    const per = t.isCompressedTexture ? 1 : t.type === 1015 ? (t.format === 1028 ? 4 : 16) : t.type === 1016 ? 8 : t.format === 1028 ? 1 : 4;
    return w * h * d * per * (t.generateMipmaps || t.mipmaps?.length > 1 ? 4 / 3 : 1);
  };
  let meshes = 0, objects = 0;
  g.scene.traverse((o) => {
    objects++;
    if (!o.geometry) return; meshes++;
    const who = owner(o);
    const list = [...Object.values(o.geometry.attributes), o.geometry.index, o.instanceMatrix, o.instanceColor];
    for (const a of list) if (a) { const arr = (a.isInterleavedBufferAttribute ? a.data : a).array; if (arr && !attrs.has(arr)) attrs.set(arr, [who, arr.byteLength]); }
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m) {
      for (const v of Object.values(m)) if (v?.isTexture && !tex.has(v.source ?? v)) tex.set(v.source ?? v, [who, bytes(v), v.name || v.image?.src?.split('/').pop?.() || '', `${v.image?.width}x${v.image?.height}`]);
      for (const u of Object.values(m.uniforms ?? {})) { const v = u?.value; if (v?.isTexture && !tex.has(v.source ?? v)) tex.set(v.source ?? v, [who, bytes(v), v.name || '', `${v.image?.width}x${v.image?.height}`]); }
    }
  });
  const sum = (m) => { const s = {}; let t = 0; for (const [w, b] of m.values()) { s[w] = (s[w] ?? 0) + b; t += b; } return [t, Object.entries(s).sort((a, b) => b[1] - a[1]).slice(0, 22)]; };
  return {
    phases: window.__phases, now, long: window.__long, heap: performance.memory?.usedJSHeapSize, info: { ...g.renderer.info.memory, programs: g.renderer.info.programs.length },
    objects, meshes, geo: sum(attrs), tex: sum(tex), bigTex: [...tex.values()].sort((a, b) => b[1] - a[1]).slice(0, Number(TOP)), level: g.level, quality: g.ladder[g.level],
  };
}, process.env.TOP || 25);
const mb = (n) => (n / 1048576).toFixed(1);
const P = [...r.phases, ['ready', r.now]];
console.log(phone ? '== phone' : '== desktop', 'quality', JSON.stringify(r.quality));
for (let i = 0; i < P.length - 1; i++) console.log(`${((P[i + 1][1] - P[i][1]) / 1000).toFixed(1).padStart(7)} s  ${P[i][0]}`);
const before = files.filter((f) => !f[2]);
console.log(`fetched before ready: ${mb(before.reduce((n, f) => n + f[1], 0))} MB in ${before.length} files`);
if (process.env.DIST) {
  const sent = (f) => { const file = path.join(process.env.DIST, f[0] === '/' ? 'index.html' : f[0]); return /\.(webp|png|jpg|woff2|ogg|mp3|m4a)$/.test(file) || !fs.existsSync(file) ? f[1] : zlib.gzipSync(fs.readFileSync(file)).length; };
  console.log(`compressed as the live site sends it: ${mb(before.reduce((n, f) => n + sent(f), 0))} MB`);
}
for (const f of before.sort((a, b) => b[1] - a[1]).slice(0, 45)) console.log(`${mb(f[1]).padStart(7)}  ${f[0]}`);
console.log('JS heap', mb(r.heap), 'MB   objects', r.objects, 'meshes', r.meshes, JSON.stringify(r.info));
console.log('geometry', mb(r.geo[0]), 'MB:', r.geo[1].map(([k, v]) => `${k} ${mb(v)}`).join(', '));
console.log('textures (uploaded, estimate)', mb(r.tex[0]), 'MB:', r.tex[1].map(([k, v]) => `${k} ${mb(v)}`).join(', '));
for (const t of r.bigTex) console.log(`${mb(t[1]).padStart(7)}  ${t[3]}  ${t[0]}  ${t[2]}`);
await browser.close();
