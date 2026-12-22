// What the light on the morning mist costs (world/sky/Glory.ts), and that nothing is compiled when it appears.
// Usage: GAME_URL=http://localhost:4173/ SIZE=480x270 node tools/shots/session.mjs tools/perf/glory.session.mjs "fresh&nosound"
export default async ({ run }) => {
  let last = -1, same = 0;
  for (let k = 0; k < 40 && same < 6; k++) { const n = await run((g) => { g.renderEnabled = false; g.sky.timeScale = 0; g.sky.time = 7.4; g.player.teleport(-60, 120, 95); for (let i = 0; i < 4; i++) g.step(1 / 30); return g.renderer.info.programs.length; }); same = n === last ? same + 1 : 0; last = n; await new Promise((r) => setTimeout(r, 400)); }
  const out = await run((g) => {
    const res = [], info = g.renderer.info, keys = () => new Set(info.programs.map((p) => p.cacheKey));
    const place = () => { g.player.pos.set(-60, 95, 120); g.player.vel.set(0, 0, 0); };
    const peak = () => { let c = 0, t = 0; info.autoReset = false; g.renderEnabled = true; for (let i = 0; i < 6; i++) { place(); info.reset(); g.step(1 / 60); c = Math.max(c, info.render.calls); t = Math.max(t, info.render.triangles); } g.renderEnabled = false; return [c, t]; };
    const d = g.sky.sunDir; g.rig.yaw = Math.atan2(-d.x, -d.z) + Math.PI + 0.3; g.rig.pitch = 0.15; g.rig.snap();
    g.weather.ask('mist', 1e9); g.weather.settle();
    g.play.store.set('glory.seen', 1); g.play.store.set('glory.day', -1); g.weather.day = 2;      // (not today)
    for (let i = 0; i < 20; i++) { place(); g.step(1 / 30); }
    const a = peak(), before = keys();
    g.play.store.set('glory.day', 2);
    for (let i = 0; i < 90; i++) { place(); g.step(1 / 30); }
    const b = peak(); let fresh = [...keys()].filter((k) => !before.has(k)).length;
    res.push(`${g.glory.power > 0.5 ? 'PASS' : 'FAIL'}  it shows  ${g.glory.power.toFixed(2)}`);
    res.push(`${b[0] - a[0]} more draw calls, ${((b[1] - a[1]) / 1e3).toFixed(0)} k more triangles`);
    for (const v of g.vehicles.list.filter((x) => x.model)) { const was = g.vehicles.riding; g.vehicles.riding = v; g.castGlory(); g.vehicles.riding = was; }
    const bal = g.play.balloon; if (bal) { bal.riding = true; g.castGlory(); bal.riding = false; }
    fresh = [...keys()].filter((k) => !before.has(k)).length;
    res.push(`${fresh ? 'FAIL' : 'PASS'}  nothing compiled, on foot or in anything that carries the player  ${fresh}`);
    const t0 = performance.now(); for (let i = 0; i < 600; i++) g.glory.update(1 / 60, g.player.pos, g.sky.sunDir, g.camera, 1, 1, 0);
    res.push(`script: ${((performance.now() - t0) / 600).toFixed(3)} ms a frame`);
    // gone without mist, and not with the sun high up
    g.weather.ask('clear', 1e9); g.weather.settle(); for (let i = 0; i < 200; i++) { place(); g.step(1 / 30); }
    res.push(`${g.glory.mesh.visible ? 'FAIL' : 'PASS'}  gone when the mist is`);
    return res;
  });
  for (const l of out) console.log(l);
  if (out.some((l) => l.startsWith('FAIL'))) process.exitCode = 1;
};
