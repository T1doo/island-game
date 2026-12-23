import * as THREE from 'three';
import type { Character } from '../Character';

/** Anything that can say how high its climbing surface is. */
interface Rock { climbAt(x: number, z: number): number }
/** …and how far it is to an upright one. */
interface Walls { ahead(x: number, z: number, dx: number, dz: number, max: number, y0: number, y1: number): number }
/** Writes the centre of a trunk at height `y` (world) into `out` and returns its radius there. */
type TrunkAt = (y: number, out: THREE.Vector3) => number;

/** The rungs of a ladder as they are drawn: heights in metres above its foot, and half their width. */
export interface Rungs { first: number; step: number; last: number; wide: number; /** the rails can be held above the last rung, up to this height */ rail?: number }

/** When each limb leaves its hold in the climbing cycle (see `climbing` in poses.ts), and how long it is on its way. */
const LIMBS = [{ hand: true, side: 'R', from: 0 }, { hand: false, side: 'L', from: 0.25 }, { hand: true, side: 'L', from: 0.5 }, { hand: false, side: 'R', from: 0.75 }] as const;
const MOVING = 0.3, NEAR = 0.24, FAR = 0.3;
/** On a ladder: how much of the cycle a limb is on its way, and where a hand (above the hips) and a foot (above the soles) arrive. */
const STEPPING = 0.48, HAND_UP = 0.84, FOOT_UP = 0.46;
const P = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3(), AWAY = new THREE.Vector3(), F = new THREE.Vector3(), T = new THREE.Vector3(), IN = new THREE.Vector3(), BEND = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);

/**
 * Hands and feet on what is being climbed. The clips climb a flat face; this lays the palms and soles on the trunk or the rock
 * as it really is under each of them. Call `update` after `Character.update`, every frame.
 */
export class Grasp {
  private hold = 0;                      // how far the limbs are taken over from the clip
  private shift = [0, 0, 0, 0];          // along the way out of the rock, per limb

  /** How far a limb is off its hold just now: 0 while it holds, 1 halfway to the next one. */
  private lift(c: Character, from: number): number {
    const t = (c.climbPhase - from + 1) % 1;
    return t < MOVING ? Math.sin(Math.PI * t / MOVING) : 0;
  }

  private fade(on: boolean, dt: number): number {
    this.hold = THREE.MathUtils.clamp(this.hold + (on ? dt / 0.25 : -dt / 0.12), 0, 1);
    return this.hold * this.hold * (3 - 2 * this.hold);
  }

  /** Not climbing. */
  off(): void { this.hold = 0; this.rest = 0; this.shift.fill(0); }

  private rest = 0;                      // stopped on a ladder: a limb on its way goes to the nearest rung

  /** How far the body rises on this ladder in one cycle: a whole number of rungs. */
  static stride(r: Rungs): number { return Math.max(1, Math.round(0.9 / r.step)) * r.step; }

  /**
   * A ladder: every hand closes round a rung that is there and every foot stands on one. A limb keeps its rung while the body
   * passes it, then goes to one a stride further up (or down). `h` is how high the feet are, `ang` the side the climber hangs
   * on, `at` the middle line of the ladder; `keep` lets go of it at the top.
   */
  ladder(c: Character, at: (h: number, out: THREE.Vector3) => number, r: Rungs, h: number, ang: number, hips: number, moving: boolean, keep: number, dt: number): void {
    const w = this.fade(keep > 0, dt) * keep;
    this.rest = THREE.MathUtils.clamp(this.rest + (moving ? -dt / 0.12 : dt / 0.25), 0, 1);
    if (w <= 0) return;
    const stride = Grasp.stride(r), rest = this.rest * this.rest * (3 - 2 * this.rest);
    N.set(Math.cos(ang), 0, Math.sin(ang)); IN.copy(N).negate(); AWAY.set(-N.z, 0, N.x);      // out of it, into it, to the climber's left
    for (const l of LIMBS) {
      const s = l.side === 'L' ? 1 : -1, cycle = h / stride - l.from, k = Math.floor(cycle), f = cycle - k;
      const u = f < STEPPING ? (1 - Math.cos(Math.PI * f / STEPPING)) / 2 : 1, on = THREE.MathUtils.lerp(u, Math.round(u), rest);
      const off = 4 * on * (1 - on);
      // the rung nearest to where this limb arrives in this cycle, and the one it had before
      const want = (k + l.from + STEPPING) * stride + (l.hand ? hips + HAND_UP : FOOT_UP);
      const to = r.first + Math.round((want - r.first) / r.step) * r.step, from = to - stride;
      if (l.hand) {
        const top = r.rail ?? r.last, y = THREE.MathUtils.clamp(THREE.MathUtils.lerp(from, to, on), r.first, top);
        const rail = r.rail === undefined ? 0 : THREE.MathUtils.smoothstep(y, r.last + 0.02, r.last + 0.2);      // past the last rung, the rail
        at(y, C);
        P.copy(C).addScaledVector(AWAY, s * THREE.MathUtils.lerp(Math.min(0.17, r.wide - 0.07), r.wide, rail)).addScaledVector(N, 0.012 + 0.07 * off);
        P.y += 0.03 * off;
        T.copy(AWAY).multiplyScalar(-s * (1 - rail)).addScaledVector(Y, rail).normalize();
        F.copy(IN).multiplyScalar(0.7).addScaledVector(Y, 0.7 * (1 - rail)).normalize();
        c.reach(l.side, P, { stick: T, knuckles: F, weight: w, idle: true, bend: BEND.copy(N).multiplyScalar(0.25).addScaledVector(AWAY, s * 0.4).addScaledVector(Y, -1) });
        c.fingers(l.side, 0.92 - 0.6 * off, w);
      } else {
        const y = THREE.MathUtils.lerp(from, to, on), ground = y < r.first - 0.05;
        at(ground ? 0 : Math.min(y, r.last), C);
        P.copy(C).addScaledVector(AWAY, s * Math.min(0.12, r.wide - 0.1)).addScaledVector(N, (ground ? 0.24 : 0.11) + 0.1 * off);
        P.y += ground ? 0.08 : 0.105 + 0.03 * off;
        F.copy(IN).addScaledVector(Y, 0.12).normalize(); T.copy(Y);
        // the knee comes up forwards, between the rails: out to the side one looks like a frog
        c.reachFoot(l.side, P, F, T, w, BEND.copy(IN).addScaledVector(AWAY, s * 0.16).addScaledVector(Y, 0.3));
      }
    }
  }

  /** A trunk: the palms lie on its sides with the fingers round it, the soles press on it from both sides. `ang`: where the climber hangs. */
  trunk(c: Character, at: TrunkAt, ang: number, on: boolean, dt: number): void {
    const w = this.fade(on, dt);
    if (w <= 0) return;
    for (const l of LIMBS) {
      const s = l.side === 'L' ? 1 : -1, up = this.lift(c, l.from);
      if (l.hand) c.hand(l.side, P, true); else c.ankle(l.side, P);
      const r = at(P.y, C);
      // round the trunk: well round a thin one, on the near side of a thick one. (The climber's left is towards greater angles.)
      const a = ang + s * (l.hand ? THREE.MathUtils.clamp(0.2 / r, 0.3, 1.25) : THREE.MathUtils.clamp(0.17 / r, 0.3, 1.0));
      N.set(Math.cos(a), 0, Math.sin(a)); AWAY.set(-s * Math.sin(a), 0, s * Math.cos(a));
      if (l.hand) {
        F.copy(AWAY).multiplyScalar(0.8).addScaledVector(Y, 0.6).normalize();
        IN.copy(N).negate();
        if (s > 0) T.crossVectors(IN, F); else T.crossVectors(F, IN);
        P.set(C.x, P.y, C.z).addScaledVector(N, r + 0.004 + 0.06 * up);
        c.reach(l.side, P, { stick: T, knuckles: F, palm: true, weight: w });
      } else {
        F.copy(AWAY).multiplyScalar(0.75).addScaledVector(Y, 0.45).normalize();
        T.copy(N).multiplyScalar(0.9).addScaledVector(Y, 0.4).normalize();
        P.set(C.x, P.y, C.z).addScaledVector(N, r + 0.085 + 0.05 * up);
        c.reachFoot(l.side, P, F, T, w);
      }
    }
  }

  /** A rock face; `out` points away from it. Hands and feet keep the turn the clip gives them and move in or out until they touch. */
  rock(c: Character, w: Rock, out: THREE.Vector3, on: boolean, dt: number): void {
    const k = this.fade(on, dt), rate = 1 - Math.exp(-dt * 16);
    if (k <= 0) return;
    LIMBS.forEach((l, i) => {
      if (l.hand) c.hand(l.side, P, true); else c.ball(l.side, P);
      const above = (s: number) => P.y + out.y * s - w.climbAt(P.x + out.x * s, P.z + out.z * s);
      let to = 0;
      if (above(-NEAR) < 0 && above(FAR) > 0) {
        let lo = -NEAR, hi = FAR;
        for (let q = 0; q < 6; q++) { const m = (lo + hi) / 2; if (above(m) < 0) lo = m; else hi = m; }
        to = hi + (l.hand ? 0.01 : 0.035) + 0.05 * this.lift(c, l.from);
      }
      const d = (this.shift[i] += (to - this.shift[i]) * rate) * k;
      if (Math.abs(d) < 0.002) return;
      P.addScaledVector(out, d);
      if (l.hand) c.reach(l.side, P, { palm: true });
      else c.reachFoot(l.side, c.ankle(l.side, C).addScaledVector(out, d));
    });
  }

  /** A wall that faces (nx, nz): each palm and sole goes straight in or out until it lies on it. One that finds nothing there keeps what the clip does. */
  wall(c: Character, w: Walls, f: { nx: number; nz: number }, on: boolean, dt: number): void {
    const k = this.fade(on, dt), rate = 1 - Math.exp(-dt * 16);
    if (k <= 0) return;
    LIMBS.forEach((l, i) => {
      if (l.hand) c.hand(l.side, P, true); else c.ball(l.side, P);
      const d = w.ahead(P.x + f.nx * 0.35, P.z + f.nz * 0.35, -f.nx, -f.nz, 0.8, P.y - 0.03, P.y + 0.03);
      const to = d > 0.02 && d < 0.72 ? 0.35 - d + (l.hand ? 0.012 : 0.04) + 0.05 * this.lift(c, l.from) : 0;
      const s = (this.shift[i] += (to - this.shift[i]) * rate) * k;
      if (Math.abs(s) < 0.002) return;
      AWAY.set(f.nx, 0, f.nz);
      P.addScaledVector(AWAY, s);
      if (l.hand) c.reach(l.side, P, { palm: true });
      else c.reachFoot(l.side, c.ankle(l.side, C).addScaledVector(AWAY, s));
    });
  }
}
