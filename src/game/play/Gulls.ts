import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { PlayCtx, Toy } from './kit';
import { mulberry } from './kit';

/** A flock: where it circles, how high, how wide, how many. */
export interface GullSpot { x: number; y: number; z: number; r: number; n: number }
interface Gull { cx: number; cz: number; y: number; r: number; turn: number; phase: number; k: number }

const SIZE = 1.5, SEEN = 230;         // metres off at which a gull is no more than a speck
const M = new THREE.Matrix4(), W = new THREE.Matrix4(), R = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(SIZE, SIZE, SIZE);

/**
 * Sea gulls wheeling over the beaches, the pier and the wreck. Every bird of the island is one instance in three
 * batches (body, left wing, right wing), moved by hand: wide lazy circles, a few wing beats and then a long glide.
 */
export class Gulls implements Toy {
  private gulls: Gull[] = [];
  private body: THREE.InstancedMesh[]; private left: THREE.InstancedMesh[]; private right: THREE.InstancedMesh[];
  private flocks: GullSpot[];
  private cryAt = 8;

  constructor(private ctx: PlayCtx, flocks: GullSpot[]) {
    this.flocks = flocks;
    const rnd = mulberry(77);
    for (const f of flocks) for (let i = 0; i < f.n; i++) {
      this.gulls.push({ cx: f.x + (rnd() - 0.5) * f.r * 0.5, cz: f.z + (rnd() - 0.5) * f.r * 0.5, y: f.y + (rnd() - 0.5) * 8, r: f.r * (0.45 + rnd() * 0.6), turn: (rnd() < 0.5 ? -1 : 1) * (5.5 + rnd() * 2.5), phase: rnd() * 6.283, k: rnd() * 100 });
    }
    const n = Math.max(1, this.gulls.length);
    this.body = ctx.models.spawnMany('gullBody', n, 0xffffff, true); this.left = ctx.models.spawnMany('gullWingL', n, 0xffffff, true); this.right = ctx.models.spawnMany('gullWingR', n, 0xffffff, true);
    for (const m of [...this.body, ...this.left, ...this.right]) { m.castShadow = false; ctx.group.add(m); }
  }

  update(_dt: number, time: number, _input: Input | null): void {
    const cam = this.ctx.camera.position;
    let i = 0;
    for (const g of this.gulls) {
      if (Math.hypot(g.cx - cam.x, g.cz - cam.z) > SEEN) continue;
      // `turn` is metres a second along the circle, signed by the way round
      const r = g.r * (1 + 0.22 * Math.sin(time * 0.05 + g.k)), a = g.phase + time * g.turn / g.r;
      const dir = Math.sign(g.turn), climb = Math.cos(time * 0.17 + g.k);
      P.set(g.cx + Math.cos(a) * r, g.y + Math.sin(time * 0.17 + g.k) * 3, g.cz + Math.sin(a) * r);
      const yaw = Math.atan2(-Math.sin(a) * dir, Math.cos(a) * dir);
      // a burst of wing beats, then a glide with the wings held a little up
      const beat = Math.max(0, Math.sin(time * 0.31 + g.k * 3)) ** 0.5 * (climb > -0.2 ? 1 : 0.25);
      const wing = 0.16 + beat * 0.5 * Math.sin(time * 8.5 + g.k * 7) + 0.05 * Math.sin(time * 1.3 + g.k);
      M.compose(P, Q.setFromEuler(E.set(-climb * 0.08, yaw, -dir * 0.3, 'YXZ')), S);
      for (const m of this.body) m.setMatrixAt(i, M);
      W.multiplyMatrices(M, R.makeRotationZ(-wing).setPosition(-0.045, 0.02, 0));
      for (const m of this.left) m.setMatrixAt(i, W);
      W.multiplyMatrices(M, R.makeRotationZ(wing).setPosition(0.045, 0.02, 0));
      for (const m of this.right) m.setMatrixAt(i, W);
      i++;
    }
    for (const m of [...this.body, ...this.left, ...this.right]) { m.count = i; m.visible = i > 0; }
    for (const m of this.body) m.instanceMatrix.needsUpdate = true;
    for (const m of this.left) m.instanceMatrix.needsUpdate = true;
    for (const m of this.right) m.instanceMatrix.needsUpdate = true;
    // now and then the nearest flock calls
    if (time > this.cryAt) {
      this.cryAt = time + 7 + Math.random() * 12;
      const c = this.ctx.camera.position;
      let best: GullSpot | null = null, near = 170;
      for (const f of this.flocks) { const d = Math.hypot(f.x - c.x, f.z - c.z); if (d < near) { near = d; best = f; } }
      if (best) this.ctx.synth.gull(best.x + (Math.random() - 0.5) * best.r, best.y, best.z + (Math.random() - 0.5) * best.r);
    }
  }
}
