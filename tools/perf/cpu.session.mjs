// CPU cost of the simulation alone (drawing off), and of a frame's JavaScript with drawing on.
// Usage: node tools/shots/session.mjs tools/perf/cpu.session.mjs "fresh&nosound"
export default async ({ run, page }) => {
  const client = await page.target().createCDPSession();
  await client.send('Profiler.enable');
  await client.send('Profiler.setSamplingInterval', { interval: 200 });
  const measure = async (label, render, frames, walk) => {
    await client.send('Profiler.start');
    const ms = await run((g, render, frames, walk) => {
      g.renderEnabled = render;
      if (walk) g.input.keys.add('KeyW');
      const t0 = performance.now();
      for (let i = 0; i < frames; i++) { g.rig.yaw += 0.01; g.step(1 / 60); }
      const t = (performance.now() - t0) / frames;
      g.input.keys.delete('KeyW');
      return t;
    }, render, frames, walk);
    const { profile } = await client.send('Profiler.stop');
    const self = new Map();
    const dt = profile.timeDeltas, total = dt.reduce((a, b) => a + b, 0);
    const byId = new Map(profile.nodes.map((n) => [n.id, n]));
    profile.samples.forEach((id, i) => {
      const n = byId.get(id), f = n.callFrame;
      const key = `${f.functionName || '(anon)'} ${f.url.split('/').slice(-2).join('/').split('?')[0]}:${f.lineNumber}`;
      self.set(key, (self.get(key) ?? 0) + dt[i]);
    });
    console.log(`\n== ${label}: ${ms.toFixed(2)} ms per frame`);
    [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 22).forEach(([k, v]) => console.log(`${(v / total * 100).toFixed(1).padStart(5)}%  ${(v / 1000 / frames).toFixed(3)} ms  ${k}`));
  };
  await measure('simulation only, walking', false, 600, true);
  await measure('with drawing (JS side), walking', true, 40, true);
};
