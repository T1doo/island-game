// A whole person whenever they are seen from outside: starts one activity after another in both views, opens the character page of
// the handbook in the middle of it and closes it again, and looks at every frame on the way. The head may be missing only while
// the camera is at the eyes, and has to be missing there.
// node tools/shots/session.mjs tools/firstperson/head.session.mjs "fresh&nosound&nowarm&nohud&t=10"      ONLY=pool,car for a few; SIZE=320x180 is enough
// SHOTS=1 also saves a picture of each with the handbook open (shots/head-*.png)
// (places that get rebuilt now and then are looked up in the running game: see `find`)
const PLACES = {
  walk: [-371.6, -197.9], talk: [6.1, 190.8, '聊聊'], bench: [-371.6, -197.9, '长凳'], bed: [-69.2, 166.4, '躺'], scope: [-369.7, -191.9, '望远镜'], gomoku: [-98.9, -121.7, '五子棋'],
  car: [534.7, 84.6, '越野车'], helicopter: [36.1, 214.3, '直升机'], swing: [524.1, 55.3, '秋千'], slide: [-212.8, -113.2, '滑道'], swim: [-40, 330],
};
export default async ({ page, run, shot }) => {
  const only = process.env.ONLY?.split(',');
  await run((g) => {
    window.watch = { bad: 0, worst: '' };
    window.sim = (s, dt = 1 / 30) => {
      g.renderEnabled = false;
      const c = g.player.character, V = g.player.pos.clone();
      for (let i = Math.round(s / dt); i > 0; i--) {
        g.step(dt);
        c.neck(V); V.y += 0.12;
        const d = V.distanceTo(g.camera.position), shown = c.root.visible;
        if (shown && (c.headless ? d > 0.95 : g.first.on && d < 0.2)) { watch.bad++; watch.worst = `${c.headless ? 'no head' : 'head in the way'} at ${d.toFixed(2)} m`; }
      }
      g.renderEnabled = true;
    };
    g.settings.set('autoClimb', true);
  });
  Object.assign(PLACES, await run((g) => {
    const rest = (word) => g.sites.rests.find((r) => r.text.includes(word)), at = (o, word, dx = 0) => o && [o.x + dx, o.z, word, o.y];
    const found = { bench: at(rest('石凳'), '石凳'), bed: at(rest('小床'), '小床'), scope: at(g.places.scopes[0], '望远镜', 0.6), swing: at(g.play.swings.swings[0], '秋千'), gomoku: at(g.play.gomoku.spots[0], '五子棋', 0.9) };
    return Object.fromEntries(Object.entries(found).filter(([, v]) => v));
  }));
  const names = [...Object.keys(PLACES), 'pool', 'foos', 'darts', 'cartwheel', 'jetpack'].filter((n) => !only || only.includes(n)), bad = [];
  for (const name of names) for (const view of ['first', 'third']) {
    if (/pool|foos|darts/.test(name)) {      // they come with their building
      const homes = await run((g) => g.villas.villas.map((v) => [v.site.x, v.site.z]));
      for (let i = 0; i < 80 && !(await run((g, n) => g.parlour.games.some((x) => x.ride === n), name)); i++) {
        await run((g, h) => { g.player.state = 'ground'; g.player.teleport(h[0], h[1] + 8); sim(0.3); }, homes[(i >> 3) % homes.length]);
        await new Promise((r) => setTimeout(r, 300));
      }
    }
    const got = await run((g, name, view, at) => {
      const p = g.player; watch.bad = 0; watch.worst = '';
      g.settings.set('view', view);
      if (at) {
        const to = (x, z) => { p.teleport(x, z); if (at[3] !== undefined) p.pos.y = Math.max(p.pos.y, at[3]) + 0.05; };
        to(at[0], at[1]); sim(1.2);
        if (at[2]) for (let k = 0; k < 14 && !g.interact.prompt?.text?.includes(at[2]); k++) { to(at[0] + Math.sin(k * 2.4) * 0.13 * k, at[1] + Math.cos(k * 2.4) * 0.13 * k); sim(0.3); }
        if (at[2]) { if (!g.interact.prompt?.text?.includes(at[2])) return `no prompt "${at[2]}", but ${g.interact.prompt?.text}`; g.input.tap('KeyE'); }
      } else if (name === 'cartwheel') { p.teleport(-371.6, -197.9); sim(0.8); p.gesture('e_cartwheel', 1.2); sim(0.35); }
      else if (name === 'jetpack') { p.teleport(-40, 215); sim(0.5); p.startFlying(); }
      else {
        const it = g.parlour.games.find((x) => x.ride === name);
        if (!it) return 'not found';
        for (let k = 0; k < 16 && !it.offer(p.pos); k++) { const r = 1.2 + 0.35 * (k >> 3 ? 1 : 0) + (name === 'pool' ? 0.6 : 0); p.state = 'ground'; p.teleport(it.centre.x + Math.sin(k * 0.785) * r, it.centre.z + Math.cos(k * 0.785) * r); p.pos.y = g.world.groundAt(p.pos.x, p.pos.z, it.centre.y - 0.3); p.vel.set(0, 0, 0); sim(0.3); }
        g.parlour.start(it);
        if (!g.parlour.busy) return 'did not start';
      }
      sim(name === 'cartwheel' ? 0.03 : 2.2);
      return { was: g.player.character.headless, state: `${p.state} ${p.anim}` };
    }, name, view, PLACES[name]);
    if (typeof got === 'string') { bad.push(name); console.log('FAIL ', name, view, got); continue; }
    const open = await run((g) => { g.menu.open('character'); sim(0.8); const c = g.player.character; return { headless: c.headless, whole: !c.avatar.headless && c.root.visible, portrait: g.portrait }; });
    if (process.env.SHOTS) { await run((g) => { g.step(1 / 60); }); await shot(`head-${name}-${view}`); }
    const after = await run((g) => {
      g.menu.close(); sim(1.2);
      const now = g.player.character.headless, w = { ...watch };
      const spoke = g.talk.isOpen;
      if (spoke) g.talk.end(true); else g.input.tap('KeyE');
      if (g.parlour.on) g.parlour.stop();
      if (g.vehicles.riding) g.vehicles.leave?.();
      g.input.setKey('KeyW', true); sim(0.4); g.input.setKey('KeyW', false); g.player.stopFlying(); g.player.endPose(); sim(1.5);
      return { now, ...w, bad: watch.bad, worst: watch.worst || w.worst, left: g.player.state };
    });
    const ok = open.whole && open.portrait && !after.bad && (view === 'first' || !got.was || /pool|foos|darts/.test(name));
    if (!ok) bad.push(name);
    console.log(ok ? 'PASS ' : 'FAIL ', name, view, got.state, JSON.stringify({ was: got.was, ...open, now: after.now, frames: after.bad, worst: after.worst, left: after.left }));
  }
  console.log(bad.length ? `${bad.length} FAILED: ${[...new Set(bad)].join(' ')}` : 'all passed');
  if (bad.length) process.exitCode = 1;
};
