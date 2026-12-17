// What one frame costs at a set of viewpoints: draw calls, triangles (shadow pass and scene), shader programs, textures.
// Usage (dev server running): node tools/shots/session.mjs tools/perf/census.session.mjs "fresh&nosound"
// These numbers do not depend on the graphics card, so they compare builds even under software rendering.
export const VIEWS = [
  { name: 'spawn', q: null },
  { name: 'beach-inland', pos: [-250, 150], yaw: 0.6, pitch: 0.1 },
  { name: 'jungle', pos: [-60, -40], yaw: 1.2, pitch: 0.15 },
  { name: 'village', pos: [-170, 215], yaw: 2.4, pitch: 0.2 },
  { name: 'summit', pos: [120, -110], yaw: 3.6, pitch: 0.35 },
  { name: 'sky', cam: [-420, 160, 420, 0, 30, 0] },
];
export default async ({ run, shot }) => {
  const views = await run((g, VIEWS) => {
    const lm = g.world.meta.landmarks;
    return VIEWS.map((v) => v);
  }, VIEWS);
  const rows = [];
  for (const v of views) {
    const r = await run((g, v) => {
      const info = g.renderer.info;
      info.autoReset = false;
      if (v.pos) { g.player.teleport(v.pos[0], v.pos[1]); g.rig.yaw = v.yaw; g.rig.pitch = v.pitch; g.rig.snap?.(); }
      g.debugCam = v.cam ?? null;
      g.renderEnabled = false;
      for (let i = 0; i < 20; i++) g.step(1 / 60);
      g.renderEnabled = true;
      const sm = g.renderer.shadowMap, orig = sm.render;
      let shadowCalls = 0, shadowTris = 0;
      sm.render = function (...a) { const c = info.render.calls, t = info.render.triangles; orig.apply(this, a); shadowCalls += info.render.calls - c; shadowTris += info.render.triangles - t; };
      g.step(1 / 60);          // settle (uploads, compiles)
      shadowCalls = 0; shadowTris = 0;
      info.reset();
      const t0 = performance.now();
      g.step(1 / 60);
      const ms = performance.now() - t0;
      sm.render = orig;
      const out = {
        view: v.name, calls: info.render.calls, tris: info.render.triangles, shadowCalls, shadowTris,
        programs: info.programs.length, textures: info.memory.textures, geometries: info.memory.geometries, jsMs: +ms.toFixed(1),
      };
      info.autoReset = true;
      return out;
    }, v);
    rows.push(r);
    if (process.env.SHOTS) await shot(`${process.env.SHOTS}-${v.name}`);
  }
  console.table(rows);
  console.log(JSON.stringify(rows));
};
