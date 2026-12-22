import * as THREE from 'three';
import { bodyMaker, type Body } from './emotes';
import type { BodyPose, Hips, Key, Limb, PoseRig, V3 } from './poses';

/**
 * The dances with something to show: hip-hop, the moonwalk, the robot, breaking, flares, shuffling, 科目三 and the floss.
 * Feet and hands that stand on the ground are solved again in every frame, so they stay where they are put.
 */

const { clamp, lerp, smoothstep } = THREE.MathUtils, PI = Math.PI, TAU = PI * 2;
const v3 = (v: V3) => new THREE.Vector3(...v);
const mixV = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const ease = (u: number) => { const t = clamp(u, 0, 1); return t * t * (3 - 2 * t); };
/** Into place at once, with a small tick when it stops. */
const snap = (u: number) => { const k = ease(u / 0.3); return u < 0.3 ? k : 1 + 0.05 * Math.exp(-(u - 0.3) * 9) * Math.sin((u - 0.3) * 26); };
/** The same for the robot, whose arms have further to go. */
const tick = (u: number) => { const k = ease(u / 0.48); return u < 0.48 ? k : 1 + 0.035 * Math.exp(-(u - 0.48) * 10) * Math.sin((u - 0.48) * 26); };
const EASES = { ease, snap, tick, even: (u: number) => clamp(u, 0, 1) };
type Way = keyof typeof EASES;
type Beat = [number, Body, Way?];

/** Which way the palm faces when nobody says: inwards with the arm hanging, and turned along with it from there. */
function palmOf(s: number, end: V3): V3 {
  return new THREE.Vector3(-s, 0, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), v3(end).normalize())).toArray() as V3;
}
const whole = (l: Limb, s: number): Limb => { const end = l.end ?? l.lower; return { ...l, end, palm: l.palm ?? palmOf(s, end), grip: l.grip ?? 0.2 }; };
const unit = (v: V3): V3 => v3(v).normalize().toArray() as V3;
const mixLimb = (a: Limb, b: Limb, k: number): Limb => ({
  upper: mixV(unit(a.upper), unit(b.upper), k), lower: mixV(unit(a.lower), unit(b.lower), k), end: mixV(unit(a.end ?? a.lower), unit(b.end ?? b.lower), k),
  ...(a.palm && b.palm ? { palm: mixV(unit(a.palm), unit(b.palm), k) } : {}), ...(a.grip !== undefined && b.grip !== undefined ? { grip: lerp(a.grip, b.grip, clamp(k, 0, 1)) } : {}),
  point: k < 0.5 ? a.point : b.point,
});
const quat = (h: Hips) => new THREE.Quaternion().setFromEuler(new THREE.Euler(h.pitch ?? 0, h.yaw ?? 0, h.roll ?? 0, 'YXZ'));
const angles = (q: THREE.Quaternion) => { const e = new THREE.Euler().setFromQuaternion(q, 'YXZ'); return { pitch: e.x, yaw: e.y, roll: e.z }; };
const turnV = (q: THREE.Quaternion) => (v: V3): V3 => v3(v).applyQuaternion(q).toArray() as V3;
const turnLimb = (l: Limb, f: (v: V3) => V3): Limb => ({ ...l, upper: f(l.upper), lower: f(l.lower), end: l.end && f(l.end), palm: l.palm && f(l.palm) });

export function buildDanceClips(rig: PoseRig): THREE.AnimationClip[] {
  const out: THREE.AnimationClip[] = [], H = rig.pelvisHeight, { body } = bodyMaker(rig);
  const dist = (a: string, b: string) => v3(rig.at(a)).distanceTo(v3(rig.at(b)));
  const SHOULDER = rig.at('upperarm_l')[1], ARM = dist('upperarm_l', 'lowerarm_l') + dist('lowerarm_l', 'hand_l'), LEG = dist('thigh_l', 'calf_l') + dist('calf_l', 'foot_l'), ANKLE = rig.at('foot_l')[1];
  const FLOOR = 0.065;      // a wrist with the palm on the ground

  /** With every limb written out in full, so that any two poses can be mixed. */
  const full = (p: BodyPose): BodyPose => ({ ...p, hips: { ...p.hips, x: p.hips?.x ?? 0, y: p.hips?.y ?? H + (p.hips?.dy ?? 0), z: p.hips?.z ?? 0 }, spine: p.spine ?? [0, 0, 0], head: p.head ?? [0, 0, 0], shrug: p.shrug ?? 0, armL: whole(p.armL!, 1), armR: whole(p.armR!, -1) });
  const at = (b: Body): BodyPose => full(body(b));
  const mix = (a: BodyPose, b: BodyPose, k: number): BodyPose => {
    const g = a.hips!, h = b.hips!;
    return {
      hips: { x: lerp(g.x!, h.x!, k), y: lerp(g.y!, h.y!, k), z: lerp(g.z!, h.z!, k), ...angles(quat(g).slerp(quat(h), k)) },
      spine: mixV(a.spine!, b.spine!, k), head: mixV(a.head!, b.head!, k), shrug: lerp(a.shrug!, b.shrug!, k),
      armL: mixLimb(a.armL!, b.armL!, k), armR: mixLimb(a.armR!, b.armR!, k), legL: mixLimb(a.legL!, b.legL!, k), legR: mixLimb(a.legR!, b.legR!, k),
    };
  };
  /** The same pose turned about the upright through the origin, then moved. */
  const place = (p: BodyPose, yaw: number, x = 0, z = 0): BodyPose => {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), f = turnV(q), h = p.hips!, [hx, hy, hz] = f([h.x!, h.y!, h.z!]);
    return { ...p, hips: { x: hx + x, y: hy, z: hz + z, ...angles(q.multiply(quat(h))) }, armL: turnLimb(p.armL!, f), armR: turnLimb(p.armR!, f), legL: turnLimb(p.legL!, f), legR: turnLimb(p.legR!, f) };
  };
  /** Moved so that a point of the body (the middle between two joints) is where it is told to be. */
  const pin = (p: BodyPose, joints: [string, string], to: V3): BodyPose => {
    const f = rig.frames(p, true), m = f.get(joints[0])!.p.clone().add(f.get(joints[1])!.p).multiplyScalar(0.5), h = p.hips!;
    return { ...p, hips: { ...h, x: h.x! + to[0] - m.x, y: h.y! + to[1] - m.y, z: h.z! + to[2] - m.z } };
  };

  /** Straight legs kept off the ground: one that would go into it is swung up, on towards `ahead`. */
  const clear = (p: BodyPose, ahead: V3, over: number): BodyPose => {
    const f = rig.frames(p, true), o = { ...p };
    for (const [key, joint] of [['legL', 'thigh_l'], ['legR', 'thigh_r']] as const) {
      const d = v3(p[key]!.upper).normalize().add(v3(p[key]!.lower).normalize()).normalize(), least = clamp((over - f.get(joint)!.p.y) / LEG, -0.95, 0.5), gap = d.y - least, soft = 0.12;
      if (gap > soft) continue;
      const y = gap < -soft ? least : least + (gap + soft) ** 2 / (4 * soft), k = smoothstep(-gap, -soft, 0.5), flat = new THREE.Vector3(d.x, 0, d.z).add(v3(ahead).multiplyScalar(k)).normalize().multiplyScalar(Math.sqrt(1 - y * y));
      const to: V3 = [flat.x, y, flat.z], turn = new THREE.Quaternion().setFromUnitVectors(d, v3(to));
      o[key] = turnLimb(p[key]!, turnV(turn));
    }
    return o;
  };

  /** Between two sets of numbers: hips, feet and back; the legs are solved afterwards. */
  const numbers = <T extends object>(a: T | undefined, b: T | undefined, k: number, base: Record<string, number> = {}): T => {
    const o: Record<string, unknown> = {}, A = (a ?? {}) as Record<string, unknown>, B = (b ?? {}) as Record<string, unknown>;
    for (const n of new Set([...Object.keys(A), ...Object.keys(B)])) if (n !== 'knee') o[n] = lerp((A[n] as number) ?? base[n] ?? 0, (B[n] as number) ?? base[n] ?? 0, k);
    if (A.knee && B.knee) o.knee = mixV(A.knee as V3, B.knee as V3, k);
    return o as T;
  };
  /** A line of poses on their beats, as a function of time: feet planted all along, arms along the shortest way. */
  const line = (given: Beat[], way: Way = 'ease'): ((t: number) => BodyPose) => {
    // (all hips measured from standing height, whichever way they were given)
    const beats = given.map(([t, b, how]): Beat => { const { y, ...h } = b.hips ?? {}; return [t, y === undefined ? b : { ...b, hips: { ...h, dy: y - H } }, how]; });
    const solved = beats.map(([, b]) => at(b));
    return (t) => {
      let i = 0; while (i < beats.length - 2 && beats[i + 1][0] <= t) i++;
      const [t0, a] = beats[i], [t1, b, how] = beats[i + 1], k = EASES[how ?? way]((t - t0) / (t1 - t0)), A = solved[i], B = solved[i + 1];
      const hips = numbers(a.hips, b.hips, k), feet = rig.stance(hips, numbers(a.l, b.l, k, { out: 0.12 }), numbers(a.r, b.r, k, { out: 0.12 }));
      return full({ ...feet, spine: mixV(A.spine!, B.spine!, k), head: mixV(A.head!, B.head!, k), shrug: lerp(A.shrug!, B.shrug!, k), armL: mixLimb(A.armL!, B.armL!, k), armR: mixLimb(A.armR!, B.armR!, k) });
    };
  };
  /** On the way from one pose to another a foot or a hand may dip into the ground: that leg or arm bends until it is above. */
  const above = (p: BodyPose): BodyPose => {
    const f = rig.frames(p, true), to: Parameters<PoseRig['reach']>[1] = {};
    const lift = (key: 'armL' | 'armR' | 'legL' | 'legR', a: string, b: string, c: string, under: number) => {
      if (under <= 0) return;
      const A = f.get(a)!.p, C = f.get(c)!.p, bend = f.get(b)!.p.clone().sub(A.clone().add(C).multiplyScalar(0.5));
      to[key] = { at: [C.x, C.y + under, C.z], bend: [bend.x, Math.max(bend.y, 0.02), bend.z] };
    };
    for (const [S, s] of [['L', 'l'], ['R', 'r']] as const) {
      lift(`leg${S}`, 'thigh_' + s, 'calf_' + s, 'foot_' + s, Math.max(ANKLE * 0.96 - f.get('foot_' + s)!.p.y, 0.016 - f.get('ball_' + s)!.p.y));
      lift(`arm${S}`, 'upperarm_' + s, 'lowerarm_' + s, 'hand_' + s, FLOOR - 0.004 - f.get('hand_' + s)!.p.y);
    }
    return rig.reach(p, to);
  };
  /** Like `mix`, with the feet carried across through the air: `arc` metres up half way. */
  const carry = (a: BodyPose, b: BodyPose, k: number, arc: number): BodyPose => {
    const fa = rig.frames(a, true), fb = rig.frames(b, true), to: Parameters<PoseRig['reach']>[1] = {};
    const knee = (f: ReturnType<PoseRig['frames']>, s: string) => f.get('calf_' + s)!.p.clone().sub(f.get('thigh_' + s)!.p.clone().add(f.get('foot_' + s)!.p).multiplyScalar(0.5)).normalize();
    for (const [S, s] of [['L', 'l'], ['R', 'r']] as const) {
      const at = fa.get('foot_' + s)!.p.clone().lerp(fb.get('foot_' + s)!.p, k), bend = knee(fa, s).lerp(knee(fb, s), k);
      to[`leg${S}`] = { at: [at.x, at.y + arc * 4 * k * (1 - k), at.z], bend: [bend.x, bend.y + 0.25, bend.z + 0.15] };
    }
    return rig.reach(mix(a, b, k), to);
  };
  type Part = { long: number; /** seconds in which it takes over from the part before */ over?: number; /** ...with the feet lifted across by this much */ arc?: number; pose: (t: number) => BodyPose };
  /** Parts one after the other, going round for ever. */
  const dance = (name: string, parts: Part[], o: { sharp?: boolean } = {}) => {
    const total = parts.reduce((s, p) => s + p.long, 0), n = Math.round(total * 30), keys: Key[] = [];
    for (let i = 0; i <= n; i++) {
      let t = i === n ? 0 : (i / n) * total, k = 0;
      while (k < parts.length - 1 && t >= parts[k].long) t -= parts[k++].long;
      const p = parts[k], before = parts[(k + parts.length - 1) % parts.length];
      keys.push({ t: (total * i) / n, pose: p.over && t < p.over ? above(p.arc === undefined ? mix(before.pose(before.long + t), p.pose(t), ease(t / p.over)) : carry(before.pose(before.long + t), p.pose(t), ease(t / p.over), p.arc)) : p.pose(t) });
    }
    out.push(rig.clip('dance_' + name, keys, { flow: !o.sharp }));
  };
  const both = <T>(f: (s: number) => T): { L: T; R: T } => ({ L: f(1), R: f(-1) });
  const arms = (f: (s: number) => Limb): { armL: Limb; armR: Limb } => ({ armL: f(1), armR: f(-1) });
  /** Left and right swapped. */
  const flip = (b: Body): Body => {
    const v = (a?: V3): V3 | undefined => a && [-a[0], a[1], a[2]], w = (a?: V3): V3 | undefined => a && [a[0], -a[1], -a[2]];
    const limb = (l?: Limb): Limb | undefined => l && { ...l, upper: v(l.upper)!, lower: v(l.lower)!, end: v(l.end), palm: v(l.palm) };
    const foot = (f?: Body['l']): Body['l'] => f && { ...f, x: -(f.x ?? 0), knee: v(f.knee) }, hand = (h?: Body['L']): Body['L'] => h && { ...h, at: v(h.at)!, bend: v(h.bend), end: v(h.end)!, palm: v(h.palm) };
    const o: Body = { ...b, hips: b.hips && { ...b.hips, x: -(b.hips.x ?? 0), yaw: -(b.hips.yaw ?? 0), roll: -(b.hips.roll ?? 0) }, l: foot(b.r), r: foot(b.l), spine: w(b.spine), head: w(b.head), L: hand(b.R), R: hand(b.L), armL: limb(b.armR), armR: limb(b.armL) };
    for (const k of Object.keys(o) as (keyof Body)[]) if (o[k] === undefined) delete o[k];
    return o;
  };

  // ------------------------------------------------------------------ hip-hop: a bounce, the dust off the shoulder, a chest pop, a cross and a turn, arms folded
  {
    const B = 0.46;
    // rocking from foot to foot, elbows out, fists rolling in front
    const rock = (s: number, low: number): Body => ({
      hips: { x: 0.13 * s, dy: -0.1 - 0.09 * low, roll: 0.07 * s, yaw: 0.22 * s, pitch: 0.06 }, l: { x: 0.12, out: 0.35, heel: s < 0 ? 0.35 : 0 }, r: { x: -0.12, out: 0.35, heel: s > 0 ? 0.35 : 0 },
      spine: [0.12 + 0.1 * low, 0.18 * s, -0.12 * s], head: [-0.05 + 0.14 * low, 0.1 * s, 0.06 * s], shrug: 0.08 * low,
      L: { at: [0.17 + 0.05 * s, H + 0.24 + 0.09 * s - 0.05 * low, 0.36 - 0.06 * s], bend: [1, -0.35, -0.2], end: [-0.55, 0.05, 0.8], palm: [0.1, -1, 0.1], grip: 0.85 },
      R: { at: [-0.17 + 0.05 * s, H + 0.24 - 0.09 * s - 0.05 * low, 0.36 + 0.06 * s], bend: [-1, -0.35, -0.2], end: [0.55, 0.05, 0.8], palm: [-0.1, -1, 0.1], grip: 0.85 },
    });
    // brushing the dust off: the left hand sweeps over the right shoulder, the head turned to look at it
    const dust = (k: number): Body => ({
      hips: { x: -0.07, dy: -0.09, roll: -0.06, yaw: 0.12 }, l: { x: 0.12, out: 0.4, heel: 0.2 }, r: { x: -0.12, out: 0.35 }, spine: [0.02, 0.12, 0.08], head: [0.12 - 0.05 * k, -0.62, -0.1], shrug: 0.1,
      L: { at: [-0.13 - 0.13 * k, SHOULDER - 0.03 + 0.05 * k, 0.17 + 0.06 * k], bend: [0.3, -0.75, 0.75], end: [-0.95, 0.12 + 0.2 * k, 0.1 + 0.3 * k], palm: [-0.15, -0.8, -0.55], grip: 0.1 }, armR: { upper: [-0.55, -0.85, 0.05], lower: [-0.1, -0.75, 0.65], grip: 0.7 },
    });
    // the chest goes out, and folds in again
    const pop = (k: number): Body => ({
      hips: { dy: -0.15 + 0.06 * k, z: 0.03 - 0.1 * k, pitch: -0.12 + 0.3 * k }, l: { x: 0.13, out: 0.4 }, r: { x: -0.13, out: 0.4 }, spine: [0.5 - 1.1 * k, 0, 0], head: [-0.12 + 0.42 * k, 0, 0], shrug: 0.2 * (1 - k),
      ...arms((s) => ({ upper: [(0.75 + 0.1 * k) * s, -0.62, 0.15 - 0.5 * k], lower: [(-0.35 + 0.4 * k) * s, -0.45, 0.8], end: [-0.2 * s, -0.4, 0.9], palm: [-0.3 * s, -0.9, -0.2], grip: 0.9 })),
    });
    const jump: Body = { hips: { dy: 0.05 }, l: { x: 0.16, y: 0.09, heel: 0.4 }, r: { x: -0.16, y: 0.09, heel: 0.4 }, spine: [-0.05, 0, 0], head: [-0.05, 0, 0], ...arms((s) => ({ upper: [0.9 * s, -0.2, 0.15], lower: [0.7 * s, 0.35, 0.5], grip: 0.4 })) };
    const cross: Body = { hips: { dy: -0.13, yaw: 0.2 }, l: { x: -0.2, z: 0.13, out: 0.1 }, r: { x: 0.2, z: -0.1, out: 0.1, heel: 0.3 }, spine: [0.14, 0.12, 0], head: [0.05, -0.2, 0], ...arms((s) => ({ upper: [0.35 * s, -0.75, 0.45], lower: [-0.75 * s, 0.1, 0.65], grip: 0.8 })) };
    // arms folded high, leaning back, nodding
    const folded = (nod: number): Body => ({
      hips: { x: -0.06, dy: -0.07, z: 0.06, pitch: -0.12, roll: -0.05, yaw: 0.25 }, l: { x: 0.18, z: 0.12, out: 0.6 }, r: { x: -0.08, z: -0.06, out: 0.4 }, spine: [-0.14, 0.02, 0.06], head: [0.12 + 0.2 * nod, -0.28, 0.12], shrug: 0.1,
      L: { at: [-0.11, SHOULDER - 0.16, 0.215], bend: [1, -0.1, 0.35], end: [-0.95, 0.12, -0.2], palm: [0.05, -0.25, -1], grip: 0.55 }, R: { at: [0.12, SHOULDER - 0.13, 0.27], bend: [-1, -0.05, 0.35], end: [0.95, 0.15, -0.12], palm: [-0.05, -0.2, -1], grip: 0.5 },
    });
    const groove = line([[0, rock(1, 0)], [B / 2, rock(1, 1)], [B, rock(-1, 0)], [B * 1.5, rock(-1, 1)], [B * 2, rock(1, 0)]]);
    const spin = line([[0, jump], [0.2, cross], [0.34, cross], [0.95, { ...cross, l: { x: 0.02, heel: 0.35 }, r: { x: -0.02, heel: 0.35 }, hips: { dy: -0.04 } }], [1.2, folded(0)]]);
    dance('street', [
      { long: B * 6, over: 0.3, pose: (t) => groove(t % (B * 2)) },
      { long: B * 3, over: 0.22, pose: line([[0, dust(0)], [B * 0.5, dust(1)], [B, dust(0)], [B * 1.5, dust(1)], [B * 2, dust(0)], [B * 2.5, dust(1)], [B * 3, dust(1)]]) },
      { long: B * 4, over: 0.2, pose: line([[0, pop(0)], [B, pop(1), 'snap'], [B * 1.5, pop(0)], [B * 2, pop(1), 'snap'], [B * 2.5, pop(0)], [B * 3, pop(1), 'snap'], [B * 3.5, pop(0)], [B * 4, pop(0)]]) },
      { long: 1.2, over: 0.16, pose: (t) => place(spin(t), TAU * ease((t - 0.3) / 0.62)) },
      { long: B * 4, over: 0.1, pose: line([[0, folded(0)], [B * 0.5, folded(1)], [B, folded(0)], [B * 1.5, folded(1)], [B * 2, folded(0)], [B * 2.5, folded(1)], [B * 3, folded(0)], [B * 4, folded(0)]]) },
    ]);
  }

  // ------------------------------------------------------------------ the moonwalk: one foot flat and sliding back, the other up on its toes; a spin; up on both toes; and the same way back
  {
    const T = 0.43, S = 0.25, N = 5, END = -N * S;
    const glide = (t: number): BodyPose => {
      const n = Math.min(N - 1, Math.floor(t / T)), u = t / T - n, z = -(n + u) * S, up = smoothstep(u, 0, 0.24), far = lerp(smoothstep(u, 0.02, 0.98), u, 0.5), beat = Math.sin(PI * u);
      const toe = { z: -n * S - S * 0.5 + S * 0.5, heel: 0.85 * up, out: 0.05 }, flat = { z: lerp(-(n - 1) * S, -(n + 1) * S, far), heel: 0.85 * (1 - up), out: 0.05 }, s = n % 2 ? 1 : -1;
      const b: Body = { hips: { z: z + 0.02, dy: -0.075 - 0.012 * beat, pitch: 0.1, yaw: 0.07 * s * (2 * u - 1) }, l: s > 0 ? toe : flat, r: s > 0 ? flat : toe, spine: [0.1, -0.12 * s * (2 * u - 1), 0], head: [0.16 - 0.12 * beat, 0, 0] };
      const brim = rig.onHead(body(b), [-0.12, 0.135, 0.12]), swing = s * (2 * u - 1);
      return at({ ...b, R: { at: brim, bend: [-1, -0.35, 0.25], end: [0.75, 0.05, 0.4], palm: [0.2, -0.9, 0.1], grip: 0.35 }, armL: { upper: [0.3, -1, -0.12 + 0.3 * swing], lower: [0.14, -0.95, 0.28 + 0.34 * swing], grip: 0.35 } });
    };
    const narrow = (dy: number, heel: number): Body => ({ hips: { dy }, l: { x: -0.05, heel, out: 0.05 }, r: { x: 0.05, heel, out: 0.05 }, spine: [0.0, 0, 0], head: [-0.05, 0, 0] });
    const wound: Body = { ...narrow(-0.12, 0.1), hips: { dy: -0.12, yaw: -0.35 }, spine: [0.06, -0.45, 0], armL: { upper: [0.2, -0.6, 0.75], lower: [-0.9, 0.05, 0.4], grip: 0.6 }, armR: { upper: [-0.75, -0.6, -0.3], lower: [-0.7, -0.1, 0.5], grip: 0.6 } };
    const tight: Body = { ...narrow(0.02, 0.6), ...arms((s) => ({ upper: [0.35 * s, -0.85, 0.35], lower: [-0.7 * s, 0.35, 0.6], grip: 0.8 })) };
    // up on the toes, knees pushed forward, one hand at the brim and the other thrown out behind
    const toes: Body = { hips: { dy: -0.015, z: 0.1, pitch: -0.3 }, l: { x: -0.04, z: 0.02, heel: 1.12, out: 0.02 }, r: { x: 0.04, z: -0.02, heel: 1.12, out: 0.02 }, spine: [0.16, 0, 0], head: [0.3, 0.12, 0] };
    const onToes: Body = { ...toes, R: { at: rig.onHead(body(toes), [-0.12, 0.135, 0.12]), bend: [-1, -0.35, 0.25], end: [0.75, 0.05, 0.4], palm: [0.2, -0.9, 0.1], grip: 0.35 }, armL: { upper: [0.62, -0.75, -0.3], lower: [0.7, -0.7, -0.15], end: [0.85, -0.45, 0], grip: 0.05 } };
    const twirl = line([[0, wound], [0.14, wound], [0.3, tight], [0.72, tight], [0.86, onToes, 'snap'], [1.75, onToes], [2.02, { hips: { dy: -0.06, pitch: 0.06 }, r: { z: 0.12 }, l: { heel: 0.3 }, spine: [0.08, 0, 0] }]]);
    const half = (yaw: number, z: number): Part[] => [
      { long: N * T, over: 0.16, pose: (t) => place(glide(Math.min(t, N * T - 1e-4)), yaw, 0, z) },
      { long: 2.0, over: 0.16, pose: (t) => place(twirl(t), yaw + PI * 3 * ease((t - 0.1) / 0.66), 0, z + (yaw ? -END : END)) },
    ];
    dance('moon', [...half(0, 0), ...half(PI, END)]);
  }

  // ------------------------------------------------------------------ the robot: every joint by itself, stopping dead
  {
    const Q = 0.36;
    // the forearm hangs from a level upper arm, or stands on it; `f` swings it like a pendulum
    const hung = (s: number, f = 0): Limb => ({ upper: [s, 0.02, 0.06], lower: [f, -1, 0.08], end: [f, -1, 0.08], palm: [0, 0, -1], grip: 0 }), stood = (s: number, f = 0): Limb => ({ upper: [s, 0.02, 0.06], lower: [f, 1, 0.08], end: [f, 1, 0.08], palm: [0, 0, 1], grip: 0 });
    const tray = (s: number): Limb => ({ upper: [0.14 * s, -1, 0.05], lower: [0.02 * s, 0, 1], end: [0, 0, 1], palm: [-s, 0, 0], grip: 0 }), down = (s: number): Limb => ({ upper: [0.2 * s, -1, 0], lower: [0.06 * s, -1, 0.06], end: [0, -1, 0.05], palm: [-s, 0, 0], grip: 0 });
    const frame = (yaw: number, look: number, tilt = 0, dy = -0.03): Body => ({ hips: { yaw: yaw * 0.35, dy, roll: tilt * 0.3, x: tilt * 0.12 }, l: { x: 0.07, out: 0.15, heel: tilt < 0 ? 0.3 : 0 }, r: { x: -0.07, out: 0.15, heel: tilt > 0 ? 0.3 : 0 }, spine: [0, yaw * 0.65, -tilt], head: [0, look, 0] });
    const off = (k: number, swing: number): Body => ({ hips: { dy: -0.03 - 0.1 * k, z: -0.1 * k, pitch: 0.5 * k }, l: { x: 0.07 }, r: { x: -0.07 }, spine: [0.9 * k, 0, 0], head: [0.55 * k, 0, 0], ...arms(() => ({ upper: [swing * 0.7, -1, 0.1], lower: [swing, -1, 0.05], end: [swing * 1.2, -1, 0.05], palm: [0, 0, -1], grip: 0.05 })) });
    const poses: [number, Body][] = [
      [1, { ...frame(0, 0), armL: hung(1), armR: hung(-1) }], [1, { ...frame(0, 0.7), armL: hung(1, 0.5), armR: hung(-1, 0.5) }], [0.6, { ...frame(0, 0.7), armL: hung(1, -0.35), armR: hung(-1, -0.35) }], [0.6, { ...frame(0, -0.7), armL: hung(1, 0.2), armR: hung(-1, 0.2) }],
      [1, { ...frame(0, -0.7, 0.14), armL: stood(1), armR: hung(-1) }], [1, { ...frame(0, 0.7, -0.14), armL: hung(1), armR: stood(-1) }], [0.6, { ...frame(0, 0, 0.14), armL: stood(1), armR: hung(-1) }], [0.6, { ...frame(0, 0, 0), armL: stood(1), armR: stood(-1) }],
      [1, { ...frame(0, 0), armL: tray(1), armR: tray(-1) }], [1, { ...frame(1.15, 0), armL: turnLimb(tray(1), turnV(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 1.15))), armR: turnLimb(tray(-1), turnV(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 1.15))) }],
      [0.7, { ...frame(1.15, -1.1), armL: turnLimb(tray(1), turnV(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 1.15))), armR: down(-1) }], [1, { ...frame(-1.15, 0), armL: down(1), armR: turnLimb(tray(-1), turnV(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -1.15))) }],
      [0.7, { ...frame(-1.15, 1.1), armL: stood(1), armR: down(-1) }], [1, { ...frame(0, 0), armL: stood(1), armR: tray(-1) }],
      [1.4, off(1, 0.25)], [0.7, off(1, -0.2)], [0.7, off(0.95, 0.12)], [0.5, off(0.66, 0)], [0.5, off(0.33, 0)], [0.6, off(0, 0)],
    ];
    const beats: Beat[] = []; let t = 0;
    for (const [n, b] of [...poses, poses[0]]) { beats.push([t, b, b === poses[14][1] ? 'ease' : 'tick']); t += n * Q; }
    const long = beats[beats.length - 1][0];
    // (each length is how long a pose takes to come and stand; the last is the first again)
    dance('robot', [{ long, pose: line(beats, 'tick') }], { sharp: true });
  }

  // ------------------------------------------------------------------ on the floor
  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
  /** Down on the feet with both hands on the ground in front. */
  const low = (lift = 0): BodyPose => at({ hips: { y: 0.34, z: -0.14, pitch: 0.6 }, l: { x: 0.05, z: -0.05, heel: 0.45, out: 0.3 }, r: { x: -0.05, z: -0.05, heel: 0.45, out: 0.3 }, spine: [0.4, 0, 0], head: [-0.65, 0, 0], ...both((s) => ({ at: [0.24 * s, FLOOR + lift, 0.34], bend: [0.9 * s, 0.1, -0.5], end: [0.15 * s, -0.08, 1], palm: [0, -1, 0], grip: 0 })) });
  const crouch: Body = { hips: { y: H - 0.42, z: -0.12, pitch: 0.4 }, l: { x: 0.06, heel: 0.2, out: 0.3 }, r: { x: -0.06, heel: 0.2, out: 0.3 }, spine: [0.4, 0, 0], head: [-0.4, 0, 0], ...arms((s) => ({ upper: [0.4 * s, -0.75, 0.55], lower: [0.1 * s, -0.7, 0.7], grip: 0.1 })) };
  const floorHand = (s: number, x: number, z: number, y = 0): { at: V3; bend: V3 } => ({ at: [x, FLOOR + y, z], bend: [0.8 * s, 0.25, -0.6] });
  const flatHand = (s: number, yaw = 0): Limb => ({ upper: [0, -1, 0], lower: [0, -1, 0], end: turnV(new THREE.Quaternion().setFromAxisAngle(Y, yaw))([0.25 * s, -0.08, 1]), palm: [0, -1, 0], grip: 0 });

  /** One leg sweeping all the way round while the other foot and the hands hop over it. */
  const sweep = (t: number, turn: number): BodyPose => {
    const a = (t / turn) * TAU, front = Math.max(0, Math.sin(a)) ** 3, under = Math.max(0, Math.cos(a - PI * 1.22)) ** 4, hop = 0.15 * under, up = 0.16 * front;
    const hips: Hips = { x: 0.06 + 0.03 * Math.cos(a), y: 0.35 + 0.05 * under + 0.03 * front, z: -0.14 - 0.05 * front, pitch: 0.5 - 0.28 * front, yaw: 0.42 * Math.sin(a - 0.5), roll: 0.12 * Math.cos(a) };
    const b = body({ hips, l: { x: 0.03, z: -0.02, y: hop, heel: 0.5 }, r: {}, spine: [0.4 - 0.12 * front, -0.2 * Math.sin(a - 0.5), 0], head: [-0.55, 0, 0] });
    const leg: V3 = [-0.8 * Math.cos(a) * (Math.cos(a) < 0 ? 0.92 : 1), ANKLE + 0.02, 0.86 * Math.sin(a) - 0.12];
    return full(rig.reach({ ...b, armL: flatHand(1), armR: flatHand(-1), legR: { upper: [0, -1, 0], lower: [0, -1, 0], end: [-0.5 * Math.cos(a), 0.45, 0.5 * Math.sin(a) + 0.35] } }, {
      armL: floorHand(1, 0.25, 0.36, up), armR: floorHand(-1, -0.2, 0.36, up), legR: { at: leg, bend: [0, 1, 0.1] },
    }));
  };

  /** The windmill: rolling round on shoulders and back with the legs wide open. */
  const mill = (a: number): BodyPose => {
    const q = new THREE.Quaternion().setFromAxisAngle(Y, a), c = Math.cos(a), rise = lerp(0.52, 0.3, (1 - c) / 2);
    q.multiply(new THREE.Quaternion().setFromAxisAngle(X, -(PI / 2 + rise))).multiply(new THREE.Quaternion().setFromAxisAngle(Y, a));
    const f = turnV(q), fold = lerp(-0.02, 0.42, (1 + c) / 2), leg = (s: number): Limb => ({ upper: f([0.72 * s, -0.8, fold]), lower: f([0.78 * s, -0.86, fold - 0.12]), end: f([0.7 * s, -0.9, 0.25]) });
    const face = smoothstep(-c, 0.15, 0.75);
    let p: BodyPose = full({
      hips: { x: 0, y: 0, z: 0, ...angles(q) }, spine: [lerp(-0.12, 0.38, (1 + c) / 2), 0, 0], head: [lerp(-0.5, 0.55, (1 + c) / 2), 0, 0], legL: leg(1), legR: leg(-1),
      ...arms((s) => ({ upper: f([0.42 * s, -0.8, 0.5]), lower: f([-0.62 * s, 0.05, 0.6]), end: f([-0.7 * s, 0.35, 0.3]), palm: f([0, -0.2, -1]), grip: 0.3 })),
    });
    p = pin(p, ['upperarm_l', 'upperarm_r'], [-0.06 * Math.sin(a), lerp(0.36, 0.19, (1 + c) / 2), -0.06 * Math.cos(a)]);
    p = clear(p, [Math.sin(a), 0, Math.cos(a)], 0.12);
    if (face > 0) {
      const g = rig.frames(p, true), hand = (s: number) => { const m = g.get(s > 0 ? 'upperarm_l' : 'upperarm_r')!.p, w = f([0.06 * s, -0.16, 0]); return { at: [m.x + w[0], FLOOR, m.z + w[2]] as V3, bend: f([0.8 * s, -0.7, -0.4]) }; };
      const down = full(rig.reach({ ...p, armL: { ...flatHand(1), end: f([0.1, 1, 0]) }, armR: { ...flatHand(-1), end: f([-0.1, 1, 0]) } }, { armL: hand(1), armR: hand(-1) }));
      p = { ...p, armL: mixLimb(p.armL!, down.armL!, face), armR: mixLimb(p.armR!, down.armR!, face) };
    }
    return p;
  };

  /** Upside down on the right hand, one knee bent, the other leg thrown out. */
  const freeze = (w: number): BodyPose => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(PI - 0.12, 0.35 + w * 0.05, 0.3 + w * 0.03, 'YXZ')), f = turnV(q);
    let p: BodyPose = full({
      hips: { x: 0, y: 0, z: 0, ...angles(q) }, spine: [-0.12, 0.1, -0.22], head: [-0.4, 0, 0.1],
      legL: { upper: f([0.75, -0.75, 0.25]), lower: f([0.8, -0.7, 0.05]), end: f([0.75, -0.75, 0.2]) }, legR: { upper: f([-0.5, -0.45, 0.85]), lower: f([0.35, -0.75, -0.6]), end: f([0.2, -0.95, 0]) },
      armL: { upper: f([0.95, 0.05, 0.1]), lower: f([-0.35, -0.85, 0.1]), end: f([-0.6, -0.7, 0.1]), palm: f([-0.6, 0.5, -0.4]), grip: 0.4 }, armR: { upper: [0, 1, 0], lower: [0, 1, 0], end: [-0.3, -0.05, 1], palm: [0, -1, 0], grip: 0 },
    });
    p = pin(p, ['upperarm_r', 'upperarm_r'], [0.02 * w, FLOOR + ARM * 0.985, 0.06]);
    return full(rig.reach(p, { armR: { at: [0, FLOOR, 0.05], bend: [-0.7, 0.1, -0.7] } }));
  };

  {
    const B = 0.44;
    // toprock: a kick across, a step back, the arms opening and closing
    const kick: Body = { hips: { x: 0.07, dy: -0.06, yaw: 0.2, pitch: -0.04 }, l: { x: 0.02 }, r: { x: 0.2, y: 0.17, z: 0.34, heel: -0.3, out: -0.1 }, spine: [0.16, -0.22, 0], head: [0, 0.05, 0], ...arms((s) => ({ upper: [0.4 * s, -0.7, 0.5], lower: [-0.75 * s, 0.12, 0.6], grip: 0.75 })) };
    const open: Body = { hips: { dy: -0.11, z: -0.04, yaw: -0.12, pitch: 0.06 }, l: { x: 0.06, z: 0.1, heel: 0.1 }, r: { x: -0.14, z: -0.22, heel: 0.5, out: 0.3 }, spine: [0.08, 0.16, 0], head: [-0.04, 0, 0], ...arms((s) => ({ upper: [0.9 * s, -0.4, 0.1], lower: [0.75 * s, 0.25, 0.55], grip: 0.3 })) };
    const rock = line([[0, open], [B, kick], [B * 2, flip(open)], [B * 3, flip(kick)], [B * 4, open]]);
    const flow = 0.74, turns = 3, spinAt = (t: number) => -PI * 0.62 + (t / flow) * TAU;
    dance('break', [
      { long: B * 6, over: 0.35, pose: (t) => rock(t % (B * 4)) },
      { long: 0.42, over: 0.12, pose: (t) => mix(at(crouch), low(), ease(t / 0.4)) },
      { long: 1.56, over: 0.22, arc: 0.08, pose: (t) => sweep(t, 0.78) },
      { long: flow * turns, over: 0.3, pose: (t) => mill(spinAt(t)) },
      { long: 1.55, over: 0.36, pose: (t) => freeze(Math.sin(t * 6) * smoothstep(t, 0.3, 0.6)) },
      { long: 0.5, over: 0.4, pose: () => low() },
      { long: 0.6, over: 0.34, pose: line([[0, crouch], [0.32, open], [0.6, open]]) },
    ]);
  }

  // ------------------------------------------------------------------ flares: on the hands, the legs flying round in a wide V
  {
    const flare = (a: number): BodyPose => {
      const dir = new THREE.Vector3(Math.sin(a), 0.06 + 0.1 * Math.abs(Math.sin(a)), Math.cos(a)).normalize(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir), f = turnV(q);
      const axis = new THREE.Vector3(0, -1, 0).cross(dir).normalize(), back = -0.92, front = (1 + Math.cos(a)) / 2;
      const leg = (s: number): Limb => ({ upper: f([0.74 * s, -0.7, 0.1]), lower: f([0.78 * s, -0.72, 0.0]), end: f([0.72 * s, -0.78, 0.12]) });
      let p: BodyPose = full({ hips: { x: 0, y: 0, z: 0, ...angles(q) }, spine: [axis.x * back, 0, axis.z * back], head: [lerp(-0.45, 0.25, front), 0, 0], legL: leg(1), legR: leg(-1), ...arms((s) => ({ upper: [0.5 * s, -0.6, 0.1], lower: [0.3 * s, -0.8, 0.3], end: [0.2 * s, -0.3, 0.9], palm: [0, -1, 0.2], grip: 0 })) });
      p = pin(p, ['upperarm_l', 'upperarm_r'], [-0.15 * Math.sin(a), FLOOR + ARM * 0.93, -0.13 * Math.cos(a) + 0.02]);
      p = clear(p, [Math.sin(a), 0, Math.cos(a)], 0.13);
      // the hand on the side the legs come through goes up for a moment
      const free = (s: number) => smoothstep(Math.cos(a - (s * PI) / 2), 0.35, 0.8);
      const down = full(rig.reach({ ...p, armL: flatHand(1, 0.5), armR: flatHand(-1, -0.5) }, { armL: { at: [0.27, FLOOR, 0], bend: [0.7, 0.1, -0.7] }, armR: { at: [-0.27, FLOOR, 0], bend: [-0.7, 0.1, -0.7] } }));
      const up = full(rig.reach({ ...p, armL: { ...flatHand(1, 0.5), end: [0.5, 0.1, 0.8] }, armR: { ...flatHand(-1, -0.5), end: [-0.5, 0.1, 0.8] } }, { armL: { at: [0.3, 0.62, 0.36], bend: [0.7, -0.6, -0.3] }, armR: { at: [-0.3, 0.62, 0.36], bend: [-0.7, -0.6, -0.3] } }));
      return { ...p, armL: mixLimb(down.armL!, up.armL!, free(1)), armR: mixLimb(down.armR!, up.armR!, free(-1)) };
    };
    const turn = 0.72, n = 5;
    const show: Body = { hips: { dy: -0.05, x: 0.06, roll: 0.05, yaw: 0.15 }, l: { x: 0.06, out: 0.35 }, r: { x: -0.16, z: 0.1, out: 0.5, heel: 0.25 }, spine: [-0.1, 0.05, -0.06], head: [-0.12, -0.1, 0.05], armL: { upper: [0.7, 0.72, 0.1], lower: [0.55, 0.85, 0.1], end: [0.5, 0.9, 0.1], palm: [-0.4, 0.2, 1], grip: 0 }, armR: { upper: [-0.85, -0.3, 0.1], lower: [-0.8, 0.0, 0.5], end: [-0.7, 0.05, 0.6], palm: [0, 1, 0.3], grip: 0 } };
    const ready: Body = { hips: { dy: -0.05 }, l: { x: 0.08, out: 0.3 }, r: { x: -0.08, out: 0.3 }, spine: [0.08, 0, 0], head: [-0.02, 0, 0], ...arms((s) => ({ upper: [0.45 * s, -0.9, -0.2], lower: [0.2 * s, -0.7, 0.6], grip: 0.2 })) };
    dance('flare', [
      { long: 0.75, over: 0.3, pose: line([[0, ready], [0.4, crouch], [0.75, crouch]]) },
      { long: 0.34, over: 0.3, pose: () => low() },
      { long: turn * n, over: 0.3, arc: 0.1, pose: (t) => flare(-PI / 2 - 0.5 + (t / turn) * TAU) },
      { long: 0.42, over: 0.34, arc: 0.1, pose: () => low() },
      { long: 1.9, over: 0.34, pose: line([[0, crouch], [0.42, show], [1.1, { ...show, head: [-0.16, -0.12, 0.08] }], [1.9, show]]) },
    ]);
  }

  // ------------------------------------------------------------------ shuffling: the running man, the T-step out to the side and back, a turn
  {
    const T = 0.235;
    const pump = (s: number, k: number): Limb => ({ upper: [0.25 * s, -0.75, 0.62 * k], lower: [-0.05 * s, 0.25 + 0.3 * k, 0.85], grip: 0.85 });
    const knee: Body = { hips: { dy: -0.04, pitch: 0.08, yaw: 0.2 }, l: { z: -0.08, heel: 0.3 }, r: { y: 0.42, z: 0.3, heel: 0.5 }, spine: [0.1, -0.42, 0], head: [-0.04, 0.12, 0], armL: pump(1, 1), armR: pump(-1, -0.9) };
    const slide: Body = { hips: { dy: -0.13, pitch: 0.1 }, l: { z: -0.32, heel: 0.5 }, r: { z: 0.26 }, spine: [0.1, 0.05, 0], head: [-0.05, 0, 0], armL: pump(1, 0.4), armR: pump(-1, -0.3) };
    const run = line([[0, slide], [T, flip(knee)], [T * 2, flip(slide)], [T * 3, knee], [T * 4, slide]]);
    // to the side on one foot that turns on heel and toe by turns; the other knee swings in and out
    const tee = (s: number, i: number): Body => {
      const out = i % 2 ? 1 : -1, x = s * 0.17 * i, b: Body = {
        hips: { x: x + 0.05, dy: -0.07 - 0.03 * out, yaw: -0.14 * out, roll: 0.05 * out }, l: { x, out: 0.1 + 0.62 * out, heel: out < 0 ? 0.12 : 0 }, r: { x: x + (out > 0 ? -0.24 : 0.06), y: out > 0 ? 0.13 : 0.3, z: out > 0 ? 0.14 : 0.16, out: out > 0 ? 0.75 : -0.3, heel: 0.25, knee: [out > 0 ? -0.8 : 0.45, 0, 1] },
        spine: [0.06, 0.1 * out, -0.06 * out], head: [0, 0.1 * s, 0], ...arms((q) => ({ upper: [(out > 0 ? 0.85 : 0.35) * q, -0.55, 0.3], lower: [(out > 0 ? 0.5 : -0.7) * q, 0.25, 0.7], grip: 0.6 })),
      };
      return b;
    };
    const there = line(Array.from({ length: 5 }, (_, i): Beat => [T * i, tee(1, i)])), back = line(Array.from({ length: 5 }, (_, i): Beat => { const b = flip(tee(1, i)), m = 0.68; return [T * i, { ...b, hips: { ...b.hips, x: (b.hips!.x ?? 0) + m }, l: { ...b.l, x: (b.l!.x ?? 0) + m }, r: { ...b.r, x: (b.r!.x ?? 0) + m } }]; }));
    const tight: Body = { hips: { dy: 0 }, l: { x: -0.05, heel: 0.55, out: 0 }, r: { x: 0.05, heel: 0.55, out: 0 }, spine: [-0.02, 0, 0], ...arms((s) => ({ upper: [0.4 * s, -0.8, 0.4], lower: [-0.75 * s, 0.25, 0.6], grip: 0.7 })) };
    const star: Body = { hips: { dy: -0.14 }, l: { x: 0.2, out: 0.5 }, r: { x: -0.2, out: 0.5 }, spine: [0.02, 0, 0], head: [-0.08, 0, 0], ...arms((s) => ({ upper: [0.8 * s, -0.6, 0.15], lower: [0.75 * s, -0.55, 0.35], palm: [0, -0.5, 1], grip: 0 })) };
    const round = line([[0, { ...tight, hips: { dy: -0.1 } }], [0.1, tight], [0.5, tight], [0.66, star], [T * 4, star]]);
    dance('shuffle', [
      { long: T * 8, over: 0.14, pose: (t) => run(t % (T * 4)) },
      { long: T * 4, over: 0.12, pose: there }, { long: T * 4, over: 0.12, pose: back },
      { long: T * 8, over: 0.14, pose: (t) => run(t % (T * 4)) },
      { long: T * 4, over: 0.1, pose: (t) => place(round(t), TAU * ease(t / 0.52)) },
    ]);
  }

  // ------------------------------------------------------------------ 科目三: ankles rolling, hips swinging, the hands turning over in front
  {
    const T = 0.42;
    // weight on one side (s 1: the left), the other calf flicked out, both hands turned over towards that side
    const twist = (s: number): Body => {
      const b: Body = {
        hips: { x: 0.15, dy: -0.1, roll: 0.21, yaw: -0.24 }, l: { x: 0.03, out: 0.45 }, r: { x: -0.26, y: 0.2, z: -0.16, heel: 0.75, out: 0.55, knee: [0.55, 0, 1] },
        spine: [0.06, 0.3, -0.24], head: [0.02, -0.1, 0.12],
        L: { at: [0.36, H + 0.24, 0.3], bend: [0.8, -0.9, -0.2], end: [0.75, 0.35, 0.55], palm: [0.2, 0.95, -0.25], grip: 0.08 }, R: { at: [0.06, H + 0.17, 0.36], bend: [-0.7, -0.8, 0], end: [0.85, -0.25, 0.4], palm: [0.05, -1, 0.1], grip: 0.08 },
      };
      return s > 0 ? b : flip(b);
    };
    // through the middle: low, both feet turned out, the wrists rolling past each other
    const mid = (s: number): Body => ({
      hips: { x: 0.0, dy: -0.17, yaw: 0.1 * s }, l: { x: 0.05, out: s > 0 ? 0.7 : -0.1, heel: 0.12 }, r: { x: -0.05, out: s > 0 ? -0.1 : 0.7, heel: 0.12 }, spine: [0.1, 0, 0], head: [0.08, 0, 0],
      ...both((q) => ({ at: [0.1 * q, H + 0.2 + 0.07 * q * s, 0.36], bend: [0.9 * q, -0.7, -0.1], end: [-0.45 * q, -0.45 * q * s, 0.8], palm: [-0.3 * q, -0.8, -0.35], grip: 0.25 })),
    });
    // one hand up at the ear and the other sweeping low, the knee swinging across
    const show = (s: number, k: number): Body => {
      const b: Body = {
        hips: { x: 0.08, dy: -0.08 - 0.06 * k, roll: 0.14 - 0.06 * k, yaw: 0.3 * k - 0.1 }, l: { x: 0.03, out: 0.4 }, r: { x: lerp(-0.12, 0.12, k), y: 0.16, z: lerp(0.1, 0.24, k), heel: 0.5, out: lerp(0.4, -0.3, k), knee: [lerp(-0.6, 0.6, k), 0, 1] },
        spine: [0.02, -0.18 * k, -0.18], head: [-0.03, 0.12, 0.1],
        L: { at: [0.3 - 0.05 * k, SHOULDER + 0.22 + 0.05 * k, 0.16], bend: [1, -0.3, -0.1], end: [-0.4 + 0.8 * k, 0.8, 0.2], palm: [0.5 - k, 0.45, 0.8], grip: 0.08 }, R: { at: [lerp(-0.42, 0.08, k), H + 0.02, lerp(0.12, 0.36, k)], bend: [-0.8, -0.6, -0.3], end: [lerp(-0.7, 0.8, k), -0.45, 0.45], palm: [0.1, -0.9, lerp(0.4, -0.3, k)], grip: 0.08 },
      };
      return s > 0 ? b : flip(b);
    };
    const first: Beat[] = [], second: Beat[] = [];
    for (let i = 0; i <= 8; i++) { const s = i % 2 ? -1 : 1; first.push([T * i, twist(s)]); if (i < 8) first.push([T * (i + 0.5), mid(s)]); }
    for (let i = 0; i <= 8; i++) second.push([T * i, show(i % 8 < 4 ? 1 : -1, i % 2)]);
    dance('kemu', [{ long: T * 8, over: 0.2, pose: line(first) }, { long: T * 8, over: 0.2, pose: line(second) }]);
  }

  // ------------------------------------------------------------------ the floss: straight arms past the front and the back, the hips the other way
  {
    const T = 0.235;
    // both hands to one side (s 1: the left); `ahead` is the arm that passes in front of the body
    const pull = (s: number, ahead: number): Body => ({
      hips: { x: -0.16 * s, dy: -0.07, roll: -0.2 * s, yaw: 0.05 * s }, l: { x: 0.08, out: 0.25 }, r: { x: -0.08, out: 0.25 }, spine: [0.03, 0, 0.22 * s], head: [0, 0, -0.03 * s],
      ...arms((q) => { const z = q === ahead ? 0.42 : -0.3, x = q === s ? 0.82 * s : 0.5 * s; return { upper: [x, -0.85, q === s ? 0.12 : z], lower: [x * 1.05, -0.8, q === s ? 0.1 : z * 0.75], end: [x, -0.85, z * 0.4], palm: [0, 0.1, -1], grip: 0.95 }; }),
    });
    const order: [number, number][] = [[1, -1], [-1, 1], [1, 1], [-1, 1], [1, -1], [-1, -1]], beats: Beat[] = order.map(([s, a], i) => [T * i, pull(s, a)]);
    const one = line([...beats, [T * 6, beats[0][1]]]);
    const roll: Body = { hips: { dy: -0.12 }, l: { x: 0.08 }, r: { x: -0.08 }, spine: [0.12, 0, 0], ...arms((s) => ({ upper: [0.3 * s, -0.8, 0.5], lower: [-0.6 * s, 0.1, 0.75], grip: 0.9 })) };
    const point = (s: number): Body => { const b: Body = { hips: { x: 0.09, dy: -0.06, roll: 0.08, yaw: 0.12 }, l: { x: 0.08, out: 0.3 }, r: { x: -0.1, heel: 0.4 }, spine: [-0.05, 0.1, -0.08], head: [-0.1, 0.35, 0], armL: { upper: [0.75, 0.6, 0.2], lower: [0.75, 0.62, 0.2], palm: [0, -0.6, 0.6], grip: 0.95, point: true }, armR: { upper: [-0.6, -0.65, -0.1], lower: [0.55, -0.4, 0.55], grip: 0.8 } }; return s > 0 ? b : flip(b); };
    dance('floss', [{ long: T * 24, over: 0.14, pose: (t) => one(t % (T * 6)) }, { long: T * 8, over: 0.12, pose: line([[0, roll], [T * 2, point(1), 'snap'], [T * 3, roll], [T * 5, point(-1), 'snap'], [T * 6, roll], [T * 8, point(1), 'snap']]) }]);
  }
  return out;
}
