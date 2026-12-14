// Checks the M atlas with real mouse and key events and saves shots/atlas-*.png.
// Usage: node tools/shots/session.mjs tools/shots/atlas.session.mjs "nosound&freeze"
export default async ({ page, shot, run }) => {
  const step = (n = 1) => run((g, n) => { for (let i = 0; i < n; i++) g.step(1 / 30); }, n);
  await run((g) => { g.renderEnabled = true; g.step(1 / 30); });
  await page.waitForFunction('window.__game.atlas.painter.ready', { timeout: 120000 });
  await page.evaluate(() => document.fonts.ready);
  const check = (name, ok, info = '') => console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${info}`);
  const st = () => run((g) => ({ open: g.atlas.isOpen, s: +g.atlas.view.s.toFixed(3), x: +g.atlas.view.x.toFixed(1), z: +g.atlas.view.z.toFixed(1), sel: g.atlas.selected?.id ?? null, goal: g.atlas.goal?.id ?? null, frozen: g.player.frozen, placed: g.atlas.placed.length, menu: g.menu.isOpen }));
  await page.keyboard.press('KeyM'); await step(20); await new Promise((r) => setTimeout(r, 500)); await step(2);
  let a = await st(); check('M opens the map', a.open && a.frozen, JSON.stringify(a));
  await shot('atlas-fit');
  // wheel zoom at a point
  await page.mouse.move(640, 300); await page.mouse.wheel({ deltaY: -300 }); await step(30);
  let b = await st(); check('wheel zooms in', b.s > a.s * 1.5, `${a.s} -> ${b.s}`);
  // drag
  await page.mouse.move(600, 400); await page.mouse.down(); await page.mouse.move(500, 330, { steps: 5 }); await page.mouse.up(); await step(3);
  let c = await st(); check('drag pans', c.x > b.x + 20 && c.z > b.z + 10 && c.sel === null, `${b.x},${b.z} -> ${c.x},${c.z}`);
  // click an icon
  const pos = await run((g) => { const p = g.atlas.placed.find((q) => q.site.id === 'clearing') ?? g.atlas.placed[0]; const r = document.querySelector('.atlas-live').getBoundingClientRect(); return [p.x + r.left, p.y + r.top, p.site.id]; });
  await page.mouse.click(pos[0], pos[1]); await step(10); await new Promise((r) => setTimeout(r, 300)); await step(2);
  let d = await st(); check('click selects a place', d.sel === pos[2], `${pos[2]} -> ${d.sel}`);
  await shot('atlas-selected');
  await page.click('.ac-go'); await step(3);
  let e = await st(); check('destination set', e.goal === pos[2]);
  await page.keyboard.press('Escape'); await step(2);
  let f = await st(); check('Esc first clears the selection', f.open && f.sel === null);
  // legend trail
  await page.click('.al-trails button[data-trail=summit]'); await step(40);
  await shot('atlas-trail');
  let g2 = await st(); check('legend focuses a trail', g2.s !== f.s);
  await page.keyboard.press('Escape'); await step(3);
  let h = await st(); check('Esc closes the map', !h.open && !h.frozen && !h.menu, JSON.stringify(h));
  await new Promise((r) => setTimeout(r, 400)); await step(2);
  // walk away towards the goal? just check the chip
  const chip = await page.evaluate(() => document.querySelector('.atlas-goal').textContent);
  check('goal chip on HUD', /林间空地|\d+ 米/.test(chip), chip);
  await page.keyboard.press('KeyM'); await step(3); await page.keyboard.press('Tab'); await step(3);
  let k = await st(); check('Tab leaves the map for the menu', !k.open && k.menu, JSON.stringify(k));
};
