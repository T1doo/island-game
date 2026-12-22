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
    await run(async (g, i) => { const v = g.villas.villas[i]; await g.villas.warm({ x: v.site.x, y: 0, z: v.site.z }); 
      // a stand-in for the player that counts as playing, so that the glass opens
      g.tv.begin = () => { g.tv.player = { setVolume() {}, destroy() {} }; g.tv.playing = true; g.tv.on.v.showThrough(g.tv.on.sc, true); }; }, i);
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
        [...document.querySelectorAll('.tv-row')].find((e) => e.textContent.startsWith('CCTV-13')).click();
        for (let j = 0; j < 30; j++) g.step(1 / 30);
        const b = document.querySelector('.tv-glass').getBoundingClientRect();
        g.renderEnabled = true; g.step(0.001);
        return { near: g.tv.near, live: !!g.tv.live, w: Math.round(b.width), h: Math.round(b.height), x: Math.round(b.x), y: Math.round(b.y), before };
      }, i, k);
      await shot(`tv-set-${names[i][0]}${k}`);
      // back in the room, from an angle: does the see-through part of the canvas lie where the player lies on the page?
      const after = await run((g, i, k) => {
        const v = g.villas.villas[i], sc = v.screens[k], V = sc.at.constructor, W = innerWidth, H = innerHeight;
        g.renderEnabled = false; g.tv.close(); for (let j = 0; j < 25; j++) g.step(1 / 30);
        const eye = v.group.localToWorld(new V(sc.at.x + sc.n.x * 1.7 + sc.n.z * 0.5, sc.at.y + 0.1, sc.at.z + sc.n.z * 1.7 - sc.n.x * 0.5)), to = v.group.localToWorld(sc.at.clone());
        g.debugCam = [eye.x, eye.y, eye.z, to.x, to.y, to.z];
        g.player.character.root.visible = false; g.renderEnabled = true; g.frame = 19; g.step(0.001); g.debugCam = null;
        const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(g.renderer.domElement, 0, 0, W, H);
        const d = x.getImageData(0, 0, W, H).data, hole = [W, H, 0, 0];
        let n = 0;
        for (let q = 0; q < W * H; q++) if (d[q * 4 + 3] < 128) { n++; const a = q % W, b = (q / W) | 0; hole[0] = Math.min(hole[0], a); hole[1] = Math.min(hole[1], b); hole[2] = Math.max(hole[2], a + 1); hole[3] = Math.max(hole[3], b + 1); }
        const r = document.querySelector('.tv-glass').getBoundingClientRect(), page = [r.left, r.top, r.right, r.bottom].map(Math.round);
        const off = Math.max(...page.map((e, j) => Math.abs(e - hole[j]))), state = g.player.state, live = !!g.tv.live;
        g.tv.halt();
        return { state, live, hole, page, off, share: +(n / ((page[2] - page[0]) * (page[3] - page[1]))).toFixed(2) };
      }, i, k);
      const up = r.live && r.near === 1 && Math.abs(r.w / r.h - 16 / 9) < 0.03 && r.x > 0 && r.y >= 0 && r.y + r.h <= 360 && (after.state === r.before || r.before === 'air');          // set down a little high, the player lands meanwhile
      const ok = up && after.live && after.off <= 3 && after.share > 0.6;
      if (!ok) process.exitCode = 1;
      console.log(`${ok ? 'PASS' : 'FAIL'}  ${names[i]} set ${k}`, JSON.stringify(r), JSON.stringify(after));
    }
  }
};
