// Stands the camera in front of every television on the island, without going online, and also watches from a seat.
// Slow (it draws every room); ONLY=c,rest limits it to those buildings.
// node tools/shots/session.mjs tools/tv/sets.session.mjs "nosound&freeze&t=10&fresh&nowarm"      Shots: shots/tv-set-*.png
export default async ({ page, run, shot }) => {
  await page.setViewport({ width: 640, height: 360, deviceScaleFactor: 1 });          // drawing in software is slow
  await run(async (g) => { await Promise.all(g.villas.villas.map((v) => v.baseJob)); });
  const names = await run((g) => g.villas.villas.map((v) => `${v.site.id}:${v.data?.tvs?.length ?? 0}`));
  console.log(names.join(' '));
  for (let i = 0; i < names.length; i++) {
    const n = +names[i].split(':')[1];
    if (!n || (process.env.ONLY && !process.env.ONLY.split(',').includes(names[i].split(':')[0]))) continue;
    await run(async (g, i) => { const v = g.villas.villas[i]; await g.villas.warm({ x: v.site.x, y: 0, z: v.site.z }); g.tv.begin = () => {}; }, i);
    for (let k = 0; k < n; k++) {
      const r = await run((g, i, k) => {
        const v = g.villas.villas[i], sc = v.screens[k], p = sc.at.clone().addScaledVector(sc.n, 1.8);
        v.group.localToWorld(p);
        g.player.teleport(p.x, p.z); g.player.pos.y = p.y - 1.5; g.rig.snap();
        g.renderEnabled = false;
        for (let j = 0; j < 4; j++) g.step(1 / 30);
        if (k === 0) g.player.startPose('chair', { x: p.x, y: g.player.pos.y, z: p.z, yaw: 0 });
        g.step(1 / 30);
        const before = g.player.state;
        g.villas.onTv(v, sc);
        [...document.querySelectorAll('.tv-row')].find((e) => e.textContent.startsWith('CGTN')).click();
        for (let j = 0; j < 30; j++) g.step(1 / 30);
        const b = document.querySelector('.tv-glass').getBoundingClientRect();
        g.renderEnabled = true; g.step(0.001);
        return { near: g.tv.near, live: !!g.tv.live, w: Math.round(b.width), h: Math.round(b.height), x: Math.round(b.x), y: Math.round(b.y), before };
      }, i, k);
      await shot(`tv-set-${names[i][0]}${k}`);
      const after = await run((g) => { g.tv.close(); for (let j = 0; j < 25; j++) g.step(1 / 30); return g.player.state; });
      const ok = r.live && r.near === 1 && Math.abs(r.w / r.h - 16 / 9) < 0.03 && r.x > 0 && r.y >= 0 && r.y + r.h <= 360 && (after === r.before || r.before === 'air');          // set down a little high, the player lands meanwhile
      if (!ok) process.exitCode = 1;
      console.log(`${ok ? 'PASS' : 'FAIL'}  ${names[i]} set ${k}`, JSON.stringify(r), after);
    }
  }
};
