import * as THREE from 'three';
import type { Villa } from '../../villa/Villa';

/**
 * Where the bathroom furniture (tools/villa/bath_items.py) lets its water out, where that water stands, and where hands and feet
 * go: metres in each item's own frame, origin on the floor, its front towards +z. Change both files together.
 */
export const FORM = {
  shower: { head: 2.1275, out: 0.42, spread: 0.124, tray: 0.032, glass: 2.14, bar: 1.12, knob: 0.157 },
  tub: {
    spout: [0.38, 0.822, -0.42], tap: [0.56, 0.86, -0.345], bottom: 0.107, full: 0.445, seat: [0, 0.12, -0.25],
    /** the inside, from the bottom up: height, half width, half length */
    sides: [[0.104, 0.19, 0.48], [0.125, 0.27, 0.61], [0.18, 0.325, 0.705], [0.28, 0.357, 0.775], [0.42, 0.382, 0.835], [0.54, 0.401, 0.875]],
  },
  basin: { spout: 1.022, out: -0.076, bottom: 0.857, tap: [0.1, 1.08, -0.21], front: 0.25 },
  wc: { seat: 0.428, middle: 0.05, front: 0.29, water: 0.293, plate: [-0.04, 1.05, -0.285] },
} as const;

/** The showers of the kit: width, depth, and the side the way in is on (no glass there at all: a body needs the room). */
const SHOWERS: Record<string, [number, number, 1 | -1]> = { shower: [1.5, 1.1, -1], shower_w: [1.5, 1.1, 1], shower_s: [1.1, 1.0, -1], shower_sw: [1.1, 1.0, 1] };
/** Washstands: where their basins are. */
const BASINS: Record<string, number[]> = { vanity: [0], vanity_oak: [0], vanity_small: [0], vanity_double: [-0.5, 0.5] };

export type Kind = 'shower' | 'tub' | 'basin' | 'wc';

const UP = new THREE.Vector3(0, 1, 0), Q = new THREE.Quaternion(), S = new THREE.Vector3(), A = new THREE.Vector3();

/** One thing in one bathroom that can be used. */
export class Fitting {
  readonly world = new THREE.Matrix4();
  readonly inv = new THREE.Matrix4();
  /** which way its front faces in the world */
  readonly yaw: number;
  readonly at = new THREE.Vector3();

  constructor(readonly kind: Kind, readonly villa: Villa, item: { p: number[]; r: number; s: number }, x = 0, readonly w = 0, readonly d = 0, readonly side: 1 | -1 = 1) {
    this.world.compose(A.fromArray(item.p), Q.setFromAxisAngle(UP, item.r), S.setScalar(item.s));
    villa.group.updateWorldMatrix(true, false);
    this.world.premultiply(villa.group.matrixWorld);
    if (x) this.world.multiply(new THREE.Matrix4().makeTranslation(x, 0, 0));
    this.inv.copy(this.world).invert();
    this.at.setFromMatrixPosition(this.world);
    this.yaw = item.r + villa.site.rot * Math.PI / 2;
  }

  /** From its own frame into the world. */
  out(x: number, y: number, z: number, to = new THREE.Vector3()): THREE.Vector3 { return to.set(x, y, z).applyMatrix4(this.world); }
  /** …and back. */
  own(p: THREE.Vector3, to: THREE.Vector3): THREE.Vector3 { return to.copy(p).applyMatrix4(this.inv); }
}

/** Everything in a building that has running water. */
export function fittingsOf(v: Villa): Fitting[] {
  const all: Fitting[] = [];
  for (const i of v.data?.items ?? []) {
    const shower = SHOWERS[i.n];
    if (shower) all.push(new Fitting('shower', v, i, 0, ...shower));
    else if (i.n === 'bathtub') all.push(new Fitting('tub', v, i));
    else if (i.n === 'toilet') all.push(new Fitting('wc', v, i));
    else for (const x of BASINS[i.n] ?? []) all.push(new Fitting('basin', v, i, x));
  }
  return all;
}

/** How wide and long the water in the tub is when it stands this high. */
export function tubAt(level: number): [number, number] {
  const s = FORM.tub.sides;
  let i = 0;
  while (i < s.length - 2 && s[i + 1][0] < level) i++;
  const k = THREE.MathUtils.clamp((level - s[i][0]) / (s[i + 1][0] - s[i][0]), 0, 1);
  return [THREE.MathUtils.lerp(s[i][1], s[i + 1][1], k), THREE.MathUtils.lerp(s[i][2], s[i + 1][2], k)];
}
