import * as THREE from 'three';
import { G } from '../../render/globals';
import { Builder } from '../../sea/geo';
import type { Valley } from '../../world/phoenix/Valley';
import type { PlayCtx } from '../play/kit';

/** How many petals can be under way at once, how near the crowns they fall from must be, and how long one lies before it is gone. */
const MANY = 900, NEAR = 20, LIE = 5;
const REDS = [0xf0431e, 0xff6a35, 0xe8391c, 0xff8a4a, 0xf0431e, 0xffa070], GOLDS = [0xffc61c, 0xffdc4e, 0xf5ad0e];

/** One petal of a flame tree, white, to be given its colour: like a spoon, seen from both sides. */
function petal(): THREE.BufferGeometry {
  const b = new Builder(), rows = [[-0.5, 0.08, 0], [-0.2, 0.3, 0.05], [0.15, 0.47, 0.08], [0.38, 0.38, 0.05], [0.5, 0.12, 0.02]];
  for (const under of [false, true]) b.sheet(5, 3, (j, i) => { const [t, half, up] = rows[j], v = i - 1; return b.vert([v * half * 0.05, (up + 0.07 * v * v) * 0.05 - (under ? 0.0006 : 0), t * 0.056], under ? [0.78, 0.78, 0.78] : [0.7 + 0.3 * j / 4, 0.7 + 0.3 * j / 4, 0.7 + 0.3 * j / 4]); }, !under);
  return b.build();
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();

/** What flutters right before the eyes would fill the picture: it is let shrink away there. Those further off are drawn larger, or they would be lost against the leaves. */
const seen = (cam: THREE.Vector3, p: THREE.Vector3): number => { const q = cam.distanceToSquared(p); return THREE.MathUtils.smoothstep(q, 0.12, 0.7) * (1 + 2.2 * THREE.MathUtils.smoothstep(q, 5, 110)); };

/** Petals in the air over 凤凰花谷: a few on a calm day, clouds of them in a gust, and whatever is thrown up or shaken loose. They land, lie a while and are gone. */
export class PetalFall {
  private meshes: THREE.InstancedMesh[];
  private n = 0;
  /** x, y, z, vx, vy, vz, turn, phase, size, floor, age on the ground (-1 in the air, less while it appears), until the ground is felt for again */
  private d = new Float32Array(MANY * 12);
  private color = new Float32Array(MANY * 3);
  private due = 0; private look = 0;
  private crowns: Valley['crowns'] = [];

  constructor(private ctx: PlayCtx, private valley: Valley) {
    ctx.models.add('flamePetal', petal);
    this.meshes = ctx.models.spawnMany('flamePetal', MANY);
    for (const m of this.meshes) { m.count = 0; m.visible = m.castShadow = m.frustumCulled = false; ctx.group.add(m); }
  }

  /** Let one go at (x, y, z) with a speed of its own. */
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, gold: number): void {
    if (this.n >= MANY) return;
    const o = this.n * 12, d = this.d, kind = Math.random() < gold ? GOLDS : REDS;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz; d[o + 6] = Math.random() * 6.3; d[o + 7] = Math.random() * 6.3; d[o + 8] = 0.85 + Math.random() * 0.45; d[o + 9] = -1e3; d[o + 10] = -1; d[o + 11] = 0;
    C.set(kind[Math.floor(Math.random() * kind.length)]).multiplyScalar(1.35).toArray(this.color, this.n * 3);
    this.n++;
    this.paint = true;
  }
  private paint = false;

  /** A handful thrown up from between two hands. */
  burst(at: THREE.Vector3, yaw: number, gold: number, count: number): void {
    // room for them, if the wind has filled the air: those that lie on the ground go first
    for (let i = this.n - 1; i >= 0 && this.n > MANY - count; i--) if (this.d[i * 12 + 10] >= 0) this.drop(i);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * 6.283, r = Math.sqrt(Math.random()), out = r * 2.6, up = 3.9 - 1.3 * r * r + Math.random() * 1.2;
      this.add(at.x + Math.cos(a) * r * 0.1, at.y + Math.random() * 0.06, at.z + Math.sin(a) * r * 0.1, Math.cos(a) * out + Math.sin(yaw) * 0.55, up, Math.sin(a) * out + Math.cos(yaw) * 0.55, gold);
    }
  }

  /** What comes down when a limb is shaken: from round (x, z) at height y. */
  shake(x: number, y: number, z: number, wide: number, count: number, gold: number): void {
    for (let i = 0; i < count; i++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * wide; this.add(x + Math.cos(a) * r, y + Math.random() * 1.2, z + Math.sin(a) * r, 0, -0.3, 0, gold); }
  }

  /** One more on its way down with the wind (wx, wz), at any height, where one is looking and not far from a crown. */
  private blown(cam: THREE.Vector3, wx: number, wz: number): void {
    const e = this.ctx.camera.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1, a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 10, x = cam.x - e[8] / l * 9 - wx + Math.cos(a) * r, z = cam.z - e[10] / l * 9 - wz + Math.sin(a) * r;
    const c = this.crowns.find((q) => Math.hypot(q.x - x, q.z - z) < q.r + 6);
    if (!c) return;
    const g = this.ctx.world.terrainAt(x, z), o = this.n * 12;
    this.add(x, g + 0.8 + Math.random() * Math.max(1, Math.min(6, c.y + 1 - g)), z, wx, -0.7, wz, c.gold);
    this.d[o + 10] = -1.4;        // it grows out of nothing in 0.4 s
  }

  private drop(i: number): void {
    const l = --this.n;
    if (i !== l) { this.d.copyWithin(i * 12, l * 12, l * 12 + 12); this.color.copyWithin(i * 3, l * 3, l * 3 + 3); }
    this.paint = true;
  }

  update(dt: number, time: number): void {
    const cam = this.ctx.camera.position, wind = G.uWind.value, gust = THREE.MathUtils.smoothstep(wind.y, 0.36, 0.62);
    const wx = wind.x * (0.5 + 2.1 * wind.y), wz = wind.z * (0.5 + 2.1 * wind.y);
    this.valley.blow(dt, wind.y);
    if ((this.look -= dt) <= 0) {
      this.look = 0.7;
      this.crowns = this.valley.group.visible ? this.valley.crowns.filter((c) => Math.hypot(c.x - cam.x, c.z - cam.z) < NEAR + c.r) : [];
    }
    if (this.crowns.length) {
      this.due = Math.min(6, this.due + dt * (Math.min(this.crowns.length, 8) / 8) * (9 + 170 * gust));
      while (this.due >= 1) {
        this.due--;
        if (this.n < MANY - 60) this.blown(cam, wx, wz);      // (sixty are kept back for a handful)
      }
    }
    const { d, n } = this;
    if (!n) { if (this.meshes[0]?.visible) for (const m of this.meshes) m.visible = false; return; }
    for (let i = this.n - 1; i >= 0; i--) {
      const o = i * 12;
      if (d[o + 10] >= 0) { d[o + 10] += dt * (1 + 2.5 * gust); if (d[o + 10] > LIE + d[o + 7]) this.drop(i); continue; }
      if ((d[o + 11] -= dt) <= 0) { const w = this.ctx.world; d[o + 9] = w.groundAt(d[o], d[o + 2], d[o + 1] + 0.2) + 0.012; d[o + 11] = d[o + 1] - d[o + 9] > 2 ? 0.8 : 0.16; }
      if (d[o + 10] < -1) d[o + 10] = Math.min(-1, d[o + 10] + dt);
      // they tumble: now flat and slow, now on edge and faster, and slip to one side
      const f = d[o + 7] + time * (2.3 + 0.7 * d[o + 8]), k = 1 - Math.exp(-dt * 2.3);
      d[o + 3] += (wx + Math.sin(f) * 0.62 - d[o + 3]) * k; d[o + 5] += (wz + Math.cos(f * 0.83 + 1) * 0.62 - d[o + 5]) * k; d[o + 4] += (-0.78 - 0.34 * Math.sin(f * 2) - d[o + 4]) * k;
      d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt; d[o + 6] += dt * (1.2 + d[o + 8]);
      if (d[o + 1] <= d[o + 9]) { d[o + 1] = d[o + 9]; d[o + 10] = 0; }
    }
    for (let i = 0; i < this.n; i++) {
      const o = i * 12, lies = d[o + 10] >= 0, f = d[o + 7] + time * (2.3 + 0.7 * d[o + 8]);
      if (lies) E.set(0.1 * Math.sin(d[o + 7] * 5), d[o + 6], 0.1 * Math.cos(d[o + 7] * 3), 'YXZ'); else E.set(Math.sin(f) * 0.95, d[o + 6], Math.cos(f * 0.83) * 0.95, 'YXZ');
      M.compose(P.set(d[o], d[o + 1], d[o + 2]), Q.setFromEuler(E), S.setScalar(d[o + 8] * seen(cam, P) * (lies ? 1 - THREE.MathUtils.smoothstep(d[o + 10], LIE + d[o + 7] - 1.2, LIE + d[o + 7]) : Math.min(1, 1 + (d[o + 10] + 1) / 0.4))));
      for (const m of this.meshes) m.setMatrixAt(i, M);
    }
    for (const m of this.meshes) {
      m.count = this.n; m.visible = this.n > 0; m.instanceMatrix.needsUpdate = true;
      if (this.paint && m.instanceColor) { (m.instanceColor.array as Float32Array).set(this.color.subarray(0, this.n * 3)); m.instanceColor.needsUpdate = true; }
    }
    this.paint = false;
  }
}

/** A double handful of petals as they lie in cupped hands, about 14 cm across; the origin is the hollow of the hands. */
export function handful(gold: boolean): THREE.BufferGeometry {
  const b = new Builder(), kinds = gold ? GOLDS : REDS;
  let seed = gold ? 5 : 11;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let k = 0; k < 62; k++) {
    const a = k * 2.39996, r = 0.078 * Math.sqrt((k + 0.5) / 62), up = 0.034 * (1 - (r / 0.085) ** 2) + 0.006 * rnd() - 0.004, from = b.count, c = new THREE.Color(kinds[Math.floor(rnd() * kinds.length)]).multiplyScalar(0.8 + 0.25 * rnd()), L = 0.04 + 0.014 * rnd();
    for (const under of [false, true]) b.sheet(6, 4, (j, i) => { const t = [-0.5, -0.28, 0, 0.24, 0.41, 0.5][j], v = i / 1.5 - 1, half = [0.07, 0.24, 0.42, 0.48, 0.36, 0.12][j], g = 0.72 + 0.28 * j / 5; return b.vert([v * half * L, 0.1 * L * v * v - (under ? 0.0006 : 0), t * L], [c.r * g, c.g * g, c.b * g]); }, !under);
    b.transform(from, { x: Math.cos(a) * r, y: up, z: Math.sin(a) * r, yaw: rnd() * 6.3, tiltX: (rnd() - 0.5) * 1.1 + Math.sin(a) * r * 5, tiltZ: (rnd() - 0.5) * 1.1 - Math.cos(a) * r * 5 });
  }
  return b.build();
}
