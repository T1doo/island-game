import type * as THREE from 'three';
import type { BodyPose, PoseRig, V3 } from './poses';

/**
 * Poses for riding a surfboard. The body's origin is the middle of the deck and +Z is the nose of the board.
 * On its feet the rider stands sideways, left foot forward, chest towards the right of the board (-X).
 */
export function surfClips(rig: PoseRig): THREE.AnimationClip[] {
  const out: THREE.AnimationClip[] = [], H = rig.pelvisHeight;
  const sole = rig.at('foot_l')[1];         // height of the ankle when the foot is flat

  // ---- lying on the board
  const lying = (l: V3[], r: V3[], turn = 0): BodyPose => ({
    hips: { y: 0.13, z: -0.16, pitch: Math.PI / 2 - 0.1, roll: 0.05 * turn }, spine: [-0.46, 0.04 * turn, 0], head: [-0.78, 0, 0],
    armL: { upper: l[0], lower: l[1], end: l[2], grip: 0.05 }, armR: { upper: [-r[0][0], r[0][1], r[0][2]], lower: [-r[1][0], r[1][1], r[1][2]], end: [-r[2][0], r[2][1], r[2][2]], grip: 0.05 },
    legL: { upper: [0.09, -0.02, -1], lower: [0.03, 0.07 + 0.05 * turn, -1], end: [0, 0.05, -1] }, legR: { upper: [-0.09, -0.02, -1], lower: [-0.03, 0.07 - 0.05 * turn, -1], end: [0, 0.05, -1] },
  });
  // the crawl stroke: reach past the nose, sink the hand, pull along the rail, lift it out behind
  const reach: V3[] = [[0.42, -0.1, 0.9], [0.18, -0.2, 0.96], [0.05, -0.25, 0.96]], sink: V3[] = [[0.62, -0.42, 0.66], [0.18, -0.9, 0.4], [0.05, -0.98, 0.15]];
  const pull: V3[] = [[0.78, -0.5, -0.12], [0.08, -0.98, -0.12], [0, -0.92, -0.4]], lift: V3[] = [[0.74, 0.02, -0.66], [0.5, -0.5, -0.7], [0.3, -0.6, -0.7]];
  const over: V3[] = [[0.86, 0.36, 0.3], [0.5, -0.55, 0.66], [0.3, -0.6, 0.74]];
  const cycle = [reach, sink, pull, lift, over, reach];
  const at = (u: number): V3[] => {
    const f = (((u % 1) + 1) % 1) * 5, i = Math.floor(f), k = f - i;
    return cycle[i].map((v, j) => v.map((c, a) => c + (cycle[i + 1][j][a] - c) * k) as V3);
  };
  const strokes = Array.from({ length: 11 }, (_, i) => ({ t: i * 0.13, pose: lying(at(i / 10), at(i / 10 + 0.5), Math.sin((i / 10) * 2 * Math.PI)) }));
  out.push(rig.clip('paddle', strokes, { flow: true }));
  // resting between waves: hands flat on the deck, looking about
  const hands: V3[] = [[0.62, -0.62, 0.1], [-0.28, -0.42, 0.86], [-0.1, -0.1, 1]];
  const rest = lying(hands, hands), look: BodyPose = { ...rest, spine: [-0.5, 0, 0], head: [-0.74, 0.45, 0] };
  out.push(rig.clip('prone', ([rest, { ...rest, spine: [-0.48, 0, 0] }, look, { ...look, head: [-0.74, -0.4, 0] }, rest] as BodyPose[]).map((pose, i) => ({ t: i * 1.5, pose }))));

  // ---- on the feet. `low` 0 upright .. 1 deep in a crouch
  const stand = (o: { low: number; lean?: number; twist?: number; front: V3[]; rear: V3[]; bob?: number; look?: number; wide?: number }): BodyPose => {
    const w = 0.33 + (o.wide ?? 0);
    const pose: BodyPose = {
      hips: { y: H - 0.1 - 0.33 * o.low + (o.bob ?? 0), x: 0.05 + 0.1 * o.low, z: -0.03, yaw: -1.2, pitch: 0.16 + 0.3 * o.low },
      spine: [0.12 + 0.34 * o.low + (o.lean ?? 0), 0.42 + (o.twist ?? 0), 0], head: [-0.2 - 0.36 * o.low, o.look ?? 0.72, 0],
      armL: { upper: o.front[0], lower: o.front[1], end: o.front[2], grip: 0.12 }, armR: { upper: o.rear[0], lower: o.rear[1], end: o.rear[2], grip: 0.12 },
      legL: { upper: [0, -1, 0], lower: [0, -1, 0], end: [-0.86, -0.02, 0.5] }, legR: { upper: [0, -1, 0], lower: [0, -1, 0], end: [-1, -0.02, -0.06] },
    };
    return rig.reach(pose, { legL: { at: [0.05, sole, w], bend: [-1, 0.1, 0.35] }, legR: { at: [0.05, sole, -w - 0.03], bend: [-1, 0.1, 0.1] } });
  };
  const front: V3[] = [[-0.16, -0.3, 0.94], [-0.42, 0.12, 0.9], [-0.4, 0.05, 0.92]], rear: V3[] = [[-0.3, -0.36, -0.88], [-0.74, 0.18, -0.64], [-0.8, 0.1, -0.58]];
  const frontB: V3[] = [[-0.2, -0.4, 0.9], [-0.44, 0.0, 0.9], [-0.4, -0.05, 0.92]], rearB: V3[] = [[-0.26, -0.26, -0.93], [-0.7, 0.3, -0.64], [-0.8, 0.2, -0.56]];
  const loop = (name: string, period: number, a: BodyPose, b: BodyPose) => out.push(rig.clip(name, [{ t: 0, pose: a }, { t: period / 2, pose: b }, { t: period, pose: a }]));
  loop('surf', 1.5, stand({ low: 0.42, front, rear }), stand({ low: 0.52, front: frontB, rear: rearB, bob: -0.01 }));
  // a hard turn towards the toes or the heels: the shoulders lead
  loop('surfToe', 0.9, stand({ low: 0.72, lean: 0.12, twist: -0.3, front: [[-0.55, -0.4, 0.74], [-0.78, -0.3, 0.54], [-0.8, -0.3, 0.5]], rear: [[-0.2, 0.05, -0.98], [-0.4, 0.55, -0.72], [-0.4, 0.5, -0.76]] }),
    stand({ low: 0.78, lean: 0.14, twist: -0.34, front: [[-0.55, -0.44, 0.7], [-0.78, -0.36, 0.5], [-0.8, -0.3, 0.5]], rear: [[-0.2, 0.1, -0.98], [-0.4, 0.6, -0.68], [-0.4, 0.5, -0.76]] }));
  loop('surfHeel', 0.9, stand({ low: 0.6, lean: -0.16, twist: 0.3, look: 0.86, front: [[0.3, 0.0, 0.95], [0.2, 0.35, 0.9], [0.2, 0.3, 0.9]], rear: [[-0.6, -0.2, -0.76], [-0.85, 0.15, -0.5], [-0.9, 0.1, -0.4]] }),
    stand({ low: 0.66, lean: -0.18, twist: 0.34, look: 0.86, front: [[0.32, 0.05, 0.94], [0.2, 0.4, 0.88], [0.2, 0.3, 0.9]], rear: [[-0.6, -0.26, -0.74], [-0.85, 0.1, -0.5], [-0.9, 0.1, -0.4]] }));
  // folded up small under the lip, the back hand trailing in the wall
  loop('surfTuck', 1.1, stand({ low: 1.08, lean: 0.16, wide: 0.05, front: [[-0.25, -0.5, 0.82], [-0.3, 0.0, 0.95], [-0.3, 0, 0.95]], rear: [[0.1, -0.25, -0.95], [0.55, 0.1, -0.8], [0.6, 0.1, -0.78]] }),
    stand({ low: 1.14, lean: 0.18, wide: 0.05, front: [[-0.25, -0.46, 0.84], [-0.3, 0.05, 0.95], [-0.3, 0, 0.95]], rear: [[0.1, -0.2, -0.96], [0.55, 0.18, -0.78], [0.6, 0.1, -0.78]] }));
  // off the lip: knees up, one hand down on the rail, the other thrown high
  loop('surfAir', 0.8, stand({ low: 1.12, lean: 0.3, front: [[-0.2, 0.62, 0.76], [-0.1, 0.9, 0.42], [-0.1, 0.9, 0.4]], rear: [[-0.42, -0.86, -0.25], [-0.2, -0.97, 0.1], [0.1, -0.9, 0.3]] }),
    stand({ low: 1.18, lean: 0.32, front: [[-0.2, 0.7, 0.68], [-0.1, 0.94, 0.34], [-0.1, 0.9, 0.4]], rear: [[-0.42, -0.86, -0.25], [-0.2, -0.97, 0.1], [0.1, -0.9, 0.3]] }));
  return out;
}
