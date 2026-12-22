import * as THREE from 'three';
import { mirrorPose, type BodyPose, type Foot, type Grip, type Hips, type Key, type Limb, type PoseRig, type V3 } from './poses';

/**
 * Clips for things done with the hands: eating, drinking, fishing, driving a piton, hanging in a harness, the paraglider.
 * They are keyed by where the hands hold the thing (`rig.hold`) and, for food, by where the mouth is in that very pose,
 * so they fit both bodies. The moments that matter are in `ACT_CUES`; the code that moves the props reads them from there.
 */

/** A hand laid against something: the palm touches at `at` and faces `palm`, the fingers point along `fingers`. */
interface Palm { at: V3; palm: V3; fingers: V3; bend: V3; curl: number }
/** Where the palm's skin is, metres from the hand bone: out of the palm, and along the fingers. */
export const PALM = { off: 0.024, along: 0.078 };
/** Radius of the coconut and its half shell. */
export const NUT_R = 0.085;
/** The banana in the fist: how far above it the first, second and third bite are taken, and the hinge of the peel. */
export const BANANA = { bites: [0.144, 0.1155, 0.084], hinge: 0.05, strip: 0.1, radius: 0.02 };

/**
 * Ringing the big bell: the ringer stands beside the hanging log, facing the bell, and holds the rope tied under it.
 * Metres, from the ringer's feet: how far to the side and ahead the rope is tied and how high, how far down it the hands hold,
 * how far the log is drawn back and how far it flies to the bell. Seconds: hands on the rope, drawn back, let fly, the stroke.
 */
export const BELL = { side: 0.4, ahead: 0.46, knot: 1.44, upper: 0.3, lower: 0.415, drawn: 0.32, reach: 0.565, arm: 1.2, grab: 0.35, back: 1.05, go: 1.17, strike: 1.6, length: 3.3 };
/** Where the log is at `t`, held by the ringer: metres back from its place at rest (towards the bell: negative). */
export function bellLogAt(t: number): number {
  const B = BELL, s = (x: number) => x * x * (3 - 2 * x);
  if (t < B.grab) return 0;
  if (t < B.back) return B.drawn * s((t - B.grab) / (B.back - B.grab));
  if (t < B.go) return B.drawn;
  return B.drawn - (B.drawn + B.reach) * Math.min(1, (t - B.go) / (B.strike - B.go)) ** 1.8;
}

/** How far the log rises on its ropes at that place: less than a true circle, so that it meets the boss of the bell. */
export const bellRise = (d: number): number => 0.4 * (BELL.arm - Math.sqrt(BELL.arm ** 2 - d * d));

/** Clips are keyed in the model's own units, a little larger than metres (see SCALE in Avatar.ts): things of a real size are this much bigger in them. */
const U = 1 / 0.94;
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const unit = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export function buildActClips(rig: PoseRig, mouthAt: V3): THREE.AnimationClip[] {
  const out: THREE.AnimationClip[] = [];
  const H = rig.pelvisHeight, chest = H + 0.4, S = rig.at('upperarm_l');
  const clip = (name: string, steps: [number, BodyPose][], loop = false) => out.push(rig.clip(name, steps.map(([t, pose]): Key => ({ t, pose })), { flow: true, loop }));
  const relaxed = (s: number): Limb => ({ upper: [0.2 * s, -1, 0.02], lower: [0.1 * s, -1, 0.22], grip: 0.25 });
  /** the fist that would have its palm lying at the given place */
  const flat = (side: 'L' | 'R', p: Palm): Grip => {
    const f = unit(p.fingers), n = unit(p.palm), thumb = side === 'L' ? cross(n, f) : cross(f, n);
    // `hold` places the middle of a fist: go from the palm's skin to there
    return { at: add(add(p.at, n, 0.035 - PALM.off), f, 0.085 - PALM.along), stick: thumb, knuckles: p.fingers, bend: p.bend, curl: p.curl };
  };
  const pose = (b: Partial<BodyPose>, L?: Grip, R?: Grip): BodyPose => rig.hold({ armL: relaxed(1), armR: relaxed(-1), ...b }, { L, R });
  const mouth = (b: Partial<BodyPose>): V3 => rig.onHead(b as BodyPose, mouthAt);
  const stand = (hips: Hips = {}, l: Foot = {}, r: Foot = {}) => rig.stance({ roll: 0.01, ...hips }, l, r);

  // ================================================================ banana: in the left fist, peeled by the right hand
  {
    const legs = stand();
    const fist = (at: V3, stick: V3): Grip => ({ at, stick, knuckles: [-0.95, 0.15, -0.1], bend: [0.75, -0.65, 0.05], curl: 0.86 });
    const up: V3 = unit([-0.08, 1, -0.12]);
    const heldAt: V3 = [0.05, chest - 0.02, 0.27], pocket: Grip = { at: [0.27, H - 0.02, 0.02], stick: [0.1, 0.3, 0.95], knuckles: [0.05, -1, 0.25], bend: [0.6, -0.2, -0.8], curl: 0.86 };
    const atChest = fist(heldAt, up);
    // the banana's own axes in that fist: y along the stick, z along the knuckles, x across
    const Y = up, X = unit(cross(Y, atChest.knuckles)), Z = cross(X, Y);
    /** tip of one strip of peel, k = 0 closed … 1 hanging down */
    const strip = (i: number, k: number): V3 => {
      const a = i * Math.PI * 2 / 3 + 0.3 + Math.PI / 3, f = 1.75 * k, c = f + 0.95 * k, half = BANANA.strip / 2 * U;
      const o = BANANA.radius * U + half * (Math.sin(f) + Math.sin(c)), y = BANANA.hinge * U + half * (Math.cos(f) + Math.cos(c));
      return add(add(add(heldAt, Y, y), X, Math.cos(a) * o), Z, Math.sin(a) * o);
    };
    /** thumb and forefinger of the right hand closed on a point */
    const pinch = (p: V3, curl = 0.62): Grip => {
      const knuckles: V3 = unit([0.72, -0.6, 0.15]), palm: V3 = unit([-0.45, -0.45, -0.75]), thumb = unit(cross(knuckles, palm)), n = cross(thumb, knuckles);
      return { at: add(add(add(p, knuckles, -0.045), thumb, -0.035), n, -0.012), stick: thumb, knuckles, bend: [-0.85, -0.5, -0.1], curl };
    };
    const peel = (look: number, R: Grip): BodyPose => pose({ ...legs, spine: [0.07, 0.02, 0], head: [0.34, look, 0] }, atChest, R);
    const P = ACT_CUES.peel.at, pull = ACT_CUES.peel.pull;
    const ready: Grip = pinch(add(strip(0, 0), [-0.12, 0.03, 0.02]), 0.3);
    const keys: [number, BodyPose][] = [
      [0, pose({ ...legs, spine: [0.02, 0.12, 0.02], head: [0.18, 0.3, 0] }, pocket)],
      [0.2, pose({ ...legs, spine: [0.03, 0.1, 0.02], head: [0.22, 0.25, 0] }, pocket)],
      [0.45, peel(0, ready)],
    ];
    [P.pull1, P.pull2, P.pull3].forEach((t, i) => {
      const side = [-0.03, 0.02, 0.05][i];
      keys.push([t, peel(side, pinch(strip(i, 0)))], [t + pull * 0.5, peel(side, pinch(strip(i, 0.5)))], [t + pull, peel(side, pinch(strip(i, 1)))]);
    });
    keys.push([ACT_CUES.peel.length, pose({ ...legs, spine: [0.04, 0, 0], head: [0.2, 0, 0] }, atChest)]);
    clip('peel', keys);

    // three bites, each a little closer to the fist: the fruit comes up to the lips and the head comes forward to meet it
    BANANA.bites.forEach((len, i) => {
      const body = (nod: number, lean: number): Partial<BodyPose> => ({ ...legs, spine: [0.03 + lean, 0, 0], head: [nod, 0, 0] });
      const into: V3 = unit([-0.06, 0.62, -0.78]);
      const eat = (nod: number, lean: number, inside: number): BodyPose => { const b = body(nod, lean), m = mouth(b); return pose(b, fist(add(m, into, -(len * U - inside)), into)); };
      const chew = (nod: number, drop = 0): BodyPose => pose(body(nod, 0), fist(add(heldAt, [0, -drop, 0.01]), up));
      const B = ACT_CUES.bite.at, half = body(0.1, 0.02), m0 = mouth(half);
      clip(['bite', 'bite2', 'bite3'][i], [
        [0, pose(body(0.2, 0.01), atChest)], [0.2, pose(half, fist(add(mix(heldAt, m0, 0.5), [0.02, -0.02, 0.09]), unit(mix(up, into, 0.5))))],
        [0.42, eat(0.06, 0.05, -0.02)], [B.bite, eat(0.12, 0.09, 0.028)], [B.bite + 0.1, eat(0.16, 0.08, 0.024)],
        [B.bite + 0.24, eat(0.02, 0.02, -0.06)], [1.0, chew(0.06)], [1.22, chew(0.12, 0.012)], [1.44, chew(0.05)], [ACT_CUES.bite.length, chew(0.12, 0.01)],
      ]);
    });
  }

  // ================================================================ something on a stick, in the right hand (the grill at the market)
  {
    const legs = stand();
    const stick = (at: V3, dir: V3): Grip => ({ at, stick: dir, knuckles: [0.95, 0.15, -0.1], bend: [-0.75, -0.65, 0.05], curl: 0.9 });
    const low: V3 = [-0.08, chest - 0.06, 0.29], up: V3 = unit([0.1, 1, 0.1]), into: V3 = unit([0.25, 0.88, -0.4]);
    const body = (nod: number, lean: number, turn = 0): Partial<BodyPose> => ({ ...legs, spine: [0.03 + lean, 0, 0], head: [nod, turn, 0] });
    const rest = (nod: number, d = 0): BodyPose => pose(body(nod, 0), undefined, stick(add(low, [0, d, 0]), up));
    const eat = (nod: number, lean: number, len: number, off: number): BodyPose => { const b = body(nod, lean, 0.05), m = mouth(b); return pose(b, undefined, stick(add(add(m, into, -len * U), [0, -0.012, off]), into)); };
    const N = ACT_CUES.nibble.at, keys: [number, BodyPose][] = [[0, rest(0.15)]];
    [[N.bite1, 0.2], [N.bite2, 0.16]].forEach(([t, len]) => {
      keys.push([t - 0.16, eat(0.06, 0.04, len, 0.05)], [t, eat(0.12, 0.08, len, 0.022)], [t + 0.1, eat(0.2, 0.07, len, 0.022)], [t + 0.24, eat(-0.02, 0.0, len, 0.1)],
        [t + 0.55, rest(0.06)], [t + 0.78, rest(0.13, -0.012)], [t + 1.0, rest(0.06)]);
    });
    clip('nibble', keys);
  }

  // ================================================================ coconut: knocked open on the ground between the feet, then drunk from the half shell
  {
    /** both palms on a round thing: `open` is the way its top faces, `far` away from the face */
    const cradle = (c: V3, open: V3, far: V3, r = NUT_R * U, low = 0.03, curl = 0.3): [Grip, Grip] => {
      const o = unit(open), f = unit(far), rr = Math.sqrt(r * r - low * low);
      const one = (s: 1 | -1): Grip => {
        const n: V3 = unit([-s * rr / r, o[1] * low / r, o[2] * low / r]);       // into the shell
        const at = add(add(c, [s * rr, 0, 0]), o, -low);
        return flat(s > 0 ? 'L' : 'R', { at, palm: n, fingers: add(f, [-s * 0.45, 0, 0]), bend: [0.62 * s, -0.75, -0.2], curl });
      };
      return [one(1), one(-1)];
    };
    const wide: Foot = { x: 0.05, out: 0.35 }, wideR: Foot = { x: -0.05, out: 0.35 };
    const squat = (spine: number, look: number, y = 0.36): Partial<BodyPose> => ({ ...rig.stance({ y, z: -0.2, pitch: 0.42 }, { ...wide, heel: 0.12, knee: [0.62, 0.1, 0.8] }, { ...wideR, heel: 0.12, knee: [-0.62, 0.1, 0.8] }), spine: [spine, 0, 0], head: [look, 0, 0] });
    const upright = (dy: number, look: number): Partial<BodyPose> => ({ ...rig.stance({ dy, z: dy * 0.25 }, wide, wideR), spine: [0.08, 0, 0], head: [look, 0, 0] });
    const both = (b: Partial<BodyPose>, c: V3, open: V3 = [0, 1, 0], far: V3 = [0, 0, 1], curl?: number) => pose(b, ...cradle(c, open, far, NUT_R * U, 0.012, curl));
    const belly: V3 = [0, H + 0.26, 0.29], K = ACT_CUES.crack.at, low: V3 = [0, 0.1, 0.36], high: V3 = [0, 0.62, 0.42];
    const strike = both(squat(0.72, -0.1), low, [0, 0.7, 0.7], [0, -0.7, 0.7]), lift = both(squat(0.3, 0.25), high, [0, 1, 0], [0, 0, 1]);
    // the two halves are turned apart in front of the chest while standing up again: the right hand keeps one
    clip('crack', [
      [0, both(upright(-0.02, 0.3), belly)], [0.3, both(upright(-0.02, 0.35), add(belly, [0, 0.02, 0]))], [0.62, both(squat(0.45, 0.15, 0.42), [0, 0.45, 0.42])], [0.86, lift],
      [K.hit1, strike], [K.hit1 + 0.06, both(squat(0.7, -0.08), add(low, [0, 0.03, 0]), [0, 0.7, 0.7], [0, -0.7, 0.7])], [K.hit1 + 0.32, lift],
      [K.hit2, strike], [K.hit2 + 0.08, both(squat(0.68, -0.05), add(low, [0, 0.04, 0]), [0, 0.85, 0.5], [0, -0.5, 0.85])],
      [K.split, both(squat(0.45, 0.25, 0.4), [0, 0.4, 0.4])], [K.split + 0.18, both(squat(0.42, 0.28, 0.42), [0, 0.43, 0.4])],
      [K.split + 0.6, both(upright(-0.12, 0.35), add(belly, [0, -0.06, 0.03]))], [ACT_CUES.crack.length, both(upright(-0.02, 0.28), belly)],
    ]);

    const D = ACT_CUES.drink.at;
    /** the near rim on the lower lip, the shell tipped by `a` towards the face; `gap` metres away from the mouth */
    const drink = (a: number, back: number, gap = 0): BodyPose => {
      const b: Partial<BodyPose> = { ...rig.stance({ dy: -0.005 - 0.01 * back, z: 0.02 * back }, wide, wideR), spine: [0.05 - 0.2 * back, 0, 0], head: [0.12 - 0.62 * back, 0, 0] };
      const m = mouth(b), open: V3 = [0, Math.cos(a), -Math.sin(a)], far: V3 = [0, Math.sin(a), Math.cos(a)];
      const c = add(add(add(m, far, NUT_R * U * 0.93 + gap), [0, -0.006, 0]), [0, -gap * 1.4, 0]);
      return pose(b, ...cradle(c, open, far));
    };
    const breath = (dy: number, spine: number, look: number): BodyPose => pose({ ...rig.stance({ dy }, wide, wideR), spine: [spine, 0, 0], head: [look, 0, 0] }, ...cradle(belly, [0, 1, 0], [0, 0, 1]));
    clip('drink', [
      [0, breath(-0.02, 0.08, 0.28)], [0.3, drink(0.05, 0, 0.13)], [D.lips, drink(0.12, 0)], [D.lips + 0.3, drink(0.45, 0.35)], [D.lips + 0.75, drink(0.8, 0.7)],
      [D.tipped, drink(1.05, 1)], [D.tipped + 0.35, drink(1.12, 1.05)], [D.lowered, drink(0.3, 0.15, 0.12)], [D.breath, breath(-0.025, 0.1, 0.12)],
      [D.breath + 0.3, breath(0.005, -0.03, -0.12)], [ACT_CUES.drink.length, breath(-0.01, 0.05, 0.05)],
    ]);

    // ---- a young coconut with a straw: held in both hands under the chin, the head bends down to the straw
    const Q = ACT_CUES.sip.at;
    const straw = (nod: number, lean: number, w: number): BodyPose => {
      const b: Partial<BodyPose> = { ...rig.stance({ dy: -0.01 }, wide, wideR), spine: [0.05 + lean, 0, 0], head: [nod, 0, 0] };
      const m = mouth(b), c = mix(add(belly, [0, 0.06, 0]), add(m, [0, -0.2 * U - 0.004, 0.055 * U]), w);
      return pose(b, ...cradle(c, [0, 1, 0], [0, 0, 1], 0.08 * U, 0.02 * U));
    };
    const draw = (from: number, to: number): [number, BodyPose][] => [[from, straw(0.32, 0.08, 1)], [(from + to) / 2, straw(0.36, 0.09, 1)], [to, straw(0.33, 0.085, 1)]];
    clip('sip', [[0, straw(0.2, 0, 0)], [0.4, straw(0.22, 0.03, 0.75)], ...draw(Q.lips, Q.done), [Q.done + 0.3, straw(0.02, -0.02, 0.5)], [Q.done + 0.65, straw(-0.08, -0.04, 0.35)],
      ...draw(Q.lips2, Q.done2), [Q.done2 + 0.3, straw(0.0, -0.02, 0.4)], [Q.done2 + 0.65, straw(-0.08, -0.04, 0.15)], [ACT_CUES.sip.length, straw(0.05, 0.02, 0.1)]]);

    // ---- throw what is left away to the right with an easy underarm swing
    const T = ACT_CUES.toss.at;
    const fling = (at: V3, fingers: V3, palm: V3, curl: number, turn: number, lean = 0.03): BodyPose =>
      pose({ ...stand({ yaw: turn * 0.3, x: turn * -0.03 }), spine: [lean, turn, 0], head: [0.04, turn * 1.3, 0] }, undefined, flat('R', { at, fingers, palm, bend: [-0.6, -0.6, -0.5], curl }));
    clip('toss', [[0, fling([0.02, H + 0.26, 0.28], [0.4, 0.1, 0.9], [0.8, 0.4, 0], 0.45, 0.02)], [0.24, fling([0.14, H + 0.16, 0.24], [0.8, -0.2, 0.5], [0.4, 0.3, -0.8], 0.5, 0.28)],
      [T.release, fling([-0.42, H + 0.3, 0.42], [-0.45, 0.2, 0.85], [0.8, 0.5, 0.3], 0.15, -0.25)], [T.release + 0.16, fling([-0.6, H + 0.42, 0.18], [-0.85, 0.35, 0.35], [0.3, 0.6, 0.7], 0.05, -0.38)],
      [ACT_CUES.toss.length, pose({ ...stand(), head: [0, -0.2, 0] })]]);
  }

  // ================================================================ fishing: rod in the right hand, left hand on the reel
  {
    const feetL: Foot = { x: 0.02, z: 0.13, out: 0.12 }, feetR: Foot = { x: -0.03, z: -0.12, out: 0.55 };
    const body = (hips: Hips, spine: V3, head: V3): Partial<BodyPose> => ({ ...rig.stance({ yaw: -0.12, ...hips }, feetL, feetR), spine, head });
    /** right hand round the reel seat; the left either turns the crank, holds the butt, or does as it likes */
    const rod = (b: Partial<BodyPose>, at: V3, dir: V3, left: 'crank' | 'butt' | Grip | undefined, elbow: V3 = [-0.55, -0.75, -0.35], knuckles?: V3): BodyPose => {
      const d = unit(dir), k = knuckles ?? unit(cross([1, 0, 0], d));       // knuckles below and ahead of the rod
      const R: Grip = { at, stick: d, knuckles: k, bend: elbow, curl: 0.95 };
      const L: Grip | undefined = left === 'crank' ? { at: add(add(add(at, d, 0.01), k, 0.055), [0.1, 0, 0]), stick: unit(add(d, k, -0.6)), knuckles: [-0.93, -0.1, 0.35], bend: [0.75, -0.65, -0.1], curl: 0.75 }
        : left === 'butt' ? { at: add(at, d, -0.3), stick: d, knuckles: unit(add(k, [-0.5, 0, 0])), bend: [0.7, -0.7, 0.1], curl: 0.95 } : left;
      return pose(b, L, R);
    };
    const hold: V3 = [-0.17, H + 0.17, 0.27], rest: V3 = [0.03, 0.62, 0.78];
    const idle = (dx: number, breath: number, look: V3, dir: V3 = rest) => rod(body({ x: dx, dy: -0.012, roll: dx * 0.6 }, [0.05 - breath, 0.02, -dx * 0.8], look), add(hold, [dx * 0.6, breath * 0.6, 0]), dir, 'crank');
    const f0 = idle(0.02, 0, [0.14, 0.04, 0]);
    clip('fishIdle', [[0, f0], [1.6, idle(0.024, 0.02, [0.13, 0.02, 0])], [3.2, idle(0.01, 0, [0.16, 0.1, 0.02], [0.05, 0.6, 0.8])], [4.8, idle(-0.03, 0.02, [0.04, -0.25, 0])],
      [6.2, idle(-0.034, 0, [0.12, 0.0, -0.02], [0.02, 0.66, 0.75])], [7.8, idle(-0.01, 0.02, [0.15, 0.06, 0])], [9.2, f0]], true);

    const C = ACT_CUES.fishCast.at;
    const back = rod(body({ z: -0.06, dy: -0.03, yaw: -0.3, pitch: -0.03 }, [-0.12, -0.38, -0.06], [0.1, 0.5, 0]), [-0.27, H + 0.68, 0.02], [0.05, 0.42, -0.9], 'butt', [-0.8, -0.1, -0.5], [0.1, 0.9, 0.42]);
    clip('fishCast', [
      [0, f0], [0.28, rod(body({ z: -0.02, dy: -0.02, yaw: -0.2 }, [0, -0.2, 0], [0.05, 0.25, 0]), [-0.22, H + 0.44, 0.24], [0.04, 0.95, 0.3], 'butt')], [0.56, back], [0.64, back],
      [C.release - 0.05, rod(body({ z: 0.03, dy: -0.03, yaw: -0.05 }, [0.12, -0.05, 0], [-0.02, 0.05, 0]), [-0.17, H + 0.7, 0.36], [0.02, 0.92, 0.4], 'butt', [-0.7, -0.6, -0.2])],
      [C.release + 0.03, rod(body({ z: 0.06, dy: -0.035, yaw: 0.05 }, [0.2, 0.05, 0], [-0.08, 0, 0]), [-0.12, H + 0.52, 0.5], [0.0, 0.42, 0.9], 'butt')],
      [C.release + 0.14, rod(body({ z: 0.07, dy: -0.03, yaw: 0.05 }, [0.2, 0.06, 0], [-0.1, 0, 0]), [-0.11, H + 0.4, 0.5], [0.0, 0.16, 0.98], 'butt')],
      [C.release + 0.42, rod(body({ z: 0.05, dy: -0.02 }, [0.14, 0.03, 0], [-0.04, 0, 0]), [-0.12, H + 0.32, 0.45], [0.01, 0.28, 0.96], 'butt')], [ACT_CUES.fishCast.length, f0],
    ]);

    // ---- a fish on the line: strike, then lean back against it and pump the rod
    const fight = (u: number, sway: number): BodyPose => rod(body({ z: -0.05 - 0.05 * u, dy: -0.07 + 0.015 * u, pitch: -0.06 - 0.08 * u, x: 0.03 * sway }, [-0.05 - 0.08 * u, 0.06 * sway, -0.05 * sway], [0.2 + 0.05 * u, 0.1 * sway, 0]),
      [-0.15 + 0.02 * sway, H + 0.2 + 0.17 * u, 0.33 - 0.1 * u], [0.05 + 0.1 * sway, 0.62 + 0.3 * u, 0.78 - 0.4 * u], 'crank');
    clip('fishFight', [[0, fight(1, 0.2)], [0.3, fight(0.9, 0.5)], [0.75, fight(0.05, 0.8)], [0.95, fight(0.1, 0.2)], [1.3, fight(1, -0.4)], [1.6, fight(0.92, -0.8)], [2.0, fight(0.05, -0.8)], [2.2, fight(0.1, -0.3)], [2.6, fight(1, 0.2)]], true);
    clip('fishStrike', [[0, f0], [0.08, rod(body({ z: 0.03, dy: -0.04 }, [0.12, 0, 0], [0.1, 0, 0]), add(hold, [0.02, -0.02, 0.1]), [0.02, 0.4, 0.92], 'crank')],
      [0.26, fight(1.25, 0)], [ACT_CUES.fishStrike.length, fight(1, 0.2)]]);

    // ---- landed: swing it in, take the line in the left hand and hold the catch up to look at it
    const W = ACT_CUES.fishShow.at;
    const up: V3 = [-0.27, H + 0.42, 0.2], upDir: V3 = [-0.1, 0.96, 0.27], side: V3 = [-0.31, H + 0.06, 0.16], sideDir: V3 = [-0.28, 0.82, 0.5];
    const lineHand = (at: V3): Grip => ({ at, stick: [-0.25, 0.95, 0.1], knuckles: [-0.35, -0.1, 0.93], bend: [0.7, -0.7, -0.15], curl: 0.92 });
    const proud = (y: number, tilt: number, nod: number) => rod(body({ x: 0.02, dy: -0.01, z: -0.01, yaw: 0.05 }, [-0.05, 0.1, -0.02], [nod, 0.42 + tilt, 0.03]), side, sideDir, lineHand([0.27, H + 0.56 + y, 0.4]));
    clip('fishShow', [
      [0, fight(1, 0)], [0.32, rod(body({ z: -0.03, dy: -0.02, pitch: -0.04 }, [-0.08, -0.04, 0], [0.1, 0.05, 0]), up, upDir, { ...lineHand([0.14, H + 0.3, 0.38]), curl: 0.1 })],
      [W.grab, rod(body({ z: 0.01, dy: -0.02 }, [0.06, -0.06, 0], [0.12, 0.12, 0]), add(up, [0.02, 0.02, 0.04]), upDir, { ...lineHand([0.1, H + 0.46, 0.5]), curl: 0.25 })],
      [W.grab + 0.12, rod(body({ z: 0.01, dy: -0.02 }, [0.05, -0.05, 0], [0.12, 0.15, 0]), add(up, [0.02, 0, 0.03]), upDir, lineHand([0.11, H + 0.46, 0.49]))],
      [W.grab + 0.55, proud(0, -0.05, 0.06)], [2.0, proud(0.03, 0, 0.02)], [2.5, proud(0.0, -0.1, 0.1)], [3.0, proud(0.03, 0.02, 0)], [3.7, proud(0, -0.05, 0.05)], [4.6, proud(0.025, 0.03, 0.02)], [5.4, proud(0.0, -0.08, 0.08)], [ACT_CUES.fishShow.length, proud(0.02, 0, 0.02)],
    ]);
    // ---- into the basket at the left: a look down, the arm out over it, and let go. Or a step forward and back into the water with it.
    const over = (b: Partial<BodyPose>, at: V3, open = 0.92) => rod(b, side, sideDir, { ...lineHand(at), curl: open });
    const lean = body({ x: 0.05, dy: -0.05, yaw: 0.2, roll: 0.03 }, [0.16, 0.32, -0.12], [0.3, 0.5, 0]), bow = body({ z: 0.05, dy: -0.06, yaw: 0.12 }, [0.3, 0.1, 0], [0.22, 0.12, 0]);
    const P = ACT_CUES.fishKeep.at, Q = ACT_CUES.fishFree.at;
    clip('fishKeep', [[0, proud(0.02, 0, 0.02)], [P.release - 0.14, over(lean, [0.52, H + 0.28, 0.24])], [P.release, over(lean, [0.62, H + 0.2, 0.18], 0.3)], [P.release + 0.25, over(lean, [0.6, H + 0.14, 0.18], 0.15)],
      [ACT_CUES.fishKeep.length, f0]]);
    clip('fishFree', [[0, proud(0.02, 0, 0.02)], [Q.release - 0.3, over(bow, [0.2, H + 0.02, 0.32])], [Q.release, over(bow, [0.16, H + 0.24, 0.62], 0.35)], [Q.release + 0.3, over(body({ z: 0.03, dy: -0.03, yaw: 0.05 }, [0.12, 0.05, 0], [0.12, 0.05, 0]), [0.18, H + 0.34, 0.52], 0.1)],
      [ACT_CUES.fishFree.length, f0]]);
    // ---- gone: the shoulders drop, a shake of the head
    const sad = (turn: number) => rod(body({ dy: -0.025, z: 0.01 }, [0.16, 0, 0], [0.24, turn, 0]), add(hold, [0, -0.05, 0.02]), [0.02, 0.35, 0.93], 'crank');
    clip('fishMiss', [[0, f0], [0.3, rod(body({ dy: 0, z: -0.03 }, [-0.02, 0, 0], [0, 0, 0]), add(hold, [0, 0.1, -0.02]), [0.02, 0.8, 0.6], 'crank')], [0.6, sad(0)], [0.8, sad(0.28)], [1.05, sad(-0.28)], [1.28, sad(0.12)], [ACT_CUES.fishMiss.length, f0]]);
  }

  // ================================================================ sitting by the fire with a fish on a stick, held out over the embers with both hands
  {
    const legs: Partial<BodyPose> = { hips: { y: 0.105, pitch: -0.16 }, legL: { upper: [0.42, 0.42, 0.8], lower: [-0.3, -0.62, 0.42], end: [-0.1, 0.1, 0.98] }, legR: { upper: [-0.42, 0.42, 0.8], lower: [0.3, -0.62, 0.42], end: [0.1, 0.1, 0.98] } };
    const hold = (dx: number, dy: number, look: V3, lean = 0, roll = 0): BodyPose => {
      const at: V3 = [-0.14 + dx, 0.4 + dy, 0.3], d = unit([0.14 - dx * 0.4, 0.2 - dy * 0.5, 0.97]), k = unit(cross([1, 0, 0], d)), turn = (s: number): V3 => unit(add(k, [Math.sin(roll) * s, 0, 0]));
      return pose({ ...legs, spine: [0.2 + lean, 0.02, 0], head: look }, { at: add(at, d, 0.3), stick: d, knuckles: unit(add(turn(-0.6), [-0.5, 0, 0])), bend: [0.8, -0.6, -0.1], curl: 0.9 },
        { at, stick: d, knuckles: turn(1), bend: [-0.75, -0.6, -0.3], curl: 0.94 });
    };
    clip('roast', [[0, hold(0, 0, [0.12, 0, 0])], [1.5, hold(0.008, 0.012, [0.16, 0.03, 0], 0.02)], [3.1, hold(-0.006, 0, [0.02, 0.22, 0.03])], [4.4, hold(0, 0.014, [0.14, 0.02, 0], 0.03)], [6.2, hold(0.006, 0.004, [0.1, -0.12, -0.02])], [7.6, hold(0, 0, [0.12, 0, 0])]], true);
    const T = ACT_CUES.roastTurn;
    clip('roastTurn', [[0, hold(0, 0, [0.12, 0, 0])], [T.at.turn, hold(0.01, 0.07, [0.2, 0, 0], 0.04, -0.5)], [T.at.turn + 0.22, hold(0.01, 0.08, [0.22, 0, 0], 0.05, 0.7)], [T.at.turn + 0.42, hold(0, 0.03, [0.2, 0, 0], 0.03, 0.2)], [T.length, hold(0, 0, [0.14, 0, 0])]]);
  }

  // ================================================================ driving a piton: the left hand sets it, the right swings the hammer
  // (the climber lies along the rock; its surface is 0.2 m in front of the feet)
  {
    const wall = 0.2, top = ACT_CUES.pitonDrive.at.height, P = ACT_CUES.pitonDrive.at;
    const legs = { armL: relaxed(1), armR: relaxed(-1) };
    const feet = { legL: { at: [0.19, 0.3, 0.07] as V3, bend: [0.75, 0.1, 0.6] as V3 }, legR: { at: [-0.17, 0.02, 0.07] as V3, bend: [-0.6, 0.1, 0.75] as V3 } };
    const body = (lean: number, turn: number, look: V3): BodyPose => rig.reach({
      hips: { dy: -0.05, z: -0.17, pitch: 0.02, yaw: turn * 0.4 }, spine: [-0.1 + lean, turn, 0], head: look, ...legs,
      legL: { upper: [0, -1, 0], lower: [0, -1, 0], end: [0.45, 0.1, 0.9] }, legR: { upper: [0, -1, 0], lower: [0, -1, 0], end: [-0.45, 0.1, 0.9] },
    }, feet);
    const set = (out: number): Grip => ({ at: [0.055, top - 0.02, wall - 0.055 - out], stick: [0.05, 0.2, -1], knuckles: [-0.35, 0.93, 0.15], bend: [0.85, -0.4, -0.2], curl: 0.7 });
    const cling = (s: number, y: number): Grip => ({ at: [0.31 * s, y, wall - 0.03], stick: [-0.95 * s, 0.1, -0.1], knuckles: [-0.1 * s, 0.98, 0.2], bend: [0.75 * s, -0.6, -0.3], curl: 0.5 });
    const belt = (s: number): Grip => ({ at: [0.25 * s, H + 0.02, -0.12], stick: [0, 0.3, 0.95], knuckles: [0, -0.95, 0.3], bend: [0.6 * s, -0.1, -0.8], curl: 0.8 });
    // the hammer's head is 0.2 m up the handle and strikes the way the knuckles face
    const HEAD = 0.2, dir: V3 = unit([0.72, 0.62, 0.05]);
    const hit = (out: number): Grip => ({ at: add([-0.005, top, wall - 0.075 - out], dir, -HEAD), stick: dir, knuckles: [0, -0.05, 1], bend: [-0.85, -0.45, -0.2], curl: 0.95 });
    const cock = (k = 1): Grip => ({ at: [-0.3, top - 0.05 + 0.03 * k, -0.02 - 0.14 * k], stick: unit([0.3, 0.72, -0.62]), knuckles: unit([-0.1, 0.62, 0.75]), bend: [-0.9, -0.3, -0.3], curl: 0.95 });
    const look: V3 = [-0.42, 0.02, 0];
    const go = (lean: number, turn: number, L: Grip, R: Grip, h: V3 = look): BodyPose => rig.hold(body(lean, turn, h), { L, R });
    const D = P.depth;
    clip('pitonDrive', [
      [0, go(0.02, 0, cling(1, H + 0.72), cling(-1, H + 0.72))], [0.26, go(0, 0.12, belt(1), cling(-1, H + 0.74), [0.1, 0.45, 0])], [0.52, go(0, 0.05, set(D), cling(-1, H + 0.74))],
      [0.78, go(0, -0.12, set(D), belt(-1), [-0.2, -0.2, 0])], [1.02, go(-0.02, -0.16, set(D), cock())],
      [P.hit1, go(0.03, 0.04, set(D), hit(D))], [P.hit1 + 0.08, go(0.02, 0.02, set(D), hit(D + 0.03))], [P.hit1 + 0.26, go(-0.03, -0.16, set(D * 0.66), cock())],
      [P.hit2, go(0.04, 0.05, set(D * 0.66), hit(D * 0.66))], [P.hit2 + 0.08, go(0.02, 0.02, set(D * 0.5), hit(D * 0.33 + 0.03))], [P.hit2 + 0.26, go(-0.04, -0.2, { ...set(0.07), at: [0.2, top - 0.12, wall - 0.05] }, cock(1.2))],
      [P.hit3, go(0.05, 0.06, cling(1, top - 0.14), hit(D * 0.33))], [P.hit3 + 0.12, go(0.02, 0.02, cling(1, top - 0.14), hit(0.04))],
      [P.hit3 + 0.42, go(0, -0.08, { ...set(0.02), at: [0.03, top - 0.06, wall - 0.08] }, belt(-1), [-0.3, 0.1, 0])], [P.hit3 + 0.6, go(-0.03, 0, { ...set(0.02), at: [0.03, top - 0.1, wall - 0.1] }, cling(-1, H + 0.7))],
      [ACT_CUES.pitonDrive.length, go(0.02, 0, cling(1, H + 0.72), cling(-1, H + 0.72))],
    ]);
  }

  // ================================================================ resting in the harness below a piton: sitting back, feet on the rock
  {
    const legs = { legL: { upper: [0.26, 0.05, 1], lower: [-0.05, -0.55, 0.8], end: [0.12, 0.75, 0.6] } as Limb, legR: { upper: [-0.26, -0.12, 1], lower: [0.05, -0.62, 0.75], end: [-0.12, 0.75, 0.6] } as Limb };
    const rope = (dy = 0): Grip => ({ at: [-0.02, H + 0.44 + dy, 0.24], stick: [0, 0.94, 0.34], knuckles: [0.55, -0.1, 0.8], bend: [-0.7, -0.7, -0.1], curl: 0.95 });
    const thigh: Grip = flat('L', { at: [0.17, H + 0.1, 0.28], palm: [-0.1, -1, 0.05], fingers: [-0.35, -0.05, 0.93], bend: [0.75, -0.2, -0.6], curl: 0.15 });
    const dangle: Grip = { at: [0.3, H - 0.12, 0.02], stick: [-0.2, 0.2, 0.95], knuckles: [0.05, -1, 0.1], bend: [0.4, 0, -0.9], curl: 0.2 };
    const brow: Grip = { at: [0.07, H + 0.76, 0.17], stick: [-0.25, 0.93, 0.1], knuckles: [-0.95, -0.2, 0.05], bend: [0.8, -0.5, 0.2], curl: 0.35 };
    const seat = (dx: number, spine: V3, head: V3, L: Grip, r = 0): BodyPose => pose({ hips: { pitch: -0.34, x: dx, roll: dx * 0.8 }, spine, head, ...legs }, L, rope(r));
    clip('hang', [
      [0, seat(0, [0.2, 0.04, 0], [0.06, 0.1, 0], thigh)], [1.8, seat(0.01, [0.17, 0.02, 0], [0.02, 0.25, 0], thigh)], [2.9, seat(0.015, [0.16, 0.14, 0], [-0.05, 0.6, 0.04], thigh)], [4.4, seat(0.01, [0.17, 0.14, 0], [-0.02, 0.66, 0.02], thigh)],
      [5.3, seat(0, [0.2, 0, 0], [0.1, 0.1, 0], dangle)], [5.7, seat(-0.005, [0.2, 0.02, 0.02], [0.12, 0.15, 0], { ...dangle, at: [0.33, H - 0.1, 0.05] })], [6.0, seat(0, [0.2, 0, 0], [0.12, 0.15, 0], dangle)],
      [6.3, seat(-0.005, [0.2, 0.02, 0.02], [0.1, 0.12, 0], { ...dangle, at: [0.33, H - 0.1, 0.05] })], [7.1, seat(-0.01, [0.2, -0.03, 0], [0.12, 0, 0], brow)], [7.6, seat(-0.01, [0.2, -0.03, 0], [0.08, -0.05, 0.05], { ...brow, at: [0.13, H + 0.75, 0.15] })],
      [8.6, seat(-0.012, [0.17, -0.08, 0], [-0.1, -0.45, 0], thigh, 0.01)], [10.2, seat(-0.01, [0.18, -0.06, 0], [-0.12, -0.5, -0.02], thigh, 0.01)], [11.6, seat(0, [0.2, 0.04, 0], [0.06, 0.1, 0], thigh)],
    ], true);
  }

  // ================================================================ under the paraglider: seated in the harness, a toggle in each hand
  {
    /** a hand on its toggle, pulled down by `d` metres from beside the ear */
    const toggle = (s: 1 | -1, d: number, fwd = 0): Grip => ({ at: [(S[0] + 0.15 + 0.03 * d) * s, S[1] + 0.33 - d, 0.13 + fwd + 0.05 * d], stick: [-0.96 * s, 0.05, 0.1], knuckles: [0.1 * s, 0.75 - 1.5 * d, 0.62], bend: [0.75 * s, -0.6, -0.4], curl: 0.95 });
    const legs = (thigh: number, shin: number, d = 0.06): Pick<BodyPose, 'legL' | 'legR'> => ({
      legL: { upper: [0.12, thigh + d, 1], lower: [0.0, -1, shin + d], end: [0.08, -0.3, 0.95] }, legR: { upper: [-0.12, thigh - d, 1], lower: [0.0, -1, shin - d], end: [-0.08, -0.3, 0.95] },
    });
    const sit = (hips: Hips, spine: V3, head: V3, l: Pick<BodyPose, 'legL' | 'legR'>, dl: number, dr: number, fwd = 0): BodyPose => pose({ hips: { dy: 0, ...hips }, spine, head, ...l }, toggle(1, dl, fwd), toggle(-1, dr, fwd));
    clip('glide', [[0, sit({ pitch: -0.3 }, [0.2, 0, 0], [0.12, 0, 0], legs(-0.05, 0.25), 0.05, 0.05)], [1.7, sit({ pitch: -0.32 }, [0.22, 0.05, 0], [0.16, 0.16, 0], legs(-0.03, 0.32, -0.05), 0.08, 0.04)],
      [3.4, sit({ pitch: -0.3 }, [0.2, 0, 0], [0.2, 0, 0], legs(-0.05, 0.22, 0.02), 0.04, 0.07)], [5.0, sit({ pitch: -0.31 }, [0.2, -0.05, 0], [0.14, -0.2, 0], legs(-0.05, 0.3, 0.08), 0.05, 0.08)], [6.6, sit({ pitch: -0.3 }, [0.2, 0, 0], [0.12, 0, 0], legs(-0.05, 0.25), 0.05, 0.05)]], true);
    // speed: lying back with the legs stretched out in front, hands high
    clip('glideDive', [[0, sit({ pitch: -0.62 }, [0.34, 0, 0], [0.3, 0, 0], legs(0.12, 1.6, 0.04), -0.04, -0.04)], [0.8, sit({ pitch: -0.63 }, [0.36, 0.02, 0], [0.32, 0.03, 0], legs(0.14, 1.7, -0.03), -0.03, -0.05)], [1.6, sit({ pitch: -0.62 }, [0.34, 0, 0], [0.3, 0, 0], legs(0.12, 1.6, 0.04), -0.04, -0.04)]], true);
    // braking: both toggles down to the hips, body upright, legs reaching down
    clip('glideBrake', [[0, sit({ pitch: -0.12 }, [0.1, 0, 0], [0.2, 0, 0], legs(-0.55, 0.12, 0.08), 0.5, 0.5)], [1.0, sit({ pitch: -0.13 }, [0.12, 0, 0], [0.22, 0, 0], legs(-0.6, 0.15, 0.05), 0.52, 0.52)], [2.0, sit({ pitch: -0.12 }, [0.1, 0, 0], [0.2, 0, 0], legs(-0.55, 0.12, 0.08), 0.5, 0.5)]], true);
    // coming in to land: standing up out of the seat, one foot ahead, ready to run
    const land = (a: number): Pick<BodyPose, 'legL' | 'legR'> => ({ legL: { upper: [0.08, -1, 0.5 + 0.1 * a], lower: [0.02, -1, -0.05 + 0.1 * a], end: [0.05, -0.15, 1] }, legR: { upper: [-0.08, -1, 0.05 - 0.1 * a], lower: [-0.02, -1, -0.5], end: [-0.05, -0.6, 0.8] } });
    clip('glideLand', [[0, sit({ pitch: 0.02 }, [0.06, 0, 0], [0.28, 0, 0], land(0), 0.28, 0.28)], [0.5, sit({ pitch: 0.03 }, [0.07, 0, 0], [0.3, 0, 0], land(1), 0.32, 0.32)], [1.0, sit({ pitch: 0.02 }, [0.06, 0, 0], [0.28, 0, 0], land(0), 0.28, 0.28)]], true);
    // pulling the wing open: both arms thrown up, then the harness takes the weight and the body swings under it
    const O = ACT_CUES.glideOpen.length;
    clip('glideOpen', [[0, sit({ pitch: 0.1 }, [0.1, 0, 0], [-0.1, 0, 0], land(0), 0.42, 0.42, 0.12)], [0.2, sit({ pitch: 0.0, dy: -0.03 }, [-0.05, 0, 0], [-0.35, 0, 0], land(1), -0.08, -0.08, 0.06)],
      [0.5, sit({ pitch: -0.42, dy: 0.05 }, [0.26, 0, 0], [-0.2, 0, 0], legs(0.05, 0.9), -0.1, -0.1)], [0.85, sit({ pitch: -0.2, dy: -0.02 }, [0.16, 0, 0], [-0.1, 0, 0], legs(-0.2, -0.05), 0.02, 0.02)], [O, sit({ pitch: -0.3 }, [0.2, 0, 0], [0.12, 0, 0], legs(-0.05, 0.25), 0.05, 0.05)]]);
  }

  // ================================================================ playthings
  {
    // The bell. The rope hangs on the ringer's left (`bellPullR`: on the right). `lag`: how far the hands trail the log, as the rope's slant.
    const B = BELL, hands = (d: number, lag: number): [Grip, Grip] => {
      const y = B.knot + bellRise(d), z = B.ahead - d, up: V3 = [0, Math.cos(lag), Math.sin(lag)];
      const at = (r: number): V3 => [B.side * U, (y - r * up[1]) * U, (z - r * up[2]) * U];
      return [{ at: at(B.upper), stick: up, knuckles: [-0.35, 0, 1], bend: [0.75, -0.6, -0.3], curl: 0.88 }, { at: at(B.lower), stick: up, knuckles: [0.45, 0, 1], bend: [-0.75, -0.55, 0.55], curl: 0.88 }];
    };
    const ring = (h: Hips, l: Foot, r: Foot, spine: V3, head: V3, d: number, lag: number): BodyPose => pose({ ...rig.stance(h, l, r), spine, head }, ...hands(d, lag));
    const mid = (B.go + B.strike) / 2 + 0.03, easy = (z: number, look: number): BodyPose => ({ ...stand({ z, yaw: 0.05 }, { z: 0.06 + z, out: 0.2 }, { z: -0.08 + z * 0.4, out: 0.25 }), spine: [0.02, 0.05, 0], head: [look, 0.05, 0], armL: relaxed(1), armR: relaxed(-1) });
    const keys: [number, BodyPose][] = [
      [0, { ...stand(), spine: [0.02, 0, 0], head: [-0.1, 0.1, 0], armL: relaxed(1), armR: relaxed(-1) }],
      [B.grab, ring({ dy: -0.01, z: 0.02, yaw: 0.42 }, { z: 0.08, out: 0.2 }, { z: -0.1, out: 0.3 }, [0.06, 0.38, 0], [-0.14, -0.55, 0], 0, 0.12)],
      [0.7, ring({ dy: -0.045, z: -0.09, yaw: 0.48, pitch: -0.04 }, { z: 0.12, out: 0.2 }, { z: -0.24, y: 0.05, out: 0.45 }, [-0.02, 0.4, 0], [-0.04, -0.62, 0], bellLogAt(0.7), 0.45)],
      [B.back, ring({ dy: -0.1, z: -0.22, yaw: 0.52, pitch: -0.1 }, { z: 0.14, out: 0.15 }, { z: -0.36, out: 0.55 }, [-0.1, 0.42, 0], [0.04, -0.68, 0], B.drawn, 0.75)],
      [B.go, ring({ dy: -0.115, z: -0.23, yaw: 0.52, pitch: -0.1 }, { z: 0.14, heel: 0.1, out: 0.15 }, { z: -0.36, out: 0.55 }, [-0.1, 0.42, 0], [0.04, -0.68, 0], B.drawn, 0.76)],
      [mid, ring({ dy: -0.08, z: 0.06, yaw: 0.42, pitch: 0.06 }, { z: 0.34, y: 0.09, out: 0.12 }, { z: -0.34, heel: 0.25, out: 0.4 }, [0.1, 0.36, 0], [-0.12, -0.52, 0], bellLogAt(mid), 0.7)],
      [B.strike, ring({ dy: -0.12, z: 0.26, yaw: 0.3, pitch: 0.12 }, { z: 0.5, out: 0.12 }, { z: -0.32, heel: 0.6, out: 0.3 }, [0.2, 0.28, 0], [-0.26, -0.42, 0], -B.reach, 0.5)],
      [B.strike + 0.22, pose({ ...rig.stance({ dy: -0.12, z: 0.27, yaw: 0.2, pitch: 0.1 }, { z: 0.5, out: 0.12 }, { z: -0.32, heel: 0.6, out: 0.3 }), spine: [0.16, 0.18, 0], head: [-0.3, -0.25, 0],
        armL: { upper: [0.35, -0.5, 0.8], lower: [0.1, -0.2, 1], end: [0, -0.1, 1], grip: 0.15 }, armR: { upper: [-0.1, -0.65, 0.75], lower: [0.15, -0.35, 1], end: [0.1, -0.3, 1], grip: 0.15 } })],
      [2.3, { ...rig.stance({ dy: -0.05, z: 0.2, pitch: 0.04 }, { z: 0.34, y: 0.04, out: 0.15 }, { z: -0.2, heel: 0.2, out: 0.3 }), spine: [0.05, 0, 0], head: [-0.24, 0.02, 0], armL: relaxed(1), armR: relaxed(-1) }],
      [2.75, easy(0.05, -0.24)], [B.length, easy(0, -0.16)],
    ];
    clip('bellPullL', keys);
    clip('bellPullR', keys.map(([t, p]) => [t, mirrorPose(p)]));

    // Standing at something with both hands up in front (the drums, the crank of a well): the hands themselves are led by the code.
    const front = (dy: number, lean: number, nod: number, y: number, z: number, curl: number): BodyPose => {
      const arm = (s: number): Limb => ({ upper: [0.3 * s, -0.8, 0.35], lower: [-0.05 * s, 0.1, 1], end: [-0.05 * s, -0.1, 1], palm: [0, -1, 0], grip: curl });
      return rig.reach({ ...rig.stance({ dy, pitch: lean * 0.4 }, { x: 0.05, z: 0.04, out: 0.3 }, { x: -0.05, z: -0.06, out: 0.3 }), spine: [lean, 0, 0], head: [nod, 0, 0], armL: arm(1), armR: arm(-1) },
        { armL: { at: [0.2, y, z], bend: [0.8, -0.6, -0.2] }, armR: { at: [-0.2, y, z], bend: [-0.8, -0.6, -0.2] } });
    };
    clip('drumming', [[0, front(-0.05, 0.22, 0.1, H + 0.14, 0.36, 0.06)], [0.25, front(-0.075, 0.26, 0.2, H + 0.12, 0.36, 0.06)], [0.5, front(-0.05, 0.22, 0.1, H + 0.14, 0.36, 0.06)]], true);
    clip('cranking', [[0, front(-0.03, 0.08, -0.12, chest + 0.12, 0.36, 0.85)], [0.75, front(-0.07, 0.12, -0.05, chest + 0.06, 0.36, 0.85)], [1.5, front(-0.03, 0.08, -0.12, chest + 0.12, 0.36, 0.85)]], true);
    // On the footplate: standing at the handles of the engine, and bent over a shovel with the knees giving; the hands are led by the code.
    clip('footplate', [[0, front(-0.03, 0.05, -0.06, chest + 0.05, 0.36, 0.86)], [1.1, front(-0.045, 0.07, -0.04, chest + 0.05, 0.36, 0.86)], [2.2, front(-0.03, 0.05, -0.06, chest + 0.05, 0.36, 0.86)]], true);
    // one shovelful each (the times are those of game/rail/shovel.ts): from the coal behind into the fire, and from the stage up onto the tender
    const dig = (dy: number, lean: number, nod: number): BodyPose => front(dy, lean, nod, H + 0.1, 0.38, 0.88);
    const rest = dig(-0.08, 0.28, 0.06);
    clip('shovel', [[0, rest], [0.6, dig(-0.1, 0.36, 0.04)], [0.92, dig(-0.2, 0.62, -0.22)], [1.2, dig(-0.1, 0.32, 0.02)], [1.7, dig(-0.12, 0.38, 0)], [2.02, dig(-0.26, 0.74, -0.34)], [2.22, dig(-0.26, 0.74, -0.34)], [2.75, rest]]);
    clip('shovelUp', [[0, rest], [0.45, dig(-0.14, 0.46, -0.05)], [0.8, dig(-0.24, 0.72, -0.3)], [1.15, dig(-0.12, 0.34, 0)], [1.7, dig(-0.05, 0.14, -0.1)], [2.0, dig(0, 0.02, -0.3)], [2.2, dig(0, 0.02, -0.3)], [2.75, rest]]);
    // Bent low over a billiard cue, the left foot forward, the head up to look along it; the hands are laid on the cue by the code.
    const low = (dy: number): BodyPose => rig.reach({ ...rig.stance({ dy: -0.1 + dy, z: -0.1, pitch: 0.62, yaw: -0.25 }, { x: 0.06, z: 0.3, out: 0.1 }, { x: -0.1, z: -0.26, out: 0.75 }), spine: [0.5, 0.12, 0], head: [-0.92, 0.12, 0],
      armL: { upper: [0.2, -0.5, 0.8], lower: [-0.1, -0.2, 1], end: [0, -0.1, 1], palm: [0, -1, 0], grip: 0.12 }, armR: { upper: [-0.4, 0.2, -0.8], lower: [0.05, -1, 0.1], end: [0, -1, 0.1], grip: 0.8 } },
      { armL: { at: [0.02, H - 0.02, 0.95], bend: [0.8, -0.6, -0.2] }, armR: { at: [-0.16, H + 0.02, 0.06], bend: [-0.5, 0.9, -0.5] } });
    clip('cueAim', [[0, low(0)], [1.6, low(-0.006)], [3.2, low(0)]], true);
    // At the football table: both hands on the grips, watching the ball.
    clip('rodsHold', [[0, front(-0.05, 0.26, 0.2, H - 0.02, 0.4, 0.8)], [0.9, front(-0.062, 0.27, 0.22, H - 0.02, 0.4, 0.8)], [1.8, front(-0.05, 0.26, 0.2, H - 0.02, 0.4, 0.8)]], true);
    // At the dart line: the right foot and shoulder forward, the arm up beside the eye.
    const oche = (lean: number): BodyPose => pose({ ...rig.stance({ yaw: 0.5, pitch: 0.04 + lean, z: 0.03 }, { x: 0.07, z: -0.2, out: 0.7 }, { x: -0.02, z: 0.14, out: 0.15 }), spine: [0.05 + lean, 0.12, 0], head: [0, -0.5, 0], armL: relaxed(1) }, undefined,
      { at: [-0.12, S[1] + 0.12, 0.3], stick: [0.3, 1, 0], knuckles: [0.6, 0.6, 0.5], bend: [-0.5, -0.8, 0.5], curl: 0.6 });
    clip('dartAim', [[0, oche(0)], [1.4, oche(0.012)], [2.8, oche(0)]], true);
    // One hand up at a short rope or a hanging chime, the other at rest.
    const high = (sway: number, look: number): BodyPose => pose({ ...stand({ x: sway * 0.02 }), spine: [0.0, 0.08 + sway * 0.05, 0], head: [look, 0.05, 0], armL: relaxed(1) }, undefined,
      { at: [-0.06, S[1] + 0.14, 0.4], stick: [0, 1, 0.05], knuckles: [0.3, 0.15, 1], bend: [-0.7, -0.7, 0], curl: 0.86 });
    const brush = (x: number, look: number): BodyPose => pose({ ...stand({ x: x * 0.05 }), spine: [0.02, x * 0.25, 0], head: [look, x * 0.2, 0], armL: relaxed(1) }, undefined,
      flat('R', { at: [x * 0.22 - 0.03, S[1] + 0.2, 0.38], fingers: [0.1, 1, 0.3], palm: [0.75, -0.1, 0.65], bend: [-0.75, -0.65, 0], curl: 0.12 }));
    clip('brush', [[0, { ...stand(), armL: relaxed(1), armR: relaxed(-1) }], [0.28, brush(-1, -0.24)], [0.55, brush(0, -0.26)], [0.85, brush(1, -0.24)], [1.35, { ...stand(), head: [-0.14, 0, 0], armL: relaxed(1), armR: relaxed(-1) }]]);
    clip('ropeRing', [[0, { ...stand(), armL: relaxed(1), armR: relaxed(-1) }], [0.3, high(0, -0.22)], [0.5, high(1, -0.24)], [0.8, high(-1, -0.24)], [1.1, high(0, -0.24)], [1.3, high(0, -0.2)], [1.75, { ...stand(), head: [-0.12, 0, 0], armL: relaxed(1), armR: relaxed(-1) }]]);
  }
  return out;
}

/**
 * The moments that matter in these clips, in seconds from their start, and how long each one is.
 * peel: when each strip starts to come down (it takes `pull` seconds). bite: the teeth close. crack: the two knocks on the
 * ground and the moment the halves come apart. drink: rim on the lips, tipped right up, lowered, the breath out.
 * fishCast: the line flies. fishShow: the left hand takes the line. pitonDrive: hammer blows (and, in metres, how high
 * above the feet along the rock the piton goes, and how far it stands out before the first blow).
 */
export const ACT_CUES = {
  peel: { hand: 'handL', length: 2.5, pull: 0.3, at: { pull1: 0.7, pull2: 1.25, pull3: 1.8 } },
  bite: { hand: 'handL', length: 1.6, at: { bite: 0.54, chew1: 1.0, chew2: 1.3 } },
  nibble: { hand: 'handR', length: 3.1, at: { bite1: 0.5, bite2: 2.0 } },
  crack: { hand: 'handR', length: 3.2, at: { hit1: 1.0, hit2: 1.5, split: 1.95 } },
  drink: { hand: 'handL', length: 3.2, at: { lips: 0.58, tipped: 1.7, lowered: 2.35, breath: 2.6 } },
  sip: { hand: 'handL', length: 5.8, at: { lips: 0.7, done: 2.2, lips2: 3.4, done2: 4.8 } },
  toss: { hand: 'handR', length: 0.95, at: { release: 0.46 } },
  fishCast: { hand: 'handR', length: 1.7, at: { release: 0.82 } },
  fishStrike: { hand: 'handR', length: 0.45, at: { hook: 0.16 } },
  fishShow: { hand: 'handR', length: 6.2, at: { grab: 0.72 } },
  fishKeep: { hand: 'handR', length: 1.35, at: { release: 0.6 } },
  fishFree: { hand: 'handR', length: 1.6, at: { release: 0.72 } },
  fishMiss: { hand: 'handR', length: 1.7, at: { drop: 0.6 } },
  roastTurn: { hand: 'handR', length: 1.0, at: { turn: 0.26 } },
  pitonDrive: { hand: 'handR', length: 2.75, at: { hit1: 1.14, hit2: 1.54, hit3: 1.95, height: 1.72, depth: 0.075 } },
  glideOpen: { hand: 'handR', length: 1.2, at: { full: 0.55 } },
} as const;
