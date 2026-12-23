import * as THREE from 'three';
import { takeLampLight } from '../../render/lamps';
import type { PlayCtx, Toy } from './kit';

/** Where it lies on 椰影礁: read by whoever comes over the water or through the air from the big island, so its top points to +z. */
const AT = { x: 212.7, z: 522.4 };
/** Metres for one unit of the drawings below, across and along; the drawings are 10 units high. */
const ACROSS = 0.345, ALONG = 0.4;
/** From one nut to the next, and the size of a nut. */
const STEP = 0.225, R = 0.1;
/** Nobody is ever seen at it: the player and the camera have to be this far away. */
const AWAY = 60;

type Stroke = [number, number][];
/** The strokes of each sign on a square of 10 units, y up. */
const SIGNS: Record<string, { wide: number; strokes: Stroke[] }> = {
  S: { wide: 6, strokes: [[[5.8, 8.3], [5, 9.5], [3.4, 10], [1.6, 9.6], [0.5, 8.4], [0.6, 6.8], [1.8, 5.7], [3.2, 5.1], [4.7, 4.4], [5.8, 3.2], [5.8, 1.6], [4.7, 0.4], [3, 0], [1.3, 0.4], [0.3, 1.7]]] },
  O: { wide: 6.6, strokes: [[[3.3, 10], [1.7, 9.5], [0.6, 8], [0.2, 6], [0.2, 4], [0.6, 2], [1.7, 0.5], [3.3, 0], [4.9, 0.5], [6, 2], [6.4, 4], [6.4, 6], [6, 8], [4.9, 9.5], [3.3, 10]]] },
  不: { wide: 10, strokes: [[[0.5, 9], [9.5, 9]], [[5.4, 9], [3.6, 6.1], [0.4, 3.4]], [[5, 6.6], [5, 0]], [[5.9, 6], [9.4, 3.4]]] },
  急: { wide: 10, strokes: [[[3.9, 10], [1.1, 7.5]], [[3.3, 9.1], [6.7, 9.1], [5.5, 7.6]], [[1.9, 7.5], [8, 7.5], [8, 4.2], [1.8, 4.2]], [[2.4, 5.85], [8, 5.85]],
    [[1.3, 2.7], [0.4, 0.6]], [[3, 2.9], [3.2, 0.7], [4, 0], [6.9, 0], [7.4, 1.4]], [[4.8, 3], [5.7, 1.7]], [[8.2, 2.9], [9.6, 1.1]]] },
  了: { wide: 8.6, strokes: [[[0.8, 9], [7.8, 9], [4.7, 6.2], [4.7, 0.8], [3.9, 0], [2.1, 1]]] },
  '。': { wide: 2.4, strokes: [[[1.2, 1.9], [0.4, 1.2], [0.7, 0.2], [1.7, 0.2], [2, 1.2], [1.2, 1.9]]] },
  带: { wide: 10, strokes: [[[0.4, 8.5], [9.6, 8.5]], [[2.6, 9.9], [2.6, 7]], [[5, 10], [5, 7]], [[7.4, 9.9], [7.4, 7]], [[0.4, 4.4], [0.8, 5.8], [9.3, 5.8], [8.7, 4.5]],
    [[2.2, 0.8], [2.2, 3.9], [7.8, 3.9], [7.8, 1], [6.8, 1]], [[5, 5], [5, -0.4]]] },
  瓶: { wide: 10, strokes: [[[0.9, 10], [1.6, 8.8]], [[3.8, 10], [3.1, 8.8]], [[0.2, 8], [4.5, 8]], [[-0.1, 5], [4.8, 5]], [[1.5, 8], [1.5, 4], [1.1, 1.9], [0.1, 0.2]], [[3.3, 8], [3.3, 0]],
    [[5.4, 9], [10, 9]], [[6.5, 9], [6, 0.5], [7.4, 1.6]], [[6.4, 6.2], [8.7, 6.2], [8.8, 1.2], [9.3, 0.3], [10.3, 0.4], [10.4, 1.9]], [[7.1, 4.5], [7.8, 3.1]]] },
  汽: { wide: 10, strokes: [[[0.5, 9.5], [1.8, 8.5]], [[0, 6.8], [1.3, 5.9]], [[0.2, 0.5], [1.9, 3.8]], [[4.5, 10], [2.9, 7]], [[4.1, 8.7], [9, 8.7]], [[4.1, 6.9], [8.3, 6.9]],
    [[3.2, 5.1], [7.9, 5.1], [8.1, 2], [8.8, 0.4], [9.9, 0.3], [10.1, 1.9]]] },
  水: { wide: 10, strokes: [[[5, 10], [5, 0.7], [4.2, 0], [3.1, 1]], [[0.7, 7], [3.9, 7], [2.9, 4.1], [0.3, 1.6]], [[8.8, 8.4], [5.9, 6.1]], [[5.7, 5.7], [7.1, 3.3], [9.8, 1.2]]] },
};
const PAGES = ['SOS', '不急了。', '带瓶汽水'];

/** Where the nuts of a page lie: metres from its middle, to the reader's right and up the page. */
function lay(text: string): [number, number][] {
  const gap = 1.5, signs = [...text].map((c) => SIGNS[c]), wide = signs.reduce((a, s) => a + s.wide + gap, -gap), out: [number, number][] = [];
  let from = -wide / 2;
  for (const s of signs) {
    const first = out.length;
    for (const stroke of s.strokes) {
      const pts = stroke.map(([x, y]) => [(from + x) * ACROSS, (y - 5) * ALONG]), len = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])), sum = len.reduce((a, b) => a + b, 0);
      const n = Math.max(1, Math.round(sum / STEP));
      for (let k = 0; k <= n; k++) {
        let d = sum * k / n, i = 0;
        while (i < len.length - 1 && d > len[i]) d -= len[i++];
        const u = Math.min(1, d / len[i]), x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * u, y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * u;
        // (where strokes cross one nut does for both)
        if (!out.slice(first).some((o) => Math.hypot(o[0] - x, o[1] - y) < STEP * 0.86)) out.push([x, y]);
      }
    }
    from += s.wide + gap;
  }
  return out;
}

/** A ripe coconut without its husk, eyes on +X: a little pointed, three soft seams, a tuft round the eyes. */
function nut(nu: number, nv: number, hairs: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, nu, nv).rotateZ(-Math.PI / 2).toNonIndexed(), p = g.attributes.position, P = new THREE.Vector3();
  const shape = (v: THREE.Vector3) => { const a = Math.atan2(v.z, v.y), s = Math.sqrt(Math.max(0, 1 - v.x * v.x)); return v.multiplyScalar(R * (1 + 0.022 * Math.cos(3 * a) * s + 0.05 * Math.max(0, -v.x) ** 3 + 0.03 * v.x * v.x + 0.012 * Math.sin(v.y * 9 + 2 * v.z) * Math.cos(v.x * 7))); };
  const pos: number[] = [], nor: number[] = [], hair: number[] = [], normal = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { P.fromBufferAttribute(p, i).normalize(); normal.copy(P); shape(P); pos.push(P.x, P.y, P.z); nor.push(normal.x, normal.y, normal.z); hair.push(0); }
  // fibres that stand off the shell, most of them round the eyes
  for (let k = 0; k < hairs; k++) {
    const h = (n: number) => { const s = Math.sin(k * 127.1 + n * 311.7) * 43758.5; return s - Math.floor(s); }, tuft = k < hairs * 0.4;
    const a = h(1) * 6.283, x = tuft ? 0.93 + 0.05 * h(2) : -0.9 + 1.7 * h(2), s = Math.sqrt(1 - x * x), d = new THREE.Vector3(x, Math.cos(a) * s, Math.sin(a) * s), o = shape(d.clone()).multiplyScalar(0.985);
    const along = (tuft ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(h(3) < 0.5 ? 1 : -1, 0, 0)).addScaledVector(d, 0.45).normalize(), l = tuft ? 0.022 + 0.02 * h(4) : 0.03 + 0.035 * h(4), side = new THREE.Vector3().crossVectors(d, along).normalize().multiplyScalar(0.0022);
    const tip = o.clone().addScaledVector(along, l).addScaledVector(d, 0.006 + 0.01 * h(5));
    for (const v of [o.clone().add(side), o.clone().sub(side), tip]) { pos.push(v.x, v.y, v.z); nor.push(d.x, d.y, d.z); hair.push(1); }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute('aHair', new THREE.Float32BufferAttribute(hair, 1));
  return out;
}

/** Fibres from pole to pole, darker in the seams and at the three eyes; damp sand clings to the underside. */
function husk(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.93, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aHair; varying vec3 vNut; varying float vHair; varying float vLow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvNut = position; vHair = aHair; vLow = (mat3(instanceMatrix) * position).y;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vNut; varying float vHair; varying float vLow;
        float nutHash(vec2 p) { p = fract(p * vec2(0.3183, 0.3678) + 0.1); p *= 17.0; return fract(p.x * p.y * (p.x + p.y)); }
        float nutNoise(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(nutHash(i), nutHash(i + vec2(1, 0)), f.x), mix(nutHash(i + vec2(0, 1)), nutHash(i + vec2(1, 1)), f.x), f.y); }
        float nutFibre(vec3 d) {
          float s = length(d.yz) + 0.02; vec2 r = d.yz / s;         // (round the nut without a seam: two looks at the direction, mixed)
          vec2 q = vec2(d.x * 2.6, 0.0);
          float a = nutNoise(q + vec2(3.0, r.x * 26.0)), b = nutNoise(q + vec2(11.0, r.y * 26.0)), c = nutNoise(q * 2.0 + vec2(7.0, r.x * 61.0)), e = nutNoise(q * 2.0 + vec2(19.0, r.y * 61.0));
          float w = smoothstep(0.35, 0.65, r.x * r.x);
          return mix(a, b, w) * 0.6 + mix(c, e, w) * 0.4;
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 nutD = normalize(vNut); float fib = nutFibre(nutD);
        vec3 shell = mix(vec3(0.075, 0.034, 0.014), vec3(0.36, 0.20, 0.085), smoothstep(0.22, 0.8, fib));
        shell *= 0.8 + 0.4 * nutNoise(nutD.xy * 3.0 + nutD.z * 2.0);
        shell *= 1.0 - 0.3 * smoothstep(0.7, 1.0, cos(3.0 * atan(nutD.z, nutD.y) + 3.14159)) * (1.0 - nutD.x * nutD.x);
        float eyes = 0.0;
        for (int k = 0; k < 3; k++) { float a = float(k) * 2.0944; eyes = max(eyes, 1.0 - smoothstep(0.075, 0.115, distance(nutD, normalize(vec3(1.0, cos(a) * 0.27, sin(a) * 0.27))))); }
        shell = mix(shell, vec3(0.022, 0.012, 0.007), eyes * (1.0 - vHair));
        shell = mix(shell, vec3(0.45, 0.29, 0.14), vHair * 0.75);
        shell = mix(shell, vec3(0.42, 0.27, 0.14), (1.0 - vHair) * smoothstep(-0.05, -0.09, vLow + 0.05 * (fib - 0.5)) * 0.6);
        diffuseColor.rgb *= shell;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 dx = dFdx(vNut), dy = dFdy(vNut); float fw = length(dx) + length(dy);
          float keep = (1.0 - smoothstep(0.004, 0.02, fw)) * (1.0 - vHair);
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1); vec3 grad = sign(det) * (dFdx(fib) * r1 + dFdy(fib) * r2) * 0.006 * keep;
          normal = normalize(abs(det) * normal - grad + 1e-9); }`);
  };
  mat.customProgramCacheKey = () => 'reef-nut';
  takeLampLight(mat);
  return mat;
}

/** The dent each nut sits in: darker sand close round it. */
function dent(): THREE.MeshBasicMaterial {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(0,0,0,0.75)'); r.addColorStop(0.45, 'rgba(0,0,0,0.5)'); r.addColorStop(0.7, 'rgba(0,0,0,0.16)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), color: 0x1a1008, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}

interface Nut { x: number; y: number; z: number; vx: number; vz: number; size: number; q: THREE.Quaternion }

const UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), N = new THREE.Vector3(), S = new THREE.Vector3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), C = new THREE.Color();

/**
 * Coconuts laid out on the sand of the reef. What they say goes on by one page on the day after somebody has read it, and
 * only while nobody is near. Walking through them kicks them about; by the next page they lie tidily again.
 */
export class ReefSand implements Toy {
  private near: THREE.InstancedMesh; private far: THREE.InstancedMesh; private dents: THREE.InstancedMesh;
  private nuts: Nut[] = [];
  private pages = PAGES.map(lay);
  private y: number;
  private page = -1;
  private looked = 0;
  private quiet = 0;
  private rolling = false;
  private lx = 0; private lz = 0;

  constructor(private ctx: PlayCtx, private today: () => number) {
    const n = Math.max(...this.pages.map((p) => p.length)), mat = husk(), make = (g: THREE.BufferGeometry, m: THREE.Material, shadow: boolean) => {
      const o = new THREE.InstancedMesh(g, m, n);
      o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.castShadow = o.receiveShadow = shadow; ctx.group.add(o);
      return o;
    };
    this.y = ctx.world.terrainAt(AT.x, AT.z);
    this.near = make(nut(14, 10, 34), mat, true); this.far = make(nut(8, 5, 0), mat, true);
    this.dents = make(new THREE.PlaneGeometry(0.42, 0.42).rotateX(-Math.PI / 2), dent(), false); this.dents.renderOrder = 1;
    const ball = new THREE.Sphere(new THREE.Vector3(AT.x, this.y, AT.z), 13);
    for (const o of [this.near, this.far, this.dents]) o.boundingSphere = ball;
    // every nut its own brown, the same one on every page
    for (let i = 0; i < n; i++) { const a = this.chance(i, 1), b = this.chance(i, 2); C.setRGB(0.8 + 0.5 * a, 0.8 + 0.46 * a + 0.05 * b, 0.8 + 0.4 * a + 0.12 * b); this.near.setColorAt(i, C); this.far.setColorAt(i, C); }
    this.write(ctx.store.get('reef.page') % PAGES.length);
  }

  private chance(i: number, k: number): number { const s = Math.sin(i * 12.9898 + k * 78.233 + 1.7) * 43758.5453; return s - Math.floor(s); }

  private write(page: number): void {
    this.page = page; this.looked = 0;
    this.nuts = this.pages[page].map(([right, up], i) => {
      const x = AT.x - right + (this.chance(i, 3) - 0.5) * 0.035, z = AT.z + up + (this.chance(i, 4) - 0.5) * 0.035;
      // lying on their sides, the eyes any way round but seldom straight up
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.chance(i, 5) * 6.283, this.chance(i, 6) * 6.283, (this.chance(i, 7) - 0.4) * 1.5, 'YZX'));
      return { x, y: this.ctx.world.terrainAt(x, z), z, vx: 0, vz: 0, size: 0.93 + 0.17 * this.chance(i, 8), q };
    });
    for (const o of [this.near, this.far, this.dents]) o.count = this.nuts.length;
    this.nuts.forEach((_, i) => this.put(i));
    this.flush();
  }

  private put(i: number): void {
    const n = this.nuts[i], w = this.ctx.world;
    M.compose(V.set(n.x, n.y + R * n.size * 0.82, n.z), n.q, S.setScalar(n.size));
    this.near.setMatrixAt(i, M); this.far.setMatrixAt(i, M);
    N.set(w.terrainAt(n.x - 0.2, n.z) - w.terrainAt(n.x + 0.2, n.z), 0.4, w.terrainAt(n.x, n.z - 0.2) - w.terrainAt(n.x, n.z + 0.2)).normalize();
    M.compose(V.set(n.x, n.y + 0.006, n.z), Q.setFromUnitVectors(UP, N), S.setScalar(n.size));
    this.dents.setMatrixAt(i, M);
  }
  private flush(): void { for (const o of [this.near, this.far, this.dents]) o.instanceMatrix.needsUpdate = true; }

  update(dt: number): void {
    const { player: { pos: p }, camera, store } = this.ctx, cam = camera.position, seen = Math.hypot(cam.x - AT.x, cam.z - AT.z), d = Math.hypot(p.x - AT.x, p.z - AT.z), off = Math.hypot(seen, cam.y - this.y);
    this.near.visible = off < 24; this.far.visible = !this.near.visible && off < 420; this.dents.visible = off < 60;
    if (seen > AWAY && d > AWAY) {
      const read = store.get('reef.read');          // (the day after the one on which it was read, 0 while it was not)
      if (read && this.today() >= read) { const next = (this.page + 1) % PAGES.length; store.set('reef.page', next); store.set('reef.read', 0); this.write(next); }
    }
    if (off < 170 && !store.get('reef.read')) this.look(dt, off);
    if (d < 12 || this.rolling) this.kick(dt); else { this.lx = p.x; this.lz = p.z; }
  }

  /** It counts as read once it has been in view for a moment, from close by or from above. */
  private look(dt: number, off: number): void {
    const cam = this.ctx.camera;
    V.set(AT.x, this.y, AT.z).project(cam);
    const view = V.z < 1 && Math.abs(V.x) < 0.75 && Math.abs(V.y) < 0.8 && Math.asin(Math.min(1, (cam.position.y - this.y) / off)) > (off < 14 ? 0.08 : 0.2);
    if (!view) return;
    if ((this.looked += dt) < 1.5) return;
    const { store } = this.ctx;
    store.set('reef.read', this.today() + 1);
    if (this.page === PAGES.length - 1) store.add('reef.fizz', 1);
  }

  /** Feet that go through them send them rolling, and those knock on to the next. */
  private kick(dt: number): void {
    const { player: pl, world: w, audio } = this.ctx, p = pl.pos, step = Math.max(dt, 1e-3), fx = THREE.MathUtils.clamp((p.x - this.lx) / step, -8, 8), fz = THREE.MathUtils.clamp((p.z - this.lz) / step, -8, 8), pace = Math.hypot(fx, fz);
    this.lx = p.x; this.lz = p.z; this.quiet -= dt;
    let moved = false;
    for (let i = 0; i < this.nuts.length; i++) {
      const n = this.nuts[i], r = R * n.size, dx = n.x - p.x, dz = n.z - p.z, l = Math.hypot(dx, dz), room = 0.2 + r;
      if (l < room && p.y < n.y + 0.22 && p.y > n.y - 0.6) {
        const ux = l > 1e-3 ? dx / l : 1, uz = l > 1e-3 ? dz / l : 0, push = Math.max(0.5, (fx * ux + fz * uz) * 0.85 + pace * 0.1);
        n.x = p.x + ux * room; n.z = p.z + uz * room; n.vx = ux * push; n.vz = uz * push; moved = true;
        if (this.quiet < 0) { this.quiet = 0.16; audio.playAt('step_wood', n.x, n.y, n.z, Math.min(0.5, 0.14 + push * 0.07), 2.5, 22, 1.6 + 0.4 * Math.random()); }
      }
      const v = Math.hypot(n.vx, n.vz);
      if (v < 0.03) { n.vx = n.vz = 0; if (l < room) this.put(i); continue; }
      moved = true;
      for (let k = 0; k < this.nuts.length; k++) if (k !== i) {
        const o = this.nuts[k], ax = o.x - n.x, az = o.z - n.z, gap = Math.hypot(ax, az), touch = r + R * o.size;
        if (gap >= touch * 0.98 || gap < 1e-4) continue;
        const ux = ax / gap, uz = az / gap, hit = (n.vx - o.vx) * ux + (n.vz - o.vz) * uz;
        n.x -= ux * (touch - gap) * 0.5; n.z -= uz * (touch - gap) * 0.5;
        if (hit > 0.05) { n.vx -= ux * hit * 0.75; n.vz -= uz * hit * 0.75; o.vx += ux * hit * 0.7; o.vz += uz * hit * 0.7; }
      }
      const mx = n.vx * dt, mz = n.vz * dt, go = Math.hypot(mx, mz), y = w.terrainAt(n.x + mx, n.z + mz);
      if (y < 0.15 || w.blocked(n.x + mx, n.z + mz, r, y + 0.02)) { n.vx *= -0.3; n.vz *= -0.3; }
      else { n.x += mx; n.z += mz; if (go > 1e-6) n.q.premultiply(Q.setFromAxisAngle(V.set(mz / go, 0, -mx / go), go / r)); }
      n.y = w.terrainAt(n.x, n.z);
      const slow = Math.exp(-dt * 2.6);        // sand
      n.vx *= slow; n.vz *= slow;
      this.put(i);
    }
    this.rolling = moved;
    if (moved) this.flush();
  }
}
