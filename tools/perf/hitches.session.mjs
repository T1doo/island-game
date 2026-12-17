// Frames that take much longer than their neighbours, and anything compiled or uploaded during play.
// Walks a loop through several places with drawing on and reports the JavaScript time of the slow frames.
// Usage: node tools/shots/session.mjs tools/perf/hitches.session.mjs "fresh&nosound"
const STOPS = [[-250, 150], [-60, -40], [-170, 215], [120, -110], [57, 207], [-300, 60]];
export default async ({ run }) => {
  const rows = [];
  for (const [x, z] of STOPS) {
    rows.push(await run((g, x, z) => {
      const info = g.renderer.info;
      g.player.teleport(x, z); g.rig.snap?.();
      const before = { programs: info.programs.length, textures: info.memory.textures, geometries: info.memory.geometries };
      const slow = []; let total = 0;
      g.input.keys.add('KeyW');
      for (let i = 0; i < 90; i++) {
        g.rig.yaw += 0.035;
        g.renderEnabled = i % 3 === 0;           // software drawing is slow: every third frame is enough to catch uploads
        const t0 = performance.now(); g.step(1 / 60); const ms = performance.now() - t0;
        total += ms; if (ms > 30) slow.push(`${i}:${Math.round(ms)}`);
      }
      g.input.keys.delete('KeyW'); g.renderEnabled = true;
      return { at: `${x},${z}`, avgMs: +(total / 90).toFixed(1), slow: slow.join(' '), programs: info.programs.length - before.programs, textures: info.memory.textures - before.textures, geometries: info.memory.geometries - before.geometries };
    }, x, z));
  }
  console.table(rows);
};
