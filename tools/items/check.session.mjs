// Every food and item in the real game: uses each one, takes a picture, and counts shader programs made during play (should be 0).
// Usage: node tools/shots/session.mjs tools/items/check.session.mjs "fresh&nosound&freeze&give&t=15"      ONLY=eat,fish picks some, TAG names the pictures
const ONLY = (process.env.ONLY || 'eat,fish,air,climb,bag').split(','), TAG = process.env.TAG || 'items';
export default async ({ page, shot, run }) => {
  await page.setViewport({ width: 960, height: 600, deviceScaleFactor: 1 });
  const [base, X, Z] = await run((g) => [g.renderer.info.programs.length, g.player.pos.x, g.player.pos.z]);          // the beach where the game starts
  let last = base;
  /** steps `s` seconds unseen, then draws from `d` metres away, `yaw` round the player from the front, looking at height `h` */
  const see = async (name, s, d, h = 1.2, yaw = 0.5, up = 0.25) => {
    const r = await run((g, s, d, h, yaw, up) => {
      g.renderEnabled = false; for (let t = 0; t < s; t += 1 / 30) g.step(1 / 30);
      const p = g.player.pos, a = g.player.yaw + yaw; g.debugCam = [p.x + Math.sin(a) * d, p.y + h + up, p.z + Math.cos(a) * d, p.x, p.y + h, p.z];
      g.renderEnabled = true; g.step(1 / 60); g.step(1 / 60); g.debugCam = null;
      return { state: g.player.state, anim: g.player.anim, programs: g.renderer.info.programs.length, calls: g.renderer.info.render.calls };
    }, s, d, h, yaw, up);
    console.log(name.padEnd(12), JSON.stringify(r), r.programs > last ? `NEW PROGRAMS ${r.programs - last}` : ''); last = r.programs; await shot(`${TAG}-${name}`);
  };
  const key = (k, down) => run((g, k, down) => { if (down === null) g.input.tap(k); else g.input.setKey(k, down); }, k, down ?? null);
  const go = (x, z, y) => run((g, x, z, y) => { g.player.teleport(x, z, y ?? undefined); g.rig.snap?.(); }, x, z, y ?? null);
  if (ONLY.includes('eat')) {
    await go(X, Z);
    for (const [what, t] of [['banana', 1.9], ['coconut', 3.6], ['juice', 1.4], ['skewer', 1.4]]) {
      console.log(what, await run((g, w) => g.snacks.eat(w), what)); await see(what, t, 1.5, 1.25, 0.35, 0.1); await run((g) => { g.renderEnabled = false; for (let i = 0; i < 400; i++) g.step(1 / 30); });
    }
  }
  if (ONLY.includes('fish')) {
    await run((g) => { const s = g.play.fishing.spots[0]; g.player.teleport(s.x, s.z, s.y); g.rig.snap?.(); });
    await see('stand', 0.3, 3, 0.6, 0.6, 0.8); await key('KeyE'); await see('cast', 3, 3.4, 1.2, 0.9);
    for (let k = 0; k < 3; k++) {          // strikes at every bite and holds up what comes out
      const what = await run((g) => {
        const f = g.play.fishing; g.renderEnabled = false;
        const until = (ok) => { for (let i = 0; i < 1500 && !ok(); i++) { if (f.phase === 'bite') f.wantStrike = true; g.step(1 / 30); } };
        until(() => f.phase !== 'show'); until(() => f.phase === 'show' && f.t > 0.9); g.renderEnabled = true; return f.caught?.text;
      }); console.log(what); await see('catch-' + k, 0.3, 2, 1.25, 0.45, 0.1);
    }
  }
  if (ONLY.includes('air')) {
    await go(0, 0, 160); await run((g) => { g.input.setKey('KeyW', false); }); await see('drop', 0.4, 3); await key('KeyG'); await see('glide', 2.5, 7.5, 3, 0.7, -1.5); await see('glide-back', 0.4, 2.2, 1.0, 2.7, 0.4);
    await key('KeyG'); await see('fold', 0.5, 4); await key('KeyJ'); await see('jet', 1.5, 2.4, 1.1, 2.5, 0.3); await key('KeyJ');
  }
  if (ONLY.includes('climb')) {
    await go(X, Z); await key('Digit3'); await see('gun', 1, 2, 1.2, 0.6, 0.1);
    for (const w of [['hatPirate', 'shades', 'necklace'], ['crown', 'flower', 'lei']]) { await run((g, w) => { for (const i of w) g.inventory.wear(i, true); }, w); await see('wear-' + w[0], 0.6, 1.4, 1.5, 0.4, 0.05); }
  }
  if (ONLY.includes('bag')) {
    const chest = await run((g) => { const c = g.chests.list?.[0] ?? null; return c && { x: c.x, z: c.z }; }); 
    if (chest) { await run((g, c) => { const p = g.player; p.teleport(c.x + 0.2, c.z + 1.3); p.yaw = Math.PI; g.rig.snap?.(); }, chest); await see('chest-shut', 0.3, 2.2, 0.4, Math.PI - 0.5, 0.9); await key('KeyE'); await see('chest', 1.6, 2.2, 0.4, Math.PI - 0.5, 0.9); }
    await run((g) => { g.renderEnabled = true; g.step(1 / 60); g.menu.open?.('bag'); }); await new Promise((r) => setTimeout(r, 1200)); await shot(`${TAG}-bag`);
  }
  console.log(`programs ${base} at the start, ${last} at the end`);
};
