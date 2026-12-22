import * as THREE from 'three';
import { mirrorPose, type BodyPose, type Key, type Limb, type PoseRig, type V3 } from './poses';

/**
 * Standing about and moving through water: the idle stance with the things people do when nothing happens,
 * the front crawl, the flutter kick under water, treading water, and arms and legs groping for a hold in a long fall.
 */

const TAU = Math.PI * 2;
const wave = (u: number) => Math.sin(TAU * u);
/** A closed curve through directions or points, at `u` turns (Catmull-Rom); the points are [when 0..1, value]. */
export function ring(points: [number, V3][], u: number): V3 {
  const n = points.length, t = ((u % 1) + 1) % 1;
  let i = 0; while (i < n - 1 && points[i + 1][0] <= t) i++;
  if (t < points[0][0]) i = n - 1;
  const p = (k: number) => points[((k % n) + n) % n][1], t0 = points[i][0], t1 = points[(i + 1) % n][0];
  const span = (t1 - t0 + 1) % 1 || 1, k = ((t - t0 + 1) % 1) / span, a = p(i - 1), b = p(i), c = p(i + 1), d = p(i + 2);
  return [0, 1, 2].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * k + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * k * k + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * k ** 3)) as V3;
}
/** A looping clip worked out from a function of the cycle, 0..1. */
export function cycle(rig: PoseRig, name: string, seconds: number, pose: (u: number) => BodyPose, n = 24): THREE.AnimationClip {
  const keys: Key[] = [];
  for (let i = 0; i <= n; i++) keys.push({ t: (seconds * i) / n, pose: pose((i % n) / n) });
  return rig.clip(name, keys, { flow: true });
}

/** Little things to do while standing around; `bare` ones need a head without a hat. */
export const FIDGETS: { clip: string; bare?: boolean }[] = [{ clip: 'idleShade', bare: true }, { clip: 'idleStretch', bare: true }, { clip: 'idleHips' }, { clip: 'idleShake' }, { clip: 'idleFoot' }];

const arm = (s: number, o = 0.14, fwd = 0.18, up = 0): Limb => ({ upper: [o * s, -1, 0.0 + up], lower: [0.07 * s, -1, fwd + up], end: [-0.05 * s, -1, fwd + 0.1 + up], grip: 0.3 });
/** Standing at ease; `side` 1: the weight on the left leg, -1: on the right; `breath` 0..1 */
export const standing = (rig: PoseRig, side: number, breath: number, head: V3 = [0, 0, 0], turn = 0): BodyPose => {
  const free = { x: -0.012 * side, z: 0.045, out: 0.42 }, firm = { z: -0.03, out: 0.16 }, w = Math.abs(side);
  const l = side > 0 ? firm : { x: free.x * w, z: 0.045 * w - 0.03 * (1 - w), out: 0.16 + 0.26 * w }, r = side > 0 ? { x: free.x * w, z: 0.045 * w - 0.03 * (1 - w), out: 0.16 + 0.26 * w } : firm;
  return {
    ...rig.stance({ x: 0.034 * side, dy: -0.012 - 0.004 * w, roll: 0.055 * side, yaw: -0.05 * side + turn * 0.3 }, l, r),
    spine: [0.03 - 0.035 * breath, 0.05 * side + turn, -0.075 * side], head: [0.01 + 0.03 * breath + head[0], head[1], head[2] + 0.03 * side],
    armL: arm(1, 0.13 + 0.025 * breath + 0.02 * side, 0.2, 0.01 * side), armR: arm(-1, 0.13 + 0.025 * breath - 0.02 * side, 0.18, -0.01 * side),
  };
};

export function buildMoveClips(rig: PoseRig): THREE.AnimationClip[] {
  const out: THREE.AnimationClip[] = [], H = rig.pelvisHeight;

  // ---- standing at ease: the weight goes from one leg to the other, slow breathing, a glance around now and then
  const stand = (side: number, breath: number, head?: V3, turn?: number): BodyPose => standing(rig, side, breath, head, turn);
  const B = 1.7;
  out.push(rig.clip('idle', ([[-1, 0], [-1, 1], [-1, 0, [0.02, 0.28, 0], 0.05], [-1, 1, [0.0, 0.3, 0], 0.06], [-1, 0], [1, 0.7], [1, 0], [1, 1, [0.03, -0.24, 0], -0.05], [1, 0, [0.02, -0.26, 0], -0.05], [1, 1], [-1, 0]] as [number, number, V3?, number?][])
    .map(([s, b, h, t], i) => ({ t: i * B, pose: stand(s, b, h, t) }))));

  const once = (name: string, steps: [number, BodyPose][]) => out.push(rig.clip(name, steps.map(([t, pose]) => ({ t, pose })), { loop: false }));
  const base = stand(-1, 0);
  // looking out to sea, a hand over the eyes
  const shade = (yaw: number, lean = 0): BodyPose => {
    const p: BodyPose = { ...stand(1, 0.4, [0.02 + lean, yaw * 0.8, 0], yaw * 0.5), armR: { upper: [0, -1, 0], lower: [0, 1, 0], end: [0.88, 0.12, 0.42], palm: [0.1, -1, 0.1], grip: 0.06 } };
    // (the hand goes with the head)
    const w = rig.onHead(p, [-0.105, 0.118, 0.098]), tip = rig.onHead(p, [0.0, 0.135, 0.145]);
    p.armR!.end = [tip[0] - w[0], tip[1] - w[1], tip[2] - w[2]];
    return rig.reach(p, { armR: { at: w, bend: [-0.85, -0.35, 0.35] } });
  };
  once('idleShade', [[0, base], [0.7, shade(0.1)], [1.5, shade(0.45, 0.04)], [2.2, shade(0.5, 0.05)], [3.2, shade(-0.45, 0.04)], [3.9, shade(-0.5, 0.05)], [4.7, base]]);
  // a good stretch, up on the toes, then over to both sides
  const reachUp = (side: number, up: number): BodyPose => ({
    ...rig.stance({ x: -0.03 * side, dy: 0.055 * up, roll: 0.03 * side, z: 0.01 }, { heel: 0.42 * up, out: 0.12 }, { heel: 0.42 * up, out: 0.12 }), spine: [-0.16, 0, 0.3 * side], head: [-0.22, 0, 0.12 * side],
    armL: { upper: [0.2 - 0.2 * side, 1, -0.06], lower: [-0.3 - 0.3 * side, 1, 0.02], end: [-0.35 - 0.3 * side, 0.9, 0.1], palm: [0, 1, 0.3], grip: 0.25 },
    armR: { upper: [-0.2 - 0.2 * side, 1, -0.06], lower: [0.3 - 0.3 * side, 1, 0.02], end: [0.35 - 0.3 * side, 0.9, 0.1], palm: [0, 1, 0.3], grip: 0.25 },
  });
  const front: BodyPose = { ...stand(0, 0.5, [0.12, 0, 0]), armL: { upper: [0.18, -0.35, 1], lower: [-0.42, 0.3, 1], grip: 0.3 }, armR: { upper: [-0.18, -0.35, 1], lower: [0.42, 0.3, 1], grip: 0.3 } };
  const wide: BodyPose = { ...stand(0, 1), armL: { upper: [1, -0.1, -0.15], lower: [0.95, -0.35, 0.1], grip: 0.1 }, armR: { upper: [-1, -0.1, -0.15], lower: [-0.95, -0.35, 0.1], grip: 0.1 } };
  once('idleStretch', [[0, base], [0.6, front], [1.2, reachUp(0, 0.4)], [1.9, reachUp(0, 1)], [2.6, reachUp(0, 0.1)], [3.3, reachUp(1, 0)], [4.2, reachUp(-1, 0)], [4.8, reachUp(0, 0)], [5.4, wide], [6.1, base]]);
  // hands on the hips, taking in the view
  const akimbo = (side: number, yaw: number, breath = 0): BodyPose => {
    const p = stand(side, breath, [-0.04, yaw, 0], yaw * 0.25), hx = p.hips!.x ?? 0;
    const hand = (s: number): Limb => ({ upper: [0, -1, 0], lower: [0, -1, 0], end: [-0.42 * s, -0.5, 0.62], palm: [-0.9 * s, 0, -0.35], grip: 0.3 });
    return rig.reach({ ...p, spine: [p.spine![0] - 0.05, p.spine![1], p.spine![2]], armL: hand(1), armR: hand(-1) },
      { armL: { at: [hx + 0.185, H + 0.085, -0.035], bend: [1, 0.05, -0.55] }, armR: { at: [hx - 0.185, H + 0.085, -0.035], bend: [-1, 0.05, -0.55] } });
  };
  once('idleHips', [[0, base], [0.7, akimbo(-1, 0, 0.3)], [1.7, akimbo(-1, 0.5, 1)], [2.6, akimbo(-1, 0.52, 0)], [3.6, akimbo(1, -0.35, 1)], [4.6, akimbo(1, -0.4, 0)], [5.4, base]]);
  // loosening up: shoulders, neck and wrists
  const loose = (s: number, neck: V3, spread: number, flick: number): BodyPose => ({
    ...stand(s * 0.5, 0.5), spine: [0.02, 0.1 * s, 0.03 * s], head: neck,
    armL: { upper: [0.22 + spread, -1, -0.02], lower: [0.18, -0.85, 0.5], end: [0.18 + 0.3 * flick, -0.9, 0.45 + 0.6 * flick], grip: 0.12 }, armR: { upper: [-0.22 - spread, -1, -0.02], lower: [-0.18, -0.85, 0.5], end: [-0.18 - 0.3 * flick, -0.9, 0.45 - 0.6 * flick], grip: 0.12 },
  });
  const shake: [number, BodyPose][] = [];
  for (let i = 0; i < 9; i++) shake.push([0.55 + i * 0.11, loose(i % 2 ? 0.4 : -0.4, [0.05, 0, 0], 0.06 * (i % 2), i % 2 ? 1 : -1)]);
  once('idleShake', [[0, base], ...shake, [2.1, loose(0, [0.18, 0, 0.32], 0, 0)], [2.8, loose(0, [0.34, 0, 0], 0, 0)], [3.5, loose(0, [0.16, 0, -0.32], 0, 0)], [4.3, base]]);
  // drawing in the sand with the toes
  const toes = (x: number, z: number, y = 0.02): BodyPose => ({
    ...rig.stance({ x: 0.05, dy: -0.02, roll: 0.05, yaw: -0.05 }, { z: -0.02, out: 0.2 }, { x, z, y, out: 0.1, heel: 0.35 }), spine: [0.09, 0.04, -0.07], head: [0.36, -0.12, 0.02],
    armL: arm(1, 0.17, 0.1, -0.05), armR: arm(-1, 0.2, 0.16, -0.12),
  });
  once('idleFoot', [[0, base], [0.6, toes(0.02, 0.2)], [1.1, toes(-0.1, 0.24)], [1.6, toes(-0.08, 0.1)], [2.0, toes(0.04, 0.12)], [2.4, toes(0.02, 0.24)], [2.9, toes(-0.1, 0.22, 0.05)], [3.6, base]]);

  // ---- the front crawl. The body lies along +Z just under the surface; one turn of the clip is two full strokes, with a breath in the first
  const stroke: [number, Limb][] = [
    [0.0, { upper: [0.1, 0.06, 1], lower: [-0.06, -0.08, 1], end: [-0.05, -0.22, 1] }],            // in, ahead of the shoulder
    [0.14, { upper: [0.14, -0.08, 1], lower: [0.0, -0.3, 1], end: [0, -0.5, 0.9] }],               // reaching
    [0.28, { upper: [0.42, -0.35, 0.85], lower: [-0.1, -0.95, 0.35], end: [-0.05, -1, 0.1] }],     // the elbow stays high, the forearm takes hold
    [0.42, { upper: [0.45, -0.85, 0.1], lower: [-0.45, -0.85, -0.1], end: [-0.2, -1, -0.15] }],    // under the chest
    [0.55, { upper: [0.28, -0.45, -0.85], lower: [-0.05, -0.55, -0.85], end: [0, -0.7, -0.7] }],   // and back to the thigh
    [0.66, { upper: [0.42, 0.42, -0.8], lower: [0.18, -0.35, -0.8], end: [0.1, -0.5, -0.85] }],    // out, elbow first
    [0.78, { upper: [0.75, 0.75, -0.05], lower: [0.3, -0.75, 0.45], end: [0.15, -0.9, 0.4] }],     // over the water with a loose forearm
    [0.89, { upper: [0.45, 0.5, 0.75], lower: [0.05, -0.35, 0.9], end: [0, -0.5, 0.85] }],
  ];
  const paddle = (s: number, u: number): Limb => {
    const at = (k: 'upper' | 'lower' | 'end'): V3 => { const v = ring(stroke.map(([t, l]) => [t, l[k]!]), u); return [v[0] * s, v[1], v[2]]; };
    return { upper: at('upper'), lower: at('lower'), end: at('end'), grip: 0.12 };
  };
  const kick = (s: number, u: number, size: number): Limb => {
    const a = wave(u + (s > 0 ? 0 : 0.5)), b = wave(u + (s > 0 ? 0 : 0.5) - 0.16);
    return { upper: [0.05 * s, -0.02 + size * a, -1], lower: [0.0, 0.1 + size * 1.5 * b - size * 0.4 * a, -1], end: [-0.06 * s, 0.12 + size * 1.3 * b, -1] };
  };
  out.push(cycle(rig, 'crawl', 2.4, (u) => {
    const v = u * 2, roll = Math.cos(TAU * (v - 0.76)), breath = Math.max(0, Math.cos(TAU * (u - 0.4))) ** 3;
    return {
      hips: { y: -0.05 + 0.012 * wave(v * 2), pitch: Math.PI / 2 - 0.05, x: 0.012 * roll }, spine: [-0.1, 0.62 * roll, 0], head: [-0.34, -0.62 * roll + 0.95 * breath, 0.1 * breath],
      armL: paddle(1, v), armR: paddle(-1, v + 0.5), legL: kick(1, v * 3, 0.13), legR: kick(-1, v * 3, 0.13),
    };
  }, 72));

  // ---- under water: arms along the body, long kicks from the hips that run through the whole of it
  out.push(cycle(rig, 'flutter', 1.5, (u) => ({
    hips: { y: 0.0 + 0.015 * wave(u * 2), pitch: Math.PI / 2 - 0.02 + 0.03 * wave(u * 2 + 0.2) }, spine: [-0.06 + 0.05 * wave(u * 2 + 0.5), 0.14 * wave(u), 0], head: [-0.34 - 0.05 * wave(u * 2 + 0.5), -0.1 * wave(u), 0],
    armL: { upper: [0.24, -0.12 + 0.04 * wave(u * 2), -1], lower: [-0.02, -0.06, -1], end: [0.05, 0.03, -1], palm: [-0.2, 1, 0], grip: 0.1 },
    armR: { upper: [-0.24, -0.12 + 0.04 * wave(u * 2 + 0.3), -1], lower: [0.02, -0.06, -1], end: [-0.05, 0.03, -1], palm: [0.2, 1, 0], grip: 0.1 },
    legL: kick(1, u * 2, 0.26), legR: kick(-1, u * 2, 0.26),
  }), 36));

  // ---- treading water: the hands scull to and fro just below the surface, the legs go round one after the other
  const TY = H - 1.29;
  out.push(cycle(rig, 'tread', 2.4, (u) => {
    const v = u * 2, bob = 0.022 * wave(v * 2 + 0.1), sway = wave(u);
    const p: BodyPose = {
      hips: { y: TY + bob, pitch: 0.16, roll: 0.03 * sway, x: 0.015 * sway }, spine: [-0.02, 0.05 * wave(v), -0.03 * sway], head: [-0.12, 0.12 * wave(u + 0.2), 0],
      armL: { upper: [1, -0.4, 0.4], lower: [0, 0, 1], end: [0.55, -0.12, 0.8], palm: [-0.45 * Math.cos(TAU * v), -1, 0], grip: 0.08 }, armR: { upper: [-1, -0.4, 0.4], lower: [0, 0, 1], end: [-0.55, -0.12, 0.8], palm: [0.45 * Math.cos(TAU * v), -1, 0], grip: 0.08 },
      legL: { upper: [0, -1, 0], lower: [0, -1, 0], end: [0.25, -0.75, 0.6] }, legR: { upper: [0, -1, 0], lower: [0, -1, 0], end: [-0.25, -0.75, 0.6] },
    };
    const hand = (s: number): { at: V3; bend: V3 } => ({ at: [s * (0.42 + 0.13 * wave(v)), TY + 0.3 + 0.03 * wave(v * 2), 0.32 - 0.05 * wave(v)], bend: [0.75 * s, -0.7, -0.45] });
    const foot = (s: number, w: number): { at: V3; bend: V3 } => ({ at: [s * (0.17 + 0.1 * Math.cos(TAU * w)), TY - 0.66 + 0.1 * wave(w), 0.0 + 0.13 * Math.cos(TAU * w + 0.9)], bend: [0.5 * s, 0.15, 1] });
    return rig.reach(p, { armL: hand(1), armR: hand(-1), legL: foot(1, v), legR: foot(-1, v + 0.5) });
  }, 48));

  // ---- a long way down: arms and legs groping for something
  out.push(cycle(rig, 'flail', 0.9, (u) => {
    const turn = (s: number): Limb => { const a = TAU * (u + (s > 0 ? 0 : 0.5)); return { upper: [0.85 * s, 0.35 + 0.4 * Math.sin(a), 0.1 + 0.4 * Math.cos(a)], lower: [0.55 * s, 0.75 + 0.3 * Math.sin(a - 0.7), 0.3 + 0.5 * Math.cos(a - 0.7)], grip: 0.05 }; };
    const run = (s: number): Limb => { const a = wave(u + (s > 0 ? 0.5 : 0)); return { upper: [0.18 * s, -1, 0.28 + 0.42 * a], lower: [0.05 * s, -1, -0.5 + 0.35 * a], end: [0.1 * s, -0.75, 0.6] }; };
    return { hips: { pitch: 0.14, dy: 0 }, spine: [0.08, 0.14 * wave(u), 0], head: [0.22, -0.08 * wave(u), 0], armL: turn(1), armR: turn(-1), legL: run(1), legR: run(-1) };
  }));

  // ---- jumping: the body stretched on the way up, gathered at the top, reaching for the ground on the way down.
  // Each is one held pose with a little life in it; Animator blends them by how fast the body rises or falls.
  const held = (name: string, p: BodyPose, sway: BodyPose) => out.push(rig.clip(name, [{ t: 0, pose: p }, { t: 0.45, pose: { ...p, ...sway } }, { t: 0.9, pose: p }], { flow: true }));
  const both = (l: Limb): { armL: Limb; armR: Limb } => { const r = mirrorPose({ armL: l }).armR!; return { armL: l, armR: r }; };
  // from standing: both arms swing up, the knees come up under the body
  held('hopUp', { hips: { pitch: 0.04 }, spine: [-0.1, 0, 0], head: [-0.14, 0, 0], ...both({ upper: [0.38, 0.3, 0.85], lower: [0.12, 0.8, 0.55], end: [0.1, 0.9, 0.3], grip: 0.12 }),
    legL: { upper: [0.06, -1, -0.04], lower: [0.03, -1, -0.16], end: [0.03, -0.93, 0.32] }, legR: { upper: [-0.05, -1, 0.08], lower: [-0.03, -1, -0.22], end: [-0.03, -0.93, 0.3] } }, { spine: [-0.07, 0.03, 0] });
  held('hopTop', { hips: { pitch: 0.16 }, spine: [0.12, 0.05, 0], head: [-0.06, 0, 0], armL: { upper: [0.9, -0.12, 0.3], lower: [0.55, 0.05, 0.75], end: [0.4, -0.1, 0.8], grip: 0.08 }, armR: { upper: [-0.88, -0.22, 0.38], lower: [-0.5, -0.05, 0.8], end: [-0.35, -0.15, 0.85], grip: 0.08 },
    legL: { upper: [0.13, -0.68, 0.72], lower: [0.06, -0.88, -0.45], end: [0.05, -0.7, 0.68] }, legR: { upper: [-0.13, -0.84, 0.5], lower: [-0.06, -0.78, -0.6], end: [-0.05, -0.85, 0.45] } }, { spine: [0.14, 0.0, 0] });
  held('hopDown', { hips: { pitch: 0.1 }, spine: [0.1, 0, 0], head: [0.12, 0, 0], armL: { upper: [0.88, 0.02, 0.12], lower: [0.7, -0.05, 0.6], end: [0.6, -0.2, 0.7], grip: 0.05 }, armR: { upper: [-0.88, -0.06, 0.2], lower: [-0.66, -0.1, 0.66], end: [-0.5, -0.25, 0.75], grip: 0.05 },
    legL: { upper: [0.11, -0.95, 0.34], lower: [0.05, -1, -0.02], end: [0.06, -0.42, 0.92] }, legR: { upper: [-0.11, -0.97, 0.2], lower: [-0.05, -1, -0.12], end: [-0.06, -0.5, 0.88] } }, { spine: [0.13, 0.03, 0] });
  // out of a run: a leap over the leading knee, the other leg trailing, arms against the legs. L and R: the leg that leads
  const leap = (name: string, p: BodyPose, sway: BodyPose) => { held(name + 'L', p, sway); held(name + 'R', mirrorPose(p), mirrorPose({ ...p, ...sway })); };
  leap('leapUp', { hips: { pitch: 0.06, yaw: -0.1 }, spine: [0.02, 0.26, 0], head: [-0.08, -0.14, 0], armR: { upper: [-0.22, -0.12, 0.95], lower: [0.12, 0.6, 0.75], end: [0.12, 0.7, 0.6], grip: 0.4 }, armL: { upper: [0.42, -0.6, -0.7], lower: [0.25, -0.85, 0.2], end: [0.1, -0.9, 0.3], grip: 0.4 },
    legL: { upper: [0.07, -0.3, 0.95], lower: [0.03, -0.96, -0.24], end: [0.05, -0.55, 0.82] }, legR: { upper: [-0.05, -0.94, -0.34], lower: [-0.03, -0.86, -0.5], end: [-0.03, -0.93, -0.36] } }, { spine: [0.04, 0.22, 0] });
  leap('leapTop', { hips: { pitch: 0.1, yaw: -0.08 }, spine: [0.08, 0.16, 0], head: [-0.06, -0.08, 0], armR: { upper: [-0.6, -0.1, 0.75], lower: [-0.1, 0.12, 0.98], end: [0.0, 0.0, 1], grip: 0.2 }, armL: { upper: [0.85, -0.2, -0.42], lower: [0.72, -0.35, 0.25], end: [0.55, -0.5, 0.4], grip: 0.2 },
    legL: { upper: [0.08, -0.5, 0.86], lower: [0.04, -0.86, 0.3], end: [0.05, -0.25, 0.96] }, legR: { upper: [-0.08, -0.8, -0.58], lower: [-0.04, -0.42, -0.9], end: [-0.03, -0.55, -0.82] } }, { spine: [0.1, 0.1, 0] });
  leap('leapDown', { hips: { pitch: 0.1, yaw: -0.03 }, spine: [0.12, 0.06, 0], head: [0.02, -0.03, 0], armR: { upper: [-0.55, -0.5, 0.55], lower: [-0.15, -0.1, 0.95], end: [-0.05, -0.2, 0.95], grip: 0.2 }, armL: { upper: [0.68, -0.62, -0.32], lower: [0.5, -0.6, 0.4], end: [0.35, -0.65, 0.5], grip: 0.2 },
    legL: { upper: [0.07, -0.86, 0.5], lower: [0.04, -1, 0.06], end: [0.05, -0.2, 0.98] }, legR: { upper: [-0.08, -1, -0.12], lower: [-0.04, -0.62, -0.75], end: [-0.03, -0.8, -0.55] } }, { spine: [0.14, 0.0, 0] });
  // down again on both feet: the knees give, the arms come down with it
  const give = (dy: number, k: number): BodyPose => ({ ...rig.stance({ dy, pitch: 0.32 * k }, { z: 0.03, x: 0.02, out: 0.3 }, { z: -0.05, x: -0.02, out: 0.3 }), spine: [0.26 * k, 0, 0], head: [-0.22 * k, 0, 0], ...both({ upper: [0.45, -0.95, 0.1 + 0.35 * k], lower: [0.2, -0.8, 0.35 + 0.5 * k], end: [0.05, -0.85, 0.5], grip: 0.15 }) });
  out.push(rig.clip('landSoft', [{ t: 0, pose: give(-0.06, 0.4) }, { t: 0.11, pose: give(-0.17, 1) }, { t: 0.42, pose: stand(-1, 0) }], { loop: false }));
  return out;
}
