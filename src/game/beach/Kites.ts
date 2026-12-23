import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import { G } from '../../render/globals';
import type { Spot } from '../../world/Beaches';
import type { Offer } from '../Interact';
import { smooth, type PlayCtx } from '../play/kit';
import { local, pose, type BeachToy, type Near } from './kit';

const TINTS = [0xe2604a, 0x4fa9bd, 0x6fa562, 0xef8fa0, 0x8f6fc4], SIZE = 1.8;
const CORDS = 24, LONG = 27;
/** What flies: its model and size, and what it drags behind it: `count` pieces, `link` metres apart, from `from` on the kite. */
export interface KiteKind { model: string; size: number; from: [number, number, number]; tail: string; count: number; link: number; grow: number; tints?: number[]; /** the pieces look along the tail (the rings of a dragon) */ strung?: boolean; heavy?: number; say: string }
const DIAMOND: KiteKind = { model: 'kite', size: SIZE, from: [0, -0.45, 0], tail: 'kiteBow', count: 11, link: 0.42, grow: SIZE * 1.1, tints: TINTS, say: '迎着风跑起来，风筝会飞得更高' };
const M = new THREE.Matrix4(), T = new THREE.Vector3(), W = new THREE.Vector3(), D = new THREE.Vector3(), HAND = new THREE.Vector3();

/**
 * Kites from the racks at both ends of the sand. The reel stays in the hand while the player walks about; the kite
 * hangs in the wind, climbs when somebody runs with it and drops a little when the wind takes a breath.
 */
export class Kites implements BeachToy {
  private kite: THREE.Group; private reel: THREE.Group; private bows: THREE.InstancedMesh[];
  private cord: THREE.Line; private tail: THREE.Line;
  private chain: { p: THREE.Vector3; q: THREE.Vector3 }[];
  private v = new THREE.Vector3();
  private on = false; private t = 0; private out = 0; private winding = false; private lift = 0; private off = 0; private n = 0;
  private last = new THREE.Vector3();

  constructor(private ctx: PlayCtx, private spots: Spot[], private kind = DIAMOND) {
    const BOWS = kind.count;
    this.chain = Array.from({ length: BOWS }, () => ({ p: new THREE.Vector3(), q: new THREE.Vector3() }));
    this.kite = ctx.models.spawn(kind.model, kind.tints?.[0], false); this.reel = ctx.models.spawn('kiteReel');
    this.bows = ctx.models.spawnMany(kind.tail, BOWS, (i) => [0xf0bd45, 0xe2604a, 0xf7f0dc][i % 3]);
    const line = (n: number, opacity: number) => {
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
      const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xf4f1e6, transparent: true, opacity }));
      l.frustumCulled = false;
      return l;
    };
    this.cord = line(CORDS, 0.6); this.tail = line(BOWS + 1, 0.8);
    ctx.group.add(this.kite, this.reel, this.cord, this.tail, ...this.bows);
    this.show(false);
  }

  private show(on: boolean): void { this.kite.visible = this.reel.visible = this.cord.visible = this.tail.visible = on; for (const m of this.bows) m.visible = on; }

  get flying(): boolean { return this.on; }
  /** Wind it in. */
  wind(): void { if (this.on) this.winding = true; }

  near(player: Player): Near | null {
    const p = player.pos;
    for (const s of this.spots) {
      const [x, z] = local(s.x, s.z, s.yaw, 0, 0.7), d = Math.hypot(x - p.x, z - p.z);
      if (d > 1.9 || Math.abs(p.y - s.y) > 1.2) continue;
      if (this.on) return this.winding ? null : { d, text: '把风筝挂回去', act: () => { this.winding = true; } };
      return { d, text: '拿一只风筝去放', act: () => this.begin(player) };
    }
    return null;
  }

  /** Away from the racks, asked after everything else: the kite can come down anywhere. */
  late(): Offer | null { return this.on && !this.winding && this.t > 4 ? { text: '收起风筝', act: () => { this.winding = true; } } : null; }

  begin(player: Player): void {
    this.on = true; this.winding = false; this.t = 0; this.out = 2.5; this.lift = 0.35; this.off = 0;
    if (this.kind.tints) this.ctx.models.tint(this.kite, this.kind.tints[this.n++ % this.kind.tints.length], true);
    player.gesture('take', 0.8);
    const p = player.pos, wx = G.uWind.value.x, wz = G.uWind.value.z;
    this.kite.position.set(p.x + wx * 2.2, p.y + 1.8, p.z + wz * 2.2); this.v.set(0, 0, 0);
    this.chain.forEach((c, i) => { c.p.copy(this.kite.position).y -= 0.4 + i * 0.1; c.q.copy(c.p); });
    this.last.copy(p);
    this.show(true);
    this.ctx.audio.playAt('canvas', p.x, p.y + 1, p.z, 0.4, 4, 30, 1.4);
    this.ctx.notify(this.kind.say);
  }

  update(dt: number, time: number, _input: Input | null): void {
    if (!this.on) return;
    const pl = this.ctx.player, p = pl.pos;
    this.t += dt; dt = Math.min(dt, 0.05);
    // both hands are needed for anything else
    this.off = pl.state === 'ground' || pl.state === 'air' || (pl.state === 'pose' && !pl.poseLock) ? 0 : this.off + dt;
    if (this.off > 0.6 && !this.winding) { this.winding = true; this.ctx.notify('风筝先收起来了'); }
    if (p.distanceTo(this.last) > 25) { this.on = false; this.show(false); return; }      // carried off to somewhere else
    this.last.copy(p);

    // ---- the reel in the right fist, held up a little towards the kite
    const ch = pl.character, fx = Math.sin(pl.yaw), fz = Math.cos(pl.yaw), h = ch.height;
    const out = ch.headless ? 0.42 : 0.3;          // through the eyes: far enough up and out to be seen
    HAND.set(p.x + fx * out - Math.cos(pl.yaw) * 0.17, p.y + (ch.headless ? 0.76 : 0.64) * h, p.z + fz * out + Math.sin(pl.yaw) * 0.17);
    if (!pl.busy) ch.reach('R', HAND, { weight: Math.min(1, this.t * 2) });
    ch.hand('R', HAND);
    this.reel.position.copy(HAND); this.reel.rotation.set((this.winding ? -time * 22 : -this.out * 9), pl.yaw, 0, 'YXZ');

    // ---- wind, gusts, and what running against it adds
    W.set(G.uWind.value.x, 0, G.uWind.value.z).normalize();
    const gust = 0.5 + 0.32 * Math.sin(time * 0.43) + 0.18 * Math.sin(time * 1.1 + 2), run = -(pl.vel.x * W.x + pl.vel.z * W.z);
    const air = 0.55 + 0.35 * gust + 0.13 * run;
    this.lift += (THREE.MathUtils.clamp(0.28 + 0.62 * air, 0.12, 1.2) - this.lift) * (1 - Math.exp(-dt * (run > 1 ? 1.1 : 0.5)));
    if (this.winding) this.out = Math.max(0.6, this.out - dt * 15); else this.out = Math.min(LONG, this.out + dt * (2.2 + 3 * Math.max(0, run)));
    const el = this.lift, side = 0.34 * Math.sin(time * 0.37) + 0.16 * Math.sin(time * 0.93 + 1);
    // where it wants to hang: down the wind, up by its angle, wandering from side to side
    T.set(W.x * Math.cos(side) - W.z * Math.sin(side), 0, W.z * Math.cos(side) + W.x * Math.sin(side)).multiplyScalar(this.out * Math.cos(el));
    T.y = this.out * Math.sin(el); T.add(HAND);
    T.y = Math.max(T.y, this.ctx.world.terrainAt(T.x, T.z) + 1.4);
    const k = this.kite.position;
    D.subVectors(T, k);
    this.v.addScaledVector(D, 3.4 * dt).multiplyScalar(Math.exp(-dt * 2.6));
    if (this.winding) this.v.addScaledVector(D, 10 * dt).multiplyScalar(Math.exp(-dt * 4));
    k.addScaledVector(this.v, dt);
    // the line cannot stretch
    D.subVectors(k, HAND);
    const far = D.length();
    if (far > this.out * 1.05) k.copy(HAND).addScaledVector(D, this.out * 1.05 / far);
    if (this.winding && (this.out <= 0.7 || far < 1.2)) { this.on = false; this.show(false); this.ctx.audio.playAt('rustle', p.x, p.y + 1, p.z, 0.5, 4, 30); return; }
    // belly to the wind and to the line, nose up, leaning into its own drift
    this.kite.scale.setScalar(this.kind.size * smooth(0, 0.6, this.t));
    this.kite.lookAt(HAND);
    this.kite.rotateX(-0.42);
    this.kite.rotateZ(THREE.MathUtils.clamp((this.v.x * W.z - this.v.z * W.x) * 0.22, -0.9, 0.9) + 0.06 * Math.sin(time * 5));
    this.kite.updateMatrixWorld(true);

    // ---- the tail: a chain of bows dragged through the air
    let before = T.set(...this.kind.from).applyMatrix4(this.kite.matrixWorld);
    const tail = this.tail.geometry.getAttribute('position') as THREE.BufferAttribute;
    tail.setXYZ(0, before.x, before.y, before.z);
    this.chain.forEach((c, i) => {
      const vx = c.p.x - c.q.x, vy = c.p.y - c.q.y, vz = c.p.z - c.q.z, wave = Math.sin(time * 6 - i * 0.9) * 0.9;
      c.q.copy(c.p);
      c.p.x += vx * 0.94 + (W.x * (5 + 3 * gust) - W.z * wave) * dt * dt; c.p.y += vy * 0.94 - 5.2 * dt * dt; c.p.z += vz * 0.94 + (W.z * (5 + 3 * gust) + W.x * wave) * dt * dt;
      D.subVectors(c.p, before);
      const l = D.length() || 1;
      c.p.copy(before).addScaledVector(D, this.kind.link / l);
      tail.setXYZ(i + 1, c.p.x, c.p.y, c.p.z);
      const k = this.kind;
      if (k.strung) pose(M, c.p.x, c.p.y, c.p.z, Math.atan2(-D.x, -D.z), Math.asin(THREE.MathUtils.clamp(D.y / l, -1, 1)), 0.12 * Math.sin(time * 3 + i * 0.6), k.grow * (1 - i * 0.045) * smooth(0, 0.6, this.t));
      else pose(M, c.p.x, c.p.y, c.p.z, Math.atan2(D.x, D.z) + i, 0, 0.5 * Math.sin(time * 7 + i), k.grow * (1 - i * 0.03));
      for (const m of this.bows) m.setMatrixAt(i, M);
      before = c.p;
    });
    tail.needsUpdate = true;
    for (const m of this.bows) m.instanceMatrix.needsUpdate = true;

    // ---- the line from the reel, hanging through a little
    const cord = this.cord.geometry.getAttribute('position') as THREE.BufferAttribute, sag = Math.min(1.6, this.out * 0.05) * (1.2 - 0.5 * gust);
    for (let i = 0; i < CORDS; i++) {
      const u = i / (CORDS - 1);
      cord.setXYZ(i, HAND.x + (k.x - HAND.x) * u, HAND.y + (k.y - HAND.y) * u - 4 * sag * u * (1 - u), HAND.z + (k.z - HAND.z) * u);
    }
    cord.needsUpdate = true;
  }
}
