import * as THREE from 'three';
import type { World } from '../world/World';
import * as M from './floraModels';
import { seaMaterial, type SeaMaterialOptions } from './material';
import { cellRandom, fbm, noise2, smoothstep } from './noise';
import { kelpPatch, seaRockAt } from './seabed';

/** Side of a placement cell in metres. */
export const CELL = 32;

interface KindDef {
  geos: ((fine: boolean) => THREE.BufferGeometry)[];
  mat: SeaMaterialOptions;
  /** most instances drawn at once, per variant */
  cap: number;
  /** cells further than this from the camera are not drawn */
  far: number;
  scale: [number, number];
  /** colours an instance may take (sRGB hex); vertex colours are multiplied by it */
  tints: number[];
  /** how far the model leans with the slope under it (0..1) */
  lean: number;
  sink: number;
  shadow?: boolean;
  /** brightness of the tint */
  gain?: number;
}

const four = (f: (seed: number, fine: boolean) => THREE.BufferGeometry, n = 3) => Array.from({ length: n }, (_, k) => (fine: boolean) => f(k + 1, fine));
/** Kinds whose model is the same near and far. */
const ONE_MODEL = new Set(['seagrass', 'kelp']);
/** Closer than this (metres) the fine models are used; the lists are sorted out again whenever the camera has moved a few metres. */
const FINE = 12, STEP = 2.5;
const KINDS = {
  seagrass: { geos: four(M.seagrass, 2), mat: { motion: 'plant', twoSided: true, translucent: 0.6 }, cap: 7000, far: 40, scale: [0.9, 1.9], tints: [0xffffff, 0xe8ffd0, 0xd8f0b0, 0xfff6c0], lean: 0.3, sink: 0.02 },
  kelp: { geos: four(M.kelp, 2), mat: { motion: 'kelp', twoSided: true, translucent: 1 }, cap: 420, far: 80, scale: [0.55, 1.25], tints: [0xffffff, 0xf0ffd0, 0xffe8b0], lean: 0, sink: 0.05 },
  branch: { geos: four(M.branchCoral), mat: { pattern: 'pores' }, cap: 620, far: 56, scale: [1.0, 2.2], tints: [0xd9b98a, 0xb7a5e8, 0x7fb2e8, 0xf2a0b8, 0xa9d88c, 0xf0d070, 0xe8e0c8], lean: 0.5, sink: 0.02, shadow: true, gain: 1.15 },
  mound: { geos: four(M.coralMound), mat: { pattern: 'pores' }, cap: 1500, far: 46, scale: [0.7, 2.0], tints: [0xd88098, 0xa684cc, 0xcfa95a, 0x86b080, 0xd8925e, 0x7ea6b8, 0xd8c8a8], lean: 0.9, sink: 0.03, gain: 1.15 },
  finger: { geos: four(M.fingerCoral), mat: { pattern: 'pores' }, cap: 700, far: 46, scale: [0.9, 2.0], tints: [0xf0c860, 0xe89ab8, 0xa8d0f0, 0xc8e890, 0xf0a070, 0xe8e0d0], lean: 0.7, sink: 0.02, gain: 1.2 },
  brain: { geos: four(M.brainCoral, 2), mat: { pattern: 'brain' }, cap: 360, far: 60, scale: [0.6, 1.9], tints: [0xd2b45a, 0xa9c070, 0xc99a6a, 0x9fb890, 0xd8a8a0], lean: 0.6, sink: 0.06, shadow: true, gain: 1.1 },
  table: { geos: four(M.tableCoral, 2), mat: { pattern: 'pores' }, cap: 300, far: 60, scale: [0.4, 0.95], tints: [0xc8b088, 0x9cc49a, 0xb9a0d8, 0xd8c070, 0x8fb8c8], lean: 0.25, sink: 0.02, shadow: true, gain: 1.1 },
  tube: { geos: four(M.tubeSponge), mat: { pattern: 'pores' }, cap: 320, far: 48, scale: [0.8, 1.5], tints: [0xf2c530, 0xa060d8, 0xf07828, 0xe04848, 0x58b8e8], lean: 0.5, sink: 0.02, gain: 1.15 },
  barrel: { geos: four(M.barrelSponge, 2), mat: { pattern: 'pores' }, cap: 120, far: 64, scale: [0.8, 1.6], tints: [0xa8604a, 0x8a5a78, 0xb07840], lean: 0.4, sink: 0.05, shadow: true },
  fan: { geos: four(M.seaFan), mat: { motion: 'plant', twoSided: true, translucent: 0.5 }, cap: 420, far: 60, scale: [0.9, 2.2], tints: [0xa050d0, 0xf06038, 0xe83a58, 0xf2b030, 0xf0e6d0], lean: 0.75, sink: 0.02, gain: 1.2 },
  whips: { geos: four(M.seaWhips), mat: { motion: 'tentacle' }, cap: 380, far: 50, scale: [0.9, 1.9], tints: [0xe84838, 0xf28a30, 0xf2e8d8, 0xd858a8, 0xf0d040], lean: 0.6, sink: 0.02, gain: 1.2 },
  anemone: { geos: four(M.anemone, 2), mat: { motion: 'tentacle' }, cap: 90, far: 40, scale: [1.0, 1.7], tints: [0xf2e2c2, 0xe6a8c8, 0xb8e8b0, 0xd8b8f0], lean: 0.8, sink: 0.01, gain: 1.15 },
  starfish: { geos: four(M.starfish, 1), mat: { pattern: 'pores' }, cap: 260, far: 34, scale: [0.8, 1.7], tints: [0xf07030, 0xe03838, 0x3858d8, 0xf0b838, 0xb058c8], lean: 1, sink: 0.004, gain: 1.15 },
  urchin: { geos: four(M.urchin, 1), mat: {}, cap: 260, far: 34, scale: [0.9, 1.6], tints: [0x3a2a48, 0x2a2a34, 0x5a2a3a], lean: 1, sink: 0.01 },
  clam: { geos: four(M.giantClam, 1), mat: { motion: 'clam', twoSided: true, sheen: 0.5 }, cap: 70, far: 44, scale: [0.9, 1.5], tints: [0xffffff, 0xf0ffe0, 0xffe8f8], lean: 0.8, sink: 0.07, shadow: true },
  scallop: { geos: four(M.scallop, 1), mat: { twoSided: true, sheen: 0.6 }, cap: 200, far: 30, scale: [0.9, 1.5], tints: [0xf6d8c8, 0xf2a890, 0xf6f0e0, 0xe8b860, 0xd898c8], lean: 1, sink: 0.004, gain: 1.2 },
  spiral: { geos: four(M.spiralShell, 1), mat: { sheen: 0.6 }, cap: 200, far: 30, scale: [0.9, 1.6], tints: [0xf2e6d2, 0xe8c090, 0xf0b0a0, 0xc8d8e8], lean: 1, sink: 0.01, gain: 1.2 },
} satisfies Record<string, KindDef>;
export type FloraKind = keyof typeof KINDS;
const ORDER = Object.keys(KINDS) as FloraKind[];

/** One thing placed on the sea bed. */
export interface Placed { kind: FloraKind; variant: number; x: number; y: number; z: number; scale: number; id: number }
interface CellData {
  cx: number; cz: number;
  /** per kind and variant: 16 numbers of matrix and 3 of colour for every instance */
  lists: Map<string, { m: number[]; c: number[]; ids: number[] }>;
  /** things other systems care about: where clownfish live, what can be picked up or opened */
  anemones: Placed[]; clams: Placed[]; shells: Placed[];
  empty: boolean;
}

interface Batch { mesh: THREE.InstancedMesh; /** the detailed model, for the ones close by */ fine: THREE.InstancedMesh | null; kind: FloraKind; variant: number; def: KindDef }

/**
 * Sea grass, kelp, corals, sponges and the small things lying about on the bottom. Where each one stands is worked
 * out from the shape of the sea floor, cell by cell as the camera comes near, and is the same on every visit.
 * Each kind is one instanced mesh that is refilled when the camera moves into another cell.
 */
export class SeaFlora {
  readonly group = new THREE.Group();
  /** 0.4 … 1: how much of everything is placed (graphics setting) */
  density = 1;
  private batches: Batch[] = [];
  private cells = new Map<string, CellData>();
  private queue: [number, number][] = [];
  private at = '';
  private dirty = true;
  private last = new THREE.Vector3(1e9, 0, 0);
  private active: CellData[] = [];
  /** ids of shells that were picked up and pearls that were taken, with the time they come back */
  private taken = new Map<string, number>();
  private mat4 = new THREE.Matrix4(); private quat = new THREE.Quaternion(); private euler = new THREE.Euler(0, 0, 0, 'YXZ');
  private v = new THREE.Vector3(); private s = new THREE.Vector3(); private n = new THREE.Vector3(); private col = new THREE.Color();

  constructor(private world: World) {
    for (const kind of ORDER) {
      const def: KindDef = KINDS[kind];
      const mat = seaMaterial(def.mat);
      def.geos.forEach((make, variant) => {
        const build = (fine: boolean, cap: number) => {
          const mesh = new THREE.InstancedMesh(make(fine), mat, cap);
          mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
          if (def.mat.motion === 'clam') mesh.geometry.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4).fill(1), 4));
          mesh.count = 0; mesh.frustumCulled = false;
          mesh.castShadow = !!def.shadow; mesh.receiveShadow = true;
          mesh.name = `sea-${kind}-${variant}${fine ? '-fine' : ''}`;
          this.group.add(mesh);
          return mesh;
        };
        const mesh = build(false, def.cap), fine = ONE_MODEL.has(kind) ? null : build(true, Math.min(def.cap, 90));
        this.batches.push({ mesh, fine, kind, variant, def });
      });
    }
  }

  private cell(cx: number, cz: number, make: boolean): CellData | null {
    const key = `${cx},${cz}`;
    let c = this.cells.get(key);
    if (!c && make) { c = this.generate(cx, cz); this.cells.set(key, c); }
    return c ?? null;
  }

  /** Everything of one sort in the cells around a point (they must have been near the camera already). */
  near(x: number, z: number, what: 'anemones' | 'clams' | 'shells', reach: number, out: Placed[] = []): Placed[] {
    out.length = 0;
    const a0 = Math.floor((x - reach) / CELL), a1 = Math.floor((x + reach) / CELL), b0 = Math.floor((z - reach) / CELL), b1 = Math.floor((z + reach) / CELL);
    for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) {
      const c = this.cells.get(`${a},${b}`);
      if (c) for (const p of c[what]) if (Math.hypot(p.x - x, p.z - z) < reach && !this.isTaken(p)) out.push(p);
    }
    return out;
  }

  /** The anemones of one cell (worked out now if nobody has been near yet). */
  anemonesIn(cx: number, cz: number): Placed[] { return this.cell(cx, cz, true)!.anemones; }

  private fixed: { kind: FloraKind; p: [number, number, number]; n: [number, number, number]; scale: number }[] = [];
  private bare: [number, number, number][] = [];
  /** Something growing at a chosen spot, on a surface that faces `n` (the ruins, the arch). Call before the first frame. */
  fix(kind: FloraKind, p: [number, number, number], n: [number, number, number], scale: number): void { this.fixed.push({ kind, p, n, scale }); }
  /** Keep a round patch of the bottom free of what grows by itself. */
  keepBare(x: number, z: number, r: number): void { this.bare.push([x, z, r]); }

  private takenKey = (p: Placed) => `${p.kind}:${p.id}`;
  isTaken(p: Placed): boolean { return this.taken.has(this.takenKey(p)); }
  /** Pick a shell up, or take a clam's pearl: it is gone until `until` (game time in seconds). */
  take(p: Placed, until: number): void { this.taken.set(this.takenKey(p), until); this.dirty = true; }

  /** One more of a kind on the bottom, there until the cell is forgotten. */
  sow(kind: 'clam', x: number, z: number): Placed {
    const def: KindDef = KINDS[kind], c = this.cell(Math.floor(x / CELL), Math.floor(z / CELL), true)!, key = `${kind}:0`, y = this.world.terrainAt(x, z) - def.sink, scale = (def.scale[0] + def.scale[1]) / 2;
    let list = c.lists.get(key);
    if (!list) c.lists.set(key, list = { m: [], c: [], ids: [] });
    this.world.terrainNormalAt(x, z, this.n);
    this.quat.setFromEuler(this.euler.set(Math.atan2(this.n.z, this.n.y) * def.lean, x + z, -Math.atan2(this.n.x, this.n.y) * def.lean));
    list.m.push(...this.mat4.compose(this.v.set(x, y, z), this.quat, this.s.setScalar(scale)).elements);
    this.col.setHex(def.tints[0]).multiplyScalar(def.gain ?? 1); list.c.push(this.col.r, this.col.g, this.col.b);
    const id = ((c.cx + 512) * 1024 + (c.cz + 512)) * 4096 + 4000 + (c.clams.length % 90), p: Placed = { kind, variant: 0, x, y, z, scale, id };
    list.ids.push(id); c.clams.push(p); c.empty = false; this.dirty = true;
    return p;
  }

  private generate(cx: number, cz: number): CellData {
    const w = this.world, x0 = cx * CELL, z0 = cz * CELL;
    const data: CellData = { cx, cz, lists: new Map(), anemones: [], clams: [], shells: [], empty: true };
    // quick way out: a cell that is all land, or all outside the swimmable sea
    let wet = false;
    for (let a = 0; a <= 2 && !wet; a++) for (let b = 0; b <= 2; b++) if (w.terrainAt(x0 + a * CELL / 2, z0 + b * CELL / 2) < -0.9) { wet = true; break; }
    if (!wet || Math.hypot(x0 + CELL / 2, z0 + CELL / 2) > 830) return data;
    const r = cellRandom(cx, cz, 900);
    let serial = 0;
    const put = (kind: FloraKind, x: number, z: number, opts: { scale?: number; yaw?: number; lean?: number; at?: [number, number, number]; n?: [number, number, number] } = {}) => {
      const def: KindDef = KINDS[kind], variant = Math.floor(r() * def.geos.length), key = `${kind}:${variant}`;
      let list = data.lists.get(key);
      if (!list) { list = { m: [], c: [], ids: [] }; data.lists.set(key, list); }
      const y = opts.at ? opts.at[1] - def.sink : w.terrainAt(x, z) - def.sink, sc = opts.scale ?? def.scale[0] + (def.scale[1] - def.scale[0]) * r() * r();
      w.terrainNormalAt(x, z, this.n);
      const lean = opts.lean ?? def.lean;
      this.euler.set(Math.atan2(this.n.z, this.n.y) * lean, opts.yaw ?? r() * Math.PI * 2, -Math.atan2(this.n.x, this.n.y) * lean);
      this.quat.setFromEuler(this.euler);
      if (opts.n) this.quat.setFromUnitVectors(UP, this.v.set(...opts.n)).multiply(TURN.setFromAxisAngle(UP, r() * 6.283));
      this.mat4.compose(this.v.set(x, y, z), this.quat, this.s.set(sc, sc * (0.85 + 0.3 * r()), sc));
      for (let k = 0; k < 16; k++) list.m.push(this.mat4.elements[k]);
      const g = (def.gain ?? 1) * (0.82 + 0.3 * r());
      this.col.setHex(def.tints[Math.floor(r() * def.tints.length)]);
      list.c.push(this.col.r * g, this.col.g * g, this.col.b * g);
      const id = ((cx + 512) * 1024 + (cz + 512)) * 4096 + serial++;
      list.ids.push(id);
      data.empty = false;
      return { kind, variant, x, y, z, scale: sc, id } as Placed;
    };

    const bare = this.bare.filter((q) => Math.abs(q[0] - x0 - CELL / 2) < CELL + q[2] && Math.abs(q[1] - z0 - CELL / 2) < CELL + q[2]);
    const isBare = (x: number, z: number) => bare.some((q) => Math.hypot(x - q[0], z - q[1]) < q[2]);
    for (const f of this.fixed) if (Math.floor(f.p[0] / CELL) === cx && Math.floor(f.p[2] / CELL) === cz) put(f.kind, f.p[0], f.p[2], { at: f.p, n: f.n, scale: f.scale });
    // ---- reef and open bottom: one candidate every 1.7 m
    const STEP = 1.45, N = Math.floor(CELL / STEP);
    for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) {
      const x = x0 + (a + r()) * STEP, z = z0 + (b + r()) * STEP, u = r(), pick = r();
      const d = -w.terrainAt(x, z);
      if (d < 1.2 || Math.hypot(x, z) > 800 || isBare(x, z)) continue;
      const rock = seaRockAt(x, z), flat = w.terrainSteepAt(x, z);
      if (rock > 0.4) {
        // corals crowd together in gardens and leave bare rock between them
        const garden = smoothstep(-0.25, 0.3, noise2(x / 7.5, z / 7.5, 301)) * smoothstep(0.4, 0.75, rock);
        const light = d < 34 ? 1 : 0.55;          // little grows in the dark
        if (u > (0.3 + 0.62 * garden) * light) continue;
        const kp = kelpPatch(x, z);
        if (flat < 0.62) {                         // on the walls: fans, whips and sponges hang on
          if (pick < 0.42) put('fan', x, z, { lean: 0.85 }); else if (pick < 0.72) put('whips', x, z); else if (pick < 0.9) put('tube', x, z); else if (d < 26) put('branch', x, z);
        } else if (d < 14) {
          if (d > 8 && kp > 0 && pick < 0.3 * kp) put('kelp', x, z, { scale: Math.min((d - 1.2) / 10, 0.55 + 0.7 * r()) });
          else if (pick < 0.3) put('mound', x, z);
          else if (pick < 0.44) put('finger', x, z);
          else if (pick < 0.58) put('branch', x, z);
          else if (pick < 0.66) put('brain', x, z);
          else if (pick < 0.73 && d > 3.2) put('table', x, z);
          else if (pick < 0.79) put('tube', x, z);
          else if (pick < 0.85 && d > 5) put('fan', x, z);
          else if (pick < 0.9) put('whips', x, z);
          else if (pick < 0.925) data.anemones.push(put('anemone', x, z));
          else if (pick < 0.97) put('urchin', x, z);
          else put('starfish', x, z);
        } else if (d < 34) {
          if (kp > 0 && pick < 0.45 * kp) put('kelp', x, z, { scale: Math.min((d - 1.5) / 10, 0.7 + 0.6 * r()) });
          else if (pick < 0.22) put('mound', x, z);
          else if (pick < 0.5) put('fan', x, z);
          else if (pick < 0.68) put('whips', x, z);
          else if (pick < 0.8) put('tube', x, z);
          else if (pick < 0.88) put('barrel', x, z);
          else if (pick < 0.94) put('brain', x, z);
          else put('branch', x, z);
        } else {
          if (pick < 0.4) put('fan', x, z); else if (pick < 0.75) put('whips', x, z); else if (pick < 0.9) put('barrel', x, z); else put('tube', x, z);
        }
      } else if (flat > 0.8) {
        // sand: a few things lying about
        if (u < 0.012) put('starfish', x, z);
        else if (u < 0.021) data.shells.push(put('scallop', x, z));
        else if (u < 0.029) data.shells.push(put('spiral', x, z));
        else if (u < 0.034 && d > 2.5 && d < 18) data.clams.push(put('clam', x, z));
        else if (u < 0.05 && rock > 0.12) put('urchin', x, z);
        else if (u < 0.06 && d > 7 && d < 30 && kelpPatch(x, z) > 0.6 && rock > 0.1) put('kelp', x, z, { scale: Math.min((d - 1.5) / 10, 0.6 + 0.6 * r()) });
      }
    }
    // ---- sea grass meadows on shallow sand
    const G = 0.7, GN = Math.floor(CELL / G);
    for (let a = 0; a < GN; a++) for (let b = 0; b < GN; b++) {
      const x = x0 + (a + r()) * G, z = z0 + (b + r()) * G, u = r();
      const meadow = smoothstep(-0.12, 0.2, fbm(x / 38 + 9, z / 38 - 4, 2, 401)) * smoothstep(-0.45, 0.05, noise2(x / 5, z / 5, 402));
      if (u > meadow || isBare(x, z)) continue;
      const d = -w.terrainAt(x, z);
      if (d < 1.4 || d > 9.5 || seaRockAt(x, z) > 0.3 || w.terrainSteepAt(x, z) < 0.85) continue;
      put('seagrass', x, z);
    }
    return data;
  }

  /** Follow the camera: decide which cells are drawn and fill the instanced meshes when that changes. */
  update(cam: THREE.Vector3, underwater: boolean, time: number): void {
    const reach = underwater ? 84 : cam.y < 40 ? 50 : 0;
    const ccx = Math.floor(cam.x / CELL), ccz = Math.floor(cam.z / CELL), at = `${ccx},${ccz},${reach},${this.density}`;
    if (at !== this.at) {
      this.at = at; this.dirty = true;
      const span = Math.ceil(reach / CELL);
      this.queue.length = 0;
      for (let a = -span; a <= span && reach > 0; a++) for (let b = -span; b <= span; b++) {
        if (Math.hypot(a, b) * CELL > reach + CELL * 0.75) continue;
        if (!this.cells.has(`${ccx + a},${ccz + b}`)) this.queue.push([ccx + a, ccz + b]);
      }
      // nearest first
      this.queue.sort((p, q) => Math.hypot(q[0] - ccx, q[1] - ccz) - Math.hypot(p[0] - ccx, p[1] - ccz));
      if (this.cells.size > 500) for (const [key, c] of this.cells) if (Math.hypot(c.cx - ccx, c.cz - ccz) * CELL > 400) this.cells.delete(key);
    }
    // new cells are worked out a couple per frame, so swimming into new water never stalls
    for (let k = 0; k < 2 && this.queue.length; k++) { const [a, b] = this.queue.pop()!; this.cell(a, b, true); this.dirty = true; }
    for (const [key, until] of this.taken) if (time > until) { this.taken.delete(key); this.dirty = true; }
    if (reach > 0 && cam.distanceToSquared(this.last) > STEP * STEP) this.dirty = true;
    if (!this.dirty) return;
    this.dirty = false; this.last.copy(cam);
    const fineAt = this.density < 0.7 ? FINE * 0.6 : FINE;
    this.active.length = 0;
    const span = Math.ceil(reach / CELL);
    for (let a = -span; a <= span && reach > 0; a++) for (let b = -span; b <= span; b++) {
      const c = this.cells.get(`${ccx + a},${ccz + b}`);
      if (c && !c.empty) this.active.push(c);
    }
    const dist = (c: CellData) => Math.hypot((c.cx + 0.5) * CELL - cam.x, (c.cz + 0.5) * CELL - cam.z);
    this.active.sort((p, q) => dist(p) - dist(q));
    const thin = Math.min(1, this.density);
    for (const bt of this.batches) {
      const key = `${bt.kind}:${bt.variant}`, lo = this.open(bt.mesh, bt.kind), hi = bt.fine && this.open(bt.fine, bt.kind);
      for (const c of this.active) {
        const away = dist(c);
        if (away > Math.min(bt.def.far, reach) + CELL * 0.72) break;
        const list = c.lists.get(key);
        if (!list) continue;
        const count = list.ids.length, mixed = hi !== null && away < fineAt + CELL * 0.72, src = list.m;
        for (let i = 0; i < count; i++) {
          // thinning for slower machines drops the same instances every time
          if (thin < 1 && ((list.ids[i] * 0.6180339887) % 1) > thin && bt.kind !== 'clam') continue;
          const gone = this.taken.size > 0 && this.taken.has(`${bt.kind}:${list.ids[i]}`);
          if (gone && bt.kind !== 'clam') continue;
          const o = i * 16, near = mixed && hi.n < hi.cap && Math.hypot(src[o + 12] - cam.x, src[o + 13] - cam.y, src[o + 14] - cam.z) < fineAt, to = near ? hi : lo, n = to.n;
          if (n >= to.cap) continue;
          if (to.inst) to.inst[n * 4 + 1] = gone ? 0 : 1;        // a clam whose pearl was taken stays shut
          for (let k = 0; k < 16; k++) to.m[n * 16 + k] = src[o + k];
          to.col[n * 3] = list.c[i * 3]; to.col[n * 3 + 1] = list.c[i * 3 + 1]; to.col[n * 3 + 2] = list.c[i * 3 + 2];
          to.n++;
        }
      }
      this.close(lo); if (hi) this.close(hi);
    }
  }

  private open(mesh: THREE.InstancedMesh, kind: FloraKind) {
    const at = kind === 'clam' ? mesh.geometry.getAttribute('aInst') as THREE.InstancedBufferAttribute : null;
    return { mesh, n: 0, cap: mesh.instanceMatrix.count, m: mesh.instanceMatrix.array as Float32Array, col: mesh.instanceColor!.array as Float32Array, at, inst: at ? at.array as Float32Array : null };
  }
  private close(b: ReturnType<SeaFlora['open']>): void {
    const upload = (a: THREE.BufferAttribute, size: number) => { a.clearUpdateRanges(); if (b.n) { a.addUpdateRange(0, b.n * size); a.needsUpdate = true; } };
    b.mesh.count = b.n; b.mesh.visible = b.n > 0;
    upload(b.mesh.instanceMatrix, 16); upload(b.mesh.instanceColor!, 3); if (b.at) upload(b.at, 4);
  }

  /** Instances drawn right now, for the frame-rate notes. */
  get drawn(): number { return this.batches.reduce((s, b) => s + b.mesh.count + (b.fine?.count ?? 0), 0); }
}
const UP = new THREE.Vector3(0, 1, 0), TURN = new THREE.Quaternion();
