import * as THREE from 'three';
import type { BodyPose, Foot, Hips, Key, Limb, PoseRig, V3 } from './poses';

/**
 * What the islanders do with their day: sweeping, strumming, painting, mending nets, tai chi, keeping shop, and the
 * gestures that go with a conversation. Built like the clips in poses.ts; every name starts with `n_`.
 *
 * Things held in both hands (a broom, a rod) are laid through the two palms by the game (see npc/wear.ts), so the hands here
 * only have to be in the right places. A ukulele hangs on the chest, and the hands follow the chest.
 */

/** Where the ukulele sits on the chest of a body in its rest pose: middle of the sound box, and the way its neck points. */
export const UKE = { at: [-0.07, 1.1, 0.205] as V3, neck: [0.93, 0.33, 0.12] as V3 };
/** Where the hand under a tray is: to the left, above the hips, in front. */
export const TRAY: V3 = [0.24, 0.2, 0.3];
/** Height of the shop counters the sellers lean on, for a body in its own (unscaled) size. */
const COUNTER = 1.05;

interface Hand { at: V3; bend?: V3; end: V3; palm?: V3; grip?: number; point?: boolean }
interface Body { hips?: Hips; l?: Foot; r?: Foot; spine?: V3; head?: V3; L?: Hand; R?: Hand; armL?: Limb; armR?: Limb }

export function buildNpcClips(rig: PoseRig): THREE.AnimationClip[] {
  const out: THREE.AnimationClip[] = [];
  const H = rig.pelvisHeight;
  const rest = (s: number, out = 0.17, fwd = 0.18): Limb => ({ upper: [out * s, -1, -0.02], lower: [0.07 * s, -1, fwd], end: [0.02 * s, -1, fwd + 0.1], grip: 0.3 });
  /** hand hanging at the wrist, knuckles forward */
  const body = (b: Body): BodyPose => {
    const pose: BodyPose = { ...rig.stance(b.hips ?? {}, b.l ?? {}, b.r ?? {}), spine: b.spine ?? [0.01, 0, 0], head: b.head ?? [0.02, 0, 0], armL: b.armL ?? rest(1), armR: b.armR ?? rest(-1) };
    const to: Parameters<PoseRig['reach']>[1] = {};
    const set = (key: 'armL' | 'armR', h: Hand, s: number) => {
      pose[key] = { upper: [0, -1, 0], lower: [0, -1, 0], end: h.end, palm: h.palm, grip: h.grip ?? 0.3, point: h.point };
      to[key] = { at: h.at, bend: h.bend ?? [0.75 * s, -0.7, -0.35] };
    };
    if (b.L) set('armL', b.L, 1);
    if (b.R) set('armR', b.R, -1);
    return rig.reach(pose, to);
  };
  const clip = (name: string, keys: [number, Body][], o: { flow?: boolean; loop?: boolean; hold?: number } = { flow: true }) =>
    out.push(rig.clip(name, keys.map(([t, b]): Key => ({ t, pose: body(b) })), { loop: true, ...o }));

  /** Sitting on a seat: the same hips and feet as the library's chair pose, which is what Player.sitOn is made for. */
  const SEAT = { hips: { y: 0.575, z: -0.33, pitch: -0.06 } as Hips, l: { x: 0.05, out: 0.2 } as Foot, r: { x: -0.05, out: 0.2 } as Foot };

  /** A point fixed to the chest in the rest pose, where it is once hips and spine have moved. */
  const chest = (b: Body, p: V3, off: V3 = [0, 0, 0]): V3 => {
    const e = (v: V3 | undefined, k = 1) => new THREE.Quaternion().setFromEuler(new THREE.Euler((v?.[0] ?? 0) * k, (v?.[1] ?? 0) * k, (v?.[2] ?? 0) * k, 'YXZ'));
    const h = b.hips ?? {};
    let f = e([h.pitch ?? 0, h.yaw ?? 0, h.roll ?? 0]);
    const at = new THREE.Vector3(h.x ?? 0, h.y ?? H + (h.dy ?? 0), h.z ?? 0);
    let from = 'pelvis';
    for (const bone of ['spine_01', 'spine_02', 'spine_03']) {
      at.add(new THREE.Vector3(...rig.at(bone)).sub(new THREE.Vector3(...rig.at(from))).applyQuaternion(f));
      f = f.clone().multiply(e(b.spine, 1 / 3)); from = bone;
    }
    const v = new THREE.Vector3(p[0] + off[0], p[1] + off[1], p[2] + off[2]).sub(new THREE.Vector3(...rig.at('spine_03'))).applyQuaternion(f).add(at);
    return [v.x, v.y, v.z];
  };

  // ------------------------------------------------------------------ standing about
  // hands folded in front, listening
  const fold = (k: number): Body => ({
    hips: { roll: 0.015, x: 0.012 }, spine: [0.02 + 0.012 * k, 0, 0], head: [0.05, 0.03 * k, 0.03],
    L: { at: [0.06, H + 0.09, 0.2], end: [-0.9, -0.35, 0.2], palm: [0, 0.1, -1], grip: 0.45 }, R: { at: [-0.05, H + 0.1, 0.235], end: [0.9, -0.35, 0.1], palm: [0, 0.1, -1], grip: 0.45 },
  });
  clip('n_listen', [[0, fold(0)], [1.7, fold(1)], [3.4, fold(0)], [5.1, fold(-1)], [6.8, fold(0)]]);
  // hands clasped behind the back, rocking a little: how old men look at the sea
  const behind = (k: number, look = 0): Body => ({
    hips: { dy: 0, z: 0.01 * k }, spine: [0.1 + 0.01 * k, 0.03 * look, 0], head: [-0.06, look, 0],
    L: { at: [0.06, H + 0.02, -0.19], bend: [0.9, -0.1, -0.5], end: [-0.8, -0.6, -0.1], palm: [0, 0, -1], grip: 0.4 }, R: { at: [-0.03, H + 0.05, -0.215], bend: [-0.9, -0.1, -0.5], end: [0.8, -0.6, -0.05], palm: [0, 0, -1], grip: 0.4 },
  });
  clip('n_behind', [[0, behind(0)], [2, behind(1)], [3.6, behind(0, 0.3)], [5.6, behind(1, 0.32)], [7.4, behind(0, -0.2)], [9.2, behind(1, -0.15)], [10.8, behind(0)]]);
  // one hand on the hip
  const akimbo = (k: number, look = 0): Body => ({
    hips: { roll: -0.045, x: -0.03 }, l: { x: 0.03 }, spine: [0.0, 0.05, 0.05 + 0.01 * k], head: [0.02, look, -0.03],
    L: { at: [0.2, H + 0.1, -0.02], bend: [1, 0.05, -0.35], end: [-0.75, -0.5, 0.35], palm: [-1, 0, 0], grip: 0.3 }, armR: rest(-1, 0.2, 0.2),
  });
  clip('n_akimbo', [[0, akimbo(0)], [2.2, akimbo(1)], [4.4, akimbo(0, 0.28)], [6.2, akimbo(1, 0.25)], [8, akimbo(0)]]);
  // a hand over the eyes, scanning the water
  const scan = (yaw: number): Body => ({
    spine: [-0.02, yaw * 0.4, 0], head: [0.0, yaw * 0.6, 0],
    R: { at: [-0.13 + yaw * 0.12, H + 0.72, 0.15], bend: [-0.8, -0.35, 0.25], end: [0.88, 0.22, 0.3], palm: [0, -0.75, -0.4], grip: 0.05 }, armL: rest(1, 0.22),
  });
  clip('n_scan', [[0, scan(-0.35)], [1.2, scan(-0.42)], [3.4, scan(0.35)], [4.6, scan(0.42)], [6.8, scan(-0.35)]]);
  const glass = (yaw: number): Body => ({
    spine: [-0.03, yaw * 0.6, 0], head: [0.02, yaw * 0.4, 0],
    L: { at: chest({ spine: [-0.03, yaw * 0.6, 0] }, [0.075, H + 0.66, 0.2]), bend: [0.8, -0.6, 0], end: [-0.25, 0.95, 0.15], palm: [-1, 0, -0.1], grip: 0.6 },
    R: { at: chest({ spine: [-0.03, yaw * 0.6, 0] }, [-0.075, H + 0.66, 0.2]), bend: [-0.8, -0.6, 0], end: [0.25, 0.95, 0.15], palm: [1, 0, -0.1], grip: 0.6 },
  });
  clip('n_binoculars', [[0, glass(-0.45)], [2.5, glass(-0.5)], [6, glass(0.45)], [8, glass(0.5)], [12, glass(-0.45)]]);
  clip('n_glass', [[0, glass(0)], [2, glass(0.03)], [4, glass(0)]]);              // held on one thing

  // ------------------------------------------------------------------ talking
  const palmUp = (s: number, x: number, y: number, z: number): Hand => ({ at: [x * s, H + y, z], end: [0.35 * s, 0.12, 1], palm: [0.1 * s, 1, 0.1], grip: 0.12 });
  const lean = (k: number, yaw = 0): Pick<Body, 'spine' | 'head'> => ({ spine: [0.03 + 0.05 * k, yaw * 0.5, 0], head: [0.04 + 0.05 * k, yaw * 0.5, 0.05 * k] });
  // the right hand turns a thought over
  clip('n_talkA', [
    [0, { ...lean(0), R: palmUp(-1, 0.2, 0.14, 0.26) }], [0.5, { ...lean(1, 0.08), R: palmUp(-1, 0.27, 0.27, 0.34) }], [0.95, { ...lean(0.4, 0.05), R: palmUp(-1, 0.24, 0.18, 0.33) }],
    [1.4, { ...lean(1, -0.05), R: palmUp(-1, 0.32, 0.28, 0.32) }], [2.0, { ...lean(0.3), R: palmUp(-1, 0.24, 0.17, 0.29) }], [2.6, { ...lean(0), R: palmUp(-1, 0.2, 0.14, 0.26) }],
  ]);
  // both hands open: "that is how it is"
  clip('n_talkB', [
    [0, { ...lean(0), L: palmUp(1, 0.17, 0.12, 0.26), R: palmUp(-1, 0.17, 0.12, 0.26) }], [0.55, { ...lean(0.8), L: palmUp(1, 0.34, 0.26, 0.28), R: palmUp(-1, 0.34, 0.26, 0.28) }],
    [1.2, { ...lean(0.5, 0.08), L: palmUp(1, 0.31, 0.21, 0.3), R: palmUp(-1, 0.31, 0.21, 0.3) }], [1.8, { ...lean(0.9, -0.06), L: palmUp(1, 0.25, 0.26, 0.34), R: palmUp(-1, 0.2, 0.16, 0.3) }],
    [2.8, { ...lean(0), L: palmUp(1, 0.17, 0.12, 0.26), R: palmUp(-1, 0.17, 0.12, 0.26) }],
  ]);
  // a hand to the heart
  const heart = (k: number): Body => ({ hips: { roll: 0.02 }, spine: [0.02 + 0.05 * k, 0, 0.02 * k], head: [0.03 + 0.1 * k, 0, 0.08 * k], R: { at: [0.0, H + 0.36, 0.2 - 0.015 * k], end: [0.92, 0.32, 0.12], palm: [0, 0, -1], grip: 0.08 } });
  clip('n_heart', [[0, heart(0.3)], [0.5, heart(1)], [1.5, heart(0.8)], [2.1, heart(1)], [2.6, heart(0.3)]]);
  // chin in hand
  const think = (k: number): Body => ({
    hips: { roll: 0.03 }, spine: [0.04, 0.03 * k, 0.02], head: [0.1 - 0.05 * k, 0.12 * k, 0.1],
    L: { at: [-0.08, H + 0.2, 0.22], end: [-0.95, 0.05, -0.05], palm: [0, -0.2, -1], grip: 0.35 }, R: { at: [-0.05, H + 0.55, 0.17], bend: [-0.45, -1, 0.35], end: [0.3, 0.9, -0.1], palm: [0.4, 0.1, -0.9], grip: 0.55 },
  });
  clip('n_think', [[0, think(0)], [1.6, think(1)], [3.2, think(-0.6)], [4.6, think(0)]]);
  // pointing the way
  const pointing = (k: number): Body => ({
    spine: [-0.02, -0.28 - 0.05 * k, 0], head: [-0.02, 0.18 + 0.2 * k, 0],
    R: { at: [-0.42, H + 0.5 + 0.02 * k, 0.4], bend: [-0.5, -1, 0], end: [-0.6, 0.12, 0.8], palm: [0.6, -0.5, 0.5], grip: 0.9, point: true }, armL: rest(1, 0.2),
  });
  clip('n_point', [[0, pointing(0)], [0.5, pointing(0.2)], [1.2, pointing(1)], [1.9, pointing(0.1)], [2.6, pointing(0)]]);
  // laughing: shoulders shaking, a hand on the belly
  const laugh = (k: number, b: number): Body => ({
    hips: { dy: -0.015 - 0.012 * b }, spine: [-0.06 - 0.05 * k + 0.05 * b, 0, 0], head: [-0.16 - 0.08 * k + 0.05 * b, 0.05, 0.05],
    L: { at: [0.03, H + 0.17 + 0.01 * b, 0.19], end: [-0.95, 0.1, 0.05], palm: [0, 0, -1], grip: 0.1 }, armR: rest(-1, 0.24, 0.3),
  });
  clip('n_laugh', [[0, laugh(0, 0)], [0.2, laugh(1, 1)], [0.4, laugh(1, 0)], [0.6, laugh(1, 1)], [0.8, laugh(1, 0)], [1.0, laugh(0.9, 1)], [1.2, laugh(0.8, 0)], [1.45, laugh(0.4, 0.7)], [1.8, laugh(0, 0)]]);
  // thanks: palms together, a small bow
  const bow = (k: number): Body => ({
    hips: { pitch: 0.12 * k, z: -0.04 * k }, spine: [0.3 * k, 0, 0], head: [0.2 * k, 0, 0],
    L: { at: chest({ hips: { pitch: 0.12 * k, z: -0.04 * k }, spine: [0.3 * k, 0, 0] }, [0.035, H + 0.27, 0.27]), end: [-0.1, 0.95, 0.12], palm: [-1, 0, 0], grip: 0 },
    R: { at: chest({ hips: { pitch: 0.12 * k, z: -0.04 * k }, spine: [0.3 * k, 0, 0] }, [-0.035, H + 0.27, 0.27]), end: [0.1, 0.95, 0.12], palm: [1, 0, 0], grip: 0 },
  });
  clip('n_bow', [[0, bow(0)], [0.45, bow(1)], [0.95, bow(1)], [1.5, bow(0)]]);

  // ------------------------------------------------------------------ keeping shop
  const counter = (k: number, look: number, up = 0): Body => ({
    hips: { z: -0.05, pitch: 0.08, x: 0.03 * k }, l: { z: -0.02 }, r: { z: -0.06 }, spine: [0.12, look * 0.2, 0], head: [-0.12, look, 0],
    L: { at: [0.3, COUNTER + up, 0.3], bend: [0.8, -0.1, -0.6], end: [-0.3, -0.12, 0.95], palm: [0, -1, 0], grip: 0.12 }, R: { at: [-0.3, COUNTER + up, 0.3], bend: [-0.8, -0.1, -0.6], end: [0.3, -0.12, 0.95], palm: [0, -1, 0], grip: 0.12 },
  });
  clip('n_counter', [[0, counter(0, 0)], [2, counter(1, 0.1)], [4, counter(0, 0.4)], [5.6, counter(-1, 0.38)], [7.4, counter(0, -0.35)], [9, counter(1, -0.3)], [10.4, counter(0, 0)]]);
  // the same at a bar, whose top is higher
  const BAR = 0.085;
  clip('n_bar', [[0, counter(0, 0, BAR)], [2, counter(1, 0.1, BAR)], [4, counter(0, 0.4, BAR)], [5.6, counter(-1, 0.38, BAR)], [7.4, counter(0, -0.35, BAR)], [9, counter(1, -0.3, BAR)], [10.4, counter(0, 0, BAR)]]);
  // putting the goods in order
  const pick = (s: number, x: number, up: number): Hand => ({ at: [x, COUNTER + 0.05 + up, 0.36], bend: [0.8 * s, -0.4, -0.4], end: [-0.12 * s, -0.55, 0.85], palm: [0, -0.8, -0.5], grip: 0.4 });
  const arrange = (xl: number, ul: number, xr: number, ur: number, yaw: number): Body => ({ hips: { z: -0.06, pitch: 0.1, x: yaw * 0.12 }, spine: [0.2, yaw, 0], head: [0.22, yaw * 0.6, 0], L: pick(1, xl, ul), R: pick(-1, xr, ur) });
  clip('n_arrange', [[0, arrange(0.24, 0.02, -0.2, 0.02, 0)], [0.6, arrange(0.3, 0.14, -0.2, 0.0, 0.12)], [1.2, arrange(0.4, 0.02, -0.14, 0.12, 0.2)], [1.9, arrange(0.26, 0.1, -0.3, 0.14, 0)], [2.6, arrange(0.2, 0.0, -0.42, 0.02, -0.2)], [3.3, arrange(0.16, 0.12, -0.32, 0.12, -0.1)], [4, arrange(0.24, 0.02, -0.2, 0.02, 0)]]);
  clip('n_barArrange', [[0, arrange(0.24, 0.105, -0.2, 0.105, 0)], [0.6, arrange(0.3, 0.225, -0.2, 0.085, 0.12)], [1.2, arrange(0.4, 0.105, -0.14, 0.205, 0.2)], [1.9, arrange(0.26, 0.185, -0.3, 0.225, 0)], [2.6, arrange(0.2, 0.085, -0.42, 0.105, -0.2)], [3.3, arrange(0.16, 0.205, -0.32, 0.205, -0.1)], [4, arrange(0.24, 0.105, -0.2, 0.105, 0)]]);
  // picking tea: one hand after the other takes a shoot from the top of the row; every few, both go to the basket at the hip
  const leaf = (s: number, x: number, z: number, up: number, close: number): Hand => ({ at: [x, 0.83 + up, z], bend: [0.8 * s, -0.35, -0.45], end: [-0.12 * s, -0.5, 0.86], palm: [-0.15 * s, -0.9, -0.3], grip: 0.3 + 0.35 * close });
  const picking = (l: [number, number, number, number], r: [number, number, number, number], yaw: number): Body => ({ hips: { z: -0.09, pitch: 0.2, yaw: yaw * 0.3 }, l: { z: -0.03 }, r: { z: -0.08 }, spine: [0.34, yaw, 0], head: [0.3, yaw * 0.7, 0], L: leaf(1, ...l), R: leaf(-1, ...r) });
  const drop = (k: number): Body => ({ hips: { z: -0.05, pitch: 0.08 }, l: { z: -0.03 }, r: { z: -0.08 }, spine: [0.2, 0.12, 0], head: [0.36, 0.16, 0],
    L: { at: [0.2, H + 0.13 + 0.04 * k, 0.27], bend: [0.9, -0.3, -0.4], end: [-0.45, -0.8, 0.3], palm: [-0.5, -0.4, -0.7], grip: 0.5 - 0.35 * k }, R: { at: [0.05, H + 0.15 + 0.04 * k, 0.29], bend: [-0.8, -0.4, -0.3], end: [0.75, -0.55, 0.2], palm: [0.2, -0.6, -0.7], grip: 0.5 - 0.35 * k } });
  clip('n_pick', [
    [0, picking([0.2, 0.5, 0.08, 0], [-0.2, 0.46, 0.1, 0], 0)], [0.45, picking([0.24, 0.56, 0, 1], [-0.16, 0.44, 0.1, 0], 0.08)], [0.75, picking([0.24, 0.5, 0.12, 1], [-0.14, 0.56, 0, 1], 0)], [1.1, picking([0.12, 0.6, 0, 1], [-0.16, 0.5, 0.12, 1], 0.05)],
    [1.45, picking([0.14, 0.5, 0.12, 1], [-0.27, 0.58, 0, 1], -0.1)], [1.8, picking([0.3, 0.6, 0, 1], [-0.24, 0.48, 0.12, 1], 0.08)], [2.15, picking([0.26, 0.48, 0.12, 1], [-0.08, 0.6, 0, 1], 0)], [2.7, drop(0)], [3.05, drop(1)], [3.4, drop(0.3)], [4, picking([0.2, 0.5, 0.08, 0], [-0.2, 0.46, 0.1, 0], 0)],
  ]);
  // at the grill: turning skewers with the tongs, the other hand fanning the coals
  const grill = (rx: number, ry: number, roll: number, ly: number): Body => ({
    hips: { z: -0.05, pitch: 0.06 }, l: { x: 0.03 }, r: { x: -0.03 }, spine: [0.14, -0.06, 0], head: [0.24, -0.04, 0],
    R: { at: [rx, H + 0.13 + ry, 0.36], bend: [-0.85, -0.4, -0.3], end: [0.12, -0.35, 0.92], palm: [0.75, -0.3 + roll, 0], grip: 0.85 },
    L: { at: [0.27, H + 0.12 + ly, 0.33], bend: [0.85, -0.5, -0.2], end: [-0.45, 0.0, 0.9], palm: [-0.4, -0.7, 0], grip: 0.85 },
  });
  clip('n_grill', [[0, grill(-0.2, 0, 0, 0)], [0.35, grill(-0.18, 0.06, 0.4, 0.08)], [0.7, grill(-0.16, 0.0, 0.9, -0.02)], [1.05, grill(-0.1, 0.0, 0.2, 0.08)], [1.4, grill(-0.02, 0.06, 0.4, -0.02)], [1.75, grill(0, 0.0, 0.9, 0.08)], [2.1, grill(-0.08, 0.05, 0.2, -0.02)], [2.45, grill(-0.16, 0.03, 0.0, 0.08)], [2.8, grill(-0.2, 0, 0, 0)]]);

  // ------------------------------------------------------------------ in the restaurant
  // behind the bar: turning a glass in the cloth, holding it to the light
  const polish = (a: number, up = 0): Body => ({
    hips: { roll: 0.015, x: 0.01 }, spine: [0.06 - 0.06 * up, 0.04 * up, 0], head: [0.2 - 0.32 * up, 0.08 * up, 0.03],
    L: { at: [0.07, H + 0.2 + 0.26 * up, 0.28 + 0.04 * up], bend: [0.8, -0.6, -0.2], end: [-0.55, 0.1, 0.8], palm: [-0.8, 0, -0.5], grip: 0.8 },
    R: { at: [-0.0 + 0.022 * Math.cos(a) - 0.1 * up, H + 0.285 + 0.018 * Math.sin(a) - 0.06 * up, 0.3 + 0.018 * Math.sin(a)], bend: [-0.85, -0.5, -0.2], end: [0.7, 0.05, 0.65], palm: [0.7, 0, -0.6], grip: 0.6 },
  });
  clip('n_polish', [...Array.from({ length: 13 }, (_, i): [number, Body] => [i * 0.3, polish(i * Math.PI / 2)]), [4.5, polish(0, 1)], [5.9, polish(0.6, 1)], [6.6, polish(0)]]);
  // the shaker beside the ear
  const shake = (k: number, y: number): Body => ({
    hips: { yaw: -0.08, dy: -0.01 * k }, spine: [-0.02, -0.14, 0.02 * k], head: [0.02, 0.2, 0.04],
    R: { at: [-0.17 - 0.03 * k, H + 0.44 + y, 0.25 + 0.075 * k], bend: [-1, -0.45, 0], end: [0.6, 0.35, 0.7], palm: [0.6, 0, -0.7], grip: 0.72 },
    L: { at: [-0.06 - 0.03 * k, H + 0.53 + y, 0.29 + 0.075 * k], bend: [0.8, -0.8, 0.1], end: [-0.75, 0.2, 0.6], palm: [-0.5, -0.3, -0.8], grip: 0.65 },
  });
  clip('n_shake', Array.from({ length: 9 }, (_, i): [number, Body] => [i * 0.12, shake(i % 2 ? 1 : -1, i % 4 === 1 ? 0.03 : 0)]));
  // tossing what is in the wok
  const wok = (rx: number, rz: number, ry: number): Body => ({
    hips: { z: -0.05, pitch: 0.05 }, l: { x: 0.03 }, r: { x: -0.03 }, spine: [0.13, 0.05, 0], head: [0.26, 0, 0],
    R: { at: [rx, H + 0.2 + ry, rz], bend: [-0.85, -0.4, -0.3], end: [0.15, -0.5, 0.85], palm: [0.8, -0.3, 0], grip: 0.85 },
    L: { at: [0.24, H + 0.1, 0.32], bend: [0.85, -0.5, -0.2], end: [-0.2, -0.2, 0.95], palm: [0, -1, 0], grip: 0.6 },
  });
  clip('n_wok', [[0, wok(-0.2, 0.34, 0)], [0.35, wok(-0.1, 0.42, -0.02)], [0.7, wok(0.0, 0.4, 0.05)], [1.0, wok(-0.06, 0.32, 0.02)], [1.35, wok(-0.18, 0.4, -0.02)], [1.7, wok(-0.1, 0.44, 0.07)], [2.1, wok(-0.2, 0.34, 0)]]);
  // ------------------------------------------------------------------ in the café
  // pouring milk into a cup: high and thin, then low and swaying to draw with it, then a look at what came of it
  const pour = (jx: number, up: number, tilt: number, look = 0): Body => ({
    hips: { z: -0.03, pitch: 0.04, roll: 0.01 }, spine: [0.16 - 0.1 * look, 0.02, 0], head: [0.34 - 0.12 * look, -0.02, 0.05 + 0.12 * look],
    L: { at: [0.045, H + 0.16 + 0.1 * look, 0.31], bend: [0.85, -0.5, -0.2], end: [-0.62, 0.05, 0.75], palm: [-0.75, 0.1, -0.55], grip: 0.5 },
    R: { at: [-0.1 - 0.1 * tilt + jx - 0.05 * look, H + 0.325 + 0.055 * tilt + up - 0.165 * look, 0.275 + 0.02 * tilt], bend: [-0.95, -0.1, -0.2], end: [0.9, -0.12 - 0.95 * tilt, 0.42], palm: [0.4, -0.1, -0.9], grip: 0.8 },
  });
  clip('n_latte', [[0, pour(0, 0.03, 0)], [0.8, pour(0, 0.07, 0.75)], [2.0, pour(0.01, 0.08, 0.85)], [2.7, pour(0, 0.0, 0.85)], ...Array.from({ length: 9 }, (_, i): [number, Body] => [3.0 + i * 0.26, pour(i % 2 ? 0.022 : -0.022, 0.0 + 0.002 * i, 0.9)]), [5.5, pour(0.03, 0.04, 0.5)], [6.1, pour(0, 0.02, 0)], [7.1, pour(0, 0, 0, 1)], [8.6, pour(0, 0, 0, 1)], [9.6, pour(0, 0.03, 0)]]);
  // kneading: both heels of the hands push the dough away, fold it back, a quarter turn
  const TABLE = 0.985, knead = (push: number, up: number, turn = 0): Body => ({
    hips: { z: -0.1 + 0.05 * push, pitch: 0.12 + 0.05 * push, dy: -0.012 }, l: { z: 0.1 }, r: { z: -0.08 }, spine: [0.26 + 0.08 * push, turn * 0.1, 0], head: [0.2, turn * 0.05, 0],
    L: { at: [0.075 - 0.05 * turn, TABLE + 0.085 + up, 0.375 + 0.12 * push - 0.03 * turn], bend: [0.95, 0.1, -0.35], end: [-0.42, -0.42 - 0.2 * push, 0.8], palm: [0, -1, -0.15], grip: 0.22 + 0.3 * up * 8 },
    R: { at: [-0.075 - 0.03 * turn, TABLE + 0.085 + up, 0.375 + 0.12 * push + 0.03 * turn], bend: [-0.95, 0.1, -0.35], end: [0.42, -0.42 - 0.2 * push, 0.8], palm: [0, -1, -0.15], grip: 0.22 + 0.3 * up * 8 },
  });
  clip('n_knead', [0, 1, 2, 3].flatMap((k): [number, Body][] => [[k * 1.4, knead(0, 0)], [k * 1.4 + 0.5, knead(1, -0.012)], [k * 1.4 + 0.75, knead(0.85, 0.0)], [k * 1.4 + 1.02, knead(-0.1, 0.045, k % 2 ? 1 : -1)]]).concat([[5.6, knead(0, 0)]]));
  // a tray on the left hand, the other arm behind the back
  const serve = (k: number, look = 0): Body => ({
    hips: { x: 0.01 * k, roll: 0.008 * k }, spine: [-0.02, look * 0.15, 0], head: [0.03, look, 0],
    L: { at: [TRAY[0], H + TRAY[1] + 0.004 * k, TRAY[2]], bend: [0.55, -1, -0.3], end: [0, 0.05, 1], palm: [0, 1, 0], grip: 0.04 },
    R: { at: [-0.02, H + 0.04, -0.2], bend: [-0.9, -0.1, -0.5], end: [0.8, -0.6, -0.05], palm: [0, 0, -1], grip: 0.4 },
  });
  clip('n_serve', [[0, serve(0)], [2, serve(1, 0.12)], [4, serve(0, 0.3)], [6, serve(-1, 0.1)], [8, serve(0, -0.28)], [10, serve(1, -0.1)], [11.6, serve(0)]]);

  // ------------------------------------------------------------------ sweeping: the broom runs from the upper (left) hand through the lower (right) one to the ground
  const sweep = (s: number, up: number): Body => {
    const hips: Hips = { yaw: 0.16 * s, x: 0.03 * s, pitch: 0.06, dy: -0.03, z: -0.04 };
    return {
      hips, l: { x: 0.06, z: 0.1 }, r: { x: -0.05, z: -0.06 }, spine: [0.16, 0.2 * s, 0], head: [0.24, -0.1 * s, 0],
      L: { at: [0.1 + 0.03 * s, H + 0.4 + 0.02 * up, 0.24], bend: [0.9, -0.35, -0.1], end: [-0.75, 0.1, 0.5], palm: [0.1, -0.5, -0.8], grip: 0.95 },
      R: { at: [-0.03 + 0.17 * s, H + 0.03 + 0.04 * up, 0.42], bend: [-0.85, -0.3, -0.45], end: [0.55, -0.3, 0.75], palm: [0.6, 0.35, -0.5], grip: 0.95 },
    };
  };
  clip('n_sweep', [[0, sweep(1, 0)], [0.55, sweep(-0.2, 0)], [0.95, sweep(-1, 0.6)], [1.3, sweep(-0.4, 1)], [1.7, sweep(0.8, 0.8)], [2.0, sweep(1, 0)]]);

  // ------------------------------------------------------------------ ukulele
  const strum = (name: string, seat: boolean) => {
    const beat = 0.36, keys: [number, Body][] = [];
    const neck = new THREE.Vector3(...UKE.neck).normalize();
    // four bars of two beats; the left hand moves along the neck between them
    const fret = [0.26, 0.3, 0.235, 0.28];
    for (let i = 0; i <= 16; i++) {
      const j = i % 16, bar = j >> 2, down = j % 2 === 0, sway = Math.sin((j / 16) * Math.PI * 2);
      const tap = down ? 0 : 0.3;
      const base: Body = seat ? { hips: { ...SEAT.hips, x: 0.012 * sway }, l: SEAT.l, r: { ...SEAT.r, heel: 0 } } : { hips: { x: 0.03 * sway, roll: 0.03 * sway, dy: -0.012 * tap }, l: { x: 0.03 }, r: { x: -0.03, heel: tap * 0.5 } };
      base.spine = [(seat ? 0.1 : 0.03), 0.05 * sway, 0.035 * sway]; base.head = [0.12 - 0.05 * (j % 4 === 0 ? 1 : 0), 0.22 + 0.08 * sway, 0.07 * sway];
      const f = fret[bar];
      const l = chest(base, UKE.at, [neck.x * f, neck.y * f - 0.045, neck.z * f + 0.03]);
      const r = chest(base, UKE.at, [-0.135, 0.075 + (down ? 0.035 : -0.035), 0.075]);
      base.L = { at: l, bend: [0.7, -0.9, 0.1], end: [-0.35, 0.75, 0.35], palm: [-0.45, 0.5, -0.5], grip: 0.6 };
      base.R = { at: r, bend: [-0.9, -0.35, -0.25], end: [0.86, down ? -0.2 : -0.5, 0.08], palm: [0.05, -0.1, -1], grip: 0.42 };
      keys.push([i * beat / 2 * 1.6, base]);
    }
    clip(name, keys);
  };
  strum('n_strum', false);
  strum('n_strumSit', true);

  // ------------------------------------------------------------------ painting at an easel half a metre in front
  const paint = (x: number, y: number, z: number, back: number, look: number): Body => ({
    hips: { z: -0.03 * back, x: -0.02 * back }, l: { x: 0.03, z: 0.07 }, r: { x: -0.03, z: -0.05 }, spine: [0.05 - 0.12 * back, -0.05, 0], head: [0.05 - 0.05 * back, look, 0.1 * back],
    L: { at: [0.23, H + 0.17, 0.23], bend: [0.7, -0.8, -0.3], end: [-0.4, 0.05, 0.95], palm: [0.05, 1, -0.05], grip: 0.35 },
    R: { at: [x, H + y, z], bend: [-0.8, -0.65, -0.1], end: [0.2, 0.25, 0.95], palm: [0.85, -0.45, 0], grip: 0.72 },
  });
  clip('n_paint', [
    [0, paint(-0.12, 0.42, 0.42, 0, 0)], [0.5, paint(-0.02, 0.45, 0.43, 0, 0.03)], [1.0, paint(-0.14, 0.4, 0.42, 0, 0)], [1.5, paint(-0.02, 0.38, 0.43, 0, 0.03)], [2.1, paint(-0.1, 0.33, 0.42, 0, 0)],
    [2.9, paint(0.08, 0.24, 0.3, 0.1, 0.22)], [3.5, paint(0.1, 0.22, 0.31, 0.1, 0.24)], [4.4, paint(-0.22, 0.25, 0.3, 1, -0.06)], [5.8, paint(-0.22, 0.26, 0.3, 1, 0.08)], [6.7, paint(-0.06, 0.5, 0.43, 0, 0)],
    [7.2, paint(-0.04, 0.42, 0.44, 0, 0)], [7.7, paint(-0.09, 0.5, 0.43, 0, 0)], [8.3, paint(-0.12, 0.42, 0.42, 0, 0)],
  ]);

  // ------------------------------------------------------------------ on a seat
  const onSeat = (b: Body): Body => ({ hips: SEAT.hips, l: SEAT.l, r: SEAT.r, ...b });
  // mending a net on the knees: the right hand draws the needle through and up
  const mend = (rx: number, ry: number, rz: number, nod: number): Body => onSeat({
    spine: [0.24, 0, 0], head: [0.32 + nod, 0, 0],
    L: { at: [0.1, 0.83, 0.12], bend: [0.9, -0.2, -0.3], end: [-0.6, -0.1, 0.75], palm: [-0.2, -0.5, -0.7], grip: 0.6 }, R: { at: [rx, ry, rz], bend: [-0.9, -0.2, -0.3], end: [0.55, 0.05, 0.8], palm: [0.6, -0.5, -0.4], grip: 0.7 },
  });
  clip('n_mend', [[0, mend(0, 0.82, 0.14, 0)], [0.5, mend(0.04, 0.8, 0.17, 0.04)], [1.2, mend(-0.24, 1.02, 0.14, -0.05)], [1.6, mend(-0.22, 1.0, 0.13, -0.04)], [2.2, mend(-0.05, 0.86, 0.12, 0)], [2.8, mend(0, 0.82, 0.14, 0)]]);
  // a rod held over the water, sitting and standing
  const angler = (seat: boolean, lift: number, look: number): Body => {
    const y = seat ? 0.75 : H + 0.02;
    return {
      ...(seat ? SEAT : { hips: { roll: 0.02 }, l: { x: 0.03, z: 0.08 }, r: { x: -0.03, z: -0.05 } }), spine: [0.06 - 0.12 * lift, 0, 0], head: [0.05 - 0.1 * lift, look, 0],
      R: { at: [-0.13, y + 0.02 - 0.02 * lift, (seat ? -0.03 : 0.2)], bend: [-0.8, -0.3, -0.7], end: [0.35, 0.1, 0.9], palm: [0.85, 0.2, -0.3], grip: 0.95 },
      L: { at: [-0.03, y + 0.17 + 0.09 * lift, (seat ? 0.17 : 0.41) - 0.04 * lift], bend: [0.85, -0.55, 0], end: [-0.55, 0.25, 0.75], palm: [-0.4, 0.75, -0.3], grip: 0.95 },
    };
  };
  for (const [name, seat] of [['n_fish', false], ['n_fishSit', true]] as [string, boolean][])
    clip(name, [[0, angler(seat, 0, 0)], [2.4, angler(seat, 0.12, 0.05)], [4.8, angler(seat, 0, 0.25)], [6.2, angler(seat, 0.05, 0.22)], [7.0, angler(seat, 0.9, 0)], [7.5, angler(seat, 0.7, 0)], [8.6, angler(seat, 0, 0)], [11, angler(seat, 0, 0)]]);
  // fanning oneself with a palm-leaf fan
  const fan = (k: number, look = 0): Body => onSeat({
    spine: [-0.06, 0.02, 0], head: [-0.02, look, 0.04],
    R: { at: [-0.17, 1.0 + 0.015 * k, 0.03], bend: [-0.7, -0.9, -0.2], end: [0.35 + 0.45 * k, 0.85, 0.1], palm: [0.2, 0.0, -0.95], grip: 0.85 },
    L: { at: [0.14, 0.7, 0.08], bend: [0.8, -0.2, -0.5], end: [-0.15, -0.25, 0.95], palm: [0, -1, 0], grip: 0.15 },
  });
  clip('n_fanSit', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((i): [number, Body] => [i * 0.42, fan(i % 2, 0.3 * Math.sin((i / 12) * Math.PI * 2))]));
  // reading
  const read = (k: number, page = 0): Body => onSeat({
    spine: [0.14, 0, 0], head: [0.34 + 0.02 * k, 0.05 * k, 0],
    L: { at: [0.12, 0.93, 0.13], bend: [0.75, -0.7, -0.3], end: [-0.3, 0.35, 0.85], palm: [-0.35, 0.8, -0.35], grip: 0.2 },
    R: { at: [-0.12 + 0.13 * page, 0.93 + 0.07 * page, 0.13], bend: [-0.75, -0.7, -0.3], end: [0.3, 0.35, 0.85], palm: [0.35, 0.8, -0.35], grip: 0.2 + 0.3 * page },
  });
  clip('n_read', [[0, read(-1)], [2.2, read(1)], [4.4, read(-1)], [6.6, read(1)], [7.2, read(0, 0.6)], [7.6, read(-1, 1)], [8.1, read(-1)]]);
  // talking and listening on a bench
  const benchHands = (k: number): Pick<Body, 'L' | 'R'> => ({
    L: { at: [0.13, 0.7, 0.08], bend: [0.8, -0.2, -0.5], end: [-0.2, -0.22, 0.95], palm: [0, -1, 0], grip: 0.18 },
    R: k > 0 ? { at: [-0.22 - 0.05 * k, 0.72 + 0.27 * k, 0.1 + 0.07 * k], end: [-0.3, 0.15, 1], palm: [0, 1, 0.1], grip: 0.12 } : { at: [-0.13, 0.7, 0.08], bend: [-0.8, -0.2, -0.5], end: [0.2, -0.22, 0.95], palm: [0, -1, 0], grip: 0.18 },
  });
  clip('n_sitRest', [[0, onSeat({ spine: [0.03, 0, 0], head: [0.0, 0, 0], ...benchHands(0) })], [2.2, onSeat({ spine: [0.05, 0.02, 0], head: [0.02, 0.25, 0], ...benchHands(0) })], [4.2, onSeat({ spine: [0.03, 0.02, 0], head: [0, 0.28, 0], ...benchHands(0) })], [6.4, onSeat({ spine: [0.05, -0.02, 0], head: [0.02, -0.2, 0], ...benchHands(0) })], [8.6, onSeat({ spine: [0.03, 0, 0], head: [0.0, 0, 0], ...benchHands(0) })]]);
  clip('n_sitTalk', [[0, onSeat({ spine: [0.06, 0, 0], head: [0.03, 0, 0], ...benchHands(0.2) })], [0.5, onSeat({ spine: [0.1, 0.05, 0], head: [0.08, 0.02, 0.04], ...benchHands(1) })], [1.0, onSeat({ spine: [0.07, 0.02, 0], head: [0.03, 0, 0], ...benchHands(0.7) })], [1.6, onSeat({ spine: [0.11, -0.04, 0], head: [0.08, -0.02, -0.03], ...benchHands(1.05) })], [2.4, onSeat({ spine: [0.06, 0, 0], head: [0.03, 0, 0], ...benchHands(0.2) })]]);

  // at a board: the chin on the left hand, the right one on the edge of the table; a nod when an idea comes, and another look
  const ponder = (k: number, look = 0, nod = 0): Body => onSeat({
    spine: [0.2 + 0.02 * k, 0.05, -0.04], head: [0.24 + nod, look, -0.08],
    L: { at: [0.04, 1.06 - 0.06 * nod, -0.12], bend: [0.75, -0.8, 0.5], end: [-0.32, 0.93, 0.02], palm: [-0.3, 0.12, -0.94], grip: 0.6 },
    R: { at: [-0.16, 0.83, 0.2], bend: [-0.85, -0.4, -0.3], end: [0.45, 0.0, 0.9], palm: [0, -1, 0], grip: 0.2 },
  });
  clip('n_ponder', [[0, ponder(0)], [2.2, ponder(1, 0.12)], [4.4, ponder(0, -0.1)], [6.2, ponder(1, -0.12)], [7.4, ponder(0.5, 0, 0.1)], [7.9, ponder(0.5, 0, 0.02)], [8.4, ponder(0.5, 0, 0.09)], [9.4, ponder(1, 0.05)], [11, ponder(0, 0.1)], [12.8, ponder(0)]]);

  // ------------------------------------------------------------------ squatting over something in the sand
  const dig = (rx: number, ry: number, rz: number, look: number): Body => ({
    hips: { y: 0.34, z: -0.22, pitch: 0.18 }, l: { x: 0.07, z: 0.06, out: 0.35 }, r: { x: -0.06, z: -0.03, out: 0.3, heel: 0.45 }, spine: [0.5, 0, 0], head: [0.05, look, 0],
    L: { at: [0.16, 0.42, 0.22], bend: [0.9, 0, -0.4], end: [-0.4, -0.45, 0.75], palm: [-0.3, -0.8, -0.3], grip: 0.3 }, R: { at: [rx, ry, rz], bend: [-0.9, 0.05, -0.4], end: [0.1, -0.8, 0.55], palm: [0.3, -0.2, -0.9], grip: 0.5 },
  });
  clip('n_squat', [[0, dig(-0.08, 0.2, 0.42, 0)], [0.4, dig(-0.02, 0.13, 0.48, 0)], [0.8, dig(-0.14, 0.17, 0.4, 0)], [1.2, dig(-0.04, 0.13, 0.46, 0.03)], [1.8, dig(-0.1, 0.42, 0.34, 0.1)], [2.8, dig(-0.08, 0.44, 0.33, -0.05)], [3.4, dig(-0.08, 0.2, 0.42, 0)]]);

  // ------------------------------------------------------------------ taking pictures, and being in them
  const photo = (yaw: number, k: number): Body => ({
    hips: { dy: -0.02 * k }, l: { x: 0.05 }, r: { x: -0.05 }, spine: [0.02, yaw, 0.03 * k], head: [0.04, 0.02, 0.04 * k],
    L: { at: chest({ hips: { dy: -0.02 * k }, spine: [0.02, yaw, 0.03 * k] }, [0.085, H + 0.6, 0.34]), bend: [0.7, -0.8, 0], end: [-0.3, 0.75, 0.5], palm: [-0.8, 0, -0.5], grip: 0.42 },
    R: { at: chest({ hips: { dy: -0.02 * k }, spine: [0.02, yaw, 0.03 * k] }, [-0.085, H + 0.6, 0.34]), bend: [-0.7, -0.8, 0], end: [0.3, 0.75, 0.5], palm: [0.8, 0, -0.5], grip: 0.42 },
  });
  clip('n_photo', [[0, photo(-0.1, 0)], [1.4, photo(0.05, 1)], [2.6, photo(0.06, 0.8)], [4.2, photo(-0.12, 0)], [5.4, photo(-0.1, 0)]]);
  const vee = (k: number): Body => ({
    hips: { roll: 0.06, x: 0.03 }, l: { x: 0.02 }, r: { x: 0.02, heel: 0.35, knee: [0.35, 0, 1] }, spine: [-0.03, 0.05, -0.07 - 0.02 * k], head: [0.0, -0.03, 0.14 + 0.03 * k],
    R: { at: [-0.2, H + 0.56 + 0.01 * k, 0.17], bend: [-0.6, -1, 0], end: [-0.12, 1, 0.08], palm: [0.05, 0, 1], grip: 0.15 }, L: { at: [0.19, H + 0.08, 0.0], bend: [1, 0, -0.4], end: [-0.7, -0.5, 0.35], palm: [-1, 0, 0], grip: 0.3 },
  });
  clip('n_vee', [[0, vee(0)], [0.8, vee(1)], [1.6, vee(0)], [2.4, vee(-1)], [3.2, vee(0)]]);
  // a stick or a guide's flag held upright at the side
  const staff = (k: number, look: number): Body => ({
    hips: { roll: -0.02, x: -0.02 }, spine: [0.02 + 0.008 * k, -0.04, 0], head: [0.02, look, 0], armL: rest(1),
    R: { at: [-0.33, H + 0.22, 0.24], bend: [-0.7, -1, -0.1], end: [0.35, 0.15, 0.9], palm: [0.9, 0.05, -0.2], grip: 0.95 },
  });
  clip('n_staff', [[0, staff(0, 0)], [2.2, staff(1, 0.05)], [4.4, staff(0, 0.35)], [6.2, staff(1, 0.3)], [8, staff(0, -0.25)], [9.6, staff(1, -0.2)], [11, staff(0, 0)]]);

  // a board on a stick held up for others to read
  const show = (k: number, sway: number): Body => ({
    hips: { roll: 0.02 * sway, x: 0.015 * sway }, spine: [-0.05 * k, -0.06, 0.03 * sway], head: [-0.03, 0.05 * sway, 0.05 * sway],
    L: { at: [0.2, H + 0.09, 0.0], bend: [1, 0, -0.4], end: [-0.7, -0.5, 0.35], palm: [-1, 0, 0], grip: 0.3 },
    R: { at: [-0.25 + 0.012 * sway, H + 0.3 + 0.36 * k, 0.24], bend: [-0.8, -0.7, -0.1], end: [0.3, 0.1, 0.95], palm: [0.95, 0.05, -0.25], grip: 0.95 },
  });
  out.push(rig.clip('n_score', ([[0, 0, 0], [0.32, 1.08, 0], [0.5, 1, 0], [1.3, 1, 1], [2.1, 1, -1], [2.9, 1, 1], [3.7, 1, -1], [4.5, 1, 1], [5.3, 1, -1], [6.1, 1, 0], [6.6, 0, 0]] as const).map(([t, k, w]): Key => ({ t, pose: body(show(k, w)) })), { loop: true, flow: true }));

  // ------------------------------------------------------------------ the little things of the day
  // a long stretch: fingers laced over the head, up on the toes, over to one side and to the other
  const reachUp = (k: number, side = 0): Body => ({
    hips: { dy: 0.035 * k, z: 0.03 * k, x: 0.03 * side }, l: { x: 0.03, heel: 0.35 * k }, r: { x: -0.03, heel: 0.35 * k }, spine: [-0.12 * k, 0, -0.3 * side], head: [-0.22 * k, 0, -0.1 * side],
    L: { at: chest({ hips: { dy: 0.035 * k, z: 0.03 * k, x: 0.03 * side }, spine: [-0.12 * k, 0, -0.3 * side] }, [0.075, H + 0.36 + 0.62 * k, 0.26 - 0.2 * k]), bend: [1, -0.1 + 0.4 * k, -0.1], end: [-0.8, 0.35 * k, 0.1], palm: [0, 0.75 * k + 0.05, -1 + k], grip: 0.35 },
    R: { at: chest({ hips: { dy: 0.035 * k, z: 0.03 * k, x: 0.03 * side }, spine: [-0.12 * k, 0, -0.3 * side] }, [-0.075, H + 0.36 + 0.62 * k, 0.26 - 0.2 * k]), bend: [-1, -0.1 + 0.4 * k, -0.1], end: [0.8, 0.35 * k, 0.1], palm: [0, 0.75 * k + 0.05, -1 + k], grip: 0.35 },
  });
  clip('n_stretch', [[0, {}], [0.8, reachUp(0)], [1.8, reachUp(1)], [2.7, reachUp(1.02)], [3.6, reachUp(0.92, 1)], [4.4, reachUp(0.92, 0.95)], [5.5, reachUp(0.92, -1)], [6.3, reachUp(0.92, -0.95)], [7.1, reachUp(0.6)], [8.2, {}]]);
  // a yawn behind the hand, the other arm going out with it
  const yawn = (k: number, open: number): Body => ({
    hips: { roll: 0.02, z: 0.015 * k }, spine: [0.02 - 0.12 * k, 0.05 * k, 0], head: [0.03 - 0.22 * k, -0.04 * k, 0.08 * k],
    R: { at: chest({ hips: { roll: 0.02, z: 0.015 * k }, spine: [0.02 - 0.12 * k, 0.05 * k, 0] }, [-0.085, H + 0.42 + 0.19 * k, 0.24 - 0.035 * k]), bend: [-0.8, -0.7, 0.1], end: [0.86, 0.5, -0.05], palm: [0.1, 0.1, -1], grip: 0.16 },
    L: { at: [0.24 + 0.3 * open, H + 0.1 + 0.44 * open, 0.08 - 0.12 * open], bend: [0.6, -0.8, -0.5], end: [0.25 + 0.5 * open, -0.5 + 1.2 * open, 0.15], palm: [-0.4, 0, 0.9], grip: 0.75 },
  });
  clip('n_yawn', [[0, {}], [0.7, yawn(0.4, 0)], [1.5, yawn(1, 0.6)], [2.4, yawn(1.05, 1)], [3.2, yawn(0.6, 0.5)], [4.2, {}]]);
  // the back of the hand across the brow, then shaken dry
  const brow = (x: number, k: number): Body => ({
    hips: { roll: -0.03, x: -0.02 }, spine: [-0.03 * k, 0.04, 0.03], head: [-0.06 * k, -0.1 * x * 6 * k, -0.04],
    R: { at: chest({ hips: { roll: -0.03, x: -0.02 }, spine: [-0.03 * k, 0.04, 0.03] }, [-0.13 + x, H + 0.765, 0.17]), bend: [-0.95, -0.2, 0.3], end: [0.86, 0.12, 0.12], palm: [0.05, 0.1, 1], grip: 0.35 },
    L: { at: [0.2, H + 0.1, -0.02], bend: [1, 0.05, -0.35], end: [-0.75, -0.5, 0.35], palm: [-1, 0, 0], grip: 0.3 },
  });
  const flick = (k: number): Body => ({ hips: { roll: -0.03, x: -0.02 }, spine: [0.03, -0.05, 0.02], head: [0.1, -0.12, 0], R: { at: [-0.3 - 0.03 * k, H + 0.08 - 0.05 * k, 0.26], bend: [-0.8, -0.6, -0.4], end: [-0.15, -0.35 - 0.5 * k, 0.8], palm: [0.3, -0.8, 0], grip: 0.1 + 0.3 * k }, L: brow(0, 0).L });
  clip('n_wipe', [[0, {}], [0.7, brow(0.06, 1)], [1.5, brow(-0.05, 1)], [1.9, brow(-0.07, 0.8)], [2.4, flick(0)], [2.55, flick(1)], [2.75, flick(0)], [2.9, flick(1)], [3.1, flick(0.2)], [3.9, {}]]);
  // hands in the small of the back, bent backwards: the end of a long stoop
  const back = (k: number, turn = 0): Body => ({
    hips: { z: 0.07 * k, pitch: -0.05 * k }, l: { x: 0.03 }, r: { x: -0.03 }, spine: [0.1 - 0.34 * k, turn, 0], head: [0.04 - 0.16 * k, turn * 0.6, 0],
    L: { at: [0.13, H + 0.1, -0.1 + 0.05 * k], bend: [0.95, 0, -0.5], end: [-0.55, -0.75, -0.15], palm: [-0.3, 0, 1], grip: 0.2 }, R: { at: [-0.13, H + 0.1, -0.1 + 0.05 * k], bend: [-0.95, 0, -0.5], end: [0.55, -0.75, -0.15], palm: [0.3, 0, 1], grip: 0.2 },
  });
  clip('n_back', [[0, {}], [0.8, back(0)], [1.8, back(1)], [2.8, back(1.03)], [3.6, back(0.2)], [4.4, back(0.1, 0.4)], [5.2, back(0.1, -0.4)], [6.2, {}]]);
  // bending down to a flower, drawing it close with two fingers, coming up content
  const smell = (k: number, near: number): Body => {
    const hips: Hips = { pitch: 0.42 * k, z: -0.17 * k, dy: -0.07 * k }, spine: V3 = [0.62 * k, 0.05 * k, 0];
    return {
      hips, l: { x: 0.02, z: 0.09 * k }, r: { x: -0.02, z: -0.08 * k, heel: 0.2 * k }, spine, head: [0.02 - 0.2 * k + 0.16 * near, -0.05, 0.1 * near],
      R: { at: [-0.13 + 0.03 * near, H + 0.02 - 0.09 * k, 0.28 + 0.3 * k - 0.03 * near], bend: [-0.85, -0.45, -0.3], end: [0.35, 0.1, 0.9], palm: [0.55, 0.75, 0], grip: 0.4 },
      L: { at: [0.13, H - 0.1 - 0.16 * k, 0.12 + 0.12 * k], bend: [0.9, 0.1, -0.5], end: [-0.2, -0.75, 0.4], palm: [0, -0.4, -1], grip: 0.15 },
    };
  };
  clip('n_smell', [[0, {}], [1.2, smell(1, 0)], [1.9, smell(1, 1)], [3.6, smell(1.02, 1)], [4.5, smell(0.8, 0.3)], [5.5, { spine: [-0.03, 0, 0], head: [-0.12, 0.05, 0.06], R: heart(0.6).R }], [6.7, { spine: [-0.03, 0, 0], head: [-0.1, -0.03, 0.05], R: heart(1).R }], [7.6, {}]]);
  // driving a nail into a board at chest height: two to set it, three to send it home, then a tug to see whether it holds
  const nail = (k: number, look = 0): Body => ({
    hips: { dy: -0.02, yaw: -0.1 - 0.08 * k }, l: { z: 0.1, x: 0.03 }, r: { z: -0.1, x: -0.04, out: 0.25 }, spine: [0.05 - 0.04 * k, -0.08 - 0.2 * k, 0], head: [0.03, 0.14 + 0.18 * k + look, 0.04],
    R: { at: [-0.1 - 0.1 * k, H + 0.3 + 0.26 * k, 0.35 - 0.2 * k], bend: [-0.9, -0.6, -0.2], end: [0.1 - 0.05 * k, 0.05 + 1.3 * k, 1 - 0.75 * k], palm: [1, 0, 0.1], grip: 0.95 },
    L: { at: [0.1, H + 0.36, 0.4], bend: [0.8, -0.7, -0.1], end: [-0.55, 0.3, 0.75], palm: [-0.4, -0.5, -0.7], grip: 0.55 },
  });
  const tug = (k: number): Body => ({
    hips: { dy: -0.02, z: -0.06 * k }, l: { z: 0.1, x: 0.03 }, r: { z: -0.1, x: -0.04, out: 0.25 }, spine: [0.08 - 0.1 * k, 0, 0], head: [0.05, 0, 0.05],
    R: { at: [-0.26, H + 0.0, 0.14], bend: [-0.8, -0.5, -0.5], end: [0.0, -0.6, 0.7], palm: [1, 0, 0], grip: 0.95 }, L: { at: [0.06, H + 0.38, 0.47 - 0.03 * k], bend: [0.8, -0.7, -0.1], end: [-0.3, 0.35, 0.85], palm: [-0.2, -0.8, -0.4], grip: 0.75 },
  });
  clip('n_hammer', [[0, nail(0)], [0.35, nail(0.3)], [0.55, nail(0)], [0.9, nail(0.3)], [1.1, nail(0)], [1.6, nail(1)], [1.82, nail(-0.02)], [2.3, nail(1)], [2.52, nail(-0.02)], [3.0, nail(1.05)], [3.22, nail(-0.02)], [3.9, tug(0)], [4.15, tug(1)], [4.4, tug(0)], [4.65, tug(1)], [5.0, tug(0.2)], [5.8, nail(0)]], { flow: false });
  // three knocks on a door with the knuckles, and an ear for whoever comes
  const knock = (k: number, ear = 0): Body => ({
    hips: { dy: -0.01, z: 0.02 }, l: { z: 0.06, x: 0.02 }, r: { z: -0.05, x: -0.02, out: 0.2 }, spine: [0.05 + 0.03 * k, 0.12 * k - 0.04, 0], head: [0.02 + 0.03 * ear, 0.28 * ear, 0.16 * ear],
    R: { at: [-0.1, H + 0.49, 0.33 + 0.075 * k], bend: [-0.75, -0.75, 0], end: [0.12, 0.93, 0.12 + 0.26 * k], palm: [0.42, 0.1, -0.9], grip: 0.92 },
    L: { at: [0.23, H + 0.03, 0.07], bend: [0.6, -0.5, -0.6], end: [0.05, -1, 0.15], palm: [-0.9, 0, -0.3], grip: 0.35 },
  });
  clip('n_knock', [[0, {}], [0.3, knock(0)], [0.42, knock(1)], [0.56, knock(0.1)], [0.72, knock(1)], [0.86, knock(0.1)], [1.02, knock(1)], [1.2, knock(0.2)], [1.6, knock(0, 1)], [2.3, {}]], { flow: false });
  // knee bends with the arms held out
  const bendKnee = (k: number): Body => ({
    hips: { dy: -0.36 * k, z: -0.15 * k, pitch: 0.18 * k }, l: { x: 0.08, out: 0.25, knee: [0.35, 0, 1] }, r: { x: -0.08, out: 0.25, knee: [-0.35, 0, 1] }, spine: [0.12 * k, 0, 0], head: [-0.14 * k, 0, 0],
    L: { at: [0.17, H + 0.05 + 0.18 * k, 0.12 + 0.34 * k], bend: [0.7, -0.8, -0.2], end: [-0.05, 0.05 - 0.6 * (1 - k), 1], palm: [0, -1, 0], grip: 0.08 }, R: { at: [-0.17, H + 0.05 + 0.18 * k, 0.12 + 0.34 * k], bend: [-0.7, -0.8, -0.2], end: [0.05, 0.05 - 0.6 * (1 - k), 1], palm: [0, -1, 0], grip: 0.08 },
  });
  clip('n_squats', [[0, bendKnee(0)], [0.85, bendKnee(1)], [1.05, bendKnee(1)], [1.75, bendKnee(0)], [2.0, bendKnee(0)]]);
  // loosening the shoulders: the arms swing round the body from side to side
  const swing = (s: number): Body => ({
    hips: { yaw: 0.3 * s, x: 0.04 * s, dy: -0.015 }, l: { x: 0.08, heel: s < 0 ? 0.25 : 0 }, r: { x: -0.08, heel: s > 0 ? 0.25 : 0 }, spine: [0.02, 0.55 * s, 0], head: [0, 0.25 * s, 0],
    armL: { upper: [0.55 - 0.25 * s, -0.85, 0.2 * s - 0.15], lower: [0.35 - 0.75 * s, -0.45, 0.35 + 0.25 * s], grip: 0.25 }, armR: { upper: [-0.55 - 0.25 * s, -0.85, -0.2 * s - 0.15], lower: [-0.35 - 0.75 * s, -0.45, 0.35 - 0.25 * s], grip: 0.25 },
  });
  clip('n_swing', [[0, swing(0)], [0.4, swing(1)], [0.8, swing(0)], [1.2, swing(-1)], [1.6, swing(0)]]);
  // the painter steps back, measures the lagoon against the brush with one eye shut, and thinks about it
  const measure = (k: number, up: number, tilt = 0): Body => ({
    hips: { z: -0.05 * k, roll: 0.02 }, l: { x: 0.02, z: 0.06 }, r: { x: -0.03, z: -0.12 * k, out: 0.2 }, spine: [-0.05 * k, -0.06 * k, 0], head: [-0.02, 0.04, 0.12 * tilt],
    L: { at: [0.23, H + 0.13, 0.21], bend: [0.7, -0.8, -0.3], end: [-0.4, 0.05, 0.95], palm: [0.05, 1, -0.05], grip: 0.35 },
    R: { at: [-0.2 + 0.12 * k, H + 0.15 + (0.42 + up) * k, 0.22 + 0.3 * k], bend: [-0.75, -0.8, 0], end: [0.12, 0.2, 0.95], palm: [0.95, 0, -0.1], grip: 0.72 },
  });
  clip('n_measure', [[0, measure(0, 0)], [0.9, measure(1, 0)], [1.7, measure(1, 0.05, 1)], [2.6, measure(1, -0.06, 1)], [3.4, measure(1, 0.03, -0.5)], [4.4, measure(0.15, 0, 1)], [5.6, measure(0.1, 0, -0.8)], [6.6, measure(0, 0)]]);
  // a cloth round and round over the counter
  const mop = (a: number, x: number): Body => ({
    hips: { z: -0.06, pitch: 0.12, x: 0.04 * x }, l: { z: 0.02 }, r: { z: -0.08 }, spine: [0.24, -0.12 + 0.25 * x, 0], head: [0.2, 0.1 * x, 0],
    L: { at: [0.3, COUNTER, 0.29], bend: [0.8, -0.1, -0.6], end: [-0.3, -0.12, 0.95], palm: [0, -1, 0], grip: 0.12 },
    R: { at: [-0.14 + 0.2 * x + 0.075 * Math.cos(a), COUNTER + 0.035, 0.37 + 0.055 * Math.sin(a)], bend: [-0.9, -0.15, -0.5], end: [0.25, -0.25, 0.9], palm: [0, -1, -0.1], grip: 0.3 },
  });
  clip('n_mop', Array.from({ length: 17 }, (_, i): [number, Body] => [i * 0.24, mop(i * Math.PI / 2, -Math.sin((i / 16) * Math.PI * 2))]));
  // dancing on the spot behind a counter: hips and shoulders, hands at the chest
  const groove = (s: number, d: number, up: number): Body => ({
    hips: { x: 0.055 * s, roll: 0.07 * s, dy: -0.03 - 0.02 * d, yaw: -0.08 * s }, l: { x: 0.03, heel: s < 0 ? 0.3 : 0 }, r: { x: -0.03, heel: s > 0 ? 0.3 : 0 }, spine: [0.02, 0.14 * s, -0.09 * s], head: [0.05 * d - 0.02, -0.08 * s, -0.09 * s],
    L: { at: [0.2 + 0.03 * s, H + 0.3 + 0.05 * d + up * (s > 0 ? 0.24 : 0.02), 0.22], bend: [0.9, -0.7, -0.1], end: [-0.3, 0.75, 0.35], palm: [-0.7, 0, 0.3], grip: 0.75 }, R: { at: [-0.2 + 0.03 * s, H + 0.3 + 0.05 * d + up * (s < 0 ? 0.24 : 0.02), 0.22], bend: [-0.9, -0.7, -0.1], end: [0.3, 0.75, 0.35], palm: [0.7, 0, 0.3], grip: 0.75 },
  });
  clip('n_groove', Array.from({ length: 17 }, (_, i): [number, Body] => [i * 0.24, groove([0, 1, 0, -1][i % 4], i % 2 ? 1 : 0, i >= 8 && i < 16 ? 1 : 0)]));
  // rehearsing the great question with nobody there: a deep breath, down on one knee, the little box held out... no, not like that
  const knee = (k: number): Pick<Body, 'hips' | 'l' | 'r'> => ({ hips: { y: H - (H - 0.53) * k, z: -0.07 * k, pitch: 0.02 * k }, l: { x: 0.03, z: 0.3 * k }, r: { x: -0.02, z: -0.36 * k, y: 0.05 * k, heel: 1.15 * k, knee: [0, 0, 1] } });
  const box = (b: Pick<Body, 'hips' | 'l' | 'r' | 'spine' | 'head'>, out: number, plea: number): Body => ({
    ...b,
    L: { at: chest(b, [0.09 - 0.05 * out, H + 0.16 + 0.16 * out, 0.27 + 0.2 * out]), bend: [0.7, -0.9, -0.2], end: [-0.22, 0.05, 1], palm: [0, 1, 0], grip: 0.14 },
    R: plea > 0 ? { at: chest(b, [0.0 - 0.1 * (1 - plea), H + 0.34, 0.19]), end: [0.92, 0.3, 0.12], palm: [0, 0, -1], grip: 0.08 } : { at: chest(b, [-0.05, H + 0.21 + 0.1 * out, 0.27 + 0.14 * out]), bend: [-0.7, -0.9, -0.2], end: [0.45, 0.05, 0.9], palm: [0.3, 0.8, 0], grip: 0.3 },
  });
  clip('n_propose', [
    [0, box({ spine: [0.05, 0, 0], head: [0.3, 0.08, 0] }, 0, 0)], [1.4, box({ spine: [0.06, 0, 0], head: [0.33, 0.08, 0.03] }, 0, 0)], [2.3, box({ spine: [-0.07, 0, 0], head: [-0.12, 0, 0] }, 0, 0)],
    [3.4, box({ ...knee(1), spine: [0.04, 0, 0], head: [-0.05, 0, 0] }, 0.2, 0)], [4.2, box({ ...knee(1), spine: [0.08, 0, 0], head: [-0.22, 0, 0] }, 1, 0)], [5.2, box({ ...knee(1), spine: [0.09, 0, 0.02], head: [-0.24, 0, 0.08] }, 1, 1)],
    [6.6, box({ ...knee(1), spine: [0.1, 0, 0.02], head: [-0.22, 0, 0.1] }, 1.02, 1)], [7.5, box({ ...knee(1), spine: [0.2, 0, 0], head: [0.42, 0, 0] }, 0.1, 0)], [8.0, box({ ...knee(1), spine: [0.2, 0, 0], head: [0.4, 0.28, 0] }, 0.1, 0)],
    [8.4, box({ ...knee(1), spine: [0.2, 0, 0], head: [0.4, -0.28, 0] }, 0.1, 0)], [8.8, box({ ...knee(1), spine: [0.18, 0, 0], head: [0.36, 0.15, 0] }, 0.1, 0)], [10, box({ spine: [0.08, 0, 0], head: [0.3, 0.05, 0] }, 0, 0)], [11.2, box({ spine: [0.05, 0, 0], head: [0.3, 0.08, 0] }, 0, 0)],
  ]);
  // and then in earnest (stories/Ring.ts): on the knee, the little box held up to her, waiting for the answer
  const plea = (k: number, both: number): Body => { const b: Pick<Body, 'hips' | 'l' | 'r' | 'spine' | 'head'> = { ...knee(1), spine: [0.05 + 0.015 * k, 0, 0.01 * k], head: [-0.34 - 0.03 * k, 0, 0.04 * k] }; return box(b, 1 + 0.03 * k, both); };
  clip('n_plea', [[0, plea(0, 0)], [1.3, plea(1, 0)], [2.6, plea(-0.6, 0)], [3.9, plea(0.8, 0)], [5.2, plea(0, 0)]]);
  // her side of it: a hand to her heart, the other one given to him
  const given = (k: number, far: number): Body => ({
    hips: { roll: 0.02, pitch: 0.03 * far }, l: { z: 0.04 * far }, spine: [0.06 + 0.07 * far + 0.01 * k, 0.1 * far, 0], head: [0.3 + 0.03 * k, -0.04, 0.05 + 0.03 * k],
    L: { at: [0.05, H + 0.08 + 0.1 * (1 - far) + 0.01 * k, 0.2 + 0.24 * far], bend: [0.8, -0.8, -0.2], end: [-0.16, -0.12, 1], palm: [0, -1, -0.1], grip: 0.12 },
    R: { at: [0.0, H + 0.36, 0.185], end: [0.92, 0.32, 0.12], palm: [0, 0, -1], grip: 0.08 },
  });
  clip('n_given', [[0, given(0, 1)], [1.4, given(1, 1)], [2.8, given(-0.4, 1)], [4.2, given(0, 1)]]);
  // both hands before the mouth: she can hardly believe it
  const moved = (k: number): Body => ({
    hips: { dy: -0.006 * k }, spine: [0.05 + 0.02 * k, 0, 0], head: [0.24 + 0.03 * k, 0, 0.06],
    L: { at: chest({ spine: [0.05 + 0.02 * k, 0, 0] }, [0.03, H + 0.56, 0.17]), bend: [0.7, -1, 0], end: [-0.45, 0.85, 0], palm: [-0.2, 0, -1], grip: 0.12 },
    R: { at: chest({ spine: [0.05 + 0.02 * k, 0, 0] }, [-0.03, H + 0.55, 0.185]), bend: [-0.7, -1, 0], end: [0.45, 0.85, 0], palm: [0.2, 0, -1], grip: 0.12 },
  });
  clip('n_moved', [[0, moved(0)], [0.9, moved(1)], [1.8, moved(0.2)], [2.7, moved(0.9)], [3.6, moved(0)]]);
  // in each other's arms, a third of a metre apart; `n_embraceL` lays the head to the other side
  const embrace = (k: number, s: number): Body => ({
    hips: { roll: 0.012 * k, x: 0.01 * k }, spine: [0.09, 0, 0.012 * k], head: [0.1, 0.42 * s, -0.16 * s + 0.02 * k],
    L: { at: [0.115 + 0.005 * k, H + (s > 0 ? 0.37 : 0.14), 0.49], bend: [1, -0.12, -0.15], end: [-0.93, 0.12, -0.05], palm: [-0.15, 0, -1], grip: 0.16 },
    R: { at: [-0.115 + 0.005 * k, H + (s > 0 ? 0.14 : 0.38), 0.49], bend: [-1, -0.12, -0.15], end: [0.93, 0.12, -0.05], palm: [0.15, 0, -1], grip: 0.16 },
  });
  for (const [name, s] of [['n_embrace', 1], ['n_embraceL', -1]] as const) clip(name, [[0, embrace(0, s)], [1.6, embrace(1, s)], [3.2, embrace(0, s)], [4.8, embrace(-1, s)], [6.4, embrace(0, s)]]);
  // a basket held out for others to help themselves
  const treat = (k: number, look: number): Body => ({
    hips: { pitch: 0.1 * k, z: -0.04 * k }, l: { z: 0.05 }, r: { z: -0.06 }, spine: [0.16 * k, 0.12 * k, 0], head: [0.12 + 0.05 * k, look, 0.05],
    R: { at: [-0.2 + 0.1 * k, H + 0.02 + 0.14 * k, 0.24 + 0.16 * k], bend: [-0.8, -0.6, -0.4], end: [0.25, -0.25, 0.9], palm: [0.95, 0, 0.2], grip: 0.95 },
    L: palmUp(1, 0.16 + 0.08 * k, 0.12 + 0.1 * k, 0.24 + 0.12 * k),
  });
  clip('n_treat', [[0, treat(0, 0)], [0.9, treat(1, 0.18)], [2.4, treat(1.02, 0.2)], [3.3, treat(0.8, -0.2)], [4.6, treat(1, -0.22)], [5.6, treat(0.1, 0)], [6.8, treat(0, 0)]]);
  // looking up at something high, a hand over the eyes, the other pointing out what there is to do
  const upward = (yaw: number, k: number): Body => ({
    hips: { z: 0.03 }, spine: [-0.16, yaw * 0.4, 0], head: [-0.38, yaw * 0.6, 0.04],
    R: { at: [-0.14 + yaw * 0.12, H + 0.8, 0.08], bend: [-0.85, -0.2, 0.3], end: [0.88, 0.18, 0.3], palm: [0, -0.7, -0.5], grip: 0.05 },
    L: k > 0 ? { at: [0.27, H + 0.5 + 0.12 * k, 0.4], bend: [0.6, -0.9, 0], end: [0.1, 0.65, 0.75], palm: [-0.7, -0.5, 0.3], grip: 0.9, point: true } : { at: [0.2, H + 0.1, -0.02], bend: [1, 0.05, -0.35], end: [-0.75, -0.5, 0.35], palm: [-1, 0, 0], grip: 0.3 },
  });
  clip('n_lookUp', [[0, upward(0, 0)], [1.8, upward(0.3, 0)], [2.8, upward(0.25, 0.6)], [3.6, upward(0.2, 1)], [4.6, upward(0.1, 0.7)], [5.8, upward(-0.3, 0)], [7.4, upward(-0.2, 0)], [8.6, upward(0, 0)]]);
  // hauling a rope that comes in at the chest, hand over hand: the left pulls through the first half of the round, the right through the second;
  // leaning back into it, one foot braced ahead (the game lays the hands on the rope itself: haul/BigNet.ts)
  const haul = (l: number, r: number, back: number): Body => ({
    hips: { dy: -0.06 - 0.035 * back, z: -0.06 - 0.09 * back, pitch: -0.1 - 0.13 * back, yaw: 0.1 * (r - l) }, l: { x: 0.06, z: 0.27, out: 0.1 }, r: { x: -0.07, z: -0.2, out: 0.5 },
    spine: [0.12 - 0.2 * back, 0.3 * (r - l), 0], head: [0.02 + 0.12 * back, -0.22 * (r - l), 0],
    L: { at: [0.05, H + 0.02, 0.2 + 0.36 * (1 - l)], bend: [0.9, -0.45, -0.3], end: [-0.45, -0.1, 0.85], palm: [-0.5, 0.8, 0], grip: 0.95 }, R: { at: [-0.05, H + 0.02, 0.2 + 0.36 * (1 - r)], bend: [-0.9, -0.45, -0.3], end: [0.45, -0.1, 0.85], palm: [0.5, 0.8, 0], grip: 0.95 },
  });
  clip('n_haul', [[0, haul(0, 0.95, 0.1)], [0.25, haul(0.4, 0.5, 0.75)], [0.5, haul(0.9, 0.1, 0.55)], [0.6, haul(0.95, 0, 0.1)], [0.85, haul(0.5, 0.4, 1)], [1.1, haul(0.1, 0.9, 0.7)], [1.2, haul(0, 0.95, 0.1)]]);
  // brushing the sand off the hands
  const dust = (k: number): Body => ({
    spine: [0.08, 0, 0], head: [0.2, 0, 0],
    L: { at: [0.05, H + 0.2 - 0.03 * k, 0.29 + 0.02 * k], bend: [0.85, -0.5, -0.2], end: [-0.5, 0.15, 0.85], palm: [-0.8, 0, -0.45], grip: 0.05 }, R: { at: [-0.05, H + 0.2 + 0.03 * k, 0.29 - 0.02 * k], bend: [-0.85, -0.5, -0.2], end: [0.5, 0.15, 0.85], palm: [0.8, 0, -0.45], grip: 0.05 },
  });
  clip('n_dust', [[0, {}], [0.5, dust(1)], [0.72, dust(-1)], [0.94, dust(1)], [1.16, dust(-1)], [1.38, dust(1)], [1.6, dust(-0.6)], [2.3, {}]]);

  // ------------------------------------------------------------------ tai chi: one slow round, the feet planted, the weight going from leg to leg
  {
    const open = (s: number, at: V3, end: V3, palm: V3): Hand => ({ at: [at[0] * s, H + at[1], at[2]], bend: [0.75 * s, -0.75, -0.15], end: [end[0] * s, end[1], end[2]], palm: [palm[0] * s, palm[1], palm[2]], grip: 0.08 });
    const wide = { l: { x: 0.16, out: 0.25 }, r: { x: -0.16, out: 0.25 } };
    const p = (hips: Hips, spine: V3, head: V3, L: Hand, R: Hand, feet: { l: Foot; r: Foot } = wide): Body => ({ hips, spine, head, L, R, ...feet });
    const down: V3 = [0, -1, 0];
    const ready = p({ dy: -0.1 }, [0, 0, 0], [0.03, 0, 0], open(1, [0.24, 0.02, 0.2], [0, -0.2, 1], down), open(-1, [0.24, 0.02, 0.2], [0, -0.2, 1], down));
    const raise = p({ dy: -0.07 }, [-0.02, 0, 0], [0, 0, 0], open(1, [0.2, 0.46, 0.42], [0, 0.0, 1], down), open(-1, [0.2, 0.46, 0.42], [0, 0.0, 1], down));
    const press = p({ dy: -0.2 }, [0.02, 0, 0], [0.04, 0, 0], open(1, [0.22, 0.1, 0.3], [0, 0.3, 1], down), open(-1, [0.22, 0.1, 0.3], [0, 0.3, 1], down));
    const cloud = (s: number): Body => p({ dy: -0.2, x: 0.13 * s, yaw: 0.22 * s }, [0, 0.35 * s, 0], [0, 0.18 * s, 0],
      s > 0 ? { at: [0.3, H + 0.47, 0.34], end: [-0.45, 0.65, 0.45], palm: [-0.6, 0, -0.75], grip: 0.08 } : { at: [-0.12, H + 0.06, 0.32], end: [-0.9, 0.1, 0.3], palm: [0, 1, -0.2], grip: 0.08 },
      s > 0 ? { at: [0.12, H + 0.06, 0.32], end: [0.9, 0.1, 0.3], palm: [0, 1, -0.2], grip: 0.08 } : { at: [-0.3, H + 0.47, 0.34], end: [0.45, 0.65, 0.45], palm: [0.6, 0, -0.75], grip: 0.08 });
    const crane = p({ dy: -0.12, x: -0.12 }, [-0.02, 0.1, 0], [-0.04, 0.12, 0], open(1, [0.3, 0.0, 0.16], [0, -0.1, 1], down), { at: [-0.24, H + 0.76, 0.24], bend: [-1, -0.2, 0.1], end: [0.35, 0.85, 0.25], palm: [0.3, 0.1, 1], grip: 0.05 }, { l: { x: 0.06, z: 0.2, heel: 0.5 }, r: { x: -0.16, out: 0.3 } });
    const push = (s: number): Body => p({ dy: -0.19, z: 0.1, yaw: -0.15 * s }, [0.04, -0.3 * s, 0], [0, 0.4 * s, 0],
      s > 0 ? { at: [0.2, H + 0.4, 0.5], bend: [0.7, -0.9, 0], end: [0, 0.95, 0.25], palm: [-0.1, 0.15, 1], grip: 0.05 } : { at: [0.3, H + 0.02, 0.1], end: [0, -0.1, 1], palm: down, grip: 0.08 },
      s > 0 ? { at: [-0.3, H + 0.02, 0.1], end: [0, -0.1, 1], palm: down, grip: 0.08 } : { at: [-0.2, H + 0.4, 0.5], bend: [-0.7, -0.9, 0], end: [0, 0.95, 0.25], palm: [0.1, 0.15, 1], grip: 0.05 },
      s > 0 ? { l: { x: 0.1, z: 0.3 }, r: { x: -0.12, z: -0.14, out: 0.55 } } : { l: { x: 0.12, z: -0.14, out: 0.55 }, r: { x: -0.1, z: 0.3 } });
    clip('n_taichi', [[0, ready], [2.4, raise], [4.6, press], [7.4, cloud(1)], [10.4, cloud(-1)], [13.4, cloud(1)], [16.2, cloud(-1)], [19, crane], [22.4, push(1)], [25, press], [28, push(-1)], [30.8, press], [33.4, ready]]);
  }
  return out;
}
