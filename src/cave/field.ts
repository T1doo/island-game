/**
 * The cave as a shape: a signed distance to the rock, negative in the air of the passages and halls.
 * Everything that has to agree about where the rock is reads this one function: the bake (tools/cave/bake.mjs turns it
 * into the mesh and lights it), the player's feet and shoulders, and the camera. No three.js and no imports, so node
 * can run it as it is.
 */

/** A passage from a to b. `ay`/`by` are floor heights; `ra`/`rb` half the width, `ha`/`hb` the height of the vault. */
export interface Tube {
  ax: number; ay: number; az: number; bx: number; by: number; bz: number;
  ra: number; rb: number; ha: number; hb: number;
  /** a round bore (a shaft, a chimney): a..b is its centre line and there is no flat floor */
  round?: boolean;
}

/** A hall: an ellipsoid vault over a flat floor at `y`. */
export interface Room { x: number; y: number; z: number; rx: number; rz: number; h: number; yaw: number }

/** Rock put back into the air: a stalagmite or stalactite (cone), a rock bridge or shelf (slab), a boulder (ball). */
export interface Solid {
  kind: 'cone' | 'slab' | 'ball' | 'rod';
  x: number; y: number; z: number;
  /** cone: base radius; slab: half length along its span; ball: radius */
  r: number;
  /** cone: height (negative hangs down); slab: thickness at mid span; ball: half height */
  h: number;
  /** slab: half width */
  w?: number;
  /** rod: its other end (x, y, z is the first, r the radius) */
  to?: [number, number, number];
  yaw?: number;
}

const NEAR = 1.5;           // metres: reach of the pieces added in play
const CELL = 8;             // metres per cell of the look-up grid
const K = 1.3;              // how softly passages run into each other
const FAR = 6;              // returned where no passage is near

// ---------------------------------------------------------------- noise (same numbers in node and in every browser)
function hash3(i: number, j: number, k: number): number {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 2147483647 - 1640531535);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const fade = (t: number) => t * t * (3 - 2 * t);

/** Smooth noise in 0..1. */
export function noise3(x: number, y: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  const u = fade(x - i), v = fade(y - j), w = fade(z - k);
  const a = hash3(i, j, k), b = hash3(i + 1, j, k), c = hash3(i, j + 1, k), d = hash3(i + 1, j + 1, k);
  const e = hash3(i, j, k + 1), f = hash3(i + 1, j, k + 1), g = hash3(i, j + 1, k + 1), h = hash3(i + 1, j + 1, k + 1);
  const x0 = a + (b - a) * u, x1 = c + (d - c) * u, x2 = e + (f - e) * u, x3 = g + (h - g) * u;
  const y0 = x0 + (x1 - x0) * v, y1 = x2 + (x3 - x2) * v;
  return y0 + (y1 - y0) * w;
}
export function noise2(x: number, z: number): number {
  const i = Math.floor(x), k = Math.floor(z);
  const u = fade(x - i), w = fade(z - k);
  const a = hash3(i, 77, k), b = hash3(i + 1, 77, k), e = hash3(i, 77, k + 1), f = hash3(i + 1, 77, k + 1);
  const x0 = a + (b - a) * u, x1 = e + (f - e) * u;
  return x0 + (x1 - x0) * w;
}

/** How far the rock of the walls bulges in (+) or gives way (-), in metres. */
export function wallNoise(x: number, y: number, z: number): number {
  const big = noise3(x * 0.19 + 3.1, y * 0.3 + 7.7, z * 0.19 + 1.3) - 0.5;
  // beds of harder stone stand out as ledges: a slow way out, a quick way back in underneath, stronger in some places
  let b = (y + big * 2.2 + x * 0.07 - z * 0.05) / 1.35; b -= Math.floor(b);
  const ledge = (b < 0.62 ? b / 0.62 : (1 - b) / 0.38) - 0.5;
  const strong = noise2(x * 0.09 + 21.3, z * 0.09 + 6.4);
  return big * 1.05 + (noise3(x * 0.61 + 11.5, y * 0.8 + 2.9, z * 0.61 + 5.2) - 0.5) * 0.42 + ledge * 0.34 * strong;
}
/** Unevenness of the floor, in metres. Gentle: it is walked on. */
export function floorNoise(x: number, z: number): number {
  return (noise2(x * 0.23 + 9.4, z * 0.23 + 4.1) - 0.5) * 0.3 + (noise2(x * 0.8 + 1.7, z * 0.8 + 8.8) - 0.5) * 0.09;
}

export class CaveField {
  readonly tubes: Tube[];
  readonly rooms: Room[];
  readonly solids: Solid[];
  private readonly grid = new Map<number, number[]>();       // cell → indices: tubes, then rooms (+nt), then solids (+nt+nr)
  private readonly nt: number;
  private readonly nr: number;
  minX = Infinity; maxX = -Infinity; minY = Infinity; maxY = -Infinity; minZ = Infinity; maxZ = -Infinity;
  /** Floor height under the point last asked about (the blend of the passages it is in). */
  lastFloor = 0;

  constructor(tubes: Tube[], rooms: Room[], solids: Solid[]) {
    this.tubes = tubes; this.rooms = rooms; this.solids = solids;
    this.nt = tubes.length; this.nr = rooms.length;
    const M = K + 1.2;
    const add = (id: number, x0: number, x1: number, z0: number, z1: number) => {
      for (let a = Math.floor(x0 / CELL); a <= Math.floor(x1 / CELL); a++) for (let b = Math.floor(z0 / CELL); b <= Math.floor(z1 / CELL); b++) {
        const key = (a + 512) * 2048 + (b + 512);
        let list = this.grid.get(key);
        if (!list) { list = []; this.grid.set(key, list); }
        list.push(id);
      }
    };
    const grow = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
      if (x0 < this.minX) this.minX = x0; if (x1 > this.maxX) this.maxX = x1;
      if (y0 < this.minY) this.minY = y0; if (y1 > this.maxY) this.maxY = y1;
      if (z0 < this.minZ) this.minZ = z0; if (z1 > this.maxZ) this.maxZ = z1;
    };
    tubes.forEach((t, i) => {
      const r = Math.max(t.ra, t.rb) + M;
      add(i, Math.min(t.ax, t.bx) - r, Math.max(t.ax, t.bx) + r, Math.min(t.az, t.bz) - r, Math.max(t.az, t.bz) + r);
      const up = t.round ? r : Math.max(t.ha, t.hb) + 1.5;
      grow(Math.min(t.ax, t.bx) - r, Math.max(t.ax, t.bx) + r, Math.min(t.ay, t.by) - (t.round ? r : 1.5), Math.max(t.ay, t.by) + up, Math.min(t.az, t.bz) - r, Math.max(t.az, t.bz) + r);
    });
    rooms.forEach((q, i) => {
      const r = Math.max(q.rx, q.rz) + M;
      add(this.nt + i, q.x - r, q.x + r, q.z - r, q.z + r);
      grow(q.x - r, q.x + r, q.y - 1.5, q.y + q.h + 1.5, q.z - r, q.z + r);
    });
    this.register = (s, i) => {
      if (s.to) {
        const r = s.r + 1;
        add(this.nt + this.nr + i, Math.min(s.x, s.to[0]) - r, Math.max(s.x, s.to[0]) + r, Math.min(s.z, s.to[2]) - r, Math.max(s.z, s.to[2]) + r);
        return;
      }
      const r = (s.kind === 'slab' ? Math.hypot(s.r, s.w ?? 1) : s.r) + 1;
      add(this.nt + this.nr + i, s.x - r, s.x + r, s.z - r, s.z + r);
    };
    solids.forEach(this.register);
  }

  private readonly register: (s: Solid, index: number) => void;
  /** What is added in play, by 4 m cubes: there are thousands of pieces, and only those close by matter. */
  private readonly extra = new Map<number, Solid[]>();
  private cube(x: number, y: number, z: number): number { return ((Math.floor(x / 4) + 512) * 1024 + Math.floor(z / 4) + 512) * 256 + Math.floor(y / 4) + 16; }
  /** Something more to bump into, added after the rock itself (crystals, posts, small stalagmites). */
  addSolid(s: Solid): void {
    const m = NEAR + s.r, e = s.to ?? [s.x, s.y + (s.kind === 'cone' ? s.h : 0), s.z];
    for (let a = Math.floor((Math.min(s.x, e[0]) - m) / 4); a <= Math.floor((Math.max(s.x, e[0]) + m) / 4); a++) for (let b = Math.floor((Math.min(s.y, e[1]) - m) / 4); b <= Math.floor((Math.max(s.y, e[1]) + m) / 4); b++) for (let c = Math.floor((Math.min(s.z, e[2]) - m) / 4); c <= Math.floor((Math.max(s.z, e[2]) + m) / 4); c++) {
      const k = this.cube(a * 4 + 2, b * 4 + 2, c * 4 + 2), list = this.extra.get(k);
      if (list) list.push(s); else this.extra.set(k, [s]);
    }
  }

  /** Distance to the rock: negative in the air. Bounded by FAR away from the passages. */
  sdf(x: number, y: number, z: number): number {
    const list = this.grid.get((Math.floor(x / CELL) + 512) * 2048 + (Math.floor(z / CELL) + 512));
    if (!list) return FAR;
    const nt = this.nt, nr = this.nr;
    let d = FAR, floor = -1e9, any = false;
    for (let n = 0; n < list.length; n++) {
      const id = list[n];
      let di: number, fi: number;
      if (id < nt) {
        const t = this.tubes[id];
        if (t.round) {
          const ux = t.bx - t.ax, uy = t.by - t.ay, uz = t.bz - t.az;
          let s = ((x - t.ax) * ux + (y - t.ay) * uy + (z - t.az) * uz) / (ux * ux + uy * uy + uz * uz);
          s = s < 0 ? 0 : s > 1 ? 1 : s;
          const dx = x - (t.ax + ux * s), dy = y - (t.ay + uy * s), dz = z - (t.az + uz * s);
          di = Math.sqrt(dx * dx + dy * dy + dz * dz) - (t.ra + (t.rb - t.ra) * s);
          fi = -1e9;
        } else {
          const ca = t.ay + 0.42 * t.ha, ux = t.bx - t.ax, uy = t.by + 0.42 * t.hb - ca, uz = t.bz - t.az;
          let s = ((x - t.ax) * ux + (y - ca) * uy + (z - t.az) * uz) / (ux * ux + uy * uy + uz * uz);
          s = s < 0 ? 0 : s > 1 ? 1 : s;
          const r = t.ra + (t.rb - t.ra) * s, ry = 0.58 * (t.ha + (t.hb - t.ha) * s);
          const dx = x - (t.ax + ux * s), dy = y - (ca + uy * s), dz = z - (t.az + uz * s);
          di = ellipse((dx * dx + dz * dz) / (r * r), (dy * dy) / (ry * ry), r, ry);
          fi = t.ay + (t.by - t.ay) * s;
        }
      } else if (id < nt + nr) {
        const q = this.rooms[id - nt];
        const c = Math.cos(q.yaw), sn = Math.sin(q.yaw), dx = x - q.x, dz = z - q.z;
        const lx = dx * c + dz * sn, lz = dz * c - dx * sn, ry = 0.58 * q.h, dy = y - (q.y + 0.42 * q.h);
        const ex = (lx * lx) / (q.rx * q.rx), ez = (lz * lz) / (q.rz * q.rz), ey = (dy * dy) / (ry * ry), k0 = Math.sqrt(ex + ez + ey);
        const k1 = Math.sqrt(ex / (q.rx * q.rx) + ez / (q.rz * q.rz) + ey / (ry * ry)), m = Math.min(q.rx, q.rz, ry);
        di = k0 < 1 ? -Math.max((1 - k0) * m, k1 > 1e-6 ? ((1 - k0) * k0) / k1 : 0) : ((k0 - 1) * k0) / k1;
        fi = q.y;
      } else continue;
      if (!any) { d = di; floor = fi; any = true; continue; }
      // soft union; the floor follows whichever passage the point is more inside of
      let h = 0.5 + (0.5 * (d - di)) / K;
      h = h < 0 ? 0 : h > 1 ? 1 : h;
      d = d + (di - d) * h - K * h * (1 - h);
      if (fi > -1e8 && floor > -1e8) {
        // where two floors of different heights meet (a balcony over a hall) the step between them is kept steep
        const e = h < 0.38 ? 0 : h > 0.62 ? 1 : (h - 0.38) / 0.24;
        floor += (fi - floor) * e * e * (3 - 2 * e);
      } else if (h > 0.5) floor = fi;        // a shaft has no floor: where it is the main space, the floor of the passage beside it ends
    }
    if (!any) return FAR;
    this.lastFloor = floor;
    if (d > 2.5) return d < FAR ? d : FAR;
    d += wallNoise(x, y, z);
    if (floor > -1e8) {
      const f = floor + floorNoise(x, z) - y;
      if (f > d) d = f;
    }
    if (d < 1.5) for (let n = 0; n < list.length; n++) {
      const id = list[n] - nt - nr;
      if (id < 0) continue;
      const ds = -solidSdf(this.solids[id], x, y, z);
      if (ds > d) d = ds;
    }
    if (d < 0 && this.extra.size) {
      if (d < -NEAR) d = -NEAR;             // nothing that was added is nearer than that without being in this cube's list
      const near = this.extra.get(this.cube(x, y, z));
      if (near) for (let n = 0; n < near.length; n++) { const ds = -solidSdf(near[n], x, y, z); if (ds > d) d = ds; }
    }
    return d;
  }

  /** Which way the rock faces at a point on (or near) its surface: the unit normal, pointing into the air. */
  normal(x: number, y: number, z: number, out: { x: number; y: number; z: number }): void {
    const e = 0.12;
    const nx = this.sdf(x - e, y, z) - this.sdf(x + e, y, z), ny = this.sdf(x, y - e, z) - this.sdf(x, y + e, z), nz = this.sdf(x, y, z - e) - this.sdf(x, y, z + e);
    const l = Math.hypot(nx, ny, nz) || 1;
    out.x = nx / l; out.y = ny / l; out.z = nz / l;
  }

  /** The floor straight below a point that is in the air, or NaN when the point is in the rock or nothing is below. */
  floorBelow(x: number, y: number, z: number, maxDrop = 80): number {
    let d = this.sdf(x, y, z);
    if (d > -0.02) return NaN;
    const y0 = y;
    for (let i = 0; i < 200; i++) {
      y += d * 0.75;
      d = this.sdf(x, y, z);
      if (d > -0.012) return y;
      if (y0 - y > maxDrop) break;
    }
    return NaN;
  }

  /** The rock straight above a point that is in the air (NaN when the point is in the rock). */
  ceilAbove(x: number, y: number, z: number, maxRise = 80): number {
    let d = this.sdf(x, y, z);
    if (d > -0.02) return NaN;
    const y0 = y;
    for (let i = 0; i < 200; i++) {
      y -= d * 0.75;
      d = this.sdf(x, y, z);
      if (d > -0.012) return y;
      if (y - y0 > maxRise) break;
    }
    return NaN;
  }

  /** How far a ray from o along the unit vector d runs through air before it comes within `skin` of the rock (at most `max`). */
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, skin = 0.02): number {
    let t = 0;
    for (let i = 0; i < 64 && t < max; i++) {
      const d = this.sdf(ox + dx * t, oy + dy * t, oz + dz * t);
      if (d > -skin) return t;
      t += Math.max(0.05, -(d + skin) * 0.8);
    }
    return max;
  }
}

/**
 * Distance to an ellipse with half axes r (level) and ry (upright), given the squared, scaled offsets a = (d/r)² and
 * b = (dy/ry)². Exact to first order near the surface, never more than the true distance inside.
 */
function ellipse(a: number, b: number, r: number, ry: number): number {
  const k0 = Math.sqrt(a + b), k1 = Math.sqrt(a / (r * r) + b / (ry * ry));
  if (k0 < 1) return -Math.max((1 - k0) * (r < ry ? r : ry), k1 > 1e-6 ? ((1 - k0) * k0) / k1 : 0);
  return ((k0 - 1) * k0) / k1;
}

/** Distance to one piece of added rock: negative inside it. */
function solidSdf(s: Solid, x: number, y: number, z: number): number {
  const dx = x - s.x, dz = z - s.z;
  if (s.to) {
    const ex = s.to[0] - s.x, ey = s.to[1] - s.y, ez = s.to[2] - s.z, dy = y - s.y;
    const t = Math.max(0, Math.min(1, (dx * ex + dy * ey + dz * ez) / (ex * ex + ey * ey + ez * ez)));
    return Math.sqrt((dx - ex * t) ** 2 + (dy - ey * t) ** 2 + (dz - ez * t) ** 2) - s.r;
  }
  if (s.kind === 'cone') {
    const up = s.h > 0 ? 1 : -1, H = Math.abs(s.h), a = (y - s.y) * up;      // metres from the base towards the tip
    const taper = a <= 0 ? 1 : a >= H ? 0 : 1 - a / H;
    const rad = Math.sqrt(dx * dx + dz * dz) - s.r * (0.12 + 0.88 * taper * taper);
    return Math.max(rad * 0.8, a - H, -a - 1.2);
  }
  if (s.kind === 'ball') {
    const dy = (y - s.y) * (s.r / s.h);
    return Math.sqrt(dx * dx + dy * dy + dz * dz) - s.r;
  }
  // slab: a span of rock, flat on top, thicker towards its two ends like a natural arch
  const c = Math.cos(s.yaw ?? 0), sn = Math.sin(s.yaw ?? 0);
  const lx = dx * c + dz * sn, lz = dz * c - dx * sn, w = s.w ?? 1.5;
  const u = lx / s.r, thick = s.h * (1 + 1.6 * u * u);
  const qx = Math.abs(lx) - s.r, qz = Math.abs(lz) - w * (1 + 0.35 * u * u);
  const top = y - s.y, bottom = s.y - thick - y;
  return Math.max(qx, qz, top, bottom);
}
