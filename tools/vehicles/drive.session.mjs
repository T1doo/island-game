// Vehicle checks on the desktop: getting in, driving, flying, getting out, the map, and that nothing compiles shaders in play.
// Usage (dev server running): node tools/shots/session.mjs tools/vehicles/drive.session.mjs "nosound&freeze&t=10&fresh"
export default async ({ shot, run }) => {
  const check = (name, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); if (!ok) process.exitCode = 1; };
  const keys = (add = [], del = []) => run((g, add, del) => { for (const k of add) g.input.keys.add(k); for (const k of del) g.input.keys.delete(k); }, add, del);
  const steps = (n, render = true) => run((g, n, render) => { g.renderEnabled = false; for (let i = 0; i < n; i++) g.step(1 / 30); g.renderEnabled = true; if (render) { g.step(1 / 30); g.step(1 / 30); } }, n, render);
  const sim = () => run((g) => { const v = g.vehicles.riding, s = v && v.sim, p = g.player; return { riding: v ? v.spot.id : '', state: p.state, px: p.pos.x, py: p.pos.y, pz: p.pos.z, x: s?.x, y: s?.y, z: s?.z, v: s?.forward, speed: s?.speed, landed: s?.landed, rotor: s?.rotor, clearance: s?.clearance, aground: s?.aground, prompt: g.interact.prompt?.text ?? '', hint: g.interact.hint, programs: g.renderer.info.programs.length, anim: p.anim }; });
  const board = async (id, dx, dz, y) => {
    await run((g, id, dx, dz, y) => { const s = g.vehicles.list.find((o) => o.spot.id === id).sim; g.debugCam = null; g.player.teleport(s.x + dx, s.z + dz, y ?? undefined); g.rig.snap(); }, id, dx, dz, y ?? null);
    await steps(12, false);
    const before = await sim();
    await run((g) => g.input.pressed.add('KeyE'));
    await steps(45);
    return before;
  };
  const leave = async () => { await run((g) => g.input.keys.clear()); await steps(2, false); await run((g) => g.input.pressed.add('KeyE')); await steps(30); return sim(); };

  const info = await run((g) => ({ n: g.vehicles.list.filter((v) => v.model).length, sites: g.vehicles.sites().length }));
  check('six vehicles are in the world', info.n === 6 && info.sites === 6, JSON.stringify(info));

  // ---- car
  let b = await board('car1', 0, 2.2);
  let s = await sim();
  check('E beside the car gets in', b.prompt === '开越野车' && s.riding === 'car1' && s.state === 'ride', `prompt "${b.prompt}" state ${s.state}`);
  await shot('vehicles-car-seated');
  const start = await sim();          // counted from here: other things near the bay finish loading on the first frames
  await keys(['KeyW']); await steps(80);
  s = await sim();
  check('the car drives', s.v > 9, `${(s.v * 3.6).toFixed(0)} km/h after 2.7 s`);
  await keys(['KeyD', 'ShiftLeft']); await steps(40);
  await shot('vehicles-car-driving');
  await keys(['Space'], ['KeyW', 'KeyD', 'ShiftLeft']); await steps(75, false);
  s = await sim();
  check('the handbrake stops it', Math.abs(s.v) < 0.3 && s.prompt === '下车', `v ${s.v.toFixed(2)} prompt "${s.prompt}"`);
  const car = { x: s.x, z: s.z };
  s = await leave();
  check('E gets out beside the car', s.state === 'ground' && s.riding === '' && Math.hypot(s.px - car.x, s.pz - car.z) < 3.2, `state ${s.state}, ${Math.hypot(s.px - car.x, s.pz - car.z).toFixed(2)} m from the car`);

  // ---- helicopter
  b = await board('heli1', 2.3, 0.4, 3);
  s = await sim();
  check('E beside the helicopter gets in', b.prompt === '开直升机' && s.riding === 'heli1', `prompt "${b.prompt}"`);
  await steps(70, false);
  await keys(['Space']); await steps(150);
  s = await sim();
  check('the helicopter lifts off', !s.landed && s.clearance > 15, `clearance ${s.clearance?.toFixed(1)} m`);
  await keys(['KeyW', 'ShiftLeft'], ['Space']); await steps(120);
  s = await sim();
  check('and flies forward', s.v > 25, `${(s.v * 3.6).toFixed(0)} km/h`);
  await shot('vehicles-heli-flying');
  // come back and set down on the pad
  await run((g) => { const v = g.vehicles.riding, s = v.sim; s.x = v.spot.x; s.z = v.spot.z; s.y = 12; s.vx = s.vy = s.vz = 0; g.input.keys.clear(); g.input.keys.add('KeyC'); });
  await steps(120);
  s = await sim();
  check('it lands on the pad', s.landed === true && s.prompt === '下飞机', `landed ${s.landed} y ${s.y?.toFixed(2)} prompt "${s.prompt}"`);
  s = await leave();
  check('E gets out of the helicopter', s.state === 'ground' && s.riding === '', `state ${s.state} y ${s.py.toFixed(2)}`);

  // ---- boat
  b = await board('boat1', 3.4, 0, 1.6);
  s = await sim();
  check('E on the pier boards the boat', b.prompt === '开快艇' && s.riding === 'boat1', `prompt "${b.prompt}" from state ${b.state}`);
  await keys(['KeyW', 'ShiftLeft']); await steps(210);
  s = await sim();
  check('the boat gets on the plane', s.v > 14 && !s.aground, `${(s.v * 1.944).toFixed(0)} knots`);
  await keys(['KeyD']); await steps(45);
  await shot('vehicles-boat-driving');
  await run((g) => { g.input.keys.clear(); g.vehicles.riding.sim.place(247.2, 322, 0); });
  await steps(20, false);
  s = await leave();
  check('E steps off onto the pier', s.state === 'ground' && s.py > 1.2, `state ${s.state} y ${s.py.toFixed(2)}`);

  // ---- running at the beach: stops in the shallows instead of climbing out
  await board('boat2', 0, 3.2);
  await run((g) => { const s = g.vehicles.riding.sim; s.place(14, 262, Math.PI); g.input.keys.add('KeyW'); });
  await steps(240, false);
  s = await sim();
  const depth = await run((g) => { const s = g.vehicles.riding.sim; return g.world.waterAt(s.x, s.z, 0) - g.world.terrainAt(s.x, s.z); });
  check('the boat stays in the water', s.aground === true && depth > 0.4, `depth under the boat ${depth.toFixed(2)} m`);
  await run((g) => { g.input.keys.clear(); g.vehicles.leave(); const v = g.vehicles.list.find((o) => o.spot.id === 'boat2'); g.vehicles.home(v); });
  await steps(10, false);

  const end = await sim();
  check('no shader was compiled during any of it', end.programs === start.programs, `${start.programs} -> ${end.programs} programs`);

  // ---- map
  await run((g) => { g.player.teleport(20, 205); g.atlas.open(); });
  await steps(20);
  await new Promise((r) => setTimeout(r, 900));
  await run((g) => { g.step(1 / 30); });
  await shot('vehicles-map');
  await run((g) => g.atlas.close());
};
