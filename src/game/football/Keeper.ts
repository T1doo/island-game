import * as THREE from 'three';
import { Character } from '../../player/Character';
import { FOOT_CUES } from '../../player/character/footballPoses';
import { GRAVITY, type Ball } from './Ball';
import { BALL, GH, GW, GZ, PX } from './pitch';

type State = 'ready' | 'dive' | 'up' | 'gather' | 'clear' | 'cheer';
const DIVE = FOOT_CUES.keeperDiveL, UP = FOOT_CUES.keeperUpL, PASS = FOOT_CUES.kickPass;
/** where he stands: a step in front of the line */
const HOME = PX - 0.55;

/**
 * The goalkeeper of the east goal. He shadows the ball along an arc in front of his line, reads a shot after a human
 * delay, and dives. Whether he saves it is decided by his actual hands and body: the ball bounces off his skeleton.
 */
export class Keeper {
  readonly character: Character;
  readonly pos = new THREE.Vector3(HOME, 0.02, GZ);
  /** 0 (easy) .. 1 (hard) */
  skill = 0.5;
  /** the ball touched him: speed it came in with */
  onSave: (speed: number) => void = () => {};
  /** he sends the ball back out: launch it towards the player */
  onClear: () => void = () => {};
  state: State = 'ready';
  private t = 0;
  private side = 1;                         // 1: to his left (+z), -1: to his right
  private lift = 0;
  private react = -1;                       // seconds until he moves on a shot he has seen
  private plan: { z: number; y: number; t: number } | null = null;
  private speed = 0;
  private touched = 0;
  private yaw = -Math.PI / 2;
  private marks = { handL: new THREE.Object3D(), handR: new THREE.Object3D(), head: new THREE.Object3D(), back: new THREE.Object3D(), hips: new THREE.Object3D() };
  private joints = { handL: new THREE.Vector3(), handR: new THREE.Vector3(), head: new THREE.Vector3(), back: new THREE.Vector3(), hips: new THREE.Vector3(), feet: new THREE.Vector3() };
  private lamps: THREE.Color[] = [];
  private a = new THREE.Vector3(); private b = new THREE.Vector3(); private n = new THREE.Vector3();

  constructor() {
    this.character = new Character({
      body: 'male', skin: 2, eyes: 'hazel', hair: 'Hair_Buzzed', hairColor: '#2a1d17', beard: true, top: 'Top_Long', topColor: '#f2c84b', topAccent: '#22242b', topPattern: 'none',
      bottom: 'Bottom_Shorts', bottomColor: '#22242b', bottomAccent: '#f2c84b', bottomPattern: 'none', swimColor: '#22242b', shoes: 'Shoes_Sandals', shoesColor: '#22242b', hat: 'none', glasses: false, flower: false,
    });
    for (const k of ['handL', 'handR', 'head', 'back', 'hips'] as const) this.character.attach(this.marks[k], k);
  }

  /** Ready to be drawn: the model is loaded. */
  async load(): Promise<void> {
    await this.character.ready;
    this.character.root.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m?.userData?.lamp && !this.lamps.includes(m.userData.lamp)) this.lamps.push(m.userData.lamp);
    });
    this.pose(0, 'keeperReady', 0);
  }

  /** Lamp light where he stands (his lamps are baked into the hall, see Villas.fill for the player's). */
  light(c: THREE.Color): void { for (const l of this.lamps) l.copy(c); }

  /** Can still do something about a shot. */
  get free(): boolean { return this.state === 'ready'; }

  reset(): void {
    this.state = 'ready'; this.t = 0; this.react = -1; this.plan = null; this.lift = 0;
    this.pos.set(HOME, 0.02, GZ);
  }

  cheer(): void { if (this.state === 'ready') { this.state = 'cheer'; this.t = 0; } }

  /**
   * A shot leaves (or, `wait` seconds from now, will leave) the foot at velocity `vel`. `guess`: he has to commit before
   * he can read it (a penalty), so he may go the wrong way.
   */
  shot(ball: Ball, vel: THREE.Vector3, guess = false, wait = 0): void {
    if (this.state !== 'ready' || vel.x < 4) return;
    const t = (this.pos.x - ball.pos.x) / vel.x;
    if (t <= 0 || t > 2.2) return;
    let y = ball.pos.y + vel.y * t - 0.5 * GRAVITY * t * t;
    if (y < BALL) y = BALL + 0.1;
    let z = ball.pos.z + vel.z * t;
    if (Math.abs(z - GZ) > GW / 2 + 0.6 || y > GH + 0.7) return;                      // going wide or over: he lets it go
    z += (Math.random() - 0.5) * (2.3 - 1.5 * this.skill);
    this.react = 0.36 - 0.24 * this.skill + Math.random() * 0.14;
    if (guess) {
      const r = Math.random(), read = 0.42 + 0.26 * this.skill;
      if (r > read) z = r > read + (1 - read) * 0.75 ? GZ + (Math.random() - 0.5) * 0.5 : GZ - Math.sign(z - GZ || 1) * (0.9 + Math.random() * 0.8);
      this.react = Math.max(0, wait - 0.12 - Math.random() * 0.08);      // on his way just before the ball is struck
    }
    // no earlier than needed: at full stretch when a high ball arrives, on the way down for a low one
    this.react = Math.max(this.react, t + wait - THREE.MathUtils.mapLinear(THREE.MathUtils.clamp(y, 0.3, 0.9), 0.3, 0.9, 0.56, 0.34));
    this.plan = { z, y, t: t + wait };
  }

  update(dt: number, ball: Ball, active: boolean): void {
    this.t += dt; this.touched = Math.max(0, this.touched - dt);
    let anim = 'keeperReady';
    if (this.plan) this.plan.t -= dt;
    if (this.react >= 0 && (this.react -= dt) < 0 && this.plan && this.state === 'ready') {
      const dz = this.plan.z - this.pos.z;
      if (Math.abs(dz) > 0.5) {
        this.state = 'dive'; this.t = 0; this.side = Math.sign(dz);
        // a high ball needs a real leap; hands are about 0.9 m up at full stretch
        this.lift = THREE.MathUtils.clamp(this.plan.y - 0.72, 0, 0.98);
      }
    }
    switch (this.state) {
      case 'ready': {
        // stay on the line between the ball and the middle of the goal
        const far = Math.max(0.5, PX + 1.5 - ball.pos.x), k = 1.5 / (far + 0.6);
        let want = GZ + THREE.MathUtils.clamp((ball.pos.z - GZ) * k * 1.25, -1.25, 1.25);
        if (this.plan && this.react < 0) want = this.plan.t > -0.1 ? this.plan.z : want;
        if (!active) want = GZ;
        const d = want - this.pos.z, top = this.plan ? 2.9 : 2.2;
        const v = Math.abs(d) < 0.06 ? 0 : THREE.MathUtils.clamp(d * 5, -top, top);
        this.speed += (v - this.speed) * (1 - Math.exp(-dt * 10));
        this.pos.z += this.speed * dt;
        this.pos.x += (HOME - this.pos.x) * (1 - Math.exp(-dt * 3));
        if (Math.abs(this.speed) > 0.35) anim = this.speed > 0 ? 'keeperShuffle' : 'keeperShuffleR';
        const face = Math.atan2(ball.pos.x - this.pos.x, ball.pos.z - this.pos.z);
        this.turn(active && ball.pos.x < this.pos.x - 0.4 ? THREE.MathUtils.clamp(face, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5) : -Math.PI / 2, dt);
        if (this.plan && this.plan.t < -0.4) this.plan = null;
        // a loose ball at his feet: pick it up
        if (active && !this.plan && ball.pos.x > PX - 1.9 && ball.goal === 0 && Math.abs(ball.pos.z - GZ) < 2.4 && ball.speed < 2.2 && ball.pos.y < 0.6) { this.state = 'gather'; this.t = 0; }
        break;
      }
      case 'dive':
        this.turn(-Math.PI / 2, dt * 3);
        anim = this.side > 0 ? 'keeperDiveL' : 'keeperDiveR';
        if (this.t >= DIVE.length) { this.state = 'up'; this.t = 0; anim = this.side > 0 ? 'keeperUpL' : 'keeperUpR'; }
        break;
      case 'up':
        anim = this.side > 0 ? 'keeperUpL' : 'keeperUpR';
        if (this.t >= UP.length) {
          // the clip has carried the body to the side: the origin follows, and the stance goes on from there
          this.pos.x += Math.cos(this.yaw) * DIVE.at.travel * this.side; this.pos.z -= Math.sin(this.yaw) * DIVE.at.travel * this.side;
          this.state = 'ready'; this.t = 0; this.plan = null; this.speed = 0; anim = 'keeperSet';
        }
        break;
      case 'gather': {
        // walk to the ball and play it out
        const gx = ball.pos.x + 0.45, dx = Math.min(gx, PX - 0.2) - this.pos.x, dz = ball.pos.z + 0.08 - this.pos.z, d = Math.hypot(dx, dz);
        if (d < 0.12 || this.t > 2.5) { this.state = 'clear'; this.t = 0; break; }
        const v = Math.min(2.2, d * 6);
        this.pos.x += (dx / d) * v * dt; this.pos.z += (dz / d) * v * dt;
        anim = dz > 0 ? 'keeperShuffle' : 'keeperShuffleR';
        if (ball.speed > 3 || ball.pos.x < PX - 2.6) this.state = 'ready';
        break;
      }
      case 'clear':
        anim = 'kickPass';
        if (this.t >= PASS.at.contact && this.t - dt < PASS.at.contact) this.onClear();
        if (this.t >= PASS.length) { this.state = 'ready'; this.t = 0; }
        break;
      case 'cheer':
        anim = 'goalCheer';
        if (this.t >= FOOT_CUES.goalCheer.length) { this.state = 'ready'; this.t = 0; }
        break;
    }
    this.pose(dt, anim, 0);
    this.block(ball);
  }

  private turn(yaw: number, dt: number): void { this.yaw += (yaw - this.yaw) * (1 - Math.exp(-dt * 8)); }

  private pose(dt: number, anim: string, vy: number): void {
    const root = this.character.root;
    // the leap: up and down again between leaving the ground and landing
    const u = this.state === 'dive' ? THREE.MathUtils.clamp((this.t - 0.1) / (DIVE.at.land - 0.1), 0, 1) : 0;
    root.position.set(this.pos.x, this.pos.y + this.lift * 4 * u * (1 - u), this.pos.z);
    root.rotation.set(0, this.yaw, 0);
    this.character.update(dt, anim, Math.abs(this.speed), vy);
    if (!root.parent) return;
    root.updateWorldMatrix(true, true);
    const j = this.joints;
    for (const k of ['handL', 'handR', 'head', 'back', 'hips'] as const) root.parent.worldToLocal(this.marks[k].getWorldPosition(j[k]));
    j.feet.set(root.position.x, root.position.y + 0.1, root.position.z);
    if (this.down) j.feet.copy(j.hips);
  }

  /** The ball against his arms, trunk and legs. */
  private block(ball: Ball): void {
    if (Math.abs(ball.pos.x - this.pos.x) > 1.6 || ball.goal) return;
    const j = this.joints;
    const best = { d: Infinity, r: 0 };
    const limb = (p: THREE.Vector3, q: THREE.Vector3, r: number, past = 0) => {
      this.a.subVectors(q, p);
      const len = this.a.lengthSq() || 1e-6, u = THREE.MathUtils.clamp(this.b.subVectors(ball.pos, p).dot(this.a) / len, 0, 1 + past);
      this.b.copy(p).addScaledVector(this.a, u).sub(ball.pos).negate();
      const d = this.b.length() - r;
      if (d < best.d) { best.d = d; best.r = r; this.n.copy(this.b); }
    };
    limb(j.back, j.handL, 0.11, 0.18); limb(j.back, j.handR, 0.11, 0.18); limb(j.hips, j.back, 0.19); limb(j.back, j.head, 0.13); limb(j.hips, j.feet, 0.17);
    if (best.d > BALL) return;
    const l = this.n.length();
    if (l < 1e-4) this.n.set(-1, 0, 0); else this.n.divideScalar(l);
    if (this.n.x > -0.25) { this.n.x = -0.25; this.n.normalize(); }                       // hands push it back out, never into his own goal
    ball.pos.addScaledVector(this.n, BALL - best.d);
    const v = ball.speed;
    ball.reflect(this.n, 0.42, 0.62, 'body');
    if (ball.vel.x > 0) { ball.vel.x *= -0.3; ball.vel.z += Math.sign(ball.pos.z - this.middle.z) * v * 0.12; }      // strong wrists: turned away, not in
    if (v > 5 && this.touched <= 0) { this.touched = 0.6; this.onSave(v); }
  }

  /** Where his hips are: away from his feet when he dives. */
  get middle(): THREE.Vector3 { return this.joints.hips; }
  get down(): boolean { return this.state === 'dive' || this.state === 'up'; }

  /** Keep somebody else's body out of his. Returns the push along x and z. */
  push(x: number, z: number, out: { x: number; z: number }): boolean {
    const { x: cx, z: cz } = this.down ? this.middle : this.pos;
    const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz), r = 0.62;
    if (d >= r) return false;
    const k = d > 1e-3 ? (r - d) / d : 0;
    out.x = d > 1e-3 ? dx * k : -r; out.z = dz * k;
    return true;
  }
}
