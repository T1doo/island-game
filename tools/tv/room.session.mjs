// A live station that plays on while the player walks about: seen through the glass of the set, covered by whoever
// stands in front, softer from afar, ended out of earshot. Needs bilibili; ROOM=… for a station that is on the air.
// node tools/shots/session.mjs tools/tv/room.session.mjs "nosound&freeze&t=10&fresh&nowarm"     (phone: PHONE=1)
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, run, shot }) => {
  const phone = !!process.env.PHONE, tag = phone ? 'tv-phone' : 'tv', name = process.env.ROOM ?? 'CCTV-13 新闻频道';
  if (phone) {
    await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: true });
    await page.waitForFunction('window.__game !== undefined', { timeout: 180000 });
  }
  const check = (what, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}  ${info}`); if (!ok) process.exitCode = 1; };
  const step = (n = 1, dt = 1 / 30) => run((g, n, dt) => { g.renderEnabled = false; for (let i = 0; i < n; i++) g.step(dt); g.renderEnabled = true; }, n, dt);
  const draw = async () => { await run((g) => { g.frame = 19; g.step(0.001); }); await wait(250); };
  const look = async () => {
    const f = page.frames().find((x) => /live-activity-player/.test(x.url()));
    return f ? f.evaluate(() => { const v = document.querySelector('video'); return v && { t: v.currentTime, paused: v.paused, volume: +v.volume.toFixed(2), muted: v.muted }; }).catch(() => null) : null;
  };
  const video = async () => { for (let i = 0; i < 20; i++) { const v = await look(); if (v && !v.paused) return v; await wait(400); } return look(); };
  // stands `out` metres before the set and `side` metres to the right of it; the camera looks at it from behind the player
  const stand = (out, side = 0, turn = 0) => run((g, out, side, turn) => {
    const v = g.villas.villas[0], sc = v.screens[0], p = sc.at.clone().addScaledVector(sc.n, out);
    p.x += sc.n.z * side; p.z -= sc.n.x * side;
    v.group.localToWorld(p);
    g.player.teleport(p.x, p.z); g.player.pos.y = v.group.position.y + 0.02;
    g.rig.yaw = Math.atan2(sc.n.x, sc.n.z) + v.site.rot * Math.PI / 2 + turn; g.player.yaw = g.rig.yaw + Math.PI; g.rig.pitch = 0.1; g.rig.dist = 3; g.rig.snap();
  }, out, side, turn);
  // the page under the canvas: how much of the picture on the canvas is see-through
  const open = () => run((g) => {
    g.renderEnabled = true; g.frame = 19; g.step(0.001);
    const c = document.createElement('canvas'); c.width = 320; c.height = Math.round(320 * innerHeight / innerWidth);
    const x = c.getContext('2d'); x.drawImage(g.renderer.domElement, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height).data; let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] < 128) n++;
    return +(n / (d.length / 4) * 100).toFixed(1);
  });

  await run(async (g) => { const v = g.villas.villas[0]; await g.villas.warm({ x: v.site.x, y: 0, z: v.site.z }); });
  await stand(1.3); await step(15);
  check('nothing is see-through before', (await open()) === 0);
  const ids = () => run((g) => g.renderer.info.programs.filter((p) => !p.cacheKey.startsWith('depth')).map((p) => `${p.id}:${p.cacheKey.slice(0, 40)}`));
  const before = await ids();          // (shadow shaders do not count: "nowarm" leaves them for later)
  await run((g) => g.input.tap('KeyE')); await step(2);
  await page.evaluate((name) => [...document.querySelectorAll('.tv-row')].find((e) => e.querySelector('.tv-row-name').textContent === name).click(), name);
  await step(30);
  for (let i = 0; i < 50 && !(await run((g) => g.tv.playing)); i++) { await step(1); await wait(400); }
  await wait(1500);
  const a = await video();
  check('the station plays up close', !!a && !a.paused, JSON.stringify(a));
  if (phone) { await page.touchscreen.tap(...await page.evaluate(() => { const r = document.querySelector('.tv-btn.main').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })); } else await page.click('.tv-btn.main');
  await step(25);
  let s = await run((g) => ({ open: g.tv.isOpen, live: g.tv.live?.id ?? '', frozen: g.player.frozen, prompt: g.interact.prompt?.text, hint: g.interact.hint, hud: getComputedStyle(document.querySelector('#hud')).visibility }));
  check('the player is free and the station is still on', !s.open && !!s.live && !s.frozen && s.hud === 'visible', JSON.stringify(s));

  await stand(3.4); await step(25); await draw();
  const full = await open(); await shot(`${tag}-room-front`);
  const b = await video();
  check('it plays on from the room', !!b && !b.paused && b.t > (a?.t ?? 0) && !b.muted, JSON.stringify(b));
  check('the glass is open', full > 1, `${full} % of the picture`);
  await stand(3.2, 1.6, 0.35); await step(25); await draw(); console.log('     from the side:', await open(), '%'); await shot(`${tag}-room-side`);
  { const fresh = (await ids()).filter((x) => !before.includes(x)); check('no shader was compiled for it', !fresh.length, fresh.join(' ')); }

  await stand(3, 0, Math.PI); await step(30); await draw();
  check('looking away: the canvas is solid', (await open()) === 0); await wait(2500);
  const c = await video();
  check('and the station goes on', !!c && !c.paused && c.t > (b?.t ?? 0) + 1, JSON.stringify(c));
  await stand(9); await step(30); await wait(600);
  const d = await video();
  check('softer from afar', !!d && d.volume < c?.volume, `${c?.volume} > ${d?.volume}`);

  await stand(2); await step(10); await run((g) => { g.player.teleport(g.player.pos.x + 28, g.player.pos.z); });
  await step(30 * 8);
  s = await run((g) => ({ live: g.tv.live, frames: document.querySelectorAll('.tv-glass iframe').length, on: g.villas.villas[0].screens[0].on }));
  check('far away the broadcast ends', !s.live && s.frames === 0 && s.on, JSON.stringify(s));
  check('and nothing stays see-through', (await open()) === 0);
};
