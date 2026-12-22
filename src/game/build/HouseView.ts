import type { Hold } from '../../player/Touch';
import * as THREE from 'three';
import { buildHull, hullAt, type Hull } from '../../world/Hull';
import { Leaf, turnLeaf } from '../../world/Leaf';
import type { PlacedHull, World } from '../../world/World';
import type { Player } from '../../player/Player';
import type { Models } from '../play/kit';
import { H, ITEMS, U, WALL_LOOKS } from './catalog';
import type { Crowns } from './Crowns';
import { DIR, cellOf, mid, type Item, type Piece, type Placed, type Plan } from './Plan';

const FINISHED = ['bWall', 'bWindow', 'bDoorway', 'bFillL', 'bFillR', 'bFillM', 'bFillH'].flatMap((n) => ['timber', 'plaster', 'paint'].map((f) => `${n}_${f}`));
const ROOFED = ['bSlope', 'bGable', 'bHip', 'bVergeE', 'bVergeW', 'bVergeM', 'bRidge', 'bRidgeEnd'].flatMap((n) => ['thatch', 'shingle'].map((f) => `${n}_${f}`));
const FRAME = ['bFloor', 'bStilt', 'bPost', 'bBeam', 'bNewel', 'bRail', 'bStairs', 'bSteps', 'bDoor'];
const FURNITURE = Object.values(ITEMS).map((d) => d.model);

/** The most pieces and pieces of furniture there can be; the drawing buffers are made for this many. */
export const MAX_PIECES = 480, MAX_ITEMS = 120;
/** Parts that give way: nothing to bump into (see Dressing). */
const SOFT = /^(canvas|cloth|net|glow|frond)|-deco$/;
/** Not worth a collision shape, or lying flat. */
const NO_HULL = /^(bRug|bVerge|bRidge)/;
/** The camera passes these by (not the posts: without them there is a slit at the end of every wall). */
const THIN = /^(bRail|bNewel|bStilt|bBeam|bSteps|bStairs|bDoor$|bBed|bTable|bChair|bArmchair|bDresser|bKitchen|bLamp|bPlant|bShelf|bVase|bShipLamp|bGlobe|bTeaTable|bRocker|bShipModel|bGramophone)/;

interface Batch { meshes: THREE.InstancedMesh[]; cap: number; n: number; indoor: boolean }
/** How a door hangs: turned about its hinges by `at` (0 shut, 1 open). */
interface Hung { p: Piece; at: number; hull: PlacedHull | null; shown: boolean; leaf: Leaf }
export const HINGE = -0.565, SWING = 1.75;
/** the leaf of scenery_build.py */
const WIDE = 1.147, TALL = 2;

const STIR = new THREE.Matrix4();

/** Draws the houses in batches (one per model, made once for the largest house there can be) and keeps their collision. */
export class HouseView {
  readonly group = new THREE.Group();
  private batches = new Map<string, Batch>();
  private hulls = new Map<string, Hull | null>();
  private standing: PlacedHull[] = [];
  /** what a collision shape belongs to */
  readonly owner = new Map<PlacedHull, Piece | Item | null>();
  private placed: Placed[] = [];
  private leaves = new Map<Piece, Hung>();
  private born = new Map<Piece | Item, number>();
  private moving = 0;
  private time = 0;
  private filledAt = new THREE.Vector3(1e9, 0, 0);
  private glowLevel = { value: 0 };
  private pools: THREE.InstancedMesh;
  private lampAttr: THREE.InstancedBufferAttribute;
  private toWarm: string[] = [];
  /** which copy in its batch a piece of furniture is */
  private slots = new Map<Item, number>();

  constructor(private world: World, private models: Models) {
    for (const name of [...FRAME, ...FINISHED, ...ROOFED, ...FURNITURE]) {
      const indoor = FURNITURE.includes(name), cap = indoor ? MAX_ITEMS : name === 'bPost' || name === 'bStilt' || name === 'bNewel' || name === 'bBeam' ? MAX_PIECES * 2 : MAX_PIECES;
      const meshes = models.spawnMany(name, cap);
      for (const m of meshes) { m.count = 0; m.visible = false; this.group.add(m); }
      this.batches.set(name, { meshes, cap, n: 0, indoor });
      if (!NO_HULL.test(name)) this.toWarm.push(name);
    }
    // lamplight: sheets of light over the floor, walls and ceiling of every cell that a lamp can reach
    const quad = new THREE.PlaneGeometry(1, 1), cap = 900;
    this.lampAttr = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    quad.setAttribute('aLamp', this.lampAttr);
    this.pools = new THREE.InstancedMesh(quad, new THREE.ShaderMaterial({
      uniforms: { uLevel: this.glowLevel },
      vertexShader: /* glsl */ `
        attribute vec4 aLamp; varying vec3 vAt; varying vec3 vN; varying vec3 vHole;
        void main() { vec4 p = instanceMatrix * vec4(position, 1.0); vAt = aLamp.xyz - p.xyz; vHole = vec3(position.xy, aLamp.w); vN = normalize(mat3(instanceMatrix) * vec3(0.0, 0.0, 1.0)); gl_Position = projectionMatrix * modelViewMatrix * p; }`,
      fragmentShader: /* glsl */ `
        uniform float uLevel; varying vec3 vAt; varying vec3 vN; varying vec3 vHole;
        void main() {
          float d = length(vAt), f = clamp(1.0 - d / 5.2, 0.0, 1.0), face = 0.35 + 0.65 * max(0.0, dot(vAt / d, normalize(vN)));
          // a window or a doorway in this wall: next to nothing to shine on
          if (vHole.z > 0.5 && abs(vHole.x) < 0.198 && vHole.y < 0.266 && (vHole.z > 1.5 || vHole.y > -0.146)) face *= 0.1;
          gl_FragColor = vec4(vec3(1.0, 0.68, 0.36) * uLevel * face * f * f / (0.45 + 0.3 * d * d), 1.0);
        }`, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    }), cap);
    this.pools.count = 0; this.pools.frustumCulled = false; this.pools.renderOrder = 3; this.pools.visible = false;
    this.group.add(this.pools);
  }

  /** Give every batch one copy for the warm-up frames, so that its shaders are ready (see Game.prewarm). Returns the undo. */
  warm(): () => void {
    const all = [...this.batches.values()].flatMap((b) => b.meshes).concat(this.pools), was = all.map((m) => [m.count, m.visible] as const);
    for (const m of all) { m.count = Math.max(1, m.count); m.visible = true; }
    return () => all.forEach((m, k) => { m.count = was[k][0]; m.visible = was[k][1]; });
  }

  hullOf(name: string): Hull | null {
    let h = this.hulls.get(name);
    if (h === undefined) { h = NO_HULL.test(name) ? null : buildHull(this.models.parts(name), (p) => !SOFT.test(p.key)); this.hulls.set(name, h); }
    return h;
  }

  /** Works out one collision shape that has not been needed yet; false when all are there. */
  warmHull(): boolean {
    while (this.toWarm.length) { const n = this.toWarm.pop()!; if (!this.hulls.has(n)) { this.hullOf(n); return true; } }
    return false;
  }

  /** Mark something as just placed: it drops into its place. */
  drop(p: Piece | Item, time: number): void { this.born.set(p, time); this.moving = Math.max(this.moving, time + 0.45); }

  /** The plan has changed: new models, new collision. */
  rebuild(plan: Plan, time: number): void {
    this.placed = plan.derive();
    for (const t of plan.items) this.placed.push({ name: ITEMS[t.k].model, x: t.x, y: t.y, z: t.z, yaw: t.a, tint: ITEMS[t.k].looks[t.l]?.c ?? 0xffffff, of: t });
    for (const h of this.standing) this.world.removeHull(h);
    for (const l of this.leaves.values()) if (l.hull) this.world.removeHull(l.hull);
    this.standing.length = 0; this.owner.clear();
    for (const q of this.placed) {
      const hull = this.hullOf(q.name);
      if (!hull) continue;
      const inst = this.world.addHull('build', hull, q.x, q.y, q.z, q.yaw, 1, !THIN.test(q.name));
      this.standing.push(inst); this.owner.set(inst, q.of);
    }
    const old = this.leaves;
    for (const l of old.values()) this.world.leaves.delete(l.leaf);
    this.leaves = new Map();
    for (const p of plan.pieces) if (p.k === 'door') {
      const l: Hung = { p, at: old.get(p)?.at ?? (p.open ? 1 : 0), hull: null, shown: !!p.open, leaf: new Leaf(p.y, p.y + TALL) };
      this.leaves.set(p, l);
      this.lay(l, l.at);
      this.world.leaves.add(l.leaf);
      if (l.at === (p.open ? 1 : 0)) this.hangLeaf(l);
    }
    for (const p of this.born.keys()) if (time - this.born.get(p)! > 1) this.born.delete(p);
    this.lightPools(plan);
    this.fill(time);
  }

  private dropLeaf(l: Hung): void {
    if (l.hull) { this.world.removeHull(l.hull); this.owner.delete(l.hull); l.hull = null; }
  }

  /** The solid leaf goes where the drawn one is. */
  private lay(l: Hung, at: number): void {
    const a = this.leafAt(l.p, at * at * (3 - 2 * at));
    l.leaf.set(a.x, a.z, a.x + Math.cos(a.yaw) * WIDE, a.z - Math.sin(a.yaw) * WIDE);
  }

  /** The shape of a door at rest (also what is pointed at to pull it down); while it swings only its `leaf` is solid (see update). */
  private hangLeaf(l: Hung): void {
    this.dropLeaf(l);
    const hull = this.hullOf('bDoor'), m = this.leafAt(l.p, l.p.open ? 1 : 0);
    l.hull = hull && this.world.addHull('build', hull, m.x, m.y, m.z, m.yaw, 1, false);
    if (l.hull) this.owner.set(l.hull, l.p);
    l.shown = !!l.p.open;
  }

  /** The leaf hangs on the inside of the frame, so that it lies clear of the opening when it stands open. */
  leafAt(p: Piece, at: number): { x: number; y: number; z: number; yaw: number } {
    const yaw = p.s * Math.PI / 2, c = Math.cos(yaw), s = Math.sin(yaw), hx = HINGE, hz = -0.03;
    const x = mid(p.i) + DIR[p.s][0] * U / 2 + hx * c + hz * s, z = mid(p.j) + DIR[p.s][1] * U / 2 - hx * s + hz * c;
    return { x, y: p.y, z, yaw: yaw + SWING * at };
  }

  /** The handle of a door, wherever it swings. */
  handle(p: Piece, from: THREE.Vector3): Hold | undefined { return this.leaves.get(p)?.leaf.handle(from, p.y + 1.0); }

  toggleDoor(p: Piece): void {
    p.open = !p.open;
    const l = this.leaves.get(p);
    if (l) this.dropLeaf(l);
  }

  // ------------------------------------------------------------------ drawing
  private fill(time: number): void {
    const cam = this.filledAt, white = new THREE.Color(1, 1, 1), tint = new THREE.Color(), m = new THREE.Matrix4(), off = new THREE.Color(0.22, 0.2, 0.19);
    for (const b of this.batches.values()) b.n = 0;
    this.slots.clear();
    const add = (name: string, x: number, y: number, z: number, yaw: number, color: number, of: Piece | Item | null, near: number) => {
      const b = this.batches.get(name);
      if (!b || b.n >= b.cap || Math.hypot(x - cam.x, z - cam.z) > near) return;
      const age = of ? time - (this.born.get(of) ?? -9) : 9, e = age < 0.32 ? 1 - age / 0.32 : 0;       // it comes down the last bit and settles
      m.makeRotationY(yaw).setPosition(x, y + 0.55 * e * e, z);
      const dark = !!of && 'on' in of && of.on === false;
      if (of && 'a' in of) this.slots.set(of, b.n);
      tint.setHex(color);
      for (const im of b.meshes) {
        im.setMatrixAt(b.n, m);
        im.setColorAt(b.n, im.userData.tinted ? tint : im.userData.key === 'glow' && dark ? off : white);
      }
      b.n++;
    };
    for (const q of this.placed) add(q.name, q.x, q.y, q.z, q.yaw, q.tint, q.of, q.of && 'a' in q.of ? 75 : 460);
    for (const l of this.leaves.values()) { const a = this.leafAt(l.p, l.at * l.at * (3 - 2 * l.at)), look = WALL_LOOKS[l.p.l] ?? WALL_LOOKS[0]; add('bDoor', a.x, a.y, a.z, a.yaw, look.d ?? look.c, l.p, 200); }
    for (const b of this.batches.values()) for (const im of b.meshes) {
      im.count = b.n; im.visible = b.n > 0;
      if (!b.n) continue;
      im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, b.n * 16); im.instanceMatrix.needsUpdate = true;
      im.instanceColor!.clearUpdateRanges(); im.instanceColor!.addUpdateRange(0, b.n * 3); im.instanceColor!.needsUpdate = true;
      im.computeBoundingSphere(); im.frustumCulled = true;
    }
  }

  /** Moves a piece of furniture, or only its parts of one kind, by `by` in its own space, until the next time it is asked. */
  stir(t: Item, by: THREE.Matrix4, key?: string): void {
    const n = this.slots.get(t), b = this.batches.get(ITEMS[t.k].model);
    if (n === undefined || !b || this.time < (this.born.get(t) ?? -9) + 0.35) return;
    const m = STIR.makeRotationY(t.a).setPosition(t.x, t.y, t.z).multiply(by);
    for (const im of b.meshes) if (!key || im.userData.key === key) { im.setMatrixAt(n, m); im.instanceMatrix.addUpdateRange(n * 16, 16); im.instanceMatrix.needsUpdate = true; }
  }

  private lightPools(plan: Plan): void {
    let n = 0;
    const m = new THREE.Matrix4(), e = new THREE.Euler(), size = new THREE.Vector3();
    for (const t of plan.items) {
      const light = ITEMS[t.k].light;
      if (!light || t.on === false) continue;
      const lx = t.x + Math.cos(t.a) * light[0], lz = t.z - Math.sin(t.a) * light[0], i = cellOf(t.x), j = cellOf(t.z);
      if (!plan.floor(i, j, t.y)) continue;
      const lit: [number, number][] = [[i, j]];
      for (let s = 0; s < 4; s++) { const a = i + DIR[s][0], b = j + DIR[s][1]; if (plan.floor(a, b, t.y) && !plan.wall(i, j, s, t.y)) lit.push([a, b]); }
      for (const [a, b] of lit) {
        if (n >= this.lampAttr.count) break;
        const lay = (x: number, y: number, z: number, nx: number, ny: number, nz: number, w: number, h: number, hole = 0) => {
          if (n >= this.lampAttr.count) return;
          e.set(ny ? -ny * Math.PI / 2 : 0, ny ? 0 : Math.atan2(nx, nz), 0);
          this.pools.setMatrixAt(n, m.makeRotationFromEuler(e).setPosition(x, y, z).scale(size.set(w, h, 1)));
          this.lampAttr.setXYZW(n++, lx, t.y + light[1], lz, hole);
        };
        lay(mid(a), t.y + 0.012, mid(b), 0, 1, 0, U, U);
        if (plan.floor(a, b, t.y + H)) lay(mid(a), t.y + H - 0.158, mid(b), 0, -1, 0, U, U);
        for (let s = 0; s < 4; s++) { const w = plan.wall(a, b, s, t.y); if (w) lay(mid(a) + DIR[s][0] * (U / 2 - 0.056), t.y + H / 2, mid(b) + DIR[s][1] * (U / 2 - 0.056), -DIR[s][0], 0, -DIR[s][1], U, H, w.k === 'window' ? 1 : w.k === 'door' ? 2 : 0); }
      }
    }
    this.pools.count = n; this.pools.instanceMatrix.needsUpdate = true; this.lampAttr.needsUpdate = true;
  }

  update(dt: number, time: number, cam: THREE.Vector3, hour: number, player: Player): void {
    this.time = time;
    const night = THREE.MathUtils.clamp(Math.max((hour - 17.2) / 1.2, (6.8 - hour) / 1.0), 0, 1);
    this.glowLevel.value = night * 0.6;
    this.pools.visible = this.pools.count > 0 && night > 0.004;
    if (!this.placed.length) return;
    let swing = false;
    for (const l of this.leaves.values()) {
      const to = l.p.open ? 1 : 0;
      if (l.at === to) continue;
      const b = player.pos, loose = player.state === 'ground' || player.state === 'air';
      l.at = turnLeaf(l.leaf, l.at, to, dt * 2.6, SWING * WIDE, (at) => this.lay(l, at), b, 0.3, loose ? (x, z) => this.world.roomBeside(x, z, 0.28, b.y, l.leaf) : undefined, DIR[l.p.s]);
      if (l.at === to) this.hangLeaf(l);
      swing = true;
    }
    const far = Math.hypot(cam.x - this.filledAt.x, cam.z - this.filledAt.z) > 12;
    if (far) this.filledAt.copy(cam);
    if (far || swing || time < this.moving) this.fill(time);
  }

  /** Would the leaf of this door, standing open, meet furniture or the open leaf of another door? */
  swings(p: Piece, furniture: (h: PlacedHull) => boolean): boolean {
    const a = this.leafAt(p, 1);
    if (!this.fits('bDoor', a.x, a.y, a.z, a.yaw, furniture)) return false;
    for (const l of this.leaves.values()) if (l.p !== p && this.meets('bDoor', a, l.p)) return false;
    return true;
  }

  /** Does this model, standing at `m`, reach into the way of the open leaf of door `p`? */
  meets(name: string, m: { x: number; y: number; z: number; yaw: number }, p: Piece): boolean {
    const hull = this.hullOf('bDoor'), a = this.leafAt(p, 1);
    if (!hull || Math.abs(a.y - m.y) > H || Math.hypot(a.x - m.x, a.z - m.z) > 4) return false;
    const leaf = { hull, x: a.x, y: a.y, z: a.z, cos: Math.cos(a.yaw), sin: Math.sin(a.yaw), scale: 1 };
    return !this.sample(name, m.x, m.y, m.z, m.yaw, (x, y, z) => !hullAt(leaf, x, y, z));
  }

  /** The doors there are, for `meets`. */
  get doors(): Iterable<Piece> { return this.leaves.keys(); }

  /** Could this model stand here without reaching into anything solid? `into` picks the shapes that count; `wild`: trees and rocks count too, and with 'ground' the ground as well. */
  fits(name: string, x: number, y: number, z: number, yaw: number, into: (h: PlacedHull) => boolean, wild?: 'solids' | 'ground'): boolean {
    const w = this.world;
    return this.sample(name, x, y, z, yaw, (wx, wy, wz) => !w.hullAt(wx, wy, wz, into) && !(wild && (w.terrainAt(wx, wz) > wy ? wild === 'ground' : w.solidTopAt(wx, wz) > wy)));
  }

  /** Asks `free` at points all through a model; false as soon as one is not. */
  private sample(name: string, x: number, y: number, z: number, yaw: number, free: (x: number, y: number, z: number) => boolean): boolean {
    const hull = this.hullOf(name);
    if (!hull) return true;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (let j = 0; j < hull.nz; j += 2) for (let i = 0; i < hull.nx; i += 2) {
      const k = j * hull.nx + i;
      if (hull.start[k] === hull.start[k + 1]) continue;
      const lx = hull.minX + (i + 0.5) * hull.cell, lz = hull.minZ + (j + 0.5) * hull.cell, wx = x + lx * c + lz * s, wz = z - lx * s + lz * c;
      for (let q = hull.start[k]; q < hull.start[k + 1]; q++) {
        for (let h = hull.spans[q * 2] + 0.1; h < Math.max(hull.spans[q * 2] + 0.11, hull.spans[q * 2 + 1] - 0.02); h += 0.22) if (!free(wx, y + h, wz)) return false;
      }
    }
    return true;
  }
}

const TEAL = new THREE.Color(0.25, 0.95, 0.85), RED = new THREE.Color(1.0, 0.28, 0.2);

/** See-through copies of models: where a piece would go, or what would be pulled down. */
export class Ghost {
  readonly group = new THREE.Group();
  private pool: THREE.Mesh[] = [];
  private mat: THREE.ShaderMaterial;

  constructor(private models: Models) {
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: TEAL.clone() }, uTime: { value: 0 }, uGrow: { value: 0 } },
      vertexShader: /* glsl */ `
        uniform float uGrow; varying vec3 vN; varying vec3 vV; varying float vY;
        void main() {
          vec4 w = modelMatrix * vec4(position + normal * uGrow, 1.0); vY = w.y;
          vN = normalize(mat3(modelMatrix) * normal); vV = cameraPosition - w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; uniform float uTime; varying vec3 vN; varying vec3 vV; varying float vY;
        void main() {
          float rim = 1.0 - abs(dot(normalize(vN), normalize(vV)));
          float band = 0.5 + 0.5 * sin(vY * 9.0 - uTime * 3.0);
          float lit = 0.55 + 0.45 * clamp(normalize(vN).y * 0.6 + 0.5, 0.0, 1.0);
          gl_FragColor = vec4(uColor * (lit * 0.75 + rim * 0.55 + band * 0.12), 0.42 + 0.35 * rim);
        }`,
      transparent: true, depthWrite: true, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    });
    this.take(new THREE.BoxGeometry(0.1, 0.1, 0.1).toNonIndexed(), 0);
    this.group.visible = false;
  }

  private take(geo: THREE.BufferGeometry, at: number): THREE.Mesh {
    let m = this.pool[at];
    if (!m) { m = new THREE.Mesh(geo, this.mat); m.renderOrder = 4; m.castShadow = false; this.pool.push(m); this.group.add(m); }
    m.geometry = geo; m.visible = true;
    return m;
  }

  hide(): void { this.group.visible = false; }

  show(list: { name: string; x: number; y: number; z: number; yaw: number }[], ok: boolean, time: number, grow = 0): void {
    let n = 0;
    for (const q of list) for (const part of this.models.parts(q.name)) {
      const m = this.take(part.lods[0], n++);
      m.position.set(q.x, q.y, q.z); m.rotation.y = q.yaw;
    }
    for (let k = n; k < this.pool.length; k++) this.pool[k].visible = false;
    this.mat.uniforms.uColor.value.copy(ok ? TEAL : RED);
    this.mat.uniforms.uTime.value = time; this.mat.uniforms.uGrow.value = grow;
    this.group.visible = n > 0;
  }
}

/** The longest stilts there are (metres). */
export const LEGS = 3.4;

/** What may be built on, and how high the first floor has to be there. Nothing on the island moves, so answers are kept. */
export class Ground {
  private seen = new Map<string, string | null>();
  private tops = new Map<string, [number, number]>();
  /** `kept`: circles [x, z, radius] where nothing may be built. */
  constructor(private world: World, private plot: readonly number[], private crowns: Crowns, private kept: () => readonly (readonly [number, number, number])[]) {}

  /** Lowest and highest ground under a cell. */
  range(i: number, j: number): [number, number] {
    const key = `${i},${j}`;
    let r = this.tops.get(key);
    if (!r) {
      let lo = Infinity, hi = -Infinity;
      for (let a = 0; a <= 6; a++) for (let b = 0; b <= 6; b++) { const h = this.world.terrainAt((i + a / 6) * U, (j + b / 6) * U); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      this.tops.set(key, r = [lo, hi]);
    }
    return r;
  }

  /** Why the island is in the way of a storey standing on (i, j) at height y; null when it is not. `legs`: how long its posts may get. */
  bad(i: number, j: number, y: number, tall = H, legs = LEGS): string | null {
    if (y - this.range(i, j)[0] > legs) return '坡太陡了，柱子够不到地';
    const key = `${i},${j},${Math.round(y * 10)},${tall}`, known = this.seen.get(key);
    if (known !== undefined) return known;
    const why = this.look(i, j, y, tall);
    this.seen.set(key, why);
    return why;
  }

  private look(i: number, j: number, y: number, tall: number): string | null {
    const w = this.world, [lo, hi] = this.range(i, j), x = mid(i), z = mid(j);
    if (lo < 0.9) return '太靠近水了，换一块干一点的地方';
    if (hi > y - 0.02) return '这里的地太高了';
    for (const [a, b, r] of this.kept()) if (Math.hypot(Math.max(0, Math.abs(a - x) - U / 2), Math.max(0, Math.abs(b - z) - U / 2)) < r) return '这里要留空，别挡住出发点和宝箱';
    for (const [a, b] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1], [1, 0], [-1, 0]]) if (w.isClear(x + a * 1.3, z + b * 1.3, 0, this.plot)) return '这里要留给小路和景点';
    if (w.blockIn(x - 1.7, x + 1.7, z - 1.7, z + 1.7, y - 0.3, y + tall)) return '这里已经有建筑了';
    const p = new THREE.Vector3();
    for (let a = -1.8; a <= 1.81; a += 0.3) for (let b = -1.8; b <= 1.81; b += 0.3) {
      const top = w.solidTopAt(x + a, z + b);
      if (top > 1e3) return '有树挡着，往旁边挪一挪';
      if (top > y - 0.02 && Math.abs(a) < 1.6 && Math.abs(b) < 1.6) return '有大石头挡着';
      p.set(x + a, 0, z + b); w.resolveColliders(p, 0.05);
      if (p.x !== x + a || p.z !== z + b) return '有东西挡着，往旁边挪一挪';
      for (let h = 0; h < tall; h += 0.35) if (w.hullAt(x + a, y + h, z + b, (s) => s.name !== 'build')) return '这里已经有建筑了';
    }
    if (this.crowns.inside(x - 1.45, x + 1.45, z - 1.45, z + 1.45, y + 0.1, y + tall * 0.85)) return '树枝伸到这里来了，往旁边挪一挪';
    return null;
  }
}
