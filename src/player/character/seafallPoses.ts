import type * as THREE from 'three';
import { mirrorPose, type BodyPose, type Limb, type PoseRig, type V3 } from './poses';

/** Seconds of the steps that are copied from the blue-footed boobies: when the foot is highest, and how long all of it takes. */
export const BIRD_STEP = { top: 0.3, length: 0.78 } as const;

/**
 * Dancing like a blue-footed booby: arms held back like folded wings, one foot lifted high with the toes up, then the
 * other, and at the end wings, chest and nose to the sky.
 */
export function seafallClips(rig: PoseRig): THREE.AnimationClip[] {
  const out: THREE.AnimationClip[] = [];
  /** an arm for a wing: hanging back with the palm to the ground, `k` further out */
  const wing = (s: number, k = 0): Limb => ({ upper: [(0.5 + k * 0.5) * s, -0.85 + k * 0.45, -0.3], lower: [(0.34 + k * 0.5) * s, -0.86 + k * 0.5, -0.36], end: [(0.7 + k * 0.3) * s, -0.25 + k * 0.1, -0.35], grip: 0 });
  const stand = (dy: number, x = 0, k = 0): BodyPose => ({ ...rig.stance({ dy: -0.045 + dy, x, pitch: 0.07 }, { x: 0.02, z: 0.02 }, { x: -0.02, z: 0.02 }), spine: [-0.02, 0, 0], head: [-0.05, 0, 0], armL: wing(1, k), armR: wing(-1, k) });
  out.push(rig.clip('birdStand', [{ t: 0, pose: stand(0) }, { t: 0.9, pose: stand(-0.012, 0.012, 0.08) }, { t: 1.8, pose: stand(0) }, { t: 2.7, pose: stand(-0.012, -0.012, 0.08) }, { t: 3.6, pose: stand(0) }]));

  // the left foot: weight over to the right, the knee comes up and out, the sole shows
  const lift = (k: number): BodyPose => ({
    ...rig.stance({ dy: -0.02 * (1 - k), x: -0.085 * k, roll: -0.1 * k, pitch: -0.03 * k }, { x: 0.02 + 0.12 * k, y: 0.36 * k, z: 0.02 + 0.2 * k, knee: [0.75, 0.25, 0.75] }, { x: -0.02, z: 0.02 }),
    spine: [-0.05 * k, 0, 0.12 * k], head: [0.04 * k, 0.05 * k, -0.12 * k], armL: wing(1, 0.55 * k), armR: wing(-1, 0.75 * k),
  });
  const high = lift(1), toes: BodyPose = { ...high, legL: { ...high.legL!, end: [0.3, 0.62, 0.72] as V3 } };
  const steps: [number, BodyPose][] = [[0, stand(0)], [0.14, lift(0.55)], [BIRD_STEP.top, toes], [0.46, toes], [0.63, lift(0.4)], [BIRD_STEP.length, stand(0)]];
  for (const [name, f] of [['birdStepL', (p: BodyPose) => p], ['birdStepR', mirrorPose]] as const) out.push(rig.clip(name, steps.map(([t, pose]) => ({ t, pose: f(pose) })), { flow: true, loop: false }));

  // pointing to the sky: up on the toes, chest out, head back, arms spread behind like wings
  const sky = (k: number, q = 0): BodyPose => {
    const arm = (s: number): Limb => ({ upper: [0.86 * s, -0.55 + 0.75 * k + q, -0.42], lower: [0.72 * s, -0.5 + 1.15 * k + q, -0.46], end: [0.6 * s, -0.3 + 1.2 * k, -0.6], grip: 0 });
    return { ...rig.stance({ dy: -0.09 * (1 - k) + 0.05 * k, pitch: 0.12 - 0.02 * k }, { x: 0.03, heel: 0.5 * k }, { x: -0.03, heel: 0.5 * k }), spine: [0.1 - 0.34 * k, 0, 0], head: [-0.62 * k, 0, 0], armL: arm(1), armR: arm(-1) };
  };
  out.push(rig.clip('birdSky', [{ t: 0, pose: sky(0) }, { t: 0.42, pose: sky(1) }, { t: 0.62, pose: sky(1, 0.05) }, { t: 0.82, pose: sky(1, -0.03) }, { t: 1.02, pose: sky(1, 0.05) }, { t: 1.7, pose: sky(1) }, { t: 2.15, pose: stand(0) }], { flow: true, loop: false }));
  return out;
}
