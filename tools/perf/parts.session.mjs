// What each part of a frame costs: draws the same view with one thing switched off at a time.
// Software rendering only gives ratios, but they show where the pixels' work goes.
// Usage: node tools/shots/session.mjs tools/perf/parts.session.mjs "fresh&nosound&pos=-60,-40&yaw=1.2&pitch=0.15"
export default async ({ run }) => {
  await run((g) => {
    g.renderEnabled = false; for (let i = 0; i < 20; i++) g.step(1 / 60); g.renderEnabled = true;
    window.__time = () => {
      const gl = g.renderer.getContext(), px = new Uint8Array(4);
      const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      g.step(1 / 60); sync();
      const t0 = performance.now(); g.step(1 / 60); sync();
      return Math.round(performance.now() - t0);
    };
  });
  const variants = {
    all: [() => {}, () => {}],
    'no shadow pass': [(g) => { g.renderer.shadowMap.autoUpdate = false; }, (g) => { g.renderer.shadowMap.autoUpdate = true; }],
    'no bloom': [(g) => { g.post.bloom.enabled = false; }, (g) => { g.post.bloom.enabled = true; }],
    'no grass': [(g) => { g.scene.remove(g.grass.mesh); }, (g) => { g.scene.add(g.grass.mesh); }],
    'no plants': [(g) => { g.scene.remove(g.vegetation.group); }, (g) => { g.scene.add(g.vegetation.group); }],
    'no terrain': [(g) => { g.scene.remove(g.terrain.group); }, (g) => { g.scene.add(g.terrain.group); }],
    'no ocean, sky': [(g) => { g.scene.remove(g.ocean.mesh); g.sky.dome.visible = false; }, (g) => { g.scene.add(g.ocean.mesh); g.sky.dome.visible = true; }],
    'half resolution': [(g) => { g.pixelRatio = 0.5; g.resize(); }, (g) => { g.pixelRatio = 1; g.resize(); }],
    'no point lights': [(g) => { g.scene.traverse((o) => { if (o.isPointLight) o.visible = false; }); }, (g) => { g.scene.traverse((o) => { if (o.isPointLight) o.visible = true; }); }],
  };
  const only = process.env.ONLY?.split(',');
  const rows = [];
  for (const [name, [on, off]] of Object.entries(variants)) {
    if (only && !only.includes(name) && name !== 'all') continue;
    await run(on);
    const ms = await run(() => window.__time());
    await run(off);
    rows.push({ variant: name, ms, saved: rows.length ? rows[0].ms - ms : 0 });
    console.log(name, ms);
  }
  console.table(rows);
};
