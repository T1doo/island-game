// What the weather costs, and that nothing is compiled when it changes.
// Usage: GAME_URL=http://localhost:4173/ SIZE=480x270 node tools/shots/session.mjs tools/perf/weather.session.mjs "fresh&nosound"
export default async ({ run }) => {
  // the villas load behind the game and bring their own shaders: wait until no more come
  await run((g) => { g.renderEnabled = false; g.sky.timeScale = 0; g.sky.time = 14; for (let i = 0; i < 10; i++) g.step(1 / 30); });
  let last = -1, same = 0;
  for (let k = 0; k < 60 && same < 6; k++) { const n = await run((g) => { for (let i = 0; i < 4; i++) g.step(1 / 30); return g.renderer.info.programs.length; }); same = n === last ? same + 1 : 0; last = n; await new Promise((r) => setTimeout(r, 500)); }
  const out = await run((g) => {
    const res = [], info = g.renderer.info, names = () => new Set(info.programs.map((p) => p.cacheKey)), lights = () => { let n = 0; g.scene.traverseVisible((o) => { if (o.isLight) n++; }); return n; };
    const frame = () => { info.autoReset = false; info.reset(); g.renderEnabled = true; g.step(1 / 60); g.renderEnabled = false; return [info.render.calls, info.render.triangles]; };
    const peak = () => { let f = [0, 0]; for (let i = 0; i < 8; i++) { const a = frame(); f = [Math.max(f[0], a[0]), Math.max(f[1], a[1])]; } return f; };
    g.player.teleport(-20, 205); g.rig.yaw = 3.14; g.rig.snap?.();
    g.weather.ask('clear', 1e9); g.weather.settle(); for (let i = 0; i < 30; i++) g.step(1 / 30);
    // (the shadows are not drawn in every frame)
    const lamps = lights(), base = peak(), before = names();
    res.push(`clear: ${base[0]} calls, ${(base[1] / 1e6).toFixed(2)} M triangles, ${before.size} programs, ${lamps} lights`);
    let bad = 0;
    for (const [name, set] of [['cloudy'], ['shower'], ['storm'], ['mist'],
      ['bow', () => { g.sky.time = 16; g.weather.ask('clear', 1e9); g.weather.settle(); g.weather.wet = 1; g.weather.rainbow = 1; }],
      ['glow', () => { g.sky.time = 22; g.weather.plan = { day: 2, spells: [], night: 'glow' }; }],
      ['meteors', () => { g.sky.time = 23; g.weather.plan = { day: 4, spells: [], night: 'meteors' }; for (let i = 0; i < 9; i++) g.skyLights.star({ yaw: 3.14, up: 0.4 }, 1); }]]) {
      if (set) set(); else { g.weather.ask(name, 1e9); g.weather.settle(); }
      for (let i = 0; i < 4; i++) g.step(1 / 30);
      if (name === 'storm') g.skyLights.thunderbolt(g.camera.position, 1200);
      g.roofs.stale = true;
      const f = peak(), now = names(), fresh = [...now].filter((k) => !before.has(k));
      bad += fresh.length + Math.abs(lights() - lamps);
      res.push(`${name}: ${f[0]} calls (${f[0] - base[0]}), ${((f[1] - base[1]) / 1e3).toFixed(0)} k more triangles, ${fresh.length} new programs ${fresh.map((k) => { const p = info.programs.find((p) => p.cacheKey === k); return p.name || p.type + ':' + (k.match(/[a-z]+[\w]*-[\w-]+/) ?? [k.slice(0, 60)])[0]; }).join(',')}`);
    }
    // the map of what keeps the rain out: drawn anew every few seconds, a small part in each frame
    { let calls = 0, tris = 0, parts = 0; const R = g.roofs; R.begin(g.player.pos); while (R.next) { info.reset(); R.go(); parts++; calls = Math.max(calls, info.render.calls); tris = Math.max(tris, info.render.triangles); } res.push(`rain map: ${parts} parts, at most ${calls} calls and ${(tris / 1e3).toFixed(0)} k triangles in a frame`); }
    // however high one flies, the map must say the same about the ground below (it once took all of it for roofed over from 40 m up)
    { const R = g.roofs, p = g.player.pos.clone(), map = (y) => { p.y = y; R.begin(p); while (R.next) R.go(); const t = R.targets[0], n = t.width, a = new Uint16Array(n * n * 4); g.renderer.readRenderTargetPixels(t, 0, 0, n, n, a); return a; };
      const half = (u) => (u >> 15 ? -1 : 1) * ((u >> 10) & 31 ? 2 ** (((u >> 10) & 31) - 15) * (1 + (u & 1023) / 1024) : 2 ** -14 * ((u & 1023) / 1024));
      const low = map(4), high = map(110); let built = 0, off = 0;
      for (let i = 0; i < low.length; i += 4) { if (low[i + 3]) built++; if (!low[i + 3] !== !high[i + 3] || (low[i + 3] && Math.abs(half(low[i]) + 4 - half(high[i]) - 110) > 0.15)) off++; }
      const ok = built > 100 && built < low.length / 4 * 0.8 && off < built * 0.02; bad += ok ? 0 : 1;
      res.push(`rain map from 4 m and from 110 m up: ${built} built spots, ${off} differ${ok ? '' : '  <- WRONG'}`); }
    // script time of the weather's own parts
    g.sky.time = 14; g.weather.ask('storm', 1e9); g.weather.settle();
    const t0 = performance.now(), N = 600;
    for (let i = 0; i < N; i++) { g.weather.update(1 / 60, 14, 0.5); g.skyLights.update(1 / 60, g.weather, g.camera, g.player.pos, g.time, 0); g.rain.update(1 / 60, g.weather, g.camera.position, 0, 0); g.roofs.cover(g.player.pos.x, g.player.pos.y, g.player.pos.z); }
    res.push(`script: ${((performance.now() - t0) / N).toFixed(3)} ms a frame`);
    res.push(bad ? 'FAIL  something was compiled, a light changed or the rain map is wrong' : 'PASS  nothing compiled, no light changed');
    return res;
  });
  for (const l of out) console.log(l);
  if (out.some((l) => l.startsWith('FAIL'))) process.exitCode = 1;
};
