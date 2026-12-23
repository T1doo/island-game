import * as THREE from 'three';
import { ACT_CUES } from './acts';
import { standing } from './moves';
import { surfClips } from './surfPoses';

/**
 * Hand-authored poses for actions the animation library lacks (tree climbing, sunbathing, waving...).
 * A pose says where each limb segment points, in character space: +X is the character's left, +Y up, +Z forward.
 * PoseRig turns poses into bone rotations for a particular skeleton, and key-framed poses into AnimationClips.
 */
export type V3 = [number, number, number];
export interface Limb { upper: V3; lower: V3; end?: V3; grip?: number; /** keep the index finger straight while the others close */ point?: boolean; /** keep the thumb straight */ thumb?: boolean; /** arms: which way the palm faces */ palm?: V3; /** arms: which way a stick held in the fist points (out of the thumb side); `end` is then the way the knuckles point */ stick?: V3 }
/** Where a foot stands, as an offset (metres) from where it is at rest; `out` turns the toes outwards, `heel` lifts the heel (radians). */
export interface Foot { x?: number; y?: number; z?: number; out?: number; heel?: number; knee?: V3 }
export type Hips = NonNullable<BodyPose['hips']>;
export interface BodyPose {
  /** pelvis: y is the absolute height above the feet origin (default: standing height + dy); angles in radians */
  hips?: { x?: number; y?: number; dy?: number; z?: number; pitch?: number; yaw?: number; roll?: number };
  spine?: V3;      // pitch (+ forward), yaw (+ left), roll, spread over the three spine bones
  head?: V3;       // same, relative to the chest
  shrug?: number;  // both shoulders lifted (radians)
  armL?: Limb; armR?: Limb; legL?: Limb; legR?: Limb;
}
export interface Key { t: number; pose: BodyPose }

interface RestBone { name: string; parent: string | null; localQ: THREE.Quaternion; worldQ: THREE.Quaternion; worldP: THREE.Vector3 }

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const vec = (v: V3) => new THREE.Vector3(v[0], v[1], v[2]).normalize();
const euler = (v: V3 | undefined, k = 1) => new THREE.Quaternion().setFromEuler(new THREE.Euler((v?.[0] ?? 0) * k, (v?.[1] ?? 0) * k, (v?.[2] ?? 0) * k, 'YXZ'));
const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

export const mirrorPose = (p: BodyPose): BodyPose => {
  const mv = (v: V3): V3 => [-v[0], v[1], v[2]];
  const ml = (l?: Limb): Limb | undefined => l && { upper: mv(l.upper), lower: mv(l.lower), end: l.end && mv(l.end), grip: l.grip, point: l.point, thumb: l.thumb, palm: l.palm && mv(l.palm), stick: l.stick && mv(l.stick) };
  const ma = (v?: V3): V3 | undefined => v && [v[0], -v[1], -v[2]];
  return {
    hips: p.hips && { ...p.hips, x: -(p.hips.x ?? 0), yaw: -(p.hips.yaw ?? 0), roll: -(p.hips.roll ?? 0) },
    spine: ma(p.spine), head: ma(p.head), armL: ml(p.armR), armR: ml(p.armL), legL: ml(p.legR), legR: ml(p.legL),
  };
};

/** Middle of a closed fist, metres from the hand bone: out of the palm, and along the fingers. */
export const FIST = { off: 0.035, along: 0.085 };

/**
 * World rotation of a hand bone holding a stick: `stick` is the way it points out of the thumb side of the fist, `knuckles`
 * roughly the way the knuckles face (made square to the stick). In the bone the fingers run along +Y and the thumb is on +Z.
 */
export function fistRotation(stick: THREE.Vector3, knuckles: THREE.Vector3, out = new THREE.Quaternion()): THREE.Quaternion {
  const z = stick.clone().normalize(), y = knuckles.clone().addScaledVector(z, -knuckles.dot(z)).normalize();
  return out.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z));
}

/** The part of rotation `q` that turns about `axis` (a unit vector), as an angle in -π..π. */
export function twistAngle(q: THREE.Quaternion, axis: THREE.Vector3): number {
  const a = 2 * Math.atan2(q.x * axis.x + q.y * axis.y + q.z * axis.z, q.w);
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** How a hand holds something, in character space: the middle of the fist, and the way the stick in it points. */
export interface Grip { at: V3; stick: V3; knuckles: V3; /** the way the elbow points */ bend: V3; /** how far the fingers close, 0..1 */ curl: number }

const RELAXED_ARM = (s: number): Limb => ({ upper: [0.2 * s, -1, 0.02], lower: [0.1 * s, -1, 0.22], grip: 0.25 });
const STANDING_LEG = (s: number): Limb => ({ upper: [0.03 * s, -1, 0.02], lower: [0, -1, -0.04] });

export class PoseRig {
  private bones = new Map<string, RestBone>();
  private order: string[] = []; private large: string[] = [];
  readonly pelvisHeight: number;

  /** @param model the untouched model in its bind pose  @param fist finger rotations of a closed hand */
  constructor(model: THREE.Object3D, private fist: Map<string, THREE.Quaternion>) {
    model.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(model.matrixWorld).invert();
    const m = new THREE.Matrix4(), s = new THREE.Vector3();
    model.traverse((o) => {
      if (!(o as THREE.Bone).isBone || o.name.includes('leaf')) return;
      const worldQ = new THREE.Quaternion(), worldP = new THREE.Vector3();
      m.multiplyMatrices(inv, o.matrixWorld).decompose(worldP, worldQ, s);
      const parent = o.parent && (o.parent as THREE.Bone).isBone ? o.parent.name : null;
      this.bones.set(o.name, { name: o.name, parent, localQ: o.quaternion.clone(), worldQ, worldP });
      this.order.push(o.name);
    });
    this.large = this.order.filter((n) => !/^(index|middle|ring|pinky|thumb)_/.test(n));
    this.pelvisHeight = this.bones.get('pelvis')!.worldP.y;
  }

  private dir(from: string, to: string): THREE.Vector3 {
    return this.bones.get(to)!.worldP.clone().sub(this.bones.get(from)!.worldP).normalize();
  }

  /** Bone rotations (local) and pelvis position (local to the root bone) for a pose. */
  solve(pose: BodyPose, order = this.order): { quats: Map<string, THREE.Quaternion>; pelvis: THREE.Vector3 } {
    const F = new Map<string, THREE.Quaternion>();        // character-space rotation of each bone away from its rest orientation
    const local = new Map<string, THREE.Quaternion>();    // finger overrides
    const h = pose.hips ?? {};
    const fHips = euler([h.pitch ?? 0, h.yaw ?? 0, h.roll ?? 0]);
    F.set('root', new THREE.Quaternion());
    F.set('pelvis', fHips);
    let f = fHips;
    for (const b of ['spine_01', 'spine_02', 'spine_03']) { f = f.clone().multiply(euler(pose.spine, 1 / 3)); F.set(b, f); }
    const chest = f;
    F.set('neck_01', chest.clone().multiply(euler(pose.head, 0.4)));
    F.set('Head', F.get('neck_01')!.clone().multiply(euler(pose.head, 0.6)));

    if (pose.shrug) { F.set('clavicle_l', chest.clone().multiply(euler([0, 0, pose.shrug]))); F.set('clavicle_r', chest.clone().multiply(euler([0, 0, -pose.shrug]))); }

    const limb = (parentF: THREE.Quaternion, names: [string, string, string], tip: string, l: Limb, bend: THREE.Vector3, side: string) => {
      const [up, lo, end] = names;
      const dU = vec(l.upper), dL = vec(l.lower);
      const fu = new THREE.Quaternion().setFromUnitVectors(this.dir(up, lo).applyQuaternion(parentF), dU).multiply(parentF);
      // twist the upper segment so its hinge (elbow / knee) lines up with where the lower segment goes
      const want = dL.clone().addScaledVector(dU, -dL.dot(dU));
      const k = smooth((want.length() - 0.05) / 0.3);
      if (k > 0) {
        const cur = bend.clone().applyQuaternion(fu); cur.addScaledVector(dU, -cur.dot(dU)).normalize();
        want.normalize();
        const ang = Math.atan2(new THREE.Vector3().crossVectors(cur, want).dot(dU), cur.dot(want));
        fu.premultiply(new THREE.Quaternion().setFromAxisAngle(dU, ang * k));
      }
      const fl = new THREE.Quaternion().setFromUnitVectors(this.dir(lo, end).applyQuaternion(fu), dL).multiply(fu);
      const fe = l.end ? new THREE.Quaternion().setFromUnitVectors(this.dir(end, tip).applyQuaternion(fl), vec(l.end)).multiply(fl) : fl.clone();
      if (l.palm) {
        // turn the hand about its own length until the palm faces the given way (in the bone, the palm looks along +X on the left hand, -X on the right)
        const axis = this.dir(end, tip).applyQuaternion(fe);
        const cur = new THREE.Vector3(side === 'r' ? -1 : 1, 0, 0).applyQuaternion(this.bones.get(end)!.worldQ).applyQuaternion(fe);
        const want = vec(l.palm);
        cur.addScaledVector(axis, -cur.dot(axis)).normalize(); want.addScaledVector(axis, -want.dot(axis)).normalize();
        fe.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, Math.atan2(new THREE.Vector3().crossVectors(cur, want).dot(axis), cur.dot(want))));
      }
      if (l.stick) {
        fistRotation(vec(l.stick), vec(l.end ?? l.lower), fe).multiply(this.bones.get(end)!.worldQ.clone().invert());
        // the forearm turns along with the hand, so the wrist does not wring like a cloth
        const turn = twistAngle(fe.clone().multiply(fl.clone().invert()), dL);
        fl.premultiply(new THREE.Quaternion().setFromAxisAngle(dL, turn * 0.55));
      }
      F.set(up, fu); F.set(lo, fl); F.set(end, fe);
      if (l.thumb && l.stick) {        // straight out of the fist, the way the stick would point
        const t = 'thumb_01_' + side;
        F.set(t, new THREE.Quaternion().setFromUnitVectors(this.dir(t, 'thumb_02_' + side).applyQuaternion(fe), vec(l.stick)).multiply(fe));
      }
      if (l.grip !== undefined) {
        for (const [name, q] of this.fist) if (name.endsWith('_' + side) && !(l.thumb && name.startsWith('thumb'))) { const r = this.bones.get(name); if (r) local.set(name, r.localQ.clone().slerp(q, l.point && name.startsWith('index') ? 0 : l.grip)); }
      }
    };
    limb(chest, ['upperarm_l', 'lowerarm_l', 'hand_l'], 'middle_01_l', pose.armL ?? RELAXED_ARM(1), Z, 'l');
    limb(chest, ['upperarm_r', 'lowerarm_r', 'hand_r'], 'middle_01_r', pose.armR ?? RELAXED_ARM(-1), Z, 'r');
    limb(fHips, ['thigh_l', 'calf_l', 'foot_l'], 'ball_l', pose.legL ?? STANDING_LEG(1), Z.clone().negate(), 'l');
    limb(fHips, ['thigh_r', 'calf_r', 'foot_r'], 'ball_r', pose.legR ?? STANDING_LEG(-1), Z.clone().negate(), 'r');

    const world = new Map<string, THREE.Quaternion>(), quats = new Map<string, THREE.Quaternion>();
    for (const name of order) {
      const r = this.bones.get(name)!;
      const pw = r.parent ? world.get(r.parent)! : new THREE.Quaternion();
      const ov = local.get(name);
      let w: THREE.Quaternion;
      if (ov) w = pw.clone().multiply(ov);
      else {
        let fb = F.get(name);
        if (!fb) { fb = (r.parent && F.get(r.parent)) || new THREE.Quaternion(); F.set(name, fb); }
        w = fb.clone().multiply(r.worldQ);
      }
      world.set(name, w);
      quats.set(name, pw.clone().invert().multiply(w));
    }
    const root = this.bones.get('root')!;
    const pelvis = new THREE.Vector3(h.x ?? 0, h.y ?? this.pelvisHeight + (h.dy ?? 0), (h.z ?? 0)).applyQuaternion(root.worldQ.clone().invert());
    return { quats, pelvis };
  }

  /** Where the joints are and how they are turned in a pose, in character space. `large`: without the fingers, which is quicker. */
  frames(pose: BodyPose, large = false): Map<string, { p: THREE.Vector3; q: THREE.Quaternion }> {
    const order = large ? this.large : this.order, { quats, pelvis } = this.solve(pose, order), out = new Map<string, { p: THREE.Vector3; q: THREE.Quaternion }>();
    for (const name of order) {
      const r = this.bones.get(name)!, up = r.parent ? out.get(r.parent)! : null, rp = r.parent ? this.bones.get(r.parent)! : null;
      const local = name === 'pelvis' ? pelvis.clone() : rp ? r.worldP.clone().sub(rp.worldP).applyQuaternion(rp.worldQ.clone().invert()) : r.worldP.clone();
      out.set(name, { p: up ? local.applyQuaternion(up.q).add(up.p) : local, q: up ? up.q.clone().multiply(quats.get(name)!) : quats.get(name)!.clone() });
    }
    return out;
  }

  /** A point given around the head joint of the upright model (metres: left, up, forward), where it ends up in a pose. */
  onHead(pose: BodyPose, offset: V3): V3 {
    const f = this.frames(pose).get('Head')!, rest = this.bones.get('Head')!;
    return new THREE.Vector3(...offset).applyQuaternion(f.q.clone().multiply(rest.worldQ.clone().invert())).add(f.p).toArray() as V3;
  }

  /** Put the fists where they hold something: solves both arms so that the middle of each fist is at its grip. */
  hold(pose: BodyPose, g: { L?: Grip; R?: Grip }): BodyPose {
    const out: BodyPose = { ...pose }, to: Parameters<PoseRig['reach']>[1] = {};
    for (const side of ['L', 'R'] as const) {
      const h = g[side];
      if (!h) continue;
      const q = fistRotation(vec(h.stick), vec(h.knuckles));
      const off = new THREE.Vector3((side === 'L' ? 1 : -1) * FIST.off, FIST.along, 0).applyQuaternion(q);
      out[`arm${side}`] = { upper: [0, -1, 0], lower: [0, -1, 0], end: h.knuckles, stick: h.stick, grip: h.curl };
      to[`arm${side}`] = { at: new THREE.Vector3(...h.at).sub(off).toArray() as V3, bend: h.bend };
    }
    return this.reach(out, to);
  }

  /**
   * Legs for a pose whose feet stay where they are told while the hips move about (dancing, crouching, sitting down).
   * Returns the hips together with both legs, ready to spread into a pose.
   */
  stance(hips: Hips = {}, l: Foot = {}, r: Foot = {}): { hips: Hips; legL: Limb; legR: Limb } {
    const fH = euler([hips.pitch ?? 0, hips.yaw ?? 0, hips.roll ?? 0]);
    const rest = (n: string) => this.bones.get(n)!.worldP;
    const pelvis = new THREE.Vector3(hips.x ?? 0, hips.y ?? this.pelvisHeight + (hips.dy ?? 0), hips.z ?? 0);
    const leg = (side: 'l' | 'r', f: Foot): Limb => {
      const s = side === 'l' ? 1 : -1;
      const hip = rest('thigh_' + side).clone().sub(rest('pelvis')).applyQuaternion(fH).add(pelvis);
      const heel = f.heel ?? 0;
      const ankle = rest('foot_' + side).clone().add(new THREE.Vector3(f.x ?? 0, (f.y ?? 0) + Math.sin(Math.max(0, heel)) * 0.11, f.z ?? 0));
      const l1 = rest('thigh_' + side).distanceTo(rest('calf_' + side)), l2 = rest('calf_' + side).distanceTo(rest('foot_' + side));
      const to = ankle.sub(hip), d = THREE.MathUtils.clamp(to.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.998);
      to.normalize();
      const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
      const fwd = f.knee ? vec(f.knee) : new THREE.Vector3(0.22 * s, 0, 1).applyQuaternion(euler([0, hips.yaw ?? 0, 0])).normalize();
      fwd.addScaledVector(to, -fwd.dot(to)).normalize();
      const knee = to.clone().multiplyScalar(a).addScaledVector(fwd, h);
      const lower = to.clone().multiplyScalar(d).sub(knee);
      const toe = this.dir('foot_' + side, 'ball_' + side).applyQuaternion(euler([heel, (f.out ?? 0.12) * s + (hips.yaw ?? 0) * 0.5, 0]));
      return { upper: knee.toArray() as V3, lower: lower.toArray() as V3, end: toe.toArray() as V3 };
    };
    return { hips, legL: leg('l', l), legR: leg('r', r) };
  }

  /** Where a joint is in the rest pose (character space). */
  at(name: string): V3 { return this.bones.get(name)!.worldP.toArray() as V3; }

  /**
   * Solve arms and legs so that wrists and ankles land on given points (character space, metres above the feet origin).
   * `bend` says which way the elbow or knee points. The limb's hand / foot direction and grip are kept from `pose`.
   */
  reach(pose: BodyPose, to: Partial<Record<'armL' | 'armR' | 'legL' | 'legR', { at: V3; bend: V3 }>>): BodyPose {
    const h = pose.hips ?? {};
    const rest = (n: string) => this.bones.get(n)!.worldP;
    const step = (from: string, name: string, f: THREE.Quaternion, at: THREE.Vector3) => at.clone().add(rest(name).clone().sub(rest(from)).applyQuaternion(f));
    const fH = euler([h.pitch ?? 0, h.yaw ?? 0, h.roll ?? 0]);
    const pelvis = new THREE.Vector3(h.x ?? 0, h.y ?? this.pelvisHeight + (h.dy ?? 0), h.z ?? 0);
    let f = fH, at = pelvis, from = 'pelvis';
    for (const b of ['spine_01', 'spine_02', 'spine_03']) { at = step(from, b, f, at); f = f.clone().multiply(euler(pose.spine, 1 / 3)); from = b; }
    const out: BodyPose = { ...pose };
    for (const key of ['armL', 'armR', 'legL', 'legR'] as const) {
      const t = to[key];
      if (!t) continue;
      const side = key.endsWith('L') ? 'l' : 'r', arm = key.startsWith('arm');
      const names = arm ? ['upperarm_' + side, 'lowerarm_' + side, 'hand_' + side] : ['thigh_' + side, 'calf_' + side, 'foot_' + side];
      const origin = arm ? step('clavicle_' + side, names[0], f, step('spine_03', 'clavicle_' + side, f, at)) : step('pelvis', names[0], fH, pelvis);
      const l1 = rest(names[0]).distanceTo(rest(names[1])), l2 = rest(names[1]).distanceTo(rest(names[2]));
      const dir = new THREE.Vector3(...t.at).sub(origin), d = THREE.MathUtils.clamp(dir.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.995);
      dir.normalize();
      const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), k = Math.sqrt(Math.max(0, l1 * l1 - a * a));
      const bend = vec(t.bend); bend.addScaledVector(dir, -bend.dot(dir)).normalize();
      const mid = dir.clone().multiplyScalar(a).addScaledVector(bend, k);
      out[key] = { ...(pose[key] ?? {}), upper: mid.toArray() as V3, lower: dir.clone().multiplyScalar(d).sub(mid).toArray() as V3 };
    }
    return out;
  }

  /**
   * Bake key-framed poses into a clip. For a loop, repeat the first pose as the last key.
   * By default every key is a pose the body settles into. `flow` moves through the keys without stopping (waves, spins,
   * getting up); `hold` (0..1) reaches each key early and holds it for that share of the interval (poses struck on the beat).
   */
  clip(name: string, keys: Key[], o: { flow?: boolean; hold?: number; loop?: boolean } = {}): THREE.AnimationClip {
    const fps = 30;
    const solved = keys.map((k) => this.solve(k.pose));
    const dur = keys[keys.length - 1].t;
    const frames = Math.max(1, Math.round(dur * fps)) + 1;
    const times = new Float32Array(frames);
    const tracks: THREE.KeyframeTrack[] = [];
    const move = 1 - (o.hold ?? 0);
    const seg = (t: number): [number, number] => {
      let i = 0;
      while (i < keys.length - 2 && t > keys[i + 1].t) i++;
      const span = keys[i + 1] ? keys[i + 1].t - keys[i].t : 1;
      const u = keys[i + 1] ? (t - keys[i].t) / span : 0;
      return [i, o.flow ? THREE.MathUtils.clamp(u, 0, 1) : smooth(u / move)];
    };
    for (let fi = 0; fi < frames; fi++) times[fi] = keys.length > 1 ? (fi / (frames - 1)) * dur : 0;
    // `flow` rounds the corners at the keys by averaging each frame with its neighbours a few times
    const loop = o.loop ?? true;
    const soften = (vals: Float32Array, n: number) => {
      if (!o.flow || frames < 5) return;
      const src = new Float32Array(vals.length);
      for (let pass = 0; pass < 2; pass++) {
        src.set(vals);
        for (let fi = 0; fi < frames; fi++) {
          if (!loop && (fi === 0 || fi === frames - 1)) continue;
          const a = fi === 0 ? frames - 2 : fi - 1, b = fi === frames - 1 ? 1 : fi + 1;
          let dotA = 0, dotB = 0, len = 0;
          for (let c = 0; c < n; c++) { dotA += src[a * n + c] * src[fi * n + c]; dotB += src[b * n + c] * src[fi * n + c]; }
          const sa = n === 4 && dotA < 0 ? -1 : 1, sb = n === 4 && dotB < 0 ? -1 : 1;
          for (let c = 0; c < n; c++) { const v = src[fi * n + c] * 0.5 + (src[a * n + c] * sa + src[b * n + c] * sb) * 0.25; vals[fi * n + c] = v; len += v * v; }
          if (n === 4) { len = Math.sqrt(len) || 1; for (let c = 0; c < 4; c++) vals[fi * 4 + c] /= len; }
        }
      }
    };
    const q = new THREE.Quaternion();
    for (const bone of this.order) {
      const vals = new Float32Array(frames * 4);
      for (let fi = 0; fi < frames; fi++) {
        const [i, u] = seg(times[fi]);
        q.copy(solved[i].quats.get(bone)!);
        if (solved[i + 1]) q.slerp(solved[i + 1].quats.get(bone)!, u);
        q.toArray(vals, fi * 4);
      }
      soften(vals, 4);
      tracks.push(new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, times, vals));
    }
    const pv = new Float32Array(frames * 3), p = new THREE.Vector3();
    for (let fi = 0; fi < frames; fi++) {
      const [i, u] = seg(times[fi]);
      p.copy(solved[i].pelvis);
      if (solved[i + 1]) p.lerp(solved[i + 1].pelvis, u);
      p.toArray(pv, fi * 3);
    }
    soften(pv, 3);
    tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', times, pv));
    return new THREE.AnimationClip(name, Math.max(dur, 1e-3), tracks);
  }
}

/** The custom clips. Names match the animation names the game asks for. */
export function buildPoseClips(rig: PoseRig): THREE.AnimationClip[] {
  const out: THREE.AnimationClip[] = [];
  const loop = (name: string, period: number, a: BodyPose, b: BodyPose) => out.push(rig.clip(name, [{ t: 0, pose: a }, { t: period / 2, pose: b }, { t: period, pose: a }]));

  // ---- climbing: every hand and foot stays on its hold while the body rises past it, then reaches for the next one.
  // One limb moves at a time (right hand, left foot, left hand, right foot), so wherever the climber stops is a real climbing pose.
  // The surface is `wall` metres in front of the feet origin (the game holds the character 0.2 m off rock and trunks).
  interface Hold { x: number; z: number; low: number; high: number; bend: V3 }
  const climbing = (name: string, c: { hand: Hold; foot: Hold; hips: Hips; sway: number; spine: V3; handDir: V3; grip: number; footDir: V3; toeIn: number }) => {
    const n = 24, order = { armR: 0, legL: 0.25, armL: 0.5, legR: 0.75 } as const, moving = 0.3;
    const keys: Key[] = [];
    for (let i = 0; i <= n; i++) {
      const ph = (i % n) / n;
      const at = (limb: keyof typeof order, hold: Hold, s: number): { at: V3; bend: V3; lift: number } => {
        const local = (ph - order[limb] + 1) % 1;
        const u = local < moving ? smooth(local / moving) : 1 - (local - moving) / (1 - moving);
        const off = local < moving ? Math.sin(Math.PI * local / moving) : 0;       // comes off the surface while it reaches
        return { at: [hold.x * s, hold.low + (hold.high - hold.low) * u, hold.z - off * 0.07], bend: [hold.bend[0] * s, hold.bend[1], hold.bend[2]], lift: off };
      };
      const hR = at('armR', c.hand, -1), hL = at('armL', c.hand, 1), fR = at('legR', c.foot, -1), fL = at('legL', c.foot, 1);
      // the hips lean over the foot that carries the weight and the shoulders turn towards the hand that is reaching
      const w = Math.sin(2 * Math.PI * (ph - 0.12)), r = Math.sin(2 * Math.PI * (ph + 0.08));
      const hand = (s: number, t: { lift: number }): Limb => ({ upper: [0, 1, 0], lower: [0, 1, 0], end: [c.handDir[0] * s, c.handDir[1], c.handDir[2]], grip: c.grip * (1 - 0.6 * t.lift) });
      const foot = (s: number): Limb => ({ upper: [0, -1, 0], lower: [0, -1, 0], end: [c.footDir[0] * s, c.footDir[1], c.footDir[2]] });
      const pose: BodyPose = {
        hips: { ...c.hips, x: c.sway * w, roll: (c.hips.roll ?? 0) + 0.07 * w, yaw: 0.06 * r, dy: (c.hips.dy ?? 0) + 0.025 * Math.cos(4 * Math.PI * ph) },
        spine: [c.spine[0], c.spine[1] - 0.12 * r, c.spine[2] - 0.08 * w], head: [-0.42, -0.14 * r, 0],
        armL: hand(1, hL), armR: hand(-1, hR), legL: foot(1), legR: foot(-1),
      };
      keys.push({ t: i / n, pose: rig.reach(pose, { armL: hL, armR: hR, legL: fL, legR: fR }) });
    }
    out.push(rig.clip(name, keys, { flow: true }));
  };
  const H = rig.pelvisHeight;
  climbing('wall', {
    hand: { x: 0.31, z: 0.17, low: H + 0.5, high: H + 0.93, bend: [0.75, -0.6, -0.3] },
    foot: { x: 0.17, z: 0.07, low: 0.0, high: 0.4, bend: [0.72, 0.1, 0.68] },
    hips: { dy: -0.02, z: -0.15, pitch: 0.06 }, sway: 0.05, spine: [0.1, 0, 0], handDir: [-0.1, 1, 0.25], grip: 0.5, footDir: [0.45, 0.1, 0.9], toeIn: 0,
  });
  // ---- a push up the rock: gather on bent legs, drive off both feet with one arm thrown high, catch the rock again
  {
    const hand = (s: number, y: number, off = 0, grip = 0.5): { at: V3; bend: V3; lift: number; grip: number } => ({ at: [0.31 * s, H + y, 0.17 - off], bend: [0.75 * s, -0.6, -0.3], lift: off, grip });
    const foot = (s: number, y: number, off = 0): { at: V3; bend: V3 } => ({ at: [0.17 * s, y, 0.07 - off], bend: [0.72 * s, 0.1, 0.68] });
    const push = (dy: number, pitch: number, lean: V3, look: number, hL: ReturnType<typeof hand>, hR: ReturnType<typeof hand>, fL: ReturnType<typeof foot>, fR: ReturnType<typeof foot>, toes = 0): BodyPose => rig.reach({
      hips: { dy, z: -0.15, pitch }, spine: lean, head: [look, 0, 0],
      armL: { upper: [0, 1, 0], lower: [0, 1, 0], end: [-0.1, 1, 0.25], grip: hL.grip }, armR: { upper: [0, 1, 0], lower: [0, 1, 0], end: [0.1, 1, 0.25], grip: hR.grip },
      legL: { upper: [0, -1, 0], lower: [0, -1, 0], end: [0.45, 0.1 - toes, 0.9] }, legR: { upper: [0, -1, 0], lower: [0, -1, 0], end: [-0.45, 0.1 - toes, 0.9] },
    }, { armL: hL, armR: hR, legL: fL, legR: fR });
    const gather = push(-0.24, 0.16, [0.2, 0, 0], -0.5, hand(1, 0.52), hand(-1, 0.6), foot(1, 0.2), foot(-1, 0.12));
    const drive = push(-0.04, 0.04, [0.04, -0.1, 0], -0.55, hand(1, 0.42), hand(-1, 0.8, 0.08, 0.15), foot(1, 0.02), foot(-1, 0.0), 0.3);
    const stretch = push(0.05, -0.02, [-0.06, -0.14, -0.05], -0.6, hand(1, 0.62, 0.07, 0.15), hand(-1, 0.97, 0.03, 0.3), foot(1, 0.08, 0.05), foot(-1, -0.04, 0.02), 0.7);
    const caught = push(-0.03, 0.06, [0.08, -0.05, 0], -0.45, hand(1, 0.78), hand(-1, 0.93), foot(1, 0.36), foot(-1, 0.06));
    out.push(rig.clip('lunge', [{ t: 0, pose: gather }, { t: 0.09, pose: gather }, { t: 0.18, pose: drive }, { t: 0.27, pose: stretch }, { t: 0.38, pose: caught }], { flow: true, loop: false }));
  }

  climbing('climb', {
    hand: { x: 0.13, z: 0.3, low: H + 0.36, high: H + 0.78, bend: [0.85, -0.45, 0.1] },
    foot: { x: 0.16, z: 0.14, low: 0.02, high: 0.4, bend: [0.8, 0.1, 0.55] },
    hips: { dy: -0.04, z: -0.16, pitch: 0.12 }, sway: 0.03, spine: [0.16, 0, 0], handDir: [-0.75, 0.45, 0.5], grip: 0.5, footDir: [-0.35, -0.2, 0.9], toeIn: 0,
  });

  // ---- a ladder: upright in front of the rungs, the knees come up forwards between the rails (Grasp.ladder puts hands and feet on the rungs)
  climbing('ladder', {
    hand: { x: 0.17, z: 0.29, low: H + 0.34, high: H + 0.8, bend: [0.4, -1, -0.25] },
    foot: { x: 0.12, z: 0.17, low: 0.08, high: 0.54, bend: [0.16, 0.3, 1] },
    hips: { dy: -0.02, z: -0.16, pitch: -0.05 }, sway: 0.025, spine: [0.15, 0, 0], handDir: [-0.5, 0.75, 0.45], grip: 0.85, footDir: [0.1, 0.05, 1], toeIn: 0,
  });

  // ---- at the top of the tree: legs gripping, both hands working overhead
  // (one hand steadies the fruit from below, the other reaches over it, closes, twists it off its stalk and brings it down)
  const working = (up: number, turn: number, near: V3, far: V3, holdL: number, holdR: number): BodyPose => ({
    hips: { dy: -0.2 + up * 0.02, z: -0.07, pitch: 0.1 }, spine: [-0.06 - up * 0.04, turn, 0], head: [-0.55, 0, 0],
    armL: { upper: [0.26, 0.84 + up * 0.04, 0.44], lower: near, palm: [-0.8, 0.35, -0.2], grip: holdL },
    armR: { upper: [-0.26, 0.84 + up * 0.08, 0.42 - up * 0.06], lower: far, palm: [0.75, -0.3 + turn * 3, -0.2], grip: holdR },
    legL: { upper: [0.62, -0.05, 0.78], lower: [-0.4, -0.88, 0.25], end: [-0.3, -0.5, 0.8] },
    legR: { upper: [-0.62, -0.05, 0.78], lower: [0.4, -0.88, 0.25], end: [0.3, -0.5, 0.8] },
  });
  const open = working(0.4, 0, [-0.18, 0.84, 0.5], [0.2, 0.88, 0.42], 0.28, 0.12), closed = working(0.9, 0.05, [-0.2, 0.84, 0.5], [0.26, 0.86, 0.42], 0.42, 0.62);
  const twisted = working(0.5, -0.09, [-0.2, 0.8, 0.54], [0.3, 0.74, 0.58], 0.42, 0.66), down = working(-1, -0.05, [-0.24, 0.66, 0.7], [0.3, 0.56, 0.76], 0.4, 0.64);
  out.push(rig.clip('pick', [{ t: 0, pose: open }, { t: 0.18, pose: closed }, { t: 0.36, pose: twisted }, { t: 0.56, pose: down }, { t: 0.8, pose: open }]));

  // ---- sitting on the ground, leaning back on the hands
  const sitA: BodyPose = {
    hips: { y: 0.105, pitch: -0.34 }, spine: [0.3, 0, 0], head: [0.12, 0, 0],
    armL: { upper: [0.36, -0.62, -0.7], lower: [0.05, -0.9, -0.42], end: [0.5, -0.2, -0.85], grip: 0 },
    armR: { upper: [-0.36, -0.62, -0.7], lower: [-0.05, -0.9, -0.42], end: [-0.5, -0.2, -0.85], grip: 0 },
    legL: { upper: [0.16, 0.5, 0.86], lower: [0.04, -0.62, 0.78], end: [0.1, 0.25, 0.96] },
    legR: { upper: [-0.2, 0.12, 0.98], lower: [-0.06, -0.2, 0.98], end: [-0.12, 0.72, 0.68] },
  };
  const sitB: BodyPose = { ...sitA, spine: [0.32, 0.05, 0], head: [0.06, 0.18, 0] };
  loop('sit', 5.0, sitA, sitB);

  // ---- sunbathing: flat on the back, hands behind the head, one knee up
  const lieA: BodyPose = {
    hips: { y: 0.1, pitch: -Math.PI / 2 + 0.03 }, spine: [0.02, 0, 0], head: [0.2, 0, 0],
    armL: { upper: [0.86, 0.02, -0.5], lower: [-0.74, 0.12, -0.66], grip: 0.15 },
    armR: { upper: [-0.86, 0.02, -0.5], lower: [0.74, 0.12, -0.66], grip: 0.15 },
    legL: { upper: [0.14, 0.72, 0.68], lower: [0.0, -0.8, 0.6], end: [0.08, 0.1, 1] },
    legR: { upper: [-0.14, -0.03, 1], lower: [-0.04, -0.06, 1], end: [-0.2, 0.75, 0.62] },
  };
  const lieB: BodyPose = { ...lieA, spine: [0.045, 0, 0], legL: { upper: [0.2, 0.7, 0.68], lower: [0.0, -0.8, 0.6], end: [0.08, 0.1, 1] } };
  loop('lie', 4.2, lieA, lieB);

  // ---- in bed, under a quilt: flat on the back, legs together, a hand on the belly, the head turned a little to the side
  const bedA: BodyPose = {
    hips: { y: 0.1, pitch: -Math.PI / 2 + 0.03 }, spine: [0.03, 0, 0], head: [0.24, 0.2, 0],
    armL: { upper: [0.42, -0.12, 0.9], lower: [-0.7, 0.3, 0.64], end: [-0.93, 0.02, 0.36], grip: 0.12, palm: [0, -1, 0] },
    armR: { upper: [-0.34, -0.14, 0.93], lower: [-0.12, 0.06, 0.99], end: [-0.05, -0.02, 1], grip: 0.2, palm: [0, -1, 0] },
    legL: { upper: [0.07, 0.03, 1], lower: [0.03, -0.09, 1], end: [0.2, 0.72, 0.66] },
    legR: { upper: [-0.1, 0.05, 1], lower: [-0.02, -0.13, 1], end: [-0.26, 0.7, 0.66] },
  };
  const bedB: BodyPose = { ...bedA, spine: [0.055, 0, 0], armL: { ...bedA.armL!, lower: [-0.7, 0.33, 0.62] } };
  loop('bed', 5.2, bedA, bedB);

  // ---- reclined on a beach chair: hips about 0.4 m up, one arm behind the head
  const loungeA: BodyPose = {
    hips: { y: 0.42, pitch: -0.95 }, spine: [0.1, 0, 0], head: [0.42, 0, 0],
    armL: { upper: [0.8, 0.45, -0.4], lower: [-0.72, 0.5, -0.48], grip: 0.15 },
    armR: { upper: [-0.3, -0.5, 0.8], lower: [0.3, 0.1, 0.95], grip: 0.2 },
    legL: { upper: [0.1, 0.08, 1], lower: [0.02, -0.3, 0.95], end: [0.1, 0.7, 0.7] },
    legR: { upper: [-0.14, 0.42, 0.9], lower: [-0.02, -0.72, 0.7], end: [-0.1, 0.3, 0.95] },
  };
  const loungeB: BodyPose = { ...loungeA, spine: [0.125, 0, 0], head: [0.4, 0.06, 0] };
  loop('lounge', 4.6, loungeA, loungeB);

  // ---- waving with the right hand
  const waveBase: BodyPose = { hips: { roll: 0.03 }, spine: [-0.03, -0.05, -0.03], head: [-0.04, -0.08, 0], armL: { upper: [0.22, -1, 0.02], lower: [0.1, -1, 0.3], grip: 0.3 } };
  const waveA: BodyPose = { ...waveBase, armR: { upper: [-0.82, 0.5, 0.26], lower: [-0.5, 0.86, 0.12], end: [-0.45, 0.9, 0.0], grip: 0 } };
  const waveB: BodyPose = { ...waveBase, armR: { upper: [-0.86, 0.44, 0.26], lower: [0.22, 0.97, 0.12], end: [0.45, 0.9, 0.0], grip: 0 } };
  loop('wave', 0.62, waveA, waveB);

  // ---- cheering: both arms up, bouncing
  const cheerA: BodyPose = {
    hips: { dy: -0.07 }, spine: [-0.06, 0, 0], head: [-0.16, 0, 0],
    armL: { upper: [0.5, 0.82, 0.2], lower: [0.3, 0.94, 0.12], grip: 0.9 }, armR: { upper: [-0.5, 0.82, 0.2], lower: [-0.3, 0.94, 0.12], grip: 0.9 },
    legL: { upper: [0.1, -0.93, 0.34], lower: [0.02, -0.92, -0.38] }, legR: { upper: [-0.1, -0.93, 0.34], lower: [-0.02, -0.92, -0.38] },
  };
  const cheerB: BodyPose = {
    hips: { dy: 0.05 }, spine: [-0.12, 0, 0], head: [-0.22, 0, 0],
    armL: { upper: [0.36, 0.92, 0.1], lower: [0.42, 0.9, 0.05], grip: 0.9 }, armR: { upper: [-0.36, 0.92, 0.1], lower: [-0.42, 0.9, 0.05], grip: 0.9 },
    legL: { upper: [0.06, -1, 0.04], lower: [0.0, -1, -0.04], end: [0, -0.75, 0.66] }, legR: { upper: [-0.06, -1, 0.04], lower: [0.0, -1, -0.04], end: [0, -0.75, 0.66] },
  };
  loop('cheer', 0.5, cheerA, cheerB);

  // ---- pulled along by the rope gun: one arm stretched to the rope, the body trailing behind
  const zipA: BodyPose = {
    hips: { dy: -0.02, pitch: 0.14 }, spine: [-0.12, -0.14, 0], head: [-0.38, 0.05, 0],
    armR: { upper: [-0.16, 0.86, 0.48], lower: [-0.04, 0.9, 0.44], grip: 1 },
    armL: { upper: [0.45, -0.78, -0.3], lower: [0.32, -0.85, 0.12], grip: 0.4 },
    legL: { upper: [0.1, -0.95, -0.22], lower: [0.03, -0.74, -0.67], end: [0, -0.85, 0.45] },
    legR: { upper: [-0.08, -0.92, 0.3], lower: [-0.03, -0.8, -0.6], end: [0, -0.85, 0.45] },
  };
  const zipB: BodyPose = { ...zipA, legL: { upper: [0.1, -0.93, 0.2], lower: [0.03, -0.8, -0.6], end: [0, -0.85, 0.45] }, legR: { upper: [-0.08, -0.96, -0.16], lower: [-0.03, -0.76, -0.65], end: [0, -0.85, 0.45] } };
  loop('zip', 0.9, zipA, zipB);

  // ---- hanging from the bar of a zip line: both arms straight up, knees a little forward, the legs swinging
  const barArm = (s: number): Limb => ({ upper: [0.07 * s, 0.98, 0.1], lower: [-0.02 * s, 1, 0.02], grip: 1, palm: [0, 0, 1] });
  const barA: BodyPose = {
    hips: { pitch: -0.1 }, spine: [0.06, 0, 0], head: [-0.16, 0, 0], armL: barArm(1), armR: barArm(-1),
    legL: { upper: [0.07, -0.9, 0.44], lower: [0.03, -0.9, -0.42], end: [0, -0.8, 0.6] },
    legR: { upper: [-0.07, -0.96, 0.26], lower: [-0.03, -0.84, -0.54], end: [0, -0.8, 0.6] },
  };
  const barB: BodyPose = { ...barA, spine: [0.08, 0.04, 0], legL: { upper: [0.07, -0.96, 0.28], lower: [0.03, -0.85, -0.52], end: [0, -0.8, 0.6] }, legR: { upper: [-0.07, -0.9, 0.42], lower: [-0.03, -0.9, -0.44], end: [0, -0.8, 0.6] } };
  loop('bar', 2.6, barA, barB);

  // ---- aiming the rope gun
  const aimA: BodyPose = {
    hips: { yaw: 0.18 }, spine: [-0.04, 0.2, 0], head: [-0.12, -0.3, 0],
    armR: { upper: [-0.3, 0.32, 0.9], lower: [-0.04, 0.4, 0.92], grip: 1 },
    armL: { upper: [0.3, -0.9, 0.1], lower: [0.0, -0.6, 0.8], grip: 0.5 },
    legL: { upper: [0.12, -1, 0.1], lower: [0.04, -1, -0.1], end: [0.3, -0.02, 1] }, legR: { upper: [-0.12, -1, -0.08], lower: [-0.04, -1, -0.12], end: [-0.3, -0.02, 1] },
  };
  loop('aim', 2.4, aimA, { ...aimA, spine: [-0.05, 0.21, 0] });

  // ---- under the paraglider: sitting in the harness, hands up on the brake lines
  const glideA: BodyPose = {
    hips: { dy: -0.04, pitch: -0.32 }, spine: [0.22, 0, 0], head: [0.06, 0, 0],
    armL: { upper: [0.55, 0.5, 0.32], lower: [-0.2, 0.95, 0.1], grip: 1 }, armR: { upper: [-0.55, 0.5, 0.32], lower: [0.2, 0.95, 0.1], grip: 1 },
    legL: { upper: [0.14, -0.42, 0.9], lower: [0.03, -0.93, 0.36], end: [0.05, -0.2, 1] },
    legR: { upper: [-0.12, -0.5, 0.86], lower: [-0.03, -0.96, 0.26], end: [-0.05, -0.2, 1] },
  };
  const glideB: BodyPose = { ...glideA, spine: [0.24, 0.04, 0], head: [0.1, -0.08, 0], legL: { upper: [0.14, -0.5, 0.86], lower: [0.03, -0.96, 0.26], end: [0.05, -0.2, 1] }, legR: { upper: [-0.12, -0.42, 0.9], lower: [-0.03, -0.93, 0.36], end: [-0.05, -0.2, 1] } };
  loop('glide', 3.2, glideA, glideB);

  // ---- flying with the jetpack: hands on the controls at the hips, legs trailing
  const flyA: BodyPose = {
    hips: { pitch: 0.02 }, spine: [-0.1, 0, 0], head: [-0.34, 0, 0],
    armL: { upper: [0.4, -0.86, -0.12], lower: [0.3, -0.72, 0.6], grip: 0.9 }, armR: { upper: [-0.4, -0.86, -0.12], lower: [-0.3, -0.72, 0.6], grip: 0.9 },
    legL: { upper: [0.07, -0.99, 0.1], lower: [0.03, -0.9, -0.42], end: [0, -0.92, 0.38] },
    legR: { upper: [-0.07, -0.97, 0.24], lower: [-0.03, -0.84, -0.54], end: [0, -0.92, 0.38] },
  };
  const flyB: BodyPose = { ...flyA, spine: [-0.08, 0.03, 0], legL: { upper: [0.07, -0.97, 0.22], lower: [0.03, -0.85, -0.52], end: [0, -0.92, 0.38] }, legR: { upper: [-0.07, -0.99, 0.12], lower: [-0.03, -0.9, -0.44], end: [0, -0.92, 0.38] } };
  loop('fly', 1.8, flyA, flyB);

  // ---- resting on a piton: leaning back in the rope, feet braced on the rock, one hand on the rope
  const hangA: BodyPose = {
    hips: { dy: -0.3, pitch: -0.42 }, spine: [0.2, 0.06, 0], head: [0.16, 0.2, 0],
    armR: { upper: [-0.3, 0.5, 0.8], lower: [0.22, 0.86, 0.45], grip: 1 },
    armL: { upper: [0.34, -0.72, 0.6], lower: [-0.1, -0.5, 0.86], grip: 0.3 },
    legL: { upper: [0.2, 0.12, 0.97], lower: [0.03, -0.72, 0.69], end: [0.05, 0.6, 0.8] },
    legR: { upper: [-0.22, -0.2, 0.95], lower: [-0.03, -0.5, 0.86], end: [-0.05, 0.6, 0.8] },
  };
  const hangB: BodyPose = { ...hangA, spine: [0.22, -0.1, 0], head: [0.1, -0.5, 0] };
  out.push(rig.clip('hang', [hangA, hangB, hangA, hangA].map((pose, i) => ({ t: i * 2.6, pose }))));

  // ---- in a vehicle (see game/vehicles): at the wheel of the car and of the boat, and at the helicopter's controls.
  // The origin is on the floor under the hips. The numbers are where seat, wheel, sticks and pedals are in those models, in metres.
  {
    const k = 1 / 0.94;                 // the characters are drawn a little smaller than their models are built
    const at = (x: number, y: number, z: number): V3 => [x * k, y * k, z * k];
    type Hands = { l: V3; r: V3; gripL?: number; gripR?: number };
    const seated = (hands: Hands, feet: [number, number], look: number, lean = 0): BodyPose => rig.reach({
      hips: { y: 0.4 * k, pitch: -0.14 }, spine: [0.16 + lean, look * 0.4, 0], head: [0.02, look, 0],
      armL: { upper: [0, -1, 0], lower: [0, 0, 1], end: [-0.3, 0.35, 0.9], grip: hands.gripL ?? 0.9 },
      armR: { upper: [0, -1, 0], lower: [0, 0, 1], end: [0.3, 0.35, 0.9], grip: hands.gripR ?? 0.9 },
      legL: { upper: [0, 0, 1], lower: [0, -1, 0], end: [0.08, 0.5, 0.86] }, legR: { upper: [0, 0, 1], lower: [0, -1, 0], end: [-0.08, 0.5, 0.86] },
    }, {
      armL: { at: hands.l, bend: [0.6, -1, -0.3] }, armR: { at: hands.r, bend: [-0.6, -1, -0.3] },
      legL: { at: at(0.12, feet[0], feet[1]), bend: [0.35, 1, 0.15] }, legR: { at: at(-0.12, feet[0], feet[1]), bend: [-0.35, 1, 0.15] },
    });
    // both hands on a wheel of radius r whose middle is at (0, cy, cz), leaning back by `rake`; `turn` moves them round the rim
    const onWheel = (cy: number, cz: number, r: number, rake: number, turn: number): Hands => {
      const hand = (s: number): V3 => {
        const a = 0.5 + s * turn, u = Math.sin(a) * r, back = 0.065;
        return at(s * Math.cos(a) * r, cy + u * Math.cos(rake) + back * Math.sin(rake), cz + u * Math.sin(rake) - back * Math.cos(rake));
      };
      return { l: hand(1), r: hand(-1) };
    };
    const wheelSet = (name: string, cy: number, cz: number, r: number, rake: number, feet: [number, number]) => {
      for (const [suffix, turn] of [['', 0], ['L', -0.62], ['R', 0.62]] as [string, number][]) {
        const hands = onWheel(cy, cz, r, rake, turn);
        loop(name + suffix, 4.4, seated(hands, feet, 0.05 - turn * 0.25), seated(hands, feet, -0.06 - turn * 0.25, 0.015));
      }
    };
    wheelSet('drive', 0.49, 0.44, 0.17, 0.5, [0.15, 0.55]);
    wheelSet('helm', 0.49, 0.44, 0.18, 0.43, [0.05, 0.42]);
    // helicopter: right hand on the stick between the knees, left hand on the lever beside the seat, feet on the pedals
    const sticks: Hands = { r: at(-0.035, 0.6, 0.25), l: at(0.29, 0.39, 0.04), gripL: 1, gripR: 1 };
    // standing at a ship's wheel (game/sail): its middle 1.1 m above the deck, the near rim 0.42 m ahead, hands high on the rim, at two of the
    // spokes; and bent over the breech of a gun, sighting along the barrel
    const steer = (turn: number, look: number, sway: number): BodyPose => {
      const spoke = (s: number): V3 => { const a = 0.62 + s * turn; return at(s * Math.cos(a) * 0.55, 1.1 + Math.sin(a) * 0.55, 0.39); };
      return rig.reach({
        ...rig.stance({ dy: -0.035, x: sway - turn * 0.05, roll: turn * 0.05 }, { x: 0.09, z: 0.06 }, { x: -0.09, z: -0.08 }), spine: [0.06, look * 0.3, -turn * 0.06], head: [-0.03, look, 0],
        armL: { upper: [0, -1, 0], lower: [0, 0, 1], end: [-0.35, 0.3, 0.9], grip: 0.9 }, armR: { upper: [0, -1, 0], lower: [0, 0, 1], end: [0.35, 0.3, 0.9], grip: 0.9 },
      }, { armL: { at: spoke(1), bend: [0.7, -1, -0.2] }, armR: { at: spoke(-1), bend: [-0.7, -1, -0.2] } });
    };
    for (const [suffix, turn] of [['', 0], ['L', -0.42], ['R', 0.42]] as [string, number][]) loop('steer' + suffix, 5, steer(turn, 0.08 - turn * 0.3, 0.012), steer(turn, -0.1 - turn * 0.3, -0.012));
    const gunner = (dy: number, look: number): BodyPose => rig.reach({
      ...rig.stance({ dy: -0.2 + dy, z: -0.12, pitch: 0.3 }, { x: 0.12, z: 0.16 }, { x: -0.12, z: -0.3, heel: 0.35 }), spine: [0.34, look * 0.4, 0], head: [-0.5, look, 0.06],
      armL: { upper: [0, -1, 0], lower: [0, 0, 1], end: [-0.2, -0.35, 0.9], grip: 0.25 }, armR: { upper: [0, -1, 0], lower: [0, 0, 1], end: [0.25, -0.2, 0.95], grip: 0.7 },
    }, { armL: { at: at(0.1, 0.73, 0.66), bend: [0.8, -0.8, -0.2] }, armR: { at: at(-0.09, 0.62, 0.52), bend: [-0.8, -0.8, -0.2] } });
    loop('gunner', 3.8, gunner(0, 0.05), gunner(0.015, -0.05));
    // on a bicycle (see game/bike): the origin is on the ground under the saddle. Grips and pedals turn, so hands and feet are put on them again every frame
    const cyclist = (look: number, breath: number): BodyPose => rig.reach({
      hips: { y: 0.935 * k, pitch: 0.12 }, spine: [0.13 + breath, look * 0.4, 0], head: [-0.16, look, 0],
      armL: { upper: [0.3, -1, 0.2], lower: [0, 0, 1], end: [-0.2, 0.1, 0.95], grip: 0.95 }, armR: { upper: [-0.3, -1, 0.2], lower: [0, 0, 1], end: [0.2, 0.1, 0.95], grip: 0.95 },
      legL: { upper: [0.1, -0.6, 0.8], lower: [0, -1, 0], end: [0.05, -0.1, 1] }, legR: { upper: [-0.1, -0.6, 0.8], lower: [0, -1, 0], end: [-0.05, -0.1, 1] },
    }, {
      armL: { at: at(0.29, 1.05, 0.31), bend: [0.8, -1, -0.4] }, armR: { at: at(-0.29, 1.05, 0.31), bend: [-0.8, -1, -0.4] },
      legL: { at: at(0.13, 0.23, 0.1), bend: [0.1, 0.4, 1] }, legR: { at: at(-0.13, 0.53, 0.12), bend: [-0.1, 0.4, 1] },
    });
    loop('bike', 4.2, cyclist(0.06, 0), cyclist(-0.07, 0.015));
    loop('pilot', 5.2, seated(sticks, [0.15, 0.7], 0.1), seated(sticks, [0.15, 0.7], -0.12, 0.02));
  }

  // ---- on horseback (see game/horse). The origin is on the ground under the horse, whose axes these are: the seat of the saddle
  // is 1.29 m up and 0.15 behind it, the treads of the stirrups 0.64 m up and 0.31 to the side
  {
    const k = 1 / 0.94, at = (x: number, y: number, z: number): V3 => [x * k, y * k, z * k];
    interface Body { y: number; x?: number; z: number; yaw?: number; pitch: number; roll?: number; spine: number; twist?: number; head?: V3 }
    const body = (b: Body, hands: [V3, V3], feet: [V3, V3], o: { grip?: [number, number]; toes?: [V3, V3]; knees?: [V3, V3] } = {}): BodyPose => rig.reach({
      hips: { x: (b.x ?? 0) * k, y: b.y * k, z: b.z * k, pitch: b.pitch, yaw: b.yaw ?? 0, roll: b.roll ?? 0 }, spine: [b.spine, b.twist ?? 0, 0], head: b.head ?? [0, 0, 0],
      armL: { upper: [0, -1, 0], lower: [0, 0, 1], end: [-0.12, 0.1, 1], stick: [-0.1, 1, 0.25], grip: o.grip?.[0] ?? 0.95 }, armR: { upper: [0, -1, 0], lower: [0, 0, 1], end: [0.12, 0.1, 1], stick: [0.1, 1, 0.25], grip: o.grip?.[1] ?? 0.95 },
      legL: { upper: [0, 0, 1], lower: [0, -1, 0], end: o.toes?.[0] ?? [0.22, -0.18, 1] }, legR: { upper: [0, 0, 1], lower: [0, -1, 0], end: o.toes?.[1] ?? [-0.22, -0.18, 1] },
    }, {
      armL: { at: at(...hands[0]), bend: [0.45, -1, -0.5] }, armR: { at: at(...hands[1]), bend: [-0.45, -1, -0.5] },
      legL: { at: at(...feet[0]), bend: o.knees?.[0] ?? [0.75, 0.25, 1] }, legR: { at: at(...feet[1]), bend: o.knees?.[1] ?? [-0.75, 0.25, 1] },
    });
    const reins: [V3, V3] = [[0.10, 1.50, 0.14], [-0.10, 1.50, 0.14]], treads: [V3, V3] = [[0.30, 0.735, -0.05], [-0.30, 0.735, -0.05]];
    const sit = (look: number, sway: number): BodyPose => body({ y: 1.385, z: -0.15, pitch: -0.08, spine: 0.1 + sway, head: [-0.02, look, 0] }, reins, treads);
    loop('ride', 5, sit(0.07, 0), sit(-0.08, 0.02));
    // out of the saddle, over the shoulders: canter, gallop and a jump
    const light = (look: number, sway: number): BodyPose => body({ y: 1.50, z: -0.16, pitch: 0.42, spine: 0.24 + sway, head: [-0.5, look, 0] }, [[0.09, 1.56, 0.34], [-0.09, 1.56, 0.34]], treads);
    loop('rideLight', 3.4, light(0.04, 0), light(-0.04, 0.02));
    // up: the left foot into the stirrup, a hand on the mane and one on the back of the saddle, up beside it, the right leg over the croup, down
    const toes = (l: V3, r: V3): [V3, V3] => [l, r], side: V3 = [-1, 0.05, 0.25], up = 0.94;
    const stand = body({ x: 0.70, y: 0.925 * up, z: -0.06, yaw: -1.35, pitch: 0.02, spine: 0.08, head: [0.12, 0, 0] }, [[0.36, 1.02, 0.26], [0.40, 1.0, -0.36]], [[0.68, 0.085, 0.06], [0.74, 0.085, -0.18]], { grip: [0.2, 0.2], toes: toes(side, side), knees: [side, side] });
    const foot = body({ x: 0.70, y: 0.90 * up, z: -0.10, yaw: -1.2, pitch: 0.1, spine: 0.3, head: [0.1, 0.2, 0] }, [[0.06, 1.46, 0.22], [0.14, 1.36, -0.34]], [[0.36, 0.735, 0.0], [0.80, 0.085, -0.20]], { grip: [0.8, 0.3], toes: toes([-1, 0, 0.5], side), knees: [[-0.4, 0.8, 1], side] });
    const risen = body({ x: 0.40, y: 1.46, z: -0.14, yaw: -0.95, pitch: 0.5, spine: 0.35, head: [-0.45, 0.2, 0] }, [[0.05, 1.50, 0.22], [0.02, 1.38, -0.32]], [[0.32, 0.735, -0.04], [0.52, 0.72, -0.40]], { grip: [0.9, 0.3], toes: toes([-0.4, -0.2, 1], [-0.6, -0.8, 0.3]), knees: [[0.3, 0.3, 1], [-0.4, 0.2, 1]] });
    const over = body({ x: 0.14, y: 1.54, z: -0.10, yaw: -0.45, pitch: 0.72, roll: -0.12, spine: 0.3, head: [-0.6, 0.2, 0] }, [[0.06, 1.50, 0.24], [-0.03, 1.46, 0.10]], [[0.31, 0.735, -0.05], [-0.14, 1.54, -0.76]], { grip: [0.9, 0.7], toes: toes([0.1, -0.2, 1], [-0.5, -0.5, -0.8]), knees: [[0.7, 0.3, 1], [-1, 0.1, 0.2]] });
    const across = body({ x: 0.02, y: 1.47, z: -0.14, yaw: -0.1, pitch: 0.25, spine: 0.2, head: [-0.25, 0.1, 0] }, [[0.08, 1.50, 0.18], [-0.07, 1.49, 0.16]], [[0.30, 0.735, -0.05], [-0.44, 1.02, -0.30]], { grip: [0.9, 0.8], toes: toes([0.22, -0.18, 1], [-0.5, -0.4, 0.8]) });
    const steps: [number, BodyPose][] = [[0, stand], [0.42, foot], [0.60, foot], [0.92, risen], [1.22, over], [1.46, across], [1.72, sit(0.07, 0.02)]], end = 1.72;
    for (const [suffix, turn] of [['', (p: BodyPose) => p], ['R', mirrorPose]] as const) {
      out.push(rig.clip('rideUp' + suffix, steps.map(([t, pose]) => ({ t, pose: turn(pose) })), { flow: true, loop: false }));
      out.push(rig.clip('rideDown' + suffix, steps.slice().reverse().map(([t, pose]) => ({ t: (end - t) * 0.85, pose: turn(pose) })), { flow: true, loop: false }));
    }
  }

  // ---- sitting and lying down, and getting up again: through a crouch, feet where they were, instead of melting from one pose to the other
  const crouch: BodyPose = {
    ...rig.stance({ y: 0.4, z: -0.1, pitch: 0.42 }, { z: 0.06, heel: 0.3 }, { z: 0.06, heel: 0.3 }), spine: [0.3, 0, 0], head: [-0.25, 0, 0],
    armL: { upper: [0.25, -0.7, 0.65], lower: [0.05, -0.5, 0.85], grip: 0.2 }, armR: { upper: [-0.25, -0.7, 0.65], lower: [-0.05, -0.5, 0.85], grip: 0.2 },
  };
  const squat: BodyPose = {
    ...rig.stance({ y: 0.2, z: -0.16, pitch: 0.1 }, { z: 0.12 }, { z: 0.12 }), spine: [0.35, 0, 0], head: [-0.1, 0, 0],
    armL: { upper: [0.4, -0.8, -0.3], lower: [0.1, -0.95, -0.2], end: [0.4, -0.5, -0.75], grip: 0 }, armR: { upper: [-0.4, -0.8, -0.3], lower: [-0.1, -0.95, -0.2], end: [-0.4, -0.5, -0.75], grip: 0 },
  };
  const stand = standing(rig, -1, 0);
  const sitUpright: BodyPose = { ...sitA, hips: { y: 0.105, pitch: -0.12 }, spine: [0.42, 0, 0], armL: { upper: [0.3, -0.75, 0.55], lower: [0.1, -0.3, 0.95], grip: 0.2 }, armR: { upper: [-0.3, -0.75, 0.55], lower: [-0.1, -0.3, 0.95], grip: 0.2 } };
  const propped: BodyPose = {
    ...lieA, hips: { y: 0.1, pitch: -0.95 }, spine: [0.25, 0, 0], head: [0.3, 0, 0],
    armL: { upper: [0.45, -0.6, -0.65], lower: [0.1, -0.25, 0.95], grip: 0.1 }, armR: { upper: [-0.45, -0.6, -0.65], lower: [-0.1, -0.25, 0.95], grip: 0.1 },
  };
  const once = (name: string, steps: [number, BodyPose][]) => out.push(rig.clip(name, steps.map(([t, pose]) => ({ t, pose })), { flow: true, loop: false }));
  once('sitDown', [[0, stand], [0.3, crouch], [0.58, squat], [0.9, sitA]]);
  once('sitUp', [[0, sitA], [0.22, squat], [0.46, crouch], [0.72, stand]]);
  once('lieDown', [[0, stand], [0.3, crouch], [0.58, squat], [0.85, sitUpright], [1.15, propped], [1.5, lieA]]);
  once('lieUp', [[0, lieA], [0.3, propped], [0.55, sitUpright], [0.75, squat], [0.95, crouch], [1.2, stand]]);

  // ---- dances. Feet stay planted through `stance` while the hips move; the beat is half a second.
  const mix = (a: BodyPose, b: Partial<BodyPose>): BodyPose => ({ ...a, ...b });
  const dance = (name: string, step: number, poses: BodyPose[], o: { flow?: boolean; hold?: number } = {}) =>
    out.push(rig.clip('dance_' + name, [...poses, poses[0]].map((pose, i) => ({ t: i * step, pose })), o));
  /** weight on one leg (s = 1: the left), that hip pushed out and up, the other heel off the ground */
  const sway = (s: number, depth = 0.06, amount = 1): BodyPose => ({
    ...rig.stance({ x: 0.085 * s * amount, dy: -depth, roll: 0.13 * s * amount, yaw: 0.05 * s }, s < 0 ? { heel: 0.4 * amount, x: -0.03 } : { x: 0.03 }, s > 0 ? { heel: 0.4 * amount, x: 0.03 } : { x: -0.03 }),
    spine: [0, 0, -0.13 * s * amount],
  });

  // hula: rolling hips, both arms flowing out to one side like waves, then the other
  const hula = (s: number, hip: number, up: boolean): BodyPose => {
    const lead: Limb = { upper: [0.9 * s, -0.22, 0.3], lower: up ? [0.95 * s, 0.3, 0.2] : [0.95 * s, -0.22, 0.2], end: up ? [0.9 * s, -0.4, 0.1] : [0.85 * s, 0.5, 0.1], grip: 0.05 };
    const follow: Limb = { upper: [-0.2 * s, -0.6, 0.78], lower: up ? [0.92 * s, -0.1, 0.35] : [0.9 * s, 0.32, 0.3], end: up ? [0.85 * s, 0.5, 0.1] : [0.9 * s, -0.4, 0.1], grip: 0.05 };
    return { ...sway(hip, 0.08), spine: [0.02, 0.12 * s, -0.1 * hip], head: [0.05, 0.3 * s, 0.06 * hip], ...(s > 0 ? { armL: lead, armR: follow } : { armR: lead, armL: follow }) };
  };
  dance('hula', 0.5, [hula(1, 1, false), hula(1, -1, true), hula(1, 1, false), hula(1, -1, true), hula(-1, -1, false), hula(-1, 1, true), hula(-1, -1, false), hula(-1, 1, true)], { flow: true });

  // disco: one arm punches the sky, then points across to the floor, hips popping the other way
  const onHip = (s: number): Limb => ({ upper: [0.7 * s, -0.65, -0.3], lower: [-0.7 * s, -0.55, 0.45], grip: 0.7 });
  const disco = (s: number, up: boolean): BodyPose => {
    const point: Limb = up ? { upper: [0.6 * s, 0.76, 0.15], lower: [0.6 * s, 0.76, 0.15], end: [0.6 * s, 0.76, 0.15], grip: 0.95, point: true }
      : { upper: [-0.15 * s, -0.75, 0.62], lower: [-0.75 * s, -0.58, 0.32], end: [-0.75 * s, -0.58, 0.32], grip: 0.95, point: true };
    return {
      ...sway(up ? -s : s, up ? 0.03 : 0.13), spine: up ? [-0.08, 0.18 * s, 0.08 * s] : [0.2, -0.3 * s, -0.06 * s], head: up ? [-0.28, 0.35 * s, 0] : [0.22, -0.35 * s, 0],
      ...(s > 0 ? { armL: point, armR: onHip(-1) } : { armR: point, armL: onHip(1) }),
    };
  };
  dance('disco', 0.5, [disco(-1, true), disco(-1, false), disco(-1, true), disco(-1, false), disco(1, true), disco(1, false), disco(1, true), disco(1, false)], { hold: 0.45 });

  // electric wave: a ripple runs from the fingertips of one hand through the shoulders and out of the other, and back
  const flat = (s: number, sag = 0): Limb => ({ upper: [s, -0.06 - sag, 0.05], lower: [s, -0.04 - sag, 0.05], end: [s, 0, 0.05], grip: 0 });
  const wrist = (s: number, dir: number): Limb => ({ upper: [s, -0.2, 0.05], lower: [0.72 * s, 0.7, 0.05], end: [0.8 * s, -0.6 * dir, 0.05], grip: 0 });
  const elbow = (s: number): Limb => ({ upper: [0.74 * s, 0.67, 0.05], lower: [0.74 * s, -0.67, 0.05], end: [s, 0.1, 0.05], grip: 0 });
  const ripple = (i: number): BodyPose => {
    const base = sway(i < 3 ? -1 : 1, 0.05 + (i === 3 ? 0.06 : 0), i === 3 ? 0 : 0.7);
    const armR = [{ ...flat(-1), end: [-0.6, -0.8, 0.05] as V3 }, wrist(-1, 1), elbow(-1), flat(-1, 0.4), flat(-1, 0.12), flat(-1), flat(-1)][i];
    const armL = [flat(1), flat(1), flat(1, 0.12), flat(1, 0.4), elbow(1), wrist(1, -1), { ...flat(1), end: [0.6, 0.8, 0.05] as V3 }][i];
    const roll = [0, -0.06, -0.22, 0, 0.22, 0.06, 0][i];
    return { ...base, spine: [0, 0, roll + (base.spine?.[2] ?? 0)], head: [0, [-0.6, -0.55, -0.35, 0, 0.35, 0.55, 0.6][i], -roll * 0.5], armR, armL };
  };
  const robot = (s: number, fwd: boolean): BodyPose => {
    const up: Limb = fwd ? { upper: [0.3 * s, -0.9, 0.1], lower: [0.05 * s, 0, 1], end: [0, 0, 1], grip: 0 } : { upper: [s, 0, 0.05], lower: [0.04 * s, 1, 0.05], end: [0, 1, 0.05], grip: 0 };
    const down: Limb = fwd ? { upper: [-s, 0, 0.05], lower: [-0.04 * s, 1, 0.05], end: [0, 1, 0.05], grip: 0 } : { upper: [-s, 0, 0.05], lower: [0.04 * s, -1, 0.05], end: [0, -1, 0.05], grip: 0 };
    return { ...sway(s, fwd ? 0.12 : 0.04), spine: [fwd ? 0.12 : 0, 0.15 * s, -0.12 * s], head: [0, 0.65 * s, 0], ...(s > 0 ? { armL: up, armR: down } : { armR: up, armL: down }) };
  };
  {
    const there = [0, 1, 2, 3, 4, 5, 6].map(ripple), keys: Key[] = [];
    let t = 0;
    for (const pose of [...there, ...there.map(mirrorPose)]) { keys.push({ t, pose }); t += 0.2; }
    for (const pose of [robot(-1, false), robot(1, false), robot(-1, true), robot(1, true)]) { t += 0.02; keys.push({ t, pose }); t += 0.3; keys.push({ t, pose }); t += 0.18; }
    keys.push({ t: t + 0.1, pose: there[0] });
    out.push(rig.clip('dance_ripple', keys, { flow: true }));
  }

  // seaweed: arms overhead, swaying from side to side with the forearms trailing behind
  const weed = (s: number, lag: number): BodyPose => ({
    ...sway(-s, 0.05), spine: [-0.04, 0, -0.22 * s], head: [-0.1, 0, -0.1 * s],
    armL: { upper: [0.3 * s + 0.28, 0.9, 0.08], lower: [0.5 * lag + 0.1, 0.85, 0.02], end: [0.75 * lag, 0.65, 0], grip: 0 },
    armR: { upper: [0.3 * s - 0.28, 0.9, 0.08], lower: [0.5 * lag - 0.1, 0.85, 0.02], end: [0.75 * lag, 0.65, 0], grip: 0 },
  });
  const weedMid = (s: number): BodyPose => mix(weed(0, -s), { ...sway(s, 0.1, 0.3), spine: [0, 0, 0] });
  dance('seaweed', 0.3, [weed(1, 1), weedMid(1), weed(-1, -1), weedMid(-1)], { flow: true });

  // whirlwind: two side steps, wind up, spin all the way round on the toes and land in a star
  const turned = (p: BodyPose, a: number): BodyPose => {
    const c = Math.cos(a), sn = Math.sin(a), rv = (v: V3): V3 => [v[0] * c + v[2] * sn, v[1], -v[0] * sn + v[2] * c];
    const rl = (l?: Limb): Limb | undefined => l && { ...l, upper: rv(l.upper), lower: rv(l.lower), end: l.end && rv(l.end) };
    return { ...p, hips: { ...p.hips, yaw: (p.hips?.yaw ?? 0) + a }, armL: rl(p.armL), armR: rl(p.armR), legL: rl(p.legL), legR: rl(p.legR) };
  };
  const swing = (s: number): BodyPose => ({
    ...sway(s, 0.08), spine: [0.05, 0.25 * s, -0.08 * s], head: [0, 0.2 * s, 0],
    armL: s > 0 ? { upper: [0.75, -0.55, 0.3], lower: [0.6, 0.5, 0.6], grip: 0.6 } : { upper: [0.1, -0.7, 0.7], lower: [-0.7, 0.3, 0.6], grip: 0.6 },
    armR: s > 0 ? { upper: [-0.1, -0.7, 0.7], lower: [0.7, 0.3, 0.6], grip: 0.6 } : { upper: [-0.75, -0.55, 0.3], lower: [-0.6, 0.5, 0.6], grip: 0.6 },
  });
  const windUp: BodyPose = {
    ...rig.stance({ dy: -0.2, yaw: -0.45, pitch: 0.12 }, { x: 0.04 }, { x: -0.04 }), spine: [0.12, -0.5, 0], head: [0, 0.3, 0],
    armL: { upper: [-0.3, -0.5, 0.8], lower: [-0.9, 0.1, 0.4], grip: 0.6 }, armR: { upper: [-0.6, -0.6, -0.5], lower: [-0.5, -0.3, 0.8], grip: 0.6 },
  };
  const tuck: BodyPose = {
    ...rig.stance({ dy: 0.03 }, { x: -0.06, heel: 0.6, out: 0.02 }, { x: 0.06, heel: 0.6, out: 0.02 }), spine: [-0.04, 0, 0], head: [-0.1, 0, 0],
    armL: { upper: [0.45, -0.8, 0.3], lower: [-0.7, 0.35, 0.6], grip: 0.6 }, armR: { upper: [-0.45, -0.8, 0.3], lower: [0.7, 0.35, 0.6], grip: 0.6 },
  };
  const star: BodyPose = {
    ...rig.stance({ dy: -0.1, x: 0.04, roll: 0.06 }, { x: 0.2, out: 0.3 }, { x: -0.2, out: 0.3 }), spine: [-0.08, 0.1, 0.1], head: [-0.3, -0.35, 0],
    armR: { upper: [-0.62, 0.76, 0.1], lower: [-0.62, 0.76, 0.1], end: [-0.62, 0.76, 0.1], grip: 0.95, point: true },
    armL: { upper: [0.78, -0.6, 0.1], lower: [0.78, -0.6, 0.1], end: [0.78, -0.6, 0.1], grip: 0 },
  };
  const starB: BodyPose = { ...star, ...rig.stance({ dy: -0.13, x: 0.05, roll: 0.07 }, { x: 0.2, out: 0.3 }, { x: -0.2, out: 0.3 }) };
  const Q4 = Math.PI / 2;
  out.push(rig.clip('dance_whirl', ([[0, swing(1)], [0.5, swing(-1)], [1.0, swing(1)], [1.5, swing(-1)], [1.9, windUp], [2.1, tuck],
    [2.24, turned(tuck, Q4)], [2.38, turned(tuck, 2 * Q4)], [2.52, turned(tuck, 3 * Q4)], [2.66, tuck], [2.85, star], [3.3, starB], [3.7, star], [4.0, swing(1)]] as [number, BodyPose][])
    .map(([t, pose]) => ({ t, pose })), { flow: true }));


  // ---- eating and drinking at a table. The body sits as in the library's chair clip (hips 0.54 m up and a third of
  // a metre behind the feet), the table top is about 0.73 m above the feet and starts just in front of them, the plate
  // lies 0.2 m in from its edge and the glass stands to the right of the plate (see TABLE below).
  {
    const sit: Hips = { y: 0.54, z: -0.323, pitch: 0.06 };
    const legs = rig.stance(sit, { x: 0.1, z: 0.12 }, { x: -0.1, z: 0.12 });
    type Arm = { at: V3; bend: V3; end: V3; palm: V3; grip: number };
    const T = TABLE.top, PZ = TABLE.plate, GX = TABLE.glass[0], GZ = TABLE.glass[1];
    const restL: Arm = { at: [0.2, T + 0.055, 0.1], bend: [0.7, -0.6, -0.4], end: [-0.25, -0.05, 1], palm: [0, -1, 0], grip: 0.25 };
    const restR: Arm = { at: [-0.2, T + 0.055, 0.1], bend: [-0.7, -0.6, -0.4], end: [0.25, -0.05, 1], palm: [0, -1, 0], grip: 0.25 };
    const make = (b: { lean?: number; nod?: number; turn?: number; L?: Arm; R?: Arm }): BodyPose => {
      const L = b.L ?? restL, R = b.R ?? restR;
      const pose: BodyPose = {
        ...legs, spine: [0.14 + (b.lean ?? 0), 0, 0], head: [b.nod ?? 0.05, b.turn ?? 0, 0],
        armL: { upper: [0, -1, 0], lower: [0, -1, 0], end: L.end, palm: L.palm, grip: L.grip },
        armR: { upper: [0, -1, 0], lower: [0, -1, 0], end: R.end, palm: R.palm, grip: R.grip },
      };
      return rig.reach(pose, { armL: { at: L.at, bend: L.bend }, armR: { at: R.at, bend: R.bend } });
    };
    const keys = (name: string, steps: [number, BodyPose][]) => out.push(rig.clip(name, steps.map(([t, pose]) => ({ t, pose })), { flow: true, loop: false }));
    const rest = make({});
    out.push(rig.clip('chairTable', [{ t: 0, pose: rest }, { t: 2.4, pose: make({ lean: 0.015, nod: 0.03, turn: 0.05 }) }, { t: 4.8, pose: rest }]));

    // eat: the right hand goes to the plate, picks something up, carries it to the mouth, comes back; two chews
    const pinch = (x: number, y: number, z: number, up: number): Arm => ({ at: [x, y, z], bend: [-0.75, -0.5 + 0.2 * up, -0.4], end: [0.5, -0.55 + 1.2 * up, 0.65 - 1.0 * up], palm: [0.3, -0.9 + 0.7 * up, -0.2 - 0.6 * up], grip: 0.62 });
    const overPlate = pinch(-0.09, T + 0.15, PZ - 0.04, 0), onPlate = pinch(-0.07, T + 0.1, PZ - 0.03, 0.05);
    const half = pinch(-0.12, T + 0.26, PZ - 0.1, 0.5), atMouth = pinch(-0.1, 1.045, 0.085, 1);
    keys('chairEat', [[0, rest], [0.34, make({ nod: 0.3, lean: 0.03, R: overPlate })], [0.52, make({ nod: 0.34, lean: 0.04, R: onPlate })], [0.72, make({ nod: 0.25, lean: 0.06, R: half })],
      [0.98, make({ nod: 0.2, lean: 0.12, R: atMouth })], [1.16, make({ nod: 0.24, lean: 0.13, R: atMouth })], [1.5, make({ nod: 0.05, lean: 0.03, R: half })], [1.8, make({ nod: 0.14 })],
      [1.96, make({ nod: 0.03 })], [2.12, make({ nod: 0.14 })], [2.3, rest]]);

    // sip: the right hand takes the glass by its side, lifts it to the lips, the head tips back, and sets it down again
    const hold = (x: number, y: number, z: number, tip: number): Arm => ({ at: [x - 0.075, y + 0.02, z - 0.035], bend: [-0.6, -0.75, -0.3], end: [0.85, 0.1 + 0.45 * tip, 0.5 - 0.3 * tip], palm: [0.5, 0.1, 0.85], grip: 0.55 });
    const GY = T + 0.07;                                  // height of the middle of the glass when it stands on the table
    const reachG: Arm = { ...hold(GX - 0.05, GY, GZ - 0.04, 0), grip: 0.15 }, gripG = hold(GX, GY, GZ, 0);
    const lift = hold(-0.06, 0.98, 0.2, 0.1), lips = hold(-0.01, 1.07, 0.055, 0.45), tipped = hold(-0.01, 1.095, 0.04, 1);
    keys('chairSip', [[0, rest], [0.36, make({ nod: 0.18, turn: -0.12, R: reachG })], [0.56, make({ nod: 0.18, turn: -0.12, R: gripG })], [0.86, make({ nod: 0.1, R: lift })],
      [1.14, make({ nod: 0.0, lean: 0.02, R: lips })], [1.5, make({ nod: -0.3, lean: -0.05, R: tipped })], [1.78, make({ nod: -0.32, lean: -0.05, R: tipped })], [2.06, make({ nod: 0.05, R: lift })],
      [2.42, make({ nod: 0.16, turn: -0.1, R: gripG })], [2.62, make({ nod: 0.1, turn: -0.06, R: reachG })], [2.9, rest]]);
  }
  out.push(...surfClips(rig));
  return out;
}

/**
 * Where things are on a table in front of a seated character, in the character's own space (metres; +x is its left,
 * +z forward, y above the feet): height of the top, how far ahead the middle of the plate is, and where the glass
 * stands (x, z). The dining code lays the table to these numbers and the seated clips reach for them.
 */
export const TABLE = { top: 0.73, plate: 0.23, glass: [-0.2, 0.33] as [number, number] };

/** Dances in the order the game cycles through them: clip name and the name shown to the player. `floor`: hands or back on the ground, not for everybody. */
/** `beat`: seconds from one beat to the next, and when the first one falls (the body is at its lowest). */
export const DANCES: { clip: string; name: string; floor?: boolean; beat: [number, number] }[] = [
  { clip: 'dance', name: '律动', beat: [0.5, 0.255] }, { clip: 'dance_street', name: '街舞', beat: [0.4747, 0.176] }, { clip: 'dance_moon', name: '太空步', beat: [0.5188, 0.1] }, { clip: 'dance_robot', name: '机械舞', beat: [0.486, 0] }, { clip: 'dance_break', name: '霹雳舞', floor: true, beat: [0.5272, 0] },
  { clip: 'dance_flare', name: '托马斯全旋', floor: true, beat: [0.701, 0.295] }, { clip: 'dance_shuffle', name: '鬼步舞', beat: [0.4113, 0.16] }, { clip: 'dance_kemu', name: '科目三', beat: [0.42, 0.202] }, { clip: 'dance_floss', name: '甩手舞', beat: [0.376, 0.09] },
  { clip: 'dance_ripple', name: '电流舞', beat: [0.6125, 0] }, { clip: 'dance_disco', name: '迪斯科', beat: [0.5, 0.386] }, { clip: 'dance_hula', name: '草裙舞', beat: [0.5, 0.496] }, { clip: 'dance_seaweed', name: '海草舞', beat: [0.6, 0.316] }, { clip: 'dance_whirl', name: '旋风转', beat: [0.5, 0] },
];

/** The moments that matter in the clips that handle things, in seconds from the start of the clip (see acts.ts), and the hand that holds the item. */
export const CUES: Record<string, { hand: 'handL' | 'handR'; length: number; pull?: number; at: Record<string, number> }> = {
  ...ACT_CUES,
  chairEat: { hand: 'handR', length: 2.3, at: { take: 0.52, bite: 1.02, back: 1.5, chew1: 1.8, chew2: 2.12 } },
  chairSip: { hand: 'handR', length: 2.9, at: { grab: 0.56, lips: 1.14, tipped: 1.5, lowered: 2.06, down: 2.42 } },
};
