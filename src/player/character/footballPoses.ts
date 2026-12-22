import type * as THREE from 'three';
import { mirrorPose, type BodyPose, type Limb, type PoseRig } from './poses';

/** Moments in the football clips (seconds from the start), and how far to the side a dive carries the body (metres). */
export const FOOT_CUES = {
  kick: { length: 0.78, at: { contact: 0.32 } },
  kickPass: { length: 0.5, at: { contact: 0.2 } },
  goalCheer: { length: 1.3, at: {} },
  keeperDiveL: { length: 1.1, at: { stretch: 0.36, land: 0.62, travel: 0.9 } },
  keeperUpL: { length: 0.95, at: {} },
} as const;

/**
 * Football: shooting, passing, celebrating, and a goalkeeper's stance, side-steps, dives and getting up.
 * Dives and get-ups leave the origin where it was: after `keeperUp…` the body stands `travel` metres to the side.
 */
export function footballClips(rig: PoseRig): THREE.AnimationClip[] {
  const out: THREE.AnimationClip[] = [];
  const once = (name: string, steps: [number, BodyPose][]) => out.push(rig.clip(name, steps.map(([t, pose]) => ({ t, pose })), { flow: true, loop: false }));
  const both = (name: string, steps: [number, BodyPose][]) => { once(name + 'L', steps); once(name + 'R', steps.map(([t, p]) => [t, mirrorPose(p)])); };
  const arm = (s: number, x: number, y: number, z: number, x2: number, y2: number, z2: number, grip = 0.25): Limb => ({ upper: [x * s, y, z], lower: [x2 * s, y2, z2], grip });
  const relaxed: BodyPose = { ...rig.stance({}, {}, {}), armL: arm(1, 0.2, -1, 0.05, 0.08, -1, 0.3), armR: arm(-1, 0.2, -1, 0.05, 0.08, -1, 0.3) };

  // ---- shooting with the right foot: a last long step on the left, hip and knee whip through, body over the ball
  const plant = (dy: number, pitch: number, yaw: number, x = 0.03) => rig.stance({ dy, pitch, yaw, x, z: 0.02 }, { z: 0.1, x: -0.02 }, { z: -0.1 });
  const windUp: BodyPose = {
    ...plant(-0.07, 0.02, -0.38), spine: [-0.06, 0.5, 0.05], head: [0.34, -0.1, 0],
    legR: { upper: [-0.16, -0.78, -0.6], lower: [-0.05, -0.12, -1], end: [0, -0.75, -0.65] },
    armL: arm(1, 0.85, -0.05, 0.5, 0.6, 0.2, 0.75), armR: arm(-1, 0.6, -0.65, -0.45, 0.5, -0.5, -0.1),
  };
  const whip: BodyPose = {
    ...plant(-0.09, 0.12, -0.1), spine: [0.14, 0.12, 0.02], head: [0.36, 0, 0],
    legR: { upper: [-0.1, -0.95, 0.12], lower: [-0.03, -0.62, -0.78], end: [0, -0.95, -0.2] },
    armL: arm(1, 0.9, -0.3, 0.15, 0.7, -0.1, 0.5), armR: arm(-1, 0.7, -0.6, -0.15, 0.6, -0.4, 0.35),
  };
  const strike: BodyPose = {
    ...plant(-0.07, 0.06, 0.14), spine: [0.18, -0.18, 0], head: [0.34, 0.02, 0],
    legR: { upper: [-0.05, -0.88, 0.48], lower: [0.0, -0.92, 0.36], end: [0.02, -0.55, 0.85] },
    armL: arm(1, 0.85, -0.45, -0.25, 0.8, -0.35, 0.1), armR: arm(-1, 0.6, -0.65, 0.35, 0.4, -0.3, 0.8),
  };
  const through: BodyPose = {
    ...rig.stance({ dy: -0.02, pitch: -0.12, yaw: 0.34, x: 0.03, z: 0.06 }, { z: 0.1, x: -0.02, heel: 0.4 }, {}), spine: [0.16, -0.34, 0], head: [0.12, -0.08, 0],
    legR: { upper: [0.1, -0.3, 0.95], lower: [0.18, 0.02, 1], end: [0.15, 0.55, 0.85] },
    armL: arm(1, 0.7, -0.5, -0.55, 0.8, -0.3, -0.25), armR: arm(-1, 0.4, -0.45, 0.75, 0.1, 0.1, 0.95),
  };
  const landing: BodyPose = { ...rig.stance({ dy: -0.07, z: 0.06, pitch: 0.06 }, { z: 0.02, heel: 0.2 }, { z: 0.24 }), spine: [0.08, 0, 0], head: [-0.02, 0, 0], armL: arm(1, 0.5, -0.85, 0.05, 0.3, -0.8, 0.4), armR: arm(-1, 0.5, -0.85, 0.05, 0.3, -0.8, 0.4) };
  once('kick', [[0, relaxed], [0.15, windUp], [0.25, whip], [0.32, strike], [0.44, through], [0.6, landing], [0.78, relaxed]]);

  // ---- a pass with the inside of the foot: short back-swing, the foot turned out, hardly any follow-through
  const passBack: BodyPose = { ...plant(-0.05, 0.05, -0.12), spine: [0.08, 0.14, 0], head: [0.32, 0, 0], legR: { upper: [-0.14, -0.94, -0.3], lower: [-0.04, -0.75, -0.65], end: [-0.8, -0.25, 0.4] }, armL: arm(1, 0.5, -0.8, 0.2, 0.3, -0.6, 0.6), armR: arm(-1, 0.45, -0.85, -0.2, 0.3, -0.85, 0.2) };
  const passHit: BodyPose = { ...plant(-0.05, 0.05, 0.08), spine: [0.1, -0.1, 0], head: [0.32, 0, 0], legR: { upper: [-0.08, -0.93, 0.36], lower: [0, -0.96, 0.24], end: [-0.9, -0.05, 0.4] }, armL: arm(1, 0.5, -0.85, -0.15, 0.35, -0.8, 0.2), armR: arm(-1, 0.4, -0.85, 0.2, 0.25, -0.6, 0.6) };
  const passOut: BodyPose = { ...passHit, legR: { upper: [-0.02, -0.8, 0.58], lower: [0.05, -0.85, 0.5], end: [-0.85, 0.1, 0.5] } };
  once('kickPass', [[0, relaxed], [0.1, passBack], [0.2, passHit], [0.3, passOut], [0.5, relaxed]]);

  // ---- a goal: down into the knees, both fists up with a leap, and one more pump
  const crouch: BodyPose = { ...rig.stance({ dy: -0.24, pitch: 0.3, z: -0.05 }, { x: 0.05, heel: 0.2 }, { x: -0.05, heel: 0.2 }), spine: [0.2, 0, 0], head: [-0.2, 0, 0], armL: arm(1, 0.4, -0.75, -0.5, 0.2, -0.4, 0.8, 1), armR: arm(-1, 0.4, -0.75, -0.5, 0.2, -0.4, 0.8, 1) };
  const leap: BodyPose = {
    hips: { dy: 0.26, pitch: -0.1 }, spine: [-0.14, 0, 0], head: [-0.25, 0, 0], armL: arm(1, 0.35, 0.92, 0.1, 0.12, 0.98, 0.1, 1), armR: arm(-1, 0.35, 0.92, 0.1, 0.12, 0.98, 0.1, 1),
    legL: { upper: [0.14, -0.9, 0.35], lower: [0.06, -0.55, -0.82], end: [0, -0.9, -0.3] }, legR: { upper: [-0.14, -0.96, -0.05], lower: [-0.06, -0.8, -0.55], end: [0, -0.95, 0.1] },
  };
  const down: BodyPose = { ...rig.stance({ dy: -0.14, pitch: 0.08 }, { x: 0.08 }, { x: -0.08 }), spine: [0.04, 0, 0], head: [-0.2, 0, 0], armL: arm(1, 0.6, 0.45, 0.35, 0.05, 0.95, 0.25, 1), armR: arm(-1, 0.6, 0.45, 0.35, 0.05, 0.95, 0.25, 1) };
  const pump: BodyPose = { ...rig.stance({ dy: -0.02 }, { x: 0.08, heel: 0.3 }, { x: -0.08, heel: 0.3 }), spine: [-0.1, 0, 0], head: [-0.25, 0, 0], armL: leap.armL, armR: leap.armR };
  once('goalCheer', [[0, relaxed], [0.18, crouch], [0.42, leap], [0.66, down], [0.86, pump], [1.04, down], [1.3, relaxed]]);

  // ---- the goalkeeper: on bent knees, hands open in front, small bounces
  const guard = (dy: number, x = 0, lean = 0, l = {}, r = {}): BodyPose => ({
    ...rig.stance({ dy, pitch: 0.3, z: -0.07, x, roll: lean }, { x: 0.14, z: 0.02, heel: 0.12, ...l }, { x: -0.14, z: 0.02, heel: 0.12, ...r }), spine: [0.16, 0, 0], head: [-0.34, 0, 0],
    armL: { upper: [0.62, -0.62, 0.45], lower: [0.05, 0.08, 1], end: [0.0, 0.7, 0.75], palm: [-0.1, -0.3, 1], grip: 0.08 },
    armR: { upper: [-0.62, -0.62, 0.45], lower: [-0.05, 0.08, 1], end: [0.0, 0.7, 0.75], palm: [0.1, -0.3, 1], grip: 0.08 },
  });
  const set = guard(-0.16);
  out.push(rig.clip('keeperReady', [[0, set], [0.3, guard(-0.19, 0.015)], [0.6, set], [0.9, guard(-0.19, -0.015)], [1.2, set]].map(([t, pose]) => ({ t: t as number, pose: pose as BodyPose })), { flow: true }));
  // side-steps to the left: the left foot reaches out, the right one follows; feet never cross
  const shuffle: [number, BodyPose][] = [
    [0, guard(-0.17, 0, 0, { x: 0.12 }, { x: -0.12 })], [0.1, guard(-0.13, 0.05, -0.05, { x: 0.28, y: 0.07 }, { x: -0.14, heel: 0.35 })],
    [0.2, guard(-0.19, 0.07, -0.03, { x: 0.24 }, { x: -0.24, heel: 0.4 })], [0.3, guard(-0.14, 0.02, 0.02, { x: 0.13 }, { x: -0.13, y: 0.07 })], [0.4, guard(-0.17, 0, 0, { x: 0.12 }, { x: -0.12 })]];
  out.push(rig.clip('keeperShuffle', shuffle.map(([t, pose]) => ({ t, pose })), { flow: true }));
  out.push(rig.clip('keeperShuffleR', shuffle.map(([t, pose]) => ({ t, pose: mirrorPose(pose) })), { flow: true }));

  // ---- a dive to the left: weight onto the left foot, push off, full stretch, down on the side with both hands behind the ball
  const T = FOOT_CUES.keeperDiveL.at.travel;
  const reachOut = (x: number, y: number, z = 0.16): { armL: Limb; armR: Limb } => ({
    armL: { upper: [x, y, z], lower: [x, y * 0.7, z + 0.05], end: [x, y * 0.6, z], palm: [0.1, 0, 1], grip: 0.05 },
    armR: { upper: [x, y + 0.22, z + 0.12], lower: [x, y * 0.7, z], end: [x, y * 0.6, z], palm: [0.1, 0, 1], grip: 0.05 },
  });
  const load: BodyPose = { ...rig.stance({ dy: -0.3, x: 0.18, pitch: 0.22, roll: -0.34 }, { x: 0.3 }, { x: -0.1, heel: 0.5 }), spine: [0.1, 0, -0.1], head: [-0.2, 0.1, 0.1], ...reachOut(0.75, -0.1, 0.55) };
  const flight: BodyPose = {
    hips: { x: T * 0.62, y: 0.78, z: 0, roll: -1.12, pitch: 0.05 }, spine: [0, 0, -0.14], head: [-0.05, 0.1, 0.25], ...reachOut(0.95, 0.42),
    legL: { upper: [-0.55, -0.8, 0.16], lower: [-0.65, -0.72, -0.12], end: [-0.5, -0.85, 0.1] }, legR: { upper: [-0.86, -0.3, 0.32], lower: [-0.55, -0.75, -0.3], end: [-0.6, -0.8, 0] },
  };
  const stretch: BodyPose = {
    hips: { x: T * 0.88, y: 0.58, z: 0, roll: -1.45, pitch: 0.03 }, spine: [-0.05, 0, -0.06], head: [-0.05, 0.05, 0.2], ...reachOut(1, 0.1),
    legL: { upper: [-0.97, -0.2, 0.1], lower: [-0.9, -0.3, -0.25], end: [-0.95, -0.25, 0] }, legR: { upper: [-0.9, 0.12, 0.42], lower: [-0.8, -0.3, -0.45], end: [-0.9, -0.3, 0] },
  };
  const lying = (y: number, fold: number): BodyPose => ({
    hips: { x: T, y, z: 0, roll: -1.55, pitch: 0.0 }, spine: [0.08 * fold, 0, 0], head: [0.02, 0.05, 0.12], ...reachOut(1, 0.02, 0.2 + 0.25 * fold),
    legL: { upper: [-0.95, -0.04, 0.2 + 0.25 * fold], lower: [-0.95, -0.03, -0.25 * fold], end: [-0.95, 0, 0.15] }, legR: { upper: [-0.8, 0.12, 0.35 + 0.35 * fold], lower: [-0.85, -0.14, -0.35 * fold], end: [-0.9, 0, 0.2] },
  });
  both('keeperDive', [[0, set], [0.1, load], [0.24, flight], [0.36, stretch], [0.62, lying(0.17, 0.2)], [0.85, lying(0.16, 0.6)], [1.1, lying(0.16, 0.6)]]);
  // and up again over the right knee
  const shift = (p: BodyPose, x: number): BodyPose => ({ ...p, hips: { ...p.hips, x: (p.hips?.x ?? 0) + x } });
  const kneel: BodyPose = {
    hips: { x: T - 0.12, y: 0.42, z: -0.08, roll: -0.5, pitch: 0.5 }, spine: [0.3, 0, 0], head: [-0.4, 0, 0.2],
    armL: { upper: [0.5, -0.8, 0.35], lower: [0.15, -0.98, 0.1], end: [0.4, -0.3, 0.8], grip: 0 }, armR: arm(-1, 0.3, -0.7, 0.6, 0, -0.5, 0.85),
    legL: { upper: [-0.1, -0.55, 0.8], lower: [-0.35, -0.5, -0.8], end: [-0.2, -0.75, -0.6] }, legR: { upper: [-0.5, -0.45, 0.72], lower: [-0.1, -0.98, -0.1], end: [-0.2, -0.1, 0.97] },
  };
  const rise: BodyPose = shift(guard(-0.32), T);
  both('keeperUp', [[0, lying(0.16, 0.6)], [0.3, kneel], [0.62, rise], [0.95, shift(set, T)]]);
  return out;
}
