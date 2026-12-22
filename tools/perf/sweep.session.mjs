// Looks round in eight directions at many places and reports the worst: draw calls and triangles of a whole frame.
// The audit looks one way at each place; this finds the directions nobody thought of.
// Usage: SIZE=480x270 GAME_URL=… [PART=1/4] [PLACES="tea station,market"] node tools/shots/session.mjs tools/perf/sweep.session.mjs "fresh&nosound"
// PART runs every fourth place, so that several can share the work (two browsers at once at most).
import { PLACES } from './places.mjs';
export default async ({ run }) => {
  const only = process.env.PLACES?.split(','), [k, n] = (process.env.PART ?? '1/1').split('/').map(Number), rows = [];
  await run((g) => { g.applyQuality({ ...g.ladder[g.level], shadowMap: 256 }); g.renderer.info.autoReset = false; });
  for (const pl of PLACES.filter((p) => p.at && (only ? only.includes(p.name) : true)).filter((_, i) => i % n === k - 1)) {
    rows.push(await run(async (g, pl) => {
      const info = g.renderer.info, V = g.villas.villas ?? [];
      g.renderEnabled = false; g.debugCam = null; g.player.teleport(...pl.at); g.rig.snap?.();
      const end = performance.now() + 60000, waiting = () => V.some((v) => !v.ready && Math.hypot(v.site.x - pl.at[0], v.site.z - pl.at[1]) < 300);
      do { g.step(1 / 60); await new Promise((r) => setTimeout(r, 40)); } while (waiting() && performance.now() < end);
      for (let i = 0; i < 30; i++) g.step(1 / 60);
      const seen = [];
      for (let i = 0; i < 8; i++) {
        g.rig.yaw = i * Math.PI / 4; g.rig.pitch = 0.1; g.rig.snap?.(); g.renderEnabled = false; g.step(1 / 60);
        g.rig.yaw = i * Math.PI / 4; g.rig.pitch = 0.1; g.rig.snap?.(); g.renderEnabled = true;
        info.reset(); g.step(1 / 60);
        seen.push({ yaw: +(i * Math.PI / 4).toFixed(2), calls: info.render.calls, tris: info.render.triangles / 1e6 });
      }
      g.renderEnabled = false;
      const c = seen.reduce((a, b) => (b.calls > a.calls ? b : a)), t = seen.reduce((a, b) => (b.tris > a.tris ? b : a));
      return { place: pl.name, calls: c.calls, 'at yaw': c.yaw, Mtris: +t.tris.toFixed(2), 'at yaw ': t.yaw, over: `${c.calls > 750 ? 'CALLS ' : ''}${t.tris > 7 ? 'TRIANGLES' : ''}` };
    }, pl));
  }
  console.table(rows.sort((a, b) => b.calls - a.calls));
};
