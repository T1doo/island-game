import * as THREE from 'three';

/**
 * Hand-authored poses for actions the animation library lacks (tree climbing, sunbathing, waving...).
 * A pose says where each limb segment points, in character space: +X is the character's left, +Y up, +Z forward.
 * PoseRig turns poses into bone rotations for a particular skeleton, and key-framed poses into AnimationClips.
 */
export type V3 = [number, number, number];
export interface Limb { upper: V3; lower: V3; end?: V3; grip?: number }
export interface BodyPose {
  /** pelvis: y is the absolute height above the feet origin (default: standing height + dy); angles in radians */
  hips?: { x?: number; y?: number; dy?: number; z?: number; pitch?: number; yaw?: number; roll?: number };
  spine?: V3;      // pitch (+ forward), yaw (+ left), roll, spread over the three spine bones
  head?: V3;       // same, relative to the chest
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
  const ml = (l?: Limb): Limb | undefined => l && { upper: mv(l.upper), lower: mv(l.lower), end: l.end && mv(l.end), grip: l.grip };
  const ma = (v?: V3): V3 | undefined => v && [v[0], -v[1], -v[2]];
  return {
    hips: p.hips && { ...p.hips, x: -(p.hips.x ?? 0), yaw: -(p.hips.yaw ?? 0), roll: -(p.hips.roll ?? 0) },
    spine: ma(p.spine), head: ma(p.head), armL: ml(p.armR), armR: ml(p.armL), legL: ml(p.legR), legR: ml(p.legL),
  };
};

const RELAXED_ARM = (s: number): Limb => ({ upper: [0.2 * s, -1, 0.02], lower: [0.1 * s, -1, 0.22], grip: 0.25 });
const STANDING_LEG = (s: number): Limb => ({ upper: [0.03 * s, -1, 0.02], lower: [0, -1, -0.04] });

export class PoseRig {
  private bones = new Map<string, RestBone>();
  private order: string[] = [];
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
    this.pelvisHeight = this.bones.get('pelvis')!.worldP.y;
  }

  private dir(from: string, to: string): THREE.Vector3 {
    return this.bones.get(to)!.worldP.clone().sub(this.bones.get(from)!.worldP).normalize();
  }

  /** Bone rotations (local) and pelvis position (local to the root bone) for a pose. */
  solve(pose: BodyPose): { quats: Map<string, THREE.Quaternion>; pelvis: THREE.Vector3 } {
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
      const fe = l.end ? new THREE.Quaternion().setFromUnitVectors(this.dir(end, tip).applyQuaternion(fl), vec(l.end)).multiply(fl) : fl;
      F.set(up, fu); F.set(lo, fl); F.set(end, fe);
      if (l.grip !== undefined) {
        for (const [name, q] of this.fist) if (name.endsWith('_' + side)) { const r = this.bones.get(name); if (r) local.set(name, r.localQ.clone().slerp(q, l.grip)); }
      }
    };
    limb(chest, ['upperarm_l', 'lowerarm_l', 'hand_l'], 'middle_01_l', pose.armL ?? RELAXED_ARM(1), Z, 'l');
    limb(chest, ['upperarm_r', 'lowerarm_r', 'hand_r'], 'middle_01_r', pose.armR ?? RELAXED_ARM(-1), Z, 'r');
    limb(fHips, ['thigh_l', 'calf_l', 'foot_l'], 'ball_l', pose.legL ?? STANDING_LEG(1), Z.clone().negate(), 'l');
    limb(fHips, ['thigh_r', 'calf_r', 'foot_r'], 'ball_r', pose.legR ?? STANDING_LEG(-1), Z.clone().negate(), 'r');

    const world = new Map<string, THREE.Quaternion>(), quats = new Map<string, THREE.Quaternion>();
    for (const name of this.order) {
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

  /** Bake key-framed poses into a clip. For a loop, repeat the first pose as the last key. */
  clip(name: string, keys: Key[], fps = 30): THREE.AnimationClip {
    const solved = keys.map((k) => this.solve(k.pose));
    const dur = keys[keys.length - 1].t;
    const frames = Math.max(1, Math.round(dur * fps)) + 1;
    const times = new Float32Array(frames);
    const tracks: THREE.KeyframeTrack[] = [];
    const seg = (t: number): [number, number] => {
      let i = 0;
      while (i < keys.length - 2 && t > keys[i + 1].t) i++;
      const span = keys[i + 1] ? keys[i + 1].t - keys[i].t : 1;
      return [i, keys[i + 1] ? smooth((t - keys[i].t) / span) : 0];
    };
    for (let fi = 0; fi < frames; fi++) times[fi] = keys.length > 1 ? (fi / (frames - 1)) * dur : 0;
    const q = new THREE.Quaternion();
    for (const bone of this.order) {
      const vals = new Float32Array(frames * 4);
      for (let fi = 0; fi < frames; fi++) {
        const [i, u] = seg(times[fi]);
        q.copy(solved[i].quats.get(bone)!);
        if (solved[i + 1]) q.slerp(solved[i + 1].quats.get(bone)!, u);
        q.toArray(vals, fi * 4);
      }
      tracks.push(new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, times, vals));
    }
    const pv = new Float32Array(frames * 3), p = new THREE.Vector3();
    for (let fi = 0; fi < frames; fi++) {
      const [i, u] = seg(times[fi]);
      p.copy(solved[i].pelvis);
      if (solved[i + 1]) p.lerp(solved[i + 1].pelvis, u);
      p.toArray(pv, fi * 3);
    }
    tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', times, pv));
    return new THREE.AnimationClip(name, Math.max(dur, 1e-3), tracks);
  }
}

/** The custom clips. Names match the animation names the game asks for. */
export function buildPoseClips(rig: PoseRig): THREE.AnimationClip[] {
  const out: THREE.AnimationClip[] = [];
  const loop = (name: string, period: number, a: BodyPose, b: BodyPose) => out.push(rig.clip(name, [{ t: 0, pose: a }, { t: period / 2, pose: b }, { t: period, pose: a }]));

  // ---- standing at ease: weight on one leg, slow breathing, a glance around now and then
  const arm = (s: number, out = 0.15, fwd = 0.16): Limb => ({ upper: [out * s, -1, -0.03], lower: [0.06 * s, -1, fwd], end: [0.02 * s, -1, fwd + 0.12], grip: 0.32 });
  const idleA: BodyPose = {
    hips: { roll: 0.02, yaw: 0.03 }, spine: [0.015, -0.02, -0.02], head: [0.02, -0.02, 0.0],
    armL: arm(1), armR: arm(-1, 0.17, 0.2),
    legL: { upper: [0.085, -1, 0.0], lower: [0.035, -1, -0.03], end: [0.2, -0.02, 1] }, legR: { upper: [-0.07, -1, 0.045], lower: [-0.03, -1, -0.075], end: [-0.26, -0.02, 1] },
  };
  const idleB: BodyPose = { ...idleA, spine: [-0.012, -0.02, -0.02], head: [0.035, -0.02, 0.0], armL: arm(1, 0.165, 0.15), armR: arm(-1, 0.185, 0.19) };
  const idleC: BodyPose = { ...idleA, spine: [0.012, 0.03, -0.015], head: [0.0, 0.2, 0.01] };
  const idleD: BodyPose = { ...idleB, spine: [-0.012, 0.0, -0.02], head: [0.03, 0.06, 0.0] };
  out.push(rig.clip('idle', [idleA, idleB, idleA, idleB, idleC, idleD, idleA, idleB, idleA].map((pose, i) => ({ t: i * 1.9, pose }))));

  // ---- climbing a trunk: hug it, opposite hand and foot reach up together
  const climbA: BodyPose = {
    hips: { dy: -0.2, z: -0.07, pitch: 0.16, roll: 0.05 }, spine: [0.1, 0.1, 0], head: [-0.5, 0, 0],
    armR: { upper: [-0.22, 0.72, 0.66], lower: [0.42, 0.62, 0.66], grip: 0.5 },
    armL: { upper: [0.3, 0.05, 0.95], lower: [-0.5, 0.55, 0.67], grip: 0.5 },
    legL: { upper: [0.62, 0.2, 0.76], lower: [-0.42, -0.84, 0.34], end: [-0.3, -0.5, 0.8] },
    legR: { upper: [-0.6, -0.42, 0.68], lower: [0.36, -0.93, 0.0], end: [0.3, -0.55, 0.78] },
  };
  loop('climb', 1.0, climbA, mirrorPose(climbA));

  // ---- climbing a rock face: flatter and wider, body close to the wall
  const wallA: BodyPose = {
    hips: { dy: -0.14, z: 0.02, pitch: 0.1, roll: 0.07 }, spine: [0.04, 0.12, 0], head: [-0.42, 0, 0],
    armR: { upper: [-0.5, 0.78, 0.36], lower: [-0.12, 0.92, 0.36], grip: 0.6 },
    armL: { upper: [0.86, 0.25, 0.44], lower: [0.1, 0.9, 0.42], grip: 0.6 },
    legL: { upper: [0.72, 0.28, 0.63], lower: [-0.1, -0.98, 0.16], end: [0.4, -0.5, 0.76] },
    legR: { upper: [-0.4, -0.88, 0.25], lower: [0.05, -0.99, -0.12], end: [-0.4, -0.5, 0.76] },
  };
  loop('wall', 1.1, wallA, mirrorPose(wallA));

  // ---- at the top of the tree: legs gripping, both hands working overhead
  const pickA: BodyPose = {
    hips: { dy: -0.2, z: -0.07, pitch: 0.1 }, spine: [-0.06, 0, 0], head: [-0.55, 0, 0],
    armL: { upper: [0.22, 0.9, 0.36], lower: [-0.16, 0.9, 0.4], grip: 0.3 },
    armR: { upper: [-0.3, 0.82, 0.48], lower: [0.2, 0.86, 0.46], grip: 0.7 },
    legL: { upper: [0.62, -0.05, 0.78], lower: [-0.4, -0.88, 0.25], end: [-0.3, -0.5, 0.8] },
    legR: { upper: [-0.62, -0.05, 0.78], lower: [0.4, -0.88, 0.25], end: [0.3, -0.5, 0.8] },
  };
  const pickB: BodyPose = { ...pickA, spine: [-0.1, 0.06, 0], armL: { upper: [0.3, 0.82, 0.48], lower: [-0.2, 0.86, 0.46], grip: 0.7 }, armR: { upper: [-0.22, 0.9, 0.36], lower: [0.16, 0.9, 0.4], grip: 0.3 } };
  loop('pick', 0.7, pickA, pickB);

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
  return out;
}
