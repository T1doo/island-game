import * as THREE from 'three';
import type { FourLegs } from '../../fauna/motion';
import type { Character } from '../../player/Character';
import type { HorseSim } from './HorseSim';
import type { Reins } from './Reins';

/** On the horse at rest (metres; +X its left, +Z ahead): the seat of the saddle, the ankle over the tread of a stirrup, the ring of the bit, where the fists are. */
const SEAT = new THREE.Vector3(0, 1.29, -0.15), ANKLE = new THREE.Vector3(0.30, 0.735, -0.05), RING = new THREE.Vector3(0.082, 1.27, 1.02), FIST = new THREE.Vector3(0.10, 1.50, 0.14);
const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep, mix = THREE.MathUtils.lerp;
const exp = (dt: number, k: number) => 1 - Math.exp(-dt * k);
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), HL = new THREE.Vector3(), HR = new THREE.Vector3(), RL = new THREE.Vector3(), RR = new THREE.Vector3(), OUT = new THREE.Vector3();
const TOE = new THREE.Vector3(), TOP = new THREE.Vector3(), STICK = new THREE.Vector3(), FACE = new THREE.Vector3(), BEND = new THREE.Vector3();
const Q = new THREE.Quaternion(), E = new THREE.Euler();

/** The saddle moves with hips and chest in equal parts (as the skin under it does): puts a point of it into the world. */
export function onSaddle(m: FourLegs, p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
  const s = m.pose.skel; m.pose.point(s.at('hips'), p, out); m.pose.point(s.at('chest'), p, V2);
  return m.pose.toWorld(out.add(V2).multiplyScalar(0.5));
}
export function saddleTurn(m: FourLegs, out: THREE.Quaternion): THREE.Quaternion {
  const s = m.pose.skel; return out.copy(m.pose.wq[s.at('hips')]).slerp(m.pose.wq[s.at('chest')], 0.5).premultiply(m.pose.turn);
}

/**
 * The body on the horse: glued to the saddle but not stiff. It rises to the trot, leans over the shoulders at a gallop and in
 * a jump, stays upright on a slope, gives with the hands as the neck nods, and keeps its feet in the stirrups all the while.
 */
export class Rider {
  private rise = 0; private lean = 0; private light = 0; private bob = 0; private bobV = 0; private yWas = 0; private vWas = 0;
  /** the seat turned as the saddle is */
  private turn = new THREE.Quaternion();
  /** 1: hands on the reins and feet in the stirrups, 0: getting on or off */
  settled = 0;

  start(m: FourLegs): void { this.rise = this.lean = this.light = this.bob = this.bobV = this.settled = 0; this.yWas = m.pose.place.y; this.vWas = 0; }

  get forward(): boolean { return this.light > 0.5; }

  /** Puts the body where the saddle is. Call after the horse has moved; then `limbs`. */
  sit(dt: number, m: FourLegs, sim: HorseSim, c: Character): void {
    const v = Math.abs(sim.forward), on = this.settled, trot = smooth(v, 2.2, 3.0) * (1 - smooth(v, 4.6, 5.4)), fast = sim.air ? 1 : smooth(v, 4.7, 5.8);
    this.light += (fast - this.light) * exp(dt, 6);
    // the rising trot: up with one pair of legs, down with the other
    this.rise += (trot * on * (1 - this.light) * (0.5 - 0.5 * Math.cos(m.phase * Math.PI * 2 + 0.7)) * 0.085 - this.rise) * exp(dt, 24);
    this.lean += (on * (clamp(sim.push * 0.022, -0.16, 0.14) + trot * 0.10) - this.lean) * exp(dt, 5);
    // knees and back take up what the horse does to the seat
    const d = Math.max(dt, 1e-3), y = m.pose.place.y, vy = (y - this.yWas) / d, ay = clamp((vy - this.vWas) / d, -40, 60); this.yWas = y; this.vWas = vy;
    for (let n = Math.ceil(d / 0.01), h = d / n, i = 0; i < n; i++) { this.bobV += (-ay * 0.55 - this.bob * 190 - this.bobV * 19) * h; this.bob += this.bobV * h; }
    this.bob = clamp(this.bob, -0.075, 0.10);
    saddleTurn(m, this.turn);
    const root = c.root, up = Math.max(0, this.rise + this.light * 0.02 + (this.bob > 0 ? this.bob : this.bob * this.light));
    // upright in the world rather than on the horse, as far as the hips allow
    E.setFromQuaternion(this.turn, 'YXZ'); const tip = E.x; E.x = mix(tip, clamp(tip, -0.7, 0.7) * 0.35 + this.lean, on); E.z *= mix(1, 0.6, on); Q.setFromEuler(E);
    root.quaternion.copy(Q);
    onSaddle(m, SEAT, root.position);
    root.position.sub(V.copy(SEAT).applyQuaternion(Q)).add(V.set(0, up, up * 0.35).applyQuaternion(Q));
    root.updateMatrixWorld(true);
  }

  /** Hands to the reins, feet to the stirrups, and the reins themselves. */
  limbs(m: FourLegs, sim: HorseSim, c: Character, reins: Reins): void {
    const w = this.settled, s = m.pose.skel, head = s.at('head'), neck = s.at('neck'), light = this.light;
    TOP.set(0, 1, 0).applyQuaternion(this.turn);
    for (const side of ['L', 'R'] as const) {
      const k = side === 'L' ? 1 : -1, ring = side === 'L' ? RL : RR, hand = side === 'L' ? HL : HR;
      m.pose.toWorld(m.pose.point(head, V.set(RING.x * k, RING.y, RING.z), ring));
      // the stirrup hangs from the saddle: the foot goes with it
      onSaddle(m, V.set(ANKLE.x * k, ANKLE.y, ANKLE.z), OUT);
      TOE.set(0.20 * k, 0.12, 1).normalize().applyQuaternion(this.turn);
      BEND.set(0.55 * k, 0.35, 1).normalize().applyQuaternion(this.turn);
      c.reachFoot(side, OUT, TOE, TOP, w, BEND);
      // the fists: over the withers, further up the neck at a gallop; the inner hand opens in a turn, and they give with the neck
      const turn = clamp(sim.w * 0.045, -0.07, 0.07), open = turn * k > 0 ? turn * k : 0;
      onSaddle(m, V.set((FIST.x + open) * k, FIST.y + 0.05 * light + this.rise * 0.3, FIST.z + 0.20 * light - open * 0.5), hand);
      m.pose.toWorld(m.pose.point(neck, V.set((FIST.x + open) * k, FIST.y + 0.05 * light, FIST.z + 0.20 * light), V2)); hand.lerp(V2, 0.3);
      STICK.set(-0.25 * k, 1, 0.35).normalize().applyQuaternion(this.turn); FACE.set(0.1 * k, -0.25, 1).normalize().applyQuaternion(this.turn);
      BEND.set(0.5 * k, -1, -0.6).normalize().applyQuaternion(this.turn);
      c.reach(side, hand, { stick: STICK, knuckles: FACE, weight: w, bend: BEND, idle: true });
    }
    // from the bit into the fists, and the end of them in a loop on the near side of the neck
    if (w > 0.35) {
      OUT.set(0.06, 0, 0).applyQuaternion(this.turn);
      reins.strand(RL, HL, HL.distanceTo(RL) + 0.012 + 0.03 * (1 - light), OUT); reins.strand(RR, HR, HR.distanceTo(RR) + 0.012 + 0.03 * (1 - light), OUT.negate());
      onSaddle(m, V.set(0.02, 1.42, 0.30), OUT); OUT.sub(HL.add(HR).multiplyScalar(0.5)); HL.multiplyScalar(2); reins.strand(HL.sub(HR), HR, 0.62, OUT.setY(0).multiplyScalar(0.3));
    } else lay(m, reins);
  }
}

/** The reins of a horse nobody sits on, laid over its neck. */
export function lay(m: FourLegs, reins: Reins): void {
  const s = m.pose.skel, head = s.at('head'), neck = s.at('neck'), chest = s.at('chest');
  m.pose.toWorld(m.pose.point(chest, V.set(0, 1.47, 0.30), HL));
  for (const k of [1, -1]) {
    m.pose.toWorld(m.pose.point(head, V.set(RING.x * k, RING.y, RING.z), RL));
    m.pose.toWorld(m.pose.point(neck, V.set(0.17 * k, 1.36, 0.55), RR)); OUT.addVectors(RL, HL).multiplyScalar(0.5).negate().add(RR); OUT.y = Math.max(OUT.y, -0.1);
    reins.strand(RL, HL, RL.distanceTo(HL) + 0.004, OUT);
  }
}
