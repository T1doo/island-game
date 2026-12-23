import * as THREE from 'three';
import { at, SCARE, TOP } from '../../world/garden/plan';
import type { PlayCtx } from '../play/kit';

/** Shoulders and elbows: how far each arm is lifted (0 level, + up) and how far it comes forward, right arm first; then the head: turned, tilted, nodding. */
interface Stance { r: [number, number, number, number]; l: [number, number, number, number]; head: [number, number, number]; lean?: number }
const REST: Stance[] = [
  { r: [0.06, 0, -0.14, 0], l: [0.02, 0, 0.1, 0], head: [0, 0.06, 0] },
  { r: [-0.5, 0.2, 1.7, 0.2], l: [0.1, 0, -0.9, 0], head: [0.4, -0.12, 0] },
  { r: [-0.1, 0, -1.3, 0], l: [-0.1, 0, -1.3, 0], head: [-0.3, 0.1, 0.05] },
  { r: [-0.75, 0.3, -0.5, 1.5], l: [0.35, 0, 0.9, 0], head: [0.15, 0.2, 0] },
];
/** What the player last showed, as well as two sticks and a sack can do it. */
const COPY: Record<string, Stance> = {
  wave: { r: [0.5, 0, 0.95, 0], l: [-0.9, 0, -0.3, 0], head: [0, 0.18, 0] },
  cheer: { r: [0.85, 0, 0.4, 0], l: [0.85, 0, 0.4, 0], head: [0, 0, -0.18] },
  e_clap: { r: [-0.35, 0.9, 0.1, 1.2], l: [-0.35, 0.9, 0.1, 1.2], head: [0, 0.05, 0] },
  n_bow: { r: [-1.1, 0.2, -0.2, 0.2], l: [-1.1, 0.2, -0.2, 0.2], head: [0, 0, 0.6], lean: 0.5 },
  e_salute: { r: [0.15, 0.1, 2.35, 0.2], l: [-1.25, 0, -0.1, 0], head: [0, 0, -0.05] },
  e_facepalm: { r: [-0.8, 0.5, 2.1, 0.8], l: [-0.6, 0.8, 0.3, 1.4], head: [0.2, 0.22, 0.12] },
  e_highfive: { r: [-0.05, 1.45, 0, 0], l: [-1.2, 0, -0.1, 0], head: [0, 0, 0] },
  e_shrug: { r: [-0.55, 0.3, 1.25, 0.3], l: [-0.55, 0.3, 1.25, 0.3], head: [0, 0.3, 0] },
  n_laugh: { r: [-0.7, 0.4, -0.9, 1.3], l: [-0.7, 0.4, -0.9, 1.3], head: [0, 0.05, -0.4], lean: -0.15 },
  n_vee: { r: [-0.3, 0.6, 1.8, 0.4], l: [-0.6, 0, -1.6, 0], head: [0, 0.22, 0] },
  e_beckon: { r: [-0.2, 1.1, 0.5, 1.1], l: [-1.1, 0, -0.2, 0], head: [0.2, 0.1, 0.1] },
  e_jacks: { r: [0.9, 0, 0.35, 0], l: [0.9, 0, 0.35, 0], head: [0, 0, 0] },
  n_taichi: { r: [0.05, 0.9, 0.35, 0.8], l: [-0.35, 0.9, -0.1, 0.9], head: [0.3, 0, 0] },
  n_heart: { r: [0.65, 0.2, 1.75, 0.1], l: [0.65, 0.2, 1.75, 0.1], head: [0, 0.15, 0] },
  dance: { r: [0.75, 0, -0.9, 0], l: [-0.55, 0, 0.8, 0], head: [0.2, -0.25, 0], lean: 0.08 },
};
const V = new THREE.Vector3(), S = new THREE.Sphere(), K = new THREE.Matrix4(), FR = new THREE.Frustum();

/** The scarecrow in the kitchen garden. It is of straw and does not move. */
export class Scarecrow {
  readonly group = new THREE.Group();
  private body = new THREE.Group(); private head: THREE.Group; private arms: { up: THREE.Group; low: THREE.Group; side: number }[] = [];
  private stance = 0; private away = 0; private shown = ''; private yaw: number;

  constructor(private ctx: PlayCtx) {
    const m = ctx.models, [x, z] = at(SCARE.x, SCARE.z);
    this.group.position.set(x, TOP, z); this.yaw = -Math.PI / 2;
    this.body.add(m.spawn('farmScare')); this.head = m.spawn('farmScareHead'); this.head.position.set(0, 1.45, 0); this.body.add(this.head);
    for (const side of [-1, 1]) {
      const root = new THREE.Group(), up = new THREE.Group(), low = new THREE.Group();
      root.position.set(side * 0.17, 1.375, 0); root.rotation.y = side < 0 ? Math.PI : 0;
      low.position.x = 0.27; low.add(m.spawn('farmScareHand')); up.add(m.spawn('farmScareArm'), low); root.add(up); this.body.add(root); this.arms.push({ up, low, side });
    }
    this.group.add(this.body); this.group.rotation.y = this.yaw;
    ctx.world.addCollider(x, z, 0.16);
    this.take(REST[0]);
  }

  private take(s: Stance): void {
    for (const a of this.arms) {
      const [lift, fore, bend, in_] = a.side < 0 ? s.r : s.l, f = -a.side;        // (the root of the right arm is turned round: forward is the other way)
      a.up.rotation.set(0, f * fore, lift, 'YZX'); a.low.rotation.set(0, f * in_, bend, 'YZX');
    }
    this.head.rotation.set(s.head[2], s.head[0], s.head[1]); this.body.rotation.x = (s.lean ?? 0) * 0.35;
  }

  update(dt: number, seen: boolean): void {
    this.group.visible = seen;
    if (!seen) return;
    const cam = this.ctx.camera, pl = this.ctx.player, g = this.group.position, d = Math.hypot(pl.pos.x - g.x, pl.pos.z - g.z);
    FR.setFromProjectionMatrix(K.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    // only behind one's back, shadow and all, and only after a while
    this.away = FR.intersectsSphere(S.set(V.set(g.x, g.y + 1, g.z), 3.2)) ? 0 : this.away + dt;
    if (this.away < 1.2 || d > 28) return;
    this.away = -4;
    const e = pl.emote, name = e && performance.now() / 1000 - e.at < 90 ? e.name : '', key = name && COPY[name] ? name : '';
    if (key && key !== this.shown) { this.shown = key; this.take(COPY[key]); this.yaw = Math.atan2(pl.pos.x - g.x, pl.pos.z - g.z); }
    else { this.shown = key; this.stance = (this.stance + 1) % REST.length; this.take(REST[this.stance]); this.yaw += (Math.atan2(pl.pos.x - g.x, pl.pos.z - g.z) - this.yaw) * 0.8; }
    this.group.rotation.y = this.yaw;
  }
}
