// Checks of the plant batches and the quality ladder. Usage: node tools/shots/session.mjs tools/perf/check.session.mjs "fresh&nosound"
export default async ({ run }) => {
  const out = await run((g) => {
    const res = [];
    const check = (name, ok, info = '') => res.push(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${info}`);
    const v = g.vegetation;
    g.renderEnabled = false;
    const drawn = () => v.batches.reduce((n, b) => n + b.view.reduce((m, s) => m + s.meshes[0].count, 0), 0);
    // 1. something is drawn, and far less than everything
    g.player.teleport(-60, -40); g.rig.snap?.(); g.step(1 / 60);
    const total = v.batches.reduce((n, b) => n + b.matrices.length / 16, 0), near = drawn();
    check('plants in view are a part of all plants', near > 500 && near < total * 0.6, `${near} of ${total}`);
    check('casters are hidden outside the shadow pass', v.casters.visible === false);
    // 2. every plant keeps its place: the batches hold exactly the instances the game logic knows
    const listed = Object.values(v.instances).reduce((n, a) => n + a.length / 6, 0);
    check('every placed plant is in a batch', listed === total, `${listed} vs ${total}`);
    // 3. picked fruit reaches the buffers
    const palm = v.instances.palm, px = palm[0], pz = palm[2];
    g.player.teleport(px + 3, pz + 3); g.rig.snap?.(); g.step(1 / 60);
    v.setFruit('palm', 0, 0.25); g.step(1 / 60);
    const b = v.batches.find((x) => x.fruit && x.def.asset === 'palm');
    const shown = b.view.some((s) => Array.from(s.fruit.array.subarray(0, s.meshes[0].count)).includes(0.25));
    check('picked fruit shows on the palm', shown);
    v.setFruit('palm', 0, 1);
    // 4. the camera turning changes what is drawn, and turning back restores it
    const yaw = g.rig.yaw; g.step(1 / 60); const a0 = drawn();
    g.rig.yaw = yaw + Math.PI; g.rig.snap?.(); g.step(1 / 60); g.step(1 / 60); const a1 = drawn();
    g.rig.yaw = yaw; g.rig.snap?.(); for (let i = 0; i < 30; i++) g.step(1 / 60); const a2 = drawn();
    check('turning round and back gives the same plants', a0 === a2 && a0 !== a1, `${a0} ${a1} ${a2}`);
    // 5. the quality ladder
    const L = g.ladder;
    check('ladder is ordered', L.length >= 6 && L.every((q, i) => i === 0 || (q.pixelRatio <= L[i - 1].pixelRatio && q.detail <= L[i - 1].detail && q.shadowMap <= L[i - 1].shadowMap)), JSON.stringify(L.map((q) => [q.pixelRatio, q.detail, q.shadowMap, q.shadowEvery])));
    let clock = performance.now(); g.time = Math.max(g.time, 60);      // (past the first seconds, when much is still loading)
    const fake = (fps) => { g.pace.pause(); for (let t = 0; t <= 2050; t += 1000 / fps) g.adapt(clock += 1000 / fps); };
    g.adaptive = true; g.level = 0; g.applyQuality(L[0]);
    fake(45); const l1 = g.level; fake(20); const l2 = g.level;
    check('slow frames step down', l1 === 1 && l2 === 3, `${l1} ${l2}`);
    check('shadow map follows the level', g.sky.sun.shadow.mapSize.x === L[3].shadowMap, String(g.sky.sun.shadow.mapSize.x));
    fake(60); fake(60); const l3 = g.level;
    check('one step back up after two good spells', l3 === 2, String(l3));
    fake(60); fake(60); const l4 = g.level;
    check('a level that just failed is not retried at once', l4 === 2, String(l4));
    g.pace.until = 0; fake(60); fake(60);
    check('… but is later', g.level === 1, String(g.level));
    g.level = 0; g.applyQuality(L[0]); g.pace.pause();
    for (let i = 0; i < 300; i++) g.adapt(clock += i % 40 ? 16 : 400);
    check('single stalls do not lower the level', g.level === 0, String(g.level));
    // 6. the lowest level draws
    g.level = L.length - 1; g.applyQuality(L[g.level]);
    g.renderEnabled = true; g.step(1 / 60); g.step(1 / 60);
    check('lowest level draws a frame', g.renderer.info.render.frame > 0 && g.sky.sun.shadow.map !== null);
    g.level = 0; g.applyQuality(L[0]);
    return res;
  });
  for (const line of out) console.log(line);
  if (out.some((l) => l.startsWith('FAIL'))) process.exitCode = 1;
};
