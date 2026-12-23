// Bicycle, umbrella and writing in the wet sand on the desktop: what the keys do, and that nothing compiles shaders in play.
// Usage (dev server running): [PART=bike|umbrella|sand] node tools/shots/session.mjs tools/pastimes/check.session.mjs "nosound&freeze&t=10&fresh&nowarm"
//        PART=shaders the same without "nowarm": does one of each and looks whether anything had to be compiled for it.
// Without PART the first three run in one page; the parts do not depend on each other. SIZE=480x270 is quicker.
const part = (name) => (process.env.PART ? process.env.PART === name : name !== 'shaders');
export default async ({ shot, run }) => {
  const check = (name, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); if (!ok) process.exitCode = 1; };
  const steps = (n, draw = false) => run((g, n, draw) => { g.renderEnabled = false; for (let i = 0; i < n; i++) g.step(1 / 30); g.renderEnabled = true; if (draw) { g.step(1 / 30); g.step(1 / 30); } }, n, draw);
  const press = (code) => run((g, code) => { g.input.pressed.add(code); }, code);
  const hold = (code, on) => run((g, code, on) => g.input.setKey(code, on), code, on);
  const prompt = () => run((g) => g.interact.prompt?.text ?? '');
  await steps(10);

  if (part('bike')) {
    const bike = () => run((g) => { const b = g.bikes.mine = g.bikes.riding ?? g.bikes.mine ?? g.bikes.list[0], s = b.sim, p = g.player; return { on: !!g.bikes.riding, state: p.state, v: s.speed, x: s.x, y: s.y, z: s.z, yaw: s.yaw, px: p.pos.x, pz: p.pos.z, home: Math.hypot(s.x - b.home.x, s.z - b.home.z), ground: g.world.groundAt(s.x, s.z, s.y + 0.5) }; });
    await run((g) => { const s = g.bikes.list[0].sim; g.debugCam = null; g.player.teleport(s.x + Math.cos(s.yaw) * 0.8, s.z - Math.sin(s.yaw) * 0.8); g.rig.snap(); });
    await steps(12);
    check('a bicycle in its stand offers itself', (await prompt()) === '骑自行车', await prompt());
    await press('KeyE'); await steps(50, true);
    let b = await bike();
    check('E gets on', b.on && b.state === 'ride', JSON.stringify(b.state));
    const from = b;
    await hold('KeyW', true); await steps(75, true); b = await bike();
    check('W rides out of the stand', b.v > 2.5 && Math.hypot(b.x - from.x, b.z - from.z) > 4, `${b.v.toFixed(1)} m/s`);
    await shot('pastimes-bike');
    await press('Space'); let top = 0; for (let i = 0; i < 6; i++) { await steps(2); const q = await bike(); top = Math.max(top, q.y - q.ground); }
    await steps(25); b = await bike();
    check('the space bar hops and it comes down again', top > 0.12 && b.y - b.ground < 0.06, `${top.toFixed(2)} m`);
    await run((g) => { const c = g.vehicles.list.find((o) => o.spot.id === 'car1').sim, s = g.bikes.riding.sim; s.place(c.x + Math.cos(c.yaw) * 6, c.z - Math.sin(c.yaw) * 6, c.yaw - Math.PI / 2); });
    await steps(110); b = await bike();
    const gap = await run((g) => { const c = g.vehicles.list.find((o) => o.spot.id === 'car1').sim, s = g.bikes.riding.sim; const dx = s.x - c.x, dz = s.z - c.z; return Math.abs(dx * Math.cos(c.yaw) - dz * Math.sin(c.yaw)); });
    check('it does not ride through a parked car', gap > 0.9 || Math.abs(b.v) > 1, `${gap.toFixed(2)} m from its middle, ${b.v.toFixed(1)} m/s`);
    await hold('KeyW', false); await hold('KeyS', true); await steps(35); await hold('KeyS', false); await steps(60);
    await run((g) => { const s = g.bikes.riding.sim; s.place(-20, 207, 1.2); }); await steps(20);
    await run((g) => { g.sky.time = 21; g.lightUp?.(); }); await steps(5);
    const lamp0 = await run((g) => g.bikes.lamp); await press('KeyL'); await steps(3, true); await shot('pastimes-bike-lamp');
    check('L switches its lamp', (await run((g) => g.bikes.lamp)) !== lamp0);
    await run((g) => { g.sky.time = 10; }); await press('KeyE'); await steps(45, true); b = await bike();
    check('E gets off beside it', !b.on && b.state === 'ground' && Math.hypot(b.px - b.x, b.pz - b.z) < 1.4, b.state);
    await run((g) => { const h = g.bikes.mine.home; g.player.teleport(h.x + Math.sin(h.yaw ?? 0) * 1.6, h.z + Math.cos(h.yaw ?? 0) * 1.6); }); await steps(10);
    const call = await prompt(); await press('KeyE'); await steps(5); b = await bike();
    check('left somewhere, it is called back at its stand', call === '把自行车叫回这里' && b.home < 0.2, `"${call}" ${b.home.toFixed(1)} m`);
  }

  if (part('umbrella')) {
    await run((g) => { g.debugCam = null; g.player.teleport(-20, 207); g.weather.ask('storm', 1e9); }); await steps(120, true);
    await press('KeyU'); await steps(40, true);
    const s = await run((g) => ({ on: g.umbrella.on, open: g.umbrella.open, cover: g.umbrella.cover.toArray(), p: g.player.pos.toArray(), rain: g.weather.air.rain }));
    check('U opens the umbrella over the head', s.on && s.open > 0.98 && Math.hypot(s.cover[0] - s.p[0], s.cover[2] - s.p[2]) < 0.6 && s.cover[1] > s.p[1] + 1.6, `rain ${s.rain.toFixed(2)}, ${JSON.stringify(s.cover.map((v) => +v.toFixed(2)))}`);
    await shot('pastimes-umbrella');
    await run((g) => g.bikes.enter(g.bikes.list[0])); await steps(45);
    check('it stays open on the bicycle', await run((g) => g.umbrella.on && g.umbrella.open > 0.9 && !!g.bikes.riding));
    await run((g) => g.bikes.leave()); await steps(40);
    await press('KeyU'); await steps(45, true);
    check('and folds again', await run((g) => !g.umbrella.on && g.umbrella.open < 0.02));
    await run((g) => g.weather.ask('clear', 1e9));
  }

  if (part('sand')) {
    const page = () => run((g) => { const s = g.play.sand, h = s.sheets[0]; let n = 0; for (let i = 0; i < h.data.length; i += 2) if (h.data[i] > 100) n++; return { busy: s.busy, any: h.any, n, state: g.player.state, menu: g.menu.isOpen, hint: g.interact.hint }; });
    await run((g) => { const s = g.play.sand.sheets[0]; g.debugCam = null; g.player.teleport(s.page.stand.x + 0.9, s.page.stand.z + 0.3); s.fade(0); }); await steps(8);
    const offer = await prompt(); await press('KeyE'); await steps(45, true);
    let s = await page();
    check('E at the sticks begins', offer === '拿根树枝，在沙滩上写字' && s.busy && !s.menu, `"${offer}"`);
    await run((g) => {
      const o = g.play.sand, sh = o.sheets[0], cv = g.renderer.domElement, V = g.camera.position.clone();
      const at = (a, b) => { sh.at(a, b, V); V.project(g.camera); return { clientX: (V.x + 1) / 2 * innerWidth, clientY: (1 - V.y) / 2 * innerHeight, pointerId: 1, pointerType: 'mouse', bubbles: true, cancelable: true }; };
      g.renderEnabled = false;
      cv.dispatchEvent(new PointerEvent('pointerdown', at(-1, -0.5)));
      for (let i = 1; i <= 20; i++) { cv.dispatchEvent(new PointerEvent('pointermove', at(-1 + i * 0.1, -0.5 + (i % 2) * 0.6))); g.step(1 / 30); }
      cv.dispatchEvent(new PointerEvent('pointerup', at(1, -0.5)));
      g.renderEnabled = true;
    });
    await steps(2, true); s = await page(); await shot('pastimes-sand');
    check('the mouse draws', s.n > 3000, `${s.n} cells`);
    const drift = await run((g) => { const c = g.player.character, V = g.camera.position.clone(), w = g.play.sand; c.hand('R', V); const t = w.tip, u = V.clone().sub(t), up = g.play.sand.stick; const dir = V.clone().set(0, 1, 0).applyQuaternion(up.quaternion); return u.addScaledVector(dir, -u.dot(dir)).length() + Math.max(0, u.length() - u.dot(dir)); });
    check('the stick runs through the hand', drift < 0.03, `${(drift * 100).toFixed(1)} cm`);
    await press('KeyR'); await steps(25); s = await page();
    check('R smooths the sand', s.busy && !s.any, `${s.n} cells`);
    await run((g) => { const h = g.play.sand.sheets[0]; for (let i = 0; i < 8; i++) h.stroke(-1.5 + i * 0.4, -1, -1.5 + i * 0.4, 1); });
    const n = (await page()).n;
    await press('KeyE'); await steps(20); s = await page();
    check('E ends it and hands the player back', !s.busy && s.state === 'ground', s.state);
    await steps(900); s = await page();
    check('the waves take the writing', s.n < n * 0.75, `${n} -> ${s.n} cells in 30 s`);
  }
  if (part('shaders')) {
    await steps(2, true);
    await run((g) => {
      const names = () => g.renderer.info.programs.map((p) => p.id), warm = g.warm.bind(g);
      g.quietly = new Set(names());
      g.warm = (...a) => { const had = new Set(names()), done = warm(...a); for (const id of names()) if (!had.has(id)) g.quietly.add(id); return done; };
      g.player.teleport(-20, 207); g.umbrella.toggle(); g.play.sand.sheets[0].stroke(-1, 0, 1, 0);
    });
    await steps(30, true);
    await run((g) => { const b = g.bikes.list[0]; b.sim.place(-19, 207, 1.2); g.bikes.enter(b); g.input.setKey('KeyW', true); }); await steps(40, true);
    await run((g) => { g.input.setKey('KeyW', false); g.bikes.leave(); }); await steps(40);
    await run((g) => { const s = g.play.sand.sheets[0]; g.player.teleport(s.page.stand.x + 0.9, s.page.stand.z + 0.3); }); await steps(8); await press('KeyE'); await steps(40, true);
    const late = await run((g) => g.renderer.info.programs.filter((p) => !p.name.startsWith('PMREM') && !g.quietly.has(p.id)).map((p) => `${p.id} ${p.name}`));
    check('nothing compiled a shader in play', late.length === 0 && (await run((g) => g.play.sand.busy)), late.join(', '));
  }
};
