import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import type { World } from '../world/World';
import { crab, fish, FISH, fishSkin, jellyfish, manta, mantaSkin, shrimp, turtle } from './faunaModels';
import { rgb } from './geo';
import { seaMaterial, type Motion } from './material';
import { cellRandom, hash2 } from './noise';
import { CELL, type SeaFlora } from './SeaFlora';
import { SEA_SITES, seaRockAt } from './seabed';

/** A kind of swimmer: its mesh, and how a group of them behaves. */
interface Swimmer {
  id: string;
  mesh: THREE.InstancedMesh;
  n: number;
  /** a plain model for the ones far away, and how many of those are drawn */
  far: THREE.InstancedMesh | null; nf: number;
  /** body length in metres (keeps them off the bottom, sizes the avoidance) */
  len: number;
  /** how many swim together */
  group: [number, number];
  /** how far the members spread from the middle of the group, sideways and up and down */
  spread: [number, number];
  /** radius of the round the group makes about its home (0 = they stay put and mill about) */
  roam: number;
  /** cruising speed along that round, m/s */
  speed: number;
  /** how quickly each one weaves about inside the group */
  lively: number;
  /** how far they keep from the diver */
  shy: number;
  size: [number, number];
  /** how fast the body works: [slowest, quickest] */
  pace: [number, number];
}
interface Group { sp: Swimmer; x: number; y: number; z: number; n: number; seed: number; tilt: number; dir: number; glow?: boolean }

interface Crawler {
  id: string;
  mesh: THREE.InstancedMesh; inst: THREE.InstancedBufferAttribute;
  n: number;
  sideways: boolean;
  size: [number, number];
  /** how far from home it wanders, and seconds per leg of the walk */
  range: number; period: number;
  /** digs itself in when the player comes close (beach crabs) instead of running */
  digs: boolean;
}
interface Critter { sp: Crawler; x: number; z: number; seed: number; scale: number }
interface CellLife { groups: Group[]; critters: Critter[] }

const up = new THREE.Vector3(0, 1, 0);

/**
 * The animals of the sea. Where each group lives is fixed by the place (worked out cell by cell, like the plants),
 * and how each animal moves is a formula of time, so nothing has to be remembered from frame to frame: every frame
 * the animals near the camera are simply put where the formula says, one instanced mesh per kind.
 */
export class SeaFauna {
  readonly group = new THREE.Group();
  /** 0.4 … 1: how many animals are about (graphics setting) */
  density = 1;
  private swimmers: Record<string, Swimmer> = {};
  private crawlers: Record<string, Crawler> = {};
  private cells = new Map<string, CellLife>();
  private splat: Uint8ClampedArray; private mapSize: number;
  /** the big animals a diver can hold on to, as placed this frame: [x, y, z, forward x, y, z] */
  readonly rides: { kind: string; pos: THREE.Vector3; dir: THREE.Vector3; key: string; scale: number; seed: number }[] = [];
  /** the one animal that has a diver holding on to it (or has just been let go): it follows this instead of its own round */
  tamed: { kind: string; key: string; pos: THREE.Vector3; dir: THREE.Vector3; held: boolean; scale: number; seed: number; beat: number; home: { x: number; y: number; z: number } | null } | null = null;
  /** something that draws small fish together for a while: food in the water, the opened flower */
  lure: { x: number; y: number; z: number; from: number; until: number; reach: number; ring: number } | null = null;
  /** the bottom raised where a building stands on it: fish swim over it and not through it (where it comes out of the water there are none) */
  roofAt: ((x: number, z: number) => number) | null = null;
  /** groups that live at a chosen spot, besides the ones that settle by themselves. Fill before the first frame. */
  readonly homes: { kind: string; x: number; y: number; z: number }[] = [];
  private bottom(x: number, z: number): number { const g = this.world.terrainAt(x, z); return this.roofAt ? Math.max(g, this.roofAt(x, z)) : g; }
  private rideCount = 0;
  private eye = new THREE.Vector3();

  constructor(private world: World, assets: GameAssets, private flora: SeaFlora) {
    this.splat = assets.splat; this.mapSize = assets.mapSize;
    const swim = (id: string, geo: THREE.BufferGeometry, cap: number, len: number, motion: Motion, o: Partial<Swimmer> & { sheen?: number; opacity?: number; glow?: number; pace?: [number, number]; pattern?: 'scutes'; skin?: THREE.Texture; plain?: THREE.BufferGeometry }) => {
      const mat = seaMaterial({ motion, twoSided: true, sheen: o.sheen ?? 0.35, opacity: o.opacity, glow: o.glow, caustics: 0.8, pattern: o.pattern, skin: o.skin });
      const make = (g: THREE.BufferGeometry, name: string) => {
        const mesh = new THREE.InstancedMesh(g, mat, cap), a = new Float32Array(cap * 4);
        for (let i = 0; i < cap; i++) a.set([0, 0.3, 6.283 / (len * 1.25), len * 0.1], i * 4);
        const inst = new THREE.InstancedBufferAttribute(a, 4);
        inst.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aInst', inst);
        mesh.count = 0; mesh.frustumCulled = false; mesh.name = name;
        if (o.opacity !== undefined && o.opacity < 1) mesh.renderOrder = 11;      // after the surface of the sea (10)
        this.group.add(mesh);
        return mesh;
      };
      const mesh = make(geo, `sea-${id}`), far = o.plain ? make(o.plain, `sea-${id}-far`) : null;
      this.swimmers[id] = { id, mesh, n: 0, far, nf: 0, len, pace: o.pace ?? [0.25, 0.5], group: [1, 1], spread: [1, 0.5], roam: 0, speed: 0.6, lively: 1, shy: 1.6, size: [0.85, 1.2], ...o };
    };
    const F = (id: keyof typeof FISH, cap: number, o: Partial<Swimmer> & { sheen?: number; pace?: [number, number] }) => swim(id, fish(FISH[id]), cap, FISH[id].len, 'fish', { ...o, skin: fishSkin(FISH[id]), plain: fish(FISH[id], true) });
    F('clown', 60, { group: [2, 3], spread: [0.32, 0.16], lively: 1.5, shy: 0.5, size: [0.8, 1.2], sheen: 0.15 });
    F('chromis', 420, { group: [14, 30], spread: [1.5, 0.9], lively: 1.3, shy: 1.4, pace: [0.4, 0.7] });
    F('sergeant', 160, { group: [7, 14], spread: [1.8, 0.8], roam: 5, speed: 0.55, shy: 1.6 });
    F('yellowTang', 110, { group: [4, 9], spread: [1.6, 0.6], roam: 7, speed: 0.6, shy: 1.6 });
    F('blueTang', 80, { group: [3, 6], spread: [1.5, 0.6], roam: 9, speed: 0.7, shy: 1.6 });
    F('butterfly', 70, { group: [2, 2], spread: [0.6, 0.25], roam: 5, speed: 0.4, shy: 1.4 });
    F('angel', 40, { group: [1, 2], spread: [0.7, 0.3], roam: 7, speed: 0.4, shy: 1.5, pace: [0.15, 0.3] });
    F('parrot', 40, { group: [1, 3], spread: [1.3, 0.4], roam: 11, speed: 0.6, shy: 2, pace: [0.15, 0.3] });
    F('sardine', 520, { group: [60, 120], spread: [3.4, 1.5], roam: 20, speed: 1.5, lively: 0.7, shy: 2.6, sheen: 0.9, pace: [0.5, 0.8] });
    F('jack', 60, { group: [5, 9], spread: [2.6, 0.9], roam: 28, speed: 2.1, lively: 0.5, shy: 2.5, sheen: 0.8, pace: [0.3, 0.5] });
    F('grouper', 12, { group: [1, 1], spread: [0.5, 0.2], roam: 6, speed: 0.25, lively: 0.4, shy: 2, pace: [0.05, 0.12], sheen: 0.1 });
    F('shark', 4, { group: [1, 1], spread: [0.5, 0.2], roam: 34, speed: 1.25, lively: 0.3, shy: 3.5, pace: [0.08, 0.14], sheen: 0.2 });
    swim('turtle', turtle(), 10, 1.0, 'flipper', { pattern: 'scutes', group: [1, 1], spread: [0.4, 0.3], roam: 16, speed: 0.75, lively: 0.3, shy: 0, size: [0.85, 1.25], sheen: 0.1, pace: [0.2, 0.35] });
    swim('manta', manta(), 6, 3.0, 'wing', { skin: mantaSkin(), group: [1, 2], spread: [5, 1.5], roam: 40, speed: 1.4, lively: 0.25, shy: 0, size: [0.85, 1.15], sheen: 0.1, pace: [0.3, 0.45] });
    swim('jelly', jellyfish(), 90, 0.5, 'jelly', { group: [5, 12], spread: [5, 3], roam: 6, speed: 0.12, lively: 0.25, shy: 0.6, size: [0.6, 1.5], opacity: 0.6, glow: 0.3, sheen: 0.3 });
    swim('jellyGlow', jellyfish(), 60, 0.5, 'jelly', { group: [6, 12], spread: [7, 5], roam: 5, speed: 0.1, lively: 0.2, shy: 0.6, size: [0.7, 1.7], opacity: 0.7, glow: 1.6, sheen: 0.3 });

    const crawl = (id: string, geo: THREE.BufferGeometry, cap: number, o: Partial<Crawler>) => {
      const mesh = new THREE.InstancedMesh(geo, seaMaterial({ motion: 'legs', twoSided: true, pattern: 'armour' }), cap);
      const a = new Float32Array(cap * 4);
      for (let i = 0; i < cap; i++) a.set([hash2(i, 3, 9) * 6.283, 0, o.sideways ? 1 : 0, 1], i * 4);
      const inst = new THREE.InstancedBufferAttribute(a, 4);
      inst.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aInst', inst);
      mesh.count = 0; mesh.frustumCulled = false; mesh.name = `sea-${id}`; mesh.castShadow = true; mesh.receiveShadow = true;
      this.group.add(mesh);
      this.crawlers[id] = { id, mesh, inst, n: 0, sideways: false, size: [0.2, 0.3], range: 2.5, period: 6, digs: false, ...o };
    };
    crawl('crabRed', crab(rgb(0xc8401c, 1.1), rgb(0xf0d8b8), rgb(0xe85a20, 1.1)), 50, { sideways: true, size: [0.2, 0.34], range: 3, period: 6 });
    crawl('crabBlue', crab(rgb(0x4a6a88), rgb(0xe8e4d0), rgb(0x2a78d8, 1.15)), 40, { sideways: true, size: [0.22, 0.36], range: 4, period: 5 });
    crawl('crabSand', crab(rgb(0xd8c49a, 1.1), rgb(0xf4ecd8), rgb(0xf0e0b8, 1.1)), 60, { sideways: true, size: [0.13, 0.22], range: 5, period: 4, digs: true });
    crawl('shrimp', shrimp({ body: rgb(0xe03828, 1.1), stripe: [1.3, 1.3, 1.25], stout: 1, feelers: 1.3 }), 80, { size: [0.14, 0.2], range: 0.7, period: 3.5 });
    crawl('shrimpPink', shrimp({ body: rgb(0xf2a0a0, 1.1), stout: 0.9, feelers: 1 }), 80, { size: [0.12, 0.18], range: 0.9, period: 3 });
    crawl('lobster', shrimp({ body: rgb(0xb85a2a), stout: 1.6, feelers: 1.7, spots: true }), 30, { size: [0.42, 0.6], range: 3, period: 9 });
  }

  private isBeach(x: number, z: number): boolean {
    const s = this.mapSize, half = this.world.half;
    const i = Math.min(s - 1, Math.max(0, ((x + half) / this.world.size * s) | 0)), j = Math.min(s - 1, Math.max(0, ((z + half) / this.world.size * s) | 0));
    const o = (j * s + i) * 4;
    return this.splat[o] > 170 && this.splat[o + 2] < 60;
  }

  /** Who lives in a cell: decided once from the sea floor there. */
  private populate(cx: number, cz: number): CellLife {
    const w = this.world, life: CellLife = { groups: [], critters: [] }, r = cellRandom(cx, cz, 1700), S = this.swimmers, C = this.crawlers;
    const x0 = cx * CELL, z0 = cz * CELL;
    const add = (id: string, x: number, y: number, z: number, glow = false) => {
      const sp = S[id];
      life.groups.push({ sp, x, y, z, n: Math.round(sp.group[0] + (sp.group[1] - sp.group[0]) * r()), seed: Math.floor(r() * 1e6), tilt: r() * 6.283, dir: r() < 0.5 ? 1 : -1, glow });
    };
    if (Math.hypot(x0 + CELL / 2, z0 + CELL / 2) > 800) return life;
    // ---- swimmers: three tries at a home for a group
    for (let k = 0; k < 3; k++) {
      const x = x0 + r() * CELL, z = z0 + r() * CELL, u = r(), v = r();
      const d = -w.terrainAt(x, z);
      if (d < 2.2) continue;
      const rock = seaRockAt(x, z);
      const mid = -(1.2 + (d - 2.2) * (0.3 + 0.4 * v));           // somewhere between the surface and the bottom
      if (rock > 0.4 && d < 18) {
        const low = -d + 1.1 + v * 1.6;
        if (u < 0.3) add('chromis', x, low - 0.3, z);
        else if (u < 0.45) add('sergeant', x, low + 0.6, z);
        else if (u < 0.58) add('yellowTang', x, low + 0.3, z);
        else if (u < 0.69) add('blueTang', x, low + 0.5, z);
        else if (u < 0.8) add('butterfly', x, low, z);
        else if (u < 0.88) add('parrot', x, low, z);
        else if (u < 0.95) add('angel', x, low + 0.2, z);
        else add('turtle', x, Math.max(low, -6), z);
      } else if (d >= 14) {
        const trench = d > 60;
        if (trench) { if (u < 0.75) add('jellyGlow', x, -d + 6 + v * 16, z, true); else add('grouper', x, -d + 1.5, z); }
        else if (u < 0.22) add('sardine', x, Math.max(mid, -16), z);
        else if (u < 0.34) add('jack', x, Math.max(mid, -20), z);
        else if (u < 0.42) add('jelly', x, Math.max(mid, -12), z);
        else if (u < 0.5 && rock > 0.3) add('grouper', x, -d + 1.4, z);
        else if (u < 0.525) add('shark', x, Math.max(-d + 4, -26), z);
        else if (u > 0.585 && u < 0.63 && d > 24) add('manta', x, Math.max(-d + 9, -24), z);
        else if (u < 0.7) add('angel', x, -d + 2, z);
      } else if (rock < 0.25) {
        if (u < 0.1) add('turtle', x, Math.max(-d + 1.5, -5), z);
        else if (u < 0.22) add('sardine', x, mid, z);
        else if (u < 0.3 && d > 5) add('jelly', x, mid, z);
        else if (u < 0.36) add('sergeant', x, -d + 1.5, z);
      }
    }
    for (const q of this.homes) if (Math.floor(q.x / CELL) === cx && Math.floor(q.z / CELL) === cz) add(q.kind, q.x, q.y, q.z);
    // clownfish keep to their anemones
    for (const a of this.flora.anemonesIn(cx, cz)) add('clown', a.x, a.y + 0.3 * a.scale + 0.12, a.z);
    // the blue hole has its own jellyfish, glowing in the dark below
    const h = SEA_SITES.blueHole;
    if (Math.floor(h.x / CELL) === cx && Math.floor(h.z / CELL) === cz) { add('jellyGlow', h.x, -30, h.z, true); add('jelly', h.x, -12, h.z); }

    // ---- crawlers: crabs on the beach and the bottom, shrimps on the reef, lobsters deeper down
    for (let k = 0; k < 14; k++) {
      const x = x0 + r() * CELL, z = z0 + r() * CELL, u = r(), y = w.terrainAt(x, z);
      if (w.terrainSteepAt(x, z) < 0.8) continue;
      const put = (id: string) => { const sp = C[id]; life.critters.push({ sp, x, z, seed: Math.floor(r() * 1e6), scale: sp.size[0] + (sp.size[1] - sp.size[0]) * r() }); };
      if (y > 0.25 && y < 1.9) { if (u < 0.5 && this.isBeach(x, z) && !w.isClear(x, z, 2)) put('crabSand'); continue; }
      if (y > -0.4) continue;
      const rock = seaRockAt(x, z), d = -y;
      if (rock > 0.4) {
        if (u < 0.3 && d < 26) put('shrimp'); else if (u < 0.52 && d < 26) put('shrimpPink'); else if (u < 0.7) put('crabRed'); else if (u < 0.82 && d > 9) put('lobster');
      } else if (u < 0.16 && d < 22) put('crabBlue');
      else if (u < 0.22 && d < 6) put('crabSand');
    }
    return life;
  }

  private m = new THREE.Matrix4();
  private f = new THREE.Vector3(); private rt = new THREE.Vector3(); private u2 = new THREE.Vector3();

  /** Put every animal near the camera where it is at this moment. `diver` is the swimmer they keep clear of (or null). */
  update(time: number, cam: THREE.Vector3, underwater: boolean, diver: THREE.Vector3 | null): void {
    const w = this.world;
    for (const id in this.swimmers) { const s = this.swimmers[id]; s.n = s.nf = 0; }
    this.eye = cam;
    for (const id in this.crawlers) this.crawlers[id].n = 0;
    this.rideCount = 0;
    const tamed = this.tamed;
    if (tamed) { tamed.home = null; this.write(this.swimmers[tamed.kind], tamed.pos.x, tamed.pos.y, tamed.pos.z, tamed.dir.x, tamed.dir.y, tamed.dir.z, tamed.scale, tamed.seed, tamed.beat); }
    const lure = this.lure;
    let pull = 0;
    if (lure) { if (time > lure.until + 3) this.lure = null; else pull = Math.min(1, (time - lure.from) / 2.5) * Math.min(1, Math.max(0, (lure.until + 3 - time) / 3)); }
    const reach = underwater ? 66 : cam.y < 30 ? 34 : 0, crawlReach = cam.y < 30 ? 36 : 0;
    const ccx = Math.floor(cam.x / CELL), ccz = Math.floor(cam.z / CELL), span = Math.ceil(Math.max(reach, crawlReach) / CELL);
    const thin = Math.min(1, 0.25 + 0.75 * this.density);
    let made = 0;
    for (let a = -span; a <= span && span > 0; a++) for (let b = -span; b <= span; b++) {
      const key = `${ccx + a},${ccz + b}`;
      let cell = this.cells.get(key);
      if (!cell) { if (made++ >= 2) continue; cell = this.populate(ccx + a, ccz + b); this.cells.set(key, cell); }
      // ---------------------------------------------------------------- swimmers
      for (const g of cell.groups) {
        const sp = g.sp, dist = Math.hypot(g.x - cam.x, g.z - cam.z);
        if (dist > reach + sp.roam || sp.n >= sp.mesh.instanceMatrix.count) continue;
        // the middle of the group goes round its home on a tilted oval
        let cx = g.x, cy = g.y, cz = g.z, vx = 0, vy = 0, vz = 0;
        if (sp.roam > 0) {
          const om = (sp.speed / sp.roam) * g.dir, th = time * om + g.seed, ct = Math.cos(g.tilt), st = Math.sin(g.tilt);
          const ox = Math.cos(th) * sp.roam, oz = Math.sin(th) * sp.roam * 0.62, dox = -Math.sin(th) * sp.roam * om, doz = Math.cos(th) * sp.roam * 0.62 * om;
          cx += ox * ct - oz * st; cz += ox * st + oz * ct; vx = dox * ct - doz * st; vz = dox * st + doz * ct;
          const bob = sp.spread[1] * 0.8;
          cy += Math.sin(th * 2 + g.seed) * bob; vy = Math.cos(th * 2 + g.seed) * bob * 2 * om;
        }
        // keep the whole group between the bottom and the surface
        const floor = this.bottom(cx, cz) + sp.len * 0.5 + 0.35 + sp.spread[1] * 0.5;
        if (cy < floor) cy = floor;
        const roof = -0.5 - sp.len * 0.3;
        if (cy > roof) cy = roof;
        if (floor > roof) continue;                     // too shallow here just now
        const n = Math.max(1, Math.round(g.n * (g.n > 3 ? thin : 1)));
        const capN = sp.mesh.instanceMatrix.count;
        for (let i = 0; i < n && sp.n < capN; i++) {
          const h1 = hash2(i, g.seed, 1), h2 = hash2(i, g.seed, 2), h3 = hash2(i, g.seed, 3), h4 = hash2(i, g.seed, 4), h5 = hash2(i, g.seed, 5);
          const ax = sp.spread[0] * (0.35 + 0.65 * h1), ay = sp.spread[1] * (0.3 + 0.7 * h2), az = sp.spread[0] * (0.35 + 0.65 * h3);
          const w1 = (0.25 + 0.5 * h4) * sp.lively, w2 = (0.2 + 0.45 * h5) * sp.lively, w3 = (0.25 + 0.5 * h1 * h5 + 0.2 * h2) * sp.lively;
          const p1 = h2 * 40, p2 = h3 * 40, p3 = h4 * 40;
          let x = cx + ax * Math.sin(time * w1 + p1), y = cy + ay * Math.sin(time * w2 + p2), z = cz + az * Math.sin(time * w3 + p3);
          let fx = vx + ax * w1 * Math.cos(time * w1 + p1), fy = vy + ay * w2 * Math.cos(time * w2 + p2), fz = vz + az * w3 * Math.cos(time * w3 + p3);
          // small fish crowd round what is laid out for them, each on a ring of its own
          let called = 0;
          if (lure && pull > 0 && sp.len < 0.5 && sp.shy > 0) {
            const dl = Math.hypot(x - lure.x, y - lure.y, z - lure.z);
            called = pull * Math.min(1, Math.max(0, (lure.reach - dl) / (lure.reach * 0.35)));
            if (called > 0) {
              const rr = lure.ring * (0.45 + 0.75 * h1), om = (0.9 + 0.7 * h2) * (h5 < 0.5 ? 1 : -1) / Math.max(1, lure.ring * 0.7), th = time * om + h3 * 6.283, e = called * called * (3 - 2 * called);
              const lx = lure.x + Math.cos(th) * rr, lz = lure.z + Math.sin(th) * rr, ly = lure.y + (h4 - 0.5) * lure.ring * 0.7 + 0.12 * Math.sin(time * 1.7 + h1 * 9);
              x += (lx - x) * e; y += (ly - y) * e; z += (lz - z) * e;
              fx += (-Math.sin(th) * rr * om - fx) * e; fz += (Math.cos(th) * rr * om - fz) * e; fy *= 1 - e;
            }
          }
          // make way for the diver
          if (diver && sp.shy > 0 && called < 0.5) {
            const dx = x - diver.x, dy = y - (diver.y + 0.6), dz = z - diver.z, dd = Math.hypot(dx, dy, dz);
            if (dd < sp.shy && dd > 1e-3) { const push = (sp.shy - dd) * 0.9 / dd; x += dx * push; y += dy * push * 0.6; z += dz * push; fx += dx * push * 2; fz += dz * push * 2; }
          }
          const ground = this.bottom(x, z) + sp.len * 0.35 + 0.12;
          if (ground > 0.2) continue;                                // a wall: it has gone round the corner
          if (y < ground) y = ground;
          if (y > roof) y = roof;
          let fl = Math.hypot(fx, fy, fz);
          if (fl < 1e-4) { fx = Math.cos(g.tilt); fz = Math.sin(g.tilt); fy = 0; fl = 1; }
          fx /= fl; fy /= fl; fz /= fl;
          const sc = sp.size[0] + (sp.size[1] - sp.size[0]) * h3, big = sp.id === 'turtle' || sp.id === 'manta';
          if (big) {
            const id = `${key}:${g.seed}:${i}`;
            if (tamed && tamed.key === id) { tamed.home = { x, y, z }; continue; }
            if (this.rideCount < 12) {
              let ride = this.rides[this.rideCount];
              if (!ride) { ride = { kind: sp.id, pos: new THREE.Vector3(), dir: new THREE.Vector3(), key: '', scale: 1, seed: 0 }; this.rides[this.rideCount] = ride; }
              ride.kind = sp.id; ride.pos.set(x, y, z); ride.dir.set(fx, fy, fz); ride.key = id; ride.scale = sc; ride.seed = g.seed + i;
              this.rideCount++;
            }
          }
          this.write(sp, x, y, z, fx, fy, fz, sc, g.seed + i, 0);
        }
      }
      // ---------------------------------------------------------------- crawlers
      for (const c of cell.critters) {
        const sp = c.sp;
        if (Math.hypot(c.x - cam.x, c.z - cam.z) > Math.min(crawlReach, 8 + sp.size[1] * 90) || sp.n >= sp.mesh.instanceMatrix.count) continue;
        if (thin < 1 && hash2(c.seed, 3, 5) > thin) continue;
        // walk from one random spot near home to the next, with a rest at each
        const T = sp.period * (0.75 + 0.5 * hash2(c.seed, 1, 1)), q = time / T + hash2(c.seed, 2, 1) * 9, leg = Math.floor(q), u = q - leg;
        const spot = (k: number, out: number[]) => { const a = hash2(c.seed, k, 11) * 6.283, d = Math.sqrt(hash2(c.seed, k, 12)) * sp.range; out[0] = c.x + Math.cos(a) * d; out[1] = c.z + Math.sin(a) * d; };
        spot(leg - 1, P0); spot(leg, P1); spot(leg + 1, P2);
        const go = u < 0.55 ? u / 0.55 : 1, e = go * go * (3 - 2 * go);
        let x = P1[0] + (P2[0] - P1[0]) * e, z = P1[1] + (P2[1] - P1[1]) * e;
        let moving = u < 0.55 ? Math.min(1, 4 * go * (1 - go) + 0.25) : 0;
        // which way it faces: along this leg, turning from the last one as it sets off
        const yawOf = (ax: number, az: number, bx: number, bz: number) => (sp.sideways ? Math.atan2(-(bz - az), bx - ax) : Math.atan2(bx - ax, bz - az));
        const y0 = yawOf(P0[0], P0[1], P1[0], P1[1]), y1 = yawOf(P1[0], P1[1], P2[0], P2[1]);
        let turn = Math.atan2(Math.sin(y1 - y0), Math.cos(y1 - y0));
        if (sp.sideways && Math.abs(turn) > Math.PI / 2) turn -= Math.sign(turn) * Math.PI;      // a crab goes either way without turning round
        let yaw = y0 + turn * Math.min(1, go * 5), sink = 0;
        if (diver) {
          const dx = x - diver.x, dz = z - diver.z, dd = Math.hypot(dx, dz), near = sp.digs ? 2.4 : 1.7;
          if (dd < near && Math.abs(diver.y - w.terrainAt(x, z)) < 2.5) {
            const k = 1 - dd / near;
            if (sp.digs) { sink = Math.min(1, k * 2.2); moving = Math.max(moving, 0.6 * (1 - sink)); }
            else { x += (dx / (dd || 1)) * k * 1.3; z += (dz / (dd || 1)) * k * 1.3; moving = 1; }
          }
        }
        const gy = w.terrainAt(x, z);
        if (c.sp.id !== 'crabSand' && gy > -0.25) continue;                    // sea animals do not come out on the beach
        const sc = c.scale;
        const o = sp.n * 16, arr = sp.mesh.instanceMatrix.array as Float32Array, cy2 = Math.cos(yaw), sy2 = Math.sin(yaw);
        arr[o] = cy2 * sc; arr[o + 1] = 0; arr[o + 2] = -sy2 * sc; arr[o + 3] = 0;
        arr[o + 4] = 0; arr[o + 5] = sc; arr[o + 6] = 0; arr[o + 7] = 0;
        arr[o + 8] = sy2 * sc; arr[o + 9] = 0; arr[o + 10] = cy2 * sc; arr[o + 11] = 0;
        arr[o + 12] = x; arr[o + 13] = gy - sink * sc * 0.42; arr[o + 14] = z; arr[o + 15] = 1;
        (sp.inst.array as Float32Array)[sp.n * 4 + 1] = moving;
        sp.n++;
      }
    }
    for (const id in this.swimmers) { const s = this.swimmers[id]; s.mesh.count = s.n; s.mesh.visible = s.n > 0 && (underwater || !id.startsWith('jelly')); if (s.n) { s.mesh.instanceMatrix.needsUpdate = true; s.mesh.geometry.getAttribute('aInst').needsUpdate = true; }
      if (s.far) { s.far.count = s.nf; s.far.visible = s.nf > 0; if (s.nf) { s.far.instanceMatrix.needsUpdate = true; s.far.geometry.getAttribute('aInst').needsUpdate = true; } } }
    for (const id in this.crawlers) { const s = this.crawlers[id]; s.mesh.count = s.n; s.mesh.visible = s.n > 0; if (s.n) { s.mesh.instanceMatrix.needsUpdate = true; s.inst.needsUpdate = true; } }
    this.rides.length = this.rideCount;
    if (this.cells.size > 600) for (const [key] of this.cells) { const [a, b] = key.split(',').map(Number); if (Math.hypot(a - ccx, b - ccz) * CELL > 400) this.cells.delete(key); }
    void up;
  }

  /** One more animal of a kind, facing (fx, fy, fz). `seed` gives it a beat of its own that stays with it whatever its place in the list. */
  private write(sp: Swimmer, x: number, y: number, z: number, fx: number, fy: number, fz: number, sc: number, seed: number, beat: number): void {
    const e = this.eye, away = Math.hypot(x - e.x, y - e.y, z - e.z), plain = sp.far && away > sp.len * 45 + 6 ? sp.far : null, slot = plain ? sp.nf : sp.n;
    const mesh = plain ?? sp.mesh, arr = mesh.instanceMatrix.array as Float32Array;
    if (slot * 16 >= arr.length) return;
    const lim = beat > 0 ? 0.9 : 0.55;
    fy = Math.max(-lim, Math.min(lim, fy));
    const hl = Math.hypot(fx, fz) || 1, k = Math.sqrt(1 - fy * fy) / hl;
    fx *= k; fz *= k;
    // right = up × forward, up' = forward × right
    let rx = fz, rz = -fx; const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;
    const ux = fy * rz, uy = fz * rx - fx * rz, uz = -fy * rx, o = slot * 16;
    arr[o] = rx * sc; arr[o + 1] = 0; arr[o + 2] = rz * sc; arr[o + 3] = 0;
    arr[o + 4] = ux * sc; arr[o + 5] = uy * sc; arr[o + 6] = uz * sc; arr[o + 7] = 0;
    arr[o + 8] = fx * sc; arr[o + 9] = fy * sc; arr[o + 10] = fz * sc; arr[o + 11] = 0;
    arr[o + 12] = x; arr[o + 13] = y; arr[o + 14] = z; arr[o + 15] = 1;
    const a = mesh.geometry.getAttribute('aInst').array as Float32Array, q = (seed * 0.618034) % 1;
    a[slot * 4] = (seed * 2.399) % 6.283 + beat * 3; a[slot * 4 + 1] = sp.pace[0] + (sp.pace[1] - sp.pace[0]) * q;
    if (plain) sp.nf++; else sp.n++;
  }

  /** Animals drawn right now. */
  get drawn(): number {
    let n = 0;
    for (const id in this.swimmers) n += this.swimmers[id].n + this.swimmers[id].nf;
    for (const id in this.crawlers) n += this.crawlers[id].n;
    return n;
  }
  /** How many of one kind are drawn (tests). */
  count(id: string): number { const s = this.swimmers[id]; return s ? s.n + s.nf : this.crawlers[id]?.n ?? 0; }
  /** The first instance of a kind: where it is (tests and close-ups). */
  where(id: string, index = 0): THREE.Vector3 | null {
    const s = this.swimmers[id] ?? this.crawlers[id];
    if (!s || s.n <= index) return null;
    const a = s.mesh.instanceMatrix.array as Float32Array;
    return new THREE.Vector3(a[index * 16 + 12], a[index * 16 + 13], a[index * 16 + 14]);
  }
}
const P0 = [0, 0], P1 = [0, 0], P2 = [0, 0];
