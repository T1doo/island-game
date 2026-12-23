import * as THREE from 'three';
import type { AudioSystem } from '../../audio';
import type { GameAssets, PropPart } from '../../core/Assets';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import { joinShadows, splitShadows } from '../../render/joinShadows';
import { dressMaterial, type DressMaterial } from '../../world/dressMaterials';
import type { World } from '../../world/World';
import type { Offer } from '../Interact';
import type { Synth } from './Synth';

/** What every plaything is handed: the world it stands in, the player, and ways to be seen and heard. */
export interface PlayCtx {
  world: World;
  player: Player;
  input: Input;
  audio: AudioSystem;
  synth: Synth;
  models: Models;
  /** everything the playthings draw hangs from this */
  group: THREE.Group;
  camera: THREE.PerspectiveCamera;
  /** a short message at the top of the screen */
  notify: (text: string) => void;
  /** hour of the day, 0..24 */
  hour: () => number;
  /** let this many hours pass at once (sleeping, sitting in the stone ring) */
  hurry: (hours: number) => void;
  /** which way the camera looks from (the rig's yaw) */
  camYaw: () => number;
  /** swing the camera round behind someone who faces `yaw` (it gives way as soon as the player looks around); `beside`: how far
   *  it comes round to their side instead, for a better look at them. Their own eyes in first person stay straight ahead. */
  face: (yaw: number, pitch?: number, beside?: number) => void;
  /** height of the picture in pixels (for points that are sized by hand) */
  viewHeight: () => number;
  /** push a point out of the side of the big ship, wherever it is */
  offShip?: (p: THREE.Vector3, r: number) => boolean;
  /** numbers that should survive a reload (records, counts) */
  store: Store;
  /** something is worn at the left ear */
  earTaken?: () => boolean;
  /** a line said by an islander who is not to be seen, heard from `at` */
  whisper?: (who: string, line: string, at: () => { x: number; y: number; z: number }) => void;
}

/** One kind of plaything (all the swings, all the boats…). */
export interface Toy {
  /** Called every frame after the player has moved, so a ride can place its rider. `input` is null while a menu is open. */
  update(dt: number, time: number, input: Input | null): void;
  /** What the player can do here on foot (the E prompt). */
  offer?(player: Player, time: number): Offer | null;
  /** While this toy has the player (riding, fishing): the E prompt and the hint line, in any movement state. */
  overlay?(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void;
  /** True while the toy carries the player. */
  readonly busy?: boolean;
}

/**
 * Builds single copies of the models in the packs, with the materials the set pieces use (so nothing new has to be
 * compiled), for things that move: a boat, a door, a swing seat.
 */
export class Models {
  private mats = new Map<string, DressMaterial>();

  constructor(private assets: GameAssets) {}

  /** the shared textures, for materials of things modelled in code */
  get textures(): Record<string, THREE.Texture> { return this.assets.tex; }

  parts(name: string): PropPart[] { return this.assets.props.get(name) ?? []; }

  /** A model made in code, painted corner by corner (sea/geo.ts), under a name of its own: it can then be spawned like those in the packs. */
  add(name: string, make: () => THREE.BufferGeometry): void {
    if (this.assets.props.has(name)) return;
    const g = make();
    g.deleteAttribute('aSway');
    this.assets.props.set(name, [{ kind: 'solid', key: 'solid', lods: [g] }]);
  }

  has(name: string): boolean { return this.assets.props.has(name); }

  /** The material a model's part is drawn with, for toys that batch their copies themselves. */
  look(part: PropPart): DressMaterial {
    let dm = this.mats.get(part.key);
    if (!dm) { dm = dressMaterial(part, this.assets.tex); this.mats.set(part.key, dm); }
    return dm;
  }

  /** Height of a model's highest point above its origin. */
  top(name: string): number {
    let y = 0;
    for (const part of this.assets.props.get(name) ?? []) { const g = part.lods[0]; if (!g.boundingBox) g.computeBoundingBox(); y = Math.max(y, g.boundingBox!.max.y); }
    return y;
  }

  /** `tint` colours the painted and cloth parts; with `all` it colours every part (a fish of another species). */
  spawn(name: string, tint: THREE.ColorRepresentation = 0xffffff, all = false): THREE.Group {
    const g = new THREE.Group();
    const parts = this.assets.props.get(name);
    if (!parts) { console.warn('play: no model', name); return g; }
    const color = new THREE.Color(tint), white = new THREE.Color(1, 1, 1), one = new THREE.Matrix4();
    for (const part of parts) {
      const key = part.src ? `${name}:${part.key}` : part.key;
      let dm = this.mats.get(key);
      if (!dm) { dm = dressMaterial(part, this.assets.tex); this.mats.set(key, dm); }
      // an instanced mesh of one: the same shader programs as the placed scenery, and a tint per copy
      const im = new THREE.InstancedMesh(part.lods[0], dm.mat, 1);
      im.setMatrixAt(0, one); im.setColorAt(0, dm.tinted || all ? color : white);
      im.castShadow = dm.shadow; im.receiveShadow = true;
      im.userData.tinted = dm.tinted; im.userData.rigid = !part.src && /^(solid|paint|tri|rock)/.test(part.key);
      if (dm.depth) im.customDepthMaterial = dm.depth;
      // (culled like any other mesh: its one instance sits at the model's origin and the group carries the movement,
      // so the model's own bounds are right wherever it goes; left unculled, every toy on the island was drawn every frame)
      g.add(im);
    }
    joinShadows(g);
    return g;
  }

  /**
   * Take a piece out of a spawned model, to move on its own: the triangles `pick` says yes to (it gets the lowest and the
   * highest corner). Returns the piece, at the same place in the model's space.
   */
  detach(g: THREE.Group, pick: (min: THREE.Vector3, max: THREE.Vector3) => boolean): THREE.Group {
    const out = new THREE.Group(), min = new THREE.Vector3(), max = new THREE.Vector3(), v = new THREE.Vector3();
    splitShadows(g);
    for (const c of [...g.children]) {
      const im = c as THREE.InstancedMesh, geo = im.geometry, pos = geo.attributes.position, index = geo.index, n = index ? index.count : pos.count;
      const stay: number[] = [], go: number[] = [];
      for (let i = 0; i < n; i += 3) {
        min.setScalar(Infinity); max.setScalar(-Infinity);
        const t = [0, 1, 2].map((k) => (index ? index.getX(i + k) : i + k));
        for (const k of t) { v.fromBufferAttribute(pos, k); min.min(v); max.max(v); }
        (pick(min, max) ? go : stay).push(...t);
      }
      if (!go.length) continue;
      const part = (list: number[]) => { const q = geo.clone(); q.setIndex(list); q.boundingBox = q.boundingSphere = null; return q; };
      const twin = new THREE.InstancedMesh(part(go), im.material, 1);
      twin.setMatrixAt(0, new THREE.Matrix4());
      if (im.instanceColor) twin.setColorAt(0, new THREE.Color().fromBufferAttribute(im.instanceColor, 0));
      twin.castShadow = im.castShadow; twin.receiveShadow = im.receiveShadow; twin.userData = { ...im.userData };
      if (im.customDepthMaterial) twin.customDepthMaterial = im.customDepthMaterial;
      out.add(twin);
      if (stay.length) im.geometry = part(stay); else g.remove(im);
    }
    joinShadows(g); joinShadows(out);
    return out;
  }

  /**
   * `count` copies of a model drawn together: set each part's `setMatrixAt` and they move as one batch. Batches that
   * stay put should call `computeBoundingSphere` afterwards and turn `frustumCulled` on. `tint` may be a colour for each copy.
   */
  spawnMany(name: string, count: number, tint: THREE.ColorRepresentation | ((i: number) => THREE.ColorRepresentation) = 0xffffff, plain = false): THREE.InstancedMesh[] {
    const out: THREE.InstancedMesh[] = [];
    const parts = this.assets.props.get(name);
    if (!parts) { console.warn('play: no model', name); return out; }
    const color = new THREE.Color(), white = new THREE.Color(1, 1, 1), one = new THREE.Matrix4();
    for (const part of parts) {
      const key = part.src ? `${name}:${part.key}` : part.key;
      let dm = this.mats.get(key);
      if (!dm) { dm = dressMaterial(part, this.assets.tex); this.mats.set(key, dm); }
      const im = new THREE.InstancedMesh(plain ? part.lods[part.lods.length - 1] : part.lods[0], dm.mat, count);
      for (let i = 0; i < count; i++) { im.setMatrixAt(i, one); im.setColorAt(i, dm.tinted ? color.set(typeof tint === 'function' ? tint(i) : tint) : white); }
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.castShadow = dm.shadow; im.receiveShadow = true;
      if (dm.depth) im.customDepthMaterial = dm.depth;
      im.frustumCulled = false;
      im.userData.key = part.key; im.userData.tinted = dm.tinted;
      out.push(im);
    }
    return out;
  }

  /** Recolour a model that was spawned with `all`; with `painted` only its painted and cloth parts. */
  tint(g: THREE.Group, tint: THREE.ColorRepresentation, painted = false): void {
    const color = new THREE.Color(tint);
    for (const c of g.children) {
      const im = c as THREE.InstancedMesh;
      if (!im.isInstancedMesh || (painted && !im.userData.tinted)) continue;
      im.setColorAt(0, color);
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
  }
}

/** Small persistent store for records and counts (localStorage, one JSON object). */
export class Store {
  private data: Record<string, number> = {};
  constructor(private key = 'island.play.v1', private enabled = true) {
    if (!enabled) return;
    try { this.data = JSON.parse(localStorage.getItem(key) ?? '{}') ?? {}; } catch { this.data = {}; }
  }
  get(name: string, fallback = 0): number { const v = this.data[name]; return typeof v === 'number' ? v : fallback; }
  set(name: string, value: number): void {
    this.data[name] = value;
    if (!this.enabled) return;
    try { localStorage.setItem(this.key, JSON.stringify(this.data)); } catch { /* private mode: keep it for this visit only */ }
  }
  add(name: string, n = 1): number { const v = this.get(name) + n; this.set(name, v); return v; }
  /** names that start with `prefix`, with their values */
  entries(prefix: string): [string, number][] { return Object.entries(this.data).filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k.slice(prefix.length), v]); }
}

/** Seeded random numbers, for anything that should look the same on every visit. */
export function mulberry(seed: number): () => number {
  return () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const E = new THREE.Euler();
/** Put the character where a ride has it: `player.pos` for the camera, the body itself turned with the ride. Call after Player.update. */
export function seat(player: Player, x: number, y: number, z: number, yaw: number, pitch = 0, roll = 0): void {
  player.pos.set(x, y, z);
  player.yaw = yaw;
  const root = player.character.root;
  root.position.set(x, y, z);
  root.quaternion.setFromEuler(E.set(pitch, yaw, roll, 'YXZ'));
}

export interface PointSpot { x: number; z: number }

export const smooth = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
