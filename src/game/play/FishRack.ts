import * as THREE from 'three';
import type { Player } from '../../player/Player';
import type { Offer } from '../Interact';
import type { PlayCtx, Toy } from './kit';
import { Walkup } from './walkup';

/** A drying frame (`fishRack` in tools/blender/scenery_yard.py), standing at (x, y, z) and worked from the side it faces. */
export interface RackSpot { x: number; y: number; z: number; yaw: number }

const HOOKS = 6, HOOK = { x: -0.95, step: 0.38, y: 1.39, z: 0.225 }, TRAY = { y: 0.74, z: 0.18 }, STAND = 0.86;
/** seconds: hands down on the fish, up at the hook, let go; how long a fish takes to dry */
const GRAB = 0.5, HUNG = 1.3, DONE = 1.75, DRY = 45;
const smooth = THREE.MathUtils.smoothstep;

/** Fish set out to dry: take one from the tray and hang it on a free hook. The sun turns it golden; a full rail can be taken down. */
export class FishRack implements Toy {
  /** for every hook: seconds in the sun, or -1 while it is free */
  private sun: number[]; private sway: number[]; private speed: number[];
  private raw: THREE.InstancedMesh[]; private dry: THREE.InstancedMesh[];
  private work: { rack: number; hook: number; t: number; take: boolean } | null = null;
  private walk: Walkup;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private p = new THREE.Vector3(); private s = new THREE.Vector3();

  constructor(private ctx: PlayCtx, private spots: RackSpot[]) {
    const n = spots.length * HOOKS;
    this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y));
    this.sun = new Array(n).fill(-1); this.sway = new Array(n).fill(0); this.speed = new Array(n).fill(0);
    this.raw = n ? ctx.models.spawnMany('rawFish', n) : []; this.dry = n ? ctx.models.spawnMany('dryFish', n) : [];
    ctx.group.add(...this.raw, ...this.dry);
    for (let i = 0; i < n; i++) this.place(i, 0);
  }

  /** From the frame's coordinates to the island's, into `p`. */
  private at(rack: number, x: number, y: number, z: number): THREE.Vector3 {
    const r = this.spots[rack], c = Math.cos(r.yaw), s = Math.sin(r.yaw);
    return this.p.set(r.x + c * x + s * z, r.y + y, r.z - s * x + c * z);
  }

  offer(player: Player): Offer | null {
    if (this.work || this.walk.busy) return null;
    for (let i = 0; i < this.spots.length; i++) {
      const r = this.spots[i], c = Math.cos(r.yaw), s = Math.sin(r.yaw), dx = player.pos.x - r.x, dz = player.pos.z - r.z, x = c * dx - s * dz, z = s * dx + c * dz;
      if (Math.abs(x) > 1.6 || z < 0.4 || z > 1.8 || Math.abs(player.pos.y - r.y) > 0.8) continue;
      const row = this.sun.slice(i * HOOKS, (i + 1) * HOOKS), free = row.findIndex((v) => v < 0);
      if (free >= 0) return { text: '挂一条鱼晾晒', act: () => this.start(i, free, false) };
      if (row.every((v) => v > DRY)) return { text: '收下晒好的鱼干', act: () => this.start(i, 0, true) };
    }
    return null;
  }

  private start(rack: number, hook: number, take: boolean): void {
    const pl = this.ctx.player, yaw = this.spots[rack].yaw + Math.PI, x = take ? 0 : HOOK.x + HOOK.step * hook, to = this.at(rack, x, 0, STAND);
    this.walk.start({ x: to.x, z: to.z, yaw }, () => {
      pl.startPose('idle', { y: pl.pos.y, yaw, duration: take ? 2.2 : DONE + 0.25 });
      this.ctx.face(yaw, 0.12, 0.5);
      this.work = { rack, hook, t: 0, take };
    });
  }

  private place(i: number, time: number): void {
    const rack = Math.floor(i / HOOKS), hook = i % HOOKS, sun = this.sun[i], w = this.work;
    const held = w && !w.take && w.rack === rack && w.hook === hook && w.t < HUNG ? w.t : -1;
    const lift = held < 0 ? 1 : smooth(held, GRAB, HUNG - 0.12), air = 0.03 * Math.sin(time * 1.3 + i * 1.9) + this.sway[i];
    // it lies on its side in the tray and swings upright on the way to the hook
    this.at(rack, HOOK.x + HOOK.step * hook, THREE.MathUtils.lerp(TRAY.y, HOOK.y, lift), THREE.MathUtils.lerp(TRAY.z - 0.12, HOOK.z, lift) + 0.16 * Math.sin(lift * Math.PI));
    this.q.setFromEuler(this.e.set(air - (1 - lift) * 1.45, this.spots[rack].yaw + 0.25 * Math.sin(i * 2.7), 0));
    const shown = sun >= 0 || held >= GRAB;
    for (const [list, on] of [[this.raw, shown && sun < DRY], [this.dry, shown && sun >= DRY]] as const) {
      this.m.compose(this.p, this.q, this.s.setScalar(on ? 1 : 0));
      for (const im of list) im.setMatrixAt(i, this.m);
    }
  }

  /** Both hands to one place, a little apart. */
  private hands(rack: number, x: number, y: number, z: number, apart: number, weight: number): void {
    const c = this.ctx.player.character;
    // the player looks at the frame: their left hand is on its +X side
    for (const s of [1, -1]) c.reach(s > 0 ? 'L' : 'R', this.at(rack, x + s * apart, y, z), { palm: true, weight });
  }

  update(dt: number, time: number): void {
    this.walk.update(dt);
    const w = this.work, pl = this.ctx.player;
    if (w) {
      const before = w.t;
      w.t = pl.posing === 'idle' ? w.t + dt : 99;                 // walked away in the middle of it: the fish is on its hook all the same
      const { t } = w, i = w.rack * HOOKS + w.hook, x = HOOK.x + HOOK.step * w.hook;
      if (w.take) {
        // along the rail, one hook after the other
        const from = Math.floor(Math.max(0, before - 0.35) / 0.24), to = Math.min(HOOKS, Math.floor(Math.max(0, t - 0.35) / 0.24));
        for (let k = from; k < to; k++) { this.sun[w.rack * HOOKS + k] = -1; this.rustle(w.rack, HOOK.x + HOOK.step * k); }
        if (t < 2.1) this.hands(w.rack, THREE.MathUtils.lerp(-0.42, 0.42, smooth(t, 0.35, 1.8)), 1.2, 0.32, 0.12, smooth(t, 0.05, 0.35) * (1 - smooth(t, 1.75, 2.05)));
        if (t >= 2.1) {
          this.work = null;
          const n = this.ctx.store.add('fish.dried', HOOKS);
          this.ctx.notify(n === HOOKS ? '六条鱼干，晒得金黄，收进渔家的筐里了' : `又收了六条，你一共晒了 ${n} 条鱼干`);
        }
      } else {
        const up = smooth(t, GRAB, HUNG - 0.12);
        if (t < DONE) this.hands(w.rack, x, THREE.MathUtils.lerp(TRAY.y, HOOK.y - 0.13, up), THREE.MathUtils.lerp(TRAY.z + 0.05, HOOK.z + 0.03, up) + 0.16 * Math.sin(up * Math.PI), 0.07, smooth(t, 0.02, GRAB - 0.08) * (1 - smooth(t, HUNG + 0.05, DONE)));
        if (before < GRAB && t >= GRAB) this.rustle(w.rack, x);
        if (t >= HUNG && this.sun[i] < 0) { this.sun[i] = 0; this.speed[i] = 1.6; this.rustle(w.rack, x); }
        if (t >= DONE) this.work = null;
      }
    }
    const cam = this.ctx.camera.position;
    let near = false;
    for (let r = 0; r < this.spots.length; r++) near ||= Math.hypot(cam.x - this.spots[r].x, cam.z - this.spots[r].z) < 80;
    for (let i = 0; i < this.sun.length; i++) {
      if (this.sun[i] >= 0) this.sun[i] += dt;
      this.speed[i] += (-38 * this.sway[i] - 2.2 * this.speed[i]) * dt; this.sway[i] += this.speed[i] * dt;
      if (near) this.place(i, time);
    }
    for (const im of [...this.raw, ...this.dry]) { im.visible = near; if (near) im.instanceMatrix.needsUpdate = true; }
  }

  private rustle(rack: number, x: number): void {
    const p = this.at(rack, x, 1.2, 0.2);
    this.ctx.audio.playAt('canvas', p.x, p.y, p.z, 0.25, 2, 14);
  }
}
