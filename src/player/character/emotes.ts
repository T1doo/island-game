import * as THREE from 'three';
import { cycle, standing } from './moves';
import type { BodyPose, Foot, Hips, Key, Limb, PoseRig, V3 } from './poses';

/**
 * What the player can do for the fun of it: greetings, moods, exercise and acrobatics, ways of sitting and lying about, and
 * what a body does by itself when it is wet, out of breath, cold or by a fire. Every name starts with `e_`.
 * The list the action wheel shows is in EMOTES at the end.
 */

/** Rolling sideways to the left: how long it takes and how fast the body travels (m/s) at each moment; Player moves by the same numbers the hands and feet are planted with. */
export const CARTWHEEL = { length: 1.62, speed: (t: number): number => 2.05 * THREE.MathUtils.smoothstep(t, 0.12, 0.34) * (1 - THREE.MathUtils.smoothstep(t, 1.22, 1.46)) };
/** A roll over the shoulder, out of a run or a long fall. */
export const ROLL = { length: 0.95, clip: 1.5, speed: (t: number): number => 5.4 * (1 - 0.45 * THREE.MathUtils.smoothstep(t, 0.35, 0.9)) };

export interface Hand { at: V3; bend?: V3; end: V3; palm?: V3; stick?: V3; grip?: number; point?: boolean; thumb?: boolean }
export interface Body { hips?: Hips; l?: Foot; r?: Foot; spine?: V3; head?: V3; shrug?: number; L?: Hand; R?: Hand; armL?: Limb; armR?: Limb; legL?: Limb; legR?: Limb }

const { clamp, lerp, smoothstep } = THREE.MathUtils;
/** Values along a line of [when, values], eased from one to the next without overshooting. */
function along(points: [number, number[]][], t: number): number[] {
  let i = 0; while (i < points.length - 2 && points[i + 1][0] <= t) i++;
  const [t0, a] = points[i], [t1, b] = points[i + 1], u = clamp((t - t0) / (t1 - t0), 0, 1), k = u * u * (3 - 2 * u);
  return a.map((v, q) => lerp(v, b[q], k));
}

/** Poses given by the hips, where the feet stand, how the back bends and where the hands are; what is left out stands at ease. */
export function bodyMaker(rig: PoseRig): { rest: (s: number, o?: number, fwd?: number) => Limb; body: (b: Body) => BodyPose } {
  const rest = (s: number, o = 0.17, fwd = 0.18): Limb => ({ upper: [o * s, -1, -0.02], lower: [0.07 * s, -1, fwd], end: [0.02 * s, -1, fwd + 0.1], grip: 0.3 });
  const body = (b: Body): BodyPose => {
    const feet = rig.stance(b.hips ?? {}, b.l ?? {}, b.r ?? {});
    const pose: BodyPose = { ...feet, legL: b.legL ?? feet.legL, legR: b.legR ?? feet.legR, spine: b.spine ?? [0.01, 0, 0], head: b.head ?? [0.02, 0, 0], shrug: b.shrug, armL: b.armL ?? rest(1), armR: b.armR ?? rest(-1) };
    const to: Parameters<PoseRig['reach']>[1] = {};
    const set = (key: 'armL' | 'armR', h: Hand, s: number) => {
      pose[key] = { upper: [0, -1, 0], lower: [0, -1, 0], end: h.end, palm: h.palm, stick: h.stick, grip: h.grip ?? 0.15, point: h.point, thumb: h.thumb };
      to[key] = { at: h.at, bend: h.bend ?? [0.75 * s, -0.7, -0.35] };
    };
    if (b.L) set('armL', b.L, 1);
    if (b.R) set('armR', b.R, -1);
    return rig.reach(pose, to);
  };
  return { rest, body };
}

export function buildEmoteClips(rig: PoseRig, mouthAt: V3): THREE.AnimationClip[] {
  const out: THREE.AnimationClip[] = [], H = rig.pelvisHeight;
  const sh = rig.at('upperarm_l'), SHOULDER = sh[1], hip = rig.at('thigh_l'), ANKLE = rig.at('foot_l')[1];
  const dist = (a: string, b: string) => new THREE.Vector3(...rig.at(a)).distanceTo(new THREE.Vector3(...rig.at(b)));
  const ARM = dist('upperarm_l', 'lowerarm_l') + dist('lowerarm_l', 'hand_l'), LEG = dist('thigh_l', 'calf_l') + dist('calf_l', 'foot_l'), TORSO = SHOULDER - H;
  const { rest, body } = bodyMaker(rig);
  const clip = (name: string, keys: [number, Body][], o: { flow?: boolean; loop?: boolean; hold?: number } = { flow: true }) => out.push(rig.clip(name, keys.map(([t, b]): Key => ({ t, pose: body(b) })), { loop: true, ...o }));
  const once = (name: string, keys: [number, Body][], o: { flow?: boolean; hold?: number } = {}) => clip(name, keys, { ...o, loop: false });
  /** A movement worked out moment by moment. */
  const played = (name: string, seconds: number, pose: (t: number) => BodyPose, loop = false) => {
    const n = Math.round(seconds * 30), keys: Key[] = [];
    for (let i = 0; i <= n; i++) keys.push({ t: (seconds * i) / n, pose: pose((seconds * i) / n) });
    out.push(rig.clip(name, keys, { flow: true, loop }));
  };
  const both = (f: (s: number) => Hand): { L: Hand; R: Hand } => ({ L: f(1), R: f(-1) });
  const sides = (f: (s: number) => Limb): { armL: Limb; armR: Limb } => ({ armL: f(1), armR: f(-1) });
  const onHead = (b: Body, p: V3): V3 => rig.onHead(body({ ...b, L: undefined, R: undefined }), p);

  // ------------------------------------------------------------------ greetings
  // clapping, the left hand held still and the right one doing the work
  const clap = (gap: number, k: number): Body => ({
    hips: { dy: -0.02 - 0.015 * k }, spine: [0.02, 0.05, 0], head: [-0.04 + 0.05 * k, 0.03, 0.04],
    L: { at: [0.045 + gap * 0.35, H + 0.38, 0.27], end: [-0.18, 0.75, 0.62], palm: [-1, -0.05, -0.25], grip: 0.1 }, R: { at: [-0.05 - gap, H + 0.38 + gap * 0.25, 0.275], end: [0.25, 0.7, 0.65], palm: [1, -0.05, -0.2], grip: 0.05 },
  });
  clip('e_clap', [[0, clap(0.15, 0)], [0.13, clap(0, 1)], [0.19, clap(0.01, 1)], [0.38, clap(0.16, 0)]]);
  // come here: the arm out, the hand folding in towards the chest
  const beckon = (k: number): Body => ({
    hips: { x: 0.012, roll: 0.02 }, spine: [0.02 - 0.05 * k, -0.1, 0], head: [-0.06 * k, 0.1, 0.06 * k],
    R: { at: [-0.3 + 0.1 * k, H + 0.42 + 0.15 * k, 0.4 - 0.18 * k], bend: [-0.55, -1, 0.1], end: [0.1 + 0.4 * k, 0.45 + 0.4 * k, 1 - 1.45 * k], palm: [0.15, 1 - 0.5 * k, -0.35 - 0.6 * k], grip: 0.05 + 0.35 * k }, armL: rest(1, 0.2),
  });
  clip('e_beckon', [[0, beckon(0)], [0.34, beckon(1)], [0.72, beckon(0)]]);
  // standing to attention, a hand to the brow
  const attention: Body = { l: { x: -0.045, out: 0.35 }, r: { x: 0.045, out: 0.35 }, spine: [-0.05, 0, 0], head: [-0.03, 0, 0], armL: { upper: [0.1, -1, 0], lower: [0.03, -1, 0.05], end: [0, -1, 0.05], palm: [-1, 0, 0], grip: 0.1 } };
  const brow = onHead(attention, [-0.185, 0.045, 0.04]), snap = { end: [0.62, 0.42, 0.42] as V3, palm: [0.35, -0.75, 0.3] as V3, bend: [-1, -0.25, 0.1] as V3, grip: 0 };
  once('e_salute', [[0, attention], [0.28, { ...attention, R: { at: brow, ...snap } }], [1.5, { ...attention, R: { at: brow, ...snap } }], [1.72, { ...attention, R: { at: [brow[0] - 0.1, brow[1] - 0.02, brow[2] + 0.2], ...snap } }], [2.15, attention]], { hold: 0.15 });
  // thumbs up, pushed out twice
  const thumb = (k: number, nod = 0): Body => ({
    hips: { roll: 0.03, x: 0.015 }, spine: [0.03, 0.12, 0], head: [0.02 + nod, -0.08, 0.08],
    R: { at: [-0.16 - 0.04 * k, H + 0.27 + 0.1 * k, 0.24 + 0.17 * k], bend: [-0.8, -0.75, -0.3], end: [0.18, 0.12, 1], stick: [0.1, 1, -0.08], grip: 1, thumb: true }, armL: rest(1, 0.2),
  });
  once('e_thumbs', [[0, {}], [0.35, thumb(0)], [0.55, thumb(1, 0.1)], [0.85, thumb(0.7)], [1.05, thumb(1, 0.12)], [1.9, thumb(0.95)], [2.3, {}]]);
  // a kiss blown off the hand
  const kissing: Body = { hips: { x: 0.012, roll: 0.02 }, spine: [0.03, 0, 0], head: [-0.02, 0, 0.05] };
  const lips = onHead(kissing, [mouthAt[0] - 0.035, mouthAt[1] - 0.1, mouthAt[2] + 0.055]), side: Limb = rest(1, 0.2);
  const palmful = (b: Body, k: number, x = 0): Body => ({ ...b, armL: side, R: { at: [lips[0] - 0.02 - 0.06 * k + x, lips[1] - 0.05 * k, lips[2] + 0.16 * k], bend: [-0.7, -1, 0.1], end: [0.12, 1 - 1.0 * k, 0.12 + 0.95 * k], palm: [0.05, 0.9 * k, -1 + 0.9 * k], grip: 0.05 } });
  once('e_kiss', [[0, { ...kissing, armL: side }], [0.45, palmful(kissing, 0)], [0.8, palmful({ ...kissing, spine: [0.0, 0, 0], head: [-0.08, 0, 0.05] }, 0)], [1.1, palmful({ ...kissing, spine: [0.1, 0, 0], head: [0.03, 0, 0.02] }, 1)], [1.6, palmful({ ...kissing, spine: [0.12, 0, 0], head: [0.02, 0, 0] }, 1)],
    [1.95, { ...kissing, armL: side, R: { at: [-0.42, H + 0.5, 0.36], bend: [-0.4, -1, 0], end: [-0.45, 0.35, 0.8], palm: [0.1, 0.9, 0.3], grip: 0 } }], [2.3, { ...kissing, armL: side, R: { at: [-0.45, H + 0.47, 0.32], bend: [-0.4, -1, 0], end: [-0.5, 0.3, 0.75], palm: [0.1, 0.9, 0.3], grip: 0 } }], [2.75, {}]]);
  // two fingers at the lips, a deep breath, and a whistle that carries across the island
  const blow = (k: number): Body => ({ hips: { x: 0.008 }, spine: [-0.03 - 0.05 * k, 0, 0], head: [-0.05 - 0.07 * k, 0, 0], armL: side, R: { at: [lips[0] - 0.045, lips[1] - 0.045, lips[2] + 0.035], bend: [-0.9, -0.55, 0.1], end: [0.62, 0.72, -0.12], palm: [0.25, -0.1, -1], grip: 0.75, point: true } });
  once('e_whistle', [[0, { armL: side }], [0.34, blow(0)], [0.5, blow(1)], [1.45, blow(0.8)], [1.95, { armL: side }]]);
  // up high, waiting for the other hand
  const five = (k: number, s = 0): Body => ({
    hips: { x: 0.02, roll: 0.02 }, r: { z: 0.07 * k }, l: { z: -0.06 * k, out: 0.3 }, spine: [-0.03 + 0.06 * s, -0.14 * k + 0.16 * s, 0], head: [-0.06 * k, 0.1 * k, 0],
    R: { at: [-0.27, H + 0.72 * k, 0.12 + 0.18 * k + 0.12 * s], bend: [-0.75, -0.8, 0.05], end: [0.02, 1, 0.06 + 0.25 * s], palm: [0.1, 0, 1], grip: 0 }, armL: rest(1, 0.22),
  });
  once('e_highfive', [[0, {}], [0.4, five(1)], [1.5, five(1)], [1.66, five(1, 1)], [1.95, five(1, 0.2)], [2.4, {}]]);

  // ------------------------------------------------------------------ moods
  const shrug = (k: number, tilt = 0): Body => ({ hips: { dy: -0.01 * k }, shrug: 0.26 * k, spine: [0.02 - 0.04 * k, 0, 0], head: [0.03 * k, 0.05 * tilt, 0.2 * k * tilt], ...both((s) => ({ at: [s * (0.24 + 0.16 * k), H + 0.05 + 0.18 * k, 0.12 + 0.14 * k], bend: [0.45 * s, -1, -0.5], end: [0.75 * s, 0.05, 0.65], palm: [-0.1 * s, 1, 0.12], grip: 0.05 })) });
  once('e_shrug', [[0, shrug(0)], [0.38, shrug(1, 1)], [0.95, shrug(0.92, 1)], [1.2, shrug(1, 1)], [1.75, shrug(0)]]);
  // a hand over the face, the head going from side to side
  const palmFace = (k: number, yaw: number): Body => {
    const b: Body = { hips: { dy: -0.01 }, spine: [0.02 + 0.13 * k, 0, 0], head: [0.05 + 0.34 * k, yaw, 0], armL: rest(1, 0.2) };
    const w = onHead(b, [-0.06, -0.035, 0.155]), tip = onHead(b, [0.02, 0.1, 0.135]), eyes = onHead(b, [0, 0.05, 0.02]);
    return k ? { ...b, R: { at: w, bend: [-0.7, -1, 0.15], end: [tip[0] - w[0], tip[1] - w[1], tip[2] - w[2]], palm: [eyes[0] - w[0], eyes[1] - w[1], eyes[2] - w[2]], grip: 0.12 } } : b;
  };
  once('e_facepalm', [[0, {}], [0.42, palmFace(1, 0)], [0.9, palmFace(1, 0.16)], [1.35, palmFace(1, -0.16)], [1.8, palmFace(1, 0.12)], [2.2, palmFace(1, 0)], [2.75, {}]]);
  // crying: the fists at the eyes, the shoulders going
  const cry = (k: number, u: number): Body => {
    const b: Body = { hips: { dy: -0.03 - 0.012 * k }, l: { x: -0.02, out: -0.05 }, r: { x: 0.02, out: -0.05 }, shrug: 0.08 + 0.1 * k, spine: [0.16 + 0.05 * k, 0, 0], head: [0.24 - 0.06 * k, 0.05 * u, 0.05 * u] };
    return { ...b, ...both((s) => { const w = onHead(b, [s * (0.105 + 0.008 * u * s), 0.0 + 0.012 * k, 0.175]); return { at: w, bend: [0.8 * s, -1, 0.1], end: [-0.55 * s, 0.85, -0.35], palm: [-0.35 * s, 0, -1], grip: 0.85 }; }) };
  };
  clip('e_cry', [[0, cry(0, 0)], [0.18, cry(1, 1)], [0.36, cry(0.1, 0.5)], [0.54, cry(1, -0.6)], [0.72, cry(0, -1)], [0.95, cry(0.9, 0.2)], [1.4, cry(0, 0)]]);
  // stamping a foot, fists down at the sides
  const cross = (lift: number, k: number): Body => ({
    hips: { x: 0.03, dy: -0.03 - 0.03 * k, roll: 0.03 }, l: { out: 0.25 }, r: { x: -0.02, y: 0.2 * lift, z: 0.09 * lift, out: 0.2 }, shrug: 0.12, spine: [0.12 + 0.05 * k, 0.05, 0], head: [0.04 + 0.08 * k, -0.08, 0],
    ...sides((s) => ({ upper: [0.42 * s, -1, -0.22], lower: [0.22 * s, -1, 0.22 + 0.1 * k], end: [0.1 * s, -1, 0.2], palm: [-0.2 * s, 0, -1], grip: 1 })),
  });
  clip('e_stomp', [[0, cross(0, 0.3)], [0.22, cross(1, 0)], [0.34, cross(0, 1)], [0.55, cross(0, 0.2)], [0.75, cross(1, 0)], [0.87, cross(0, 1)], [1.1, cross(0, 0.3)], [1.7, cross(0, 0.3)]]);
  // a start: one hop back, the hands flying up
  const start = (k: number, y = 0): Body => ({
    hips: { dy: y - 0.03 * k, z: -0.06 * k }, l: { y: y * 0.8, z: -0.12 * k, x: 0.02 * k, heel: y * 3 }, r: { y: y * 0.8, z: 0.03 * k, x: -0.02 * k, heel: y * 3 }, shrug: 0.2 * k, spine: [-0.14 * k, 0, 0], head: [-0.03 * k, 0, 0],
    ...both((s) => ({ at: [s * (0.24 + 0.05 * k), H + 0.05 + 0.4 * k, 0.12 + 0.17 * k], bend: [0.8 * s, -0.75, -0.2], end: [0.25 * s, 1, 0.12], palm: [-0.15 * s, 0, 1], grip: 0 })),
  });
  once('e_surprise', [[0, start(0)], [0.12, start(0.7, 0.07)], [0.27, start(1, 0)], [1.3, start(0.9)], [1.8, start(0)]]);

  // ------------------------------------------------------------------ exercise
  // from standing down to the hands and feet, the way anybody gets there; e_plankUp is the same backwards
  const plank = (low: number): BodyPose => {
    const a = Math.asin(lerp(0.3, 0.075, low)), fz = -1.02, foot = ANKLE + 0.05, y = foot + LEG * Math.sin(a), z = fz + LEG * Math.cos(a), dir: V3 = [0, -Math.sin(a), -Math.cos(a)];
    const hz = fz + (LEG + TORSO) * 0.955 + 0.02;
    return rig.reach({
      hips: { y, z, pitch: Math.PI / 2 - a }, spine: [0, 0, 0], head: [-0.32, 0, 0], legL: { upper: dir, lower: dir, end: [0, -0.92, 0.4] }, legR: { upper: dir, lower: dir, end: [0, -0.92, 0.4] },
      ...sides((s) => ({ upper: [0, -1, 0], lower: [0, -1, 0], end: [-0.12 * s, -0.03, 1], palm: [0, -1, 0], grip: 0 })),
    }, { armL: { at: [0.25, 0.055, hz], bend: [0.75, 0.3, -0.8] }, armR: { at: [-0.25, 0.055, hz], bend: [-0.75, 0.3, -0.8] } });
  };
  const squat = body({ hips: { y: 0.36, z: -0.12, pitch: 0.75 }, l: { heel: 0.5, z: -0.03 }, r: { heel: 0.5, z: -0.03 }, spine: [0.35, 0, 0], head: [-0.5, 0, 0], ...both((s) => ({ at: [0.24 * s, 0.075, 0.33], bend: [0.8 * s, 0.2, -0.6], end: [-0.1 * s, -0.1, 1], palm: [0, -1, 0], grip: 0 })) });
  const bow = body({ hips: { y: H - 0.2, z: -0.1, pitch: 0.4 }, spine: [0.35, 0, 0], head: [-0.3, 0, 0], ...sides((s) => ({ upper: [0.15 * s, -0.8, 0.6], lower: [0.05 * s, -0.8, 0.6], grip: 0.1 })) });
  const down: [number, BodyPose][] = [[0, standing(rig, 0, 0)], [0.32, bow], [0.62, squat], [0.98, plank(0)]];
  out.push(rig.clip('e_plankDown', down.map(([t, pose]) => ({ t, pose })), { loop: false, flow: true }), rig.clip('e_plankUp', down.map(([t, pose]) => ({ t: 0.98 - t, pose })).reverse(), { loop: false, flow: true }));
  out.push(cycle(rig, 'e_pushup', 1.55, (u) => plank(0.5 - 0.5 * Math.cos(Math.PI * 2 * u)), 24));
  // jumping jacks
  played('e_jacks', 0.92, (t) => {
    const u = t / 0.92, k = 0.5 - 0.5 * Math.cos(Math.PI * 2 * u), air = Math.max(0, Math.sin(Math.PI * 4 * u - 0.5)) * 0.075, bend = Math.max(0, -Math.sin(Math.PI * 4 * u - 0.5)) * 0.05, a = lerp(-1.42, 1.32, k);
    return body({
      hips: { dy: air - bend }, l: { x: 0.24 * k - 0.03, y: air, heel: air * 4, out: 0.2 }, r: { x: 0.03 - 0.24 * k, y: air, heel: air * 4, out: 0.2 }, spine: [-0.02, 0, 0], head: [-0.04, 0, 0],
      ...sides((s) => ({ upper: [Math.cos(a) * s, Math.sin(a), 0.06], lower: [Math.cos(a + 0.12) * s, Math.sin(a + 0.12), 0.14], palm: [0, -0.1, 1], grip: 0.05 })),
    });
  }, true);
  // yoga: the tree, the warrior, a fold down to the toes
  const mount: Body = { hips: { x: 0.0 }, l: { out: 0.1 }, r: { out: 0.1 }, spine: [-0.03, 0, 0], head: [0, 0, 0], ...both((s) => ({ at: [0.032 * s, H + 0.32, 0.23], bend: [s, -0.35, -0.1], end: [-0.05 * s, 1, 0.08], palm: [-s, 0, 0], grip: 0 })) };
  const tree = (sway: number): BodyPose => {
    const p = body({ hips: { x: 0.095 + sway, roll: 0.03 }, spine: [-0.04, 0, -0.04 - sway], head: [-0.03, 0, 0], ...both((s) => ({ at: [0.1 + 0.03 * s + sway * 1.5, SHOULDER + ARM * 0.95, 0.0], bend: [s, 0.0, -0.25], end: [-0.05 * s, 1, 0], palm: [-s, 0, 0], grip: 0 })) });
    return rig.reach({ ...p, legR: { ...p.legR!, end: [0.12, -1, 0.12] } }, { legR: { at: [0.045 + sway, H - 0.3, 0.03], bend: [-1, -0.05, 0.25] } });
  };
  const warrior = (k: number): BodyPose => body({
    hips: { x: 0.12, dy: -0.27 - 0.01 * k }, l: { x: 0.46, out: 1.35, knee: [1, 0.2, 0.25] }, r: { x: -0.44, out: 0.25, knee: [-0.25, 0, 1] }, spine: [-0.02, 0.05, 0.0], head: [0, 1.15, 0],
    armL: { upper: [1, 0.02, 0.02], lower: [1, 0.03, 0.05], end: [1, 0, 0.03], palm: [0, -1, 0], grip: 0 }, armR: { upper: [-1, 0.02, -0.04], lower: [-1, 0.03, 0.0], end: [-1, 0, 0], palm: [0, -1, 0], grip: 0 },
  });
  const fold = (k: number): BodyPose => body({ hips: { z: -0.13, dy: -0.03, pitch: 1.05 + 0.04 * k }, l: { out: 0.05 }, r: { out: 0.05 }, spine: [1.0, 0, 0], head: [0.35, 0, 0], ...both((s) => ({ at: [0.13 * s, 0.2, 0.09], bend: [0.4 * s, 0.2, -1], end: [0, -0.8, 0.6], palm: [0, -0.5, -0.8], grip: 0.05 })) });
  const wide = body({ l: { x: 0.2, y: 0.05 }, r: { x: -0.1 }, hips: { x: 0.0, dy: -0.06 }, ...sides((s) => ({ upper: [s, -0.3, 0.1], lower: [s, -0.1, 0.2], grip: 0.05 })) });
  const sky = body({ spine: [-0.12, 0, 0], head: [-0.2, 0, 0], ...sides((s) => ({ upper: [0.3 * s, 1, 0], lower: [0.05 * s, 1, 0.02], palm: [-s, 0, 0.2], grip: 0 })) });
  out.push(rig.clip('e_yoga', ([[0, body(mount)], [1.2, body(mount)], [2.4, tree(0)], [3.6, tree(0.008)], [4.8, tree(-0.006)], [6.2, tree(0.004)], [7.3, body(mount)], [8.0, wide], [8.8, warrior(0)], [10.4, warrior(1)], [12.2, warrior(0)], [13.0, wide], [14.0, sky], [15.4, fold(0)], [16.8, fold(1)], [18.0, fold(0)], [19.4, sky], [20.6, body(mount)]] as [number, BodyPose][]).map(([t, pose]) => ({ t, pose }))));

  // ------------------------------------------------------------------ acrobatics. Limbs are given in the body's own frame and turned with it
  const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
  const turned = (axis: THREE.Vector3, a: number) => { const q = new THREE.Quaternion().setFromAxisAngle(axis, a); return (v: V3): V3 => new THREE.Vector3(...v).applyQuaternion(q).toArray() as V3; };
  const spin = (l: Limb, f: (v: V3) => V3): Limb => ({ ...l, upper: f(l.upper), lower: f(l.lower), end: l.end && f(l.end), palm: l.palm && f(l.palm) });
  const mixLimb = (a: Limb, b: Limb, k: number): Limb => { const m = (x?: V3, y?: V3): V3 | undefined => x && y && (x.map((v, i) => lerp(v, y[i], k)) as V3); return { upper: m(a.upper, b.upper)!, lower: m(a.lower, b.lower)!, end: m(a.end, b.end), palm: m(a.palm, b.palm), grip: lerp(a.grip ?? 0, b.grip ?? 0, k) }; };

  // --- handstand: a long step, both hands down, one leg after the other; it wobbles, and comes down the same way
  const HZ = 0.56, top = 0.065 + ARM * 0.985 + TORSO;
  const legUp = (s: number, split: number): Limb => ({ upper: [0.05 * s, -1, split], lower: [0.03 * s, -1, split * 0.7 - 0.03], end: [0, -0.95, 0.3] });
  played('e_handstand', 5.6, (time) => {
    const t = time > 2.8 ? 5.6 - time : time, wob = smoothstep(t, 1.7, 2.2), w = Math.sin(time * 5.2) * wob;
    const [pitch, y, z] = along([[0, [0, H, 0]], [0.55, [0.12, H - 0.05, 0.05]], [1.05, [1.95, 0.79, 0.14]], [1.55, [Math.PI, top, HZ]], [2.9, [Math.PI, top, HZ]]], t);
    const f = turned(X, pitch + 0.03 * w), plant = smoothstep(t, 0.72, 1.0), up = smoothstep(t, 0.15, 0.5), kick = smoothstep(t, 0.85, 1.3), front = smoothstep(t, 1.12, 1.55);
    const feet = rig.stance({ y, z, pitch }, { z: 0.28 * smoothstep(t, 0.2, 0.55), out: 0.1 }, { z: -0.16 * smoothstep(t, 0.2, 0.55), heel: 0.7 * up, out: 0.1 });
    const base: BodyPose = {
      hips: { y, z, pitch: pitch + 0.03 * w, x: 0.006 * w }, spine: [-0.1 * front + 0.05 * w, 0, 0], head: [-0.55 * plant, 0, 0],
      legL: mixLimb({ ...feet.legL, end: feet.legL.end ?? [0, -0.4, 1] }, spin(legUp(1, 0.1 + 0.16 * w), f), front), legR: mixLimb({ ...feet.legR, end: feet.legR.end ?? [0, -0.4, 1] }, spin(legUp(-1, -0.1 - 0.12 * w - 0.55 * (1 - front)), f), kick),
      ...sides((s) => ({ upper: [0.2 * s, lerp(-1, 1, up), 0.35 * up], lower: [0.05 * s, lerp(-1, 1, up), 0.4 * up + 0.1], end: [0, lerp(-1, -0.1, plant), 1], palm: [0, -1, lerp(0.4, 0, plant)], grip: 0.05 })),
    };
    if (plant <= 0) return base;
    // the hands go down to the ground from above the head and stay where they are
    const planted = rig.reach(base, { armL: { at: [0.21, 0.065, HZ], bend: [0.6, 0.1, -0.8] }, armR: { at: [-0.21, 0.065, HZ], bend: [-0.6, 0.1, -0.8] } });
    return { ...planted, armL: { ...mixLimb({ ...base.armL! }, { ...base.armL!, ...planted.armL! }, plant) }, armR: { ...mixLimb({ ...base.armR! }, { ...base.armR!, ...planted.armR! }, plant) } };
  });

  // --- cartwheel to the left. The root travels (CARTWHEEL.speed); hands and feet stay where they come down
  const K = 1 / 0.94, went: number[] = [0];
  for (let i = 1; i <= 200; i++) went.push(went[i - 1] + CARTWHEEL.speed((i - 0.5) * CARTWHEEL.length / 200) * CARTWHEEL.length / 200 * K);
  const X_AT = (t: number) => went[Math.round(clamp(t / CARTWHEEL.length, 0, 1) * 200)];
  const T0 = 0.24, T1 = 1.3, when = (v: number) => T0 + (T1 - T0) * v;
  played('e_cartwheel', CARTWHEEL.length, (t) => {
    const v = clamp((t - T0) / (T1 - T0), 0, 1), phi = Math.PI * 2 * v, f = turned(Z, -phi), x0 = X_AT(t), mid = X_AT(when(0.5)), end = X_AT(CARTWHEEL.length);
    const up = smoothstep(t, 0, 0.24) * (1 - smoothstep(t, 1.28, 1.6));
    const [y] = along([[0, [H]], [0.24, [H - 0.05]], [when(0.25), [0.86]], [when(0.5), [top - 0.02]], [when(0.75), [0.86]], [1.34, [H - 0.09]], [1.62, [H]]], t);
    const base: BodyPose = { hips: { y, roll: -phi }, spine: [0, 0, 0], head: [-0.12, 0, 0] };
    // where a hand or a foot is when nothing holds it, and where it stands: [from, till] of the turn, place on the ground
    const spot = (s: number, arm: boolean, planted: [number, number, number][]): V3 => {
      const j: V3 = arm ? [0.2 * s, TORSO, -0.02] : [hip[0] * s, hip[1] - H, -0.02], open = arm ? lerp(0.16, 0.5, up) : lerp(0.02, 0.62, smoothstep(v, 0.05, 0.3) * (1 - smoothstep(v, 0.72, 0.95)));
      const l = arm ? ARM * 0.97 : LEG * 0.985, dir = new THREE.Vector3(open * s, arm ? lerp(-1, 0.86, up) : -1, 0.05).normalize().multiplyScalar(l);
      const p = f([j[0] + dir.x, j[1] + dir.y, j[2] + dir.z]);
      let at: V3 = [p[0], Math.max(p[1] + y, arm ? 0.06 : ANKLE), p[2]];
      for (const [from, till, x] of planted) { const k = smoothstep(t, from - 0.1, from) * (1 - smoothstep(t, till, till + 0.1)); if (k > 0) at = [lerp(at[0], x - x0, k), lerp(at[1], arm ? 0.06 : ANKLE, k), lerp(at[2], 0, k)]; }
      return at;
    };
    const toe = (s: number): V3 => { const a = f([0.3 * s, -0.8, 0.5]), g = 1 - smoothstep(v, 0.12, 0.3) + smoothstep(v, 0.72, 0.85); return [lerp(a[0], 0.2 * s, g), lerp(a[1], -0.4, g), lerp(a[2], 0.9, g)]; };
    const palm = (s: number): Limb => ({ upper: [0, -1, 0], lower: [0, -1, 0], end: mixLimb({ upper: f([0.3 * s, up > 0.5 ? 1 : -1, 0.1]), lower: [0, 0, 1] }, { upper: [0.1, -0.05, 1], lower: [0, 0, 1] }, smoothstep(v, 0.12, 0.25) * (1 - smoothstep(v, 0.62, 0.75))).upper, grip: 0.05 });
    return rig.reach({ ...base, armL: palm(1), armR: palm(-1), legL: { upper: [0, -1, 0], lower: [0, -1, 0], end: toe(1) }, legR: { upper: [0, -1, 0], lower: [0, -1, 0], end: toe(-1) } }, {
      armL: { at: spot(1, true, [[when(0.24), when(0.56), mid - 0.24]]), bend: [...f([0.3, 0, -1])] as V3 }, armR: { at: spot(-1, true, [[when(0.36), when(0.68), mid + 0.24]]), bend: [...f([-0.3, 0, -1])] as V3 },
      legL: { at: spot(1, false, [[0, when(0.2), 0.3], [when(0.93), 9, end + hip[0]]]), bend: [...f([0.35, 0, 1])] as V3 }, legR: { at: spot(-1, false, [[0, when(0.08), -hip[0]], [when(0.76), 9, end - hip[0]]]), bend: [...f([-0.35, 0, 1])] as V3 },
    });
  });

  // --- backflip on the spot: down, up with the arms, tucked over, and the knees take the landing
  const tuck: Record<'armL' | 'armR' | 'legL' | 'legR', Limb> = { ...sides((s) => ({ upper: [0.32 * s, -0.75, 0.6], lower: [-0.1 * s, -0.75, 0.65], end: [-0.4 * s, -0.8, 0.4], palm: [0, 0, -1], grip: 0.4 })), legL: { upper: [0.12, 0.2, 1], lower: [0.02, -0.95, -0.4], end: [0, -0.8, 0.5] }, legR: { upper: [-0.12, 0.2, 1], lower: [-0.02, -0.95, -0.4], end: [0, -0.8, 0.5] } };
  const long: typeof tuck = { ...sides((s) => ({ upper: [0.18 * s, 1, 0.1], lower: [0.08 * s, 1, 0.05], end: [0, 1, 0.05], palm: [-s, 0, 0.3], grip: 0.05 })), legL: { upper: [0.05, -1, -0.02], lower: [0.02, -1, -0.08], end: [0, -0.92, 0.35] }, legR: { upper: [-0.05, -1, -0.02], lower: [-0.02, -1, -0.08], end: [0, -0.92, 0.35] } };
  const UP = 0.46, LAND = 1.13;
  played('e_backflip', 1.75, (t) => {
    const s = clamp((t - UP) / (LAND - UP), 0, 1), air = 4 * s * (1 - s) * 0.6, on = t < UP || t >= LAND;
    const [dy, lean] = along([[0, [0, 0]], [0.28, [-0.3, 0.42]], [UP, [0.04, -0.08]], [LAND, [-0.05, 0]], [1.27, [-0.3, 0.42]], [1.75, [0, 0]]], t);
    const pitch = on ? lean : -Math.PI * 2 * (0.88 * s + 0.12 * smoothstep(s, 0, 1)), f = turned(X, pitch), k = smoothstep(s, 0.1, 0.32) * (1 - smoothstep(s, 0.68, 0.94));
    const swing = along([[0, [-1.45]], [0.28, [-2.35]], [UP - 0.02, [1.35]], [0.6, [1.4]], [LAND, [0.2]], [1.27, [-0.15]], [1.75, [-1.45]]], t)[0];
    const arms = sides((q) => ({ upper: [0.24 * q, Math.sin(swing), Math.cos(swing)], lower: [0.08 * q, Math.sin(swing + 0.15), Math.cos(swing + 0.15)], end: [0, Math.sin(swing + 0.1), Math.cos(swing + 0.1)], palm: [-q, 0, 0], grip: 0.15 }));
    if (on) return { ...rig.stance({ dy, pitch: lean, z: -0.1 * lean }, { out: 0.2, heel: t > 0.36 && t < UP ? 0.7 : 0 }, { out: 0.2, heel: t > 0.36 && t < UP ? 0.7 : 0 }), spine: [lean * 0.6, 0, 0], head: [-lean * 0.9, 0, 0], ...arms };
    const l = (n: keyof typeof tuck) => spin(mixLimb(long[n], tuck[n], k), f), late = smoothstep(s, 0.7, 1);
    return { hips: { dy: air + lerp(0.04, -0.05, s), pitch }, spine: [lerp(-0.2, 0.5, k) * (1 - late), 0, 0], head: [lerp(-0.35, 0.25, k), 0, 0], armL: mixLimb(l('armL'), arms.armL, late), armR: mixLimb(l('armR'), arms.armR, late), legL: l('legL'), legR: l('legR') };
  });

  // ------------------------------------------------------------------ sitting and lying about
  const lotus = (k: number): BodyPose => {
    const b = body({ hips: { y: 0.125, pitch: -0.05 }, spine: [0.03 - 0.035 * k, 0, 0], head: [0.05 - 0.03 * k, 0, 0], ...both((s) => ({ at: [0.33 * s, 0.235 + 0.004 * k, 0.2], bend: [0.9 * s, -0.5, -0.4], end: [0.35 * s, -0.12, 0.9], palm: [0.05 * s, 1, 0.1], grip: 0.35 })) });
    return rig.reach({ ...b, legL: { upper: [0, 0, 1], lower: [0, 0, 1], end: [-0.95, -0.1, 0.35] }, legR: { upper: [0, 0, 1], lower: [0, 0, 1], end: [0.95, -0.1, 0.3] } }, { legL: { at: [-0.1, 0.075, 0.31], bend: [1, 0.12, 0.35] }, legR: { at: [0.13, 0.1, 0.24], bend: [-1, 0.12, 0.35] } });
  };
  out.push(rig.clip('e_meditate', [0, 1, 0].map((k, i) => ({ t: i * 2.4, pose: lotus(k) }))));
  // arms round the knees
  const hug = (k: number, yaw: number): BodyPose => {
    const b = body({ hips: { y: 0.11, pitch: -0.12 + 0.03 * k }, spine: [0.5 - 0.03 * k, 0, 0], head: [-0.1 + 0.03 * k, yaw, 0.03], L: { at: [0.065, 0.33, 0.44], bend: [1, -0.2, 0], end: [-0.95, -0.15, 0.1], palm: [0, 0.1, -1], grip: 0.3 }, R: { at: [-0.05, 0.31, 0.455], bend: [-1, -0.2, 0], end: [0.95, -0.05, 0.12], palm: [0, 0.1, -1], grip: 0.4 } });
    return rig.reach({ ...b, legL: { upper: [0, 0, 1], lower: [0, 0, 1], end: [0.12, -0.12, 1] }, legR: { upper: [0, 0, 1], lower: [0, 0, 1], end: [-0.1, -0.12, 1] } }, { legL: { at: [0.095, ANKLE, 0.44], bend: [0.08, 1, 0.1] }, legR: { at: [-0.09, ANKLE, 0.41], bend: [-0.08, 1, 0.1] } });
  };
  out.push(rig.clip('e_hug', ([[0, 0, 0], [2.2, 1, 0.1], [4.4, 0, 0.35], [6.6, 1, 0.3], [8.8, 0, -0.2], [11, 0, 0]] as V3[]).map(([t, k, yaw]) => ({ t, pose: hug(k, yaw) }))));
  // on the belly, the chin in the hands, the feet in the air
  played('e_belly', 4.4, (t) => {
    const u = (t / 4.4) * Math.PI * 2, foot = (s: number): Limb => { const a = 1.15 + 0.62 * Math.sin(u * 2 + (s > 0 ? 0 : Math.PI)); return { upper: [0.05 * s, -0.03, -1], lower: [-0.02 * s, Math.sin(a), -Math.cos(a)], end: [0, Math.sin(a + 0.5), -Math.cos(a + 0.5)] }; };
    const b: BodyPose = { hips: { y: 0.115, z: -0.22, pitch: Math.PI / 2 - 0.06 }, spine: [-0.78, 0, 0.02 * Math.sin(u)], head: [-0.42, 0.12 * Math.sin(u), 0.05 * Math.sin(u)], legL: foot(1), legR: foot(-1) };
    return rig.reach({ ...b, ...sides((s) => ({ upper: [0, -1, 0], lower: [0, 1, 0], end: [-0.12 * s, 0.75, -0.65], palm: [-0.75 * s, 0.35, -0.5], grip: 0.25 })) }, { armL: { at: rig.onHead(b, [0.07, -0.125, 0.075]), bend: [0.35, -1, 0.35] }, armR: { at: rig.onHead(b, [-0.07, -0.125, 0.075]), bend: [-0.35, -1, 0.35] } });
  }, true);

  // ------------------------------------------------------------------ what the body does by itself
  // out of the water: shaking like a dog, hands flicked dry, the hem of the shirt wrung out
  const flick = (s: number, k: number): Body => ({
    hips: { dy: -0.05, yaw: 0.05 * s }, spine: [0.16, 0.16 * s * k, 0.05 * s], head: [0.12, 0.42 * s * k, 0.14 * s * k],
    ...sides((q) => ({ upper: [(0.42 + 0.08 * s * q) * q, -1, 0.12], lower: [(0.55 + 0.35 * s * q) * q, -0.85, 0.45], end: [(0.5 + 0.7 * s * q) * q, -0.9, 0.4], grip: 0.05 })),
  });
  const wring = (k: number): Body => ({ hips: { dy: -0.02 }, spine: [0.2, 0.08, 0], head: [0.32, 0.05, 0.03], L: { at: [0.12, H + 0.1, 0.2], end: [-0.5, -0.4, 0.75], palm: [-0.7, 0, -0.5], grip: 0.85, bend: [1, -0.4, -0.2] }, R: { at: [-0.03, H + 0.1 - 0.015 * k, 0.215], end: [0.55, -0.35 + 0.4 * k, 0.7], palm: [0.6, -0.6 * k, -0.5], grip: 0.85, bend: [-1, -0.4 + 0.5 * k, -0.2] } });
  once('e_dry', [[0, {}], ...Array.from({ length: 9 }, (_, i): [number, Body] => [0.32 + i * 0.1, flick(i % 2 ? 1 : -1, i < 1 ? 0.5 : 1 - i * 0.05)]), [1.7, wring(0)], [2.0, wring(1)], [2.25, wring(0.2)], [2.6, wring(1)], [3.1, {}]], { flow: true });
  // under the shower: the hair washed with both hands, one arm and then the other, the face turned up into the water
  const stand = (k: number, sway = 0): Body => ({ hips: { dy: -0.02, x: 0.012 * sway }, l: { x: 0.03, out: 0.12 }, r: { x: -0.03, out: 0.12 }, spine: [-0.02 - 0.1 * k, 0, 0.02 * sway], head: [0.06 - 0.3 * k, 0.05 * sway, 0.04 * sway] });
  const hair = (u: number): Body => { const b = { ...stand(0.15, 0.4 * u), shrug: 0.12 }; return { ...b, ...both((s) => { const at = onHead(b, [s * (0.125 + 0.012 * u * s), 0.075 + 0.028 * u * s, 0.0 - 0.03 * u * s]); return { at, bend: [1.0 * s, -0.12, 0.45], end: [-0.62 * s, 0.8, -0.22 - 0.2 * u * s], palm: [-0.8 * s, -0.55, 0], grip: 0.32 }; }) }; };
  /** `q`: whose arm is held out (1 = the left one); `k`: how far up it the other hand has got */
  const arm = (q: number, k: number): Body => {
    const held: V3 = [0.17 * q, H + 0.33, 0.27], from: V3 = [0.2 * q, SHOULDER - 0.05, 0.075], at: V3 = [lerp(held[0], from[0], k) - 0.045 * q, lerp(held[1], from[1], k) + 0.055, lerp(held[2], from[2], k) + 0.055];
    const out: Hand = { at: held, bend: [0.8 * q, -1, -0.1], end: [-0.1 * q, 0.85, 0.6], palm: [-0.3 * q, 0.55, -0.8], grip: 0.12 }, rubs: Hand = { at, bend: [-0.6 * q, -1, 0.25], end: [0.92 * q, 0.12, 0.12], palm: [0.1 * q, -0.75, -0.65], grip: 0.3 };
    return { ...stand(0, 0.5 * q), head: [0.2, 0.22 * q, 0], ...(q > 0 ? { L: out, R: rubs } : { L: rubs, R: out }) };
  };
  const face = (k: number): Body => { const b = stand(0.75); return { ...b, ...both((s) => ({ at: onHead(b, [s * 0.06, -0.09 + 0.12 * k, 0.15 - 0.02 * k]), bend: [0.7 * s, -1, 0.15], end: [-0.12 * s, 0.95, -0.25], palm: [-0.05 * s, 0.1, -1], grip: 0.1 })) }; };
  const bask = (u: number): Body => ({ ...stand(1, u), armL: rest(1, 0.22), armR: rest(-1, 0.22) });
  clip('e_shower', [[0, bask(0)], [0.9, hair(0)], ...Array.from({ length: 16 }, (_, i): [number, Body] => [1.15 + i * 0.27, hair(i % 2 ? 1 : -1)]), [5.45, hair(0)],
    [6.3, arm(1, 0)], [6.85, arm(1, 1)], [7.35, arm(1, 0.1)], [7.9, arm(1, 1)], [8.4, arm(1, 0)], [9.2, arm(-1, 0)], [9.75, arm(-1, 1)], [10.25, arm(-1, 0.1)], [10.8, arm(-1, 1)], [11.3, arm(-1, 0)],
    [12.1, face(0)], [12.5, face(1)], [12.9, face(0)], [13.3, face(1)], [13.7, face(0.1)], [14.6, bask(1)], [16.0, bask(-1)], [17.2, bask(0)]]);
  // in the bath: leaning back against the end of the tub, an arm along each rim, the knees just out of the water
  const soak = (u: number): BodyPose => {
    const b: BodyPose = { hips: { y: 0.42, pitch: -0.72 }, spine: [0.12 + 0.02 * u, 0, 0], head: [0.36 - 0.02 * u, 0.05 * u, 0.02 * u],
      legL: { upper: [0.1, 0.66 + 0.02 * u, 0.75], lower: [-0.07, -0.76, 0.65], end: [0.02, 0.5, 0.85] }, legR: { upper: [-0.1, 0.52 - 0.02 * u, 0.85], lower: [0.07, -0.66, 0.75], end: [-0.02, 0.85, 0.55] } };
    return rig.reach({ ...b, ...sides((s) => ({ upper: [0, -1, 0], lower: [0, 0, 1], end: [-0.12 * s, -0.22, 1], palm: [-0.15 * s, -1, -0.1], grip: 0.2 })) }, { armL: { at: [0.405, 0.785, 0.09], bend: [0.9, 0.1, -0.5] }, armR: { at: [-0.405, 0.785, 0.09], bend: [-0.9, 0.1, -0.5] } });
  };
  out.push(rig.clip('e_soak', [{ t: 0, pose: soak(-1) }, { t: 2.6, pose: soak(1) }, { t: 5.2, pose: soak(-1) }], { flow: true, loop: true }));
  // out of breath: hands on the knees
  const puff = (k: number): Body => ({ hips: { dy: -0.15 + 0.01 * k, z: -0.15, pitch: 0.42 }, l: { x: 0.05, z: 0.02, out: 0.25 }, r: { x: -0.05, z: 0.02, out: 0.25 }, shrug: 0.12 * k, spine: [0.42 - 0.1 * k, 0, 0], head: [-0.38 - 0.1 * k, 0, 0], ...both((s) => ({ at: [0.185 * s, 0.6, 0.18], bend: [0.7 * s, 0.1, -0.7], end: [-0.25 * s, -0.75, 0.6], palm: [-0.1 * s, -0.55, -0.8], grip: 0.25 })) });
  once('e_pant', [[0, {}], [0.45, puff(0)], ...Array.from({ length: 10 }, (_, i): [number, Body] => [0.75 + i * 0.32, puff(i % 2 ? 0 : 1)]), [4.0, puff(0)], [4.6, { spine: [-0.08, 0, 0], head: [-0.1, 0, 0] }], [5.1, {}]], { flow: true });
  // cold: arms wrapped round, rubbing
  const cold = (k: number, j: number): Body => ({ hips: { dy: -0.045 + 0.008 * j, x: 0.004 * j }, l: { x: -0.03 }, r: { x: 0.03 }, shrug: 0.2, spine: [0.16, 0.02 * j, 0], head: [0.12, 0, 0.02 * j], L: { at: [-0.095, H + 0.33 + 0.05 * k, 0.185], bend: [0.7, -1, 0.1], end: [-0.85, 0.3, -0.5], palm: [-0.15, -0.2, -1], grip: 0.25 }, R: { at: [0.095, H + 0.3 - 0.05 * k, 0.225], bend: [-0.7, -1, 0.1], end: [0.85, 0.3, -0.58], palm: [0.15, -0.2, -1], grip: 0.25 } });
  clip('e_shiver', Array.from({ length: 13 }, (_, i): [number, Body] => [i * 0.14, cold(Math.sin((i / 12) * Math.PI * 4), i % 2 ? 1 : -1)]));
  // by the fire: palms to the warmth, then rubbed together
  const warm = (k: number): Body => ({ hips: { dy: -0.03 }, spine: [0.1, 0, 0], head: [0.12, 0, 0], ...both((s) => ({ at: [0.14 * s, H + 0.17 + 0.015 * k, 0.4], bend: [0.7 * s, -1, -0.2], end: [-0.05 * s, 0.7, 0.7], palm: [0, -0.7, 0.7], grip: 0.05 })) });
  const rub = (k: number): Body => ({ hips: { dy: -0.03 }, spine: [0.12, 0, 0], head: [0.16, 0, 0], ...both((s) => ({ at: [0.03 * s, H + 0.2 + 0.03 * k * s, 0.3 + 0.035 * k * s], bend: [0.9 * s, -0.7, -0.1], end: [-0.05 * s, 0.55, 0.8], palm: [-s, 0, 0], grip: 0.05 })) });
  once('e_warm', [[0, {}], [0.6, warm(0)], [1.6, warm(1)], [2.6, warm(0)], [3.0, rub(0)], ...Array.from({ length: 8 }, (_, i): [number, Body] => [3.15 + i * 0.16, rub(i % 2 ? 1 : -1)]), [4.8, warm(0)], [5.9, warm(1)], [6.6, {}]], { flow: true });
  // a deep breath of sea air, the arms wide
  const open = (k: number, up = 0): Body => ({ hips: { dy: 0.0 }, l: { heel: 0.12 * up }, r: { heel: 0.12 * up }, spine: [0.02 - 0.15 * k - 0.05 * up, 0, 0], head: [-0.02 - 0.2 * k - 0.08 * up, 0, 0], ...sides((s) => ({ upper: [lerp(0.2, 1, k) * s, lerp(-1, 0.02 + 0.14 * up, k), lerp(0, -0.12, k)], lower: [lerp(0.08, 1, k) * s, lerp(-1, 0.12 + 0.1 * up, k), 0.12], end: [lerp(0.05, 1, k) * s, lerp(-1, 0.1, k), 0.12], palm: [lerp(-1, 0, k) * s, k, lerp(0, 0.5, k)], grip: lerp(0.3, 0.02, k) })) });
  once('e_breathe', [[0, open(0)], [1.0, open(1)], [2.1, open(1, 1)], [3.2, open(1)], [4.2, open(1, 0.9)], [5.4, open(0)]]);

  // ---- wading: the knees come up out of the water, the arms are held clear of it. One turn is two steps
  // (the left foot comes down at 0.96 of the turn, as in the walk, so that the footsteps fit)
  out.push(cycle(rig, 'e_wade', 1.2, (w) => {
    const u = w + 0.54, a = Math.PI * 2 * u, foot = (p: number): Foot => { const v = (u + p) % 1, swing = v / 0.5; return v < 0.5 ? { z: lerp(-0.4, 0.4, smoothstep(swing, 0, 1)), y: 0.3 * Math.sin(Math.PI * swing), heel: 0.7 * (1 - swing) ** 2, out: 0.1 } : { z: lerp(0.4, -0.4, swing - 1), heel: 0.7 * smoothstep(v, 0.82, 1), out: 0.12 }; };
    return body({
      hips: { dy: -0.1 + 0.025 * Math.cos(a * 2), x: -0.035 * Math.sin(a + 0.3), roll: -0.05 * Math.sin(a), yaw: 0.16 * Math.cos(a) }, l: foot(0), r: foot(0.5), spine: [0.15, -0.26 * Math.cos(a), 0.05 * Math.sin(a)], head: [0.0, 0.12 * Math.cos(a), 0],
      ...sides((s) => ({ upper: [0.75 * s, -0.75, 0.05 - 0.34 * s * Math.cos(a)], lower: [0.5 * s, -0.12 + 0.08 * s * Math.sin(a), 0.75 - 0.24 * s * Math.cos(a)], end: [0.35 * s, -0.15, 0.9], palm: [0, -1, 0], grip: 0.15 })),
    });
  }, 36));
  return out;
}

export interface Emote {
  /** clip and animation name */
  clip: string; name: string;
  /** seconds it lasts; 0: until the player moves or does something else */
  length: number;
  /** a face or sign for the wheel */
  sign: string;
}
/** The pages of the action wheel. 跳舞, 坐下, 躺下 and 蹲下 have rules of their own (see Interact). */
export const EMOTES: { page: string; items: Emote[] }[] = [
  { page: '打招呼', items: [
    { clip: 'wave', name: '挥手', length: 2.4, sign: '👋' }, { clip: 'e_beckon', name: '过来呀', length: 2.16, sign: '🫴' }, { clip: 'e_highfive', name: '击掌', length: 2.4, sign: '🙌' }, { clip: 'e_thumbs', name: '点赞', length: 2.3, sign: '👍' },
    { clip: 'e_kiss', name: '飞吻', length: 2.75, sign: '😘' }, { clip: 'n_heart', name: '真心', length: 2.6, sign: '❤️' }, { clip: 'n_bow', name: '道谢', length: 2.4, sign: '🙏' }, { clip: 'e_salute', name: '敬礼', length: 2.15, sign: '🫡' },
  ] },
  { page: '心情', items: [
    { clip: 'n_laugh', name: '大笑', length: 3.6, sign: '😂' }, { clip: 'e_clap', name: '鼓掌', length: 3.04, sign: '👏' }, { clip: 'cheer', name: '欢呼', length: 3, sign: '🎉' }, { clip: 'e_surprise', name: '吓一跳', length: 1.8, sign: '😱' },
    { clip: 'e_shrug', name: '摊手', length: 1.75, sign: '🤷' }, { clip: 'e_facepalm', name: '捂脸', length: 2.75, sign: '🤦' }, { clip: 'e_stomp', name: '跺脚', length: 3.4, sign: '😤' }, { clip: 'e_cry', name: '大哭', length: 5.6, sign: '😭' },
  ] },
  { page: '动一动', items: [
    { clip: 'dance', name: '跳舞', length: 0, sign: '💃' }, { clip: 'e_cartwheel', name: '侧手翻', length: CARTWHEEL.length, sign: '🤸' }, { clip: 'e_backflip', name: '后空翻', length: 1.75, sign: '🌀' }, { clip: 'e_handstand', name: '倒立', length: 5.6, sign: '🙃' },
    { clip: 'e_pushup', name: '俯卧撑', length: 0, sign: '💪' }, { clip: 'e_jacks', name: '开合跳', length: 0, sign: '⭐' }, { clip: 'e_yoga', name: '瑜伽', length: 0, sign: '🧘' }, { clip: 'n_taichi', name: '太极', length: 0, sign: '☯️' },
  ] },
  { page: '歇一歇', items: [
    { clip: 'sit', name: '坐下', length: 0, sign: '🪑' }, { clip: 'e_hug', name: '抱膝坐', length: 0, sign: '🌅' }, { clip: 'e_meditate', name: '打坐', length: 0, sign: '🪷' }, { clip: 'lie', name: '躺下', length: 0, sign: '😴' },
    { clip: 'e_belly', name: '趴着', length: 0, sign: '🏖️' }, { clip: 'e_breathe', name: '深呼吸', length: 5.4, sign: '🌬️' }, { clip: 'n_vee', name: '拍照姿势', length: 0, sign: '✌️' }, { clip: 'crouch', name: '蹲下', length: 0, sign: '🤫' },
  ] },
  { page: '跳舞', items: [
    { clip: 'dance_street', name: '街舞', length: 0, sign: '🧢' }, { clip: 'dance_moon', name: '太空步', length: 0, sign: '🌙' }, { clip: 'dance_robot', name: '机械舞', length: 0, sign: '🤖' }, { clip: 'dance_break', name: '霹雳舞', length: 0, sign: '⚡' },
    { clip: 'dance_flare', name: '托马斯', length: 0, sign: '🔥' }, { clip: 'dance_shuffle', name: '鬼步舞', length: 0, sign: '👟' }, { clip: 'dance_kemu', name: '科目三', length: 0, sign: '🕺' }, { clip: 'dance_floss', name: '甩手舞', length: 0, sign: '🎶' },
  ] },
];
