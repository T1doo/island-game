// What a frame costs at every busy place, and which system it comes from: draw calls and triangles (view / shadow map),
// milliseconds of simulation, milliseconds of JavaScript to submit the frame, objects visited.
// Usage: SIZE=480x270 GAME_URL=… node tools/shots/session.mjs tools/perf/audit.session.mjs "fresh&nosound[&touch]"
//   PLACES="cave,market" limits it; DETAIL=1 lists the models behind the biggest systems.
import { PLACES } from './places.mjs';
export default async ({ run }) => {
  const only = process.env.PLACES?.split(',');
  await run((g) => {
    const names = new Map();
    const note = (o, k) => { if (o?.isObject3D && o !== g.scene && !names.has(o)) names.set(o, k); };
    for (const [k, v] of Object.entries(g)) if (v && typeof v === 'object') { note(v, k); for (const [k2, v2] of Object.entries(v)) note(v2, k2 === 'group' || k2 === 'root' ? k : `${k}.${k2}`); }
    note(g.player.character.root, 'player');
    window.__owner = (o) => { let t = o, found = null; for (; t && t !== g.scene; t = t.parent) if (names.has(t)) { found = names.get(t); } return found ?? 'other'; };
    for (const b of g.vegetation.batches) { b.view.forEach((set, i) => set.meshes.forEach((m) => { m.name = `${b.def.asset}/${i}`; })); b.shadow.forEach((set, i) => set.meshes.forEach((m) => { m.name = `${b.def.asset}/${i}`; })); }
    // the size of the maps changes nothing that is counted here
    const sh = g.sky.sun.shadow; g.applyQuality({ ...g.ladder[g.level], shadowMap: 256 });
  });
  const rows = [], systems = {};

  for (const pl of PLACES) {
    if (only && !only.includes(pl.name)) continue;
    // houses load in the background while one plays: what stands around this place is there before it is counted
    await run(async (g, pl) => {
      g.renderEnabled = false; g.debugCam = pl.cam ?? null;
      if (pl.at) { g.player.teleport(...pl.at); g.rig.yaw = pl.yaw; g.rig.pitch = pl.pitch; g.rig.snap?.(); }
      const end = performance.now() + 60000, waiting = () => (g.villas.villas ?? []).some((v) => !v.ready && Math.hypot(v.site.x - g.player.pos.x, v.site.z - g.player.pos.z) < 300);
      do { g.step(1 / 60); await new Promise((r) => setTimeout(r, 50)); } while (waiting() && performance.now() < end);
      if (waiting()) console.error('[audit] some houses near this place never finished loading');
    }, pl);
    const r = await run((g, pl) => {
      const info = g.renderer.info; info.autoReset = false;
      g.debugCam = pl.cam ?? null;
      if (pl.at) { g.player.teleport(...pl.at); g.rig.yaw = pl.yaw; g.rig.pitch = pl.pitch; g.rig.snap?.(); }
      g.renderEnabled = false;
      for (let i = 0; i < 40; i++) g.step(1 / 60);
      const t0 = performance.now();
      for (let i = 0; i < 60; i++) g.step(1 / 60);
      const sim = (performance.now() - t0) / 60;
      if (pl.at) { g.rig.yaw = pl.yaw; g.rig.pitch = pl.pitch; g.rig.snap?.(); }
      g.renderEnabled = true;
      const p0 = info.programs.length, x0 = info.memory.textures, g0 = info.memory.geometries;
      g.step(1 / 60);
      const cold = `${info.programs.length - p0}/${info.memory.textures - x0}/${info.memory.geometries - g0}`;
      const js = []; for (let i = 0; i < 4; i++) { const t = performance.now(); g.step(1 / 60); js.push(performance.now() - t); }
      js.sort((a, b) => a - b);
      const sm = g.renderer.shadowMap, origS = sm.render, orig = g.renderer.renderBufferDirect; let S = false;
      sm.render = function (...a) { S = true; origS.apply(this, a); S = false; };
      const acc = {}, det = {};
      g.renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
        const c = info.render.calls, t = info.render.triangles;
        orig.call(this, camera, scene, geometry, material, object, group);
        const k = window.__owner(object), a = (acc[k] ??= [0, 0, 0, 0]);
        a[S ? 2 : 0] += info.render.calls - c; a[S ? 3 : 1] += info.render.triangles - t;
        let nm = object.name || geometry.name; for (let p = object.parent; !nm && p && p !== g.scene; p = p.parent) nm = p.name;
        const d = (det[`${k}:${nm || object.material?.name || object.type}`] ??= [0, 0, 0, 0]); d[S ? 2 : 0] += info.render.calls - c; d[S ? 3 : 1] += info.render.triangles - t;
      };
      info.reset(); g.step(1 / 60);
      const calls = info.render.calls, tris = info.render.triangles;
      g.renderer.renderBufferDirect = orig; sm.render = origS; info.autoReset = true;
      let vis = 0; g.scene.traverseVisible(() => vis++);
      return { row: { place: pl.name, calls, Mtris: +(tris / 1e6).toFixed(2), shCalls: Object.values(acc).reduce((n, a) => n + a[2], 0), shMtris: +(Object.values(acc).reduce((n, a) => n + a[3], 0) / 1e6).toFixed(2), simMs: +sim.toFixed(2), jsMs: +js[1].toFixed(1), cold, objects: vis }, acc, det };
    }, pl);
    rows.push(r.row); systems[pl.name] = r;
  }
  console.table(rows);
  for (const [name, r] of Object.entries(systems)) {
    const list = Object.entries(r.acc).sort((a, b) => b[1][0] + b[1][2] + (b[1][1] + b[1][3]) / 5e3 - (a[1][0] + a[1][2] + (a[1][1] + a[1][3]) / 5e3)).slice(0, 9);
    console.log(`${name}: ` + list.map(([k, a]) => `${k} ${a[0]}+${a[2]}c ${((a[1] + a[3]) / 1e3).toFixed(0)}k`).join(' | '));
    if (process.env.DETAIL) for (const [k, a] of Object.entries(r.det).sort((x, y) => y[1][1] + y[1][3] + (y[1][0] + y[1][2]) * 5e3 - (x[1][1] + x[1][3] + (x[1][0] + x[1][2]) * 5e3)).slice(0, 24)) console.log(`     ${k}  ${a[0]}+${a[2]}c  ${((a[1]) / 1e3).toFixed(0)}k+${(a[3] / 1e3).toFixed(0)}k`);
  }
};
