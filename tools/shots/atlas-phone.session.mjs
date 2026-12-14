// Checks the M atlas on a phone (844x390, touch): open from the minimap, pinch, drag, tap a place, close.
// Usage: node tools/shots/session.mjs tools/shots/atlas-phone.session.mjs "nosound&freeze"
export default async ({ page, shot, run }) => {
  await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true, isLandscape: true });
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction('window.__game !== undefined && window.__game.atlas && window.__game.atlas.painter', { timeout: 180000 });
  const cdp = await page.createCDPSession();
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
  const step = (n = 1) => run((g, n) => { for (let i = 0; i < n; i++) g.step(1 / 30); }, n);
  const check = (name, ok, info = '') => console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${info}`);
  const st = () => run((g) => ({ open: g.atlas.isOpen, s: +g.atlas.view.s.toFixed(3), x: +g.atlas.view.x.toFixed(1), z: +g.atlas.view.z.toFixed(1), sel: g.atlas.selected?.id ?? null, mobile: g.touch.mobile, ppm: g.atlas.painter.ppm }));
  await step(3);
  const t0 = Date.now();
  await page.waitForFunction('window.__game.atlas.painter.ready', { timeout: 120000 });
  console.log('painted', Date.now() - t0);
  await page.evaluate(() => document.fonts.ready);
  await step(4); await shot('atlas-phone-hud');
  // tap the minimap
  const mm = await page.evaluate(() => { const r = document.getElementById('hud-mini-wrap').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await touch('touchStart', [mm]); await touch('touchEnd', []); await step(10); await new Promise((r) => setTimeout(r, 500)); await step(3);
  let a = await st(); check('tap on the minimap opens the map', a.open && a.mobile, JSON.stringify(a));
  await shot('atlas-phone-fit');
  // pinch out
  await touch('touchStart', [[380, 200, 0], [460, 200, 1]]);
  for (let k = 1; k <= 6; k++) await touch('touchMove', [[380 - k * 20, 200, 0], [460 + k * 20, 200, 1]]);
  await touch('touchEnd', []); await step(5);
  let b = await st(); check('pinch zooms in', b.s > a.s * 2, `${a.s} -> ${b.s}`);
  // one finger drag
  await touch('touchStart', [[420, 220]]); for (let k = 1; k <= 5; k++) await touch('touchMove', [[420 - k * 16, 220 - k * 8]]); await touch('touchEnd', []); await step(3);
  let c = await st(); check('drag pans', c.x > b.x + 10, `${b.x} -> ${c.x}`);
  await shot('atlas-phone-zoom');
  // tap a place
  const pos = await run((g) => { const p = g.atlas.placed.find((q) => !q.dot && q.y > 60 && q.y < 300 && q.x > 100 && q.x < 700); const r = document.querySelector('.atlas-live').getBoundingClientRect(); return [p.x + r.left, p.y + r.top, p.site.id]; });
  await touch('touchStart', [[pos[0], pos[1]]]); await touch('touchEnd', []); await step(5); await new Promise((r) => setTimeout(r, 400)); await step(2);
  let d = await st(); check('tap selects a place', d.sel === pos[2], `${pos[2]} -> ${d.sel}`);
  await shot('atlas-phone-card');
  const lg = await page.evaluate(() => { const r = document.querySelector('#atlas [data-act=legend]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await page.touchscreen.tap(lg[0], lg[1]); await step(3); await new Promise((r) => setTimeout(r, 300));
  await shot('atlas-phone-legend');
  const cl = await page.evaluate(() => { const r = document.querySelector('#atlas [data-act=close]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await page.touchscreen.tap(cl[0], cl[1]); await step(3);
  let e = await st(); check('close button closes', !e.open);
};
