// First person, every action there is: plays each clip the character knows, looks ahead, up, down and to both sides, and fails when
// the picture shows the empty neck or the inside of the clothes; lists the actions whose hands are out of the picture as well.
// (every dance as well: `dance:<clip>`.) New clips are covered as soon as they stand in STATES (src/player/character/Animator.ts).
// node tools/shots/session.mjs tools/firstperson/poses.session.mjs "fresh&nosound&nowarm&nohud&t=10"      ONLY=sit,lie for a few
const PITCH = [0, 0.5, 1, 1.38, -0.6], YAW = [0, 0.7, 1.4, -0.7, -1.4];
// share of the picture, in percent
const NECK = 0.05, INSIDE = 0.6;
// both hands belong out of sight here: resting, swimming on, or running
const HANDS_OFF = new Set(['idle', 'jump', 'fall', 'sit', 'lie', 'bed', 'lounge', 'chair', 'foldArms', 'talk', 'yes', 'no', 'swim', 'tread', 'crawl', 'flutter', 'fly', 'flyFast', 'kick', 'kickPass', 'dance', 'surf', 'surfToe', 'surfHeel', 'surfTuck', 'surfAir', 'glideLand', 'crouch']);
// and here they are on a thing that is not there in this check: a rock, a wheel, a board, a rope (play those to see them)
const HOLDING = /^(wall|climb|ladder|lunge|hang|bar|zip|drive|pilot|helm|steer|gunner|paddle|prone|carry|chairTable)/;
// the goalkeeper's and the gardener's: never the player's
const OTHERS = /^(keeper|plant|water)/;
// here the body turns with the eyes, so there is no looking aside
const FREE = new Set(['idle', 'jump', 'fall', 'swim', 'tread', 'crawl', 'flutter', 'fly', 'flyFast', 'kick', 'kickPass']);

export default async ({ page, run }) => {
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /deps\/three\.js/.test(n));
    if (!url) throw new Error('needs the dev server (npm run dev): it borrows three.js from there');
    const T = await import(url), g = window.__game;
    window.sim = (s, dt = 1 / 30) => { g.renderEnabled = false; for (let i = Math.round(s / dt); i > 0; i--) g.step(dt); g.renderEnabled = true; };
    // the body in plain colours: outside green, hands blue, its inside yellow, and red round the neck
    const u = { neck: { value: new T.Vector3() }, L: { value: new T.Vector3() }, R: { value: new T.Vector3() } };
    // (skin is drawn from outside only, and so is the lining of a garment close to the eyes: see `LINING` in Avatar.ts)
    const make = (side) => { const paint = new T.MeshBasicMaterial({ side, toneMapped: false }); paint.onBeforeCompile = (s) => {
      s.uniforms.uNeck = u.neck; s.uniforms.uL = u.L; s.uniforms.uR = u.R;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform vec3 uNeck, uL, uR;')
        .replace('#include <opaque_fragment>', 'if (!gl_FrontFacing && distance(vW, cameraPosition) < 0.36) discard;\ngl_FragColor = gl_FrontFacing ? (min(distance(vW, uL), distance(vW, uR)) < 0.11 ? vec4(0., 0., 1., 1.) : vec4(0., 1., 0., 1.)) : distance(vW, uNeck) < 0.24 ? vec4(1., 0., 0., 1.) : vec4(1., 1., 0., 1.);');
    }; return paint; };
    const cloth = make(T.DoubleSide), skin = make(T.FrontSide), like = (m) => (m.side === T.DoubleSide ? cloth : skin);
    const W = 192, H = 108, target = new T.WebGLRenderTarget(W, H), buf = new Uint8Array(W * H * 4), a = new T.Vector3(), b = new T.Vector3();
    /** share of the picture, in percent: the neck, the inside of the clothes, the hands */
    window.census = () => {
      const c = g.player.character, body = c.avatar.object, cam = g.camera, r = g.renderer, own = [], off = [];
      body.traverse((o) => { if (o.isSkinnedMesh) { own.push([o, o.material]); o.material = Array.isArray(o.material) ? o.material.map(like) : like(o.material); } });
      for (const o of g.scene.children) { let mine = false; body.traverseAncestors((p) => { if (p === o) mine = true; }); if (!mine && o.visible) { off.push(o); o.visible = false; } }
      cam.updateMatrixWorld(); c.collar(u.neck.value, a, b); c.hand('L', u.L.value, true); c.hand('R', u.R.value, true);
      const was = r.getRenderTarget(); r.setRenderTarget(target); r.clear(); r.render(g.scene, cam); r.readRenderTargetPixels(target, 0, 0, W, H, buf); r.setRenderTarget(was);
      for (const o of off) o.visible = true; for (const [o, m] of own) o.material = m;
      let neck = 0, inside = 0, hands = 0;
      for (let i = 0; i < buf.length; i += 4) { const x = buf[i] > 128, y = buf[i + 1] > 128, z = buf[i + 2] > 128; if (x && y && !z) inside++; else if (x && !y && !z) neck++; else if (z && !x && !y) hands++; }
      return [neck, inside, hands].map((n) => 100 * n / W / H);
    };
  });
  const all = await run((g) => { g.settings.set('view', 'first'); g.player.teleport(0, 205); sim(1); return g.player.character.anims.flatMap((n) => (n === 'dance' ? g.player.character.dances.map((d) => `dance:${d}`) : n)); });
  const only = process.env.ONLY?.split(','), bad = [], bare = [];
  for (const name of all.filter((n) => (only ? only.includes(n.split(':')[0]) : !OTHERS.test(n)))) {
    const seen = await run((g, name, PITCH, YAW, free) => {
      const p = g.player, rig = g.rig, [clip, step] = name.split(':'), out = { neck: [0], inside: [0], hands: 0, state: '' };
      if (p.state === 'pose') p.endPose(); sim(0.5);
      p.vel.set(0, 0, 0); p.teleport(0, 205); p.yaw = 0; rig.yaw = Math.PI; rig.pitch = 0.15; sim(0.2);
      if (name !== 'idle') p.startPose(clip, { yaw: 0, x: 0, z: 205, lock: true });
      if (step) p.character.setDance(step);
      for (const when of step ? [0.45, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9] : [0.45, 0.5, 0.6]) {
        sim(when);
        out.state = p.state;
        out.hands = Math.max(out.hands, window.census()[2]);          // where the action itself has turned the eyes
        const y0 = rig.yaw, p0 = rig.pitch;
        for (const pitch of PITCH) for (const yaw of YAW) {
          if (free && yaw) continue;
          g.first.guide = null; if (name.startsWith('surf')) g.first.ride = 'surf'; rig.yaw = p.yaw + Math.PI + yaw; rig.pitch = pitch;
          for (let i = 0; i < 10; i++) { g.first.begin(1 / 20, null, false); g.first.view(1 / 20, g.time); }      // (begin: a neck turns only so far)
          const [neck, inside] = window.census();
          if (neck > out.neck[0]) out.neck = [+neck.toFixed(2), when, pitch, yaw];
          if (inside > out.inside[0]) out.inside = [+inside.toFixed(2), when, pitch, yaw];
        }
        rig.yaw = y0; rig.pitch = p0;
      }
      return out;
    }, name, PITCH, YAW, FREE.has(name));
    const wrong = [seen.neck[0] > NECK && `neck ${seen.neck}`, seen.inside[0] > INSIDE && `inside ${seen.inside}`].filter(Boolean);
    if (wrong.length) { bad.push(name); console.log(`FAIL  ${name}  ${wrong.join('  ')}  (percent, second, pitch, yaw)`); }
    if (seen.hands < 0.3 && !HANDS_OFF.has(name.split(':')[0]) && !HOLDING.test(name)) bare.push(name);
  }
  console.log(`${all.length} actions, ${bad.length} with a hole in the body: ${bad.join(' ')}`);
  console.log(`${bare.length} whose hands are out of the picture: ${bare.join(' ')}`);
  if (bad.length || bare.length) process.exitCode = 1; else console.log('all passed');
};
