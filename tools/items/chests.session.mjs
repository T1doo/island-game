// What cuts into the treasure chests? Run it after scenery, paving or a building was changed near one.
// For each chest: every triangle of the scene inside its body or its opened lid, how its corners stand on the ground (minus = dug in),
// whether there is room to stand in front of it, and two pictures, shots/tmp-ch-<id>-o.png (open) and -c.png (closed, from behind).
// Usage: PART=0/3 node tools/shots/session.mjs tools/items/chests.session.mjs "fresh&nosound&nowarm"      (every third chest; three at a time take about six minutes)
//        ONLY=hex,summit node ...                                                                          (only these)
// "hits": number of triangles, then the part of the chest they reach (x, y, z from, x, y, z to; the chest is 1.2 wide, lid at the back, -z).
// Good: no hits, or only a few below y 0.1 (the ground itself). Grass is not counted.
// the game frees the numbers of its models once they are on the graphics card; here they are needed
export async function prepare(page) {
  const cdp = await page.createCDPSession(); await cdp.send('Fetch.enable', { patterns: [{ urlPattern: '*/src/render/lost.ts*', requestStage: 'Response' }] });
  cdp.on('Fetch.requestPaused', async (e) => {
    const { body, base64Encoded } = await cdp.send('Fetch.getResponseBody', { requestId: e.requestId }), text = base64Encoded ? Buffer.from(body, 'base64').toString() : body;
    await cdp.send('Fetch.fulfillRequest', { requestId: e.requestId, responseCode: 200, responseHeaders: [{ name: 'content-type', value: 'text/javascript' }], body: Buffer.from(text.replace('this.array = this.array.slice(0, 0)', '0')).toString('base64') });
  });
}
export default async ({ page, shot, run }) => {
  await page.setViewport({ width: 640, height: 420, deviceScaleFactor: 1 }); await page.addStyleTag({ content: '#hud,.hint,#ui{display:none!important}' });
  const [k, n] = (process.env.PART || '0/1').split('/').map(Number), only = process.env.ONLY?.split(',');
  await run((g) => {
    g.lightUp?.();
    window.sim = (s) => { g.renderEnabled = false; for (let i = 0; i < s * 20; i++) { g.sky.time = 11; g.step(1 / 20); } g.renderEnabled = true; };
    const V = (g.player.pos).constructor;
    window.audit = (c) => {
      const root = c.root; root.updateWorldMatrix(true, true);
      const inv = root.matrixWorld.clone().invert(), out = {};
      const own = new Set(); g.chests.group.traverse((o) => own.add(o));
      const P = g.player.character.group ?? g.player.character.root; const skip = new Set(); P?.traverse?.((o) => skip.add(o)); g.fauna.group?.traverse((o) => skip.add(o));
      // body, and the lid as it stands open: boxes in the chest's own metres
      const boxes = { body: [-0.60, 0.05, -0.36, 0.60, 0.62, 0.36], lid: [-0.60, 0.42, -0.72, 0.60, 1.05, -0.24] };
      const M = inv.clone(), a = new V(), b = new V(), d = new V();
      const clip = (poly, B) => { for (let ax = 0; ax < 3; ax++) for (const s of [0, 1]) { const lim = B[ax + s * 3], q = []; for (let i = 0; i < poly.length; i++) { const A = poly[i], C = poly[(i + 1) % poly.length], da = s ? lim - A[ax] : A[ax] - lim, dc = s ? lim - C[ax] : C[ax] - lim; if (da >= 0) q.push(A); if (da * dc < 0) { const t = da / (da - dc); q.push([0, 1, 2].map((e) => A[e] + (C[e] - A[e]) * t)); } } poly = q; if (!poly.length) return poly; } return poly; };
      const geo = (o, G, mat, start, count, vs, label) => {
        const pos = G.attributes.position, ix = G.index; if (!pos) return;
        const e = M.multiplyMatrices(inv, mat).elements, tx = (i, r) => { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); return [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]]; };
        for (let i = start; i + 2 < start + count; i += 3) {
          const t = [0, 1, 2].map((j) => tx(ix ? ix.getX(i + j) + 0 : i + j));
          for (const [nm, B] of Object.entries(boxes)) {
            let no = false; for (let ax = 0; ax < 3 && !no; ax++) if (Math.max(t[0][ax], t[1][ax], t[2][ax]) < B[ax] || Math.min(t[0][ax], t[1][ax], t[2][ax]) > B[ax + 3]) no = true; if (no) continue;
            const p = clip(t, B); if (!p.length) continue;
            const r = (out[`${nm} ${label}`] ??= [0, 9, 9, 9, -9, -9, -9]); r[0]++; for (const q of p) for (let ax = 0; ax < 3; ax++) { r[1 + ax] = Math.min(r[1 + ax], q[ax]); r[4 + ax] = Math.max(r[4 + ax], q[ax]); }
          }
        }
      };
      const near = (bs, m) => { if (!bs) return true; const p = a.copy(bs.center).applyMatrix4(m), s = m.getMaxScaleOnAxis(); return p.distanceTo(b.set(c.x, c.y + 0.4, c.z)) < bs.radius * s + 1.1; };
      const tmp = root.matrixWorld.clone(), odd = new Set();
      const walk = (o) => {
        if (!o.visible || own.has(o) || skip.has(o)) return;
        if ((o.isMesh || o.isInstancedMesh || o.isBatchedMesh) && o.geometry?.attributes?.position && !o.isSkinnedMesh) {
          const G = o.geometry, names = []; for (let q = o; q && names.length < 3; q = q.parent) if (q.name) names.push(q.name); const label = (names.join('<') || o.type) + '/' + ([o.material].flat()[0]?.name ?? ''), cnt = Math.min(G.index ? G.index.count : G.attributes.position.count, 3e6);
          if (o.isBatchedMesh) {
            const gi = o._geometryInfo, ii = o._instanceInfo;
            for (let q = 0; q < ii.length; q++) { if (ii[q].active === false) continue; o.getMatrixAt(q, tmp); tmp.premultiply(o.matrixWorld); const f = gi[ii[q].geometryIndex]; const bs = o.getBoundingSphereAt(ii[q].geometryIndex, { center: new V(), radius: 0, copy(s) { this.center.copy(s.center); this.radius = s.radius; return this; } }) ?? f.boundingSphere; if (!near(bs, tmp)) continue; geo(o, G, tmp, f.start ?? f.indexStart ?? 0, f.count ?? f.indexCount ?? 0, 0, label); }
          } else if (o.isInstancedMesh) { if (!G.boundingSphere) G.computeBoundingSphere(); for (let q = 0; q < o.count; q++) { o.getMatrixAt(q, tmp); tmp.premultiply(o.matrixWorld); if (near(G.boundingSphere, tmp)) geo(o, G, tmp, 0, cnt, 0, label); } }
          else if (G.isInstancedBufferGeometry) odd.add(label);
          else { if (!G.boundingSphere) G.computeBoundingSphere(); if (near(G.boundingSphere, o.matrixWorld)) geo(o, G, o.matrixWorld, 0, cnt, 0, label); }
        }
        for (const q of o.children) walk(q);
      };
      walk(g.scene);
      const w = g.world, corner = [[-0.5, 0.33], [0.5, 0.33], [-0.5, -0.33], [0.5, -0.33]].map(([x, z]) => { const p = d.set(x, 0, z).applyMatrix4(root.matrixWorld); return +(p.y - (c.def.deep ? g.cave.field.floorBelow(p.x, p.y + 0.6, p.z, 4) : w.groundAt(p.x, p.z, p.y + 0.3))).toFixed(2); });
      const front = [0.9, 1.3].map((f) => { const p = d.set(0, 0, f / 0.92).applyMatrix4(root.matrixWorld); const y = w.groundAt(p.x, p.z, p.y + 0.8); return `${w.blocked(p.x, p.z, 0.3, y) ? 'BLOCKED' : 'free'} ${(y - c.y).toFixed(2)}`; });
      return { id: c.def.id, at: [c.x, c.y, c.z].map((v) => +v.toFixed(1)), corner, front, hits: Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.map((q) => +q.toFixed(2)).join(' ')])), odd: [...odd].length };
    };
  });
  const ids = (await run((g) => g.chests.list.map((c) => c.def.id))).filter((id, i) => (only ? only.includes(id) : i % n === k));
  for (const id of ids) {
    try {
      if (/^(villa|rest|football|lighthouse|camp|surf)/.test(id)) { await run((g, id) => { const c = g.chests.list.find((q) => q.def.id === id); g.player.teleport(c.x + Math.sin(c.yaw) * 1.6, c.z + Math.cos(c.yaw) * 1.6, c.y + 0.3); }, id); for (let k = 0; k < 24; k++) { await run(() => sim(0.4)); await new Promise((r) => setTimeout(r, 350)); } }
      const r = await run((g, id) => {
        const c = g.chests.list.find((q) => q.def.id === id); g.debugCam = null; c.opened = true; c.open = 1; g.chests.pose(c);
        const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw); g.player.teleport(c.x + fx * 1.6, c.z + fz * 1.6, c.y + 0.3); window.C = c;
        const near = !!(c.def.place.match(/别墅|小屋|餐厅|足球|灯塔/)); sim(near ? 9 : 3); g.step(1 / 60);
        const r = audit(c); g.player.teleport(c.x - fx * 6, c.z - fz * 6, c.y + 0.3);
        g.debugCam = [c.x + fx * 1.9 + fz * 1.1, c.y + 1.9, c.z + fz * 1.9 - fx * 1.1, c.x, c.y + 0.3, c.z]; g.step(1 / 60); g.step(1 / 60); return r;
      }, id);
      console.log(JSON.stringify(r)); await shot(`tmp-ch-${id}-o`);
      await run((g) => { const c = window.C, fx = Math.sin(c.yaw), fz = Math.cos(c.yaw); c.opened = false; c.open = 0; g.chests.pose(c); g.debugCam = [c.x - fx * 1.3 - fz * 2.3, c.y + 1.7, c.z - fz * 1.3 + fx * 2.3, c.x, c.y + 0.3, c.z]; g.step(1 / 60); g.step(1 / 60); });
      await shot(`tmp-ch-${id}-c`);
    } catch (e) { console.log('ERR', id, e.message.slice(0, 200)); }
  }
};
