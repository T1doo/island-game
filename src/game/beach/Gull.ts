import * as THREE from 'three';
import type { Player } from '../../player/Player';
import { smooth, type PlayCtx } from '../play/kit';
import { bareSand, type BeachToy } from './kit';

/** What the player has in the hand to eat, as somebody else sees it. */
export interface Morsel { at: THREE.Vector3; color: number; /** take a bite out of it */ bite: () => void }
/** `eating`: a meal has begun that a gull would like; `share`: the food itself, once there is something to be had. */
export interface Meal { eating: boolean; share: Morsel | null }

const SIZE = 1.5, HIP = 0.118 * SIZE, BILL = 0.27 * SIZE;      // hips above the soles, and the bill in front of the middle in flight
const COME = 2.1, SNATCH = 0.44, LEAVE = 6, FAR = 3.3;         // seconds of the flight in, of the jump and of the flight away; metres off where it lands
const PATIENCE = 26, REST = 240;                               // seconds it waits for another meal, and between two visits
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = THREE.MathUtils.clamp;
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), TINT = new THREE.Color();

/** A gull that likes what others eat. It walks when nobody looks. */
export class Gull implements BeachToy {
  /** set by the game */
  meal: () => Meal = () => ({ eating: false, share: null });
  private root = new THREE.Group();
  private stand: THREE.Group; private head: THREE.Group; private legs: THREE.Group[]; private flyer: THREE.Group; private wings: THREE.Group[];
  private crumb: THREE.Group;
  private state: 'none' | 'come' | 'wait' | 'snatch' | 'leave' = 'none';
  private t = 0;
  private pos = new THREE.Vector3(); private from = new THREE.Vector3(); private to = new THREE.Vector3();
  private yaw = 0; private step = 0; private seen = 0; private unseen = 0; private hungry = 0;
  private look = { yaw: 0, pitch: 0 };
  private was = false; private last = -REST; private fed = false; private startled = 0;

  constructor(private ctx: PlayCtx) {
    const make = (n: string) => ctx.models.spawn(n);
    this.stand = make('gullStand'); this.head = make('gullHead'); this.head.position.set(0, 0.062, 0.088); this.stand.add(this.head);
    this.legs = [-1, 1].map((s) => { const l = make('gullLeg'); l.position.set(s * 0.026, 0, 0.004); return l; });
    this.flyer = make('gullBody'); this.wings = [make('gullWingL'), make('gullWingR')];
    this.wings[0].position.set(-0.045, 0.02, 0); this.wings[1].position.set(0.045, 0.02, 0);
    this.crumb = ctx.models.spawn('morsel', 0xffffff, true);
    this.root.add(this.stand, ...this.legs, this.flyer, ...this.wings, this.crumb);
    this.root.scale.setScalar(SIZE); this.root.visible = false;
    this.root.traverse((o) => { o.frustumCulled = false; });
    ctx.group.add(this.root);
  }

  private go(s: typeof this.state): void { this.state = s; this.t = 0; }

  /** Is somebody's eye on it? Whoever looks at their food, or past it, does not count. */
  private watched(): boolean {
    const cam = this.ctx.camera;
    cam.getWorldDirection(A); B.subVectors(this.pos, cam.position);
    return A.angleTo(B) < (this.ctx.player.character.headless ? 0.42 : 0.27);
  }

  /** A free place on the sand out of the corner of the eye: beside or behind whoever eats. */
  private landing(p: THREE.Vector3): boolean {
    const cam = this.ctx.camera, front = Math.atan2(p.x - cam.position.x, p.z - cam.position.z), side = Math.random() < 0.5 ? 1 : -1;
    for (const far of [FAR, FAR - 0.7, FAR + 0.9]) for (const turn of [1.75, -1.75, 2.2, -2.2, 1.35, -1.35, 2.7, 0.9, -0.9]) {
      const a = front + turn * side, x = p.x + Math.sin(a) * far, z = p.z + Math.cos(a) * far, y = this.ctx.world.terrainAt(x, z);
      if (Math.abs(y - p.y) > 0.8 || !bareSand(this.ctx, x, z, 0.3)) continue;
      this.to.set(x, y + HIP, z);
      return true;
    }
    return false;
  }

  /** Which way the sea lies: the lowest ground round about. */
  private seaward(): number {
    let best = 0, low = Infinity;
    for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6, y = this.ctx.world.terrainAt(this.pos.x + Math.sin(a) * 22, this.pos.z + Math.cos(a) * 22); if (y < low) { low = y; best = a; } }
    return best;
  }

  private mayCome(pl: Player, time: number): boolean {
    const p = pl.pos, h = this.ctx.hour();
    if (h < 5.6 || h > 19.4 || pl.state !== 'ground' || this.ctx.world.ceilingAt(p.x, p.z, 0.4, p.y) < p.y + 9 || !bareSand(this.ctx, p.x, p.z, 0.15)) return false;
    return this.ctx.store.get('gull.tax') < 1 || (time - this.last > REST && Math.random() < 0.4);
  }

  update(dt: number, time: number): void {
    const pl = this.ctx.player, p = pl.pos, meal = this.meal(), begins = meal.eating && !this.was;
    this.was = meal.eating;
    if (this.startled > 0 && (this.startled -= dt) <= 0) pl.character.face({});
    if (this.state === 'none') {
      if (begins && this.mayCome(pl, time) && this.landing(p)) {
        const a = Math.atan2(this.to.x - p.x, this.to.z - p.z) + 0.5;
        this.from.set(this.to.x + Math.sin(a) * 15, this.to.y + 7, this.to.z + Math.cos(a) * 15);
        this.pos.copy(this.from); this.fed = false; this.hungry = 0; this.seen = this.unseen = 0; this.last = time;
        this.go('come');
      }
      return;
    }
    this.t += dt;
    if (this.state === 'come') this.come();
    else if (this.state === 'wait') this.wait(dt, pl, meal);
    else if (this.state === 'snatch') this.snatch(pl, meal);
    else this.leave(dt, time);
    this.root.visible = (this.state as string) !== 'none';
    this.root.position.copy(this.pos);
  }

  /** In flight: the body tipped by `pitch` and `roll`, the wings at `beat` radians. */
  private air(pitch: number, roll: number, beat: number, legs: number): void {
    this.stand.visible = false; this.flyer.visible = true;
    this.root.rotation.set(pitch, this.yaw, roll, 'YXZ');
    this.wings.forEach((w, i) => { w.visible = true; w.scale.setScalar(1); w.rotation.set(0, 0, i ? beat : -beat); });
    this.legs.forEach((l) => { l.visible = legs > 0; l.rotation.x = -0.5 * legs; });
    this.crumb.visible = this.fed; this.crumb.position.set(0, 0.014, 0.283);
  }

  private come(): void {
    const k = clamp(this.t / COME, 0, 1), flare = smooth(0.72, 1, k), q = 1 - (1 - k) ** 1.7;
    A.copy(this.pos);
    this.pos.lerpVectors(this.from, this.to, q); this.pos.y = this.to.y + (this.from.y - this.to.y) * (1 - k) ** 2;
    if (this.pos.distanceToSquared(A) > 1e-7) this.yaw = Math.atan2(this.to.x - this.from.x, this.to.z - this.from.z);
    this.air(-0.75 * flare + 0.1 * (1 - flare), 0, flare > 0.05 ? 0.35 + 0.75 * Math.sin(this.t * 26) * flare : 0.12, flare);
    if (k >= 1) { this.go('wait'); this.ctx.audio.playAt('rustle', this.pos.x, this.pos.y, this.pos.z, 0.18, 3, 20, 1.3); }
  }

  private wait(dt: number, pl: Player, meal: Meal): void {
    const w = this.ctx.world, p = pl.pos, dx = p.x - this.pos.x, dz = p.z - this.pos.z, d = Math.hypot(dx, dz), to = Math.atan2(dx, dz);
    const eye = this.t > 0.7 && this.watched();
    if (eye) { this.seen += dt; this.unseen = 0; } else { this.unseen += dt; this.seen = 0; }
    this.hungry = meal.eating ? 0 : this.hungry + dt;
    // whoever runs at it, or walks away for good, has seen the last of it
    if (this.hungry > PATIENCE || d > 14 || (d < 1.3 && pl.state === 'ground' && pl.speed > 2.4) || pl.state === 'ride') { this.off(); return; }
    let pace = 0;
    if (meal.eating && this.t > 0.35 && d > 0.85) {
      if (!eye && this.unseen > 0.12) pace = d > 1.6 ? 1.7 : 1.1;
      else if (eye && this.seen % 2 > 1.7) pace = 0.55;                    // one small step, as if it were nothing
    }
    if (pace > 0) {
      const x = this.pos.x + dx / d * pace * dt, z = this.pos.z + dz / d * pace * dt, y = w.terrainAt(x, z);
      if (bareSand(this.ctx, x, z, 0.1)) { this.pos.set(x, y + HIP, z); this.step += pace * dt; }
    }
    if (meal.share && this.t > 0.6 && d < 1.7 && (d < 1 || this.seen > 1.2)) { this.from.copy(this.pos); this.go('snatch'); this.ctx.synth.gull(this.pos.x, this.pos.y + 0.4, this.pos.z, 1.6); return; }
    // on its feet: the body turned to the food, the head too while nobody looks; else it has always been interested in the horizon
    this.yaw += wrap(to + (eye ? 0.55 : 0.12) - this.yaw) * (1 - Math.exp(-dt * 5));
    const walk = pace > 0 ? 1 : 0, tilt = !meal.eating && !eye ? 1 : 0;
    const want = eye ? { yaw: 1.25 + 0.2 * Math.sin(this.t * 0.9), pitch: -0.22 } : { yaw: clamp(wrap(to - this.yaw), -1, 1), pitch: -0.32 };
    const k = 1 - Math.exp(-dt * 13);
    this.look.yaw += (want.yaw - this.look.yaw) * k; this.look.pitch += (want.pitch - this.look.pitch) * k;
    this.stand.visible = true; this.flyer.visible = false; this.crumb.visible = false;
    const swing = Math.sin(this.step * 21);
    this.root.rotation.set(0, this.yaw, 0, 'YXZ');
    this.stand.rotation.set(-0.08 - 0.05 * walk, 0, 0.05 * swing * walk); this.stand.position.y = 0.004 * Math.abs(swing) * walk + 0.0012 * Math.sin(this.t * 2.4);
    this.head.rotation.set(this.look.pitch, this.look.yaw, 0.38 * tilt * smooth(0.6, 1, Math.sin(this.t * 0.8)), 'YXZ'); this.head.position.z = 0.088 + 0.012 * walk * Math.sin(this.step * 42);
    // caught in the middle of a step, it stays like that
    this.legs.forEach((l, i) => { l.visible = true; l.rotation.x = (i ? 1 : -1) * swing * 0.55; l.position.y = Math.max(0, (i ? -1 : 1) * Math.cos(this.step * 21)) * 0.012 * (walk || +(this.step > 0)); });
    // the wings are folded up in the first moment on the ground
    const f = 1 - smooth(0, 0.32, this.t);
    this.wings.forEach((g, i) => { g.visible = f > 0.02; g.scale.set(Math.max(0.05, f), 1, 1); g.rotation.set(0, (i ? 1 : -1) * 1.1 * (1 - f), (i ? 1 : -1) * 0.7 * f, 'YXZ'); });
  }

  private snatch(pl: Player, meal: Meal): void {
    const k = clamp(this.t / SNATCH, 0, 1), food = meal.share;
    if (!food) { this.off(); return; }
    C.subVectors(food.at, this.from).setY(0).normalize();
    this.yaw += wrap(Math.atan2(C.x, C.z) - this.yaw) * 0.4;
    B.copy(food.at).addScaledVector(C, -BILL * 0.93).setY(food.at.y - BILL * 0.34);
    this.pos.lerpVectors(this.from, B, k * k * (3 - 2 * k)); this.pos.y = this.from.y + (B.y - this.from.y) * Math.sin(k * Math.PI / 2);
    this.air(-0.4, 0, 0.3 + 0.8 * Math.sin(this.t * 34), 1);
    if (k < 1) return;
    food.bite(); this.fed = true; this.crumb.traverse((o) => { const m = o as THREE.InstancedMesh; if (m.isInstancedMesh) { m.setColorAt(0, TINT.set(food.color)); m.instanceColor!.needsUpdate = true; } });
    this.ctx.store.add('gull.tax');
    this.ctx.audio.playAt('munch', this.pos.x, this.pos.y, this.pos.z, 0.6, 3, 20, 1.5); this.ctx.audio.playAt('whoosh', this.pos.x, this.pos.y, this.pos.z, 0.3, 3, 25, 1.3);
    this.startled = 1.7; pl.character.face({ brow: 1, smile: -0.2, blink: 0 });
    this.off();
  }

  private off(): void { this.from.copy(this.pos); this.heading = this.seaward(); this.go('leave'); }
  private heading = 0;

  private leave(dt: number, time: number): void {
    const { t } = this, turn = clamp(wrap(this.heading - this.yaw), -2.2 * dt, 2.2 * dt), v = 2.5 + 6.5 * smooth(0, 1.6, t);
    this.yaw += turn;
    this.pos.x += Math.sin(this.yaw) * v * dt; this.pos.z += Math.cos(this.yaw) * v * dt; this.pos.y += (t < 1.6 ? 2.3 : 1.7) * dt;
    const glide = smooth(2.6, 3.6, t);
    this.air(-0.35 * (1 - smooth(0.4, 2, t)) - 0.08, -Math.sign(turn) * 0.35 * smooth(0, 0.3, Math.abs(turn) / dt / 2.2), 0.2 + (0.75 * (1 - glide) + 0.1) * Math.sin(t * (24 - 12 * smooth(0, 1.5, t))), 1 - smooth(0.3, 1, t));
    if (this.fed && t > 1.1 && t - dt <= 1.1) this.ctx.synth.gull(this.pos.x, this.pos.y, this.pos.z, 1.4);
    if (t > LEAVE) { this.root.scale.setScalar(SIZE * Math.max(0.001, 1 - (t - LEAVE) / 1.5)); if (t > LEAVE + 1.45) { this.root.scale.setScalar(SIZE); this.last = time; this.go('none'); } }
  }
}
