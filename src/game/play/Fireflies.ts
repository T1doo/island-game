import * as THREE from 'three';
import type { Input } from '../../core/Input';
import { LAKE_CENTRE, LAKE_LEVEL, lakeEdge } from '../../world/Lake';
import { FIGURES, type Figure } from './flyFigures';
import { mulberry, type PlayCtx, type Toy } from './kit';

const Q = { x: 0, y: 0 };
const COUNT = 190, EXTRA = 32, REACH = 24;
/** Drawing over the lake: seconds one has to keep still, then coming together, holding, going apart; how tall it is, how far from the watcher. */
const STILL = 20, COME = 5.5, HOLD = 4.2, GO = 4.5, TALL = 3.5, AWAY = 9;

/** A firefly: where it hangs about, and the rhythm of its light. */
interface Fly { x: number; y: number; z: number; seed: number; beat: number; on: number }

/**
 * Fireflies in the rainforest after dark, and the shine round small flames (the lotus lanterns on the lake). No lights:
 * soft points added on top of the picture. A fixed number is moved along with the camera; by day they have no size.
 */
export class Fireflies implements Toy {
  private flies: Fly[] = []; private points: THREE.Points; private rnd = mulberry(909);
  private pos = new Float32Array((COUNT + EXTRA) * 3); private col = new Float32Array((COUNT + EXTRA) * 3); private size = new Float32Array(COUNT + EXTRA);
  private scale = { value: 600 }; private lit = false; private next = 0;
  /** other small flames: call `add` for each, with the strength of its light */
  flames: (add: (x: number, y: number, z: number, strength: number) => void) => void = () => {};

  /** what is being drawn: seconds into it (and whether they run on or back), its foot in the middle, the way to its right, and where each fly comes from and goes back to (x, y, z, whether it was there before) */
  private art: { f: Figure; t: number; way: number; x: number; z: number; rx: number; rz: number; from: [number, number, number, boolean][] } | null = null;
  /** seconds without a step beside the lake; where; whether this rest has had its answer */
  private still = 0; private stood = new THREE.Vector3(); private asked = false;

  constructor(private ctx: PlayCtx) {
    for (let i = 0; i < COUNT; i++) this.flies.push({ x: 0, y: -99, z: 0, seed: this.rnd() * 100, beat: 0.7 + this.rnd() * 0.8, on: 0 });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { uScale: this.scale },
      vertexShader: /* glsl */ `
        attribute float size; uniform float uScale; varying vec3 vColor;
        void main() {
          vColor = color;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float d = max(0.4, -mv.z);
          gl_PointSize = size <= 0.0 ? 0.0 : clamp(size * uScale / d, 2.5, 160.0);
          vColor *= smoothstep(0.5, 1.6, d);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        void main() {
          float d = clamp(1.0 - length(gl_PointCoord - 0.5) * 2.0, 0.0, 1.0);
          gl_FragColor = vec4(vColor * (d * d * d * 0.3 + pow(d, 14.0) * 1.6), 1.0);
        }`,
      vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false,
    }));
    this.points.frustumCulled = false; this.points.renderOrder = 12;
    g.setDrawRange(0, 1);                       // one point without size by day, so that its shader is ready before dusk
    ctx.group.add(this.points);
  }

  /** In the forest, over dry ground that is not too steep. */
  private home(x: number, z: number): boolean {
    const w = this.ctx.world;
    if (!(x > -430 && x < -112 && z > -226 && z < 172) && !(w.meta.zoneNames[w.zoneAt(x, z)] ?? '').includes('雨林')) return false;
    const y = w.terrainAt(x, z);
    return y > 2 && w.waterAt(x, z, 0) < y;
  }

  /** Whoever keeps still by the lake after dark is shown something. The first three times it is certain. */
  private watch(dt: number, night: number): void {
    const { player: pl, camera, store } = this.ctx, p = pl.pos;
    if (this.stood.distanceToSquared(p) > 0.04) {
      this.stood.copy(p); this.still = 0; this.asked = false;
      // they are shy: back the way they came, or a hurried end
      if (this.art && this.art.t < COME) this.art.way = -1.4;
      else if (this.art && this.art.t < COME + HOLD - 0.6) this.art.t = COME + HOLD - 0.6;
    }
    if (night < 0.9 || this.asked || this.art || (pl.state !== 'ground' && pl.state !== 'pose') || Math.abs(p.y - LAKE_LEVEL) > 4 || lakeEdge(p.x, p.z) > 8) return;
    if ((this.still += dt) < STILL) return;
    const dx = LAKE_CENTRE.x - p.x, dz = LAKE_CENTRE.z - p.z, d = Math.hypot(dx, dz), far = Math.min(AWAY, d), x = p.x + dx / d * far, z = p.z + dz / d * far, cx = x - camera.position.x, cz = z - camera.position.z, c = Math.hypot(cx, cz), m = camera.matrixWorld.elements;
    // not behind their back
    if (d < 4 || (-m[8] * cx - m[10] * cz) / (c * Math.hypot(m[8], m[10])) < 0.86) return;
    this.asked = true;
    const n = store.get('flies.drawn');
    if (n >= FIGURES.length && Math.random() > 0.45) return;
    const f = FIGURES[n % FIGURES.length];
    this.art = { f, t: 0, way: 1, x, z, rx: -cz / c, rz: cx / c, from: f.at.map((_, i) => {
      const o = this.flies[i], a = this.rnd() * 6.283, r = 3 + this.rnd() * 4;
      return o.y > -90 && Math.hypot(o.x - x, o.z - z) < 13 ? [o.x, o.y, o.z, true] : [x + Math.cos(a) * r, LAKE_LEVEL + 0.4 + this.rnd() * 2, z + Math.sin(a) * r, false];
    }) };
  }

  /** Fly `i` on its way into the drawing and out of it: returns its light. */
  private draw(i: number, k: number, time: number, own: number): number {
    const { f, t, x, z, rx, rz, from } = this.art!, [u, v] = f.at[i], [fx, fy, fz, was] = from[i], { pos } = this, late = (i * 0.618) % 1;
    const come = THREE.MathUtils.smootherstep(t, late * 1.8, COME - 0.9 + late * 0.9), go = THREE.MathUtils.smootherstep(t, COME + HOLD + late * 1.2, COME + HOLD + GO - 0.6), w = come * (1 - go);
    f.live(u, v, time, Q);
    const wob = 0.036, tx = x + rx * Q.x * TALL + wob * Math.sin(time * 1.9 + i * 2.4), ty = LAKE_LEVEL + 1.75 + Q.y * TALL + wob * Math.sin(time * 2.3 + i * 1.7), tz = z + rz * Q.x * TALL + wob * Math.cos(time * 1.7 + i);
    const sx = was ? pos[k] : fx + 0.6 * Math.sin(time * 0.5 + i), sy = was ? pos[k + 1] : fy + 0.2 * Math.sin(time * 0.6 + i * 2), sz = was ? pos[k + 2] : fz + 0.6 * Math.cos(time * 0.45 + i), arc = Math.sin(w * Math.PI) * (1.1 + late);
    pos[k] = sx + (tx - sx) * w + arc * Math.sin(i * 1.3 + w * 3); pos[k + 1] = sy + (ty - sy) * w + arc * 0.4 * Math.cos(i); pos[k + 2] = sz + (tz - sz) * w + arc * Math.cos(i * 1.3 + w * 3);
    return own * (was ? 1 - w : 0) + w * w * (0.74 + 0.26 * Math.sin(time * (1.6 + late) + i * 1.9)) + (was ? 0 : 0.35 * w * (1 - w));
  }

  update(dt: number, time: number, _input: Input | null): void {
    const h = this.ctx.hour(), night = THREE.MathUtils.clamp(Math.max((h - 18.4) / 1.1, (5.4 - h) / 0.9), 0, 1), cam = this.ctx.camera.position, w = this.ctx.world, g = this.points.geometry;
    if (night <= 0 && !this.lit) return;
    this.lit = night > 0;
    this.scale.value = this.ctx.viewHeight() / (2 * Math.tan(THREE.MathUtils.degToRad(this.ctx.camera.fov) / 2));
    const { pos, col, size } = this;
    this.watch(dt, night);
    if (this.art) {
      const was = this.art.t, t = this.art.t += dt * this.art.way;
      if (was < COME && t >= COME) this.ctx.store.set('flies.drawn', this.ctx.store.get('flies.drawn') + 1);
      if (t < 0 || t > COME + HOLD + GO) this.art = null;
    }
    const busy = this.art ? this.art.f.at.length : 0;
    // a few of them look for a new place each frame when the camera has left them behind
    for (let k = 0; k < 12; k++) {
      const f = this.flies[this.next = (this.next + 1) % COUNT];
      if (this.next < busy) continue;
      if (Math.hypot(f.x - cam.x, f.z - cam.z) < REACH && f.y > -90 && Math.abs(f.y - cam.y) < 22) continue;
      const a = this.rnd() * 6.283, d = REACH * Math.sqrt(0.02 + 0.96 * this.rnd()), x = cam.x + Math.cos(a) * d, z = cam.z + Math.sin(a) * d;
      f.on = 0;
      if (this.home(x, z)) { f.x = x; f.z = z; f.y = w.terrainAt(x, z) + 0.35 + this.rnd() ** 1.6 * 2.1; } else f.y = -99;
    }
    this.flies.forEach((f, i) => {
      const k = i * 3, s = f.seed, t = time * 0.35;
      if (f.y > -90) f.on = Math.min(1, f.on + dt * 0.7);
      pos[k] = f.x + 0.9 * Math.sin(t * f.beat + s) + 0.35 * Math.sin(t * 2.3 + s * 3); pos[k + 1] = f.y + 0.28 * Math.sin(t * 1.7 + s * 2); pos[k + 2] = f.z + 0.9 * Math.cos(t * 0.9 * f.beat + s * 1.7);
      let glow = f.on * night * Math.max(0, Math.sin(time * f.beat + s * 5)) ** 2;
      const own = glow;
      if (i < busy) glow = this.draw(i, k, time, own) * night;
      col[k] = 0.72 * glow; col[k + 1] = 1.0 * glow; col[k + 2] = 0.22 * glow;
      size[i] = glow > 0.01 ? 0.42 : 0;
    });
    let n = COUNT;
    this.flames((x, y, z, strength) => {
      if (n >= COUNT + EXTRA) return;
      const k = n * 3, v = strength * night * (0.86 + 0.14 * Math.sin(time * 5.3 + n * 2.1));
      pos[k] = x; pos[k + 1] = y; pos[k + 2] = z; col[k] = 1.0 * v; col[k + 1] = 0.45 * v; col[k + 2] = 0.34 * v; size[n] = 1.5; n++;
    });
    g.setDrawRange(0, this.lit ? n : 1);
    if (!this.lit) size[0] = 0;
    for (const a of ['position', 'color', 'size']) g.getAttribute(a).needsUpdate = true;
  }
}
