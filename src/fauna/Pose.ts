import * as THREE from 'three';

/** Joints of an animal. At rest none of them is turned, so every joint turns about the animal's own axes: +X left, +Y up, +Z ahead. */
export class Skeleton {
  readonly n: number;
  readonly names: string[];
  readonly parent: Int16Array;
  /** where each joint is at rest, and where it is from its parent */
  readonly rest: Float64Array; readonly off: Float64Array;

  constructor(joints: { name: string; parent: number; offset: THREE.Vector3 }[]) {
    this.n = joints.length; this.names = joints.map((j) => j.name); this.parent = Int16Array.from(joints, (j) => j.parent);
    this.rest = new Float64Array(this.n * 3); this.off = new Float64Array(this.n * 3);
    joints.forEach((j, i) => {
      const o = [j.offset.x, j.offset.y, j.offset.z];
      for (let k = 0; k < 3; k++) { this.off[i * 3 + k] = o[k]; this.rest[i * 3 + k] = o[k] + (j.parent >= 0 ? this.rest[j.parent * 3 + k] : 0); }
    });
  }

  has(name: string): boolean { return this.names.includes(name); }
  at(name: string): number { return this.names.indexOf(name); }
  pos(i: number): THREE.Vector3 { return new THREE.Vector3(this.rest[i * 3], this.rest[i * 3 + 1], this.rest[i * 3 + 2]); }
}

const Q = new THREE.Quaternion(), QP = new THREE.Quaternion(), V = new THREE.Vector3();

/** Turns, shifts and sizes of all joints of one animal, and where that puts them. */
export class Pose {
  /** turn of each joint against its parent */
  readonly q: THREE.Quaternion[]; readonly t: THREE.Vector3[]; readonly s: Float64Array;
  /** the same in the frame of the animal, after `solve` */
  readonly wq: THREE.Quaternion[]; readonly wp: THREE.Vector3[]; readonly ws: Float64Array;
  /** where the animal stands in the world */
  readonly place = new THREE.Vector3(); readonly turn = new THREE.Quaternion(); scale = 1;
  /** how far the eyes are shut, 0..1 */
  shut = 0;

  constructor(readonly skel: Skeleton) {
    const list = <T>(f: () => T): T[] => Array.from({ length: skel.n }, f);
    this.q = list(() => new THREE.Quaternion()); this.t = list(() => new THREE.Vector3()); this.s = new Float64Array(skel.n).fill(1);
    this.wq = list(() => new THREE.Quaternion()); this.wp = list(() => new THREE.Vector3()); this.ws = new Float64Array(skel.n).fill(1);
  }

  reset(): void { for (let i = 0; i < this.skel.n; i++) { this.q[i].identity(); this.t[i].set(0, 0, 0); this.s[i] = 1; } }

  /** Works out where every joint is, from joint `from` on. */
  solve(from = 0): void {
    const { parent, off, n } = this.skel;
    for (let i = from; i < n; i++) {
      const p = parent[i], t = this.t[i], o = this.wp[i].set(off[i * 3] + t.x, off[i * 3 + 1] + t.y, off[i * 3 + 2] + t.z);
      if (p < 0) { this.wq[i].copy(this.q[i]); this.ws[i] = this.s[i]; continue; }
      o.multiplyScalar(this.ws[p]).applyQuaternion(this.wq[p]).add(this.wp[p]);
      this.wq[i].multiplyQuaternions(this.wq[p], this.q[i]); this.ws[i] = this.ws[p] * this.s[i];
    }
  }

  /** A point given at rest and fixed to joint `j`, in the frame of the animal. */
  point(j: number, rest: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    const r = this.skel.rest;
    return out.set(rest.x - r[j * 3], rest.y - r[j * 3 + 1], rest.z - r[j * 3 + 2]).multiplyScalar(this.ws[j]).applyQuaternion(this.wq[j]).add(this.wp[j]);
  }

  toWorld(p: THREE.Vector3): THREE.Vector3 { return p.multiplyScalar(this.scale).applyQuaternion(this.turn).add(this.place); }

  /** Three rows of four numbers for each joint: from the rest pose into the world. */
  write(out: Float32Array, o: number): void {
    const { rest, n } = this.skel;
    for (let i = 0; i < n; i++, o += 12) {
      Q.multiplyQuaternions(this.turn, this.wq[i]); const s = this.ws[i] * this.scale;
      const { x, y, z, w } = Q, x2 = x + x, y2 = y + y, z2 = z + z, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
      const a = (1 - yy - zz) * s, b = (xy - wz) * s, c = (xz + wy) * s, d = (xy + wz) * s, e = (1 - xx - zz) * s, f = (yz - wx) * s, g = (xz - wy) * s, h = (yz + wx) * s, k = (1 - xx - yy) * s;
      this.toWorld(V.copy(this.wp[i]));
      const rx = rest[i * 3], ry = rest[i * 3 + 1], rz = rest[i * 3 + 2];
      out[o] = a; out[o + 1] = b; out[o + 2] = c; out[o + 3] = V.x - a * rx - b * ry - c * rz;
      out[o + 4] = d; out[o + 5] = e; out[o + 6] = f; out[o + 7] = V.y - d * rx - e * ry - f * rz;
      out[o + 8] = g; out[o + 9] = h; out[o + 10] = k; out[o + 11] = V.z - g * rx - h * ry - k * rz;
    }
  }
}

const U = new THREE.Vector3(), C = new THREE.Vector3(), QA = new THREE.Quaternion(), QB = new THREE.Quaternion(), QC = new THREE.Quaternion();

/**
 * A leg that reaches for a point: the joints between the hip and the foot fold together until the leg is as long as
 * the way to the point, then the whole leg turns towards it. The foot is set down as asked, whatever the leg does.
 */
export class Leg {
  /** hip or shoulder, one or two joints in between, foot */
  readonly chain: number[];
  /** the foot joint at rest */
  readonly foot: THREE.Vector3;
  readonly side: number; readonly hind: boolean;
  private ax1: THREE.Vector3; private ax2: THREE.Vector3;
  private top: number;
  private least = 0; private most = 0;

  /** `fold`: how much each of the two inner joints turns for the same shortening. */
  constructor(private skel: Skeleton, names: string[], private fold: [number, number], sprawl = false, most = 2.6) {
    this.chain = names.map((n) => skel.at(n)); this.top = skel.parent[this.chain[0]];
    this.foot = skel.pos(this.chain[this.chain.length - 1]); this.side = Math.sign(this.foot.x); this.hind = names[0].startsWith('h');
    const x = new THREE.Vector3(1, 0, 0);
    this.ax1 = x.clone(); this.ax2 = x.clone();
    if (sprawl) {      // legs that stand out sideways bend in the plane they lie in
      const p = this.chain.map((i) => skel.pos(i));
      const n = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[1]));
      this.ax1.copy(n.normalize());
    }
    // the range over which folding shortens the leg: from as straight as it goes to as short as it gets
    let long = 0, short = 1e9;
    for (let a = -1; a <= most; a += 0.02) { const l = this.length(a, 0); if (a < 0.4 && l > long) { long = l; this.least = a; } }
    for (let a = this.least; a <= most; a += 0.02) { const l = this.length(a, 0); if (l < short) { short = l; this.most = a; } else break; }
  }

  /** Leaves the way from hip to foot in `C` and the turns of the inner joints in `QB`, `QC`. */
  private length(phi: number, curl: number): number {
    const c = this.chain, off = this.skel.off, set = (v: THREE.Vector3, i: number) => v.set(off[i * 3], off[i * 3 + 1], off[i * 3 + 2]);
    QB.setFromAxisAngle(this.ax1, this.fold[0] * phi); set(C, c[2]);
    if (c.length === 4) { QC.setFromAxisAngle(this.ax2, this.fold[1] * phi + curl); C.add(set(V, c[3]).applyQuaternion(QC)); }
    return C.applyQuaternion(QB).add(set(V, c[1])).length();
  }

  reach(pose: Pose, target: THREE.Vector3, footTurn: THREE.Quaternion, curl = 0): void {
    const c = this.chain, off = this.skel.off, long = c.length === 4;
    QP.copy(pose.wq[this.top]).conjugate();
    U.copy(target).sub(pose.wp[this.top]).divideScalar(pose.ws[this.top]).applyQuaternion(QP);
    U.x -= off[c[0] * 3]; U.y -= off[c[0] * 3 + 1]; U.z -= off[c[0] * 3 + 2];
    const want = U.length();
    let a = this.least, b = this.most;
    for (let k = 0; k < 11; k++) { const m = (a + b) / 2; if (this.length(m, curl) > want) a = m; else b = m; }
    this.length((a + b) / 2, curl);
    QA.setFromUnitVectors(C.normalize(), U.normalize());
    pose.q[c[0]].copy(QA); pose.q[c[1]].copy(QB); if (long) pose.q[c[2]].copy(QC);
    Q.multiplyQuaternions(pose.wq[this.top], QA).multiply(QB); if (long) Q.multiply(QC);
    pose.q[c[c.length - 1]].copy(Q.conjugate()).multiply(footTurn);
  }
}
