import * as THREE from 'three';
import type { CameraRig } from './CameraRig';
import type { Player } from './Player';

const { clamp, lerp, smoothstep: smooth } = THREE.MathUtils;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
type V3 = [number, number, number];

/** One hand at one end of its swing: from the eyes in the body's frame (outwards, up, forward), the way the thumb and the fingers point, how far the fingers close. */
interface Swing { at: V3; thumb: V3; fingers: V3; curl: number; /** how unevenly they close, as a hand does that holds nothing */ loose: number }
/** Behind the body and in front of it. All written for the left hand; the right one mirrors it. */
const WALK: [Swing, Swing] = [
  { at: [0.3, -0.62, 0.02], thumb: [-0.3, 0.05, 0.95], fingers: [0.05, -1, 0.1], curl: 0.4, loose: 1 },
  { at: [0.275, -0.285, 0.45], thumb: [-0.93, 0.3, 0.2], fingers: [-0.12, -0.26, 0.95], curl: 0.34, loose: 1 },
];
const SNEAK: [Swing, Swing] = [
  { at: [0.29, -0.4, 0.27], thumb: [-0.9, 0.3, 0.3], fingers: [0.02, -0.25, 0.96], curl: 0.25, loose: 1 },
  { at: [0.25, -0.29, 0.43], thumb: [-0.9, 0.4, 0.15], fingers: [-0.1, 0.05, 1], curl: 0.2, loose: 1 },
];
const RUN: [Swing, Swing] = [
  { at: [0.31, -0.46, 0.16], thumb: [-0.6, 0.75, 0.25], fingers: [-0.1, -0.25, 0.95], curl: 1.5, loose: 0.6 },
  { at: [0.185, -0.225, 0.47], thumb: [-0.78, 0.55, -0.3], fingers: [-0.3, 0.3, 0.9], curl: 1.75, loose: 0.6 },
];
/** Off the ground: thrown up by the leap, held out for balance on the way down. */
const LEAP: [Swing, Swing] = [
  { at: [0.36, -0.31, 0.4], thumb: [-0.85, 0.5, 0.05], fingers: [0.2, 0.1, 0.97], curl: 0.3, loose: 0.8 },
  { at: [0.26, -0.165, 0.5], thumb: [-0.8, 0.6, -0.1], fingers: [0.02, 0.35, 0.94], curl: 0.26, loose: 0.8 },
];
const FALL: [Swing, Swing] = [
  { at: [0.44, -0.24, 0.42], thumb: [-0.9, 0.35, 0.2], fingers: [0.3, 0.08, 0.95], curl: 0.14, loose: 0.7 },
  { at: [0.37, -0.19, 0.48], thumb: [-0.92, 0.35, 0.1], fingers: [0.2, 0.2, 0.96], curl: 0.1, loose: 0.7 },
];

/**
 * First person on foot: what the hands do while they hold nothing, and how the steps, a landing and a turn are felt in the
 * picture. The clips are made for those who look on; from the inside their hands stay below the picture. So a walker's hands
 * come up just far enough to pass through its lower corners, a runner's pump in it, a leap throws them up, and on landing
 * they sink with the knees. Whatever is carried lags a little behind the eyes when these turn.
 */
export class Stride {
  /** How much of the arms is this one's, 0 to 1. */
  weight = 0;
  /** How much of a walk or a run it is, 0 to 1. */
  get going(): number { return Math.min(1, this.walk + this.run + this.sneak); }
  /** Turned, about the eyes, against the way they have just looked (radians: to the left, and down). */
  readonly lag = new THREE.Vector2();
  /** The eyes, off their place: to the left, up (metres), leaning to the left, nodding down (radians). */
  readonly eyes = { x: 0, y: 0, roll: 0, nod: 0 };
  private walk = 0; private run = 0; private sneak = 0; private leap = 0; private fall = 0;
  private yaw = NaN; private pitch = 0;
  private sink = 0; private sinking = 0;         // the knees give, and what the hands do on top of it
  private heavy = 0; private falling = 0;
  private wasUp = false; private vy = 0; private aloft = 0;
  private lead = 1;
  private puff = 0; private breath = 0; private lean = 0; private pace = 0;

  /** Once a frame when the body is in its pose. `motion`: how much of the steps is to be seen in the picture, 0 to 1. */
  update(dt: number, p: Player, rig: CameraRig, motion: number): void {
    const c = p.character, to = (now: number, want: number, rate: number): number => now + (want - now) * (1 - Math.exp(-dt * rate));
    const free = !p.towed && !p.gliding && !p.touch.busy, ground = free && p.state === 'ground', air = free && p.state === 'air' && (p.anim === 'jump' || p.anim === 'fall');
    const going = ground && (p.anim === 'walk' || p.anim === 'run'), fast = going ? smooth(p.speed, 4.9, 6.6) : 0, low = c.style === 'sneak';
    this.walk = to(this.walk, going && !low ? 1 - fast : 0, 8); this.run = to(this.run, going && !low ? fast : 0, 8); this.sneak = to(this.sneak, going && low ? 1 : 0, 7);
    const down = smooth(-p.vel.y, -1.5, 5);
    this.leap = to(this.leap, air ? 1 - down : 0, air ? 15 : 7); this.fall = to(this.fall, air ? down : 0, air ? 9 : 7);
    this.weight = Math.min(1, this.walk + this.run + this.sneak + this.leap + this.fall);

    // ---- the turn of the eyes: what the hands carry comes after
    const dy = this.yaw === this.yaw ? wrap(rig.yaw - this.yaw) : 0, dp = this.yaw === this.yaw ? rig.pitch - this.pitch : 0;
    this.yaw = rig.yaw; this.pitch = rig.pitch;
    if (dt > 0) {
      this.lag.x = to(this.lag.x, clamp(-dy / dt * 0.035, -0.13, 0.13), 9);
      this.lag.y = to(this.lag.y, clamp(-dp / dt * 0.03, -0.09, 0.09), 9);
    }

    // ---- a landing: the knees take it, the hands go on down a little longer
    const up = p.state === 'air';
    if (up) { if (!this.wasUp) { this.lead = c.gaitPhase < 0.5 ? 1 : -1; if (p.vel.y > 3) this.falling += 0.5; } this.vy = p.vel.y; this.aloft += dt; }
    else if (this.wasUp) {
      if (free && p.state === 'ground') { const hit = smooth(-this.vy, 1.2, 12); this.sinking -= 0.25 * hit + 2.4 * hit * hit; this.falling -= 0.9 * hit + 1.2 * hit * hit; }
      this.aloft = 0;
    }
    this.wasUp = up;
    for (let left = Math.min(dt, 0.1); left > 1e-5; left -= 0.01) {
      const h = Math.min(left, 0.01);
      this.sinking += (-150 * this.sink - 21 * this.sinking) * h; this.sink += this.sinking * h;
      this.falling += (-110 * this.heavy - 13 * this.falling) * h; this.heavy += this.falling * h;
    }

    // ---- the steps as the eyes feel them: lowest just after a foot comes down, over the leg that stands
    const g = c.gaitPhase, a = (g === g ? g : 0) * Math.PI * 2, on = this.walk + this.run + this.sneak * 0.6, e = this.eyes;
    const tall = this.walk * 0.011 + this.run * 0.026 + this.sneak * 0.008, wide = this.walk * 0.011 + this.run * 0.014 + this.sneak * 0.012;
    this.pace = to(this.pace, going ? Math.min(1.15, p.speed / (fast > 0.5 ? 8 : 4.6)) : 0, 6);
    this.puff = clamp(this.puff + dt * (this.run > 0.6 ? 0.16 : -0.13), 0, 1);
    this.breath += dt * (1.5 + this.puff * 2.6);
    const air2 = Math.sin(this.breath) * (0.0028 + this.puff * 0.007) * (1 - Math.min(1, on)) * (ground || p.state === 'pose' ? 1 : 0);
    // leaning into a sidestep and into the bend of a run
    const left = -Math.cos(rig.yaw) * p.vel.x + Math.sin(rig.yaw) * p.vel.z, bend = dt > 0 ? clamp(dy / dt, -3, 3) * this.run * 0.006 : 0;
    this.lean = to(this.lean, ground ? clamp(left * 0.0036, -0.02, 0.02) + bend : 0, 6);
    e.x = Math.sin(a) * wide * this.pace * motion;
    e.y = (-Math.cos(2 * a - 0.9) * tall * this.pace + air2) * motion + this.sink * Math.min(1, motion);
    e.roll = (this.lean + Math.sin(a) * (this.walk * 0.0022 + this.run * 0.0045) * this.pace) * motion;
    e.nod = (Math.cos(2 * a - 1.3) * (this.walk * 0.0014 + this.run * 0.004) * this.pace - this.sink * 0.35) * motion;
  }

  /**
   * Where a hand is, from the eyes in the body's frame, and how it is held. `gait` is the cycle of the steps, `down` how far the
   * eyes look down: there the arms are where a walker's are, at the sides. Returns how much of the arm this has; `hold` is how the
   * fingers close, also when the arm is left to the clip.
   */
  hand(side: 'L' | 'R', gait: number, down: number, time: number, at: THREE.Vector3, thumb: THREE.Vector3, fingers: THREE.Vector3, hold: { curl: number; loose: number; weight: number }): number {
    const out = side === 'L' ? 1 : -1, a = (gait === gait ? gait : 0) * Math.PI * 2;
    // the right hand is in front when the left foot comes down
    const swing = -Math.cos(a - 0.15) * out, front = 0.5 + 0.5 * swing, lead = this.lead === out ? 1 : 0;
    at.set(0, 0, 0); thumb.set(0, 0, 0); fingers.set(0, 0, 0); hold.curl = hold.loose = 0;
    let all = 0, some = 0;
    const add = (s: [Swing, Swing], k: number, much: number, share: number): void => {
      if (much < 1e-3) return;
      const [b, f] = s, w = much * share; all += w; some += much;
      at.x += lerp(b.at[0], f.at[0], k) * out * w; at.y += lerp(b.at[1], f.at[1], k) * w; at.z += lerp(b.at[2], f.at[2], k) * w;
      thumb.x += lerp(b.thumb[0], f.thumb[0], k) * out * w; thumb.y += lerp(b.thumb[1], f.thumb[1], k) * w; thumb.z += lerp(b.thumb[2], f.thumb[2], k) * w;
      fingers.x += lerp(b.fingers[0], f.fingers[0], k) * out * w; fingers.y += lerp(b.fingers[1], f.fingers[1], k) * w; fingers.z += lerp(b.fingers[2], f.fingers[2], k) * w;
      hold.curl += lerp(b.curl, f.curl, k) * much; hold.loose += lerp(b.loose, f.loose, k) * much;
    };
    const aside = 1 - smooth(down, 0.3, 0.8), arc = front * front * (3 - 2 * front);
    add(WALK, lerp(front, arc, 0.4), this.walk, aside); add(SNEAK, front, this.sneak, aside); add(RUN, lerp(front, arc, 0.35), this.run, aside);
    // up in the air the arms balance, and grope about on a long way down
    const long = smooth(this.aloft, 0.8, 1.6), open = 1 - 0.5 * smooth(down, 0.5, 1);
    add(LEAP, lead, this.leap, open);
    add(FALL, clamp(lead * (1 - long) + long * (0.5 + 0.5 * Math.sin(time * 7 + out)), 0, 1), this.fall, open);
    hold.weight = Math.min(1, some);
    if (some > 1e-3) { hold.curl /= some; hold.loose /= some; }
    if (all < 1e-3) return 0;
    at.multiplyScalar(1 / all);
    at.y += this.heavy + this.sink * 0.4 + long * this.fall * Math.cos(time * 7 + out) * 0.05;
    thumb.normalize(); fingers.normalize();
    return Math.min(1, all);
  }
}
