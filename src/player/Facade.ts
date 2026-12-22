import type * as THREE from 'three';
import type { World } from '../world/World';

/** The feet hang this far in front of the wall: where the climbing pose puts palms and soles on it. */
const STAND = 0.21;
/** The body behind them, for whatever it must not go through: its middle is this far further out, its radius that. */
const BACK = 0.1, BODY = 0.165;
/** How far the arms reach for a hold beyond that, and how far out a climber goes to get past what sticks out overhead (eaves, a balcony). */
const REACH = 0.36, OUT = 2.6;
/** Sideways, and moving out from or in to the wall, in metres per second. */
const ASIDE = 1.35, SHIFT = 1.9;
/** How far the climber can pull up to get over an edge. */
const PULL = 1.3;
/** From how far a climber lying along rock reaches over to a wall that stands on it. */
const LEAN = 1.35;

export interface Hold { x: number; z: number; nx: number; nz: number; /** the feet, where they are not at the height they were */ y?: number }
/** From one hold to another, or over an edge on to what is above it: a short way along a curve that the keys do not change. */
interface Way { t: number; time: number; from: THREE.Vector3; to: THREE.Vector3; up: number; n0: [number, number]; n1: [number, number]; end: 'hold' | 'stand'; around?: [number, number]; /** past what is in the way: through these places, one after the other */ past?: THREE.Vector3[] }

export interface FacadeKeys { up: number; aside: number; /** metres per second going up */ rate: number; /** the camera's right, seen from above */ rx: number; rz: number }

/**
 * Climbing walls: anything upright that somebody built, and the rock of the cave. The island's cliffs are a height field
 * and are climbed as one (see the wall state in Player); a house has eaves, balconies, windows and corners, so here the
 * climber only knows which way the wall faces and feels their way with two questions: how far is it to something solid
 * (`World.ahead`), and is there room for the body (`World.roomFor`). Up and down, round corners, out under the eaves and up
 * past their edge, over the edge on to a roof or a balcony. Nothing is listed anywhere, so a new building can be climbed as it is.
 */
export class Facade {
  on = false;
  /** out of the wall, seen from above */
  nx = 0; nz = 1;
  /** how far the wall leans back, as an angle */
  slope = 0;
  /** what the climber is doing: for the animation */
  moved = 0;
  way: Way | null = null;
  private dir = 0;
  private lost = 0;
  /** the last place where the whole body was clear of everything */
  private good = { x: 0, y: 0, z: 0, nx: 0, nz: 1 };
  /** the last place with something to hang on to, and where the way over a ledge from there came to nothing */
  private held = { x: 0, y: 0, z: 0, nx: 0, nz: 1 };
  private vain = { x: 0, y: -1e9, z: 0 };
  private sought = { x: 0, y: -1e9, z: 0 };
  private tried = { x: 0, y: 0, z: 0, wait: 0 };

  constructor(private world: World, private pos: THREE.Vector3, private tall: () => number) {}

  /** Room for the body hanging at a place on a wall that faces (nx, nz). */
  private fits(x: number, z: number, nx: number, nz: number, y: number): boolean {
    return this.world.roomFor(x + nx * BACK, z + nz * BACK, BODY, y + 0.12, y + this.tall() + 0.04);
  }
  /** How far it is to the wall between two heights above the feet. */
  private front(x: number, z: number, nx: number, nz: number, y0: number, y1: number, half = 0.2, max = 1): number {
    return this.world.ahead(x, z, -nx, -nz, max, y0, y1, half);
  }
  /** Is there anything here to hang on to: before the hands or the chest, or an underside just overhead? */
  private holds(x: number, z: number, nx: number, nz: number, y: number): boolean {
    const H = this.tall();
    if (this.front(x, z, nx, nz, y + 0.75, y + H * 1.28, 0.12) < STAND + REACH && !this.world.met.door) return true;
    return this.world.ceilingAt(x, z, 0.12, y + H - 1.3) < y + H + 0.55;
  }

  /** Nothing for the hands here, but there is again a little higher: over a gap between a wall and the roof above it. */
  private bridges(x: number, z: number, nx: number, nz: number, y: number): boolean {
    if (this.front(x, z, nx, nz, y + 0.02, y + 0.8, 0.12) > STAND + REACH) return false;
    const v = this.vain;
    if (Math.abs(y - v.y) < 1.2 && Math.hypot(x - v.x, z - v.z) < 0.25) return false;
    for (let up = 0.15; up < 1.3; up += 0.15) { if (!this.fits(x, z, nx, nz, y + up)) return false; if (this.holds(x, z, nx, nz, y + up)) return true;
      // or the wall stands further in up there, and one can move in to it over the ledge
      const d = this.front(x, z, nx, nz, y + up + 0.15, y + up + 1.7, 0.12);
      if (d >= 1 || !this.holds(x - nx * (d - STAND), z - nz * (d - STAND), nx, nz, y + up)) continue;
      let free = true;
      for (let s = d - STAND; s > 0 && free; s -= 0.12) free = this.fits(x - nx * s, z - nz * s, nx, nz, y + up) && this.fits(x - nx * s, z - nz * s, nx, nz, y + up + 0.15);
      if (free) return true;
    }
    return false;
  }

  /**
   * Something overhead is in the way (eaves that hang lower at their edge, a beam to one side): a little down, aside or out
   * from the wall, and up past it. Finds the shortest such way and starts on it.
   */
  private past(): boolean {
    const p = this.pos, { nx, nz } = this, t = this.tried;
    if (t.wait > 0 && Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z) < 0.03) return false;
    t.x = p.x; t.y = p.y; t.z = p.z; t.wait = 0.6;
    const at = (side: number, out: number, up: number) => p.clone().set(p.x + nz * side + nx * out, p.y + up, p.z - nx * side + nz * out);
    const room = (side: number, out: number, up: number) => this.fits(p.x + nz * side + nx * out, p.z - nx * side + nz * out, nx, nz, p.y + up);
    let best: THREE.Vector3[] | null = null, cost = Infinity;
    const rock = !!this.world.under?.active, far = rock ? 1.3 : OUT, by = rock ? 0.2 : 0.1;        // (the cave's shape takes longer to ask)
    for (const side of rock ? [0, 0.35, -0.35] : [0, 0.15, -0.15, 0.3, -0.3, 0.45, -0.45, 0.6, -0.6]) {
      let free = true;
      for (let a = 0.1; a <= Math.abs(side) + 0.01 && free; a += 0.1) free = room(Math.sign(side) * Math.min(a, Math.abs(side)), 0, 0);
      if (!free) continue;
      for (const dip of rock ? [0, 0.35] : [0, 0.15, 0.3, 0.5, 0.75]) {
        if (dip && !room(side, 0, -dip)) break;
        for (let out = 0; out < far; out += by) {
          const c = out + dip * 1.2 + Math.abs(side) * 1.5;
          if (c >= cost || (out && !room(side, out, -dip))) break;
          let up = -dip;
          while (up < 0.3 && room(side, out, up + 0.1)) up += 0.1;
          if (up < 0.25 || !this.holds(p.x + nz * side + nx * out, p.z - nx * side + nz * out, nx, nz, p.y + up)) continue;
          cost = c; best = [at(side, 0, -dip), at(side, out, -dip), at(side, out, up)];
          break;
        }
      }
    }
    if (!best && !rock) best = this.under();
    if (!best) return false;
    let len = 0;
    [p, ...best].reduce((a, b) => { len += a.distanceTo(b); return b; });
    this.go(best[best.length - 1], nx, nz, Math.max(0.25, len / 1.7), 0, 'hold');
    this.way!.past = [p.clone(), ...best];
    return true;
  }

  /**
   * Under a wide floor (a platform on posts, a terrace over the wall): hand over hand along its underside, round posts and
   * braces, to the nearest edge where one gets up. A search over a grid of places at one height.
   */
  private under(): THREE.Vector3[] | null {
    const p = this.pos, { nx, nz, sought: q } = this;
    if (Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) < 0.05) return null;       // (looked from here before)
    q.x = p.x; q.y = p.y; q.z = p.z;
    const by = 0.2, W = 11, D = 21, N = (2 * W + 1) * D;                       // 2.2 m to either side, 4 m out
    for (const dip of [0, 0.25, 0.5]) {
      if (dip && !this.fits(p.x, p.z, nx, nz, p.y - dip)) break;
      const y = p.y - dip, from = new Int32Array(N).fill(-2), reach = new Uint8Array(N), queue = [W * D];
      const at = (c: number, up = 0) => { const s = (Math.floor(c / D) - W) * by, o = (c % D) * by; return p.clone().set(p.x + nz * s + nx * o, y + up, p.z - nx * s + nz * o); };
      from[W * D] = -1;
      for (let i = 0; i < queue.length; i++) {
        const c = queue[i], a = at(c), s = Math.floor(c / D), o = c % D;
        let up = 0;
        while (up < dip + 0.3 && this.fits(a.x, a.z, nx, nz, y + up + 0.1)) up += 0.1;
        if (i && up >= dip + 0.25 && this.holds(a.x, a.z, nx, nz, y + up)) {
          const way = [at(c, up)];
          for (let b = c; b >= 0; b = from[b]) way.unshift(at(b));
          // straight on where the way does not turn
          return way.filter((v, k) => k === 0 || k >= way.length - 2 || Math.abs((v.x - way[k - 1].x) - (way[k + 1].x - v.x)) + Math.abs((v.z - way[k - 1].z) - (way[k + 1].z - v.z)) > 0.01);
        }
        // (across a gap no wider than the arms)
        if (!this.holds(a.x, a.z, nx, nz, y) && (reach[c] = (c === W * D ? 0 : reach[from[c]]) + 1) > 2) continue;
        for (const [ds, d] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
          const n = (s + ds) * D + o + d;
          if (s + ds < 0 || s + ds > 2 * W || o + d < 0 || o + d >= D || from[n] !== -2) continue;
          const b = at(n);
          from[n] = this.fits(b.x, b.z, nx, nz, y) && this.fits((a.x + b.x) / 2, (a.z + b.z) / 2, nx, nz, y) ? c : -3;
          if (from[n] === c) queue.push(n);
        }
      }
    }
    return null;
  }

  /**
   * Come to where there is nothing for the hands: in over the ledge to the wall behind it, or back to the last hold.
   * False when neither is possible.
   */
  private regain(): boolean {
    const p = this.pos, { nx, nz, held: h } = this, d = this.front(p.x, p.z, nx, nz, p.y + 0.15, p.y + this.tall() + 0.05, 0.2, 1.4), s = d - STAND;
    if (d < 1.4 && s > 0.02 && this.holds(p.x - nx * s, p.z - nz * s, nx, nz, p.y)) {
      let free = this.fits(p.x - nx * s, p.z - nz * s, nx, nz, p.y);
      for (let q = 0.1; q < s && free; q += 0.1) free = this.fits(p.x - nx * q, p.z - nz * q, nx, nz, p.y);
      if (free) { this.go(p.clone().set(p.x - nx * s, p.y, p.z - nz * s), nx, nz, Math.max(0.2, s / 1.7), 0, 'hold'); return true; }
    }
    const far = Math.hypot(p.x - h.x, p.y - h.y, p.z - h.z);
    if (far > 1.4 || !this.fits(h.x, h.z, h.nx, h.nz, h.y) || !this.holds(h.x, h.z, h.nx, h.nz, h.y)) return false;
    for (let u = 0.1; u < 1; u += 0.1) if (!this.fits(p.x + (h.x - p.x) * u, p.z + (h.z - p.z) * u, nx, nz, p.y + (h.y - p.y) * u)) return false;
    const v = this.vain; v.x = h.x; v.y = h.y; v.z = h.z;
    this.go(p.clone().set(h.x, h.y, h.z), h.nx, h.nz, Math.max(0.2, far / 1.7), 0, 'hold');
    return true;
  }

  /**
   * The way the wall faces that somebody going (dx, dz) walks into, or null: nothing there, too low, a door, or indoors.
   * `off`: asked by somebody climbing rock, who wants to go on from it on to a wall that somebody built on or against it.
   */
  find(dx: number, dz: number, near: number, off = false): Hold | null {
    const w = this.world, p = this.pos;
    // (what is lower than this one jumps on to or over, unless it is the foot of a wall: a plinth, a ledge)
    // (from rock nobody jumps, and lying along it the body meets a wall while the feet are still well away from it: a railing counts, and from further off)
    if (off) near = Math.max(near, LEAN);
    else if (w.ahead(p.x, p.z, dx, dz, 1.4, p.y + 1.22, p.y + 1.65, 0.12) > 1.3 || w.met.door) return null;
    if (w.ahead(p.x, p.z, dx, dz, near + 0.15, p.y + (off ? 0.8 : 0.6), p.y + (off ? 2 : 1.65), 0.12) > near || w.met.door) return null;
    // (a floor or a beam overhead is worth it too: one gets out from under it and up past its edge)
    if (off && w.ceilingAt(p.x, p.z, 0.3, p.y + 0.3) > p.y + 2.3 && ![1.1, 1.35, 1.6, 1.85].some((h) => w.ahead(p.x, p.z, dx, dz, near + 0.3, p.y + h - 0.08, p.y + h + 0.08) < near + 0.3 && w.met.squared)) return null;
    let [nx, nz] = this.facing(p.x, p.z, -dx, -dz, p.y, true);
    if (nx * dx + nz * dz > -0.6) return null;
    for (const l of w.leaves) if (l.level(p.y)) {        // beside a door one means to go through it
      const mx = (l.ax + l.bx) / 2, mz = (l.az + l.bz) / 2;
      if (Math.hypot(p.x - mx, p.z - mz) < Math.hypot(l.ax - l.bx, l.az - l.bz) / 2 + 0.35) return null;
    }
    if (!w.under?.active && !w.outdoors(p.x, p.z, nx, nz, p.y, 3.3)) return null;
    const d = this.front(p.x, p.z, nx, nz, p.y + (off ? 0.8 : 0.5), p.y + (off ? 2 : 1.6), 0.2, off ? near + 0.3 : 1);
    if (d > near + 0.3) return null;
    // (rock goes on rising towards the wall: the hold may be a little higher than the feet)
    for (const up of off ? [0, 0.2, 0.4, 0.6, 0.85, -0.2, -0.4] : [0]) for (const s of [d - STAND, d - STAND - 0.1, d - STAND - 0.25]) {
      const x = p.x - nx * s, z = p.z - nz * s;
      if (this.fits(x, z, nx, nz, p.y + up + 0.1) && this.holds(x, z, nx, nz, p.y + up)) return { x, z, nx, nz, y: p.y + up };
    }
    return null;
  }

  take(h: Hold): void {
    this.on = true; this.nx = h.nx; this.nz = h.nz; this.way = null; this.dir = 0; this.lost = 0; this.slope = 0;
    const p = this.pos;
    const y = h.y ?? p.y;
    this.good = { x: h.x, y: y + 0.1, z: h.z, nx: h.nx, nz: h.nz };
    this.held = { x: h.x, y, z: h.z, nx: h.nx, nz: h.nz };
    this.vain.y = -1e9;
    this.go(p.clone().set(h.x, y, h.z), h.nx, h.nz, 0.16 + Math.max(0, y - p.y, Math.hypot(h.x - p.x, h.z - p.z) - 0.4) * 0.4, 0, 'hold');
  }

  drop(): void { this.on = false; this.way = null; }

  /** Which way the surface faces, felt left and right of the middle at three heights. */
  private facing(x: number, z: number, nx: number, nz: number, y: number, fresh = false): [number, number] {
    const w = this.world, e = fresh ? 0.14 : 0.24, turns: number[] = [];
    let cos = 1, sin = 0, squared = 0;
    for (const h of [0.5, 0.95, 1.45]) {
      const a = w.ahead(x - nz * e, z + nx * e, -nx, -nz, 1, y + h - 0.12, y + h + 0.12), b = w.ahead(x + nz * e, z - nx * e, -nx, -nz, 1, y + h - 0.12, y + h + 0.12);
      if (w.met.squared) { cos = w.met.cos; sin = w.met.sin; squared++; }
      if (a < 1 && b < 1 && Math.abs(a - b) < (fresh ? 0.6 : 0.45)) turns.push(Math.atan2(a - b, 2 * e));
    }
    if (!turns.length) return [nx, nz];
    turns.sort((p, q) => p - q);
    let t = turns[turns.length >> 1];
    if (!fresh && Math.abs(t) < 0.06) t = 0;
    let ax = nx * Math.cos(t) - nz * Math.sin(t), az = nx * Math.sin(t) + nz * Math.cos(t);
    if (squared) {          // most walls stand square to their building: take its own direction when it is as good as that
      for (const [ux, uz] of [[cos, -sin], [-cos, sin], [sin, cos], [-sin, -cos]]) if (ux * ax + uz * az > 0.965) { ax = ux; az = uz; break; }
    }
    return [ax, az];
  }

  private go(to: THREE.Vector3, nx: number, nz: number, time: number, up: number, end: Way['end'], around?: [number, number]): void {
    this.way = { t: 0, time, from: this.pos.clone(), to, up, n0: [this.nx, this.nz], n1: [nx, nz], end, around };
  }

  /** A place to stand just over the edge above: a roof, a balcony behind its railing, the sill of an open window. */
  private landing(): { at: THREE.Vector3; top: number } | null {
    const w = this.world, p = this.pos, { nx, nz } = this, H = this.tall(), rock = !!w.under?.active;
    const reach = rock ? 0.9 : 1.35;
    // straight over the edge, or at a slant when something stands behind it there (a lantern, a post, a plant pot)
    // (near the ground a slant would only lead round the end of a wall and down again)
    const high = !rock && p.y > w.groundAt(p.x + nx * BACK, p.z + nz * BACK, p.y) + 1;
    // (on top of a railing already and still something in the way behind it: also down on to a floor that lies lower)
    const topped = high && this.front(p.x, p.z, nx, nz, p.y + 1.1, p.y + H, 0.12) > STAND + REACH;
    for (const low of topped ? [0.4, 1.7] : [0.4]) for (const side of high ? [0, 0.4, -0.4, 0.8, -0.8, 1.15, -1.15] : [0]) for (let s = STAND + 0.03; s < STAND + reach; s += s < STAND + 0.3 ? 0.07 : 0.12) {
      if (side && s < STAND + 0.3) continue;
      const tx = -nx * s + nz * side, tz = -nz * s - nx * side, x = p.x + tx, z = p.z + tz, f = w.groundAt(x, z, p.y + PULL - 0.1);
      if (f < p.y + 0.12 && !(f > p.y - low && this.front(p.x, p.z, nx, nz, p.y + 0.3, p.y + 0.9) < s)) continue;
      if (f > p.y + PULL + 0.35 || w.blocked(x, z, 0.3, f) || w.ceilingAt(x, z, 0.24, f) < f + 1.72 || !w.roomFor(x, z, 0.24, f + 0.5, f + 1.6)) continue;
      const len = Math.hypot(tx, tz);
      // the lowest height at which the body gets across, half upright
      for (let top = Math.max(f, p.y + 0.1); top < p.y + PULL + 0.36; top += 0.1) {
        let free = true;
        for (let u = -0.05; u < len && free; u += 0.12) free = w.roomFor(p.x + tx / len * u, p.z + tz / len * u, 0.17, Math.max(top + 0.06, u > len - 0.3 ? f + 0.45 : 0), top + 1.5);
        if (free && w.roomFor(p.x + nx * BACK, p.z + nz * BACK, BODY, p.y + 0.12, top + 1.5)) return { at: p.clone().set(x, f, z), top };
        if (!w.roomFor(p.x + nx * BACK, p.z + nz * BACK, BODY, p.y + 0.12, top + H * 0.6)) break;
      }
    }
    return null;
  }

  /** Where the wall ends beside the climber: round the corner to its other side. `sx, sz`: the way they are going. */
  private corner(sx: number, sz: number): boolean {
    const p = this.pos, w = this.world, { nx, nz } = this, d = this.front(p.x, p.z, nx, nz, p.y + 0.5, p.y + 1.6);
    if (d >= 1) return false;
    let edge = 0;
    for (let e = 0; e < 0.5; e += 0.04) if (w.ahead(p.x + sx * e, p.z + sz * e, -nx, -nz, 1, p.y + 0.5, p.y + 1.7) < d + 0.12) edge = e;
    const ex = p.x - nx * d + sx * edge, ez = p.z - nz * d + sz * edge;
    for (const ang of [Math.PI / 2, 1.05, 0.7, 2]) {
      const c = Math.cos(ang), s = Math.sin(ang), mx = nx * c + sx * s, mz = nz * c + sz * s, tx = sx * c - nx * s, tz = sz * c - nz * s;
      for (const b of [0.3, 0.16, 0.05]) {
        const x = ex + mx * STAND + tx * b, z = ez + mz * STAND + tz * b;
        if (!this.fits(x, z, mx, mz, p.y) || !this.holds(x, z, mx, mz, p.y)) continue;
        const l = Math.hypot(nx + mx, nz + mz) || 1, qx = ex + (nx + mx) / l * (STAND + 0.14), qz = ez + (nz + mz) / l * (STAND + 0.14);
        if (!this.fits(qx, qz, (nx + mx) / l, (nz + mz) / l, p.y)) continue;
        this.go(p.clone().set(x, p.y, z), mx, mz, 0.42, 0, 'hold', [ex, ez]);
        return true;
      }
    }
    return false;
  }

  /** From standing on an edge down on to the wall below it, facing (dx, dz) outwards. Null when there is nothing to climb down. */
  below(dx: number, dz: number): { hold: Hold; y: number; top: number } | null {
    const w = this.world, p = this.pos, H = this.tall();
    if (w.under?.active) return null;
    for (let u = 0.25; u < 1.5; u += 0.1) {
      const x = p.x + dx * u, z = p.z + dz * u;
      if (w.groundAt(x, z, p.y + 0.1) > p.y - 2) continue;
      // the lowest height at which something still has to be got over on the way out
      let top = p.y;
      while (top < p.y + 1.35 && !this.free(p.x, p.z, dx, dz, u, top)) top += 0.1;
      if (top >= p.y + 1.35) return null;
      for (const drop of [1.15, 1.4, 1.7]) for (const s of [0, 0.12, 0.25]) {
        const y = p.y - drop, qx = x + dx * s, qz = z + dz * s;
        if (!w.roomFor(qx + dx * BACK, qz + dz * BACK, BODY, y + 0.12, top + H * 0.75) || !this.holds(qx, qz, dx, dz, y)) continue;
        const d = this.front(qx, qz, dx, dz, y + 0.6, y + H * 1.1), k = Math.max(0, Math.min(d, 0.6) - STAND);
        const inn = this.fits(qx - dx * k, qz - dz * k, dx, dz, y) ? k : 0;
        return { hold: { x: qx - dx * inn, z: qz - dz * inn, nx: dx, nz: dz }, y, top };
      }
    }
    return null;
  }
  private free(x: number, z: number, dx: number, dz: number, far: number, top: number): boolean {
    for (let u = 0.1; u <= far; u += 0.12) if (!this.world.roomFor(x + dx * u, z + dz * u, 0.17, top + 0.5 * (u < 0.3 ? 1 : 0) + 0.06, top + 1.3)) return false;
    return true;
  }
  descend(b: { hold: Hold; y: number; top: number }): void {
    this.on = true; this.dir = 0; this.lost = 0; this.slope = 0; this.nx = b.hold.nx; this.nz = b.hold.nz;
    this.held = { x: b.hold.x, y: b.y, z: b.hold.z, nx: this.nx, nz: this.nz }; this.vain.y = -1e9;
    this.go(this.pos.clone().set(b.hold.x, b.y, b.hold.z), b.hold.nx, b.hold.nz, 0.95, Math.max(0, b.top - this.pos.y) + 0.02, 'hold');
  }

  /**
   * One step. Returns 'hold' while climbing, 'stand' when the feet are on something to stand on, 'fall' when there is
   * nothing left to hang on to.
   */
  step(dt: number, k: FacadeKeys): 'hold' | 'stand' | 'fall' {
    const p = this.pos, w = this.world, H = this.tall();
    this.moved = 0;
    if (this.way) return this.follow(dt);
    let { nx, nz } = this;
    this.tried.wait -= dt;
    const y0 = p.y;
    if (!this.fits(p.x, p.z, nx, nz, p.y)) {
      // something has come to where the body is (a door, a wall that bends): out from the wall, or back to where there was room
      const o = SHIFT * dt, g = this.good;
      let out = 0;
      for (let q = 0.05; q < 0.45 && !out; q += 0.05) if (this.fits(p.x + nx * q, p.z + nz * q, nx, nz, p.y)) out = q;
      if (out) { p.x += nx * Math.min(o, out); p.z += nz * Math.min(o, out); return 'hold'; }
      if (Math.hypot(p.x - g.x, p.y - g.y, p.z - g.z) > 1 || !this.fits(g.x, g.z, g.nx, g.nz, g.y)) return 'fall';
      p.set(g.x, g.y, g.z); nx = this.nx = g.nx; nz = this.nz = g.nz;
    } else { const g = this.good; g.x = p.x; g.y = p.y; g.z = p.z; g.nx = nx; g.nz = nz; }
    let shifting = false;

    // ---- sideways: always towards the side of the screen that the key names
    if (Math.abs(k.aside) < 0.2) this.dir = 0;
    else {
      const rx = nz, rz = -nx;                            // the climber's own right
      if (this.dir === 0) this.dir = rx * k.rx + rz * k.rz > -0.25 ? 1 : -1;
      const s = Math.sign(k.aside) * this.dir, sx = rx * s, sz = rz * s, step = ASIDE * Math.min(1, Math.abs(k.aside)) * dt;
      const x = p.x + sx * step, z = p.z + sz * step;
      if (this.fits(x, z, nx, nz, p.y)) {
        if (this.holds(x + sx * 0.05, z + sz * 0.05, nx, nz, p.y)) { p.x = x; p.z = z; this.moved = 1; }
        else if (this.corner(sx, sz)) { this.moved = 1; return 'hold'; }
      } else {
        // something stands out of the wall: a little way out and past it, or it is the next wall of an inner corner
        let out = 0;
        for (let o = 0.05; o < 0.62 && !out; o += 0.05) if (this.fits(x + nx * o, z + nz * o, nx, nz, p.y)) out = o;
        if (out && this.fits(p.x + nx * 0.04, p.z + nz * 0.04, nx, nz, p.y)) { const o = Math.min(out, SHIFT * dt); p.x += nx * o; p.z += nz * o; shifting = true; this.moved = 1; }
        else if (w.ahead(p.x, p.z, sx, sz, 0.7, p.y + 0.8, p.y + 1.6, 0.12) < 0.6) {
          const d = w.ahead(p.x, p.z, sx, sz, 0.7, p.y + 0.5, p.y + 1.6, 0.12);
          for (const back of [0, 0.1, 0.2]) {
            const qx = p.x + sx * (d - STAND) + nx * back, qz = p.z + sz * (d - STAND) + nz * back;
            if (!this.fits(qx, qz, -sx, -sz, p.y) || !this.holds(qx, qz, -sx, -sz, p.y)) continue;
            this.go(p.clone().set(qx, p.y, qz), -sx, -sz, 0.3, 0, 'hold'); this.moved = 1;
            return 'hold';
          }
        }
      }
    }

    // ---- up and down
    if (Math.abs(k.up) > 0.2) {
      const up = Math.sign(k.up), dy = up * k.rate * Math.min(1, Math.abs(k.up)) * dt, y = p.y + dy;
      if (up > 0) {
        const l = this.landing();
        if (l) { this.go(l.at, nx, nz, 0.55 + 0.3 * Math.hypot(l.at.x - p.x, l.at.z - p.z), Math.max(0, l.top - Math.max(p.y, l.at.y)) + 0.03, 'stand'); this.moved = 1; return 'hold'; }
      } else {
        const g = w.groundAt(p.x + nx * 0.1, p.z + nz * 0.1, p.y);
        if (y <= g + 0.02) { p.y = g; return 'stand'; }
      }
      // under the eaves the way down starts with going back in to the wall
      const gap = this.front(p.x, p.z, nx, nz, p.y + 0.15, p.y + H + 0.05, 0.2, OUT + 1) - STAND;
      const inn = Math.min(gap, SHIFT * dt);
      if (up < 0 && gap > 0.12 && gap < OUT + 0.5 && this.fits(p.x - nx * inn, p.z - nz * inn, nx, nz, p.y) && this.fits(p.x - nx * Math.min(gap, 0.3), p.z - nz * Math.min(gap, 0.3), nx, nz, p.y - 0.12)) {
        p.x -= nx * inn; p.z -= nz * inn; shifting = true; this.moved = 1;
      } else if (this.fits(p.x, p.z, nx, nz, y)) {
        if (this.holds(p.x, p.z, nx, nz, y) || (up > 0 && this.bridges(p.x, p.z, nx, nz, y)) || (up < 0 && this.holds(p.x, p.z, nx, nz, y - 0.5))) { p.y = y; this.moved = up; }
        else if (up > 0 && this.past()) { this.moved = 1; return 'hold'; }
      } else if (up > 0 && this.past()) { this.moved = 1; return 'hold'; }
      else if (up < 0) {
        // out past a sill or a ledge below
        let out = 0;
        for (let o = 0.05; o < 1 && !out; o += 0.05) {
          if (!this.fits(p.x + nx * o, p.z + nz * o, nx, nz, p.y)) break;
          if (this.fits(p.x + nx * o, p.z + nz * o, nx, nz, y + 0.02 * up)) out = o;
        }
        if (out) { const o = Math.min(out, SHIFT * dt); p.x += nx * o; p.z += nz * o; shifting = true; this.moved = 1; }
      }
    }

    // ---- back in to the wall, and turned to face it
    if (this.moved && !shifting) {
      const [ax, az] = this.facing(p.x, p.z, nx, nz, p.y), b = 1 - Math.exp(-dt * 9);
      const mx = nx + (ax - nx) * b, mz = nz + (az - nz) * b, l = Math.hypot(mx, mz) || 1;
      if (this.fits(p.x, p.z, mx / l, mz / l, p.y)) { nx = this.nx = mx / l; nz = this.nz = mz / l; }
      const gap = this.front(p.x, p.z, nx, nz, p.y + 0.15, p.y + H + 0.05, 0.2, OUT + 1) - STAND, ahead = k.up > 0.2 ? 0.15 : k.up < -0.2 ? -0.15 : 0;
      if (gap < -0.005) { const o = Math.min(-gap, SHIFT * dt); if (this.fits(p.x + nx * o, p.z + nz * o, nx, nz, p.y) && this.holds(p.x + nx * o, p.z + nz * o, nx, nz, p.y)) { p.x += nx * o; p.z += nz * o; } }
      else if (gap > 0.01 && gap < OUT + 0.5) {
        const o = Math.min(gap, SHIFT * dt);
        if (this.fits(p.x - nx * o, p.z - nz * o, nx, nz, p.y) && this.fits(p.x - nx * o, p.z - nz * o, nx, nz, p.y + ahead)) { p.x -= nx * o; p.z -= nz * o; }
      }
    }

    // ---- lying against a wall that leans back
    const low = this.front(p.x, p.z, nx, nz, p.y + 0.1, p.y + 0.5, 0.1, 2), high = this.front(p.x, p.z, nx, nz, p.y + H * 0.85, p.y + H * 1.05, 0.1, 2.6);
    const mid = this.front(p.x, p.z, nx, nz, p.y + H * 0.45, p.y + H * 0.6, 0.1, 2);
    const lean = low < 1 && high < 2.6 && high > low + 0.06 && Math.abs(mid - (low + high) / 2) < 0.12 + (high - low) * 0.15 ? Math.atan2(high - low, H * 0.7) : 0;
    this.slope += (Math.min(1, lean) - this.slope) * (1 - Math.exp(-dt * 8));

    const held = this.holds(p.x, p.z, nx, nz, p.y);
    if (held) { const g = this.held; g.x = p.x; g.y = p.y; g.z = p.z; g.nx = nx; g.nz = nz; }
    this.lost = held || this.front(p.x, p.z, nx, nz, p.y + 0.1, p.y + 1, 0.12) < STAND + REACH || (this.moved > 0 && this.bridges(p.x, p.z, nx, nz, p.y)) ? 0 : this.lost + dt;
    if (this.lost > 0.12 && this.regain()) { this.lost = 0; this.moved = 1; return 'hold'; }
    if (this.lost > 0.35) return 'fall';
    if (p.y < y0 - 1e-6 && w.floorAt(p.x + nx * 0.1, p.z + nz * 0.1, p.y) > p.y - 0.02) { p.y = w.floorAt(p.x + nx * 0.1, p.z + nz * 0.1, p.y); return 'stand'; }
    return 'hold';
  }

  private follow(dt: number): 'hold' | 'stand' {
    const g = this.way!, p = this.pos;
    g.t = Math.min(1, g.t + dt / g.time);
    const s = (a: number, b: number) => { const t = Math.min(1, Math.max(0, (g.t - a) / (b - a))); return t * t * (3 - 2 * t); };
    const turn = s(0, 1);
    this.nx = g.n0[0] + (g.n1[0] - g.n0[0]) * turn; this.nz = g.n0[1] + (g.n1[1] - g.n0[1]) * turn;
    const l = Math.hypot(this.nx, this.nz) || 1; this.nx /= l; this.nz /= l;
    if (!g.past && (g.end === 'stand' || g.to.y < g.from.y - 0.5)) {
      // over an edge: first up past it, then across, then down on to the feet; the other way round going down
      const back = g.end !== 'stand', peak = Math.max(g.from.y, g.to.y) + g.up;
      const rise = back ? s(0, 0.25) : s(0, 0.55), cross = back ? s(0.15, 0.6) : s(0.4, 0.92), fall = back ? s(0.5, 1) : s(0.75, 1);
      p.set(g.from.x + (g.to.x - g.from.x) * cross, g.from.y + (peak - g.from.y) * rise + (g.to.y - peak) * fall, g.from.z + (g.to.z - g.from.z) * cross);
    } else if (g.past) {
      // along the corners of the way, rounded off by the easing
      const q = g.past, l = q.slice(1).map((v, i) => v.distanceTo(q[i])), sum = l.reduce((a, b) => a + b, 0) || 1;
      let d = (g.t * 0.6 + turn * 0.4) * sum, i = 0;
      while (i < l.length - 1 && d > l[i]) d -= l[i++];
      p.lerpVectors(q[i], q[i + 1], l[i] > 0 ? Math.min(1, d / l[i]) : 1);
    } else if (g.around) {
      const [ex, ez] = g.around, r0 = Math.hypot(g.from.x - ex, g.from.z - ez), r1 = Math.hypot(g.to.x - ex, g.to.z - ez);
      const a0 = Math.atan2(g.from.z - ez, g.from.x - ex), a1 = Math.atan2(g.to.z - ez, g.to.x - ex), d = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0));
      const a = a0 + d * turn, r = r0 + (r1 - r0) * turn + Math.sin(Math.PI * turn) * 0.06;
      p.set(ex + Math.cos(a) * r, g.from.y, ez + Math.sin(a) * r);
    } else p.lerpVectors(g.from, g.to, turn);
    this.moved = 1;
    if (g.t < 1) return 'hold';
    this.way = null;
    return g.end;
  }
}
