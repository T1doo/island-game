import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import type { Offer } from '../game/Interact';
import type { ZipSpot } from '../game/play/Zipline';
import type { Player } from '../player/Player';
import type { Dressing, PlaceOptions } from './Dressing';
import type { LampSpot } from './LampGlow';
import type { Route } from './Route';
import { Timber, TimberKit, V, type RGB } from './Timber';
import type { World } from './World';

interface Item { asset: string; x: number; z: number; yaw: number; o: PlaceOptions }
interface Seat { x: number; y: number; z: number; yaw: number; text: string; lie?: boolean; r?: number }
/** A handrail or a kerb: a walker is kept on the side that (nx, nz) points to. */
interface Rail { ax: number; az: number; ya: number; bx: number; bz: number; yb: number; nx: number; nz: number }
/** A plank road hung on the cliff: the middle of the boards every metre and a half. */
interface Walk { pts: THREE.Vector3[]; half: number }
/** A landing: a level deck (axis-aligned), its sea edge at z0 and its rock edge at z1. */
interface Landing { x0: number; x1: number; z0: number; z1: number; y: number; west?: boolean; east?: boolean }

/** One line of holds up the cliff. `path` follows the rock from the foot to the top. */
export interface ClimbLine {
  id: string; name: string; grade: string; color: number; hue: RGB; x: number;
  path: THREE.Vector3[];
  /** where a climber starts, where the bell hangs, and where one stands afterwards */
  foot: THREE.Vector3; bell: THREE.Vector3; stand: THREE.Vector3;
  /** metres of climbing */
  height: number;
  /** it ends beside a landing instead of on the rim */
  deck: boolean;
}
export interface NorthSpots {
  lines: ClimbLine[];
  zip: ZipSpot;
  /** the tub of chalk in the climbers' shelter, and the way one looks at it */
  chalk: { x: number; y: number; z: number; yaw: number };
  /** `belly`: how far the middle of the cables hangs out from the straight line between the stations; the cords end where a hand pulls the bell */
  lift: { low: THREE.Vector3; high: THREE.Vector3; lowStep: THREE.Vector3; highStep: THREE.Vector3; lowCord: THREE.Vector3; highCord: THREE.Vector3; belly: number };
}

/** The sea is to the north: outwards from the rock is -z everywhere on this coast. */
const OUT = V(0, 0, -1), ACROSS = V(1, 0, 0), UP = V(0, 1, 0);
const LIFT = 2.5, LIFTS = 8, BAY = 2.4, SX = 4.6, SW = BAY * 3;      // the scaffold: storey height, storeys, bay, west edge, width
const STAPLE = 0.31, NET_ROWS = 34;       // between two iron rungs, and how many ropes run across the climbing net
const HALF = 0.72, REACH = 4.6;           // half the width of a road, and the longest board from its middle to the rock
const FLAGS: RGB[] = [[0.78, 0.13, 0.09], [0.95, 0.6, 0.1], [0.92, 0.9, 0.82], [0.08, 0.46, 0.52], [0.16, 0.32, 0.66]];
const LAMP: [number, number, number] = [1, 0.62, 0.3];

/**
 * The climbing cliff on the north coast. From the narrow beach under the wall: a bamboo scaffold of eight storeys, a
 * plank road hung on the rock, ladders of iron rungs from one landing to the next, and at the top a look-out with the
 * way back to the summit trail. Beside it lines of coloured holds for those who climb the rock itself, a basket lift
 * and a zip line along the coast. Everything is fitted to the rock in the constructor, before the plants are set out.
 */
export class NorthFace {
  readonly lamps: LampSpot[] = [];
  readonly spots: NorthSpots;
  private items: Item[] = [];
  private seats: Seat[] = [];
  private rails: Rail[] = [];
  private walks: Walk[] = [];
  private landings: Landing[] = [];
  private rungs: { x: number; y0: number; y1: number }[] = [];
  private storeys: { y: number; z0: number; z1: number; ladder: number }[] = [];
  private signs: { text: string; sub?: string; p: THREE.Vector3; yaw: number; w: number; h: number; color: string; bg?: string; tilt?: number }[] = [];
  private tents: THREE.Vector3[] = [];
  private lanterns: THREE.Vector3[] = [];
  private net!: { x0: number; x1: number; y: number; z: number };
  /** its plank roads as lines, for the map */
  get ways(): number[][][] { return this.walks.map((w) => w.pts.map((p) => [p.x, p.y, p.z])); }
  private jetty!: { x: number; z: number; y: number };

  constructor(private world: World, private route: Route) {
    this.scaffold();
    const top = this.storeys[LIFTS];
    // landings first: a road's ends are drawn to the landings it joins, and a ladder steps off onto the one above it
    this.landing(-39.4, -33.4, 30.4, { west: true, east: true });
    this.landing(-37.1, -32.6, 40.2, { east: true });
    this.landing(0.6, 6.6, 47, { west: true });
    this.landing(0.2, 4.8, 56.6, { west: true });
    this.landing(-13.6, -8.8, 59.6, { east: true });
    // from the head of the scaffold round the buttress to the camp in the western gully, and on to the tent
    this.walk(SX - 0.1, top.y, -33.2, 30.4);
    this.walk(-39.6, 30.4, -49, 31.2);
    this.climb(-37.9, 30.4, 40.2);
    // back east, higher up; then the third road and the last rungs to the rim
    this.walk(-32.4, 40.2, 0.4, 47);
    this.climb(5.5, 47, 56.6);
    this.walk(0.0, 56.6, -8.6, 59.6);
    const rim = this.rimAt(-12.4);
    this.climb(-12.4, 59.6, rim.y, rim);
    this.closeCorners();
    this.cliffCamp();
    this.netLedge();
    const zip = this.zipLine(), lift = this.lift();
    const s = this.shelter();
    this.spots = { lines: this.lines(), zip, lift, chalk: { x: s.x - 1.72, y: s.floor + 0.74, z: s.z - 0.62, yaw: -Math.PI / 2 } };
    for (const l of this.landings) this.floor(l);
    this.beachCamp();
    this.rim();
  }

  // ------------------------------------------------------------------ reading the rock
  /** Where the rock reaches height y above x, coming in from the sea. */
  private face(x: number, y: number): number {
    const w = this.world;
    let z = -396, a = w.terrainAt(x, z);
    for (; z < -290; z += 0.5) {
      const b = w.terrainAt(x, z + 0.5);
      if (b >= y) return z + 0.5 * Math.max(0, y - a) / Math.max(1e-3, b - a);
      a = b;
    }
    return z;
  }
  /** The most seaward the rock comes at height y within `r` metres of x. */
  private brow(x: number, y: number, r: number): number {
    let z = Infinity;
    for (let d = -r; d <= r + 1e-3; d += 0.3) z = Math.min(z, this.face(x + d, y));
    return z;
  }
  /** How far it is from a point on a road to the rock, going level along (dx, dz). */
  private toRock(x: number, y: number, z: number, dx: number, dz: number): number {
    let d = 0;
    for (let i = 0; i < 3; i++) d = Math.min(REACH, Math.max(0, (this.face(x + dx * d, y) - z) / dz));
    return d;
  }
  /** The first spot above the wall where one can stand. */
  private rimAt(x: number): THREE.Vector3 {
    let z = this.face(x, 45);
    while (z < -300 && this.world.terrainSteepAt(x, z) < 0.8) z += 0.25;
    return V(x, this.world.terrainAt(x, z), z);
  }
  private normal(x: number, z: number, out: THREE.Vector3): THREE.Vector3 { return this.world.terrainNormalAt(x, z, out); }
  private put(asset: string, x: number, z: number, yaw = 0, o: PlaceOptions = {}, clear = 1.2): void {
    this.items.push({ asset, x, z, yaw, o });
    if (clear > 0) this.world.keepClear(x, z, clear);
  }
  private lantern(p: THREE.Vector3, r = 4): void { this.lanterns.push(p); this.lamps.push({ x: p.x, y: p.y - 0.16, z: p.z, r, color: LAMP, halo: 0.75 }); }

  // ------------------------------------------------------------------ the parts one walks on
  private scaffold(): void {
    const w = this.world, x0 = SX, x1 = SX + SW;
    let base = 0;
    const zf = this.brow((x0 + x1) / 2, 2.2, SW / 2);
    base = w.terrainAt((x0 + x1) / 2, zf - 2.6);
    const S = this.storeys;
    for (let k = 0; k <= LIFTS; k++) {
      const y = base + LIFT * k, z1 = k ? this.brow((x0 + x1) / 2, y, SW / 2 + 0.2) - 0.1 : zf;
      S.push({ y, z0: z1 - 1.75, z1, ladder: k % 2 ? x0 + 0.95 : x1 - 0.95 });
    }
    // every storey steps back from the one below, far enough for the ladder to stand in the open
    for (let k = LIFTS - 1; k >= 0; k--) S[k].z0 = Math.min(S[k].z0, S[k + 1].z0 - 0.95);
    for (let k = 0; k <= LIFTS; k++) {
      const s = S[k];
      if (k) {
        let back = s.z1;                                             // the floor runs on until it meets the rock, wherever that is
        for (let x = x0 - 0.2; x <= x1 + 0.2; x += 0.2) back = Math.max(back, this.face(x, s.y) + 0.3);
        w.platforms.push({ minX: x0 - 0.15, maxX: x1 + 0.15, minZ: s.z0, maxZ: back, y: s.y });
        const below = S[k - 1];
        this.rail(x0 - 0.1, s.z0 + 0.06, s.y, x1 + 0.1, s.z0 + 0.06, s.y, 0, 1);
        this.rail(x1 + 0.1, s.z0, s.y, x1 + 0.1, back, s.y, -1, 0);
        if (k < LIFTS) this.rail(x0 - 0.1, s.z0, s.y, x0 - 0.1, back, s.y, 1, 0);
      }
      if (k < LIFTS) {
        const up = S[k + 1], fz = up.z0 - 0.5, fy = k ? s.y : w.terrainAt(s.ladder, fz);
        const l = this.route.addLadder(V(s.ladder, fy, fz), V(s.ladder, up.y, up.z0 - 0.04), V(s.ladder, up.y + 0.02, up.z0 + 0.6));
        this.route.setRungs(l, 0.22, 0.3, 0.8, 0.9);                         // (as `Timber.ladder` draws them)
      }
      w.keepClear((x0 + x1) / 2, s.z1 - 1, SW / 2 + 1);
    }
    for (const k of [1, 3, 5, 7, 8]) this.lantern(V(k % 2 ? x1 - 0.1 : x0 + 0.2, S[k].y + 2.05, S[k].z0 + 0.1), 3.6);
  }

  private rail(ax: number, az: number, ya: number, bx: number, bz: number, yb: number, nx: number, nz: number): void {
    this.rails.push({ ax, az, ya, bx, bz, yb, nx, nz });
  }

  /** A plank road along the rock from (xa, ya) to (xb, yb). */
  private walk(xa: number, ya: number, xb: number, yb: number): void {
    const n = Math.max(2, Math.round(Math.abs(xb - xa) / 1.5)), w = this.world;
    const need: number[] = [];
    for (let i = 0; i <= n; i++) { const t = i / n; need.push(this.brow(xa + (xb - xa) * t, ya + (yb - ya) * t + 0.05, 1.05) - 0.1 - HALF); }
    // the ends come in on the landing they join, clear of its rock edge and of its rail
    const join = (i: number, x: number, y: number) => {
      const l = this.landings.find((q) => Math.abs(q.y - y) < 0.3 && Math.min(Math.abs(q.x0 - x), Math.abs(q.x1 - x)) < 0.6);
      if (l) { need[i] = Math.min(need[i], l.z1 - HALF - 0.1); l.z0 = Math.min(l.z0, need[i] - HALF - 0.35); }
    };
    join(0, xa, ya); join(n, xb, yb);
    // smooth the line without ever cutting into the rock
    let z = need.slice();
    for (let pass = 0; pass < 14; pass++) z = z.map((v, i) => Math.min(need[i], (z[Math.max(0, i - 1)] + 2 * v + z[Math.min(n, i + 1)]) / 4));
    const pts = z.map((v, i) => V(xa + (xb - xa) * i / n, ya + (yb - ya) * i / n, v));
    this.walks.push({ pts, half: HALF });
    // at a bend, and at a slanting end, the way to the rock fans out: one more piece of floor across every joint
    pts.forEach((p, i) => {
      const o = this.seaward(pts, i), d = this.toRock(p.x, p.y, p.z, -o.x, -o.z) + 0.25;
      w.addDeck(p.x, p.z, p.y, p.x - o.x * d, p.z - o.z * d, p.y, 0.8, undefined, undefined, 0, 0);
    });
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[i + 1], l = Math.hypot(q.x - p.x, q.z - p.z), dx = (q.x - p.x) / l, dz = (q.z - p.z) / l;
      const s = dx > 0 ? 1 : -1, ox = dz * s, oz = -dx * s;       // towards the sea
      // the boards run on to the rock, so that one can walk right up to it and take hold
      let more = 0;
      for (let k = 0; k <= 6; k++) more = Math.max(more, this.toRock(p.x + (q.x - p.x) * k / 6, p.y + (q.y - p.y) * k / 6, p.z + (q.z - p.z) * k / 6, -ox, -oz) - HALF + 0.25);
      w.addDeck(p.x, p.z, p.y, q.x, q.z, q.y, HALF + 0.08 + more / 2, undefined, () => s * more / 2, 0.45, 0.45);
      this.rail(p.x + ox * HALF, p.z + oz * HALF, p.y, q.x + ox * HALF, q.z + oz * HALF, q.y, -ox, -oz);
      w.keepClear(p.x, p.z + 0.6, 2);
      if (i % 6 === 3) this.lantern(V(p.x + ox * (HALF - 0.04), p.y + 1.62, p.z + oz * (HALF - 0.04)), 3.2);
    }
  }

  /** Level and square to a road at one of its points, towards the sea. The ends are square to what they join. */
  private seaward(pts: THREE.Vector3[], i: number): THREE.Vector3 {
    if (i <= 0 || i >= pts.length - 1) return V(0, 0, -1);
    const a = pts[i - 1], b = pts[i + 1], d = V(b.x - a.x, 0, b.z - a.z).normalize();
    if (d.x < 0) d.negate();
    return V(d.z, 0, -d.x);
  }

  private landing(x0: number, x1: number, y: number, open: { west?: boolean; east?: boolean }): Landing {
    let z1 = Infinity;
    for (let x = x0 - 0.2; x <= x1 + 0.2; x += 0.3) z1 = Math.min(z1, this.face(x, y + 0.05));
    z1 -= 0.1;
    const l: Landing = { x0, x1, z0: z1 - 2.3, z1, y, ...open }, w = this.world;
    this.landings.push(l);
    w.keepClear((x0 + x1) / 2, z1 - 0.6, (x1 - x0) / 2 + 1.4);
    return l;
  }

  /** The ground and the rails of a landing, once the roads have settled how wide it is. */
  private floor(l: Landing): void {
    this.world.platforms.push({ minX: l.x0 - 0.25, maxX: l.x1 + 0.25, minZ: l.z0, maxZ: l.z1 + 1.8, y: l.y });
    const net = this.net && Math.abs(this.net.y - l.y) < 0.01;
    if (!net) this.rail(l.x0, l.z0 + 0.05, l.y, l.x1, l.z0 + 0.05, l.y, 0, 1);     // the sea side of the net ledge is open: the lying net begins there
    if (!l.west) this.rail(l.x0, l.z0, l.y, l.x0, l.z1, l.y, 1, 0);
    if (!l.east) this.rail(l.x1, l.z0, l.y, l.x1, l.z1, l.y, -1, 0);
  }

  /** Where a road narrower than the landing arrives, the rest of that side gets a rail of its own. */
  private closeCorners(): void {
    const side = (x: number, y: number, z0: number, nx: number): void => {
      let end: THREE.Vector3 | null = null;
      for (const w of this.walks) for (const p of [w.pts[0], w.pts[w.pts.length - 1]]) if (Math.abs(p.x - x) < 0.6 && Math.abs(p.y - y) < 0.4) end = p;
      if (!end) return;
      const a = end.z - HALF - 0.04;
      if (a - z0 > 0.15) { this.rail(x, z0, y, x, a, y, nx, 0); this.corners.push({ x, y, a: z0, b: a }); }
    };
    for (const l of this.landings) { if (l.west) side(l.x0, l.y, l.z0, 1); if (l.east) side(l.x1, l.y, l.z0, -1); }
    const top = this.storeys[LIFTS];
    side(SX - 0.1, top.y, top.z0, 1);
  }
  private corners: { x: number; y: number; a: number; b: number }[] = [];

  /** Iron rungs let into the rock from y0 to y1; the climber steps off onto whatever deck is at the top, or at `rim`. */
  private climb(x: number, y0: number, y1: number, rim?: THREE.Vector3): void {
    this.rungs.push({ x, y0, y1 });
    const z = (h: number) => this.brow(x, h, 0.35) - 0.14;
    const foot = V(x, y0, z(y0)), head = V(x, y1, z(y1));
    let exit: THREE.Vector3;
    if (rim) exit = V(rim.x, rim.y + 0.05, rim.z + 0.5);
    else {
      const l = this.landings.find((q) => Math.abs(q.y - y1) < 0.1) ?? null, side = l ? (Math.abs(l.x0 - x) < Math.abs(l.x1 - x) ? l.x0 + 0.5 : l.x1 - 0.5) : x + 0.9;
      exit = V(side, y1 + 0.03, l ? l.z1 - 0.9 : z(y1) - 0.5);
    }
    const l = this.route.addLadder(foot, head, exit, -Math.PI / 2);
    l.trunkAt = (h, out) => { out.set(x, y0 + h, z(y0 + h)); return 0; };
    l.rungs = { first: 0.3, step: STAPLE, last: 0.3 + Math.floor((y1 - y0 + 0.6) / STAPLE - 1e-6) * STAPLE, wide: 0.24 };
    l.foot.z -= 0.75;                                              // taken hold of from the boards in front of it
    l.speed = 2.6;
    this.world.keepClear(x, (foot.z + head.z) / 2, 2.4);
  }

  // ------------------------------------------------------------------ places to stop at
  /** Tents hung on the wall at the end of the first road, and a bench on its landing. */
  private cliffCamp(): void {
    const w1 = this.walks[1].pts, w = this.world;
    for (const i of [2, w1.length - 1]) {
      const p = w1[i], z = this.brow(p.x - (i === 2 ? 0 : 2.6), p.y + 1.2, 1.2);
      const t = i === 2 ? V(p.x, p.y + 0.02, p.z) : V(p.x - 1.9, p.y, Math.min(p.z, z - 1.0));
      if (i !== 2) {
        this.tents.push(t);
        this.put('portaledge', t.x, t.z, Math.PI, { y: t.y, far: 420 }, 0);
        w.platforms.push({ minX: t.x - 1.3, maxX: t.x + 1.95, minZ: t.z - 0.8, maxZ: t.z + 0.9, y: t.y + 0.04 });
        this.seats.push({ x: t.x, y: t.y + 0.12, z: t.z, yaw: -Math.PI / 2, text: '钻进悬崖帐篷躺下', lie: true, r: 2.1 });
        for (const [ax, az, bx, bz, nx, nz] of [[-1.3, -0.72, 1.3, -0.72, 0, 1], [-1.2, -0.8, -1.2, 0.9, 1, 0], [-1.3, 0.8, 1.2, 0.8, 0, -1]] as number[][]) this.rail(t.x + ax, t.z + az, t.y, t.x + bx, t.z + bz, t.y, nx, nz);
        // between the tent and the rock the road ends at a rail
        const ex = p.x - 0.03, ez = this.face(ex, p.y) + 0.2;
        this.rail(ex, t.z + 0.9, p.y, ex, ez, p.y, 1, 0); this.corners.push({ x: ex, y: p.y, a: t.z + 0.9, b: ez });
      }
    }
    for (const [n, dx] of [[0, 4.1], [2, 2.7], [3, 1.3]] as [number, number][]) {
      const l = this.landings[n];
      this.bench(l.x0 + dx, l.y, l.z1 - 0.45, Math.PI);
    }
    const a = this.landings[0], b = this.landings[2];
    this.put('crateStack', a.x1 - 0.7, a.z1 - 0.55, 0.4, { y: a.y, far: 160 }, 0);
    this.put('barrelTable', b.x0 + 1.0, b.z1 - 0.7, 0.3, { y: b.y, far: 160 }, 0);
    this.lantern(V(a.x1 - 0.2, a.y + 2.0, a.z0 + 0.12)); this.lantern(V(b.x1 - 0.2, b.y + 2.0, b.z0 + 0.12));
    this.lantern(V(this.landings[1].x0 + 0.2, this.landings[1].y + 2, this.landings[1].z0 + 0.12));
    this.lantern(V(this.landings[4].x0 + 0.2, this.landings[4].y + 2, this.landings[4].z0 + 0.12));
  }

  private bench(x: number, y: number, z: number, yaw: number): void {
    this.put('bench', x, z, yaw, { y, far: 200 }, 0);
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (const e of [-0.42, 0.42]) this.seats.push({ x: x + c * e, y: y + 0.46, z: z - s * e, yaw, text: '坐下看海' });
  }

  /** A climbing net from the beach to a ledge, and a second net stretched out from the ledge to lie in over the drop. */
  private netLedge(): void {
    const x0 = 50.5, x1 = 56.5, y = 14.2;
    const l = this.landing(x0, x1, y, {});
    this.net = { x0: x0 + 0.6, x1: x1 - 0.6, y, z: l.z0 };
    this.world.platforms.push({ minX: x0 + 0.6, maxX: x1 - 0.6, minZ: l.z0 - 2.8, maxZ: l.z0 + 0.1, y: y - 0.25 });
    const N = this.net;
    this.rail(N.x0 + 0.1, l.z0 - 2.7, y - 0.25, N.x1 - 0.1, l.z0 - 2.7, y - 0.25, 0, 1);
    this.rail(N.x0 + 0.05, l.z0 - 2.8, y - 0.25, N.x0 + 0.05, l.z0, y - 0.25, 1, 0);
    this.rail(N.x1 - 0.05, l.z0 - 2.8, y - 0.25, N.x1 - 0.05, l.z0, y - 0.25, -1, 0);
    for (const dx of [-1.2, 1.2]) this.seats.push({ x: (x0 + x1) / 2 + dx, y: y - 0.3, z: l.z0 - 1.35, yaw: Math.PI, text: '躺在绳网上', lie: true, r: 1.1 });
    this.lantern(V(x0 + 0.15, y + 2, l.z0 + 0.12)); this.lantern(V(x1 - 0.15, y + 2, l.z0 + 0.12));
    // the climbing net is a ladder three people wide: the left, middle and right strand
    for (const dx of [-1.4, 0, 1.4]) {
      const x = (x0 + x1) / 2 + dx, zf = this.brow(x, 1.6, 0.4) - 0.5, foot = V(x, this.world.terrainAt(x, zf), zf);
      const head = V(x, y, l.z0 - 0.05), lad = this.route.addLadder(foot, head, V(x, y + 0.03, l.z0 + 0.75), -Math.PI / 2);
      lad.speed = 2.4;
      // drawn by `drawNet`: a rope across every so often, and a belly towards the rock
      const line = lad.trunkAt, rise = head.y - foot.y;
      lad.trunkAt = (h, out) => { const r = line(h, out); out.z += 0.22 * Math.sin(Math.PI * THREE.MathUtils.clamp(h / rise, 0, 1)); return r; };
      lad.rungs = { first: rise / NET_ROWS, step: rise / NET_ROWS, last: rise, wide: 0.27 };
      this.world.keepClear(x, foot.z, 1.6);
    }
  }

  // ------------------------------------------------------------------ rides
  private zipLine(): NorthSpots['zip'] {
    const w = this.world, x = -25, rim = this.rimAt(x), y = rim.y + 0.25;
    const z0 = this.face(x, y - 4.2) - 0.4;                          // the deck reaches out over the drop
    this.gate = { x, y, z0, z1: rim.z + 0.9 };
    w.platforms.push({ minX: x - 1.7, maxX: x + 1.7, minZ: z0, maxZ: rim.z + 0.9, y });
    this.rail(x - 1.65, z0, y, x - 1.65, rim.z, y, 1, 0); this.rail(x + 1.65, z0, y, x + 1.65, rim.z, y, -1, 0);
    this.rail(x - 1.7, z0 + 0.1, y, x + 1.7, z0 + 0.1, y, 0, 1);
    for (let z = z0; z < rim.z + 3; z += 1.5) w.keepClear(x, z, 2.4);
    this.lantern(V(x + 1.6, y + 2.5, z0 + 0.2), 4);
    // the landing stage stands in the shallows off the western beach
    const jx = -206, jy = 1.0;
    let jz = -352;
    while (jz > -380 && w.terrainAt(jx, jz) > -0.35) jz -= 0.5;
    this.jetty = { x: jx, z: jz, y: jy };
    w.platforms.push({ minX: jx - 3, maxX: jx + 3, minZ: jz - 1.7, maxZ: jz + 1.7, y: jy });
    let bz = jz;
    while (bz < -330 && w.terrainAt(jx, bz) < jy - 0.1) bz += 0.4;
    w.addDeck(jx, jz + 1.6, jy, jx, bz, w.terrainAt(jx, bz) + 0.05, 0.8);
    for (const [ax, az, bx, bz2, nx, nz] of [[-3, -1.6, 3, -1.6, 0, 1], [-2.95, -1.7, -2.95, 1.7, 1, 0]] as number[][]) this.rail(jx + ax, jz + az, jy, jx + bx, jz + bz2, jy, nx, nz);
    w.keepClear(jx, bz, 2.5);
    this.lantern(V(jx - 2.8, jy + 2.3, jz - 1.5), 4);
    this.zipShore = bz;
    const a = V(x - 0.9, y + 3.05, z0 + 1.2), b = V(jx - 1.6, jy + 3.0, jz);
    // no tree may stand in the way of the rider
    for (let t = 0.02; t < 1; t += 0.012) {
      const px = a.x + (b.x - a.x) * t, pz = a.z + (b.z - a.z) * t, py = a.y + (b.y - a.y) * t;
      if (py - w.terrainAt(px, pz) < 24) w.keepClear(px, pz, 4.2);
    }
    return { ax: a.x, ay: a.y, az: a.z, bx: b.x, by: b.y, bz: b.z, board: { x: x - 0.7, y, z: z0 + 1.2 } };
  }
  private gate = { x: 0, y: 0, z0: 0, z1: 0 };
  private zipShore = 0;

  private lift(): NorthSpots['lift'] {
    const w = this.world, x = 27, rim = this.rimAt(x), y = rim.y + 0.15, z0 = this.face(x, y - 4.6) - 0.3;
    w.platforms.push({ minX: x - 1.9, maxX: x + 1.9, minZ: z0 + 1.9, maxZ: rim.z + 0.9, y });
    this.rail(x - 1.85, z0 + 1.9, y, x - 1.85, rim.z, y, 1, 0); this.rail(x + 1.85, z0 + 1.9, y, x + 1.85, rim.z, y, -1, 0);
    for (let z = z0; z < rim.z + 3; z += 1.5) w.keepClear(x, z, 2.6);
    const lz = this.brow(x, 1.7, 2) - 2.4, ly = w.terrainAt(x, lz) + 0.35;
    w.platforms.push({ minX: x - 1.9, maxX: x + 1.9, minZ: lz - 0.2, maxZ: lz + 1.9, y: ly });
    w.platforms.push({ minX: x - 0.9, maxX: x + 0.9, minZ: lz + 1.9, maxZ: lz + 2.4, y: ly - 0.18 });
    w.keepClear(x, lz, 3.4);
    this.lantern(V(x + 1.8, y + 2.6, z0 + 2.1), 4); this.lantern(V(x + 1.8, ly + 2.5, lz + 1.7), 5);
    const low = V(x, ly, lz - 1.1), high = V(x, y, z0 + 1.0);
    let belly = 0.5;                                               // more if the rock comes closer than that to the basket
    for (let t = 0.05; t < 0.97; t += 0.025) {
      const py = low.y + (high.y - low.y) * t, pz = low.z + (high.z - low.z) * t, need = pz + 1.25 - Math.min(this.brow(x, py - 0.2, 1), this.brow(x, py + 1.2, 1));
      if (need > 0) belly = Math.max(belly, need / (4 * t * (1 - t)));
    }
    return { low, high, lowStep: V(x, ly, lz + 0.6), highStep: V(x, y, z0 + 2.8), lowCord: V(x + 0.8, ly + 1.36, lz - 0.05), highCord: V(x + 0.8, y + 1.36, z0 + 2.0), belly };
  }

  // ------------------------------------------------------------------ the lines of holds
  /** Level ground beside the top of a line, where one can walk to the bell without going back over the edge. */
  private bellSpot(stand: THREE.Vector3): THREE.Vector3 {
    const w = this.world;
    for (const [dx, dz] of [[2.3, 0.3], [-2.3, 0.6], [2, 1.8], [-2, 1.8], [1, 2.6], [-1, 2.6]]) {
      let ok = true;
      for (const t of [0.4, 0.7, 1, 1.25]) { const x = stand.x + dx * t, z = stand.z + dz * t; if (Math.abs(w.terrainAt(x, z) - stand.y) > 0.8 || w.terrainSteepAt(x, z) < 0.7) ok = false; }
      if (ok) return V(stand.x + dx, w.terrainAt(stand.x + dx, stand.z + dz), stand.z + dz);
    }
    return V(stand.x, w.terrainAt(stand.x, stand.z + 2.6), stand.z + 2.6);
  }

  private lines(): ClimbLine[] {
    const make = (id: string, name: string, grade: string, color: number, hue: RGB, x: number, top: number | null, wobble: number): ClimbLine => {
      const path: THREE.Vector3[] = [], y0 = 1.5;
      const rim = top === null ? this.rimAt(x) : null, y1 = rim ? rim.y : top!;
      for (let y = y0; y < y1; y += 0.5) { const px = x + Math.sin((y - y0) * 0.24) * wobble * Math.min(1, (y1 - y) / 5); path.push(V(px, y, this.face(px, y))); }
      const p0 = path[0], fz = p0.z - 0.9, foot = V(p0.x, this.world.terrainAt(p0.x, fz), fz);
      let stand: THREE.Vector3, bell: THREE.Vector3;
      if (rim) { stand = V(x, this.world.terrainAt(x, rim.z + 0.7), rim.z + 0.7); bell = this.bellSpot(stand); }
      else { const l = this.landing(x + 0.6, x + 4.4, y1, {}); stand = V(x + 1.35, y1, l.z1 - 0.9); bell = V(x + 3.6, y1, l.z1 - 0.45); this.lantern(V(x + 4.25, y1 + 2, l.z0 + 0.12)); }
      this.world.keepClear(foot.x, foot.z, 1.8);
      for (let i = 0; i < path.length; i += 4) this.world.keepClear(path[i].x, path[i].z, 1.8);
      return { id, name, grade, color, hue, x, path, foot, bell, stand, height: y1 - foot.y, deck: !rim };
    };
    return [
      make('turtle', '海龟线', '入门 5a', 0x35b36a, [0.08, 0.52, 0.2], 17.2, 16.5, 0.6),
      make('dolphin', '海豚线', '进阶 5c', 0x2f86e0, [0.05, 0.28, 0.75], 36.5, 34, 1.7),
      make('eagle', '海鹰线', '登顶 6b', 0xf2683a, [0.88, 0.2, 0.05], 32, null, 2.0),          // beside the cliff cabin, whose floors hang over x 39 to 55
    ];
  }

  // ------------------------------------------------------------------ the beach under the wall, and the rim above it
  /** Where the climbers' shelter 攀岩小栈 stands (measures from tools/blender/wood_climb.py). */
  private shelter(): { x: number; z: number; floor: number } {
    const x = -31.5, z = this.brow(x, 2.0, 1.5) - 2.4;
    return { x, z, floor: this.world.terrainAt(x, z) + 0.42 };
  }

  private beachCamp(): void {
    const w = this.world, z = (x: number, d: number) => this.brow(x, 2.0, 1.5) - d;
    // the gear shelter, open to the sea
    const { x: hx, z: hz, floor: hy } = this.shelter();
    this.put('climbShelter', hx, hz, Math.PI, { solid: 'mesh', far: 460 }, 4.2);
        for (const x of [-1.0, 0.1]) this.seats.push({ x: hx + x, y: hy + 0.46, z: hz + 0.72, yaw: Math.PI, text: '在攀岩小栈里坐下' });
    this.lamps.push({ x: hx, y: hy + 1.96, z: hz - 0.35, r: 6, color: LAMP, halo: 0.75, floor: hy });
    this.route.trail.side.carving.add({ text: '攀岩小栈', x: hx, y: hy + 2.1, z: hz - 1.986, yaw: Math.PI });
    this.put('crateStack', hx + 3.9, hz + 0.7, 0.3, { solid: 'tall' }, 1.2);
    this.put('ropeCoils', hx - 3.6, hz + 0.3, 0.7, { solid: 'low' }, 1);
    this.put('tikiTorch', -3.2, z(-3.2, 2.6), 0, { solid: 'post', far: 220 }, 0.6);
    this.put('tikiTorch', 13.6, z(13.6, 3.6), 0, { solid: 'post', far: 220 }, 0.6);
    for (const x of [-3.2, 13.6]) this.lamps.push({ x, y: w.terrainAt(x, z(x, x < 0 ? 2.6 : 3.6)) + 1.85, z: z(x, x < 0 ? 2.6 : 3.6), r: 5, color: LAMP, halo: 0.6 });
    // the board with the three lines on it
    const bx = -0.6, bz = z(bx, 2.7);
    this.put('climbBoard', bx, bz, Math.PI, { solid: 'post', far: 260 }, 2);
    this.board = V(bx, w.terrainAt(bx, bz), bz);
    this.put('winchDrum', 13.4, z(13.4, 1.6), Math.PI / 2, { solid: 'low', far: 260 }, 1.4);
    // boulders to warm up on, with mats under them
    for (const [x, d, yaw, a, s] of [[64.5, 3.0, 0.6, 'boulderA', 1], [71.5, 3.3, 2.1, 'boulderB', 1.1]] as [number, number, number, string, number][]) {
      this.put(a, x, z(x, d), yaw, { solid: 'low', sink: 0.25, scale: s, far: 420 }, 3);
    }
    this.put('crashPad', 67.8, z(67.8, 3.2), 0.3, { solid: 'low', tint: 0xd9534a, far: 200 }, 1);
    this.put('crashPad', 64.0, z(64, 5.2), 1.4, { solid: 'low', tint: 0x2f8fa3, far: 200 }, 1);
    this.put('crashPad', 16.4, z(16.4, 1.9), 0.1, { solid: 'low', tint: 0x35b36a, far: 200 }, 1);
    this.put('crashPad', 36.2, z(36.2, 1.9), -0.15, { solid: 'low', tint: 0x2f86e0, far: 200 }, 1);
    this.put('crashPad', 43.6, z(43.6, 1.9), 0.12, { solid: 'low', tint: 0xf2683a, far: 200 }, 1);
  }
  private board = V();

  private rim(): void {
    const w = this.world, at = (x: number, z: number) => w.terrainAt(x, z);
    this.signs.push({ text: '北崖攀岩场', sub: '下到海滩 · 滑索 · 吊篮', p: V(-15.5, at(-15.5, -341) + 1.95, -341), yaw: Math.PI * 0, w: 1.5, h: 0.62, color: '#f6ecd4' });
    this.put('noticeBoard', -15.5, -341, 0, { solid: 'post', far: 220 }, 1.4);
    const r = this.rimAt(-5);
    this.put('spyglass', -5, r.z + 1.2, Math.PI, { solid: 'post' }, 0.8);
    for (const [x, d] of [[-7.6, 1.6], [-2.4, 1.6]]) { const q = this.rimAt(x); this.put('bench', x, q.z + d, Math.PI, { solid: 'low' }, 1.3); for (const e of [-0.42, 0.42]) this.seats.push({ x: x + e, y: at(x, q.z + d) + 0.46, z: q.z + d, yaw: Math.PI, text: '坐在崖边看海' }); }
    // a lit path over to the summit trail at the stone heads
    let p = V(-14, 0, -338), end = this.route.plan.stations[0];
    for (const s of this.route.plan.stations) if (Math.hypot(s.x + 26, s.z + 306) < Math.hypot(end.x + 26, end.z + 306)) end = s;
    const n = 5;
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = p.x + (end.x - p.x) * t, z = p.z + (end.z - p.z) * t;
      if (i < n) this.put(i % 2 ? 'trailPost' : 'lampPost', x + (i % 2 ? 1.3 : -1.3), z, i % 2 ? 0 : Math.PI / 2, i % 2 ? { tint: 0x35b36a, solid: 'post', far: 160 } : { solid: 'post', far: 320 }, 0.8);
      if (i < n && i % 2 === 0) this.lamps.push({ x: x - 0.7, y: at(x - 1.3, z) + 2.55, z, r: 7, color: LAMP });
      w.keepClear(x, z, 1.8);
      const m = (i + 0.5) / n;
      if (i < n) w.keepClear(p.x + (end.x - p.x) * m, p.z + (end.z - p.z) * m, 1.8);
    }
  }

  // ------------------------------------------------------------------ building it
  build(assets: GameAssets, dressing: Dressing): void {
    const kit = new TimberKit(assets);
    for (const i of this.items) if (dressing.has(i.asset)) dressing.place(i.asset, i.x, i.z, i.yaw, i.o);
    // the title of the map board, and the names of the three lines under the sample holds
    const b = this.board, face = (text: string, dx: number, y: number, w: number, h: number, color: string) => dressing.label(text, b.x - dx, b.y + y, b.z - 0.115, Math.PI, w, h, { color });
    face('北崖攀岩场', 0, 2.09, 1.3, 0.13, '#fbf3df');
    this.spots.lines.forEach((l, i) => face(l.name, -0.42 + i * 0.7, 0.72, 0.42, 0.12, '#fbf3df'));
    for (const s of this.signs) dressing.label(s.text, s.p.x, s.p.y, s.p.z, s.yaw, s.w, s.h, { color: s.color, bg: s.bg, sub: s.sub, tilt: s.tilt });
    this.drawScaffold(kit, dressing);
    this.walks.forEach((q, i) => this.drawWalk(q, i, kit, dressing));
    this.landings.forEach((l, i) => this.drawLanding(l, i, kit, dressing));
    const t = new Timber(29);
    for (const c of this.corners) {
      for (const z of [c.a + 0.04, c.b - 0.04]) t.pole(V(c.x, c.y - 0.25, z), V(c.x, c.y + 1.12, z), 0.04);
      for (const h of [1.02, 0.56]) t.pole(V(c.x, c.y + h, c.a - 0.05), V(c.x, c.y + h, c.b + 0.05), h > 0.8 ? 0.034 : 0.026);
    }
    t.finish(kit, dressing, 460);
    this.drawRungs(kit, dressing);
    this.drawNet(kit, dressing);
    this.drawStations(kit, dressing);
    this.drawLines(dressing);
    for (const p of this.lanterns) if (dressing.has('stormLantern')) dressing.place('stormLantern', p.x, p.z, p.x, { y: p.y, far: 260 });
  }

  /** Bolted holds up every line, a quickdraw each few metres, a name plate at the foot. */
  private drawLines(dressing: Dressing): void {
    if (!dressing.has('holdJug')) return;
    const N = V();
    for (const l of this.spots.lines) {
      const t = new Timber(Math.round(l.x)), kinds = l.id === 'turtle' ? ['holdJug', 'holdJug', 'holdSloper', 'holdVolume'] : l.id === 'dolphin' ? ['holdJug', 'holdPinch', 'holdSloper', 'holdCrimp', 'holdVolume'] : ['holdCrimp', 'holdPinch', 'holdJug', 'holdCrimp', 'holdSloper', 'holdVolume'];
      const put = (asset: string, x: number, y: number, o: PlaceOptions) => {
        const z = this.face(x, y); this.normal(x, z, N);
        dressing.place(asset, x, z, Math.atan2(N.x, N.z), { y, pitch: -Math.asin(THREE.MathUtils.clamp(N.y, -1, 1)), far: 240, ...o });
      };
      l.path.forEach((p, i) => {
        const s = i % 2 ? 1 : -1, x = p.x + s * (0.2 + t.rnd() * 0.24), y = p.y + (t.rnd() - 0.5) * 0.16;
        if (y > l.stand.y - 0.25) return;
        const kind = kinds[Math.floor(t.rnd() * kinds.length)];
        put(kind, x, y, { tint: l.color, scale: 0.92 + t.rnd() * 0.3 });
        if (i % 6 === 4) put('quickdraw', p.x + 0.02, p.y + 0.2, { far: 90 });
      });
      const a = l.path[0], y = l.foot.y + 2.5, x = a.x - 1.35, z = this.brow(x, y, 0.6) - 0.1;
      const css = `#${l.color.toString(16).padStart(6, '0')}`;
      dressing.label(l.name, x, y, z, Math.PI, 1.15, 0.5, { color: '#ffffff', bg: css, sub: `${l.grade} · ${Math.round(l.height)} 米` });
    }
  }

  private drawScaffold(kit: TimberKit, dressing: Dressing): void {
    const t = new Timber(3), w = this.world, S = this.storeys, x0 = SX, cols = [0, 1, 2, 3].map((i) => x0 + i * BAY);
    for (let k = 1; k <= LIFTS; k++) {
      const s = S[k], y = s.y - 0.09, z0 = s.z0 + 0.12, z1 = s.z1, prev = S[k - 1];
      // standards: a row under the sea edge of every deck, and one close to the rock
      for (const x of cols) {
        const gx = x + (t.rnd() - 0.5) * 0.05, g = w.terrainAt(gx, z0) - 0.3;
        t.pole(V(gx, g, z0), V(x, s.y + 1.18, z0), 0.058);
        if (k % 2) t.pole(V(x, w.terrainAt(x, z1 - 0.35) - 0.3, z1 - 0.35), V(x, s.y + 0.1, z1 - 0.35), 0.05, true);
        // transom from the row into a hole in the rock
        t.pole(V(x + 0.06, y, z0 - 0.22), V(x + 0.06, y, this.face(x, y) + 0.3), 0.05);
        t.lash(V(x + 0.02, y, z0), UP, 0.085, 0.14); t.lash(V(x, s.y + 1.02, z0), UP, 0.078, 0.1);
        t.iron(V(x + 0.06, y + 0.02, this.face(x, y) - 0.12), V(x + 0.06, y + 0.02, this.face(x, y) + 0.05), 0.075);
      }
      // ledgers along the front and the back
      t.pole(V(x0 - 0.35, y - 0.1, z0 - 0.06), V(x0 + SW + 0.35, y - 0.1, z0 - 0.06), 0.05);
      t.pole(V(x0 - 0.35, y - 0.1, z1 - 0.3), V(x0 + SW + 0.35, y - 0.1, z1 - 0.3), 0.045, true);
      // braces across the bay beside the ladder, turn about
      const lo = V(cols[k % 2 ? 0 : 2], prev.y + 0.15, S[k].z0 + 0.04), hi = V(cols[k % 2 ? 1 : 3], s.y - 0.15, S[k].z0 + 0.04);
      if (k % 2) t.pole(lo, hi, 0.038, true); else t.pole(V(hi.x, lo.y, lo.z), V(lo.x, hi.y, hi.z), 0.038, true);
      // boards: two lengths, lapped over the middle transoms
      const depth = z1 - s.z0, n = Math.round(depth / 0.235);
      for (let i = 0; i < n; i++) {
        const z = s.z0 + (i + 0.5) * depth / n, cut = x0 + BAY * (i % 2 ? 1 : 2) + 0.05, j = () => (t.rnd() - 0.5) * 0.16;
        t.board(V(x0 - 0.2 + j(), s.y - 0.022, z), V(cut - 0.006, s.y - 0.022, z), depth / n - 0.014, 0.042);
        t.board(V(cut + 0.006, s.y - 0.022, z), V(x0 + SW + 0.2 + j(), s.y - 0.022, z), depth / n - 0.014, 0.042);
      }
      // short pieces fitted between the last board and the rock
      for (let x = x0 - 0.2, w0 = 0; x < x0 + SW + 0.15; x += w0) {
        w0 = Math.min(0.2 + t.rnd() * 0.12, x0 + SW + 0.2 - x);
        const end = Math.min(this.face(x, s.y), this.face(x + w0 / 2, s.y), this.face(x + w0, s.y)) + 0.03;
        if (end - z1 > 0.03) t.board(V(x + w0 / 2, s.y - 0.026, z1 + 0.004), V(x + w0 / 2, s.y - 0.026, end), w0 - 0.012, 0.042);
      }
      // rails with a gap where the ladder comes up, and toe boards
      const gap = prev.ladder;
      for (const [a, b] of [[x0 - 0.2, gap - 0.5], [gap + 0.5, x0 + SW + 0.2]]) if (b - a > 0.3) {
        for (const h of [1.02, 0.55]) t.pole(V(a, s.y + h, z0 - 0.075), V(b, s.y + h, z0 - 0.075), h > 0.8 ? 0.04 : 0.03);
        t.board(V(a, s.y + 0.09, z0 + 0.02), V(b, s.y + 0.09, z0 + 0.02), 0.15, 0.022, OUT);
      }
      for (const g of [gap - 0.5, gap + 0.5]) if (g > x0 && g < x0 + SW) t.pole(V(g, s.y - 0.2, z0 - 0.02), V(g, s.y + 1.1, z0 - 0.02), 0.038);
      for (const x of k < LIFTS ? [x0 - 0.12, x0 + SW + 0.12] : [x0 + SW + 0.12]) for (const h of [1.02, 0.55]) t.pole(V(x, s.y + h, z0 - 0.15), V(x, s.y + h, this.face(x, s.y + h) + 0.1), 0.034);
    }
    for (let k = 0; k < LIFTS; k++) {
      const s = S[k], up = S[k + 1], fz = up.z0 - 0.5;
      t.ladder(V(s.ladder, k ? s.y : w.terrainAt(s.ladder, fz), fz), V(s.ladder, up.y, up.z0 - 0.04), ACROSS, 0.95);
    }
    // sun sails, flags down to the beach, and a rope and bucket on a jib at the sixth storey
    const stripe = (a: RGB, b: RGB) => (u: number): RGB => (Math.floor(u * 8) % 2 ? a : b);
    const sail = (k: number, xa: number, xb: number, a: RGB, b: RGB) => {
      const s = S[k], y = s.y + 2.12;
      for (const x of [xa, xb]) t.pole(V(x, s.y + 0.9, s.z0 + 0.12), V(x, y + 0.08, s.z0 + 0.12), 0.036);
      t.sheet(V(xa - 0.1, y, s.z0 - 0.35), V(xb + 0.1, y, s.z0 - 0.35), V(xa - 0.1, y + 0.32, this.face(xa, y + 0.32) - 0.05), V(xb + 0.1, y + 0.32, this.face(xb, y + 0.32) - 0.05), stripe(a, b), 0.12, 0.12, 8, 5);
    };
    sail(2, x0 + 2.4, x0 + 4.8, [0.8, 0.26, 0.05], [0.93, 0.86, 0.72]);
    sail(6, x0 + 0.1, x0 + 2.5, [0.04, 0.4, 0.46], [0.93, 0.88, 0.76]);
    t.bunting(V(x0 - 0.2, S[8].y + 1.1, S[8].z0), V(-3.2, w.terrainAt(-3.2, -379) + 2.2, -379), 1.6, FLAGS);
    t.bunting(V(x0 + SW + 0.2, S[8].y + 1.1, S[8].z0), V(13.6, w.terrainAt(13.6, -376) + 2.2, -376), 1.4, FLAGS);
    const j = S[6], jx = x0 + SW + 0.1;
    t.pole(V(jx, j.y - 0.4, j.z0 + 0.35), V(jx, j.y + 2.3, j.z0 + 0.35), 0.06); t.pole(V(jx, j.y + 2.1, j.z0 + 1.3), V(jx, j.y + 2.15, j.z0 - 1.9), 0.05);
    t.pole(V(jx, j.y + 1.0, j.z0 + 0.35), V(jx, j.y + 2.1, j.z0 - 0.8), 0.035, true);
    const drop = V(jx, w.terrainAt(jx, j.z0 - 1.8) + 1.0, j.z0 - 1.8);
    t.rope(V(jx, j.y + 2.1, j.z0 - 1.8), drop, 0, 0.014);
    if (dressing.has('climbBucket')) dressing.place('climbBucket', drop.x, drop.z, 0.4, { y: drop.y, far: 220 });
    t.finish(kit, dressing, 700);
  }

  private drawWalk(q: Walk, index: number, kit: TimberKit, dressing: Dressing): void {
    const t = new Timber(11 + index), chain = new Timber(21 + index), P = q.pts, H = q.half;
    const side = (i: number) => this.seaward(P, i);
    let last: THREE.Vector3 | null = null;
    for (let i = 0; i < P.length; i++) {
      const p = P[i], out = side(i), edge = p.clone().addScaledVector(out, H - 0.03);
      if (i < P.length - 1) {
        const n = P[i + 1], next = side(i + 1), len = p.distanceTo(n), dir = n.clone().sub(p).divideScalar(len), count = Math.round(len / 0.222);
        // the boards turn with the road like the treads of a winding stair, each cut to the rock
        const lay = (t: number) => {
          const c = p.clone().lerp(n, t), o = out.clone().lerp(next, t).normalize(); c.y -= 0.024;
          return { sea: c.clone().addScaledVector(o, H + 0.04), rock: c.clone().addScaledVector(o, -Math.max(H + 0.02, this.toRock(c.x, c.y, c.z, -o.x, -o.z) + 0.02)), o };
        };
        for (let k = 0; k < count; k++) {
          const { sea, rock, o } = lay((k + 0.5) / count), a = lay(k / count), b = lay((k + 1) / count), up = V().crossVectors(dir, o);
          const w = V().addVectors(b.sea, b.rock).sub(a.sea).sub(a.rock).multiplyScalar(0.5).dot(dir) * Math.abs(o.x * dir.z - o.z * dir.x) / Math.hypot(dir.x, dir.z);
          t.board(sea.addScaledVector(o, (t.rnd() - 0.5) * 0.14), rock, w - 0.014, 0.046, up.y < 0 ? up.negate() : up);
        }
        const wide = Math.min(this.toRock(p.x, p.y, p.z, -out.x, -out.z), this.toRock(n.x, n.y, n.z, -side(i + 1).x, -side(i + 1).z));
        for (const o of wide > H + 0.5 ? [H - 0.16, -H + 0.2, 0.15 - wide] : [H - 0.16, -H + 0.2]) t.log(p.clone().addScaledVector(out, o).add(V(0, -0.13, 0)), n.clone().addScaledVector(side(i + 1), o).add(V(0, -0.13, 0)), 0.06);
      }
      // a beam let into the rock, propped from below, and a post on its end
      const inner = V(p.x - out.x * (H + 0.1), p.y - 0.22, 0); inner.z = this.face(inner.x, inner.y) + 0.35;
      t.log(edge.clone().addScaledVector(out, 0.16).setY(p.y - 0.22), inner, 0.075);
      const foot = V(p.x - out.x * 0.2, p.y - 1.75, 0); foot.z = this.face(foot.x, foot.y) + 0.12;
      t.pole(edge.clone().setY(p.y - 0.26), foot, 0.05, true);
      t.iron(foot.clone().add(V(0, 0, -0.16)), foot, 0.08);
      const top = edge.clone().setY(p.y + 1.12);
      t.pole(edge.clone().setY(p.y - 0.42), top, 0.044);
      t.lash(edge.clone().setY(p.y - 0.18), UP, 0.066, 0.12);
      if (last) for (const h of [0, -0.45]) t.rope(last.clone().add(V(0, h - 0.06, 0)), top.clone().add(V(0, h - 0.06, 0)), 0.05, h ? 0.013 : 0.02);
      last = top;
      // a chain along the rock to hold on to
      if (i % 2 === 0 && i + 2 < P.length) {
        const a = V(p.x, p.y + 1.15, this.face(p.x, p.y + 1.15) - 0.1), n = P[i + 2], b = V(n.x, n.y + 1.15, this.face(n.x, n.y + 1.15) - 0.1);
        chain.iron(a, a.clone().add(V(0, 0, 0.2)), 0.02); chain.rope(a, b, 0.16, 0.014, [0.09, 0.09, 0.1]);
      }
      if (i % 6 === 3) {              // lantern bracket on a taller post
        const l = edge.clone();
        t.pole(l.clone().setY(p.y + 1.0), l.clone().setY(p.y + 1.85), 0.036);
      }
    }
    t.finish(kit, dressing, 560);
    chain.finish(kit, dressing, 560, false);                       // the chain hangs close to the rock and stops nobody
  }

  private drawLanding(l: Landing, index: number, kit: TimberKit, dressing: Dressing): void {
    const t = new Timber(31 + index), n = Math.max(2, Math.round((l.x1 - l.x0) / 1.6)), depth = l.z1 - l.z0, wide = l.x1 - l.x0 + 0.24, rows = Math.round(wide / 0.23);
    // every board is cut to the rock behind it, so no gap opens where the wall steps back
    for (let i = 0; i < rows; i++) {
      const x = l.x0 - 0.12 + (i + 0.5) * wide / rows, w = wide / rows - 0.013;
      const back = Math.min(this.face(x - w / 2, l.y), this.face(x, l.y), this.face(x + w / 2, l.y), l.z1 + 1.7);
      t.board(V(x, l.y - 0.024, l.z0 - 0.06 - t.rnd() * 0.08), V(x, l.y - 0.024, back - 0.02), w, 0.046);
    }
    for (const z of [l.z0 + 0.3, l.z0 + depth / 2, l.z1 - 0.15]) t.log(V(l.x0 - 0.2, l.y - 0.11, z), V(l.x1 + 0.2, l.y - 0.11, z), 0.055);
    const netSide = this.net && Math.abs(this.net.y - l.y) < 0.01;
    let last: THREE.Vector3 | null = null;
    for (let i = 0; i <= n; i++) {
      const x = l.x0 + 0.08 + (l.x1 - l.x0 - 0.16) * i / n;
      t.log(V(x, l.y - 0.24, l.z0 - 0.18), V(x, l.y - 0.24, this.face(x, l.y - 0.24) + 0.4), 0.085);
      const foot = V(x, l.y - 3.2, this.face(x, l.y - 3.2) + 0.15);
      t.pole(V(x, l.y - 0.2, l.z0 + 0.12), foot, 0.065, true);
      t.iron(foot.clone().add(V(0, 0, -0.18)), foot, 0.1);
      const top = V(x, l.y + 1.12, l.z0 + 0.06);
      const corner = i === 0 || i === n;
      if (!netSide || corner) {
        t.pole(V(x, l.y - 0.4, l.z0 + 0.06), corner ? top.clone().setY(l.y + 2.12) : top, 0.05);
        t.lash(V(x, l.y - 0.12, l.z0 + 0.06), UP, 0.075, 0.13);
        if (last && !netSide) for (const h of [0, -0.42]) t.pole(last.clone().add(V(0, h - 0.08, -0.05)), top.clone().add(V(0, h - 0.08, -0.05)), h ? 0.028 : 0.036);
        last = top;
      }
    }
    for (const [x, open] of [[l.x0 + 0.05, l.west], [l.x1 - 0.05, l.east]] as [number, boolean][]) {
      if (open) continue;
      for (const h of [1.04, 0.6]) t.pole(V(x, l.y + h, l.z0), V(x, l.y + h, l.z1 + 0.3), h > 0.8 ? 0.036 : 0.028);
    }
    if (index === 0 || index === 2) {       // a tarpaulin over the two resting places
      const y = l.y + 2.1, a: RGB = index ? [0.8, 0.26, 0.05] : [0.05, 0.36, 0.44], xa = l.x0 + 0.1, xb = l.x1 - 0.1;
      t.sheet(V(xa, y, l.z0 - 0.3), V(xb, y, l.z0 - 0.3), V(xa, y + 0.55, this.face(xa, y + 0.55) - 0.06), V(xb, y + 0.55, this.face(xb, y + 0.55) - 0.06), (u) => (Math.floor(u * 10) % 2 ? a : [0.92, 0.87, 0.74]), 0.16, 0.12, 10, 6);
      t.bunting(V(xa, l.y + 2.1, l.z0 + 0.05), V(xb, l.y + 2.1, l.z0 + 0.05), 0.25, FLAGS);
    }
    t.finish(kit, dressing, 560);
  }

  /** Iron staples up the bare rock, with a safety cable beside them. */
  private drawRungs(kit: TimberKit, dressing: Dressing): void {
    this.rungs.forEach((r, n) => {
      const t = new Timber(51 + n), at = (y: number, dx = 0) => V(r.x + dx, y, this.brow(r.x, y, 0.35) - 0.12);
      for (let y = r.y0 + 0.3; y < r.y1 + 0.9; y += STAPLE) {
        const a = at(y, -0.24), b = at(y, 0.24);
        t.plain.pole(a, b, 0.02, 0.02, 7, [0.42, 0.1, 0.06]);
        for (const p of [a, b]) t.plain.pole(p, V(p.x, p.y - 0.02, this.face(p.x, p.y) + 0.1), 0.018, 0.018, 6, [0.42, 0.1, 0.06]);
      }
      let last: THREE.Vector3 | null = null;
      for (let y = r.y0 + 1; y < r.y1 + 0.6; y += 2.2) {
        const p = V(r.x + 0.55, y, this.face(r.x + 0.55, y) - 0.09);
        t.iron(p, p.clone().add(V(0, 0, 0.2)), 0.022);
        if (last) t.rope(last, p, 0.05, 0.012, [0.2, 0.2, 0.22]);
        last = p;
      }
      t.finish(kit, dressing, 460, false);
    });
  }

  private drawNet(kit: TimberKit, dressing: Dressing): void {
    const t = new Timber(71), N = this.net, w = this.world;
    // the climbing net: ropes up and down and across, tied at every crossing, held off the rock by its own tension
    const xs = 13, ladder = (u: number, v: number) => {
      const x = N.x0 - 0.1 + (N.x1 - N.x0 + 0.2) * u, zf = this.brow(x, 1.6, 0.4) - 0.5, yf = w.terrainAt(x, zf);
      const p = V(x, yf + (N.y - yf) * v, zf + (N.z - 0.05 - zf) * v); p.z += 0.22 * Math.sin(Math.PI * v); return p;
    };
    const rows = NET_ROWS;
    for (let i = 0; i <= xs; i++) for (let j = 0; j < rows; j += 2) t.rope(ladder(i / xs, j / rows), ladder(i / xs, Math.min(1, (j + 2) / rows)), 0, i % 13 === 0 ? 0.03 : 0.016);
    for (let j = 0; j <= rows; j++) for (let i = 0; i < xs; i++) t.rope(ladder(i / xs, j / rows), ladder((i + 1) / xs, j / rows), 0.015, 0.015);
    for (let i = 0; i <= xs; i++) for (let j = 0; j <= rows; j++) { const p = ladder(i / xs, j / rows); t.plain.pole(p.clone().add(V(0, -0.03, 0)), p.clone().add(V(0, 0.03, 0)), 0.03, 0.03, 5, [0.36, 0.26, 0.13]); }
    // the net to lie in: a frame of poles carried by stays, sagging in the middle
    const y = N.y - 0.05, z0 = N.z - 2.8, lie = (u: number, v: number) => V(N.x0 + (N.x1 - N.x0) * u, y - 0.42 * 16 * u * (1 - u) * v * (1 - v) * 0.6, N.z + (z0 - N.z) * v);
    for (const x of [N.x0, (N.x0 + N.x1) / 2, N.x1]) {
      t.pole(V(x, y, N.z + 0.3), V(x, y, z0 - 0.15), 0.06);
      const foot = V(x, y - 4.6, this.face(x, y - 4.6) + 0.15);
      t.pole(V(x, y - 0.05, z0 + 0.4), foot, 0.06, true);
      t.lash(V(x, y, z0), V(1, 0, 0), 0.085, 0.14);
    }
    t.pole(V(N.x0 - 0.2, y + 0.06, z0), V(N.x1 + 0.2, y + 0.06, z0), 0.06);
    for (let i = 0; i <= 22; i++) for (let j = 0; j < 8; j++) t.rope(lie(i / 22, j / 8), lie(i / 22, (j + 1) / 8), 0, 0.011);
    for (let j = 0; j <= 14; j++) for (let i = 0; i < 12; i++) t.rope(lie(i / 12, j / 14), lie((i + 1) / 12, j / 14), 0, 0.011);
    t.finish(kit, dressing, 460);
  }

  /** The zip line's launching deck and landing stage, and the two stations of the basket lift. */
  private drawStations(kit: TimberKit, dressing: Dressing): void {
    const w = this.world, { zip, lift } = this.spots;
    const deck = (t: Timber, x: number, hw: number, z0: number, z1: number, y: number) => {
      const n = Math.round((z1 - z0) / 0.23);
      for (let i = 0; i < n; i++) t.board(V(x - hw - t.rnd() * 0.08, y - 0.024, z0 + (i + 0.5) * (z1 - z0) / n), V(x + hw + t.rnd() * 0.08, y - 0.024, z0 + (i + 0.5) * (z1 - z0) / n), (z1 - z0) / n - 0.013, 0.046);
      for (const s of [-1, 0, 1]) t.log(V(x + s * (hw - 0.15), y - 0.15, z0 - 0.12), V(x + s * (hw - 0.15), y - 0.15, z1), 0.085);
    };
    {
      const t = new Timber(81), { x, y, z0, z1 } = this.gate, rim = this.rimAt(x);
      deck(t, x, 1.7, z0, z1, y);
      for (const s of [-1, 1]) {
        const px = x + s * 1.55, foot = V(px, y - 5.2, this.face(px, y - 5.2) + 0.15);
        t.log(V(px, y - 0.2, z0 + 0.3), foot, 0.1); t.log(V(px, y - 0.2, z0 + 1.8), V(px, y - 5.0, this.face(px, y - 5.0) + 0.1), 0.08);
      }
      // the gate the cable starts from looks along the coast; its open side is the western edge of the deck
      const gx = zip.ax, za = z0 + 0.12, zb = z0 + 2.28;
      for (const z of [za, zb]) {
        t.log(V(gx, y - 0.6, z), V(gx, y + 3.6, z), 0.105);
        t.log(V(gx + 1.5, y - 0.1, z), V(gx + 0.05, y + 2.6, z), 0.07);
        const an = V(x + 6.5, 0, rim.z + (z === za ? 1.2 : 4.5)); an.y = w.terrainAt(an.x, an.z);
        t.rope(V(gx, y + 3.3, z), an, 0, 0.022, [0.2, 0.2, 0.22]); t.log(an.clone().add(V(0.1, -0.4, 0)), an.clone().add(V(-0.1, 0.45, 0)), 0.07);
      }
      t.log(V(gx, y + 3.42, z0 - 0.3), V(gx, y + 3.42, zb + 0.4), 0.1); t.log(V(gx, y + 3.08, z0 - 0.1), V(gx, y + 3.08, zb + 0.2), 0.075);
      t.iron(V(gx - 0.16, zip.ay, zip.az), V(gx + 0.16, zip.ay, zip.az), 0.06);
      t.bunting(V(gx - 0.08, y + 3.35, za), V(gx - 0.08, y + 3.35, zb), 0.28, FLAGS);
      t.log(V(x - 1.72, y + 0.03, z0 + 0.2), V(x - 1.72, y + 0.03, z0 + 2.3), 0.05);
      const rails = (a: THREE.Vector3, b: THREE.Vector3) => { for (const h of [1.04, 0.56]) t.pole(a.clone().setY(y + h), b.clone().setY(y + h), h > 0.8 ? 0.04 : 0.03); };
      rails(V(x + 1.63, 0, z0), V(x + 1.63, 0, z1 - 0.4)); rails(V(x - 1.63, 0, z0 + 2.3), V(x - 1.63, 0, z1 - 0.4)); rails(V(gx, 0, z0 + 0.05), V(x + 1.7, 0, z0 + 0.05));
      for (const [px, pz, h] of [[x + 1.6, z0 + 0.1, 2.55], [x + 1.6, z1 - 0.5, 1.15], [x - 1.6, z1 - 0.5, 1.15], [x - 1.6, z0 + 2.35, 1.15], [x + 0.4, z0 + 0.08, 1.12]]) t.pole(V(px, y - 0.35, pz), V(px, y + h, pz), 0.05);
      dressing.label('北崖滑索', gx + 0.13, y + 3.42, z0 + 1.2, Math.PI / 2, 1.7, 0.5, { color: '#f6ecd4', bg: '#7a4a2a' });
      t.finish(kit, dressing, 700);
    }
    {
      const t = new Timber(83), j = this.jetty, x = j.x, z = j.z;
      for (let i = 0; i < 26; i++) t.board(V(x - 3 + (i + 0.5) * 6 / 26, j.y - 0.024, z - 1.75 - t.rnd() * 0.08), V(x - 3 + (i + 0.5) * 6 / 26, j.y - 0.024, z + 1.75 + t.rnd() * 0.08), 0.218, 0.046);
      for (const pz of [-1.4, 0, 1.4]) t.log(V(x - 3.1, j.y - 0.14, z + pz), V(x + 3.1, j.y - 0.14, z + pz), 0.08);
      for (const px of [-2.8, 0, 2.8]) for (const pz of [-1.5, 1.5]) t.log(V(x + px, w.terrainAt(x + px, z + pz) - 1, z + pz), V(x + px, j.y + (px < 0 ? 2.35 : 0.9), z + pz), 0.1);
      t.log(V(x - 2.8, j.y + 2.2, z - 1.9), V(x - 2.8, j.y + 2.2, z + 1.9), 0.09);
      for (const pz of [-1.5, 1.5]) { const an = V(x - 6.4, 0, z + pz * 1.5); an.y = w.terrainAt(an.x, an.z) - 0.4; t.rope(V(x - 2.8, j.y + 2.2, z + pz), an, 0, 0.022, [0.2, 0.2, 0.22]); }
      t.log(V(zip.bx, j.y - 0.6, z - 1.5), V(zip.bx, zip.by + 0.25, z - 1.5), 0.1); t.log(V(zip.bx, j.y - 0.6, z + 1.5), V(zip.bx, zip.by + 0.25, z + 1.5), 0.1);
      t.log(V(zip.bx, zip.by, z - 1.9), V(zip.bx, zip.by, z + 1.9), 0.1);
      // old tyres and a straw mat to stop against
      const n = Math.ceil((this.zipShore - z - 1.6) / 0.23), yb = w.terrainAt(x, this.zipShore) + 0.05;
      for (let i = 0; i < n; i++) { const f = (i + 0.5) / n, zz = z + 1.75 + (this.zipShore - z - 1.75) * f, yy = j.y + (yb - j.y) * f; t.board(V(x - 0.82, yy - 0.024, zz), V(x + 0.82, yy - 0.024, zz), (this.zipShore - z - 1.75) / n - 0.012, 0.046); }
      for (const s of [-0.6, 0.6]) t.log(V(x + s, j.y - 0.14, z + 1.6), V(x + s, yb - 0.14, this.zipShore), 0.07);
      t.finish(kit, dressing, 520);
    }
    {
      const t = new Timber(84), x = lift.high.x, y = lift.high.y, z0 = lift.high.z + 0.9, rim = this.rimAt(x), z1 = rim.z + 0.9;
      deck(t, x, 1.9, z0, z1, y);
      for (const s of [-1, 1]) {
        const px = x + s * 1.72;
        t.log(V(px, y - 0.2, z0 + 0.2), V(px, y - 4.6, this.face(px, y - 4.6) + 0.15), 0.1);
        // the gallows: two legs leaning out, a cross beam, back stays
        t.log(V(px, y - 0.4, z0 + 1.1), V(px * 0.55 + x * 0.45, y + 3.6, z0 - 1.0), 0.11);
        t.log(V(px, y - 0.3, z1 - 0.3), V(px * 0.55 + x * 0.45, y + 3.6, z0 - 1.0), 0.08);
        for (const h of [1.04, 0.56]) t.pole(V(px + s * 0.12, y + h, z0 + 0.05), V(px + s * 0.12, y + h, z1 - 0.4), h > 0.8 ? 0.04 : 0.03);
        for (const z of [z0 + 0.1, z1 - 0.5]) t.pole(V(px + s * 0.08, y - 0.35, z), V(px + s * 0.08, y + (z < z0 + 1 ? 2.65 : 1.15), z), 0.05);
      }
      t.log(V(x - 1.35, y + 3.62, z0 - 1.0), V(x + 1.35, y + 3.62, z0 - 1.0), 0.12);
      const ly = lift.low.y, lz0 = lift.low.z + 0.9;
      deck(t, x, 1.9, lz0, lz0 + 2.1, ly);
      t.board(V(x - 0.9, ly - 0.2, lz0 + 2.3), V(x + 0.9, ly - 0.2, lz0 + 2.3), 0.4, 0.05);
      for (const s of [-1, 1]) {
        const px = x + s * 1.72;
        for (const z of [lz0 + 0.15, lz0 + 1.95]) t.log(V(px, w.terrainAt(px, z) - 0.6, z), V(px, ly + 2.7, z), 0.085);
        for (const h of [1.04, 0.56]) t.pole(V(px, ly + h, lz0 + 0.1), V(px, ly + h, lz0 + 2.0), h > 0.8 ? 0.04 : 0.03);
        t.log(V(x + s * 1.1, w.terrainAt(x + s * 1.1, lift.low.z - 1.0) - 0.8, lift.low.z - 1.0), V(x + s * 0.7, ly + 3.4, lift.low.z - 1.0), 0.1);
      }
      t.log(V(x - 1.1, ly + 3.4, lift.low.z - 1.0), V(x + 1.1, ly + 3.4, lift.low.z - 1.0), 0.1);
      t.sheet(V(x - 2, ly + 2.55, lz0 - 0.2), V(x + 2, ly + 2.55, lz0 - 0.2), V(x - 2, ly + 2.95, lz0 + 2.3), V(x + 2, ly + 2.95, lz0 + 2.3), (u) => (Math.floor(u * 10) % 2 ? [0.72, 0.1, 0.07] : [0.93, 0.88, 0.76]), 0.14, 0.12, 10, 5);
      dressing.label('崖壁吊篮', x, ly + 2.42, lz0 + 2.1, 0, 1.5, 0.42, { color: '#f6ecd4', bg: '#7a4a2a' });
      dressing.label('崖壁吊篮', x, ly + 3.4, lift.low.z - 1.13, Math.PI, 1.4, 0.4, { color: '#f6ecd4', bg: '#7a4a2a' });
      // the cables follow the basket's own way up, so its wheels always sit on them
      const at = (f: number, s: number) => V(x + s, lift.low.y + (lift.high.y - lift.low.y) * f + 2.9, lift.low.z + (lift.high.z - lift.low.z) * f - lift.belly * 4 * f * (1 - f));
      for (const s of [-0.42, 0.42]) {
        for (let i = 0; i < 24; i++) t.rope(at(i / 24, s), at((i + 1) / 24, s), 0, 0.018, [0.16, 0.16, 0.17]);
        t.rope(at(0, s), V(x + s, ly - 0.5, lift.low.z), 0, 0.018, [0.16, 0.16, 0.17]); t.rope(at(1, s), V(x + s, y + 3.62, z0 - 0.95), 0, 0.018, [0.16, 0.16, 0.17]);
      }
      // a little brass bell on an arm of the front post at either station, its cord ending in a wooden grip
      for (const [c, post] of [[lift.lowCord, x + 1.72], [lift.highCord, x + 1.8]] as const) {
        const arm = c.y + 1.12;
        t.pole(V(post, arm, c.z), V(c.x - 0.1, arm, c.z), 0.03);
        t.pole(V(post, arm - 0.34, c.z), V(c.x + 0.34, arm, c.z), 0.022);
        for (const [a, b, r] of [[0.05, 0.1, 0.02], [0.1, 0.14, 0.045], [0.14, 0.2, 0.058], [0.2, 0.225, 0.074]]) t.rope(V(c.x, arm - a, c.z), V(c.x, arm - b, c.z), 0, r, [0.78, 0.56, 0.2]);
        t.rope(V(c.x, arm - 0.2, c.z), c, 0, 0.009);
        t.pole(V(c.x, c.y + 0.06, c.z), V(c.x, c.y - 0.06, c.z), 0.018);
      }
      t.finish(kit, dressing, 900);
    }
  }

  // ------------------------------------------------------------------ in play
  /** Handrails: a walker is kept on the boards. A jump still clears them. */
  update(player: Player): void {
    const p = player.pos;
    if (player.state !== 'ground' || p.z > -300 || p.y < 1.5) return;
    for (const r of this.rails) {
      const dx = r.bx - r.ax, dz = r.bz - r.az, len = Math.hypot(dx, dz), t = ((p.x - r.ax) * dx + (p.z - r.az) * dz) / (len * len);
      if (t < -0.2 / len || t > 1 + 0.2 / len) continue;         // a little over the ends, so that no corner has a hole
      const y = r.ya + (r.yb - r.ya) * t;
      if (Math.abs(p.y - y) > 0.7) continue;
      const d = (p.x - (r.ax + dx * t)) * r.nx + (p.z - (r.az + dz * t)) * r.nz;
      if (d < 0.26 && d > -0.45) { p.x += r.nx * (0.26 - d); p.z += r.nz * (0.26 - d); }
    }
  }

  offer(player: Player): Offer | null {
    const p = player.pos;
    if (p.z > -300) return null;
    let best: Seat | null = null, near = 9;
    for (const s of this.seats) {
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      if (d < (s.r ?? 0.95) && d < near && Math.abs(s.y - p.y) < 1.2) { best = s; near = d; }
    }
    const s = best;
    return s && { text: s.text, act: () => (s.lie ? player.startPose('lie', { x: s.x, z: s.z, y: s.y, yaw: s.yaw }) : player.sitOn(s.x, s.z, s.y, s.yaw)) };
  }

  /** The rock surface at a height above x, for the climbing games. */
  surface(x: number, y: number, out: THREE.Vector3): THREE.Vector3 { return out.set(x, y, this.face(x, y)); }
}
