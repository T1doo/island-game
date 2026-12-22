import * as THREE from 'three';
import { BALL, BOARD, GATE, GATE_H, GATES_N, GATES_S, GH, GW, GZ, HN, HS, HX, NET_TOP, PN, POST, PS, PX, STAND, STAND_Z, floorAt, inMouth, netDepth, onPitch, roofAt } from './pitch';

export type Hit = 'floor' | 'board' | 'net' | 'goalnet' | 'post' | 'roof' | 'body';
export const GRAVITY = 9.8;
/** share of its speed a flying ball loses to the air per second */
const DRAG = 0.1;
const STEP = 0.06;

/** The ball: flight, bounce, roll and curl, against the pitch, the goals and the hall. All in the building's own space. */
export class Ball {
  readonly pos = new THREE.Vector3(0, 0.5, GZ);
  readonly vel = new THREE.Vector3();
  /** turning speed about the vertical axis: makes a struck ball curl */
  curl = 0;
  /** which goal's net it is in: -1 west, 1 east, 0 none */
  goal = 0;
  readonly quat = new THREE.Quaternion();
  /** something was struck, at this speed; `n` points away from it */
  onHit: (what: Hit, speed: number, n: THREE.Vector3) => void = () => {};
  /** it crossed a goal line between the posts */
  onGoal: (side: number, speed: number) => void = () => {};
  private n = new THREE.Vector3();
  private axis = new THREE.Vector3();
  private q = new THREE.Quaternion();

  get speed(): number { return this.vel.length(); }
  get resting(): boolean { return this.vel.lengthSq() < 0.02 && this.pos.y < floorAt(this.pos.x, this.pos.z, this.pos.y) + BALL + 0.02; }

  place(x: number, y: number, z: number): void {
    this.pos.set(x, y, z); this.vel.set(0, 0, 0); this.curl = 0; this.goal = 0;
  }

  update(dt: number): void {
    const n = Math.max(1, Math.ceil((this.speed * dt) / STEP)), h = dt / n;
    for (let i = 0; i < n; i++) this.step(h);
  }

  /** Turn the ball as it rolls over the ground by (dx, dz). */
  roll(dx: number, dz: number): void {
    const d = Math.hypot(dx, dz);
    if (d > 1e-5) this.quat.premultiply(this.q.setFromAxisAngle(this.axis.set(dz / d, 0, -dx / d), d / BALL)).normalize();
  }

  /** Bounce off a surface with normal n: `rest` of the speed into it comes back, `slip` of the speed along it stays. */
  reflect(n: THREE.Vector3, rest: number, slip: number, what: Hit): void {
    const into = this.vel.dot(n);
    if (into >= 0) return;
    this.vel.addScaledVector(n, -into).multiplyScalar(slip).addScaledVector(n, -into * rest);
    this.onHit(what, -into, n);
  }

  private wall(nx: number, nz: number, rest: number, what: Hit): void { this.reflect(this.n.set(nx, 0, nz), rest, 0.92, what); }

  private step(h: number): void {
    const p = this.pos, v = this.vel, r = BALL;
    const ground = floorAt(p.x, p.z, p.y) + r, low = p.y < ground + 0.01;
    if (low && Math.abs(v.y) < 0.45) {        // rolling on turf
      p.y = ground; v.y = 0;
      const s = Math.hypot(v.x, v.z), k = s > 0 ? Math.max(0, s - (0.9 + s * 0.42) * h) / s : 0;
      v.x *= k; v.z *= k;
    } else {
      v.y -= GRAVITY * h;
      v.multiplyScalar(1 - DRAG * h);
    }
    if (this.curl) {
      const a = this.curl * h, c = Math.cos(a), s = Math.sin(a), x = v.x;
      v.x = x * c - v.z * s; v.z = x * s + v.z * c;
      this.curl *= 1 - 1.2 * h;
      if (Math.abs(this.curl) < 0.01 || low) this.curl = 0;
    }
    const ox = p.x, oz = p.z;
    p.addScaledVector(v, h);
    this.roll(p.x - ox, p.z - oz);

    if (this.goal) this.inNet(); else if (onPitch(ox, oz)) this.onTurf(oz); else this.outside(ox, oz);

    const f = floorAt(p.x, p.z, p.y) + r;
    if (p.y < f && v.y < 0) { p.y = f; if (v.y < -0.45) this.reflect(this.n.set(0, 1, 0), 0.62, 0.97, 'floor'); else v.y = 0; }
    const top = roofAt(p.z) - 0.45 - r;
    if (p.y > top) { p.y = top; this.reflect(this.n.set(0, -1, 0), 0.4, 0.9, 'roof'); }
  }

  /** On the pitch: boards, stop nets, posts, and the way into a goal. */
  private onTurf(oz: number): void {
    const p = this.pos, v = this.vel, r = BALL;
    this.frame();
    const side = Math.sign(p.x), ax = Math.abs(p.x);
    if (ax > PX - r) {
      if (inMouth(p.z, p.y)) {
        if (ax > PX) { this.goal = side; this.onGoal(side, this.speed); }
      } else if (p.y < NET_TOP) { p.x = side * (PX - r); this.wall(-side, 0, p.y < BOARD + r ? 0.62 : 0.22, p.y < BOARD + r ? 'board' : 'net'); }
    }
    for (const [edge, s, gates] of [[PN, 1, GATES_N], [PS, -1, GATES_S]] as const) {
      if ((p.z - edge) * s > r || p.y > NET_TOP) continue;
      if (p.y < GATE_H && gates.some((g) => Math.abs(p.x - g) < GATE - r)) continue;       // rolls out through an open gate
      if ((oz - edge) * s < 0) continue;
      p.z = edge + r * s;
      this.wall(0, s, p.y < BOARD + r ? 0.62 : 0.22, p.y < BOARD + r ? 'board' : 'net');
    }
    void v;
  }

  /** Posts and crossbars. */
  private frame(): void {
    const p = this.pos, reach = BALL + POST;
    if (Math.abs(p.x) < PX - reach || Math.abs(p.x) > PX + reach) return;
    const dx = p.x - Math.sign(p.x) * PX, bar = GH + POST;
    for (const s of [-1, 1]) {
      const dz = p.z - (GZ + s * (GW / 2 + POST)), d = Math.hypot(dx, dz);
      if (p.y < bar && d < reach && d > 1e-4) { this.n.set(dx / d, 0, dz / d); p.x += this.n.x * (reach - d); p.z += this.n.z * (reach - d); this.reflect(this.n, 0.72, 0.98, 'post'); }
    }
    const dy = p.y - bar, d = Math.hypot(dx, dy);
    if (Math.abs(p.z - GZ) < GW / 2 + POST && d < reach && d > 1e-4) { this.n.set(dx / d, dy / d, 0); p.x += this.n.x * (reach - d); p.y += this.n.y * (reach - d); this.reflect(this.n, 0.72, 0.98, 'post'); }
  }

  /** In a goal: the net gives and takes the speed out of the ball. */
  private inNet(): void {
    const p = this.pos, r = BALL, s = this.goal, back = PX + netDepth(p.y) - r * 0.6;
    if (s * p.x > back) { p.x = s * back; this.reflect(this.n.set(-s, 0, 0), 0.12, 0.5, 'goalnet'); }
    for (const e of [-1, 1]) if ((p.z - GZ) * e > GW / 2 - r * 0.6) { p.z = GZ + e * (GW / 2 - r * 0.6); this.reflect(this.n.set(0, 0, -e), 0.15, 0.6, 'goalnet'); }
    if (p.y > GH - r) { p.y = GH - r; this.reflect(this.n.set(0, -1, 0), 0.1, 0.6, 'goalnet'); }
    if (s * p.x < PX - r) this.goal = 0;
  }

  /** Off the pitch: the corridors, the stand, the walls. */
  private outside(ox: number, oz: number): void {
    const p = this.pos, r = BALL;
    if (Math.abs(p.x) > HX - r) { const s = Math.sign(p.x); p.x = s * (HX - r); this.wall(-s, 0, 0.5, 'board'); }
    if (p.z < HN + r) { p.z = HN + r; this.wall(0, 1, 0.5, 'board'); }
    if (p.z > HS - r) { p.z = HS - r; this.wall(0, -1, 0.5, 'board'); }
    // the lobby and the changing room beside the stand, and the stand's own end walls
    if (p.z < STAND_Z + r && oz >= STAND_Z + r && Math.abs(p.x) > STAND && p.y < 3.4) { p.z = STAND_Z + r; this.wall(0, 1, 0.5, 'board'); }
    // a riser of the stand
    if (p.z < STAND_Z && floorAt(p.x, p.z, p.y) > p.y + 0.05) { p.x = ox; p.z = oz; this.wall(0, 1, 0.4, 'board'); }
    // the outer side of the boards
    if (onPitch(p.x, p.z) && p.y < NET_TOP) {
      const gates = oz <= PN ? GATES_N : GATES_S;
      if (Math.abs(ox) < PX && p.y < GATE_H && gates.some((g) => Math.abs(p.x - g) < GATE - r)) return;
      p.x = ox; p.z = oz;
      if (Math.abs(ox) >= PX) this.wall(Math.sign(ox), 0, 0.5, 'board'); else this.wall(0, oz <= PN ? -1 : 1, 0.5, 'board');
    }
  }

  /**
   * Launch velocity that brings the ball to `to` at this ground speed: straight through the air, or along the
   * ground when the target is low.
   */
  aim(to: THREE.Vector3, speed: number, out: THREE.Vector3): THREE.Vector3 {
    const dx = to.x - this.pos.x, dz = to.z - this.pos.z, d = Math.max(0.3, Math.hypot(dx, dz));
    const k = Math.min(0.9, (DRAG * d) / speed), t = -Math.log(1 - k) / DRAG;
    const rise = k / DRAG;                                   // metres gained by the time it gets there for each m/s upwards
    const vy = to.y <= BALL * 1.6 + 0.02 ? 0 : (to.y - this.pos.y + (GRAVITY / DRAG) * (t - rise)) / rise;
    return out.set((dx / d) * speed, vy, (dz / d) * speed);
  }
}
