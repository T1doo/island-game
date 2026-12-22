import * as THREE from 'three';
import type { Contact } from '../../player/Touch';
import type { Player } from '../../player/Player';
import type { Offer } from '../Interact';
import { Walkup } from '../play/walkup';
import { FULL, clamp, leaves, lerp, smooth, type TeaCtx } from './common';
import { BASKET, WORN, basket, sprig } from './shapes';

/** Shoots on every length of a row, how far off they are drawn, how many lengths at most, seconds until a picked one has grown again. */
const EACH = 18, SEEN = 26, NEAR = 46, GROW = 150;
/** One round of picking: when each of the six shoots breaks off, when the hands are over the basket, the end. */
const PLUCK = [0.42, 0.66, 0.98, 1.22, 1.54, 1.78], DROP = 2.5, DONE = 2.95;
const TOP = 0.7, STAND = 0.76;
const hash = (n: number): number => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
interface Shoot { bush: number; n: number; p: THREE.Vector3; hand: 'L' | 'R'; at: number }

/**
 * Picking tea. Bright young shoots stand on top of the rows; two hands take them one after the other, two leaves and a
 * bud at a time, and drop them into the basket at the hip. Picked shoots grow again.
 */
export class Picking {
  private shoots: THREE.InstancedMesh; private creel = new THREE.Group(); private heap: THREE.InstancedMesh;
  private near: number[] = [];
  private from = new THREE.Vector3(1e9, 0, 0); private stale = 0;
  /** when a shoot was picked, by its number on the hill */
  private picked = new Map<number, number>();
  private walk: Walkup;
  private work: { t: number; shoots: Shoot[]; broken: number; dropped: boolean } | null = null;
  private clock = 0;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private hip = new THREE.Vector3(); private mouth = new THREE.Vector3();

  constructor(private c: TeaCtx) {
    const { play } = c, mat = new THREE.MeshStandardMaterial({ name: 'tea-shoot', vertexColors: true, roughness: 0.62, side: THREE.DoubleSide });
    this.walk = new Walkup(play.player, (x, z, y) => play.world.groundAt(x, z, y));
    this.shoots = new THREE.InstancedMesh(sprig(), mat, NEAR * EACH);
    this.shoots.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.shoots.receiveShadow = true; this.shoots.frustumCulled = false; this.shoots.visible = false;
    const weave = new THREE.Mesh(basket(), new THREE.MeshStandardMaterial({ name: 'tea-basket', vertexColors: true, roughness: 0.8 }));
    weave.castShadow = weave.receiveShadow = true;
    this.heap = new THREE.InstancedMesh(this.shoots.geometry, mat, 90); this.heap.frustumCulled = false;
    for (let i = 0; i < 90; i++) {
      const r = Math.sqrt(hash(i + 3)) * BASKET.r * 0.86, a = i * 2.4, out = hash(i + 50) * 6.28;
      this.m.compose(this.p.set(Math.cos(a) * r, 0.02 * hash(i + 9) + 0.035 * (1 - (r / BASKET.r) ** 2), Math.sin(a) * r), this.q.setFromEuler(this.e.set(0.9 + 0.7 * hash(i), out, 0)), this.s.setScalar(0.95));
      this.heap.setMatrixAt(i, this.m);
    }
    this.creel.add(weave, this.heap); this.creel.visible = false; this.creel.name = 'tea basket';
    play.group.add(this.shoots, this.creel);
  }

  get busy(): boolean { return !!this.work || this.walk.busy; }

  /** Where a shoot stands, and how far it has grown (0..1). */
  private shoot(bush: number, n: number, out: THREE.Vector3): number {
    const b = this.c.hill.bushes[bush], id = bush * EACH + n, along = ((n + 0.5) / EACH - 0.5) * 1.12 + (hash(id) - 0.5) * 0.05, across = (hash(id + 0.37) - 0.5) * 0.6, c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    out.set(b.x + c * along + s * across, b.y + (TOP + 0.03 * hash(id + 0.7) - 0.22 * across * across) * (0.94 + 0.12 * ((bush * 0.618) % 1)), b.z - s * along + c * across);
    const at = this.picked.get(id);
    if (at === undefined) return 1;
    const g = (this.clock - at) / GROW;
    if (g >= 1) { this.picked.delete(id); return 1; }
    return smooth(g, 0.25, 1);
  }

  /** The length of tea in front of the player, and which side of it they are on. */
  private before(pl: Player): { bush: number; u: number; side: number } | null {
    let best: { bush: number; u: number; side: number } | null = null, least = 9;
    for (const i of this.near) {
      const b = this.c.hill.bushes[i], dx = pl.pos.x - b.x, dz = pl.pos.z - b.z;
      if (dx * dx + dz * dz > 2.6 || Math.abs(pl.pos.y - b.y) > 0.5) continue;
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw), u = c * dx - s * dz, v = s * dx + c * dz;
      if (Math.abs(u) > 0.85 || Math.abs(v) > 1.25) continue;
      const d = Math.hypot(dx, dz) || 1, ahead = -(dx * Math.sin(pl.yaw) + dz * Math.cos(pl.yaw)) / d, score = d - ahead * 0.6;
      if (score < least && this.ripe(i) >= 6) { least = score; best = { bush: i, u: clamp(u, -0.5, 0.5), side: v < 0 ? -1 : 1 }; }
    }
    return best;
  }
  private ripe(bush: number): number { let n = 0; for (let k = 0; k < EACH; k++) if (this.shoot(bush, k, this.p) > 0.95) n++; return n; }

  offer(pl: Player): Offer | null {
    if (this.busy || !this.near.length) return null;
    const at = this.before(pl);
    if (!at) return null;
    const n = leaves(this.c);
    if (n >= FULL) return { text: '茶篓满了', at: null, act: () => this.c.play.notify('一篓鲜叶满了，拿到云岫茶舍的炒茶间，下锅炒一炒'), hint: '炒茶间在茶舍左边那一间' };
    return { text: '采茶', at: null, act: () => this.start(at), hint: n ? `茶篓里有 ${n} 把鲜叶，采满 ${FULL} 把就能炒一锅` : '只采最嫩的一芽两叶' };
  }

  private start(at: { bush: number; u: number; side: number }): void {
    const b = this.c.hill.bushes[at.bush], c = Math.cos(b.yaw), s = Math.sin(b.yaw), v = STAND * at.side, pl = this.c.play.player;
    const yaw = Math.atan2(-s * at.side, -c * at.side);
    this.walk.start({ x: b.x + c * at.u + s * v, z: b.z - s * at.u + c * v, yaw }, () => {
      // the six ripe ones nearest to hand, on this side of the row; the left hand takes those on the left
      const left = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), all: { n: number; p: THREE.Vector3; x: number; d: number }[] = [];
      for (let n = 0; n < EACH; n++) {
        const p = new THREE.Vector3();
        if (this.shoot(at.bush, n, p) < 0.95) continue;
        const dx = p.x - pl.pos.x, dz = p.z - pl.pos.z;
        all.push({ n, p, x: dx * left.x + dz * left.z, d: Math.hypot(dx, dz) });
      }
      const six = all.sort((a, z) => a.d - z.d).slice(0, 6).sort((a, z) => z.x - a.x);
      if (six.length < 6) return;
      const shoots = six.map((o, i): Shoot => { const hand = i < 3 ? 'L' : 'R', k = i % 3; return { bush: at.bush, n: o.n, p: o.p, hand, at: PLUCK[k * 2 + (hand === 'L' ? 0 : 1)] }; });
      pl.startPose('idle', { y: pl.pos.y, yaw, duration: DONE + 0.1 });
      this.c.play.face(yaw, 0.3, 0.55);
      this.work = { t: 0, shoots, broken: 0, dropped: false };
      const guide = (hand: 'L' | 'R') => (t: number, k: Contact) => this.guide(hand, t, k, yaw);
      pl.touch.start({ seconds: DONE, L: guide('L'), R: guide('R'), bow: 0.45, eyes: six[2].p.clone() });
      pl.gaze = this.stare.copy(six[2].p).add(six[3].p).multiplyScalar(0.5); this.stare.y -= 0.05;
    });
  }

  private guide(hand: 'L' | 'R', t: number, k: Contact, yaw: number): boolean {
    const w = this.work;
    if (!w) return false;
    const mine = w.shoots.filter((o) => o.hand === hand), fx = Math.sin(yaw), fz = Math.cos(yaw), side = hand === 'L' ? 1 : -1;
    let i = mine.findIndex((o) => t < o.at + 0.08);
    if (i < 0) i = mine.length;
    const at = (n: number, out: THREE.Vector3) => (n < 0 ? out.copy(mine[0].p).addScaledVector(this.p.set(fx, 0, fz), -0.2).setY(mine[0].p.y + 0.1) : n < mine.length ? out.copy(mine[n].p) : out.copy(this.mouth).setY(this.mouth.y + 0.09).addScaledVector(this.p.set(fz, 0, -fx), side * 0.03));
    const A = at(i - 1, this.s), start = i ? mine[i - 1].at + 0.08 : 0, end = i < mine.length ? mine[i].at : DROP - 0.2, u = smooth(t, start, end), a = A.clone(), B = at(i, this.q2);
    k.at.lerpVectors(a, B, u);
    // over the leaves, not through them; the pinch comes from above, with a small pull upwards when the stalk breaks
    const last = i ? mine[i - 1] : null;
    k.at.y += 0.075 * Math.sin(u * Math.PI) + 0.035 + (last ? 0.03 * (1 - smooth(t, last.at, last.at + 0.2)) : 0);
    k.at.x -= fx * 0.055; k.at.z -= fz * 0.055;
    k.into.set(fx * 0.35 - fz * side * 0.25, -1, fz * 0.35 + fx * side * 0.25).normalize();
    k.fingers.set(fx, -0.45, fz);
    const pinch = mine.reduce((n, o) => Math.max(n, 1 - Math.abs(clamp((t - o.at) / 0.13, -1, 1))), 0);
    k.curl = 0.34 + 0.34 * pinch + (t > DROP - 0.1 ? -0.2 : 0.06 * i);
    return t < DROP + 0.12;
  }
  private q2 = new THREE.Vector3();
  /** what one looks at meanwhile through one's own eyes */
  private stare = new THREE.Vector3();

  update(dt: number, time: number): void {
    this.clock = time;
    this.walk.update(dt);
    const pl = this.c.play.player, cam = this.c.play.camera.position, w = this.work;
    if (w) {
      w.t = pl.posing === 'idle' ? w.t + dt : 99;
      while (w.broken < w.shoots.length) {
        const next = w.shoots.reduce((a: Shoot | null, o) => (this.picked.has(o.bush * EACH + o.n) ? a : !a || o.at < a.at ? o : a), null);
        if (!next || w.t < next.at) break;
        this.picked.set(next.bush * EACH + next.n, time); w.broken++; this.stale = 0;
        this.c.play.audio.playAt('brush_bush', next.p.x, next.p.y, next.p.z, 0.16, 2, 12, 1.5 + Math.random() * 0.4);
      }
      if (!w.dropped && w.t >= DROP) {
        w.dropped = true;
        if (w.t < 50) {
          const n = this.c.play.store.add('tea.leaves', 1);
          this.c.play.store.add('tea.picked', 1);
          this.c.play.audio.playAt('rustle', this.mouth.x, this.mouth.y, this.mouth.z, 0.2, 2, 12, 1.5);
          this.c.play.notify(n >= FULL ? '茶篓满了！拿到云岫茶舍的炒茶间，下锅炒一炒' : `鲜叶 ${n}/${FULL} 把`);
        }
      }
      if (w.t >= DONE) { this.work = null; if (pl.gaze === this.stare) pl.gaze = null; }
    }
    this.wear();
    // which lengths are close, worked out anew after a few steps
    const inside = Math.abs(cam.x - 392) < 75 && Math.abs(cam.z - 140) < 75;
    this.shoots.visible = inside;
    if (!inside) { this.near.length = 0; this.from.x = 1e9; return; }
    if (this.from.distanceToSquared(cam) > 1.7) {
      this.from.copy(cam); this.stale = 0;
      const all = this.c.hill.bushes.map((b, i) => ({ i, d: (b.x - cam.x) ** 2 + (b.z - cam.z) ** 2 + 4 * (b.y - cam.y + 1.5) ** 2 })).filter((o) => o.d < SEEN * SEEN).sort((a, z) => a.d - z.d);
      this.near = all.slice(0, NEAR).map((o) => o.i);
    }
    if ((this.stale -= dt) <= 0 || w) { this.stale = 1.5; this.plant(); }
  }

  private plant(): void {
    let k = 0;
    for (const i of this.near) for (let n = 0; n < EACH; n++) {
      const g = this.shoot(i, n, this.p), id = i * EACH + n;
      if (g < 0.02) continue;
      this.m.compose(this.p, this.q.setFromEuler(this.e.set(0.5 * (hash(id + 0.11) - 0.5), hash(id + 0.21) * 6.28, 0.5 * (hash(id + 0.31) - 0.5))), this.s.setScalar(g * (0.95 + 0.4 * hash(id + 0.41))));
      this.shoots.setMatrixAt(k++, this.m);
    }
    // what is in the hands on its way to the basket
    const w = this.work, ch = this.c.play.player.character;
    if (w && !w.dropped) for (const o of w.shoots) {
      if (w.t < o.at) continue;
      const bone = ch.bone(o.hand === 'L' ? 'middle_01_l' : 'middle_01_r');
      if (!bone) continue;
      bone.getWorldPosition(this.p); this.p.y -= 0.045;
      this.m.compose(this.p, this.q.setFromEuler(this.e.set(0.5 * (hash(o.n) - 0.5) + 0.3, o.n * 2.1, 0.9 * (hash(o.n + 4) - 0.5))), this.s.setScalar(1.25));
      this.shoots.setMatrixAt(k++, this.m);
    }
    this.shoots.count = k; this.shoots.instanceMatrix.needsUpdate = true;
  }

  /** The basket hangs from the waist, in front and a little to the left, while there is something in it. */
  private wear(): void {
    const pl = this.c.play.player, n = leaves(this.c), hip = pl.character.bone('pelvis'), on = !!this.work || (n > 0 && (pl.state === 'ground' || (pl.state === 'pose' && (pl.posing === 'idle' || pl.posing === 'walk'))));
    const near = Math.abs(pl.pos.x - 385) < 60 && Math.abs(pl.pos.z - 140) < 60;
    this.creel.visible = on && near && !!hip;
    if (!this.creel.visible || !hip) return;
    hip.getWorldPosition(this.hip);
    const fx = Math.sin(pl.yaw), fz = Math.cos(pl.yaw), out = -WORN.x, ahead = -WORN.z;
    this.creel.position.set(this.hip.x + fz * out + fx * ahead, this.hip.y - 0.12, this.hip.z - fx * out + fz * ahead);
    this.creel.rotation.set(0, pl.yaw, 0, 'YXZ');
    this.mouth.copy(this.creel.position).setY(this.creel.position.y + BASKET.h);
    this.heap.visible = n > 0; this.heap.position.y = lerp(0.05, BASKET.h - 0.02, n / FULL); this.heap.count = Math.round(lerp(40, 90, n / FULL)); this.heap.scale.setScalar(lerp(0.66, 1, Math.min(1, n / 3)));
  }
}
