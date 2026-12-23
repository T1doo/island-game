// The travel journal and the camera, from the shutter to a restart. On a computer:
//   node tools/shots/session.mjs tools/journal/check.session.mjs "nosound&t=10&freeze&nowarm"
// (without `fresh`: saves are part of it; the one start that counts shaders warms up all the same)
let failed = 0;
const check = (name, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info === '' ? '' : '  ' + JSON.stringify(info)}`); if (!ok) { failed++; process.exitCode = 1; } };
/** A save from before the journal existed. */
const OLD = {
  'island.atlas.v1': { seen: ['camp', 'market', 'summit', 'pool', 'windmill'] }, 'island.npc.v1': { met: { haishen: 3, xiaolin: 1 }, told: {}, gifts: 1, news: [] },
  'island.fauna.v1': { met: ['goat', 'hen'], with: { dog: true, cat: true } }, 'island.play.v1': { 'fish.n.bream': 3, 'fish.best.bream': 41, 'dig.conch': 2, 'surf.best': 1840 },
  'island.sea.v1': { pearls: 4, shells: 2, found: ['blueHole'], deepest: 31.2, runes: 0 },
};
export default async ({ page, run }) => {
  const step = (n = 30) => run((g, n) => { for (let i = 0; i < n; i++) g.step(1 / 30); }, n);
  const draw = () => run((g) => { g.renderEnabled = true; g.step(1 / 30); g.renderEnabled = false; });
  const ready = () => page.waitForFunction('window.__game !== undefined', { timeout: 180000 });
  const counts = () => run((g) => Object.fromEntries(g.journal.sections.map((s) => [s.id, s.stamps ? s.stamps().filter((x) => x.got).length : (s.marks?.() ?? s.notes?.() ?? []).filter((x) => x.got).length])));
  const start = async (warm) => { const u = new URL(page.url()); if (warm) u.searchParams.delete('nowarm'); else u.searchParams.set('nowarm', ''); await page.goto(u.href, { waitUntil: 'load' }); await ready(); };
  await page.evaluate((old) => { localStorage.clear(); for (const k in old) localStorage.setItem(k, JSON.stringify(old[k])); }, OLD);
  await start(true);
  await run((g) => { g.renderEnabled = false; }); await step(60);
  const was = await counts();
  check('an old save fills the journal', was.places >= 5 && was.people === 2 && was.animals === 5 && was.fish === 1 && was.sea === 2 && was.best === 1, was);
  check('things from before carry no date', await run((g) => Object.values(g.journal.save.days).every((d) => !d)));
  check('every stamp has its picture', await run(async (g) => { const { ART } = await import('/src/ui/journal/art.gen.ts'); return g.journal.sections.flatMap((s) => s.stamps?.() ?? []).filter((t) => t.art && !/[/.]/.test(t.art) && !ART[t.art]).map((t) => t.art); }).then((l) => { if (l.length) console.log('      missing', l.join(' ')); return !l.length; }));

  const shaders = () => run((g) => g.renderer.info.programs.length);
  await draw(); const before = await shaders();
  await page.keyboard.press('KeyO'); await step(20); check('O raises the camera', await run((g) => g.photo.isOpen));
  await run((g) => { g.photo.set({ shape: 'land', filter: 'film', blur: 0.5 }); }); await step(20); await draw();
  await run((g) => { g.photo.setSelfie(true); }); await step(40); await draw();
  await run((g) => g.photo.snap()); await draw(); await page.waitForFunction(() => !window.__game.photo.busy, { timeout: 60000 });
  await run((g) => { g.photo.setSelfie(false); g.photo.set({ shape: 'tall', filter: 'none', blur: 0 }); }); await step(30);
  await run((g) => g.photo.snap()); await draw(); await page.waitForFunction(() => !window.__game.photo.busy, { timeout: 60000 });
  const shots = await run((g) => g.album.list.map((p) => [p.w, p.h, p.place]));
  check('two photos', shots.length === 2 && shots[0][1] > shots[0][0] && shots[1][0] > shots[1][1], shots);
  const grown = (await shaders()) - before, late = await run((g) => g.renderer.info.programs.slice(-12).map((p) => p.name)); check('no shader compiled for it', grown <= 0, grown > 0 ? late.slice(-grown) : 0);
  await page.keyboard.press('KeyO'); await step(20); check('O puts it away', await run((g) => !g.photo.isOpen));
  await run((g) => { g.atlas.seen.add('forestLake'); }); await run((g) => { g.menu.open('journal'); }); await step(40);
  check('a new place gets today’s date', await run((g) => Object.entries(g.journal.save.days).some(([k, d]) => k.includes('forestLake') && d)));

  await start(false); await run((g) => g.album.ready); await run((g) => { g.renderEnabled = false; }); await step(60);
  const kept = await run((g) => g.album.list.map((p) => [p.w, p.h, p.place]));
  check('the photos are there after a restart', JSON.stringify(kept) === JSON.stringify(shots), kept);
  const size = await run(async (g) => { const b = await g.album.file(g.album.list[1].id); const i = await createImageBitmap(b); return [b.type, b.size, i.width, i.height]; });
  check('and so is the full picture', size[0] === 'image/jpeg' && size[2] === shots[1][0], size);
  check('the saves of the others are untouched', await page.evaluate(() => JSON.parse(localStorage.getItem('island.play.v1'))['surf.best'] === 1840 && JSON.parse(localStorage.getItem('island.sea.v1')).pearls === 4));
  await run((g) => { g.menu.open('journal'); g.journal.go('photos'); }); await step(10);
  await page.click('.jn-wall .jn-print'); await page.waitForSelector('#photo-viewer img', { timeout: 20000 });
  await page.keyboard.press('Escape'); await step(5); check('Esc closes the picture, not the handbook', await run((g) => !g.journal.viewer.isOpen && g.menu.isOpen));
  console.log(failed ? `${failed} failed` : 'all fine');
};
