import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import type { Climbable, Player } from '../player/Player';
import { makeDepthMaterial, makePropMaterial, type FoliageOpts } from '../render/materials';
import type { Dressing } from './Dressing';
import { BRIDGE_SAG, HALF_WIDTH, planRoute, type RoutePlan, type Station } from './routePlan';
import type { World } from './World';

type RGB = [number, number, number];
const WARM: RGB = [1, 0.94, 0.84], PALE: RGB = [1, 1, 1], DARK: RGB = [0.55, 0.52, 0.5], ROPE: RGB = [0.36, 0.26, 0.13], RED: RGB = [0.7, 0.07, 0.05];
const UP = new THREE.Vector3(0, 1, 0);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Where a timber is cut from the wood photograph: [across, along] in metres, repeatable for the place it stands (kit.py's `grain_offset`). */
const grain = (p: THREE.Vector3): [number, number] => {
  const s = Math.abs(Math.sin(p.x * 12.9898 + p.y * 78.233 + p.z * 37.719) * 43758.5453), h = s - Math.floor(s);
  return [10 * (1 + Math.floor(h * 9)) + 3 + (h * 97) % 3, (h * 1319) % 7];
};

/** Collects boxes, beams and round poles into one geometry. `span` (bridge only) says how far along the span a vertex is. */
export class Batch {
  private pos: number[] = []; private nrm: number[] = []; private col: number[] = []; private span: number[] = []; private idx: number[] = []; private uv: number[] = [];
  private static readonly FACES: [number, number, number][][] = [
    [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]], [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]],
    [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]],
    [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
  ];
  private static readonly NORMALS: [number, number, number][] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  get empty(): boolean { return this.idx.length === 0; }

  private soft: number[] = [];
  /** What `draw` adds is only to be looked at (a thin rope, the rings of a bamboo pole): it does not collide. */
  thin(draw: () => void): void { this.soft.push(this.idx.length); draw(); this.soft.push(this.idx.length); }
  /** The triangles that collide, nine numbers each, added to `out`. */
  solids(out: number[] = []): number[] {
    for (let i = 0, k = 0; i < this.idx.length; i++) {
      while (k < this.soft.length && i >= this.soft[k + 1]) k += 2;
      if (k < this.soft.length && i >= this.soft[k]) { i = this.soft[k + 1] - 1; continue; }
      const v = this.idx[i] * 3;
      out.push(this.pos[v], this.pos[v + 1], this.pos[v + 2]);
    }
    return out;
  }

  /** Box from its centre and three half-extent vectors. span0 / span1 apply to the -ez / +ez ends. */
  box(c: THREE.Vector3, ex: THREE.Vector3, ey: THREE.Vector3, ez: THREE.Vector3, col: RGB, span0 = 0, span1 = span0): void {
    const nx = ex.clone().normalize(), ny = ey.clone().normalize(), nz = ez.clone().normalize();
    // worn edges, as `box` in tools/blender/kit.py makes them: faces drawn in a little, the gaps closed between their vertices
    const half = [ex.length(), ey.length(), ez.length()], lo = Math.min(...half), hi = Math.max(...half);
    const ch = lo >= 0.018 && hi >= 0.1 ? Math.min(0.2 * lo, 0.03) : 0, long = half.indexOf(hi);
    const [ga, gl] = grain(c), at = new Map<string, number>();
    const mirrored = ex.clone().cross(ey).dot(ez) < 0;
    Batch.FACES.forEach((face, f) => {
      const base = this.pos.length / 3, n = Batch.NORMALS[f];
      // faces are wound for a right-handed (ex, ey, ez); flip when the three vectors are left-handed
      const flip = mirrored, fa = n.findIndex((v) => v !== 0), other = [0, 1, 2].find((a) => a !== fa && a !== long)!;
      for (const [sx, sy, sz] of face) {
        const d = [sx, sy, sz].map((v, a) => v * (half[a] - (a === fa ? 0 : ch)));
        at.set(`${fa}${sx}${sy}${sz}`, this.pos.length / 3);
        this.pos.push(c.x + nx.x * d[0] + ny.x * d[1] + nz.x * d[2], c.y + nx.y * d[0] + ny.y * d[1] + nz.y * d[2], c.z + nx.z * d[0] + ny.z * d[1] + nz.z * d[2]);
        if (fa === long) this.uv.push(ga + d[other], gl + d[3 - fa - other] * 0.2);
        else this.uv.push(ga + d[other] + (n[fa] > 0 ? half[fa] + half[other] : 0), gl + d[long]);
        this.nrm.push(nx.x * n[0] + ny.x * n[1] + nz.x * n[2], nx.y * n[0] + ny.y * n[1] + nz.y * n[2], nx.z * n[0] + ny.z * n[1] + nz.z * n[2]);
        const shade = f === 3 ? 0.7 : 1;
        this.col.push(col[0] * shade, col[1] * shade, col[2] * shade);
        this.span.push(sz < 0 ? span0 : span1);
      }
      if (flip) this.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
      else this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    });
    if (!ch) return;
    const tri = (a: number, b: number, d: number, turn: boolean) => { if (turn) this.idx.push(a, d, b); else this.idx.push(a, b, d); };
    for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) for (const sa of [-1, 1]) for (const sb of [-1, 1]) {
      const key = (face: number, sc: number) => { const g = [0, 0, 0]; g[a] = sa; g[b] = sb; g[3 - a - b] = sc; return at.get(`${face}${g.join('')}`)!; };
      const q = [key(a, -1), key(b, -1), key(b, 1), key(a, 1)], turn = (sa * sb < 0) !== mirrored;
      tri(q[0], q[1], q[2], turn); tri(q[0], q[2], q[3], turn);
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1])
      tri(at.get(`0${sx}${sy}${sz}`)!, at.get(`1${sx}${sy}${sz}`)!, at.get(`2${sx}${sy}${sz}`)!, (sx * sy * sz < 0) !== mirrored);
  }

  /** Squared timber from a to b, `w` wide and `h` deep. */
  beam(a: THREE.Vector3, b: THREE.Vector3, w: number, h: number, col: RGB, span0 = 0, span1 = span0): void {
    const d = b.clone().sub(a), len = d.length();
    if (len < 1e-4) return;
    d.divideScalar(len);
    const side = Math.abs(d.y) > 0.95 ? V(1, 0, 0) : V().crossVectors(UP, d).normalize();
    const up = V().crossVectors(d, side);
    this.box(a.clone().add(b).multiplyScalar(0.5), side.multiplyScalar(w / 2), up.multiplyScalar(h / 2), d.multiplyScalar(len / 2), col, span0, span1);
  }

  /** Round pole or rope from a to b. */
  pole(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, sides: number, col: RGB, span0 = 0, span1 = span0): void {
    const d = b.clone().sub(a).normalize();
    const u = Math.abs(d.y) > 0.95 ? V(1, 0, 0) : V().crossVectors(UP, d).normalize();
    const v = V().crossVectors(d, u);
    const base = this.pos.length / 3, [ga, gl] = grain(a), len = a.distanceTo(b);
    for (let k = 0; k <= 1; k++) for (let j = 0; j < sides; j++) {
      this.uv.push(ga + Math.PI * r0 * (1 - Math.abs(2 * j / sides - 1)), gl + k * len);
      const an = (j / sides) * Math.PI * 2, c = Math.cos(an), s = Math.sin(an), p = k ? b : a, r = k ? r1 : r0;
      this.pos.push(p.x + (u.x * c + v.x * s) * r, p.y + (u.y * c + v.y * s) * r, p.z + (u.z * c + v.z * s) * r);
      this.nrm.push(u.x * c + v.x * s, u.y * c + v.y * s, u.z * c + v.z * s);
      this.col.push(col[0], col[1], col[2]);
      this.span.push(k ? span1 : span0);
    }
    for (let j = 0; j < sides; j++) {
      const j2 = (j + 1) % sides;
      this.idx.push(base + j, base + sides + j, base + sides + j2, base + j, base + sides + j2, base + j2);
    }
  }

  /** Flat triangle seen from both sides (pennants). */
  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, col: RGB, flutter: number): void {
    const base = this.pos.length / 3;
    const n = V().crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
    [a, b, c].forEach((p, i) => { this.uv.push(-1, 0); this.pos.push(p.x, p.y, p.z); this.nrm.push(n.x, n.y, n.z); this.col.push(col[0], col[1], col[2]); this.span.push(i === 2 ? flutter : flutter * 0.2); });
    this.idx.push(base, base + 1, base + 2);
  }

  /** `wind`: store `span` as the sway weight read by the wind shader instead of the bridge attribute. */
  geometry(wind = false): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    const n = this.pos.length / 3;
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    const uv1 = new Float32Array(n * 2);
    if (wind) for (let i = 0; i < n; i++) { uv1[i * 2] = this.span[i]; uv1[i * 2 + 1] = (i % 7) / 7; }
    g.setAttribute('uv1', new THREE.Float32BufferAttribute(uv1, 2));
    g.setAttribute('aSpan', new THREE.Float32BufferAttribute(this.span, 1));
    g.setIndex(this.idx);
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

export interface Ladder extends Climbable {
  /** Only climbed on purpose (E), never by walking into it: for a ladder that stands in the way through. */
  byHand?: boolean;
  type: 'ladder'; x: number; z: number; girth: number; fruit: number; regrowAt: number;
  foot: THREE.Vector3; head: THREE.Vector3;
}

/**
 * The marked trail from the beach to the summit, built from the plan in routePlan.ts: plank roads and stairs where
 * the ground is too steep to walk, ladders up the short walls, a rope bridge over the gorge, and red-banded
 * waymarks all the way from the spawn point.
 */
export class Route {
  readonly plan: RoutePlan;
  readonly ladders: Ladder[] = [];
  /** Sway of the rope bridge: first and second sideways mode, bounce, and the dip under the walker. */
  private swing = new THREE.Vector4(0, 0, 0, 0);
  private swingV = new THREE.Vector3(0, 0, 0);
  private dip = new THREE.Vector3(0.5, 0, 1);       // where (0..1), how deep, sharpness
  private across = new THREE.Vector3();
  private bridgeA = new THREE.Vector3(); private bridgeB = new THREE.Vector3(); private bridgeLen = 1;
  private lastSide = 0; private onBridge = false;
  private grabWait = 0;
  /** per station: bit 0 a rail on the left of the boards, bit 1 on the right */
  private rails: Uint8Array;

  constructor(private world: World) {
    const paths = world.meta.paths;
    const find = (id: string) => paths.find((p) => p.id === id)!.pts;
    this.plan = planRoute({ heightAt: (x, z) => world.terrainAt(x, z), steepAt: (x, z) => world.steepAt(x, z) }, find('main'), find('summit'));
    const S = this.plan.stations, [e, w] = this.plan.bridge;
    this.bridgeA.set(S[e].x, S[e].y, S[e].z); this.bridgeB.set(S[w].x, S[w].y, S[w].z);
    this.bridgeLen = Math.hypot(S[w].x - S[e].x, S[w].z - S[e].z);
    this.across.set(-(S[w].z - S[e].z) / this.bridgeLen, 0, (S[w].x - S[e].x) / this.bridgeLen);

    // walkable strips: every pair of neighbouring stations on boards; at a bend they overlap to fill the outer corner
    const lap = (i: number) => {
      if (i <= 0 || i >= S.length - 1) return 0.4;
      const a = Math.atan2(S[i].z - S[i - 1].z, S[i].x - S[i - 1].x), b = Math.atan2(S[i + 1].z - S[i].z, S[i + 1].x - S[i].x);
      let turn = Math.abs(b - a); if (turn > Math.PI) turn = 2 * Math.PI - turn;
      return Math.min(1.3, 0.4 + HALF_WIDTH * Math.tan(Math.min(turn, 2) / 2));
    };
    this.rails = new Uint8Array(S.length);
    for (const [a, b] of this.plan.runs) {
      for (let i = a; i < b; i++) {
        const p = S[i], q = S[i + 1];
        if (i >= e && i < w) {
          const t0 = (i - e) / (w - e), dt = 1 / (w - e);
          world.addDeck(p.x, p.z, p.y, q.x, q.z, q.y, 0.62, (t) => this.liftAt(t0 + t * dt), (t) => this.sideAt(t0 + t * dt));
        } else world.addDeck(p.x, p.z, p.y, q.x, q.z, q.y, HALF_WIDTH, undefined, undefined, lap(i), lap(i + 1));
      }
      // a hand rail wherever there is a drop beside the boards or the stairs are steep
      for (let i = a + 1; i < b; i++) {
        if (i >= e && i <= w) { this.rails[i] = i > e && i < w ? 3 : 0; continue; }
        const p = S[i], slope = Math.abs(S[i + 1].y - p.y) / (Math.hypot(S[i + 1].x - p.x, S[i + 1].z - p.z) || 1);
        for (const k of [0, 1]) {
          const sg = k ? 1 : -1, drop = p.y - world.terrainAt(p.x - p.dz * 1.6 * sg, p.z + p.dx * 1.6 * sg);
          if (drop > 1.0 || slope > 0.75) this.rails[i] |= 1 << k;
        }
      }
      // a rail needs two posts: drop the odd one that stands alone
      for (let i = a + 1; i < b; i++) for (const bit of [1, 2]) if ((this.rails[i] & bit) && !(this.rails[i - 1] & bit) && !(this.rails[i + 1] & bit)) this.rails[i] &= ~bit;
    }
    // nothing grows on the trail, and rocks keep off the boards
    for (let i = 0; i < S.length; i++) if (i < e || i > w) world.keepClear(S[i].x, S[i].z, S[i].kind === 0 ? 1.0 : 1.7);

    for (const l of this.plan.ladders) {
      const f = S[l.foot], h = S[l.head], up = l.head > l.foot;
      const foot = V(f.x, f.y, f.z), head = V(h.x, h.y, h.z);
      const flat = Math.hypot(foot.x - head.x, foot.z - head.z);
      const next = S[up ? Math.min(S.length - 1, l.head + 1) : Math.max(0, l.head - 1)];
      const ex = V(next.x - h.x, 0, next.z - h.z).normalize().multiplyScalar(0.6);
      this.addLadder(foot, head, V(head.x + ex.x, head.y + 0.05, head.z + ex.z), flat > 0.3 ? undefined : Math.atan2(-h.dz, -h.dx) + (up ? 0 : Math.PI));
    }
  }

  /**
   * Register a ladder from `foot` up to `head`; the climber steps off at `exit`. `side` is the direction (angle in
   * the xz plane) the climber hangs on when the ladder is vertical; a leaning ladder is climbed from its open side.
   */
  addLadder(foot: THREE.Vector3, head: THREE.Vector3, exit: THREE.Vector3, side?: number): Ladder {
    const rise = head.y - foot.y;
    const l: Ladder = {
      type: 'ladder', x: foot.x, z: foot.z, girth: 0.05, fruit: 0, regrowAt: 0, foot, head,
      baseY: foot.y, top: rise - 0.25, fixed: side ?? Math.atan2(foot.z - head.z, foot.x - head.x), speed: 2.3,
      exit: { x: exit.x, y: exit.y, z: exit.z },
      trunkAt: (hh, out) => { out.copy(foot).lerp(head, THREE.MathUtils.clamp(hh / rise, 0, 1 + 1.2 / rise)); return 0.02; },
    };
    this.setRungs(l, 0.05, 0.3, 0.88, 1);
    this.ladders.push(l);
    return l;
  }

  /**
   * Say where the rungs of a ladder are drawn, so that hands and feet find them: metres along it from the foot to the first
   * one, from each to the next, and how far they and the rails go on above the head (`rail` null: there are none to hold).
   */
  setRungs(l: Ladder, first: number, step: number, proud: number, rail: number | null, wide = 0.27): void {
    const rise = l.head.y - l.foot.y, len = l.head.distanceTo(l.foot), k = rise / len;
    l.rungs = { first: first * k, step: step * k, last: (first + Math.floor((len + proud - first) / step + 1e-6) * step) * k, wide, rail: rail === null ? undefined : rise + rail * k };
  }

  /** Leave the hand rail out within `r` metres of (x, z), where something joins the trail. Call before `build`. */
  openRail(x: number, z: number, r: number): void {
    this.plan.stations.forEach((s, i) => {
      const rx = x - s.x, rz = z - s.z;
      if (Math.hypot(rx, rz) < r) this.rails[i] &= ~(rz * s.dx - rx * s.dz > 0 ? 2 : 1);
    });
    for (let i = 1; i < this.rails.length - 1; i++) for (const bit of [1, 2]) if ((this.rails[i] & bit) && !(this.rails[i - 1] & bit) && !(this.rails[i + 1] & bit)) this.rails[i] &= ~bit;      // no post on its own
  }

  /**
   * Line the ladders up with the ones that are drawn: where a ladder belongs to a building with a hull, look for its
   * rungs and rails from the climber's side at every height and move foot and head on to them. Call after `Dressing`
   * has placed the buildings, so that a remodelled tower needs no fine tuning of the numbers handed to `addLadder`.
   */
  fitLadders(): void {
    for (const l of this.ladders) {
      const ox = Math.cos(l.fixed!), oz = Math.sin(l.fixed!), p = V();
      const found: [number, number][] = [];
      for (let h = 0.3; h < l.top; h += 0.08) {
        p.copy(l.foot).lerp(l.head, h / (l.head.y - l.foot.y));
        let out = -1;
        for (const side of [-0.24, -0.12, 0, 0.12, 0.24]) for (let d = 0.8; d > -0.5 && d > out; d -= 0.02) {
          if (this.world.hullAt(p.x + ox * d - oz * side, l.foot.y + h, p.z + oz * d + ox * side, (s) => !s.boards)) { out = d; break; }
        }
        if (out > -0.5) found.push([h, out]);
      }
      if (found.length < 8) continue;
      // a straight line through the outermost points (least squares, then once more without the strays)
      const line = (pts: [number, number][]) => {
        let sx = 0, sy = 0, sxx = 0, sxy = 0; const n = pts.length;
        for (const [x, y] of pts) { sx += x; sy += y; sxx += x * x; sxy += x * y; }
        const k = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1);
        return [(sy - k * sx) / n, k];
      };
      let [c, k] = line(found);
      const good = found.filter(([x, y]) => Math.abs(c + k * x - y) < 0.12);
      if (good.length > found.length * 0.6) [c, k] = line(good); else continue;
      const rise = l.head.y - l.foot.y, a = c, b = c + k * rise;
      l.foot.x += ox * a; l.foot.z += oz * a; l.head.x += ox * b; l.head.z += oz * b;
    }
  }

  private sideAt(t: number): number { return this.swing.x * Math.sin(Math.PI * t) + this.swing.y * Math.sin(2 * Math.PI * t); }
  private liftAt(t: number): number {
    const d = (t - this.dip.x) * this.dip.z;
    return this.swing.z * Math.sin(Math.PI * t) - this.dip.y * Math.exp(-d * d);
  }

  /** Meshes and waymarks. Call once the dressing exists (it hides them with distance and owns the set pieces). */
  build(assets: GameAssets, dressing: Dressing): void {
    const tex = assets.tex, world = this.world;
    const wood: FoliageOpts = { kind: 'tri-wood', windAmp: 0, barkTex: tex.wood_c, barkNormal: tex.wood_n, barkScale: 1.05 };
    const plain: FoliageOpts = { kind: 'solid', windAmp: 0 };
    const woodMat = makePropMaterial(wood), woodDepth = makeDepthMaterial(wood);
    const ropeMat = makePropMaterial(plain), ropeDepth = makeDepthMaterial(plain);
    const S = this.plan.stations, [e, w] = this.plan.bridge;
    const side = (s: Station) => V(-s.dz, 0, s.dx);
    const at = (s: Station, lateral = 0, dy = 0) => V(s.x - s.dz * lateral, s.y + dy, s.z + s.dx * lateral);
    const add = (b: Batch, mat: THREE.Material, depth: THREE.Material, far: number) => {
      if (b.empty) return;
      const g = b.geometry();
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.customDepthMaterial = depth;
      dressing.adopt(mesh, g.boundingSphere!.center.clone(), g.boundingSphere!.radius, far);
    };

    // ---- plank roads and stairs
    for (const [a, b] of this.plan.runs) {
      const planks = new Batch(), ropes = new Batch();
      let acc = 0.1;
      const railPost: (THREE.Vector3 | null)[] = [null, null];
      for (let i = a; i <= b; i++) {
        const p = S[i], onBridge = i > e && i < w;
        if (i < b && !(i >= e && i < w)) {
          const q = S[i + 1], A = at(p), B = at(q);
          const run = Math.hypot(q.x - p.x, q.z - p.z), slope = Math.abs(q.y - p.y) / run;
          const spacing = THREE.MathUtils.clamp(0.3 / Math.max(slope, 1e-3), 0.19, 0.36);
          const dir = V(q.x - p.x, 0, q.z - p.z).normalize(), sd = V(-dir.z, 0, dir.x);
          for (; acc < run; acc += spacing) {         // treads: level boards, closer together the steeper it gets
            const c = A.clone().lerp(B, acc / run);
            c.y -= 0.03;
            planks.box(c, sd.clone().multiplyScalar(HALF_WIDTH - 0.03), V(0, 0.028, 0), dir.clone().multiplyScalar(Math.min(spacing, 0.36) / 2 - 0.012), (i + Math.round(acc * 10)) % 3 ? WARM : PALE);
            const rise = spacing * slope;
            if (rise > 0.1) {                         // stairs: a riser closes the gap under the nose of each tread
              const up = q.y > p.y ? 1 : -1;
              planks.box(c.clone().addScaledVector(dir, -up * (spacing / 2 - 0.03)).add(V(0, -rise / 2 - 0.02, 0)), sd.clone().multiplyScalar(HALF_WIDTH - 0.06), V(0, rise / 2 - 0.01, 0), dir.clone().multiplyScalar(0.014), DARK);
            }
          }
          acc -= run;
          for (const sg of [-1, 1]) planks.beam(at(p, sg * (HALF_WIDTH - 0.16), -0.16), at(q, sg * (HALF_WIDTH - 0.16), -0.16), 0.08, 0.2, DARK);   // stringers
        }
        if (onBridge) continue;
        // posts every two metres: legs down to the ground where the boards hang over it, a rail where there is a drop
        const legs: THREE.Vector3[] = [];
        for (const sg of [-1, 1]) {
          const k = sg < 0 ? 0 : 1, L = HALF_WIDTH - 0.02;
          const rail = (this.rails[i] & (1 << k)) !== 0;
          const lone = !rail || !(this.rails[i - 1] & (1 << k)) || !(this.rails[i + 1] & (1 << k));     // first or last post of a rail
          if ((i - a) % 2 && i !== b && !(rail && lone)) { if (!rail) railPost[k] = null; continue; }
          const px = p.x - p.dz * L * sg, pz = p.z + p.dx * L * sg, gy = world.terrainAt(px, pz);
          const top = V(px, p.y + (rail ? 1.02 : -0.04), pz);
          const hang = p.y - gy > 8;                  // out over the gorge: no leg can reach, the boards rest on the rim
          if (p.y - gy > 0.3 || rail) planks.pole(V(px, hang ? p.y - 0.45 : Math.min(gy - 0.35, p.y - 0.4), pz), top, 0.065, 0.055, 6, DARK);
          if (p.y - gy > 0.3 && !hang) legs.push(V(px, gy, pz));
          const prev = railPost[k];
          if (rail && prev && prev.distanceTo(top) < 3.2) {
            planks.beam(prev.clone().add(V(0, -0.04, 0)), top.clone().add(V(0, -0.04, 0)), 0.06, 0.07, WARM);
            ropes.pole(prev.clone().add(V(0, -0.5, 0)), top.clone().add(V(0, -0.5, 0)), 0.016, 0.016, 4, ROPE);
          }
          railPost[k] = rail ? top : null;
        }
        if (legs.length === 2) {
          planks.beam(V(legs[0].x, p.y - 0.3, legs[0].z), V(legs[1].x, p.y - 0.3, legs[1].z), 0.09, 0.12, DARK);       // joist
          if (p.y - Math.max(legs[0].y, legs[1].y) > 2.2) {                                                         // cross brace on tall trestles
            planks.beam(V(legs[0].x, legs[0].y + 0.3, legs[0].z), V(legs[1].x, p.y - 0.45, legs[1].z), 0.05, 0.09, DARK);
            planks.beam(V(legs[1].x, legs[1].y + 0.3, legs[1].z), V(legs[0].x, p.y - 0.45, legs[0].z), 0.05, 0.09, DARK);
          }
        }
      }
      add(planks, woodMat, woodDepth, 340); add(ropes, ropeMat, ropeDepth, 120);
      dressing.solid('plankRoad', planks.solids());
    }

    // ---- ladders: two rails and a rung every thirty centimetres, standing a metre proud of the landing
    for (const l of this.ladders.slice(0, this.plan.ladders.length)) {
      const b = new Batch();
      const d = l.head.clone().sub(l.foot), len = d.length();
      d.divideScalar(len);
      const sd = V(-Math.sin(l.fixed!), 0, Math.cos(l.fixed!));
      const foot = l.foot.clone().addScaledVector(d, -0.35), top = l.head.clone().addScaledVector(d, 1.05);
      for (const sg of [-1, 1]) b.pole(foot.clone().addScaledVector(sd, sg * 0.27), top.clone().addScaledVector(sd, sg * 0.27), 0.045, 0.04, 6, WARM);
      for (let s = 0.05; s < len + 0.9; s += 0.3) {
        const c = l.foot.clone().addScaledVector(d, s);
        b.pole(c.clone().addScaledVector(sd, -0.27), c.clone().addScaledVector(sd, 0.27), 0.022, 0.022, 5, PALE);
      }
      // stays that pin the ladder to the rock every few metres
      for (let s = 2.5; s < len - 1; s += 3.5) {
        const c = l.foot.clone().addScaledVector(d, s), back = V(-Math.cos(l.fixed!), -0.25, -Math.sin(l.fixed!));
        for (const sg of [-1, 1]) b.pole(c.clone().addScaledVector(sd, sg * 0.27), c.clone().addScaledVector(sd, sg * 0.27).addScaledVector(back, 1.4), 0.03, 0.03, 5, DARK);
      }
      add(b, woodMat, woodDepth, 340);
      dressing.solid('trailLadder', b.solids());
    }

    this.buildBridge(assets, dressing, woodMat, woodDepth);

    // ---- waymarks: a red-banded post every 26 metres on the open stretches, turn about left and right
    let last = -100, flip = 1;
    for (let i = 6; i < S.length - 3; i++) {
      const p = S[i];
      if (p.kind !== 0 || S[i - 2].kind !== 0 || S[i + 2].kind !== 0 || p.dist - last < 26) continue;
      const x = p.x - p.dz * 1.35 * flip, z = p.z + p.dx * 1.35 * flip;
      if (Math.abs(world.terrainAt(x, z) - p.y) > 0.6 || world.steepAt(x, z) < 0.8) continue;
      dressing.place('trailPost', x, z, Math.atan2(p.dx, p.dz), { tint: 0xd9483b, solid: 'post', far: 130 });
      last = p.dist; flip = -flip;
    }
    // the arch at the start of the trail, and the gate where the mountain path proper begins
    const s0 = S[5], yaw0 = Math.atan2(s0.dx, s0.dz);
    dressing.place('welcomeArch', s0.x, s0.z, yaw0, { far: 320 });
    for (const sg of [-1, 1]) world.addCollider(s0.x - s0.dz * 2.1 * sg, s0.z + s0.dx * 2.1 * sg, 0.16);
    const fwd = V(s0.dx, 0, s0.dz);
    dressing.label('望海峰登顶步道', s0.x - fwd.x * 0.06, s0.y + 2.5, s0.z - fwd.z * 0.06, yaw0 + Math.PI, 2.4, 0.56, { color: '#f6ecd4', sub: '沿红色路标一直走 · 全程约 1 公里' });
    dressing.label('月牙湾', s0.x + fwd.x * 0.06, s0.y + 2.5, s0.z + fwd.z * 0.06, yaw0, 2.4, 0.56, { color: '#f6ecd4' });
    let gate = 0;
    const th = find(world, 'summit');
    for (let i = 0; i < S.length; i++) if (Math.hypot(S[i].x - th[0], S[i].z - th[1]) < Math.hypot(S[gate].x - th[0], S[gate].z - th[1])) gate = i;
    while (gate > 10 && (S[gate].kind !== 0 || S[gate + 2].kind !== 0 || S[gate - 2].kind !== 0)) gate--;
    const sg = S[gate], yawG = Math.atan2(sg.dx, sg.dz);
    dressing.place('torii', sg.x, sg.z, yawG, { far: 320 });
    for (const k of [-1, 1]) {
      world.addCollider(sg.x - sg.dz * 1.6 * k, sg.z + sg.dx * 1.6 * k, 0.2);
      dressing.place('stoneLantern', sg.x - sg.dz * 2.5 * k - sg.dx * 1.2, sg.z + sg.dx * 2.5 * k - sg.dz * 1.2, yawG, { solid: 'tall', far: 200 });
    }
  }

  private buildBridge(assets: GameAssets, dressing: Dressing, woodMat: THREE.Material, woodDepth: THREE.Material): void {
    const A = this.bridgeA, B = this.bridgeB, L = this.bridgeLen;
    const ux = (B.x - A.x) / L, uz = (B.z - A.z) / L;
    const dir = V(ux, 0, uz), sd = this.across.clone();
    const deck = (t: number, lateral = 0, dy = 0) => V(A.x + (B.x - A.x) * t + sd.x * lateral, A.y + (B.y - A.y) * t - BRIDGE_SAG * 4 * t * (1 - t) + dy, A.z + (B.z - A.z) * t + sd.z * lateral);
    const TOWER = 2.9, HAND = 1.08;
    /** the two carrying ropes hang from the tower tops down to hand height in the middle */
    const cable = (t: number) => HAND + (TOWER - HAND - 0.15) * (2 * t - 1) ** 2;
    const planks = new Batch(), ropes = new Batch(), flags = new Batch(), fixed = new Batch();
    const n = Math.round(L / 0.33);
    for (let i = 0; i <= n; i++) {
      const t = i / n, c = deck(t, 0, -0.03);
      const tilt = dir.clone().multiplyScalar(0.13).add(V(0, (B.y - A.y) / L * 0.13 - BRIDGE_SAG * 4 * (1 - 2 * t) / L * 0.13, 0));
      planks.box(c, sd.clone().multiplyScalar(0.6 + (i % 5 === 0 ? 0.08 : 0)), V(0, 0.024, 0), tilt, i % 3 ? WARM : PALE, t);
    }
    const seg = Math.round(L / 0.9);
    for (let i = 0; i < seg; i++) {
      const t0 = i / seg, t1 = (i + 1) / seg;
      for (const k of [-1, 1]) {
        ropes.pole(deck(t0, k * 0.56, -0.07), deck(t1, k * 0.56, -0.07), 0.03, 0.03, 5, ROPE, t0, t1);                    // under the boards
        ropes.pole(deck(t0, k * 0.7, HAND), deck(t1, k * 0.7, HAND), 0.022, 0.022, 5, ROPE, t0, t1);                      // hand rope
        ropes.pole(deck(t0, k * 0.74, cable(t0)), deck(t1, k * 0.74, cable(t1)), 0.03, 0.03, 5, ROPE, t0, t1);            // carrying rope
        ropes.pole(deck(t0, k * 0.72, cable(t0)), deck(t0, k * 0.62, -0.05), 0.011, 0.011, 4, ROPE, t0);                  // hangers
        if (i % 2 === 0) ropes.pole(deck(t0, k * 0.7, HAND), deck(t1, k * 0.62, 0.0), 0.008, 0.008, 3, ROPE, t0, t1);     // netting
        else ropes.pole(deck(t0, k * 0.62, 0.0), deck(t1, k * 0.7, HAND), 0.008, 0.008, 3, ROPE, t0, t1);
      }
    }
    // towers on both heads, back-stayed to the rock, with a line of pennants strung between their tops
    for (const [P, back] of [[A, -1], [B, 1]] as [THREE.Vector3, number][]) {
      for (const k of [-1, 1]) {
        const foot = V(P.x + sd.x * k * 0.78, P.y, P.z + sd.z * k * 0.78);
        fixed.pole(foot.clone().add(V(0, -1.2, 0)), foot.clone().add(V(0, TOWER, 0)), 0.12, 0.09, 8, DARK);
        fixed.pole(foot.clone().add(V(0, TOWER - 0.1, 0)), foot.clone().addScaledVector(dir, back * 2.6).add(V(0, -0.2, 0)), 0.028, 0.028, 5, ROPE);
        this.world.addCollider(foot.x, foot.z, 0.14);
      }
      const l = V(P.x - sd.x * 1.05, P.y + TOWER - 0.28, P.z - sd.z * 1.05), r = V(P.x + sd.x * 1.05, P.y + TOWER - 0.28, P.z + sd.z * 1.05);
      fixed.beam(l, r, 0.14, 0.16, DARK);
      fixed.beam(l.clone().add(V(0, 0.3, 0)).addScaledVector(sd, -0.12), r.clone().add(V(0, 0.3, 0)).addScaledVector(sd, 0.12), 0.2, 0.09, RED);
    }
    const colors: RGB[] = [[0.75, 0.1, 0.08], [0.95, 0.62, 0.1], [0.92, 0.9, 0.82], [0.1, 0.45, 0.5], [0.15, 0.3, 0.6]];
    const line = (t: number) => deck(t, 0, TOWER + 0.35 - 1.3 * 4 * t * (1 - t) + BRIDGE_SAG * 4 * t * (1 - t) * 0.55);
    const fn = Math.round(L / 0.55);
    for (let i = 0; i < fn; i++) {
      const p0 = line(i / fn), p1 = line((i + 1) / fn);
      flags.pole(p0, p1, 0.008, 0.008, 3, ROPE);
      const a = p0.clone().lerp(p1, 0.12), b = p0.clone().lerp(p1, 0.88);
      flags.tri(a, b, a.clone().lerp(b, 0.5).add(V(0, -0.36, 0)), colors[i % colors.length], 1);
    }

    const far = 420;
    const adopt = (b: Batch, mat: THREE.Material, depth: THREE.Material | null, wind = false) => {
      const g = b.geometry(wind);
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = !wind; mesh.receiveShadow = true; mesh.frustumCulled = false;
      if (depth) mesh.customDepthMaterial = depth;
      dressing.adopt(mesh, g.boundingSphere!.center.clone(), g.boundingSphere!.radius, far);
    };
    const wood: FoliageOpts = { kind: 'tri-wood', windAmp: 0, barkTex: assets.tex.wood_c, barkNormal: assets.tex.wood_n, barkScale: 1.05 };
    const plain: FoliageOpts = { kind: 'solid', windAmp: 0 };
    const cloth: FoliageOpts = { kind: 'frond', windAmp: 0.9 };
    adopt(planks, this.swaying(makePropMaterial(wood)), this.swaying(makeDepthMaterial(wood)));
    adopt(ropes, this.swaying(makePropMaterial(plain)), this.swaying(makeDepthMaterial(plain)));
    adopt(fixed, woodMat, woodDepth);
    adopt(flags, makePropMaterial(cloth), null, true);
  }

  /** Moves the vertices of a bridge material with the sway that the walking surface follows too. */
  private swaying<T extends THREE.Material>(mat: T): T {
    const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey.bind(mat);
    mat.onBeforeCompile = (shader, renderer) => {
      prev.call(mat, shader, renderer);
      shader.uniforms.uSwing = { value: this.swing }; shader.uniforms.uDip = { value: this.dip }; shader.uniforms.uAcross = { value: this.across };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aSpan;\nuniform vec4 uSwing;\nuniform vec3 uDip;\nuniform vec3 uAcross;')
        .replace('#include <project_vertex>', /* glsl */ `{
            float s1 = sin(3.14159265 * aSpan), s2 = sin(6.2831853 * aSpan), dd = (aSpan - uDip.x) * uDip.z;
            transformed += uAcross * (uSwing.x * s1 + uSwing.y * s2) + vec3(0.0, uSwing.z * s1 - uDip.y * exp(-dd * dd), 0.0);
          }
          #include <project_vertex>`);
    };
    mat.customProgramCacheKey = () => `${key()}-bridge`;
    return mat;
  }

  /** Bridge motion, and taking hold of a ladder when the player walks into its foot. */
  update(dt: number, player: Player, time: number): void {
    const p = player.pos, A = this.bridgeA, B = this.bridgeB, L = this.bridgeLen;
    const ux = (B.x - A.x) / L, uz = (B.z - A.z) / L;
    const along = (p.x - A.x) * ux + (p.z - A.z) * uz, t = along / L;
    const lateral = (p.x - A.x) * this.across.x + (p.z - A.z) * this.across.z;
    const deckY = A.y + (B.y - A.y) * t - BRIDGE_SAG * 4 * t * (1 - t);
    const on = t > 0 && t < 1 && Math.abs(lateral - this.sideAt(t)) < 0.75 && Math.abs(p.y - deckY) < 0.9 && player.state === 'ground';
    // three lightly damped springs: the wind keeps them alive, footsteps drive them
    const walk = on ? Math.min(1, player.speed / 4.6) : 0, mid = Math.sin(Math.PI * THREE.MathUtils.clamp(t, 0, 1));
    const gust = Math.sin(time * 0.53) * 0.5 + Math.sin(time * 0.31 + 1.7) * 0.5;
    const force = [
      0.22 * gust + 0.26 * Math.sin(time * 2.75) * (0.6 + 0.4 * Math.sin(time * 0.21)) + walk * mid * 2.4 * Math.sin(time * 5.6),
      0.1 * Math.sin(time * 0.9) + walk * Math.sin(2 * Math.PI * THREE.MathUtils.clamp(t, 0, 1)) * 1.6 * Math.sin(time * 7.4),
      walk * mid * 1.5 * Math.sin(time * 11.2),
    ];
    const omega = [2.9, 5.6, 6.8], damp = [0.5, 0.9, 1.6];
    const s = this.swing, v = this.swingV, sub = Math.max(1, Math.ceil(dt / 0.02));
    for (let k = 0; k < sub; k++) {
      const h = dt / sub;
      v.x += (-omega[0] * omega[0] * s.x - damp[0] * v.x + force[0]) * h; s.x += v.x * h;
      v.y += (-omega[1] * omega[1] * s.y - damp[1] * v.y + force[1]) * h; s.y += v.y * h;
      v.z += (-omega[2] * omega[2] * s.z - damp[2] * v.z + force[2]) * h; s.z += v.z * h;
    }
    this.dip.x += (THREE.MathUtils.clamp(t, 0, 1) - this.dip.x) * (on ? 1 : 0);
    this.dip.y += ((on ? 0.14 : 0) - this.dip.y) * (1 - Math.exp(-dt * 5));
    this.dip.z = L / 2.2;
    // the walker rides the boards as they swing
    const sideNow = this.sideAt(THREE.MathUtils.clamp(t, 0, 1));
    if (on && this.onBridge) { p.x += this.across.x * (sideNow - this.lastSide); p.z += this.across.z * (sideNow - this.lastSide); }
    this.onBridge = on; this.lastSide = sideNow;

    // hand rails and the ropes of the bridge keep a walker on the boards (a jump still clears them)
    if (player.state === 'ground') {
      const S = this.plan.stations, [e, w] = this.plan.bridge;
      let best = -1, bd = 9;
      for (let i = 0; i < S.length; i++) {
        const dx = S[i].x - p.x, dz = S[i].z - p.z, d = dx * dx + dz * dz;
        if (d < bd && Math.abs(S[i].y - p.y) < 2.5) { bd = d; best = i; }
      }
      if (best >= 0) {
        const s = S[best], bridge = best > e && best < w;
        const off = (p.x - s.x) * -s.dz + (p.z - s.z) * s.dx - (bridge ? sideNow : 0), lim = bridge ? 0.42 : HALF_WIDTH - 0.22;
        const bit = off > 0 ? 2 : 1;
        if ((this.rails[best] & bit) && Math.abs(off) > lim && Math.abs(off) < lim + 0.45) {
          const push = (lim - Math.abs(off)) * Math.sign(off);
          p.x += -s.dz * push; p.z += s.dx * push;
        }
      }
    }

    this.grabWait = Math.max(0, this.grabWait - dt);
    if (player.state === 'tree') this.grabWait = 0.8;
    else if (player.state === 'ground' && player.autoClimb && this.grabWait <= 0 && !player.frozen) {
      for (const l of this.ladders) {
        const dx = l.foot.x - p.x, dz = l.foot.z - p.z, d = Math.hypot(dx, dz);
        if (l.byHand || d > 0.75 || Math.abs(p.y - l.foot.y) > 0.7) continue;
        const hx = l.head.x - l.foot.x, hz = l.head.z - l.foot.z, hl = Math.hypot(hx, hz) || 1;
        // walking on towards the head of the ladder
        const go = player.wish, ox = Math.cos(l.fixed!), oz = Math.sin(l.fixed!);
        // or pushing against its back: the rungs are in the way there, so the climber swings round to the front
        if (d < 0.7 && go.x * ox + go.z * oz > 0.8 && dx * ox + dz * oz > 0 && Math.abs(dx * oz - dz * ox) < 0.35) { this.grab(player, l); break; }
        if (go.x * (-Math.cos(l.fixed!)) + go.z * (-Math.sin(l.fixed!)) > 0.8 || (hl > 0.5 && (go.x * hx + go.z * hz) / hl > 0.8)) { this.grab(player, l); break; }
      }
    }
  }

  grab(player: Player, l: Ladder, fromTop = false): void {
    if (fromTop) player.startClimbDown(l);
    else { player.pos.y = Math.max(player.pos.y, l.foot.y); player.startClimb(l); }
    this.grabWait = 0.8;
  }

  /** The ladder whose foot or head the player stands at, for the E prompt. */
  ladderNear(player: Player): { ladder: Ladder; top: boolean } | null {
    const p = player.pos;
    let best: { ladder: Ladder; top: boolean } | null = null, near = Infinity;
    for (const l of this.ladders) {
      const a = Math.hypot(l.foot.x - p.x, l.foot.z - p.z);
      if (a < 1.3 && a < near && Math.abs(p.y - l.foot.y) < 0.9) { best = { ladder: l, top: false }; near = a; }
      const b = l.exit ? Math.hypot(l.exit.x - p.x, l.exit.z - p.z) : Infinity;
      if (b < 1.5 && b < near && Math.abs(p.y - l.head.y) < 0.9) { best = { ladder: l, top: true }; near = b; }
    }
    return best;
  }
}

function find(world: World, id: string): [number, number] {
  const p = world.meta.paths.find((q) => q.id === id)!.pts[0];
  return [p[0], p[2]];
}
