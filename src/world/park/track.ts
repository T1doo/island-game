import * as THREE from 'three';
import { CENTRE, FINE, HEART, LENGTH, MARKS, ROWS, TABLE } from './track.gen';

/** A place on the way of the roller coaster: where the riders' hearts are, which way they go and where up is for them. */
export interface TrackPoint { p: THREE.Vector3; t: THREE.Vector3; u: THREE.Vector3; r: THREE.Vector3; v: number }
export const point = (): TrackPoint => ({ p: new THREE.Vector3(), t: new THREE.Vector3(), u: new THREE.Vector3(), r: new THREE.Vector3(), v: 0 });

const raw = Uint8Array.from(atob(TABLE), (c) => c.charCodeAt(0)), rows = new Int16Array(raw.buffer, 0, ROWS * 7), STEP = LENGTH / ROWS;
const mod = (s: number): number => ((s % LENGTH) + LENGTH) % LENGTH;

/** Smooth curve through the table (Catmull-Rom); the way is a closed ring, `s` counts metres from the crest of the first drop. */
function at(s: number, to = point()): TrackPoint {
  const k = mod(s) / STEP, i = Math.floor(k), t = k - i, t2 = t * t, t3 = t2 * t;
  const w = [-0.5 * t + t2 - 0.5 * t3, 1 - 2.5 * t2 + 1.5 * t3, 0.5 * t + 2 * t2 - 1.5 * t3, -0.5 * t2 + 0.5 * t3], d = [-0.5 + 2 * t - 1.5 * t2, -5 * t + 4.5 * t2, 0.5 + 4 * t - 4.5 * t2, -t + 1.5 * t2];
  to.p.set(0, 0, 0); to.t.set(0, 0, 0); to.u.set(0, 0, 0);
  for (let j = 0; j < 4; j++) {
    const o = ((i + j - 1 + ROWS) % ROWS) * 7, x = rows[o] / FINE, y = rows[o + 1] / FINE, z = rows[o + 2] / FINE;
    to.p.x += x * w[j]; to.p.y += y * w[j]; to.p.z += z * w[j]; to.t.x += x * d[j]; to.t.y += y * d[j]; to.t.z += z * d[j];
    to.u.x += rows[o + 3] * w[j]; to.u.y += rows[o + 4] * w[j]; to.u.z += rows[o + 5] * w[j];
  }
  to.p.x += CENTRE[0]; to.p.y += CENTRE[1]; to.p.z += CENTRE[2];
  to.t.normalize(); to.u.addScaledVector(to.t, -to.u.dot(to.t) / to.t.lengthSq()).normalize(); to.r.crossVectors(to.t, to.u);
  const a = rows[(i % ROWS) * 7 + 6], b = rows[((i + 1) % ROWS) * 7 + 6];
  to.v = (a + (b - a) * t) / 500;
  return to;
}

export const track = { at, length: LENGTH, heart: HEART, marks: MARKS, mod };
