import * as THREE from 'three';
import { addInstanceAnim, seaMaterial } from '../../sea/material';
import { fish, FISH, fishSkin, turtle } from '../../sea/faunaModels';
import { LAGOON } from '../../world/Harbor';
import { SWIM_RAFT } from '../../world/Sites';
import type { PlayCtx, Toy } from './kit';

const smooth = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const FISHES = 9, SHOW = 45;
/** The pavilion on the lagoon: its middle, and where the feet of whoever sits at the edge hang over the water. */
const HALL = { x: LAGOON.x, z: LAGOON.z + LAGOON.mid }, FEET = { x: LAGOON.x + LAGOON.apothem + 0.26, z: LAGOON.z + LAGOON.mid + LAGOON.toes };
/** Where the turtle comes up beside the bathing platform (between piles, ladder and springboard), and the way it faces. */
const SIDES = [[2.42, -0.3, -Math.PI / 2], [1.15, 2.42, Math.PI], [-1.15, 2.42, Math.PI], [-2.42, 1.2, Math.PI / 2]] as const;
const TURTLE = 1.3, LIE = 20, UP = 3.2, STAY = 9.5, DOWN = 2.8;

interface Fish { x: number; y: number; z: number; vx: number; vz: number; yaw: number; pitch: number }

/** Those who come when somebody keeps still: small fish round a pair of feet, a turtle beside the bathing platform. */
export class Callers implements Toy {
  private shoal: THREE.InstancedMesh; private fishes: Fish[] = [];
  private mode: 'none' | 'feet' | 'follow' | 'leave' = 'none'; private since = 0; private sat = 0; private tickled = 0;
  private turn = 1; private angle = 0; private luck = 0; private met = false;
  private guest: THREE.InstancedMesh; private lain = 0; private rise = -1; private side = 0; private blown = false; private willing = 0; private seen = false;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private p = new THREE.Vector3(); private s = new THREE.Vector3();

  constructor(private ctx: PlayCtx) {
    const d = FISH.sergeant;
    this.shoal = new THREE.InstancedMesh(fish(d), seaMaterial({ motion: 'fish', twoSided: true, sheen: 0.35, caustics: 0.8, skin: fishSkin(d) }), FISHES);
    addInstanceAnim(this.shoal, (i) => [i * 1.7, 0.6, 6.283 / (d.len * 1.25), d.len * 0.1]);
    for (let i = 0; i < FISHES; i++) this.fishes.push({ x: 0, y: -2, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0 });
    this.guest = new THREE.InstancedMesh(turtle(), seaMaterial({ motion: 'flipper', twoSided: true, sheen: 0.1, caustics: 0.8, pattern: 'scutes' }), 1);
    addInstanceAnim(this.guest, () => [0.4, 0.12, 6.283 / 1.25, 0.1]);
    for (const o of [this.shoal, this.guest]) { o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.frustumCulled = false; o.visible = false; ctx.group.add(o); }
    this.met = ctx.store.get('toes') > 0; this.seen = ctx.store.get('nose') > 0;
  }

  update(dt: number, time: number): void {
    this.feet(dt, time);
    this.nose(dt, time);
  }

  // ---------------------------------------------------------------- fish at the feet
  private feet(dt: number, time: number): void {
    const pl = this.ctx.player, dx = pl.pos.x - HALL.x, dz = pl.pos.z - HALL.z, near = Math.hypot(dx, dz);
    if (near > 30) { this.mode = 'none'; this.shoal.visible = false; this.sat = 0; return; }
    const sitting = pl.posing === 'chair' && Math.hypot(pl.pos.x - FEET.x, pl.pos.z - FEET.z) < 0.7;
    if (sitting) { if (this.sat === 0) this.luck = Math.random(); this.sat += dt; } else this.sat = 0;
    const go = (m: typeof this.mode) => { this.mode = m; this.since = 0; };
    this.since += dt;
    if (sitting && this.sat > 5 && (this.mode === 'none' || this.mode === 'leave') && (!this.met || this.luck < 0.65)) {
      if (this.mode === 'none') this.fishes.forEach((f, i) => { const a = -1.2 + 2.4 * (i / (FISHES - 1)); f.x = FEET.x + Math.cos(a) * (4 + (i % 3)); f.z = FEET.z + Math.sin(a) * (4 + (i % 3)); f.y = -1.3; f.vx = f.vz = 0; });
      go('feet'); this.tickled = 0;
      if (!this.met) { this.met = true; this.ctx.store.add('toes'); }
    } else if (this.mode === 'feet' && !sitting) { go('follow'); this.angle = Math.atan2(dz, dx); }
    else if (this.mode === 'follow' && (near > LAGOON.apothem + 1.2 || this.since > SHOW)) go('leave');
    else if (this.mode === 'leave' && this.since > 7) this.mode = 'none';
    this.shoal.visible = this.mode !== 'none';
    if (this.mode === 'none') return;

    if (this.mode === 'follow' && near > 0.8) {
      const a = Math.atan2(dz, dx), step = wrap(a - this.angle);
      if (Math.abs(step) > 0.02) this.turn = Math.sign(step);
      this.angle += clamp(step, -1.1 * dt, 1.1 * dt);            // no faster than they can swim round
    }
    let kiss = 0;
    this.fishes.forEach((f, i) => {
      let tx: number, tz: number, ty: number, top = 1.1;
      const sea = this.ctx.world.waterAt(f.x, f.z, time);
      if (this.mode === 'feet') {
        // half a ring round the toes, each darting in for a nibble in its own time
        const a = -1.35 + 2.7 * (i / (FISHES - 1)) + 0.12 * Math.sin(time * 0.7 + i), bite = Math.pow(0.5 + 0.5 * Math.sin(time * (1.1 + 0.13 * (i % 4)) + i * 2.4), 6), r = 0.42 - 0.27 * bite + 0.05 * (i % 3);
        tx = FEET.x + Math.cos(a) * r; tz = FEET.z + Math.sin(a) * r; ty = sea - 0.09 + 0.05 * bite;
        if (this.since > 4) kiss = Math.max(kiss, bite);
      } else if (this.mode === 'follow') {
        const a = this.angle - this.turn * i * 0.085, r = LAGOON.apothem + 0.85, x = Math.cos(a) * r, z = Math.sin(a) * r;
        tx = HALL.x + x; tz = HALL.z + z; top = 3.6;
        ty = z > 1.6 && Math.abs(x) < 1.7 ? -1.05 : sea - 0.09;               // under the steps
      } else {
        const a = Math.atan2(f.z - HALL.z, f.x - HALL.x) + 0.3 * Math.sin(i * 3.1);
        tx = HALL.x + Math.cos(a) * 14; tz = HALL.z + Math.sin(a) * 14; ty = -2.2; top = 1.6;
      }
      const ex = tx - f.x, ez = tz - f.z, d = Math.hypot(ex, ez) || 1e-6, v = Math.min(top, d * 3.2), k = 1 - Math.exp(-dt * 6);
      f.vx += (ex / d * v - f.vx) * k; f.vz += (ez / d * v - f.vz) * k;
      f.x += f.vx * dt; f.z += f.vz * dt;
      const was = f.y; f.y += (Math.max(ty, this.ctx.world.terrainAt(f.x, f.z) + 0.12) - f.y) * (1 - Math.exp(-dt * 2.2));
      const pace = Math.hypot(f.vx, f.vz), still = this.mode === 'feet' && d < 0.35, want = still ? Math.atan2(FEET.x - f.x, FEET.z - f.z) : Math.atan2(f.vx, f.vz);
      if (still || pace > 0.05) f.yaw += wrap(want - f.yaw) * (1 - Math.exp(-dt * 7));
      const nod = still ? 0.45 : clamp((f.y - was) / Math.max(dt, 1e-4) / Math.max(pace, 0.4), -0.6, 0.6);
      f.pitch += (nod - f.pitch) * (1 - Math.exp(-dt * 5));
      this.q.setFromEuler(this.e.set(-f.pitch, f.yaw, 0));
      this.shoal.setMatrixAt(i, this.m.compose(this.p.set(f.x, f.y, f.z), this.q, this.s.setScalar(1.05 + 0.09 * (i % 5))));
    });
    this.shoal.instanceMatrix.needsUpdate = true;
    // the toes curl
    this.tickled += ((this.mode === 'feet' ? kiss : 0) - this.tickled) * (1 - Math.exp(-dt * 9));
    if (sitting && this.tickled > 0.01) for (const [k, side] of ['l', 'r'].entries()) {
      const bone = pl.character.bone(`foot_${side}`);
      if (bone) bone.rotateX(this.tickled * (0.22 + 0.16 * Math.sin(time * 13 + k * 2)));
    }
  }

  // ---------------------------------------------------------------- a nose over the edge
  private nose(dt: number, time: number): void {
    const pl = this.ctx.player, x = pl.pos.x - SWIM_RAFT.x, z = pl.pos.z - SWIM_RAFT.z;
    const lying = (pl.posing === 'lie' || pl.posing === 'e_belly') && Math.abs(x) < SWIM_RAFT.half && Math.abs(z) < SWIM_RAFT.half && pl.pos.y > 0.5;
    if (lying) { if (this.lain === 0) this.willing = Math.random(); this.lain += dt; } else this.lain = 0;
    if (this.rise < 0) {
      if (!(this.lain > LIE && this.lain - dt <= LIE && (!this.seen || this.willing < 0.5))) return;
      const head = pl.character.bone('Head')?.getWorldPosition(this.p) ?? this.p.copy(pl.pos);
      let best = 1e9;
      SIDES.forEach((s, i) => { const d = Math.hypot(head.x - SWIM_RAFT.x - s[0], head.z - SWIM_RAFT.z - s[1]); if (d < best) { best = d; this.side = i; } });
      this.rise = 0; this.blown = false;
      this.guest.visible = true;
    }
    this.rise += dt;
    if (!lying && this.rise < UP + STAY) this.rise = Math.max(this.rise, UP + STAY);          // whoever gets up has scared it
    const t = this.rise, up = smooth(t, 0, UP) * (1 - smooth(t, UP + STAY, UP + STAY + DOWN)), [sx, sz, yaw] = SIDES[this.side];
    if (t > UP + STAY + DOWN) { this.rise = -1; this.guest.visible = false; return; }
    if (t > UP + 0.6 && !this.seen) { this.seen = true; this.ctx.store.add('nose'); }
    const fx = Math.sin(yaw), fz = Math.cos(yaw), out = (1 - up) * 0.9, wx = SWIM_RAFT.x + sx - fx * out, wz = SWIM_RAFT.z + sz - fz * out, sea = this.ctx.world.waterAt(wx, wz, time) * 0.5;
    const look = smooth(t, UP + 0.4, UP + 1.6), breath = Math.exp(-(((t - UP - 4) / 0.35) ** 2));
    this.q.setFromEuler(this.e.set(-(0.35 + 0.87 * up) + 0.05 * Math.sin(time * 1.4) + 0.05 * breath, yaw + look * 0.12 * Math.sin((t - UP) * 0.8), look * 0.07 * Math.sin((t - UP) * 1.1)));
    this.guest.setMatrixAt(0, this.m.compose(this.p.set(wx, THREE.MathUtils.lerp(-1.7, 0.16, up) + sea * up + 0.03 * breath, wz), this.q, this.s.setScalar(TURTLE)));
    this.guest.instanceMatrix.needsUpdate = true;
    if (!this.blown && t > UP + 4) { this.blown = true; this.ctx.synth.puff(wx + fx * 0.4, 1.1, wz + fz * 0.4, 1.3); }
  }
}
