// Draws the icons of the builder's palette from the real models and saves them as one sheet, public/ui/build.webp.
// Run after changing public/models/build.glb or home.glb, or what the palette holds:
//   node tools/shots/session.mjs tools/shots/build-icons.mjs "fresh&nosound&nowarm&nohud"
import { writeFileSync, mkdirSync } from 'node:fs';

export default async ({ run }) => {
  const data = await run(async (g) => {
    g.renderEnabled = false;
    const THREE = await import('/node_modules/.vite/deps/three.js').catch(() => import('three'));
    const { ICONS } = await import('/src/game/build/BuildUi.ts'), { ITEMS, PIECES } = await import('/src/game/build/catalog.ts');
    const { BLUEPRINTS, lay } = await import('/src/game/build/blueprints.ts'), { Plan } = await import('/src/game/build/Plan.ts');
    const S = 144, C = 6, R = Math.ceil(ICONS.length / C), sheet = document.createElement('canvas');
    sheet.width = S * C; sheet.height = S * R;
    const cx = sheet.getContext('2d'), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(22, 1, 0.1, 200), r = g.renderer, models = g.play.models;
    scene.add(new THREE.HemisphereLight(0xffffff, 0xcbb99a, 2.4));
    const sun = new THREE.DirectionalLight(0xfff2d8, 3.2); sun.position.set(3, 6, 5); scene.add(sun);
    const rt = new THREE.WebGLRenderTarget(S * 3, S * 3), px = new Uint8Array(S * S * 9 * 4), holder = new THREE.Group();
    scene.add(holder);
    const art = await new THREE.TextureLoader().loadAsync('/textures/art.webp'); art.flipY = false;      // the painted parts of the merchant's things
    art.colorSpace = THREE.SRGBColorSpace;
    const add = (q) => {
      for (const part of models.parts(q.name)) {
        const kind = part.key, wood = kind.startsWith('tri-wood'), thatch = kind.startsWith('tri-thatch'), tint = new THREE.Color(kind.startsWith('paint') ? q.tint : wood ? 0xc4925e : thatch ? 0xd6b876 : 0xffffff);
        const m = new THREE.Mesh(part.lods[0], new THREE.MeshLambertMaterial({ vertexColors: true, color: tint, map: kind === 'art' ? art : null, side: THREE.DoubleSide }));
        m.position.set(q.x, q.y, q.z); m.rotation.y = q.yaw; m.frustumCulled = false; holder.add(m);
      }
    };
    const was = [r.toneMapping, r.outputColorSpace, r.getClearAlpha()];
    r.toneMapping = THREE.NoToneMapping; r.setClearColor(0x000000, 0);
    ICONS.forEach((p, n) => {
      holder.clear();
      let yaw = 0.6, elev = 0.35;
      if (p.type === 'house') { const b = BLUEPRINTS.find((q) => q.id === p.id); new Plan(lay(b, 0, 0, 0, 0).pieces).derive().filter((q) => q.name !== 'bStilt' && q.name !== 'bSteps').forEach(add); yaw = -0.7; elev = 0.28; }
      else if (p.type === 'item') { const d = ITEMS[p.kind]; add({ name: d.model, x: 0, y: 0, z: 0, yaw: 0, tint: d.looks[0].c }); if (p.kind === 'rug') elev = 0.9; if (d.wall) { yaw = 0.32; elev = 0.12; } }
      else {
        const l = p.kind === 'wall' || p.kind === 'window' || p.kind === 'door' ? 2 : p.kind === 'slope' || p.kind === 'gable' || p.kind === 'hip' ? 1 : 0;
        new Plan([{ k: p.kind, i: 0, j: 0, s: 0, y: 0, l, ground: true }]).derive().filter((q) => q.of && !/bBeam|bVerge/.test(q.name)).forEach(add);
        if (p.kind === 'door') add({ name: 'bDoor', x: 1.5 - 0.565, y: 0, z: 3 - 0.03, yaw: 0.5, tint: PIECES.door.looks[2].d });
        if (p.kind === 'floor') elev = 0.55; if (p.kind === 'steps') { yaw = 0.8; elev = 0.5; } if (p.kind === 'stairs') { yaw = 2.2; elev = 0.3; } if (p.kind === 'slope' || p.kind === 'hip') elev = 0.5;
      }
      const s = new THREE.Box3().setFromObject(holder).getBoundingSphere(new THREE.Sphere()), d = s.radius / Math.sin((11 * Math.PI) / 180) * 0.93;
      cam.position.set(s.center.x + Math.sin(yaw) * Math.cos(elev) * d, s.center.y + Math.sin(elev) * d, s.center.z + Math.cos(yaw) * Math.cos(elev) * d);
      cam.lookAt(s.center); cam.updateMatrixWorld();
      r.setRenderTarget(rt); r.clear(); r.render(scene, cam); r.readRenderTargetPixels(rt, 0, 0, S * 3, S * 3, px); r.setRenderTarget(null);
      const im = new ImageData(S * 3, S * 3), one = document.createElement('canvas');
      for (let y = 0; y < S * 3; y++) for (let x = 0; x < S * 3; x++) { const a = (y * S * 3 + x) * 4, b = ((S * 3 - 1 - y) * S * 3 + x) * 4; for (let k = 0; k < 3; k++) im.data[a + k] = 255 * Math.pow(px[b + k] / 255, 1 / 2.2); im.data[a + 3] = px[b + 3]; }
      one.width = one.height = S * 3; one.getContext('2d').putImageData(im, 0, 0);
      cx.imageSmoothingQuality = 'high'; cx.drawImage(one, (n % C) * S, Math.floor(n / C) * S, S, S);
    });
    [r.toneMapping, r.outputColorSpace] = was; r.setClearAlpha(was[2]);
    return sheet.toDataURL('image/webp', 0.9);
  });
  mkdirSync('public/ui', { recursive: true });
  writeFileSync('public/ui/build.webp', Buffer.from(data.split(',')[1], 'base64'));
  console.log('public/ui/build.webp', data.length * 0.75 | 0, 'bytes');
};
