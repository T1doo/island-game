// How long a frame takes to draw, start to finish, at the census viewpoints.
// Under software rendering (no graphics card) the absolute numbers mean little, but the ratio between two builds
// is a fair guide to how much less work a frame has become.  Usage: node tools/shots/session.mjs tools/perf/time.session.mjs "fresh&nosound"
import { VIEWS } from './census.session.mjs';
export default async ({ run }) => {
  const rows = [];
  for (const v of VIEWS) {
    rows.push(await run((g, v, frames) => {
      if (v.pos) { g.player.teleport(v.pos[0], v.pos[1]); g.rig.yaw = v.yaw; g.rig.pitch = v.pitch; g.rig.snap?.(); }
      g.debugCam = v.cam ?? null;
      g.renderEnabled = false;
      for (let i = 0; i < 20; i++) g.step(1 / 60);
      g.renderEnabled = true;
      const gl = g.renderer.getContext(), px = new Uint8Array(4);
      const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      g.step(1 / 60); sync();
      let best = Infinity;
      for (let i = 0; i < frames; i++) { const t0 = performance.now(); g.step(1 / 60); sync(); best = Math.min(best, performance.now() - t0); }
      return { view: v.name, ms: Math.round(best) };
    }, v, Number(process.env.FRAMES || 3)));
  }
  console.table(rows);
  console.log(JSON.stringify(rows));
};
