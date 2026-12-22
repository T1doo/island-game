import * as THREE from 'three';
import type { Player } from '../../player/Player';
import type { Offer } from '../Interact';
import type { PlayCtx, Toy } from './kit';
import { Walkup } from './walkup';

/** A bamboo wind chime on its hook at (x, y, z), over a floor at the given height. */
export interface ChimeSpot { x: number; y: number; z: number; floor: number }

const TUBES = 6, RING = 0.11, DROP = 0.22, NEAR = 0.5;
/** a five-note scale: whatever order the wind picks, it sounds well */
const NOTES = [1, 1.125, 1.25, 1.5, 1.667, 2];

/** Wind chimes under the eaves: the breeze stirs them now and then, a hand run through them sets them all ringing. */
export class Chimes implements Toy {
  private tubes: THREE.InstancedMesh[];
  private rings: THREE.InstancedMesh[];
  private swing: Float32Array; private speed: Float32Array;
  private wait: number[]; private strum: number[];
  private walk: Walkup;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private p = new THREE.Vector3(); private one = new THREE.Vector3(1, 1, 1);

  constructor(private ctx: PlayCtx, private spots: ChimeSpot[]) {
    this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y));
    const n = spots.length;
    this.tubes = n ? ctx.models.spawnMany('chimeTube', n * TUBES) : [];
    this.rings = n ? ctx.models.spawnMany('windChime', n) : [];
    ctx.group.add(...this.tubes, ...this.rings);
    this.swing = new Float32Array(n * TUBES); this.speed = new Float32Array(n * TUBES);
    this.wait = spots.map((_, i) => 2 + i * 1.7); this.strum = spots.map(() => -1);
    spots.forEach((_, i) => this.place(i, 0));
  }

  offer(player: Player): Offer | null {
    const p = player.pos;
    for (let i = 0; i < this.spots.length; i++) {
      const s = this.spots[i];
      if (Math.hypot(s.x - p.x, s.z - p.z) > 1.15 || Math.abs(p.y - s.floor) > 0.8 || this.strum[i] >= 0) continue;
      return {
        text: '拨响风铃', act: () => {
          const d = Math.hypot(s.x - p.x, s.z - p.z), yaw = d > 0.05 ? Math.atan2(s.x - p.x, s.z - p.z) : player.yaw;
          const x = s.x - Math.sin(yaw) * NEAR, z = s.z - Math.cos(yaw) * NEAR, near = this.ctx.world.blocked(x, z, 0.28, s.floor) ? { x: p.x, z: p.z } : { x, z };
          this.walk.start({ ...near, yaw }, () => { player.startPose('brush', { y: player.pos.y, yaw, duration: 1.35 }); this.strum[i] = 0; });
        },
      };
    }
    return null;
  }

  private hit(i: number, k: number, force: number): void {
    const s = this.spots[i];
    this.speed[i * TUBES + k] += force * (Math.random() < 0.5 ? -1 : 1);
    this.ctx.synth.ding(s.x, s.y - 0.4, s.z, 0.75 * NOTES[k], Math.min(1, force * 0.22));
  }

  private place(i: number, time: number): void {
    const s = this.spots[i], air = 0.02 * Math.sin(time * 0.9 + i) + 0.014 * Math.sin(time * 2.3 + i * 2);
    this.m.compose(this.p.set(s.x, s.y, s.z), this.q.setFromEuler(this.e.set(air, i, air * 0.7)), this.one);
    for (const r of this.rings) r.setMatrixAt(i, this.m);
    for (let k = 0; k < TUBES; k++) {
      const a = k / TUBES * Math.PI * 2, w = this.swing[i * TUBES + k] + air;
      this.p.set(s.x + Math.sin(a) * RING, s.y - DROP, s.z + Math.cos(a) * RING);
      this.m.compose(this.p, this.q.setFromEuler(this.e.set(w * Math.cos(a), 0, -w * Math.sin(a))), this.one);
      for (const t of this.tubes) t.setMatrixAt(i * TUBES + k, this.m);
    }
  }

  update(dt: number, time: number): void {
    this.walk.update(dt);
    const cam = this.ctx.camera.position;
    let near = false;
    for (let i = 0; i < this.spots.length; i++) {
      const s = this.spots[i];
      if (Math.hypot(cam.x - s.x, cam.z - s.z) > 70) continue;
      near = true;
      if ((this.wait[i] -= dt) < 0) {                                    // a breath of wind: one to three canes knock
        for (let k = 0, n = 1 + Math.floor(Math.random() * 3); k < n; k++) this.hit(i, Math.floor(Math.random() * TUBES), 0.7 + Math.random() * 0.8);
        this.wait[i] = 1.5 + Math.random() * 6;
      }
      if (this.strum[i] >= 0) {
        const from = Math.floor(Math.max(0, this.strum[i] - 0.3) / 0.085), to = Math.floor(Math.max(0, (this.strum[i] += dt) - 0.3) / 0.085);
        for (let k = from; k < Math.min(to, TUBES); k++) this.hit(i, k, 3.4);
        // the open hand runs along the canes from one side to the other
        const pl = this.ctx.player, t = this.strum[i], w = THREE.MathUtils.smoothstep(t, 0.05, 0.28) * (1 - THREE.MathUtils.smoothstep(t, 0.85, 1.1));
        if (pl.posing === 'brush' && w > 0) {
          const fx = Math.sin(pl.yaw), fz = Math.cos(pl.yaw), u = THREE.MathUtils.smoothstep(t, 0.24, 0.86) * 2 - 1, x = u * (RING + 0.09), z = -RING - 0.03;
          pl.character.reach('R', this.p.set(s.x + fz * x + fx * z, Math.min(s.y - DROP - 0.3, s.floor + 1.85), s.z - fx * x + fz * z), { palm: true, weight: w });
        }
        if (this.strum[i] > 1.6) this.strum[i] = -1;
      }
      for (let k = i * TUBES; k < (i + 1) * TUBES; k++) {
        this.speed[k] += (-55 * this.swing[k] - 1.3 * this.speed[k]) * dt; this.swing[k] += this.speed[k] * dt;
      }
      this.place(i, time);
    }
    for (const m of [...this.tubes, ...this.rings]) { m.visible = near; if (near) m.instanceMatrix.needsUpdate = true; }
  }
}
