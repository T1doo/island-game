import * as THREE from 'three';
import type { Player } from '../../player/Player';
import type { LooseHat } from '../../player/character/looseHat';
import { saveLook } from '../../player/character/looks';
import { smooth, type PlayCtx } from '../play/kit';
import { HermitCrab } from './HermitCrab';
import { pawing, type Clods, type Digs } from './Sand';
import { bareSand, BEACH, type BeachToy, type Near } from './kit';

const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3(), N = new THREE.Vector3(), S = new THREE.Vector3();
const Q = new THREE.Quaternion(), R = new THREE.Quaternion(), M = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), E = new THREE.Euler();
const WALKS = 'hat.walks';                      // how often it has led somewhere
const RISE = 0.045;                             // how high the crab carries the hat
const TRACKS = 260, PACE = 0.075;               // prints in the sand, and metres between two of them
const DIG = 2.8;                                // seconds on one's knees
const TINY = 0.3;                               // size of a hat for a crab

/** Where the hat is that the player took off. */
type Rest = 'head' | 'sand' | 'lap' | 'peg' | 'crab' | 'left';
type Phase = 'none' | 'wait' | 'come' | 'peek' | 'lead' | 'show' | 'ready' | 'digging' | 'gift' | 'dance' | 'put' | 'bye' | 'fright';
/** What it is up to: the first time it wants its own small hat dug out; after that a find, a dance, or a turn round whoever lies there. */
type Act = 'gift' | 'find' | 'dance' | 'round';

/**
 * Lying down, the player puts the hat beside the head on the sand, or on the lap where there is no sand. On the sand a
 * hermit crab comes for it at once, every time: it walks off with the hat, stands still as soon as it is caught at it, and
 * leads whoever follows to a place where digging pays, or dances there. Whoever stays lying gets the hat carried back.
 */
export class Hats implements BeachToy {
  private hat: LooseHat | null = null;           // the player's own
  private hatOf = '';
  private rest: Rest = 'head';
  private move = 1;                              // 0..1 on the way between the head and the resting place
  private back = false;                          // on the way to the head
  private spot = new THREE.Vector3(); private turn = 0;
  private from = new THREE.Matrix4();

  private crab: HermitCrab;
  private old: LooseHat | null = null;           // a straw hat that belongs to nobody, for those who wear none
  private small: LooseHat | null = null;         // the crab's own, once it has been found
  private built = false;
  private phase: Phase = 'none';
  private t = 0;
  private lift = 0; private tilt = 0;
  private at = new THREE.Vector3(); private yaw = 0; private burrow = 1;
  private goal = new THREE.Vector3();
  private burst = 0; private going = false; private still = 0; private near_ = 0; private dash = 0; private lost = 0; private ticks = 0; private scratch = 0;
  private slip = new THREE.Vector3(); private slipFrom = new THREE.Matrix4();
  private wasLying = false;
  private hole: THREE.Group;
  private prints: THREE.InstancedMesh; private printed = 0; private lastPrint = new THREE.Vector3();
  private first = false; private act: Act = 'gift'; private wears = false;
  private bare = false;                          // its cover has been taken, and it goes on without
  private way: THREE.Vector3[] = [];             // where it still goes after this
  private met = false;                           // it has come for whoever lies there now
  private pace = 1; private twice = true;        // how it feels today

  constructor(private ctx: PlayCtx, private digs: Digs, private clods: Clods) {
    this.crab = new HermitCrab(ctx);
    this.hole = ctx.models.spawn('digHole'); this.hole.visible = false;
    this.prints = tracks(ctx); this.prints.visible = false;
    ctx.group.add(this.crab.group, this.hole, this.prints);
  }

  get ride(): string { return this.phase === 'digging' ? 'sand' : ''; }

  /** The straw hats are cut from the player's own wardrobe, as soon as that is there. */
  private build(): void {
    const ch = this.ctx.player.character;
    const other = (band: number) => (m: THREE.Material): THREE.Material => {      // the same hat with another band
      if (!m.name.startsWith('HatBand')) return m;
      const c = m.clone() as THREE.MeshStandardMaterial;
      c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; c.color.set(band);
      return c;
    };
    this.old = ch.copyHat('Hat_Straw', other(0x6f8f9a)); this.small = ch.copyHat('Hat_Straw', other(0xd8402c));
    if (!this.old || !this.small) return;
    this.built = true;
    this.old.obj.visible = false; this.ctx.group.add(this.old.obj);
    this.small.obj.visible = false; this.small.obj.scale.setScalar(TINY); this.crab.crown.add(this.small.obj);
  }

  // ---------------------------------------------------------------- the player's own hat
  /** Free dry sand beside the head for something `r` wide, or null. */
  private beside(head: THREE.Vector3, yaw: number, r: number): boolean {
    const w = this.ctx.world, lx = Math.cos(yaw), lz = -Math.sin(yaw), fx = Math.sin(yaw), fz = Math.cos(yaw);
    for (const f of [0.02, 0.25, -0.2, 0.6, 0.95]) for (const s of [0.74, -0.74, 0.92, -0.92, 1.15, -1.15]) {
      const x = head.x + lx * s + fx * f, z = head.z + lz * s + fz * f;
      if (!this.sand(x, z, r) || Math.abs(w.terrainAt(x, z) - head.y) > 0.95) continue;
      this.spot.set(x, w.terrainAt(x, z), z);
      return true;
    }
    return false;
  }

  /** Bare dry sand with nothing on it. */
  private sand(x: number, z: number, r: number): boolean {
    return bareSand(this.ctx, x, z, r);
  }

  /** From the axes of the resting hat to the world: on the sand, tilted with it. */
  private onSand(p: THREE.Vector3, yaw: number, lift = 0, pitch = 0): THREE.Matrix4 {
    this.ctx.world.terrainNormalAt(p.x, p.z, N);
    Q.setFromUnitVectors(UP, N).multiply(R.setFromEuler(E.set(-pitch, yaw, 0, 'YXZ')));
    return M.compose(A.set(p.x, p.y + lift - 0.008, p.z), Q, S.set(1, 1, 1));
  }

  /** The lap (or the belly of somebody on the back): the hat lies there, its crown up. */
  private onLap(): THREE.Matrix4 | null {
    const ch = this.ctx.player.character, spine = ch.bone('spine_01');
    if (!spine || !ch.collar(A, B, C)) return null;
    spine.updateWorldMatrix(true, false);
    A.setFromMatrixPosition(spine.matrixWorld).addScaledVector(C, 0.115).addScaledVector(B, 0.03);
    B.negate();                                  // the front of the hat towards the knees
    return M.makeBasis(D.crossVectors(C, B).normalize(), C, B).setPosition(A);
  }

  private onHead(): THREE.Matrix4 | null {
    const head = this.ctx.player.character.bone('Head');
    if (!head || !this.hat) return null;
    head.updateWorldMatrix(true, false);
    return M.multiplyMatrices(head.matrixWorld, this.hat.onHead);
  }

  private place(h: LooseHat, m: THREE.Matrix4): void { m.decompose(h.obj.position, h.obj.quaternion, h.obj.scale); h.obj.visible = true; }

  private drop(): void {
    if (this.hat) { this.hat.obj.removeFromParent(); this.hat.obj.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) (o as THREE.SkinnedMesh).geometry.dispose(); }); }
    this.hat = null; this.hatOf = ''; this.rest = 'head'; this.back = false; this.ctx.player.character.hatOff = this.ctx.player.character.hatNear = false;
  }

  /** For whoever goes to bed: the post at its foot, where the hat hangs (the place of its brim). */
  peg: { x: number; y: number; z: number; yaw: number } | null = null;

  /** Take it off (lying down begins) and decide where it goes. */
  private takeOff(yaw: number): void {
    const ch = this.ctx.player.character, name = ch.hatName;
    if (this.hat && this.hatOf !== name) this.drop();
    if (!this.hat) { this.hat = ch.copyHat(); if (!this.hat) return; this.hatOf = name; this.ctx.group.add(this.hat.obj); }
    // the head is not down yet: where it will be is a body's length behind the feet
    const p = this.ctx.player.pos, lounge = this.ctx.player.posing === 'lounge', far = lounge ? 0.5 : 0.62;
    A.set(p.x - Math.sin(yaw) * far, p.y, p.z - Math.cos(yaw) * far);
    this.rest = this.ctx.player.posing === 'bed' && this.peg ? 'peg' : this.beside(B.copy(A), yaw, Math.min(0.17, this.hat.r * 0.8)) ? 'sand' : 'lap';
    this.turn = yaw + 0.5; this.move = 0; this.back = false;
    ch.hatOff = true;
  }

  private carryHat(dt: number, lying: boolean): void {
    const pl = this.ctx.player, ch = pl.character, hat = this.hat;
    if (!hat) return;
    if (ch.hatName !== this.hatOf) { this.drop(); if (this.phase !== 'none') this.leave(); return; }      // dressed anew meanwhile
    if (this.rest === 'head') { hat.obj.visible = false; return; }
    if (!lying && !this.back && (this.rest === 'sand' || this.rest === 'lap' || this.rest === 'peg')) {
      if (this.rest === 'sand' && Math.hypot(pl.pos.x - this.spot.x, pl.pos.z - this.spot.z) > 3) this.rest = 'left'; else this.fetch();      // too far to reach from here
    }
    if (this.rest === 'left' && !this.back && !this.reach.then && Math.hypot(pl.pos.x - this.spot.x, pl.pos.z - this.spot.z) > 28) this.fetch();
    this.move = Math.min(1, this.move + dt / (this.back ? 0.7 : 0.95));
    const k = this.back ? smooth(0.1, 1, this.move) : smooth(0.35, 1, this.move);
    if (this.back) {
      const to = this.onHead();
      if (to) ch.hatNear = this.doff(hat, to, this.from, 1 - k);
      if (this.move >= 1) { this.rest = 'head'; this.back = false; ch.hatOff = ch.hatNear = false; hat.obj.visible = false; ch.update(0, pl.anim, 0, 0); }
      return;
    }
    if (this.rest === 'crab' || this.rest === 'left') { ch.hatNear = false; return; }
    const start = k < 1 ? this.onHead() : null;
    if (start) this.from.copy(start);
    const to = this.rest === 'lap' ? this.onLap() : this.rest === 'peg' && this.peg ? M.compose(A.set(this.peg.x, this.peg.y, this.peg.z), Q.setFromEuler(E.set(0.12, this.peg.yaw, 0.09, 'YXZ')), S.set(1, 1, 1)) : this.onSand(this.spot, this.turn);
    if (to) ch.hatNear = this.doff(hat, this.from, to, k);
  }

  /**
   * Between the head and where it lies, `k` = 0 on the head: straight up off the crown first, only then away, and the same
   * backwards. Answers whether it still sits so low that the hair has to lie flat under it: any longer and one sees a bald head.
   */
  private doff(h: LooseHat, head: THREE.Matrix4, place: THREE.Matrix4, k: number): boolean {
    place.decompose(B, Q, S); head.decompose(A, R, C);
    const up = 0.22 * smooth(0, 0.3, k) * (1 - smooth(0.4, 1, k)), away = smooth(0.18, 1, k);
    h.obj.position.lerpVectors(A, B, away).addScaledVector(D.copy(UP).applyQuaternion(R), up);
    h.obj.quaternion.slerpQuaternions(R, Q, away); h.obj.scale.setScalar(1); h.obj.visible = true;
    return k < 0.3 && up < 0.05;
  }

  /** Somewhere on the way from one place to the other, `high` metres above the straight line. */
  private arc(h: LooseHat, a: THREE.Matrix4, b: THREE.Matrix4, k: number, high: number): void {
    b.decompose(B, Q, S); a.decompose(A, R, C);
    h.obj.position.lerpVectors(A, B, k); h.obj.position.y += high * 4 * k * (1 - k);
    h.obj.quaternion.slerpQuaternions(R, Q, k); h.obj.scale.setScalar(1); h.obj.visible = true;
  }

  /** Back on the head with it. */
  private fetch(): void {
    if (!this.hat || this.back) return;
    this.hat.obj.updateMatrix(); this.from.copy(this.hat.obj.matrix);
    this.back = true; this.move = 0;
  }

  // ---------------------------------------------------------------- what lives under it
  /** The hat on the crab: the player's, or the one that belongs to nobody. */
  private get cover(): LooseHat | null { return this.bare ? null : this.rest === 'crab' || this.rest === 'left' ? this.hat : this.first ? this.old : null; }

  private begin(own: boolean): boolean {
    const pl = this.ctx.player, p = own ? this.spot : pl.pos;
    this.first = this.ctx.store.get(WALKS) < 1; this.wears = !this.first; this.bare = false; this.way = [];
    this.pace = this.first ? 1 : 0.85 + Math.random() * 0.6; this.twice = this.first || Math.random() < 0.3;
    const before = this.act, acts: Act[] = this.first ? ['gift'] : Math.random() < 0.5 ? ['find', 'round', 'dance'] : Math.random() < 0.5 ? ['round', 'dance', 'find'] : ['dance', 'find', 'round'];
    if (!this.first && acts[0] === before) acts.push(acts.shift()!);      // never the same twice in a row
    for (const act of acts) {
      if (act === 'round' ? !own || !this.lap() : !this.findGoal(p)) continue;
      this.act = act; this.t = own ? 1.2 : 1.6; this.phase = 'wait';
      return true;
    }
    return false;
  }

  /** A way round whoever lies there and back to where the hat was. */
  private lap(): boolean {
    const w = this.ctx.world, c = this.ctx.player.pos, a0 = Math.atan2(this.spot.x - c.x, this.spot.z - c.z), dir = Math.random() < 0.5 ? 1 : -1, way: THREE.Vector3[] = [];
    let x0 = this.spot.x, z0 = this.spot.z;
    for (let k = 1; k <= 8; k++) {
      const a = a0 + dir * k * Math.PI * 2 / 8, r = 1.75 + 0.25 * Math.sin(k * 2.1), x = k < 8 ? c.x + Math.sin(a) * r : this.spot.x, z = k < 8 ? c.z + Math.cos(a) * r : this.spot.z;
      if (!this.open(x0, z0, x, z)) return false;
      way.push(new THREE.Vector3(x, w.terrainAt(x, z), z)); x0 = x; z0 = z;
    }
    this.goal.copy(way.shift()!); this.way = way;
    return true;
  }

  /** Can something small walk straight from a to b? */
  private open(ax: number, az: number, bx: number, bz: number): boolean {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.45);
    for (let i = 1; i <= n; i++) if (!this.sand(ax + (bx - ax) * i / n, az + (bz - az) * i / n, 0.2)) return false;
    return true;
  }

  private findGoal(p: THREE.Vector3): boolean {
    const pl = this.ctx.player, own = p !== pl.pos, side = own ? Math.sign((p.x - pl.pos.x) * Math.cos(pl.yaw) - (p.z - pl.pos.z) * Math.sin(pl.yaw)) : 0;
    const w = this.ctx.world, start = Math.random() * Math.PI * 2;
    for (const [near, far] of [[8, 14], [5.5, 9], [3, 5.5]]) for (let k = 0; k < 26; k++) {
      const a = start + k * 2.4, d = near + (far - near) * ((k * 0.618) % 1), x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d;
      if (own && side * (Math.sin(a) * Math.cos(pl.yaw) - Math.cos(a) * Math.sin(pl.yaw)) < 0.12) continue;      // not over the legs of whoever lies there
      if (w.isClear(x, z, 0.6) || !this.sand(x, z, 0.9) || !this.open(p.x, p.z, x, z)) continue;
      this.goal.set(x, w.terrainAt(x, z), z);
      return true;
    }
    return false;
  }

  /** The crab comes out of the sand somewhere near and walks up to whoever lies there. */
  private arrive(): boolean {
    const p = this.ctx.player.pos, w = this.ctx.world, yaw = this.ctx.player.yaw;
    for (let k = 0; k < 24; k++) {
      const a = yaw + (k % 2 ? 1 : -1) * (0.5 + 0.11 * k), d = 4.2 + (k % 5) * 0.5, x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d;
      const s = k % 2 ? 1 : -1, ex = p.x + Math.sin(yaw + s * 1.25) * 1.05, ez = p.z + Math.cos(yaw + s * 1.25) * 1.05;
      if (!this.sand(x, z, 0.2) || !this.sand(ex, ez, 0.2) || !this.open(x, z, ex, ez) || !this.open(ex, ez, this.goal.x, this.goal.z)) continue;
      this.at.set(x, w.terrainAt(x, z), z); this.slip.set(ex, 0, ez);
      return true;
    }
    return false;
  }

  /** Walks towards a place; true when it is there. */
  private go(dt: number, to: THREE.Vector3, speed: number): boolean {
    const dx = to.x - this.at.x, dz = to.z - this.at.z, d = Math.hypot(dx, dz);
    if (d < 0.03) { this.crab.update(dt, this.time, 0); return true; }
    const sway = Math.min(1, d / 1.5) * 0.35 * Math.sin(this.time * 1.7), want = Math.atan2(dx, dz) + sway;
    this.yaw += Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)) * (1 - Math.exp(-dt * 7));
    const step = Math.min(d, speed * dt), dir = d < 0.4 ? Math.atan2(dx, dz) : this.yaw;
    this.at.x += Math.sin(dir) * step; this.at.z += Math.cos(dir) * step;
    this.at.y = this.ctx.world.terrainAt(this.at.x, this.at.z);
    this.crab.update(dt, this.time, step);
    if (Math.hypot(this.at.x - this.lastPrint.x, this.at.z - this.lastPrint.z) > PACE) this.print();
    this.ticks -= step;
    if (this.ticks < 0) { this.ticks = 0.16; this.ctx.audio.playAt('step_sand', this.at.x, this.at.y, this.at.z, 0.16, 1.5, 14, 1.9); }
    return false;
  }
  private time = 0;

  private print(): void {
    this.lastPrint.copy(this.at);
    this.ctx.world.terrainNormalAt(this.at.x, this.at.z, N);
    Q.setFromUnitVectors(UP, N).multiply(R.setFromAxisAngle(UP, this.yaw));
    this.prints.setMatrixAt(this.printed++ % TRACKS, M.compose(A.set(this.at.x, this.at.y + 0.004, this.at.z), Q, S.setScalar(1)));
    this.prints.instanceMatrix.needsUpdate = true; this.prints.count = Math.min(TRACKS, this.printed); this.prints.visible = true;
  }

  /** It is over: whatever is still about goes away once nobody is near. */
  private leave(): void {
    if (this.phase === 'digging' && this.ctx.player.poseLock) this.ctx.player.endPose();
    this.phase = 'none'; this.crab.group.visible = false; this.hole.visible = false;
    if (this.rest === 'crab') this.fetch();
    if (this.old && !this.oldLies) this.old.obj.visible = false;
  }
  private oldLies = false;

  private turnTo(dt: number, x: number, z: number, rate = 5): void {
    const want = Math.atan2(x - this.at.x, z - this.at.z);
    this.yaw += Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)) * (1 - Math.exp(-dt * rate));
  }

  /** The hole at the goal: `size` 0 is none, 1 the finished one. Its heap lies on the side away from the crab. */
  private dent(size: number): void {
    const h = this.hole, k = 0.08 + 0.38 * size;
    h.visible = size > 0.01; h.position.copy(this.goal);
    this.ctx.world.terrainNormalAt(this.goal.x, this.goal.z, N);
    h.quaternion.setFromUnitVectors(UP, N).multiply(R.setFromAxisAngle(UP, this.homeYaw + Math.PI));
    h.position.addScaledVector(N, 0.012); h.scale.set(k, k * 0.9, k);
    this.filled = size;
  }
  private filled = 0; private rested = 0;

  /** The hat slides off the shell and comes to rest behind it. */
  private reveal(): void {
    const h = this.cover;
    if (!h) return;
    h.obj.updateMatrix(); this.slipFrom.copy(h.obj.matrix); this.slip.set(this.at.x - Math.sin(this.yaw) * 0.62, 0, this.at.z - Math.cos(this.yaw) * 0.62);
    this.slip.y = this.ctx.world.terrainAt(this.slip.x, this.slip.z);
  }
  private slide(k: number): void {
    const h = this.cover;
    if (!h) return;
    this.arc(h, this.slipFrom, this.onSand(this.slip, this.yaw + 0.6), k, 0.1);
    if (k < 1) return;
    if (h === this.hat) { this.rest = 'left'; this.spot.copy(this.slip); this.turn = this.yaw + 0.6; } else this.oldLies = true;
  }

  private walkOff(dt: number, d: number): void {
    const pl = this.ctx.player, lying = this.wasLying, p = this.crab.pose;
    this.still = Math.max(0, this.still - dt); this.dash = Math.max(0, this.dash - dt);
    const close = !lying && d < 1.7;
    if (close && !this.dash) { this.still = Math.max(this.still, 0.8); this.near_ += dt; } else this.near_ = Math.max(0, this.near_ - dt * 0.5);
    if (this.near_ > 4.5) { this.near_ = 0; this.still = 0; this.dash = 1.3; }                 // it cannot stand it any longer
    let speed = 0;
    if (this.dash) speed = 1.5;
    else if (this.still > 0) speed = 0;
    else if (lying) { this.burst -= dt; if (this.burst < 0) { this.going = !this.going; this.burst = this.going ? 1.1 + Math.random() * 1.3 : 0.5 + Math.random() * 0.8; } speed = this.going ? 0.5 * this.pace : 0; }
    else if (d > 9) { speed = 0; this.turnTo(dt, pl.pos.x, pl.pos.z, 2); }                       // it waits, and looks back
    else speed = (d < 4 ? 0.95 : 0.62) * this.pace;
    const hides = this.still > 0;
    this.lift += ((hides ? 0 : speed ? RISE : RISE * (0.35 + 0.25 * Math.sin(this.time * 2.3))) - this.lift) * (1 - Math.exp(-dt * (hides ? 24 : 7)));
    this.tilt += ((speed > 1 ? 0.1 : !hides && !speed ? 0.16 : 0) - this.tilt) * (1 - Math.exp(-dt * 7));
    p.hide += ((hides ? 1 : 0) - p.hide) * (1 - Math.exp(-dt * 14));
    p.wave += ((this.bare && !speed && !hides && !lying && d > 3 ? 1 : 0) - p.wave) * (1 - Math.exp(-dt * 6));      // come on!
    this.lost = d > 40 ? this.lost + dt : 0;
    if (this.lost > 3) { this.leave(); return; }
    if (!speed) { this.crab.update(dt, this.time, 0); return; }
    if (!this.go(dt, this.goal, speed)) return;
    const next = this.way.shift();
    if (next) this.goal.copy(next); else { this.phase = this.act === 'round' ? 'put' : 'show'; this.t = 0; }
  }

  /** Off towards the water, and into the sand. */
  private bye(): void {
    const w = this.ctx.world, p = this.ctx.player.pos;
    this.phase = 'bye'; this.t = 0; this.still = 0;
    let best = 1e9;
    for (let k = 0; k < 20; k++) {
      const a = k / 20 * Math.PI * 2, x = this.at.x + Math.sin(a) * 4.5, z = this.at.z + Math.cos(a) * 4.5, v = w.terrainAt(x, z) - 0.25 * Math.hypot(x - p.x, z - p.z);
      if (v < best && this.open(this.at.x, this.at.z, x, z)) { best = v; this.goal.set(x, 0, z); }
    }
  }

  near(player: Player): Near | null {
    if (this.reach.then || player.state !== 'ground') return null;
    const p = player.pos, d = Math.hypot(p.x - this.at.x, p.z - this.at.z);
    if (this.phase === 'ready') { const g = Math.hypot(p.x - this.goal.x, p.z - this.goal.z); if (g < 1.5) return { d: g * 0.5, text: '用手挖挖看', act: () => this.kneel(player) }; }
    if (this.phase === 'lead' && !this.wasLying && this.cover && d < 1.3) return { d, text: this.rest === 'crab' ? '拿回草帽' : '掀开草帽看看', act: () => this.caught(player) };
    if (this.rest === 'left' && !this.back && Math.hypot(p.x - this.spot.x, p.z - this.spot.z) < 1.35) return { d: 0.9, text: '捡起帽子戴上', act: () => this.stoop(player, this.spot, () => this.fetch()) };
    if (this.oldLies && this.old && Math.hypot(p.x - this.old.obj.position.x, p.z - this.old.obj.position.z) < 1.35 && !player.character.hatName) return { d: 0.95, text: '捡起草帽戴上', act: () => this.stoop(player, this.old!.obj.position, () => {
      // from now on it is the player's
      const ch = player.character, h = this.old!;
      ch.hatOff = true;
      void ch.setLook({ hat: 'Hat_Straw' }); saveLook(ch.look);
      this.drop(); this.hat = ch.copyHat(); this.hatOf = ch.hatName;
      if (!this.hat) return;
      this.ctx.group.add(this.hat.obj); h.obj.updateMatrix(); this.place(this.hat, h.obj.matrix);
      ch.hatOff = true; this.rest = 'left'; this.oldLies = false; h.obj.visible = false;
      this.fetch();
    }) };
    return null;
  }

  private caught(player: Player): void {
    this.still = 3; this.near_ = 0; this.dash = 0;
    this.stoop(player, this.at, () => {
      if (this.phase !== 'lead') return;
      if (this.rest === 'crab') this.fetch(); else this.reveal();
      this.phase = 'fright'; this.t = 0; this.crab.pose.hide = 1;
    });
  }

  /** Down on one knee, a hand to the brim, and then `then`. */
  private stoop(player: Player, at: THREE.Vector3, then: () => void): void {
    const p = player.pos, a = Math.atan2(p.x - at.x, p.z - at.z);
    player.startPose('kneel', { x: at.x + Math.sin(a) * 0.62, z: at.z + Math.cos(a) * 0.62, yaw: a + Math.PI, duration: 1.15 });
    if (player.state !== 'pose') { then(); return; }
    player.gaze = this.reach.at; this.reach.t = 0; this.reach.at.copy(at).add(A.set(Math.sin(a) * 0.17, 0.05, Math.cos(a) * 0.17)); this.reach.then = then;
  }
  /** Where the eyes are kept while something happens at one's knees. */
  private stare = new THREE.Vector3();
  private reach: { t: number; at: THREE.Vector3; then: (() => void) | null } = { t: 9, at: new THREE.Vector3(), then: null };
  private stooping(dt: number): void {
    const r = this.reach, pl = this.ctx.player;
    if ((pl.gaze === r.at || pl.gaze === this.stare) && r.t > 1.2 && this.phase !== 'digging' && this.phase !== 'gift') pl.gaze = null;
    if (r.t > 1.2) return;
    r.t += dt;
    const own = this.back && this.hat ? A.copy(this.hat.obj.position).addScaledVector(B.set(Math.sin(this.ctx.player.yaw), 0, Math.cos(this.ctx.player.yaw)), 0.15) : r.at;      // the hand goes with it
    this.ctx.player.character.reach('R', own, { weight: smooth(0.1, 0.5, r.t) * (1 - smooth(0.95, 1.2, r.t)) });
    if (r.t > 0.55 && r.then) { const f = r.then; r.then = null; f(); }
  }

  private kneel(player: Player): void {
    const p = player.pos, g = this.goal, a = Math.atan2(p.x - g.x, p.z - g.z);
    player.startPose('kneel', { x: g.x + Math.sin(a) * 0.52, z: g.z + Math.cos(a) * 0.52, yaw: a + Math.PI, lock: true });
    if (player.state !== 'pose') return;
    player.gaze = this.stare.copy(g); this.phase = 'digging'; this.t = 0; this.scratch = 0.3;
  }

  overlay(_offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void { if (this.phase === 'digging') hint('正在挖…'); }

  update(dt: number, time: number): void {
    this.time = time;
    const pl = this.ctx.player, ch = pl.character, how = pl.posing, lying = how === 'lie' || how === 'lounge' || how === 'bed';
    if (!this.built) this.build();
    if (lying && !this.wasLying && this.phase !== 'digging') {
      if (this.rest === 'head' && ch.hatName) this.takeOff(pl.yaw);
      this.met = false;
      if (this.bare || this.phase === 'ready' || this.phase === 'gift' || this.phase === 'dance') this.bye();      // enough of that, there is a hat to carry
    }
    // once every time somebody lies down on the sand
    if (lying && !this.met && this.phase === 'bye') this.t = 13;
    if (lying && !this.met && this.built && this.phase === 'none' && !pl.poseLock) {
      this.met = true;
      const p = pl.pos, w = this.ctx.world, low = Math.abs(p.y - w.terrainAt(p.x, p.z)) < 0.6;
      if (this.rest === 'left' && !this.back) this.rest = 'sand';                                    // it still lies where it was last carried to
      if (low && BEACH.has(w.meta.zoneNames[w.zoneAt(p.x, p.z)] ?? '')) this.begin(this.rest === 'sand');
    }
    if (!lying && this.wasLying && this.phase !== 'none') {
      if (this.phase === 'wait') this.phase = 'none';
      else if (this.phase === 'lead' || this.phase === 'peek' || this.phase === 'come') { this.still = 2.4; this.lift = 0; }      // who, me? I am a hat
    }
    this.wasLying = lying;
    this.carryHat(dt, lying);
    this.live(dt, time);
    this.stooping(dt);
    if (this.phase !== 'none') this.rested = 0;
    else if (this.hole.visible && (this.rested += dt) > 25) this.dent(Math.max(0, this.filled - dt / 4));      // the sand runs back
    if (this.prints.visible && this.phase === 'none' && Math.hypot(pl.pos.x - this.lastPrint.x, pl.pos.z - this.lastPrint.z) > 60) { this.prints.visible = false; this.printed = 0; }
    if (this.oldLies && this.old && Math.hypot(pl.pos.x - this.old.obj.position.x, pl.pos.z - this.old.obj.position.z) > 45) { this.oldLies = false; this.old.obj.visible = false; }
  }

  private live(dt: number, time: number): void {
    if (this.phase === 'none') return;
    const pl = this.ctx.player, w = this.ctx.world, crab = this.crab, p = crab.pose, lying = this.wasLying, d = Math.hypot(pl.pos.x - this.at.x, pl.pos.z - this.at.z);
    const soft = (v: number, to: number, rate: number) => v + (to - v) * (1 - Math.exp(-dt * rate));
    this.t += this.phase === 'wait' ? -dt : dt;
    switch (this.phase) {
      case 'wait': {
        if (this.t > 0) return;
        const own = this.rest === 'sand';
        if (own) { this.at.copy(this.spot); this.yaw = this.turn; }
        else if (!this.arrive()) { this.phase = 'none'; return; }
        this.phase = own ? 'peek' : 'come'; this.t = 0; this.burrow = own ? 0 : 1; this.lift = this.tilt = 0; this.printed = 0; this.prints.count = 0; this.near_ = this.dash = this.still = this.lost = 0;
        Object.assign(p, { hide: 1, wave: 0, dig: 0, look: 0 });
        if (own) this.rest = 'crab';
        crab.group.visible = true; this.oldLies = false; this.hole.visible = false;
        if (this.small && this.small.obj.parent !== crab.crown) crab.crown.add(this.small.obj);
        return;
      }
      case 'come': {                               // out of the sand, and up to the player
        const was = this.burrow;
        this.burrow = Math.max(0, 1 - this.t / 1.4);
        if (was > 0.5 && this.burrow <= 0.5) { this.clods.burst(A.copy(this.at), B.set(0, 1.1, 0), 6, 0.9); this.ctx.audio.playAt('step_sand', this.at.x, this.at.y, this.at.z, 0.4, 2, 16, 1.3); }
        if (this.t < 1.9) { crab.update(dt, time, 0); break; }
        if (this.still > 0) { this.phase = 'lead'; break; }
        this.lift = soft(this.lift, RISE, 7); p.hide = soft(p.hide, 0, 6);
        this.burst -= dt; if (this.burst < 0) { this.going = !this.going; this.burst = this.going ? 1.4 : 0.5; }
        if (!this.going) crab.update(dt, time, 0);
        else if (this.go(dt, this.slip, 0.75)) { this.phase = 'peek'; this.t = 0; }
        break;
      }
      case 'peek': {                               // the brim comes up, two eyes look out, down again; then it dares
        // (most days it has no time for looking about twice)
        const q = this.twice ? this.t : this.t + 1.5, up = Math.max(smooth(0, 0.25, q) - smooth(0.5, 0.62, q), smooth(1.5, 1.9, q) - smooth(2.7, 2.82, q));
        if (this.t < 0.7 && this.t - dt <= 0) this.ctx.audio.playAt('step_sand', this.at.x, this.at.y, this.at.z, 0.35, 1.5, 12, 1.6);
        this.lift = 0.034 * up; this.tilt = 0.2 * up; p.hide = 1 - up; p.look = 0.9 * Math.sin((q - 1.6) * 3.6) * up;
        this.turnTo(dt, pl.pos.x, pl.pos.z, 3);
        crab.update(dt, time, 0);
        if (q > 3.1 || this.still > 0) { this.phase = 'lead'; p.look = 0; this.burst = 0; this.going = false; }
        break;
      }
      case 'lead': this.walkOff(dt, d); if ((this.phase as Phase) === 'none') return; break;
      case 'show': {                               // arrived: it shows itself, waves, and scratches at the spot
        if (this.t < 0.02 + dt) { this.still = 0; this.burst = 0; }
        if (this.burst === 0) {
          // it waits under the hat until somebody has come
          this.lift = soft(this.lift, RISE * (0.5 + 0.4 * Math.sin(time * 3)), 6); p.hide = soft(p.hide, 0.2, 6); this.turnTo(dt, pl.pos.x, pl.pos.z, 3); crab.update(dt, time, 0);
          if (d > 40) { this.leave(); return; }
          if (this.t > 14 && this.wasLying) {        // nobody comes: then the hat goes back to where it was
            if (this.rest === 'crab' && this.open(this.at.x, this.at.z, this.spot.x, this.spot.z)) { this.act = 'round'; this.goal.copy(this.spot); this.phase = 'lead'; this.burst = 0; this.going = true; }
            else if (this.rest === 'crab') { this.leave(); return; } else { this.bare = true; this.bye(); }
            break;
          }
          if (d < 5.5 && !this.wasLying && this.t > 0.5) { this.burst = 1; this.t = 0.05; this.reveal(); this.ctx.audio.playAt('canvas', this.at.x, this.at.y, this.at.z, 0.25, 2, 18, 1.8); }
          break;
        }
        const slid = smooth(0, 0.7, this.t);
        if (this.rest === 'crab' || !this.oldLies) this.slide(slid);
        p.hide = soft(p.hide, 0, 8); this.lift = 0;
        p.wave = smooth(0.8, 1.2, this.t) - smooth(2.9, 3.3, this.t);
        this.turnTo(dt, pl.pos.x, pl.pos.z, 5);
        crab.update(dt, time, 0);
        if (this.t > 2.2 && this.act === 'dance') { this.phase = 'dance'; this.t = 0; this.homeYaw = this.yaw; break; }
        if (this.t > 3.4) { this.phase = 'ready'; this.t = 0; this.scratch = 0; this.hole.visible = true; this.slip.set(this.at.x - Math.sin(this.yaw) * 0.3, 0, this.at.z - Math.cos(this.yaw) * 0.3); }
        break;
      }
      case 'ready': case 'digging': {              // it steps aside and scratches; the player digs
        this.lost = d > 40 ? this.lost + dt : 0;
        if (this.lost > 2) { this.leave(); return; }
        const beside = A.set(this.goal.x + Math.cos(this.homeYaw) * 0.46, 0, this.goal.z - Math.sin(this.homeYaw) * 0.46);
        if (this.t < dt * 1.5 && this.phase === 'ready') this.homeYaw = Math.atan2(pl.pos.x - this.goal.x, pl.pos.z - this.goal.z);
        const there = Math.hypot(beside.x - this.at.x, beside.z - this.at.z) < 0.04;
        const digging = this.phase === 'digging';
        p.dig = soft(p.dig, there && !digging && Math.sin(time * 0.9) > -0.3 ? 1 : 0, 6); p.hide = soft(p.hide, 0, 5);
        if (!there) this.go(dt, B.copy(beside), 0.4); else { this.turnTo(dt, digging ? pl.pos.x : this.goal.x, digging ? pl.pos.z : this.goal.z, 6); crab.update(dt, time, 0); }
        const size = digging ? 0.4 + 0.6 * smooth(0, DIG, this.t) : 0.4 * smooth(0.6, 3, this.t);
        this.dent(size);
        this.scratch -= dt;
        if (this.scratch < 0 && (digging || p.dig > 0.7)) {
          this.scratch = digging ? 0.42 : 0.7;
          this.ctx.audio.playAt('step_sand', this.goal.x, this.goal.y, this.goal.z, digging ? 0.7 : 0.25, 3, 25, digging ? 1 : 1.6);
          this.clods.burst(C.copy(this.goal).setY(this.goal.y + 0.04), B.set((Math.random() - 0.5) * 0.7, digging ? 1.3 : 0.8, (Math.random() - 0.5) * 0.7), digging ? 4 : 2);
        }
        if (!digging) break;
        if (pl.state !== 'pose' || !pl.poseLock) { this.phase = 'ready'; this.t = 3; break; }
        pawing(pl, time, smooth(0, 0.4, this.t) * (1 - smooth(DIG - 0.35, DIG, this.t)));
        if (this.t < DIG) break;
        pl.endPose();
        this.ctx.store.add(WALKS);
        this.phase = 'gift'; this.t = 0;
        if (this.first && this.small) {
          this.small.obj.visible = true; this.small.obj.removeFromParent(); this.ctx.group.add(this.small.obj);
          this.ctx.synth.ding(this.goal.x, this.goal.y + 0.5, this.goal.z, 1.7, 0.9);
        } else this.digs.unearth(this.goal.x, this.goal.y, this.goal.z);
        break;
      }
      case 'gift': {                               // a small hat comes up; it was the crab's all along
        if (pl.gaze) {                             // through one's own eyes: down there until the crab has it on, or one walks off
          if (pl.speed > 0.5 || pl.state !== 'ground' && pl.state !== 'pose') pl.gaze = null;
          else pl.gaze = this.stare.lerp(this.first && this.t < 2.4 && this.small ? this.small.obj.position : this.at, 1 - Math.exp(-dt * 5));
        }
        p.dig = soft(p.dig, 0, 8);
        const s = this.small!, glad = smooth(this.first ? 3.2 : 0.8, this.first ? 3.7 : 1.3, this.t);
        if (this.first && this.t < 3.2) {
          const up = smooth(0, 0.8, this.t), over = smooth(2.1, 3.1, this.t);
          crab.crown.updateWorldMatrix(true, false); crab.crown.matrixWorld.decompose(B, Q, S);
          A.set(this.goal.x, this.goal.y + 0.05 + 0.5 * up + 0.02 * Math.sin(this.t * 3), this.goal.z);
          s.obj.position.lerpVectors(A, B, over); s.obj.position.y += 0.5 * over * (1 - over);
          s.obj.quaternion.setFromAxisAngle(UP, this.t * 2).slerp(Q, over); s.obj.scale.setScalar(TINY * (1 + 0.5 * up * (1 - over)));
          p.look = 0; this.turnTo(dt, this.goal.x, this.goal.z, 6);
        } else if (this.first && s.obj.parent !== crab.crown) {
          this.wears = true; crab.crown.add(s.obj); s.obj.position.set(0, 0, 0); s.obj.quaternion.identity(); s.obj.scale.setScalar(TINY);
          this.ctx.audio.playAt('pop', this.at.x, this.at.y, this.at.z, 0.35, 2, 18, 1.5);
        }
        if (glad > 0 && this.t < (this.first ? 5.4 : 2.6)) this.yaw += dt * 5.2 * Math.sin(Math.PI * Math.min(1, (this.t - (this.first ? 3.2 : 0.8)) / 1.6)) * (this.t < (this.first ? 4.8 : 2.4) ? 1 : 0);
        p.wave = glad * (1 - smooth(this.first ? 7 : 4.4, this.first ? 7.5 : 4.9, this.t));
        if (this.t > (this.first ? 5 : 2.6)) this.turnTo(dt, pl.pos.x, pl.pos.z, 5);
        crab.update(dt, time, 0);
        if (this.t > (this.first ? 7.6 : 5)) this.bye();
        break;
      }
      case 'dance': {                              // both claws up: three steps this way, three steps that way, and a twirl
        const beat = this.t * 7.5, side = Math.floor(this.t / 1.7) % 2 ? -1 : 1, twirl = this.t % 3.4 > 2.8;
        p.wave = soft(p.wave, 1, 6) * smooth(6.8, 6.3, this.t); p.hide = 0; p.look = 0.5 * Math.sin(beat);
        if (twirl) this.yaw += dt * Math.PI * 2 / 0.6;
        else this.turnTo(dt, pl.pos.x, pl.pos.z, 7);
        const step = twirl ? 0 : 0.16 * dt * Math.max(0, Math.sin(beat)) * 2, x = this.at.x + Math.cos(this.homeYaw) * side * step, z = this.at.z - Math.sin(this.homeYaw) * side * step;
        this.at.set(x, w.terrainAt(x, z), z); crab.update(dt, time, step);
        this.ticks -= dt;
        if (this.ticks < 0) { this.ticks = Math.PI * 2 / 7.5; this.ctx.audio.playAt('step_sand', x, this.at.y, z, 0.22, 2, 16, 1.7); }
        if (this.t > 6.8) { p.wave = 0; this.ctx.store.add(WALKS); this.bye(); }
        break;
      }
      case 'put': {                                // round once: the hat goes down again, and what carried it into the sand below
        this.lift = soft(this.lift, 0, 9); this.tilt = soft(this.tilt, 0, 9); p.hide = soft(p.hide, 1, 9); crab.update(dt, time, 0);
        if (this.t < 0.7) break;
        this.lift = this.tilt = 0;
        if (this.rest === 'crab') { this.spot.copy(this.at); this.turn = this.yaw; this.rest = lying ? 'sand' : 'left'; this.move = 1; }
        if (!this.first) this.ctx.store.add(WALKS);
        this.phase = 'bye'; this.t = 13;
        break;
      }
      case 'fright': {                             // under the open sky all of a sudden
        if (this.rest !== 'crab' && this.first && this.old && !this.hat) { if (!this.oldLies) this.slide(smooth(0, 0.6, this.t)); }
        p.hide = this.t < 1.5 ? 1 : soft(p.hide, 0, 7); this.lift = 0;
        crab.update(dt, time, 0);
        // it has not come all this way for a hat: it pulls itself together and shows the way without one
        if (this.t > 2.4 && this.act === 'round') this.bye();
        else if (this.t > 2.4) { this.bare = true; this.phase = 'lead'; this.t = 0; this.near_ = this.still = this.lost = 0; this.dash = 1.3; }
        break;
      }
      case 'bye': {
        p.wave = soft(p.wave, 0, 6); p.dig = soft(p.dig, 0, 8);
        if (this.burrow > 0 || this.go(dt, this.goal, 0.8) || this.t > 12) {
          if (!this.burrow) this.clods.burst(A.copy(this.at), B.set(0, 1, 0), 6, 0.9);
          this.burrow = Math.min(1, this.burrow + dt / 1.2); p.hide = this.burrow; crab.update(dt, time, 0);
          if (this.burrow >= 1) { this.phase = 'none'; crab.group.visible = false; return; }
        }
        break;
      }
    }
    // ---- where all this is
    w.terrainNormalAt(this.at.x, this.at.z, N);
    Q.setFromUnitVectors(UP, N).multiply(R.setFromAxisAngle(UP, this.yaw));
    const hop = (this.phase === 'gift' || this.phase === 'dance') && p.wave > 0.4 ? 0.03 * Math.abs(Math.sin(time * 9)) : 0;
    crab.group.position.set(this.at.x, this.at.y + hop - 0.13 * this.burrow, this.at.z); crab.group.quaternion.copy(Q);
    const h = this.cover, carried = this.phase === 'come' || this.phase === 'peek' || this.phase === 'lead' || this.phase === 'put' || (this.phase === 'show' && this.burst === 0);
    if (this.small && this.small.obj.parent === crab.crown) this.small.obj.visible = this.wears && !(h && carried);      // under a big hat there is no room for the small one
    if (h && carried && !this.back) {
      const jog = this.lift * 0.12 * Math.sin(time * 19);
      this.place(h, this.onSand(this.at, this.yaw, this.lift + jog - (this.burrow > 0 ? 0.16 * this.burrow : 0), this.tilt));
    }
  }
  private homeYaw = 0;
}

/** Prints of pointed feet: five small dents to a step. */
function tracks(ctx: PlayCtx): THREE.InstancedMesh {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [];
  for (const [x, z, r] of [[0.062, 0.02, 0.012], [0.072, -0.018, 0.01], [-0.064, 0, 0.012], [-0.07, 0.03, 0.01], [0.012, -0.03, 0.009]]) {
    const c = pos.length / 3;
    pos.push(x, 0, z); nor.push(0, 1, 0); col.push(0.27, 0.2, 0.12);
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; pos.push(x + Math.cos(a) * r, 0, z + Math.sin(a) * r * 1.5); nor.push(Math.cos(a) * 0.3, 0.95, Math.sin(a) * 0.3); col.push(0.5, 0.39, 0.26); idx.push(c, c + 1 + (i + 1) % 9, c + 1 + i); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  const like = ctx.models.spawnMany('sandClod', 1)[0], m = new THREE.InstancedMesh(g, like.material, TRACKS), white = new THREE.Color(1, 1, 1);
  for (let i = 0; i < TRACKS; i++) m.setColorAt(i, white);
  m.count = 0; m.receiveShadow = true; m.castShadow = false; m.frustumCulled = false;
  return m;
}
