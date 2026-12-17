// Where the triangles and draw calls of one frame go, per system and per model.
// Usage: VIEW="pos=-60,-40&yaw=1.2&pitch=0.15" node tools/shots/session.mjs tools/perf/breakdown.session.mjs "fresh&nosound&pos=..."
export default async ({ run }) => {
  const out = await run((g) => {
    const tag = (o, n) => { if (o) o.userData.perfTag = n; };
    tag(g.terrain.group, 'terrain'); tag(g.ocean.mesh, 'ocean'); tag(g.vegetation.group, 'veg'); tag(g.grass.mesh, 'grass');
    tag(g.water.group, 'water'); tag(g.props.group, 'props'); tag(g.dressing.group, 'dressing'); tag(g.player.character.root, 'player');
    tag(g.chests.group, 'chests'); tag(g.gear.group, 'gear'); tag(g.campfire.group, 'campfire'); tag(g.places.group, 'places');
    for (const b of g.vegetation.batches) [...b.view, ...b.shadow].forEach((set, i) => { for (const m of set.meshes) m.name = b.def.asset + '/' + (i % b.view.length === 0 && i !== 1 ? 0 : 1); });
    for (const c of g.scene.children) if (!c.userData.perfTag) c.userData.perfTag = c.name || c.type;
    const info = g.renderer.info; info.autoReset = false;
    g.renderEnabled = false; for (let i = 0; i < 20; i++) g.step(1 / 60); g.renderEnabled = true;
    g.step(1 / 60);
    const sm = g.renderer.shadowMap, origS = sm.render; let inShadow = false;
    sm.render = function (...a) { inShadow = true; origS.apply(this, a); inShadow = false; };
    const acc = {};
    const orig = g.renderer.renderBufferDirect;
    g.renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
      const c = info.render.calls, t = info.render.triangles;
      orig.call(this, camera, scene, geometry, material, object, group);
      let top = object; while (top.parent && top.parent !== g.scene) top = top.parent;
      let key = top.userData.perfTag ?? top.type;
      if (key === 'veg' || key === 'dressing' || key === 'props' || key === 'Group') key += ':' + (object.name || geometry.name || material.name || '?').replace(/__lod\d$/, (m) => m);
      key = (inShadow ? 'S ' : 'M ') + key;
      const a = (acc[key] ??= { calls: 0, tris: 0, inst: 0 });
      a.calls += info.render.calls - c; a.tris += info.render.triangles - t; a.inst += object.isInstancedMesh ? object.count : 1;
    };
    info.reset();
    g.step(1 / 60);
    g.renderer.renderBufferDirect = orig; sm.render = origS; info.autoReset = true;
    return { total: { calls: info.render.calls, tris: info.render.triangles }, acc };
  });
  const rows = Object.entries(out.acc).map(([k, v]) => ({ key: k, ...v })).sort((a, b) => b.tris - a.tris);
  console.log('total', out.total);
  const sys = {};
  for (const r of rows) { const k = r.key.split(':')[0]; (sys[k] ??= { calls: 0, tris: 0 }); sys[k].calls += r.calls; sys[k].tris += r.tris; }
  console.table(Object.entries(sys).map(([k, v]) => ({ sys: k, ...v })).sort((a, b) => b.tris - a.tris));
  console.table(rows.slice(0, 60));
};
