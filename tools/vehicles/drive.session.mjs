// Vehicle checks on the desktop: getting in, driving, flying, getting out, the map, and that nothing compiles shaders in play.
// Usage (dev server running): [PART=car|heli|boat|map] node tools/shots/session.mjs tools/vehicles/drive.session.mjs "nosound&freeze&t=10&fresh"
// Without PART everything runs in one page; the parts do not depend on each other and can run side by side.
const part = (name) => !process.env.PART || process.env.PART === name;
export default async ({ shot, run }) => {
  const check = (name, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); if (!ok) process.exitCode = 1; };
  const keys = (add = [], del = []) => run((g, add, del) => { for (const k of add) g.input.keys.add(k); for (const k of del) g.input.keys.delete(k); }, add, del);
  const steps = (n, render = true) => run((g, n, render) => { g.renderEnabled = false; for (let i = 0; i < n; i++) g.step(1 / 30); g.renderEnabled = true; if (render) { g.step(1 / 30); g.step(1 / 30); } }, n, render);
  const sim = () => run((g) => { const v = g.vehicles.riding, s = v && v.sim, p = g.player; return { riding: v ? v.spot.id : '', state: p.state, px: p.pos.x, py: p.pos.y, pz: p.pos.z, x: s?.x, y: s?.y, z: s?.z, v: s?.forward, speed: s?.speed, landed: s?.landed, rotor: s?.rotor, clearance: s?.clearance, aground: s?.aground, prompt: g.interact.prompt?.text ?? '', hint: g.interact.hint, anim: p.anim }; });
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

  // every shader has to exist before play starts (PMREM: the villas' reflections, made in the background)
  await steps(20);
  // what is loaded on the way (the dishes of a restaurant flown past) is compiled in the background by Game.warm before it is shown: that stops nobody
  await run((g) => {
    const names = () => g.renderer.info.programs.map((p) => p.id), warm = g.warm.bind(g);
    g.quietly = new Set();
    g.warm = (...a) => { const had = new Set(names()), done = warm(...a); for (const id of names()) if (!had.has(id)) g.quietly.add(id); return done; };
  });
  const shaders = () => run((g) => g.renderer.info.programs.filter((p) => !p.name.startsWith('PMREM') && !g.quietly.has(p.id)).map((p) => p.id + ' ' + p.name));
  const light = await run((g) => g.vehicles.list.filter((v) => v.model.far.visible).map((v) => v.spot.id));
  check('distant vehicles use their light mesh, near ones do not', light.includes('heli2') && light.includes('car2') && !light.includes('car1'), light.join(' '));
  let b, s, start = null;

  if (part('car')) {      // ---- car
  b = await board('car1', 0, 2.2);
  s = await sim();
  check('E beside the car gets in', b.prompt === '开越野车' && s.riding === 'car1' && s.state === 'ride', `prompt "${b.prompt}" state ${s.state}`);
  await shot('vehicles-car-seated');
  start = await shaders();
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
  }

  if (part('heli')) {      // ---- helicopter
  b = await board('heli1', 2.3, 0.4, 3);
  s = await sim();
  check('E beside the helicopter gets in', b.prompt === '开直升机' && s.riding === 'heli1', `prompt "${b.prompt}"`);
  start ??= await shaders();
  await steps(70, false);
  await keys(['Space']); await steps(150);
  s = await sim();
  check('the helicopter lifts off', !s.landed && s.clearance > 15, `clearance ${s.clearance?.toFixed(1)} m`);
  await keys(['KeyW', 'ShiftLeft'], ['Space']); await steps(120);
  s = await sim();
  check('and flies forward', s.v > 25, `${(s.v * 3.6).toFixed(0)} km/h`);
  // skim the forest: start low and check that it stays above the leaves
  await run((g) => { const s = g.vehicles.riding.sim; s.x = 0; s.z = 150; s.y = 16; s.yaw = Math.PI; });
  await steps(60, false);
  const low = await run((g) => { const s = g.vehicles.riding.sim; let m = 99; g.renderEnabled = false; for (let i = 0; i < 90; i++) { g.step(1 / 30); m = Math.min(m, s.y - s.canopy.at(s.x, s.z)); } g.renderEnabled = true; g.step(1 / 30); g.step(1 / 30); return m; });
  check('it rises over the tree tops by itself', low > 0, `never closer than ${low.toFixed(1)} m`);
  await shot('vehicles-heli-flying');
  // come back and set down on the pad
  await run((g) => { const v = g.vehicles.riding, s = v.sim; s.x = v.spot.x; s.z = v.spot.z; s.y = 12; s.vx = s.vy = s.vz = 0; g.input.keys.clear(); g.input.keys.add('KeyC'); });
  await steps(120);
  s = await sim();
  check('it lands on the pad', s.landed === true && s.prompt === '下飞机', `landed ${s.landed} y ${s.y?.toFixed(2)} prompt "${s.prompt}"`);
  s = await leave();
  check('E gets out of the helicopter', s.state === 'ground' && s.riding === '', `state ${s.state} y ${s.py.toFixed(2)}`);
  }

  if (part('boat')) {      // ---- boat
  b = await board('boat1', 3.4, 0, 1.6);
  s = await sim();
  check('E on the pier boards the boat', b.prompt === '开快艇' && s.riding === 'boat1', `prompt "${b.prompt}" from state ${b.state}`);
  start ??= await shaders();
  await keys(['KeyW', 'ShiftLeft']); await steps(210);
  s = await sim();
  check('the boat gets on the plane', s.v > 14 && !s.aground, `${(s.v * 1.944).toFixed(0)} knots`);
  await keys(['KeyD']); await steps(45);
  await shot('vehicles-boat-driving');
  // the wake has to be in the picture, not only in the scene: the sea is see-through and must be drawn before it
  const foam = await run((g) => {
    const c = g.renderer.domElement, k = document.createElement('canvas'); k.width = 320; k.height = 180;
    const x = k.getContext('2d', { willReadFrequently: true });
    const wake = g.vehicles.riding.wake.mesh;
    const grab = (on) => { wake.scale.setScalar(on ? 1 : 0); wake.updateMatrixWorld(true); g.step(1e-4); x.drawImage(c, 0, 0, 320, 180); return x.getImageData(0, 0, 320, 180).data; };
    const a = grab(true), b = grab(false); grab(true);
    let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60) n++;
    return n / (320 * 180);
  });
  check('the wake shows on the water', foam > 0.01, `${(foam * 100).toFixed(1)} % of the picture`);
  await run((g) => { g.input.keys.clear(); g.vehicles.riding.sim.place(247.2, 322, 0); });
  await steps(20, false);
  s = await leave();
  check('E steps off onto the pier', s.state === 'ground' && s.py > 1.2, `state ${s.state} y ${s.py.toFixed(2)}`);

  // ---- full speed at the side of the big ship: stops at it, does not go through
  await board('boat2', 0, 3.2);
  const ship = await run((g) => {
    const m = g.sail.boats.ship.matrix, V = g.player.pos.constructor, at = new V(-11, 0, 2).applyMatrix4(m)   /* the open side: the jetty is on the other */, to = new V(0, 0, 2).applyMatrix4(m);
    const deep = g.world.waterAt(at.x, at.z, 0) - g.world.terrainAt(at.x, at.z), s = g.vehicles.riding.sim;
    s.place(at.x, at.z, Math.atan2(to.x - at.x, to.z - at.z)); g.input.keys.add('KeyW'); g.input.keys.add('ShiftLeft');
    let near = 1e9; g.renderEnabled = false;
    for (let i = 0; i < 180; i++) { g.step(1 / 30); near = Math.min(near, Math.abs(new V(s.x, 1.2, s.z).applyMatrix4(g.sail.boats.ship.inverse).x)); }
    g.renderEnabled = true; g.input.keys.clear(); g.vehicles.leave(); g.vehicles.home(g.vehicles.list.find((o) => o.spot.id === 'boat2'));
    return { near, deep };
  });
  check('the boat does not go through the big ship', ship.near > 6 && ship.near < 10 && ship.deep > 1, `closest ${ship.near.toFixed(1)} m from its keel line, water ${ship.deep.toFixed(1)} m`);
  await steps(10, false);

  // ---- running at the beach: stops in the shallows instead of climbing out
  await board('boat2', 0, 3.2);
  await run((g) => { const s = g.vehicles.riding.sim; s.place(14, 262, Math.PI); g.input.keys.add('KeyW'); });
  await steps(240, false);
  s = await sim();
  const depth = await run((g) => { const s = g.vehicles.riding.sim; return g.world.waterAt(s.x, s.z, 0) - g.world.terrainAt(s.x, s.z); });
  check('the boat stays in the water', s.aground === true && depth > 0.4, `depth under the boat ${depth.toFixed(2)} m`);
  await run((g) => { g.input.keys.clear(); g.vehicles.leave(); const v = g.vehicles.list.find((o) => o.spot.id === 'boat2'); g.vehicles.home(v); });
  await steps(10, false);

  }
  if (start) {
    const fresh = (await shaders()).filter((p) => !start.includes(p));
    check('no shader was compiled in the middle of a frame', fresh.length === 0, fresh.join(', '));
  }

  if (part('map')) {      // ---- map
  await run((g) => { g.player.teleport(20, 205); g.atlas.open(); });
  await steps(20);
  await new Promise((r) => setTimeout(r, 900));
  await run((g) => { g.step(1 / 30); });
  await shot('vehicles-map');
  await run((g) => g.atlas.close());
  }
};
