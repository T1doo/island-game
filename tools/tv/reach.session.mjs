// Where the television's prompt shows: walks up to every set, and stands before every seat that looks at one.
// Nothing is drawn, so it is quick.   node tools/shots/session.mjs tools/tv/reach.session.mjs "nosound&freeze&t=10&fresh&nowarm"
export default async ({ run }) => {
  await run(async (g) => { g.renderEnabled = false; await Promise.all(g.villas.villas.map((v) => v.baseJob)); });
  const ids = await run((g) => g.villas.villas.map((v) => (v.data?.tvs?.length ? v.site.id : '')));
  for (let i = 0; i < ids.length; i++) {
    if (!ids[i] || (process.env.ONLY && !process.env.ONLY.split(',').includes(ids[i]))) continue;
    const lines = await run(async (g, i) => {
      const v = g.villas.villas[i], P = g.player, out = [], V = P.pos.constructor;
      await g.villas.warm({ x: v.site.x, y: 0, z: v.site.z });
      const rot = v.site.rot * Math.PI / 2, tv = () => /电视|换台/.test(g.interact.prompt?.text ?? '');
      const put = (x, y, z, yaw) => {          // local
        const p = v.group.localToWorld(new V(x, y, z));
        P.teleport(p.x, p.z); P.pos.y = p.y; P.vel.set(0, 0, 0); P.yaw = yaw + rot;
      };
      v.screens.forEach((sc, k) => {
        const face = Math.atan2(-sc.n.x, -sc.n.z), high = v.site.id === 'c' && k === 0, floor = sc.at.y - (high ? 2.35 : 1.6);          // that one hangs higher
        let near = 9, far = 0, hit = 0, from = null;
        for (const side of [0, -0.35, 0.35]) for (let d = 3; d >= 0.5; d -= 0.1) {
          const at = [sc.at.x + sc.n.x * d + sc.n.z * side, sc.at.z + sc.n.z * d - sc.n.x * side];
          put(at[0], floor + 0.25, at[1], face);
          for (let j = 0; j < 8; j++) g.step(1 / 30);
          P.yaw = face + rot; g.step(1 / 30);
          const l = v.local(P.pos, new V()), o = (l.x - sc.at.x) * sc.n.x + (l.z - sc.at.z) * sc.n.z;
          if (Math.abs(l.y - floor) > 1) continue;
          near = Math.min(near, o);
          if (tv()) { hit++; far = Math.max(far, o); }
        }
        out.push([hit > 0 && far <= 1.55, `${v.site.id} set ${k}: people get within ${near.toFixed(2)} m, prompt at ${hit} places, farthest ${far.toFixed(2)} m`]);
      });
      let bad = 0, n = 0, sit = 0;
      for (const s of v.data.seats) {
        const sc = v.screens.find((c) => Math.abs(c.at.y - s.p[1] - 0.9) < 1.4 && Math.hypot(c.at.x - s.p[0], c.at.z - s.p[2]) < 6);
        if (!sc) continue;
        const face = Math.atan2(sc.at.x - s.p[0], sc.at.z - s.p[2]);
        for (const [d, turn] of [[0.6, 0], [0.6, Math.PI], [1.1, 0]]) {
          put(s.p[0] + Math.sin(face) * d, s.p[1] - 0.2, s.p[2] + Math.cos(face) * d, face + turn);
          for (let j = 0; j < 6; j++) g.step(1 / 30);
          P.yaw = face + turn + rot; g.step(1 / 30);
          const l = v.local(P.pos, new V()), gap = (l.x - sc.at.x) * sc.n.x + (l.z - sc.at.z) * sc.n.z;
          if (gap < 1.2) continue;          // up against the set as well
          n++; if (tv()) { bad++; out.push([false, `${v.site.id} seat ${s.k} at ${s.p}: television offered, ${Math.hypot(l.x - sc.at.x, l.z - sc.at.z).toFixed(2)} m from it`]); }
          else if (/坐|躺|靠/.test(g.interact.prompt?.text ?? '')) sit++;
        }
      }
      out.push([!bad, `${v.site.id}: ${n} places before seats, ${sit} offer the seat, ${bad} the television`]);
      return out;
    }, i);
    for (const [ok, text] of lines) { console.log(ok ? 'PASS' : 'FAIL', text); if (!ok) process.exitCode = 1; }
  }
};
