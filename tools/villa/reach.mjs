// Which floors of villa VID can be walked to from START (villa space: x,y,z), with every door gone: prints the seats, switches
// and door sides nobody can get to, and a map of each storey (one character is half a metre, x from -12.5 to 19.5).
// Usage: VID=e START=-2.4,0,-20 node tools/shots/session.mjs tools/villa/reach.mjs "nohud&freeze&pos=-404,190"   (pos: near the house)
export default async ({ run }) => {
  const VID = process.env.VID, START = process.env.START.split(',').map(Number);
  console.log(await run((g, vid, st) => {
    const v = g.villas.villas.find((q) => q.site.id === vid), S = v.site, fy = S.pad + S.floor, w = g.world, H = 0.25;
    for (const d of v.doors) { if (d.block) d.block.off = true; if (d.leaf) w.leaves.delete(d.leaf); }
    const C = [1, 0, -1, 0][S.rot], N = [0, 1, 0, -1][S.rot], W = (x, z) => [S.x + x * C + z * N, S.z - x * N + z * C];
    const seen = new Map(), key = (i, j, y) => `${i},${j},${Math.round(y / 0.6)}`, q = [[Math.round(st[0] / H), Math.round(st[2] / H), fy + st[1]]];
    let n = 0;
    while (q.length && n < 200000) { const [i, j, y] = q.pop(); n++;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const I = i + a, J = j + b, lx = I * H, lz = J * H; if (Math.abs(lx) > 32 || Math.abs(lz) > 32) continue; const [x, z] = W(lx, lz), gy = w.groundAt(x, z, y + 0.02);
        if (Math.abs(gy - y) > 0.42 || gy < fy - 7.4) continue; if (w.blocked(x, z, 0.24, gy)) continue; if (w.ceilingAt(x, z, 0.2, gy) < gy + 1.6) continue; const k = key(I, J, gy); if (seen.has(k)) continue; seen.set(k, [lx, gy - fy, lz]); q.push([I, J, gy]); } }
    const pts = [...seen.values()], out = [`cells ${pts.length}`];
    const near = (x, y, z, r) => pts.some((p) => Math.abs(p[1] - y) < 0.5 && Math.hypot(p[0] - x, p[2] - z) < r);
    for (const s of v.data.seats) if (!near(s.p[0], s.f ?? 0, s.p[2], s.k === 'lie' ? 1.9 : s.k === 'lounge' ? 1.5 : 1.25)) out.push(`seat ${s.k} ${s.label ?? ''} ${s.p.map((q) => q.toFixed(2))} floor ${s.f}`);
    for (const s of v.data.switches ?? []) if (!pts.some((p) => Math.abs(p[1] + 1.2 - s.p[1]) < 0.7 && Math.hypot(p[0] - s.p[0], p[2] - s.p[2]) < 0.9)) out.push(`switch ${s.p.map((q) => q.toFixed(2))}`);
    for (const d of v.doors) for (const s of [-1, 1]) { const t = d.through; const lx = t[0] * C - t[1] * N, lz = t[0] * N + t[1] * C; if (!near(d.data.at[0] + lx * s * 0.8, d.data.y, d.data.at[1] + lz * s * 0.8, 0.45)) out.push(`door ${d.data.label} ${d.data.at.map((q) => q.toFixed(2))} y ${d.data.y} side ${s}`); }
    for (const Y of [-7.2, -3.6, 0, 3.6, 7.2]) { const L = pts.filter((p) => Math.abs(p[1] - Y) < 0.25); out.push(`--- ${Y}: ${(L.length * H * H).toFixed(0)} m2`); if (Y !== 0 && !L.length) continue; const s = new Set(L.map((p) => `${Math.round(p[0] / 0.5)},${Math.round(p[2] / 0.5)}`)); for (let z = -13; z <= 20.5; z += 0.5) { let r = z.toFixed(1).padStart(6) + ' '; let any = false; for (let x = -12.5; x <= 19.5; x += 0.5) { const o = s.has(`${Math.round(x / 0.5)},${Math.round(z / 0.5)}`); any ||= o; r += o ? '.' : '#'; } if (any) out.push(r); } }
    return out.join('\n'); }, VID, START));
};
