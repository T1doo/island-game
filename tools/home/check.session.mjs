// The player's own house as a home: an old save, pictures on the wall, a night, a visit, a restart. On a computer:
//   SIZE=480x270 node tools/shots/session.mjs tools/home/check.session.mjs "nosound&t=10&freeze"
// (without `fresh`: the saves are part of it; without `nowarm`: nothing may be compiled during all this)
let failed = 0;
const check = (name, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info === '' ? '' : '  ' + JSON.stringify(info)}`); if (!ok) { failed++; process.exitCode = 1; } };
export default async ({ page, run }) => {
  const step = (n = 30, dt = 1 / 30) => run((g, n, dt) => { g.renderEnabled = false; for (let i = 0; i < n; i++) g.step(dt); }, n, dt);
  const draw = () => run((g) => { g.renderEnabled = true; g.step(1 / 30); g.step(1 / 30); g.renderEnabled = false; });
  const shaders = () => run((g) => g.renderer.info.programs.length);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const start = async (warm) => { const u = new URL(page.url()); if (warm) u.searchParams.delete('nowarm'); else u.searchParams.set('nowarm', ''); await page.goto(u.href, { waitUntil: 'load' }); await page.waitForFunction('window.__game !== undefined', { timeout: 240000 }); };

  // a cottage as the game saved it before there were things on the walls
  const old = await run(async (g) => {
    const { BLUEPRINTS, lay } = await import('/src/game/build/blueprints.ts'), { cellOf } = await import('/src/game/build/Plan.ts'), { ITEM_KINDS, KINDS } = await import('/src/game/build/catalog.ts');
    const bp = BLUEPRINTS.find((q) => q.id === 'cottage'), ci = cellOf(-105), cj = cellOf(64); let y = -1e9;
    for (const c of lay(bp, 0, ci, cj, 0).pieces.filter((c) => c.ground)) y = Math.max(y, g.build.ground.range(c.i, c.j)[1] + 0.3);
    y = Math.round(y * 100) / 100;
    const L = lay(bp, 0, ci, cj, y), items = L.items.filter((t) => ITEM_KINDS.indexOf(t.k) < ITEM_KINDS.indexOf('frame'));
    localStorage.clear();
    localStorage.setItem('island.build.v1', JSON.stringify({ v: 1, p: L.pieces.map((p) => [KINDS.indexOf(p.k), p.i, p.j, p.s, p.y, p.l, p.ground ? 2 : 0]), d: items.map((t) => [ITEM_KINDS.indexOf(t.k), t.x, t.y, t.z, t.a, t.l, 1]) }));
    return { pieces: L.pieces.length, items: items.length, y };
  });
  await page.evaluate(() => { window.onbeforeunload = null; });
  await start(true); await step(20);
  const now = await run((g) => ({ pieces: g.build.plan.pieces.length, items: g.build.plan.items.length, home: !!g.home.house, site: g.home.site()[0]?.kind }));
  check('an old house is all there', now.pieces === old.pieces && now.items === old.items, [old, now]);
  check('and is a home, on the map too', now.home && now.site === 'home');
  await run((g, y) => { const h = g.home.house; window.__h = { x: h.minX, y, z: h.minZ }; g.player.teleport(h.minX + 3.2, h.minZ + 1.6); g.player.pos.y = y + 0.05; }, old.y);
  // the island's own houses near by load meanwhile and bring shaders of their own, made ready before they are shown: not what is counted here
  for (let was = -1, same = 0; same < 4;) { await wait(5000); await step(5); const n = await run((g) => g.villas.villas.filter((v) => v.ready).length); same = n === was ? same + 1 : 0; was = n; }
  await draw();
  const before = await shaders();
  await run((g) => { window.__had = new Set(g.renderer.info.programs.map((p) => p.cacheKey)); });
  const grown = async (when) => { const n = await run((g) => g.renderer.info.programs.filter((p) => !__had.has(p.cacheKey)).map((p) => { __had.add(p.cacheKey); return `${p.name} ${p.type ?? ''} ${p.cacheKey.length} ${p.cacheKey.slice(0, 60)} ... ${p.cacheKey.slice(-700)}`; })); for (const t of n) console.log('  compiled', when, t); };

  // a frame on the wall, by way of the builder
  const hung = await run(async (g) => {
    const b = g.build, { TABS } = await import('/src/game/build/catalog.ts');
    g.renderEnabled = false; b.start(); b.tab = TABS.findIndex((t) => t.label === '挂墙'); b.picks[b.tab] = TABS[b.tab].picks.findIndex((p) => p.kind === 'frame');
    const out = []; g.first.set?.(true);
    for (let k = 0; k < 40 && !b.ready; k++) { g.rig.yaw = -Math.PI / 2 + (k % 2 ? 1 : -1) * k * 0.05; g.rig.pitch = 0.02; for (let i = 0; i < 6; i++) g.step(1 / 30); out.push(b.aim?.why ?? (b.aim ? 'ok' : 'none')); }
    const n = b.plan.items.length; if (b.ready) b.aim.act(); for (let i = 0; i < 20; i++) g.step(1 / 30); b.stop();
    return { n: b.plan.items.length - n, why: out.slice(-3), kind: b.plan.items.at(-1).k };
  });
  check('a frame can be hung', hung.n === 1 && hung.kind === 'frame', hung);
  await run(async (g) => {
    await g.album.ready; const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const x = c.getContext('2d'); x.fillStyle = '#48a'; x.fillRect(0, 0, 1280, 720); x.fillStyle = '#fc6'; x.fillRect(300, 200, 500, 300);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
    await g.album.add({ id: 'p1', at: Date.now(), w: 1280, h: 720, x: 0, z: 0, hour: 10, day: 1, place: '月牙湾', poi: '', weather: 'clear', who: [], selfie: false, note: '' }, blob, blob);
    const t = g.build.plan.items.at(-1); g.home.frames.open(t); g.home.frames.pick(0); g.home.close();                            // shut before the print is ready
  });
  await wait(2500); await step(20); await draw();
  check('a photo hangs in it, though the album was shut at once', await run((g) => g.home.hung) === 1);

  await grown('hanging a photo');

  // a night
  await run((g) => { const t = g.build.plan.items.find((q) => q.k === 'bed'); g.sky.time = 22; g.player.teleport(t.x + 1.2, t.z + 0.3); g.player.pos.y = t.y + 0.05; }); await step(10);
  const day = await run((g) => g.weather.day);
  check('the bed is offered', await run((g) => g.interact.prompt?.text) === '躺到床上', await run((g) => g.interact.prompt?.text));
  await page.keyboard.press('KeyE'); await step(60); await draw();
  check('under the quilt', await run((g) => g.player.posing === 'bed' && g.home.quilt.visible));
  await page.keyboard.press('KeyE'); await step(110); await draw();
  const up = await run((g) => ({ t: g.sky.time, day: g.weather.day, nights: g.home.nights }));
  check('it is the next morning', up.t > 6.5 && up.t < 7 && up.day === day + 1 && up.nights === 1, up);
  await run((g) => { g.player.endPose(); }); await step(30);
  check('the quilt is gone again', !(await run((g) => g.home.quilt.visible)));

  await grown('sleeping');

  // a visit
  await run((g) => { g.sky.time = 10; g.player.teleport(__h.x + 3, __h.z + 3.4); g.player.pos.y = __h.y + 0.05; g.home.data.asked = [{ id: 'haishen', day: g.weather.day }]; g.home.pause = 0; });
  const seen = new Set(); let done = false;
  for (let k = 0; k < 130 && !done; k++) {
    await step(15, 1 / 15);
    const s = await run((g) => { const v = g.home.visits[0]; if (v && v.stage === 'in' && v.stay > 40) v.stay = 40; return v?.stage ?? ''; });
    if (s && !seen.has(s)) { seen.add(s); await draw(); await grown(s); }
    done = !s && seen.size > 1;
  }
  check('a guest comes to the door, in, and goes again', ['way', 'door', 'in', 'out', 'off'].every((s) => seen.has(s)) && done, [...seen]);
  check('and is written down', await run((g) => g.home.guests().some((q) => q.id === 'haishen' && q.n === 1)));
  const after = await shaders();
  check('nothing was compiled on the way', after === before, [before, after]);
  check('no system has stopped', !(await run(() => window.__trouble?.length)));

  // everything is still there after a restart
  await wait(500); await start(false); await step(40); await wait(1500); await step(5);
  const kept = await run(async (g) => { const t = g.build.plan.items.find((q) => q.f); return { hung: g.home.hung, nights: g.home.nights, guests: g.home.guests().length, items: g.build.plan.items.length, print: !!(t && await g.home.prints.get(t.f[0].p)), day: g.weather.day }; });
  check('it is all kept', kept.hung === 1 && kept.nights === 1 && kept.guests === 1 && kept.items === old.items + 1 && kept.print, kept);
  console.log(failed ? `${failed} FAILED` : 'all well');
};
