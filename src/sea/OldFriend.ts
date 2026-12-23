import * as THREE from 'three';
import type { Player } from '../player/Player';
import type { Contact } from '../player/Touch';
import { G } from '../render/globals';
import type { World } from '../world/World';
import type { Dive } from './Dive';
import { turtle } from './faunaModels';
import { addInstanceAnim, seaMaterial } from './material';
import type { Placed, SeaFlora } from './SeaFlora';

const clamp = THREE.MathUtils.clamp, TAU = Math.PI * 2;
const sm = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ease = (k: number, dt: number) => 1 - Math.exp(-k * dt);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** How big it has grown since it lay in the tub (there it was 0.52), and where its nose and the top of its shell are in the model. */
const SIZE = 0.74, NOSE = 0.83, NOSE_UP = 0.085, BACK = 0.21;
/** The circle it swims round somebody, and how fast (metres, radians a second). */
const ROUND = 2.2, TURN = 0.82;

export interface FriendHost {
  camera: THREE.Camera;
  /** which of the turtles that were carried back to the sea might come today (counted from 1); null when none has been gone long enough */
  who: () => number | null;
  /** whether somebody has met one before */
  known: () => boolean;
  /** it has touched the hand, and it was in the picture */
  seen: (who: number) => void;
  /** nothing else is going on: no page open, not in the cave */
  free: () => boolean;
  sound: (what: 'bubbles' | 'touch', x: number, y: number, z: number, strength: number) => void;
}

type Stage = 'away' | 'rise' | 'round' | 'meet' | 'touch' | 'lead' | 'show' | 'leave';

const H = new THREE.Vector3(), GOAL = new THREE.Vector3(), PACE = new THREE.Vector3(), WANT = new THREE.Vector3(), N = new THREE.Vector3(), V = new THREE.Vector3(), HAND = new THREE.Vector3();
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), S = new THREE.Vector3();

/**
 * A turtle that was nursed on 海龟沙滩 and carried back to the sea remembers who did it. Days later, while they swim over deep
 * water, it comes up from below, goes once round them, lays its nose into their hand and swims ahead to a clam with a pearl.
 * Nothing announces it; it is known by the drawing on its shell. The first time comes surely, later ones seldom.
 */
export class OldFriend {
  readonly mesh: THREE.InstancedMesh;
  stage: Stage = 'away';
  private inst: THREE.InstancedBufferAttribute; private mark: THREE.InstancedBufferAttribute;
  private pos = new THREE.Vector3(); private vel = new THREE.Vector3(); private yaw = 0; private pitch = 0; private roll = 0;
  private stroke = 0; private row = 0.5; private headL = 0; private headUp = 0;
  /** seconds in this stage; in the water; until one may come again; until the next look round */
  private t = 0; private held = 0; private rest = 0; private look = 0; private breath = 0; private still = 0;
  private who = 1; private swept = 0; private way = 1; private met = false; private first = true; private rolled = false;
  /** the clam it leads to */
  private clam: Placed | null = null; private best = 0; private idle = 0;
  /** `nose`: into the open hand; `back`: beside somebody who swims on, under the hand */
  private how: 'nose' | 'back' = 'nose';
  /** what the hand is on, as seen from the feet of the player */
  private skin = new THREE.Vector3(); private into = new THREE.Vector3(); private along = new THREE.Vector3();
  private near: Placed[] = [];
  /** 0 … 1: how much the picture should come closer, while hand and nose are together */
  close = 0;

  constructor(private world: World, private flora: SeaFlora, private dive: Dive, private player: Player, private host: FriendHost) {
    this.mesh = new THREE.InstancedMesh(turtle(false, true), seaMaterial({ motion: 'stroke', twoSided: true, sheen: 0.1, pattern: 'scutes', marked: true }), 1);
    this.inst = addInstanceAnim(this.mesh, () => [0, 0, 0, 0]); this.inst.setUsage(THREE.DynamicDrawUsage);
    this.mesh.geometry.setAttribute('aMark', this.mark = new THREE.InstancedBufferAttribute(new Float32Array(1), 1));
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = 'old-friend';
    this.mesh.setMatrixAt(0, M.makeScale(0, 0, 0));
  }

  /** for tests */
  get at(): object { return { stage: this.stage, t: this.t, held: this.held, x: this.pos.x, y: this.pos.y, z: this.pos.z, how: this.how, met: this.met, clam: this.clam && [this.clam.x, this.clam.y, this.clam.z] }; }

  update(dt: number, time: number): void {
    if (dt <= 0) return;
    const p = this.player, swims = p.state === 'swim' && !p.towed;
    const by = this.stage === 'touch' || (this.stage === 'meet' && this.how === 'nose' && this.still > 0.35 && this.t > 0.8) ? 1 : 0; this.close = Math.abs(by - this.close) < 0.004 ? by : this.close + (by - this.close) * ease(by ? 1.5 : 0.9, dt);
    if (this.stage === 'away') { this.wait(dt, swims); return; }
    this.t += dt;
    p.character.neck(H);
    const f = Math.sin(p.yaw), g = Math.cos(p.yaw), eyes = p.character.headless, speed = Math.hypot(p.vel.x, p.vel.z);
    PACE.set(p.vel.x, p.dive > 0.3 ? p.swimRise : 0, p.vel.z);
    this.still = speed < 0.9 ? this.still + dt : 0;
    if (!swims && this.stage !== 'leave') this.go('leave');
    const far = this.pos.distanceTo(H);

    // ---- where it wants to be, how fast that place moves, and how fast it may swim
    let max = 3.4, k = 1.6, face: number | null = null, tip = 0, gaze = 1;
    const carried = V.set(0, 0, 0);
    switch (this.stage) {
      case 'rise': {
        GOAL.set(H.x + f * 1.9 - g * 1.1, H.y - 0.45, H.z + g * 1.9 + f * 1.1); carried.copy(PACE); max = Math.max(3.6, speed + 2.8);
        if (far < 3.1) { this.go('round'); this.swept = 0; this.way = wrap(Math.atan2(this.vel.x, this.vel.z) - Math.atan2(H.x - this.pos.x, H.z - this.pos.z)) > 0 ? 1 : -1; } else if (this.t > 26) this.go('leave');
        break; }
      case 'round': {
        // once round, a little above and a little below, always looking in at the middle
        const a = Math.atan2(this.pos.x - H.x, this.pos.z - H.z); this.swept += dt * TURN;
        const b = a + this.way * 0.5, y = -0.35 + 0.4 * Math.sin(this.swept);
        GOAL.set(H.x + Math.sin(b) * ROUND, H.y + y, H.z + Math.cos(b) * ROUND);
        carried.set(Math.cos(a) * this.way * TURN * ROUND * 0.55, 0, -Math.sin(a) * this.way * TURN * ROUND * 0.55).add(PACE); max = Math.max(2.6, speed + 2);
        const side = wrap(a - p.yaw);           // in front and to the right of them it has come round
        if ((this.swept > TAU * 0.86 && side < 0.1 && side > -1.2) || this.swept > TAU * 1.5) this.go('meet');
        if (far > 14) this.go('rise');
        break; }
      case 'meet': case 'touch': {
        // whoever keeps still gets the nose into the palm; beside one who swims on it comes under the hand
        if (this.stage === 'meet') this.how = this.t > (this.first ? 9 : 6) && this.still < 0.3 ? 'back' : this.still > 0.35 ? 'nose' : this.how;
        const near = this.stage === 'touch' || this.how === 'back' || this.still > 0.35;
        if (this.how === 'nose') {
          const a = eyes ? 0.62 : 0.2, b = eyes ? 0.13 : 0.6, away = near ? 0 : 0.8, c = Math.cos(this.toward()), s = Math.sin(this.toward()), push = this.stage === 'touch' ? 0.02 * Math.sin(this.t * 3.4) : 0;
          HAND.set(H.x + f * a - g * b, H.y - (eyes ? 0.17 : 0.13), H.z + g * a + f * b);
          GOAL.set(HAND.x - s * (NOSE * SIZE + away - push), HAND.y - NOSE_UP * SIZE, HAND.z - c * (NOSE * SIZE + away - push));
          face = near ? this.toward() : p.yaw; tip = 0.05; gaze = near ? 0 : 1; max = 1.5 + speed;
        } else {
          HAND.set(H.x + f * 0.3 - g * 0.64, H.y - 0.32, H.z + g * 0.3 + f * 0.64);
          GOAL.set(HAND.x, HAND.y - BACK * SIZE, HAND.z); face = p.yaw; tip = Math.atan2(PACE.y, Math.max(1, speed)); max = 1.8 + speed; gaze = 0.6;
        }
        carried.copy(PACE); k = near ? 2.6 : 1.8;
        if (this.stage === 'meet') {
          this.contact();
          const off = this.how === 'nose' ? N.distanceTo(HAND) : this.pos.distanceTo(GOAL);
          if (near && off < 0.14 && this.t > 1.2 && !p.touch.busy) { this.go('touch'); this.hold(); }
          else if (this.t > 40 || far > 14) this.go('leave');
        } else {
          this.contact();
          if (this.t > 0.55 && this.t - dt <= 0.55) this.felt();
          if (this.t > TOUCH - 0.5) {
            const c = this.clam;           // somebody who swam on may have left the clam far behind
            this.go(c && !this.flora.isTaken(c) && Math.hypot(c.x - H.x, c.z - H.z) < 42 || this.plan() ? 'lead' : 'leave');
          }
        }
        break; }
      case 'lead': {
        const c = this.clam!, dx = c.x - H.x, dz = c.z - H.z, d = Math.hypot(dx, dz) || 1, mine = Math.hypot(c.x - this.pos.x, c.z - this.pos.z);
        // it keeps a few metres ahead; when nobody follows it comes back halfway, looks, and sets off again
        if (d < this.best - 0.4) { this.best = d; this.idle = 0; } else this.idle += dt;
        const lost = sm(2, 4, this.idle), ahead = Math.min(d, 3.6 - lost * (1.1 + 1.1 * Math.sin(this.idle * 0.9)));
        // (beside somebody at the surface it stays up there, its shell out of the water, until it is over the clam)
        const down = c.y + 1.0, y = p.dive < 0.3 && d > 8 ? H.y : down + (Math.min(-0.4, H.y + 0.6) - down) * sm(3, 13, mine);
        const aside = 0.95 * sm(6.5, 9, d), e = this.host.camera.matrixWorld.elements;       // to the right of the picture and above, where the swimmer does not hide it
        GOAL.set(H.x + dx / d * ahead + e[0] * aside, y, H.z + dz / d * ahead + e[2] * aside); carried.copy(PACE).multiplyScalar(0.7); max = Math.max(2.6, speed + 1.6);
        if (d < 6.5) GOAL.set(c.x, down, c.z);
        gaze = 0.35 + 0.65 * Math.max(lost, sm(0.2, 0.7, Math.sin(this.t * 1.1)));
        if (this.flora.isTaken(c)) this.go('leave'); else if (mine < 1.6 && d < 6) this.go('show'); else if (far > 24 || this.idle > 34 || this.t > 130) this.go('leave');
        break; }
      case 'show': {
        // round over the clam, the nose down to it
        const c = this.clam!, a = Math.atan2(this.pos.x - c.x, this.pos.z - c.z), b = a + this.way * 0.55;
        GOAL.set(c.x + Math.sin(b) * 1.25, c.y + 0.85 + 0.12 * Math.sin(this.t * 0.8), c.z + Math.cos(b) * 1.25); max = 1; gaze = sm(-0.2, 0.4, Math.sin(this.t * 0.7));
        if (this.flora.isTaken(c)) { this.rolled = true; this.go('leave'); } else if (this.t > 45 || Math.hypot(H.x - c.x, H.z - c.z) > 16) this.go('leave');
        break; }
      case 'leave': {
        // off into the blue, one look back
        const a = Math.atan2(this.pos.x - H.x, this.pos.z - H.z), b = this.best = this.t - dt <= 0 ? this.open(a) : this.best;
        GOAL.set(this.pos.x + Math.sin(b) * 4, Math.max(this.pos.y + (this.t < 3 ? 0.4 : -0.5), this.world.terrainAt(this.pos.x, this.pos.z) + 1.6), this.pos.z + Math.cos(b) * 4); max = 1.5 + 1.3 * sm(2, 6, this.t); gaze = sm(1.2, 1.8, this.t) * (1 - sm(3.4, 4.2, this.t));
        if (this.t > 60 || far > 34 || (this.t > 14 && far > 26)) { this.away(); return; }
        break; }
    }

    // ---- it swims there, and lies along its way unless it has something to look at
    WANT.subVectors(GOAL, this.pos).multiplyScalar(k).add(carried);
    if (WANT.length() > max) WANT.setLength(max);
    this.vel.lerp(WANT, ease(face !== null ? 5 : 2.2, dt));
    this.pos.addScaledVector(this.vel, dt);
    const floor = Math.max(this.world.terrainAt(this.pos.x, this.pos.z), this.world.terrainAt(this.pos.x + this.vel.x * 0.5, this.pos.z + this.vel.z * 0.5)) + 0.32, roof = this.world.seaAt(this.pos.x, this.pos.z, time) - (p.dive < 0.3 ? 0.03 : 0.12);
    if (this.pos.y < floor) this.pos.y += (floor - this.pos.y) * ease(9, dt);
    if (this.pos.y > roof) { this.pos.y = roof; this.vel.y = Math.min(0, this.vel.y); }
    const flat = Math.hypot(this.vel.x, this.vel.z), own = this.vel.length(), was = this.yaw;
    const yaw = face ?? (flat > 0.12 ? Math.atan2(this.vel.x, this.vel.z) : this.yaw), up = face !== null ? tip : clamp(Math.atan2(this.vel.y, Math.max(flat, 0.35)), -0.9, 0.9);
    this.yaw += clamp(wrap(yaw - this.yaw) * ease(3.4, dt), -2.6 * dt, 2.6 * dt); this.pitch += (up - this.pitch) * ease(3, dt);
    const spin = wrap(this.yaw - was) / dt;
    // one turn over its own shell, out of joy
    const over = this.stage === 'leave' && this.rolled ? TAU * sm(0.7, 2.3, this.t) : 0;
    this.roll += (clamp(-spin * 0.42, -0.65, 0.65) - this.roll) * ease(3, dt);

    // ---- the head looks at them, as far as a neck turns
    const a = wrap(Math.atan2(H.x - this.pos.x, H.z - this.pos.z) - this.yaw), e = Math.atan2(H.y - this.pos.y, Math.hypot(H.x - this.pos.x, H.z - this.pos.z)) - this.pitch;
    const sees = gaze * (1 - sm(1.9, 2.7, Math.abs(a)));
    this.headL += (clamp(a, -0.75, 0.75) * sees - this.headL) * ease(3.2, dt);
    this.headUp += ((this.stage === 'show' ? -0.35 * (1 - gaze) : 0) + clamp(e, -0.4, 0.55) * sees - this.headUp) * ease(3, dt);
    const work = clamp(Math.max(own - (face !== null ? speed * 0.4 : 0), 0) / 1.7, face !== null ? 0.24 : 0.3, 1);
    this.row += (work - this.row) * ease(2, dt); this.stroke = (this.stroke + dt * (1.5 + 3.1 * this.row)) % (TAU * 2);

    E.set(-this.pitch, this.yaw, this.roll + over); Q.setFromEuler(E); this.mesh.setMatrixAt(0, M.compose(this.pos, Q, S.setScalar(SIZE)));
    this.inst.setXYZW(0, this.stroke, this.row, this.headL, this.headUp); this.inst.needsUpdate = this.mesh.instanceMatrix.needsUpdate = true;

    // ---- air from its nose, now and then
    if ((this.breath -= dt) <= 0) {
      this.breath = this.stage === 'rise' ? 0.55 : 3.5 + Math.random() * 3; this.nose(V);
      if (V.y < roof - 0.5) { this.dive.puff(V.x, V.y, V.z, this.stage === 'rise' ? 2 : 4); if (this.stage !== 'rise') this.host.sound('bubbles', V.x, V.y, V.z, 0.25); }
    }
  }

  /** Whether somebody is out there who should be met, and a clam to lead them to. */
  private wait(dt: number, swims: boolean): void {
    this.rest -= dt;
    const p = this.player, d = swims ? -this.world.terrainAt(p.pos.x, p.pos.z) : 0;
    if (!swims || d < 3.6 || p.surfacing) { this.held = Math.max(0, this.held - dt * (swims ? 0.3 : 3)); if (!swims && this.held === 0) this.look = 0; return; }
    this.held += dt;
    if (this.look < 0 || this.rest > 0 || G.uDay.value < 0.25) return;
    this.first = !this.host.known();
    if (this.held < (this.first ? 5 : 14) || (p.dive > 0.3 && this.dive.air < 0.5)) return;
    if ((this.look -= dt) > 0) return;
    this.look = 1.5;
    const who = this.host.who();
    if (who === null || !this.host.free()) return;
    // later on it is there on one swim in four
    if (!this.first && Math.random() > 0.25) { this.look = -1; return; }
    if (!this.plan()) return;
    this.come(who);
  }

  /** A clam with a pearl that one can get to: one that is there already, or one more. */
  private plan(): boolean {
    const { x, z } = this.player.pos, w = this.world;
    const way = (cx: number, cz: number) => { for (let q = 0.1; q < 1; q += 0.12) if (w.terrainAt(x + (cx - x) * q, z + (cz - z) * q) > -2) return false; return true; };
    let pick: Placed | null = null, least = 1e9;
    for (const c of this.flora.near(x, z, 'clams', 42, this.near)) { const d = Math.hypot(c.x - x, c.z - z); if (d > 11 && d < least && way(c.x, c.z)) { least = d; pick = c; } }
    if (!pick) {
      let at: [number, number] | null = null; least = 1e9;
      for (let k = 0; k < 40; k++) {
        const a = k * 2.39996, d = 17 + (k % 5) * 5, cx = x + Math.sin(a) * d, cz = z + Math.cos(a) * d, deep = -w.terrainAt(cx, cz);
        if (deep < 2.6 || deep > 30 || w.terrainSteepAt(cx, cz) < 0.86 || Math.hypot(cx, cz) > 760 || w.blocked(cx, cz, 1.2, -deep) || !way(cx, cz)) continue;
        const cost = d * 0.25 + deep; if (cost < least) { least = cost; at = [cx, cz]; }
      }
      if (at) pick = this.flora.sow('clam', at[0], at[1]);
    }
    this.clam = pick;
    return !!pick;
  }

  /** Up out of the deep, somewhere ahead of where they look. */
  private come(who: number): void {
    const p = this.player, e = this.host.camera.matrixWorld.elements, view = Math.atan2(-e[8], -e[10]);
    p.character.neck(H);
    let best = view, least = 1e9;
    for (const o of [0, -0.35, 0.35, -0.7, 0.7, 1.2, -1.2, Math.PI]) {
      let high = -1e9; for (let d = 3; d < 21; d += 3) high = Math.max(high, this.world.terrainAt(H.x + Math.sin(view + o) * d, H.z + Math.cos(view + o) * d) - (H.y - 1));
      const cost = Math.max(0, high) * 4 + Math.abs(o); if (cost < least) { least = cost; best = view + o; }
    }
    const x = H.x + Math.sin(best) * 20, z = H.z + Math.cos(best) * 20;
    this.pos.set(x, Math.min(Math.max(this.world.terrainAt(x, z) + 0.8, H.y - 13), -1.5), z);
    this.vel.set(0, 0, 0); this.yaw = best + Math.PI; this.pitch = 0.3; this.roll = 0; this.headL = this.headUp = 0; this.still = 0; this.breath = 0.3;
    this.who = who; this.met = this.rolled = false; this.how = 'nose';
    this.mark.setX(0, (who - 1) % 8); this.mark.needsUpdate = true; this.mesh.visible = true;
    this.go('rise');
    this.host.sound('bubbles', x, this.pos.y, z, 0.5);
  }
  private go(stage: Stage): void { this.stage = stage; this.t = 0; if (stage === 'lead') { this.best = 1e9; this.idle = 0; } }
  private away(): void { this.stage = 'away'; this.mesh.visible = false; this.held = 0; this.rest = this.met ? 240 : 12; this.look = this.met ? -1 : 0; this.clam = null; }

  /** The way it faces when it comes to a hand: at them, a little from their right. */
  private toward(): number { return this.player.yaw + Math.PI - (this.player.character.headless ? 0.35 : 1.25); }
  private nose(out: THREE.Vector3): THREE.Vector3 { return out.set(0, NOSE_UP * SIZE, NOSE * SIZE).applyEuler(E.set(-this.pitch, this.yaw, this.roll)).add(this.pos); }
  /** The deepest way out. */
  private open(from: number): number {
    let best = from, least = 1e9;
    for (let k = -4; k <= 4; k++) { const a = from + k * 0.5, y = this.world.terrainAt(this.pos.x + Math.sin(a) * 16, this.pos.z + Math.cos(a) * 16) + Math.abs(k) * 1.2; if (y < least) { least = y; best = a; } }
    return best;
  }

  /** The hand goes out to meet it, and stays with it wherever both of them drift. */
  private contact(): void {
    const p = this.player.pos;
    if (this.how === 'nose') { this.nose(N); this.into.set(-Math.sin(this.yaw), 0.12, -Math.cos(this.yaw)).normalize(); this.along.set(0, 1, 0); }
    else { N.copy(this.pos); N.y += BACK * SIZE; this.into.set(0, -1, 0); this.along.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
    this.skin.copy(N).sub(p);
  }
  private hold(): void {
    const p = this.player;
    p.touch.start({ seconds: TOUCH, glance: true, bow: 0, R: (t: number, c: Contact) => {
      if (this.stage !== 'touch' && this.stage !== 'lead') return false;
      if (this.stage === 'lead' || p.state !== 'swim') return false;
      c.at.copy(p.pos).add(this.skin); if (this.how === 'back') c.at.addScaledVector(this.along, 0.06 * Math.sin(t * 2.6));
      c.into.copy(this.into); c.fingers.copy(this.along); c.curl = 0.16 + 0.06 * Math.sin(t * 2.2); c.weight = 1;
      return true;
    } });
  }
  /** The moment itself. It counts only when it could be seen. */
  private felt(): void {
    this.nose(N); this.host.sound('touch', N.x, N.y, N.z, 1); this.dive.puff(N.x, N.y, N.z, 5);
    V.copy(this.pos).project(this.host.camera);
    if (V.z < 1 && Math.abs(V.x) < 0.95 && Math.abs(V.y) < 0.98) { this.met = true; this.host.seen(this.who); }
  }
}
/** How long hand and turtle stay together. */
const TOUCH = 3.6;
