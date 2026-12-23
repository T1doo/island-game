import * as THREE from 'three';
import type { GameAssets } from '../../core/Assets';
import { StaticBatch, type BatchItem } from '../../render/StaticBatch';
import type { Dressing } from '../Dressing';
import { dressMaterial } from '../dressMaterials';
import { TimberKit } from '../Timber';
import type { World } from '../World';
import { ARENA, GATE, PLAZA, RIDE_WAYS, GATE_WAY, STALL, STATION, WHEEL, within, type Site } from './plan';
import { point, track } from './track';

type RGB = readonly [number, number, number];
const lin = (hex: number): RGB => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const RAIL = lin(0xe2583f), SPINE = lin(0x1f9296), LEG = lin(0xf4eee2), BAND = lin(0x2f7fa6), FOOT = lin(0xcfc9bb), CHAIN = lin(0x4a4c50), WOOD = lin(0xb98a5a), GOLD = lin(0xd9a53c);
const NEON = [0xffc56a, 0xff9f7a, 0xff8fa8, 0xffc56a, 0x8fe0d0, 0x8fc8f0].map(lin);
/** Half the gauge, how far the thick tube lies under the rails, the radii of rails and tube. */
const GAUGE = 0.5, UNDER = 0.62, R_RAIL = 0.062, R_SPINE = 0.15;
/** Seen from the side a train needs so much room round its riders' hearts. */
const ROOM = 2.35;
/** Length of one drawn piece in metres. */
const PIECE = 24;
const V = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);

/** Tubes and bars of painted steel, with normals of their own. */
class Steel {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private idx: number[] = [];
  get empty(): boolean { return !this.idx.length; }
  /** A tube through points; `side`: where its first edge lies, for each point. */
  tube(pts: readonly THREE.Vector3[], r: number, sides: number, c: RGB, side?: readonly THREE.Vector3[], cap = false): void {
    const T = V(), S = V(), U = V(), from = this.pos.length / 3;
    pts.forEach((p, i) => {
      T.subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize();
      if (side) S.copy(side[i]); else S.crossVectors(T, Math.abs(T.y) > 0.95 ? V(1, 0, 0) : UP);
      S.addScaledVector(T, -S.dot(T)).normalize(); U.crossVectors(S, T);
      for (let k = 0; k < sides; k++) {
        const a = 2 * Math.PI * k / sides, x = Math.cos(a), y = Math.sin(a), nx = S.x * x + U.x * y, ny = S.y * x + U.y * y, nz = S.z * x + U.z * y, f = 0.9 + 0.1 * ny;
        this.pos.push(p.x + nx * r, p.y + ny * r, p.z + nz * r); this.nor.push(nx, ny, nz); this.col.push(c[0] * f, c[1] * f, c[2] * f);
        if (i) { const q = from + i * sides, o = q - sides, l = (k + 1) % sides; this.idx.push(o + k, o + l, q + k, o + l, q + l, q + k); }
      }
    });
    if (cap) for (const [i, turn] of [[0, true], [pts.length - 1, false]] as const) {
      const o = this.pos.length / 3, d = V().subVectors(pts[i], pts[i ? i - 1 : 1]).normalize();
      for (let k = 0; k < sides; k++) { const q = (from + i * sides + k) * 3; this.pos.push(this.pos[q], this.pos[q + 1], this.pos[q + 2]); this.nor.push(d.x, d.y, d.z); this.col.push(...c); }
      for (let k = 1; k < sides - 1; k++) if (turn) this.idx.push(o, o + k, o + k + 1); else this.idx.push(o, o + k + 1, o + k);
    }
  }
  bar(a: THREE.Vector3, b: THREE.Vector3, r: number, sides: number, c: RGB, cap = false): void { this.tube([a, b], r, sides, c, undefined, cap); }
  box(m: THREE.Vector3, ex: THREE.Vector3, ey: THREE.Vector3, ez: THREE.Vector3, c: RGB): void {
    for (const [a, b, d] of [[ex, ey, ez], [ey, ez, ex], [ez, ex, ey]]) for (const s of [1, -1]) {
      const o = this.pos.length / 3, n = d.clone().normalize().multiplyScalar(s), f = 0.86 + 0.14 * n.y;
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = m.clone().addScaledVector(d, s).addScaledVector(a, u).addScaledVector(b, v); this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.col.push(c[0] * f, c[1] * f, c[2] * f); }
      if (s > 0) this.idx.push(o, o + 1, o + 2, o, o + 2, o + 3); else this.idx.push(o, o + 2, o + 1, o, o + 3, o + 2);
    }
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

interface Leg { path: THREE.Vector3[]; r: number; foot: number }

/** The steelwork of 飞鱼号: rails on a thick tube, what carries them, the chain and the stairs of the lift. */
export class Structure {
  readonly legs: Leg[] = [];
  readonly meshes: THREE.Object3D[] = [];
  private way: THREE.Vector3[] = [];

  constructor(private world: World) {
    for (let s = 0; s < track.length; s += 1) this.way.push(track.at(s).p);
    this.plan();
    for (const l of this.legs) { const p = l.path[l.path.length - 1]; if (world.terrainAt(p.x, p.z) > -1) world.addCollider(p.x, p.z, l.r + 0.12); }
    // no crowns in the way of the train
    for (let s = 0; s < track.length; s += 3) { const p = track.at(s).p; if (p.y - world.terrainAt(p.x, p.z) < 19) world.keepClear(p.x, p.z, 4.6); }
  }

  /** Is a leg free of the way of the train (but for the place it holds), and does it leave the rides and paths alone? */
  private free(path: readonly THREE.Vector3[], s: number): boolean {
    const q = V(), n = this.way.length;
    for (let i = 0; i + 1 < path.length; i++) {
      const a = path[i], b = path[i + 1], l = a.distanceTo(b), m = Math.ceil(l / 0.8);
      for (let k = 0; k <= m; k++) {
        q.lerpVectors(a, b, k / m);
        const own = i === 0 && k * l / m < 1.6;
        for (let j = 0; j < n; j++) {
          const w = this.way[j], gap = Math.abs(j - s), d2 = (w.x - q.x) ** 2 + (w.y - q.y) ** 2 + (w.z - q.z) ** 2;
          if (d2 < ROOM * ROOM && !(own && Math.min(gap, n - gap) < 4)) if (d2 < 1.45 ** 2 || Math.min(gap, n - gap) > 4 || !own) return false;
        }
      }
    }
    const f = path[path.length - 1], box = (s: Site, x0: number, x1: number, z0: number, z1: number) => { const [a, b] = within(s, f.x, f.z); return a > x0 && a < x1 && b > z0 && b < z1; };
    if (Math.hypot(f.x - PLAZA.x, f.z - PLAZA.z) < PLAZA.r + 1.8 || box(ARENA, -10.4, 10.4, -7.6, 9) || box(STATION, -10.4, 10.4, 0.5, 9) || box(WHEEL, -10.5, 10.5, -6, 7) || box(GATE, -6, 6, -2.5, 2.5) || box(STALL, -2.6, 2.6, -2, 2.6)) return false;
    for (const pts of [GATE_WAY, ...RIDE_WAYS.map((w) => w.pts)]) for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], vx = bx - ax, vz = bz - az, t = Math.min(1, Math.max(0, ((f.x - ax) * vx + (f.z - az) * vz) / (vx * vx + vz * vz || 1)));
      if (Math.hypot(ax + vx * t - f.x, az + vz * t - f.z) < 2) return false;
    }
    return true;
  }

  private plan(): void {
    const M = track.marks, t = point(), w = this.world;
    let last = -99;
    for (let s = 2; s < track.length - 2; s += 1) {
      if (s > M.station - 11 && s < M.station + 11) continue;                 // the platform carries it there
      track.at(s, t);
      const top = t.p.y - w.terrainAt(t.p.x, t.p.z), want = t.u.y < 0.3 ? 9 : top > 25 ? 12 : top < 7 ? 7 : 9.5;
      if (s - last < want) continue;
      const hold = t.p.clone().addScaledVector(t.u, -track.heart - UNDER - 0.1), flat = V(-t.u.x, 0, -t.u.z), lean = flat.length();
      if (lean > 0.05) flat.divideScalar(lean); else flat.set(0, 0, 0);
      const side = V(t.r.x, 0, t.r.z); if (side.length() > 0.2) side.normalize(); else side.set(1, 0, 0);
      const ground = (p: THREE.Vector3) => V(p.x, w.terrainAt(p.x, p.z) - 1.2, p.z), high = hold.y - w.terrainAt(hold.x, hold.z), r = 0.17 + high * 0.0055;
      let done = false;
      if (t.u.y > 0.55 && high > 13) {      // two legs that stand apart, tied together
        const ways = [1, -1].map((k) => { const e = hold.clone().addScaledVector(side, k * 0.12 * high).addScaledVector(flat, lean * 1.4); return [hold.clone(), ground(e)]; });
        if (ways.every((p) => this.free(p, s))) { for (const p of ways) this.legs.push({ path: p, r, foot: 1 }); done = true; }
      }
      for (const out of [0, 1.2, 2.2, 3.2, 4.4, 5.8]) {
        if (done) break;
        for (const along of [0, 1, -1]) for (const k of out ? [1, -1] : [0]) {
          if (done) break;
          // away from the riders first, then straight down; where they hang upside down it has to pass them at the side
          const e = hold.clone().addScaledVector(flat, Math.min(1.6, lean * 2)).addScaledVector(side, k * out).addScaledVector(t.t.clone().setY(0), along * 1.6);
          e.y = t.u.y < 0.2 ? hold.y + 0.5 : hold.y - 0.35 - out * 0.35;
          const p = out || lean > 0.12 ? [hold.clone(), e, ground(e)] : [hold.clone(), ground(hold)];
          if (this.free(p, s)) { this.legs.push({ path: p, r, foot: 1 }); done = true; }
        }
      }
      if (done) last = s;
    }
  }

  build(assets: GameAssets, dressing: Dressing): void {
    const kit = new TimberKit(assets), items: BatchItem[] = [], I = new THREE.Matrix4(), L = track.length, M = track.marks, n = Math.round(L / PIECE), t = point();
    const put = (s: Steel, far: number, shade: number) => { if (!s.empty) items.push({ geometry: s.geometry(), matrix: I, far, shade }); };
    const lights: BatchItem[] = [];
    for (let i = 0; i < n; i++) {
      const a = L * i / n, b = L * (i + 1) / n, m = 32, rails: [THREE.Vector3[], THREE.Vector3[]] = [[], []], spine: THREE.Vector3[] = [], sides: THREE.Vector3[] = [];
      for (let k = 0; k <= m; k++) {
        track.at(a + (b - a) * k / m, t);
        const o = t.p.clone().addScaledVector(t.u, -track.heart);
        for (const q of [0, 1] as const) rails[q].push(o.clone().addScaledVector(t.r, (q ? 1 : -1) * GAUGE).addScaledVector(t.u, -R_RAIL));
        spine.push(o.addScaledVector(t.u, -UNDER)); sides.push(t.r.clone());
      }
      // a line of light along either side of the thick tube, its colour changing on the way
      const neon = new Steel(), hue = NEON[i % NEON.length];
      for (const e of [-1, 1]) neon.tube(spine.map((p, k) => p.clone().addScaledVector(sides[k], e * (R_SPINE + 0.02))), 0.045, 4, hue, sides);
      lights.push({ geometry: neon.geometry(), matrix: I, far: 900, shade: 0 });
      const s = new Steel(), ties = new Steel();
      for (const r of rails) s.tube(r, R_RAIL, 6, RAIL, sides);
      s.tube(spine, R_SPINE, 8, SPINE, sides);
      const c = Math.round((b - a) / 1.25);
      for (let k = 0; k < c; k++) {
        track.at(a + (b - a) * (k + 0.5) / c, t);
        const o = t.p.clone().addScaledVector(t.u, -track.heart), low = o.clone().addScaledVector(t.u, -UNDER), l = o.clone().addScaledVector(t.r, -GAUGE).addScaledVector(t.u, -R_RAIL * 1.6), r = o.clone().addScaledVector(t.r, GAUGE).addScaledVector(t.u, -R_RAIL * 1.6);
        ties.bar(l, low, 0.045, 4, SPINE); ties.bar(r, low, 0.045, 4, SPINE); ties.bar(l, r, 0.04, 4, SPINE);
      }
      put(s, 900, 260); put(ties, 230, 70);
    }
    const legs = new Map<number, Steel>();
    this.legs.forEach((l, k) => {
      const key = Math.floor(l.path[0].x / 40) * 100 + Math.floor(l.path[0].z / 40), s = legs.get(key) ?? new Steel(); legs.set(key, s);
      s.tube(l.path, l.r, 8, LEG, undefined, true);
      const foot = l.path[l.path.length - 1], from = l.path[l.path.length - 2], g = Math.max(this.world.terrainAt(foot.x, foot.z), -0.6), d = from.clone().sub(foot).normalize();
      s.bar(V(foot.x, g - 1.4, foot.z), V(foot.x, g + 0.32, foot.z), l.r + 0.34, 10, FOOT, true);
      const f = foot.clone().addScaledVector(d, (g + 0.32 - foot.y) / d.y);
      s.bar(f, f.clone().addScaledVector(d, 0.5), l.r + 0.07, 8, BAND);
      if (l.path.length > 2) s.tube([l.path[1].clone().addScaledVector(UP, l.r * 0.9), l.path[1].clone().addScaledVector(UP, -l.r * 1.4)], l.r * 1.12, 8, BAND, undefined, true);
      const twin = this.legs[k + 1];
      if (twin && twin.path[0].distanceTo(l.path[0]) < 0.01) for (const u of [0.3, 0.55, 0.78]) {      // ties between a pair
        const p = l.path[0].clone().lerp(foot, u), q = twin.path[0].clone().lerp(twin.path[1], u); if (p.y > g + 2) s.bar(p, q, l.r * 0.55, 6, LEG);
      }
    });
    for (const s of legs.values()) put(s, 900, 260);
    // the lift: a chain between the rails, a stair with a railing beside them
    const chain = new Steel(), stair = new Steel(), rail: THREE.Vector3[] = [], low: THREE.Vector3[] = [];
    for (let s = M.lift - 2, k = 0; s < M.top + 1; s += 0.6, k++) {
      track.at(s, t);
      const o = t.p.clone().addScaledVector(t.u, -track.heart - 0.02);
      chain.box(o, t.r.clone().multiplyScalar(k % 2 ? 0.055 : 0.03), t.u.clone().multiplyScalar(0.03), t.t.clone().multiplyScalar(0.29), CHAIN);
      const d = o.clone().addScaledVector(t.r, 1.15).addScaledVector(t.u, -0.35), ahead = V(t.t.x, 0, t.t.z).normalize();
      stair.box(d, t.r.clone().multiplyScalar(0.36), V(0, 0.025, 0), ahead.multiplyScalar(0.21), WOOD);
      if (k % 3 === 0) { stair.bar(d.clone().addScaledVector(t.r, 0.36), d.clone().addScaledVector(t.r, 0.36).addScaledVector(UP, 0.98), 0.026, 5, LEG); stair.bar(d.clone().addScaledVector(t.r, 0.36).addScaledVector(UP, -0.06), o.clone().addScaledVector(t.u, -UNDER), 0.035, 4, SPINE); }
      rail.push(d.clone().addScaledVector(t.r, 0.36).addScaledVector(UP, 1)); low.push(d.clone().addScaledVector(t.r, 0.36).addScaledVector(UP, 0.5));
    }
    stair.tube(rail, 0.032, 6, GOLD); stair.tube(low, 0.02, 5, LEG);
    put(chain, 120, 0); put(stair, 260, 60);
    // brake fins and the wheels that push the train out of the station
    const fins = new Steel();
    for (let s = M.brakes + 1; s < M.brakes + 34; s += 2.2) { track.at(s, t); fins.box(t.p.clone().addScaledVector(t.u, -track.heart - 0.16), t.r.clone().multiplyScalar(0.03), t.u.clone().multiplyScalar(0.13), t.t.clone().multiplyScalar(0.8), GOLD); }
    for (let s = M.station - 9; s < M.station + 10; s += 1.5) { track.at(s, t); const o = t.p.clone().addScaledVector(t.u, -track.heart - 0.2); fins.bar(o.clone().addScaledVector(t.r, -0.09), o.clone().addScaledVector(t.r, 0.09), 0.15, 12, CHAIN, true); }
    put(fins, 110, 0);
    const mesh = new StaticBatch(items, kit.plain, false, ['position', 'normal', 'color']);
    mesh.customDepthMaterial = kit.depth.plain; mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'park-coaster';
    dressing.batch(mesh); this.meshes.push(mesh);
    const glow = new StaticBatch(lights, dressMaterial({ kind: 'glow', key: 'glow', lods: [] }, assets.tex).mat, false, ['position', 'normal', 'color']);
    glow.name = 'park-coaster-lights'; dressing.batch(glow);
  }
}
