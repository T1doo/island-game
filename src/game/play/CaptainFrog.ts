import * as THREE from 'three';
import type { LooseHat } from '../../player/character/looseHat';
import type { Player } from '../../player/Player';
import { ROCKS, STAGE } from '../../world/RiverTrip';
import type { Offer } from '../Interact';
import { Knees, LEFT } from '../turtles/kneel';
import { smooth, type PlayCtx } from './kit';

/** Where the hat runs aground, on the gravel below the last landing. */
const SHORE = { s: 283, off: 4.0 };
/** Seconds: from the head into the water; the kneeling, with the hand on the brim, the hat on its way up, and back on the head. */
const OFF = 0.75, KNEEL = 2.7, GRIP = 0.75, LIFT = 1.05, ON = 2.0;
/** Seconds the frog takes to look round before it leaves. */
const LOOK = 4.2;
const V = new THREE.Vector3(), W = new THREE.Vector3(), Q = new THREE.Quaternion(), R = new THREE.Quaternion(), E = new THREE.Euler(), M = new THREE.Matrix4(), S = new THREE.Vector3(), BALL = new THREE.Sphere(), FR = new THREE.Frustum(), ONE = new THREE.Vector3(1, 1, 1);

type Stage = 'none' | 'off' | 'float' | 'ashore' | 'pick' | 'home';

/**
 * A hat that is knocked off by the old trunk is not lost: it comes down the river after the raft, upside down like a
 * little boat, and runs aground below the landing. Now and then somebody has got in on the way.
 */
export class CaptainFrog {
  private hat: LooseHat | null = null; private name = ''; private stage: Stage = 'none';
  private t = 0; private s = 0; private off = 0; private v = 0; private yaw = 0; private spin = 0;
  private from = new THREE.Matrix4(); private to = new THREE.Matrix4();
  private frog: THREE.Group; private crew = false; private aboard = false; private seen = 0; private leap = -1; private turn = 0; private start = new THREE.Vector3(); private aim = 0; private croaked = 0;
  private knees: Knees;

  constructor(private ctx: PlayCtx) {
    this.knees = new Knees(ctx);
    this.frog = ctx.models.spawn('frog'); this.frog.visible = false; this.frog.scale.setScalar(1.15); this.frog.rotation.order = 'YXZ';
    ctx.group.add(this.frog);
  }

  get busy(): boolean { return this.knees.busy; }
  get hint(): string { return this.knees.hint; }

  /** The trunk has hit whoever stands at (s, off) on the river. True when that has cost them the hat. */
  knock(s: number, off: number): boolean {
    const ch = this.ctx.player.character, name = ch.hatName;
    if (this.stage !== 'none' || !name || ch.hatOff) return false;
    const hat = ch.copyHat();
    if (!hat) return false;
    this.hat = hat; this.name = name; this.ctx.group.add(hat.obj);
    this.from.copy(this.onHead() ?? M.setPosition(this.ctx.player.pos)); ch.hatOff = true;
    this.set('off'); this.s = s - 2.6; this.off = off; this.v = 0.5; this.yaw = this.ctx.player.yaw; this.spin = 0.7;
    const met = this.ctx.store.get('raft.captain');
    this.crew = !met || Math.random() < 0.45; this.aboard = false; this.seen = this.turn = this.croaked = 0; this.leap = -1;
    return true;
  }

  private set(s: Stage): void { this.stage = s; this.t = 0; }

  private onHead(): THREE.Matrix4 | null {
    const head = this.ctx.player.character.bone('Head');
    if (!head || !this.hat) return null;
    head.updateWorldMatrix(true, false);
    return M.multiplyMatrices(head.matrixWorld, this.hat.onHead);
  }

  /** Upside down on the water, or on the gravel under it where it is shallow. */
  private afloat(time: number): THREE.Matrix4 {
    const w = this.ctx.world, h = this.hat!, p = w.river.beside(this.s, this.off), bed = w.groundAt(p.x, p.z, p.y + 0.6), rock = this.stage === 'ashore' || this.stage === 'pick' ? 0.25 : 1;
    const y = Math.max(p.y + h.h * 0.78 + 0.008 * Math.sin(time * 2.1), bed + h.h * 0.94);
    Q.setFromEuler(E.set(Math.PI + 0.07 * rock * Math.sin(time * 1.7), this.yaw, 0.06 * rock * Math.sin(time * 1.3 + 1), 'YXZ'));
    return this.to.compose(V.set(p.x, y, p.z), Q, ONE);
  }

  private put(m: THREE.Matrix4): void { const o = this.hat!.obj; m.decompose(o.position, o.quaternion, o.scale); o.visible = true; }

  /** From one place to another, turning over on the way, `high` metres above the straight line. */
  private arc(a: THREE.Matrix4, b: THREE.Matrix4, k: number, high: number): void {
    const o = this.hat!.obj;
    b.decompose(V, Q, S); a.decompose(W, R, S);
    o.position.lerpVectors(W, V, k); o.position.y += high * 4 * k * (1 - k); o.quaternion.slerpQuaternions(R, Q, k); o.scale.setScalar(1); o.visible = true;
  }

  private end(): void {
    const ch = this.ctx.player.character, h = this.hat;
    if (h) { h.obj.removeFromParent(); h.obj.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) (o as THREE.SkinnedMesh).geometry.dispose(); }); }
    this.hat = null; this.stage = 'none'; ch.hatOff = ch.hatNear = false;
    if (this.leap < 0) this.frog.visible = false;
  }

  offer(player: Player): Offer | null {
    if (this.stage !== 'ashore' || this.busy || this.aboard || !this.hat) return null;
    const p = this.hat.obj.position;
    if (Math.hypot(p.x - player.pos.x, p.z - player.pos.z) > 2 || Math.abs(p.y - player.pos.y) > 1.2) return null;
    return { text: '捡回帽子', act: () => this.pick() };
  }

  private pick(): void {
    const h = this.hat!, p = h.obj.position.clone(), b = this.ctx.world.river.beside(this.s, this.off + 1), yaw = Math.atan2(p.x - b.x, p.z - b.z), brim = Math.min(0.15, h.r * 0.75);
    this.knees.start({
      at: { x: p.x, y: p.y, z: p.z }, yaw, seconds: KNEEL, far: 0.5, hint: '抖一抖水，戴回头上…', bow: [0.85, 0.55],
      hands: { R: (t, c) => {
        if (t > ON) return false;
        // the hand has the brim on its own side, and keeps it
        c.at.copy(h.obj.position).addScaledVector(LEFT, -brim); c.into.copy(LEFT); c.fingers.set(Math.sin(yaw), 0.2, Math.cos(yaw)); c.curl = 0.6; c.fist = false;
        return true;
      } },
      run: (t, was) => {
        if (this.stage === 'ashore') { this.set('pick'); h.obj.updateMatrix(); this.from.copy(h.obj.matrix); }
        if (was < GRIP && t >= GRIP) this.ctx.audio.playAt('splash_small', p.x, p.y, p.z, 0.25, 3, 25);
        const k = smooth(LIFT - 0.3, ON, t), head = k > 0 ? this.onHead() : null, ch = this.ctx.player.character;
        if (head) { this.to.copy(head); this.arc(this.from, this.to, k, 0.12); ch.hatNear = k > 0.9; }
        if (was < ON && t >= ON) this.end();
      },
      done: (ok) => { if (!ok && this.stage === 'pick') this.end(); },
    });
  }

  /** `raft`: how far down it is and whether the player is on it. */
  update(dt: number, time: number, raft: { s: number; on: boolean; arrived: boolean }): void {
    this.knees.update(dt);
    if (this.leap >= 0) this.jump(dt);
    const h = this.hat;
    if (!h || this.stage === 'none') return;
    const pl = this.ctx.player, ch = pl.character;
    this.t += dt;
    if (ch.hatName !== this.name) { this.end(); return; }                        // dressed anew meanwhile
    if (this.stage === 'pick') return;
    if (this.stage === 'home') {
      const head = this.onHead();
      if (head) { this.to.copy(head); this.arc(this.from, this.to, smooth(0, 0.8, this.t), 0.5); }
      if (this.t >= 0.8) this.end();
      return;
    }
    if (this.stage === 'off') {
      this.drift(dt, raft);
      this.arc(this.from, this.afloat(time), Math.min(1, this.t / OFF), 0.35);
      if (this.t >= OFF) { this.set('float'); const p = h.obj.position; this.ctx.audio.playAt('splash_small', p.x, p.y, p.z, 0.35, 4, 35); }
      return;
    }
    if (this.stage === 'float') this.drift(dt, raft);
    this.put(this.afloat(time));
    const p = h.obj.position, far = Math.hypot(p.x - pl.pos.x, p.z - pl.pos.z), left = !raft.on && this.stage === 'float' && !raft.arrived;
    // off the raft before the end, or gone on without it: it comes back by itself
    if (left && this.t > 1) { h.obj.updateMatrix(); this.from.copy(h.obj.matrix); if (far > 12) this.end(); else this.set('home'); this.frog.visible = false; return; }
    if (!raft.on && far > 22 && !this.busy) { this.end(); return; }
    this.captain(dt, time, far);
  }

  /** Down the river after the raft: now nearer, now further behind, round the boulders, and past it at the end. */
  private drift(dt: number, raft: { s: number; on: boolean; arrived: boolean }): void {
    const lag = 3.4 + Math.min(9, this.t * 0.45), past = raft.arrived || this.s > STAGE.s - 6, to = past ? SHORE.s : raft.s - lag, gap = to - this.s;
    const want = past ? Math.min(gap > 9 ? 2.6 : 0.95, Math.max(0.12, gap * 0.8)) : Math.min(4.2, Math.max(0.15, gap * 0.9));
    this.v += (want - this.v) * (1 - Math.exp(-dt * 1.6)); this.s += this.v * dt;
    // outside of the raft where it lies at the landing, then in to the bank
    let side = this.s > STAGE.s - 8 ? (this.s < STAGE.s + 2.6 ? -0.5 : SHORE.off) : 0.5 * Math.sin(this.s * 0.21);
    for (const [s, o, r] of ROCKS) if (Math.abs(s - this.s - 0.8) < 2.6 && Math.abs(side - o) < r + 0.45) side = o + (o > 0 ? -1 : 1) * (r + 0.45);
    this.off += (side - this.off) * (1 - Math.exp(-dt * 0.95));
    this.spin += (0.25 * Math.sin(this.s * 0.4) - this.spin) * (1 - Math.exp(-dt * 0.8)); this.yaw += this.spin * dt;
    if (past && this.s > SHORE.s - 0.15) this.set('ashore');
  }

  private captain(dt: number, time: number, far: number): void {
    const f = this.frog, h = this.hat!, cam = this.ctx.camera, p = h.obj.position, eye = p.distanceTo(cam.position);
    if (this.crew && !this.aboard && this.stage === 'float' && this.t > 4) {
      // it gets in while nobody is looking
      FR.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); BALL.set(p, 0.4);
      if (eye > 9 || !FR.intersectsSphere(BALL)) { this.aboard = f.visible = true; this.crew = false; this.turn = this.yaw; }
    }
    if (!this.aboard) return;
    if (this.stage === 'ashore' && far < 5.5) this.seen += dt; else if (this.stage === 'ashore' && this.t > 25) this.seen = Math.max(this.seen, LOOK);
    // it looks where it is going; ashore once round, bit by bit, and last at whoever stands there
    const you = Math.atan2(this.ctx.player.pos.x - p.x, this.ctx.player.pos.z - p.z), at = this.ctx.world.river.at(this.s), way = Math.atan2(at.dx, at.dz), near = this.stage === 'float' && far < 3.2;
    const want = this.seen > 2.6 || near ? you : this.seen > 1.5 ? way - 1.6 : this.seen > 0.5 ? way + 1.3 : way, d = Math.atan2(Math.sin(want - this.turn), Math.cos(want - this.turn));
    this.turn += THREE.MathUtils.clamp(d * 9, -5, 5) * dt;
    V.set(0, -h.h * 0.55, 0); f.position.copy(p).add(V); f.position.y += 0.003 * Math.sin(time * 7);
    f.rotation.set(-0.12, this.turn, 0);
    if ((near && !this.croaked) || (this.seen > 3 && this.croaked < 2)) { this.croaked = this.seen > 3 ? 2 : 1; this.ctx.synth.croak(p.x, p.y, p.z, 0.9); }
    if (this.seen > LOOK) {
      this.aboard = false; this.leap = 0; this.start.copy(f.position); this.aim = way - 0.5;      // out into the river
      this.ctx.store.add('raft.captain');
    }
  }

  /** Over the brim and into the water. */
  private jump(dt: number): void {
    const f = this.frog, k = (this.leap += dt / 0.55);
    if (k >= 1) { this.leap = -1; f.visible = false; this.ctx.audio.playAt('splash_small', f.position.x, f.position.y, f.position.z, 0.3, 4, 30); return; }
    f.position.set(this.start.x + Math.sin(this.aim) * 1.25 * k, this.start.y + 1.5 * k * (1 - k) - 0.12 * k, this.start.z + Math.cos(this.aim) * 1.25 * k);
    f.rotation.set((k - 0.5) * 1.1, this.aim, 0);
  }
}
