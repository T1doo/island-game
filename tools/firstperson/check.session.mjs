// First-person view: changing over by key, wheel, menu and phone button, what the camera and the body do in each state,
// and that nothing new is compiled. node tools/shots/session.mjs tools/firstperson/check.session.mjs "fresh&nosound&give&t=10"
export default async ({ page, run, shot }) => {
  let bad = 0;
  const check = (name, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${info}`); if (!ok) { bad++; process.exitCode = 1; } };
  await page.evaluate(() => { const g = window.__game;
    window.sim = (s, dt = 1 / 30) => { g.renderEnabled = false; for (let i = Math.round(s / dt); i > 0; i--) g.step(dt); g.renderEnabled = true; };
    window.draw = () => { g.renderEnabled = true; g.step(1 / 60); };
    window.look = () => { const p = g.player, c = g.camera.position; return { on: g.first.on, view: g.settings.data.view, up: +(c.y - p.pos.y).toFixed(2), off: +Math.hypot(c.x - p.pos.x, c.z - p.pos.z).toFixed(2), near: g.camera.near, fov: +g.camera.fov.toFixed(1), headless: p.character.headless, state: p.state, anim: p.anim, seen: p.character.root.visible, programs: g.renderer.info.programs.length }; };
  });
  const look = () => run(() => window.look());
  await run(() => { sim(1); draw(); });
  const third = await look();
  check('starts in third person', !third.on && third.off > 2 && !third.headless, JSON.stringify(third));

  await run((g) => { g.input.tap('KeyP'); sim(0.8); draw(); });
  const first = await look();
  check('P goes to the eyes', first.on && first.view === 'first' && first.off < 0.25 && first.up > 1.3 && first.up < 1.9 && first.headless && first.near < 0.1 && first.fov === 68, JSON.stringify(first));

  // walking about, looking everywhere: the eyes never leave the space the body keeps free
  const walk = await run((g) => {
    let off = 0, jump = 0, last = null; g.renderEnabled = false;
    for (let i = 0; i < 900; i++) {
      g.input.addLook(Math.sin(i * 0.05) * 24, Math.cos(i * 0.031) * 14);
      g.input.setKey('KeyW', i % 200 < 150); g.input.setKey('KeyD', i % 130 < 40); g.input.setKey('ShiftLeft', i % 300 > 200);
      g.step(1 / 60);
      const c = g.camera.position, p = g.player.pos; if (g.player.state !== 'ground') { last = null; continue; }
      off = Math.max(off, Math.hypot(c.x - p.x, c.z - p.z)); const y = c.y - p.y; if (last !== null) jump = Math.max(jump, Math.abs(y - last)); last = y;
    }
    for (const k of ['KeyW', 'KeyD', 'ShiftLeft']) g.input.setKey(k, false);
    g.renderEnabled = true; return { off: +off.toFixed(3), jump: +jump.toFixed(3) };
  });
  check('eyes stay over the feet while walking and looking about', walk.off <= 0.2 && walk.jump < 0.06, JSON.stringify(walk));

  // backwards and sideways: the body goes on facing the way the eyes look
  const back = await run((g) => { const sp = g.world.meta.landmarks.spawn; g.player.teleport(sp.x, sp.z); sim(0.4); const y = g.player.yaw, z = g.player.pos.clone(); g.input.setKey('KeyS', true); sim(1); g.input.setKey('KeyS', false); const d = g.player.pos.clone().sub(z); return { turned: Math.abs(Math.atan2(Math.sin(g.player.yaw - y), Math.cos(g.player.yaw - y))), along: d.x * Math.sin(y) + d.z * Math.cos(y) }; });
  check('S walks backwards without turning round', back.turned < 0.1 && back.along < -1, JSON.stringify(back));

  // every way of moving: the camera is at the head and the head is out of the picture
  const go = async (name, fn, lo, hi) => { await run(fn); await run(() => draw()); const l = await look(); check(name, l.on && l.headless && l.up > lo && l.up < hi, JSON.stringify(l)); };
  await go('jetpack', (g) => { g.input.tap('KeyJ'); sim(0.4); g.input.setKey('Space', true); sim(2.5); g.input.setKey('Space', false); }, 1, 1.9);
  await go('paraglider', (g) => { g.input.tap('KeyJ'); sim(0.4); g.input.tap('KeyG'); sim(1); }, 1, 2);
  await go('swimming', (g) => { g.player.setGliding(false); g.player.teleport(0, 330); sim(1.5); g.input.setKey('KeyW', true); sim(1); }, 0.6, 1.8);
  await go('diving', (g) => { g.input.setKey('KeyC', true); sim(1.5); g.input.setKey('KeyC', false); g.input.setKey('KeyW', false); }, 0.2, 1.8);
  await go('in the car', (g) => { const v = g.vehicles.list.find((v) => v.spot.id === 'car1'); g.player.teleport(v.sim.x + 2, v.sim.z); sim(0.3); g.vehicles.enter(v); sim(1); g.input.setKey('KeyW', true); g.input.setKey('KeyD', true); sim(2); }, 1, 2);
  const along = await run((g) => { const d = g.rig.yaw - g.player.yaw - Math.PI; g.input.setKey('KeyW', false); g.input.setKey('KeyD', false); return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); });
  check('the view turns with the car', along < 0.15, along.toFixed(3));
  await shot('fp-car');

  // the look page needs the face
  await run((g) => { sim(1); g.input.tap('KeyE'); sim(1); const sp = g.world.meta.landmarks.spawn; g.player.teleport(sp.x, sp.z); sim(0.5); g.menu.open(); g.menu.select('character'); sim(0.5); });
  const portrait = await look();
  check('the character page shows the head', !portrait.on && !portrait.headless && portrait.off > 2, JSON.stringify(portrait));
  await run((g) => { g.menu.close(); sim(0.5); });
  check('and first person is back afterwards', (await look()).on);

  // wheel out and in again
  await run((g) => { g.input.addZoom(1); sim(0.05); g.input.addZoom(1); sim(0.7); });
  const out = await look();
  check('wheel back leaves first person', !out.on && out.view === 'third' && out.near === 0.2 && !out.headless && out.fov === 55, JSON.stringify(out));
  await run((g) => { for (let i = 0; i < 14; i++) { g.input.addZoom(-1); sim(0.04); } sim(0.7); });
  check('wheel all the way in enters it', (await look()).on);
  check('kept for the next visit', await page.evaluate(() => JSON.parse(localStorage.getItem('island.settings.v1')).view === 'first'));
  await run((g) => { g.input.tap('KeyP'); sim(0.8); draw(); });
  const end = await look();
  check('P goes back', !end.on && !end.headless && end.off > 2, JSON.stringify(end));
  check('no shader was compiled for it', end.programs === third.programs, `${third.programs} -> ${end.programs}`);
  console.log(bad ? `${bad} failed` : 'all passed');
};
