import * as THREE from 'three';

export type V3 = [number, number, number];
export type RGB = [number, number, number];

/** sRGB hex to a linear triple, the form vertex colours are stored in. */
export function rgb(hex: number, gain = 1): RGB {
  const c = new THREE.Color(hex);
  return [c.r * gain, c.g * gain, c.b * gain];
}
/** The white spot of every painted skin. */
export const PLAIN: [number, number] = [0.5, 0.735];
export const mixRgb = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/**
 * Builds the sea's plants and animals out of tubes, blobs and blades. Every vertex carries a colour and two
 * numbers for the vertex shader (`aSway`): how much it moves (0 = rooted, 1 = a free tip) and a phase, so that
 * one mesh can wave, pulse or walk without any work on the CPU.
 */
export class Builder {
  protected pos: number[] = [];
  private col: number[] = [];
  private sway: number[] = [];
  private idx: number[] = [];
  /** Texture coordinates, only for models that wear a painted skin (see skins.ts). */
  private uv: number[] = [];
  /** Pairs of vertices in the same spot (the two edges of a sheet rolled into a tube) that must be lit as one. */
  private seams: [number, number][] = [];

  get count(): number { return this.pos.length / 3; }
  get triangles(): number { return this.idx.length / 3; }

  vert(p: V3, c: RGB, sway = 0, phase = 0): number {
    this.pos.push(p[0], p[1], p[2]); this.col.push(c[0], c[1], c[2]); this.sway.push(sway, phase);
    return this.pos.length / 3 - 1;
  }
  /** A vertex on the painted skin at (u, v). Models that use this once must use it, or `plainUv`, for everything. */
  skinned(p: V3, c: RGB, u: number, v: number, sway = 0, phase = 0): number { this.plainUv(PLAIN); this.uv.push(u, v); return this.vert(p, c, sway, phase); }
  /** Everything built so far without a place on the skin gets this one (a white spot, so only its own colour counts). */
  plainUv(at: [number, number]): void { while (this.uv.length < this.sway.length) this.uv.push(at[0], at[1]); }
  tri(a: number, b: number, c: number): void { this.idx.push(a, b, c); }
  quad(a: number, b: number, c: number, d: number): void { this.idx.push(a, b, c, a, c, d); }

  /**
   * A tube along `path`. `radius(t)` may return one number or [rx, rz] for a flattened section; `color(t, a)` gets the
   * position along the path (0..1) and around it (0..1). Ends are closed with a point.
   */
  tube(path: V3[], radius: (t: number) => number | [number, number], sides: number, color: (t: number, a: number) => RGB,
    sway: (t: number) => number = () => 0, phase = 0, caps = true): void {
    const n = path.length, rings: number[] = [];
    let ux = 1, uy = 0, uz = 0;              // a side vector carried along the path so the tube does not twist
    for (let k = 0; k < n; k++) {
      const p = path[k], a = path[Math.max(0, k - 1)], b = path[Math.min(n - 1, k + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
      const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      // keep the side vector square to the tangent
      let d = ux * tx + uy * ty + uz * tz;
      ux -= tx * d; uy -= ty * d; uz -= tz * d;
      let ul = Math.hypot(ux, uy, uz);
      if (ul < 1e-4) { ux = Math.abs(ty) < 0.9 ? 0 : 1; uy = Math.abs(ty) < 0.9 ? 1 : 0; uz = 0; d = ux * tx + uy * ty + uz * tz; ux -= tx * d; uy -= ty * d; uz -= tz * d; ul = Math.hypot(ux, uy, uz); }
      ux /= ul; uy /= ul; uz /= ul;
      const vx = ty * uz - tz * uy, vy = tz * ux - tx * uz, vz = tx * uy - ty * ux;
      const t = n > 1 ? k / (n - 1) : 0, r = radius(t), rx = typeof r === 'number' ? r : r[0], rz = typeof r === 'number' ? r : r[1];
      rings.push(this.count);
      for (let s = 0; s < sides; s++) {
        const ang = (s / sides) * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang);
        this.vert([p[0] + (ux * ca * rx + vx * sa * rz), p[1] + (uy * ca * rx + vy * sa * rz), p[2] + (uz * ca * rx + vz * sa * rz)], color(t, s / sides), sway(t), phase);
      }
    }
    for (let k = 0; k < n - 1; k++) for (let s = 0; s < sides; s++) {
      const a = rings[k] + s, b = rings[k] + ((s + 1) % sides), c = rings[k + 1] + ((s + 1) % sides), d = rings[k + 1] + s;
      this.quad(a, b, c, d);
    }
    if (caps) {
      const a = this.vert(path[0], color(0, 0), sway(0), phase), b = this.vert(path[n - 1], color(1, 0), sway(1), phase);
      for (let s = 0; s < sides; s++) {
        this.tri(a, rings[0] + ((s + 1) % sides), rings[0] + s);
        this.tri(b, rings[n - 1] + s, rings[n - 1] + ((s + 1) % sides));
      }
    }
  }

  /** A rounded lump: a sphere of `seg` by `seg / 2` faces, shaped by `shape(direction)` which returns the radius scale that way. */
  blob(c: V3, r: V3, seg: number, color: (d: V3) => RGB, shape: (d: V3) => number = () => 1, sway = 0, phase = 0, bottom = -1): void {
    const rows = Math.max(3, Math.round(seg / 2)), start = this.count;
    for (let j = 0; j <= rows; j++) {
      const v = j / rows, lat = Math.PI * (v - 0.5);
      const y0 = Math.max(bottom, Math.sin(lat)), cr = Math.cos(lat);
      for (let i = 0; i < seg; i++) {
        const lon = (i / seg) * Math.PI * 2, d: V3 = [cr * Math.cos(lon), y0, cr * Math.sin(lon)], k = shape(d);
        this.vert([c[0] + d[0] * r[0] * k, c[1] + d[1] * r[1] * k, c[2] + d[2] * r[2] * k], color(d), sway, phase);
      }
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) {
      const a = start + j * seg + i, b = start + j * seg + ((i + 1) % seg), cc = a + seg, d = b + seg;
      this.quad(a, cc, d, b);
    }
  }

  /** A flat blade through the given points (a fin, a leaf): a fan around the first point. Seen from both sides by the material. */
  fan(points: V3[], color: (k: number) => RGB, sway: (k: number) => number = () => 0, phase = 0): void {
    const start = this.count;
    points.forEach((p, k) => this.vert(p, color(k), sway(k), phase));
    for (let k = 1; k < points.length - 1; k++) this.tri(start, start + k, start + k + 1);
  }

  /** A ribbon: pairs of points left and right along its length. */
  ribbon(left: V3[], right: V3[], color: (t: number) => RGB, sway: (t: number) => number = () => 0, phase = 0): void {
    const start = this.count, n = left.length;
    for (let k = 0; k < n; k++) {
      const t = k / (n - 1);
      this.vert(left[k], color(t), sway(t), phase); this.vert(right[k], color(t), sway(t), phase);
    }
    for (let k = 0; k < n - 1; k++) this.quad(start + k * 2, start + k * 2 + 1, start + k * 2 + 3, start + k * 2 + 2);
  }

  /** A surface through rows of points (all rows equally long). `make` adds the vertex for row j, place i, and returns its number. */
  sheet(rows: number, places: number, make: (j: number, i: number) => number, flip = false, rolled = false): void {
    const at: number[] = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < places; i++) at.push(make(j, i));
    if (rolled) for (let j = 0; j < rows; j++) this.seams.push([at[j * places], at[(j + 1) * places - 1]]);
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < places - 1; i++) {
      const a = at[j * places + i], b = at[j * places + i + 1], c = at[(j + 1) * places + i + 1], d = at[(j + 1) * places + i];
      if (flip) this.quad(a, d, c, b); else this.quad(a, b, c, d);
    }
  }

  /** Everything added since `from` (a value of `count`) is moved, turned about Y and scaled. */
  transform(from: number, o: { x?: number; y?: number; z?: number; yaw?: number; scale?: number; tiltX?: number; tiltZ?: number }): void {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(o.x ?? 0, o.y ?? 0, o.z ?? 0),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(o.tiltX ?? 0, o.yaw ?? 0, o.tiltZ ?? 0, 'YXZ')),
      new THREE.Vector3(o.scale ?? 1, o.scale ?? 1, o.scale ?? 1));
    const v = new THREE.Vector3();
    for (let k = from * 3; k < this.pos.length; k += 3) {
      v.set(this.pos[k], this.pos[k + 1], this.pos[k + 2]).applyMatrix4(m);
      this.pos[k] = v.x; this.pos[k + 1] = v.y; this.pos[k + 2] = v.z;
    }
  }

  /** Darken everything near the bottom, as if the light did not reach under it: fakes contact shade without shadows. */
  shadeBase(height: number, floor = 0.45): void {
    for (let k = 0; k < this.pos.length; k += 3) {
      const f = floor + (1 - floor) * Math.min(1, Math.max(0, this.pos[k + 1] / height));
      this.col[k] *= f; this.col[k + 1] *= f; this.col[k + 2] *= f;
    }
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aSway', new THREE.Float32BufferAttribute(this.sway, 2));
    if (this.uv.length) { this.plainUv(PLAIN); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); }
    g.setIndex(this.idx);
    g.computeVertexNormals();
    // where faces cancel out (the root of a flat fin) the normal has no length, and a shader that normalises it draws black dots
    const nn = g.attributes.normal as THREE.BufferAttribute;
    for (const [a, b] of this.seams) {
      const x = nn.getX(a) + nn.getX(b), y = nn.getY(a) + nn.getY(b), z = nn.getZ(a) + nn.getZ(b), l = Math.hypot(x, y, z) || 1;
      nn.setXYZ(a, x / l, y / l, z / l); nn.setXYZ(b, x / l, y / l, z / l);
    }
    for (let i = 0; i < nn.count; i++) if (Math.hypot(nn.getX(i), nn.getY(i), nn.getZ(i)) < 0.5) nn.setXYZ(i, 0, 1, 0);
    g.computeBoundingSphere();
    return g;
  }
}
