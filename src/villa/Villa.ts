import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { G } from '../render/globals';
import { joinPlain, joinShadows } from '../render/joinShadows';
import { Leaf, turnLeaf } from '../world/Leaf';
import type { Block, World } from '../world/World';
import { gather, gatherWalls, joinFar, weld } from './farHouse';
import { FAR, FAR_HOUSE, LAMP_RANGE, MaterialLibrary, VillaLight } from './materials';
import { floorY, toWorld, type VillaSite } from './sites';
import { makeSpout, makeSteam } from './steam';

const BASE = import.meta.env.BASE_URL;
/** Metres from the player within which a house is drawn in full; beyond it is a plain far model. */
export const SHOWN = 230;
/** Within this distance it is loaded. */
export const LOADED = 420;

interface DoorData { node: string; type: 'swing' | 'slide'; open?: number; slide?: number[]; box: number; at: number[]; y: number; w: number; label: string; hinge?: number[] }
interface ItemData { n: string; p: number[]; r: number; s: number; o?: number }
/** `p`: for 'chair' the middle of the seat's front edge at the height of its top, for 'lounge' where the hips rest, for 'lie' the middle of the body, 'cushion' where someone sits cross-legged on the floor. `f`: the floor it stands on. */
export interface SeatData { k: string; p: number[]; r: number; label?: string; f?: number }
/** `look`: a garden pond (dark and green, unlit) or a hot spring (milky) instead of a swimming pool. */
interface PoolData { rect: number[]; level: number; floor: number; look?: 'pond' | 'spring' }
export interface TvData { p: number[]; r: number; w: number; h: number }
interface ProbeData { min: number[]; size: number[]; cell: number[] }
export interface VillaData {
  name: string;
  boxes: number[][]; ramps: number[][]; cyls: number[][];
  pools: PoolData[]; lamps: { p: number[] }[]; seats: SeatData[]; items: ItemData[]; doors: DoorData[];
  probe?: ProbeData; lightmaps?: boolean; indoor?: number[][];   // rooms: x0, z0, x1, z1 and, where a floor lies below the entrance, its lowest and highest y
 
  tvs?: TvData[];
  /** water running from a spout into a pool: its mouth, the way it points, the level it falls to */
  spouts?: number[][];
  switches?: { p: number[] }[];
  /** file names of this building's own furniture (separated by commas), loaded next to the shared kit */
  kit?: string;
  /** the building stands in the sea: height of its surface; rooms below it [x0, y0, z0, x1, y1, z1, 1 if one looks out into the water] */
  sea?: number; dry?: number[][];
  /** tables one can eat at: [x0, z0, x1, z1, height of the top, menu, 1 if the top is round] (see src/game/dining) */
  tables?: (number | string)[][];
  /** where people who work here stand (local spot on the floor, facing), and a round they can walk [x, z] without bumping into anything */
  staff?: { role: string; at: number[]; r: number; path?: number[][]; /** height of what they sit on */ seat?: number }[];
  /** a dragon kiln (src/game/pottery): the holes wood is thrown into, and the top of its chimney */
  kiln?: { holes: number[][]; smoke: number[] };
}

export interface Door { data: DoorData; node: THREE.Object3D | null; block: Block | null; /** the leaf itself, solid wherever it is drawn */ leaf?: Leaf; /** which way it swings: 1 as built, -1 the other way */ swing: number; /** the way through it, in the world */ through: [number, number]; open: boolean; t: number; home: THREE.Vector3 }

/** One part of a furniture-kit model. */
export interface KitPart { geometry: THREE.BufferGeometry; material: string }
export type Kit = Map<string, KitPart[]>;

const gltfLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

const kitJobs = new Map<string, Promise<Kit>>();
/** A furniture kit (the shared one, or a building's own): every model once, placed many times by each villa. */
export function loadKit(file = 'kit'): Promise<Kit> {
  const known = kitJobs.get(file);
  if (known) return known;
  const job = gltfLoader.loadAsync(`${BASE}villa/${file}.glb`).then((g) => {
    const kit: Kit = new Map();
    g.scene.updateMatrixWorld(true);
    g.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      // the loader turns a multi-material mesh into a group named <item> (item names may end in _<digit>: never trim them)
      const name = m.parent && m.parent !== g.scene && !(m.parent as THREE.Mesh).isMesh && m.parent.name ? m.parent.name : m.name;
      // plain float positions and normals in the item's own frame, byte colours (ambient occlusion), nothing else
      const src = m.geometry, n = src.getAttribute('position').count;
      const geo = new THREE.BufferGeometry();
      const copy = (key: string, size: number, fill: number) => {
        const a = src.getAttribute(key), out = new Float32Array(n * size);
        if (!a) return new THREE.BufferAttribute(out.fill(fill), size);
        for (let i = 0; i < n; i++) { out[i * size] = a.getX(i); out[i * size + 1] = a.getY(i); if (size > 2) out[i * size + 2] = a.getZ(i); }
        return new THREE.BufferAttribute(out, size);
      };
      geo.setAttribute('position', copy('position', 3, 0));
      geo.setAttribute('normal', copy('normal', 3, 0));
      geo.setAttribute('uv', copy('uv', 2, 0));
      const ca = src.getAttribute('color'), col = new Uint8Array(n * 3).fill(255);
      if (ca) for (let i = 0; i < n; i++) { col[i * 3] = ca.getX(i) * 255; col[i * 3 + 1] = ca.getY(i) * 255; col[i * 3 + 2] = ca.getZ(i) * 255; }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
      geo.setIndex(src.index ? src.index.clone() : null);
      geo.applyMatrix4(m.matrixWorld);
      if (!kit.has(name)) kit.set(name, []);
      kit.get(name)!.push({ geometry: geo, material: (m.material as THREE.Material).name });
    });
    return kit;
  });
  kitJobs.set(file, job);
  return job;
}

export interface Screen {
  mesh: THREE.Mesh; on: boolean; at: THREE.Vector3;
  /** the way the picture faces (local) */
  n: THREE.Vector3;
  /** width and height of the picture, metres */
  w: number; h: number;
  /** id of the station the set is on (src/game/tv/stations.ts), empty when it is off */
  station: string;
  /** playing one of the films that ship with the game; a live station shows its name card or lets its player be seen through the glass */
  film: boolean;
}

/** The card a live station leaves on the set: its name over a dusk sea. */
function drawCard(g: CanvasRenderingContext2D, w: number, h: number, name: string, from: string): void {
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#12324a'); sky.addColorStop(0.62, '#2a6f86'); sky.addColorStop(0.63, '#0f3b50'); sky.addColorStop(1, '#0a2433');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.fillStyle = '#ffd59a'; g.beginPath(); g.arc(w / 2, h * 0.625, h * 0.2, Math.PI, 0); g.fill();
  g.fillStyle = 'rgba(255, 213, 154, 0.35)';
  for (let i = 0; i < 6; i++) { const l = h * (0.34 - i * 0.045); g.fillRect(w / 2 - l / 2, h * (0.655 + i * 0.035), l, 4); }
  g.fillStyle = 'rgba(6, 24, 35, 0.45)'; g.fillRect(0, h * 0.28, w, h * 0.34);
  const font = "'PingFang SC', 'Microsoft YaHei', 'Noto Sans SC', sans-serif";
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff8ea';
  g.font = `800 72px ${font}`; g.fillText(name, w / 2, h * 0.42, w * 0.9);
  g.font = `600 30px ${font}`; g.fillText(`${from} 直播`, w / 2, h * 0.55, w * 0.9);
}

export interface VillaTextures { waterNormal: THREE.Texture | null; caustics: THREE.Texture | null }

/**
 * One villa in the world: a cheap stand-in from afar, the full building with furniture, doors and pool nearby,
 * and its collision blocks (registered as soon as its data has loaded).
 */
export class Villa {
  readonly group = new THREE.Group();
  readonly light = new VillaLight();
  data: VillaData | null = null;
  doors: Door[] = [];
  /** lamps: null follows the time of day, true/false is what the player chose at a switch */
  lampsWanted: boolean | null = null;
  ready = false;
  private lod: THREE.Object3D | null = null;
  /** what stands on the terraces of the far model, for the distances at which the house is drawn in full but without its furniture */
  private yard: THREE.Mesh | null = null;
  private full: THREE.Group | null = null;
  private interior = new THREE.Group();
  private mats = new Map<string, THREE.Material>();
  private water: THREE.ShaderMaterial[] = [];
  private camBoxes: number[][] = [];
  private doorBoxOf = new Map<number[], Door>();
  private inv = new THREE.Matrix4();
  private tmp = new THREE.Vector3();
  private tmp2 = new THREE.Vector3();
  private probe: { data: Uint8Array; len: number; nx: number; ny: number; nz: number; min: number[]; cell: number[] } | null = null;
  private time = 0;
  /** Television screens. Each can be on or off; all that show a film show the same one. */
  readonly screens: Screen[] = [];
  private video: HTMLVideoElement | null = null;
  private wasNight: boolean | null = null;
  /** furniture indoors, one mesh per material (`indoors` in the site says from where on it is left out) */
  private readonly indoorThings: THREE.Mesh[] = [];
  /** the furniture as it is drawn from close by, and from across the beach (farHouse.ts) */
  private readonly fine: THREE.Object3D[] = []; private readonly coarse: THREE.Mesh[] = [];
  /** what is shown of the furniture at the moment */
  private look: { coarse: boolean; indoors: boolean } | null = null;
  /** the same for the walls, from further away still */
  private readonly walls: THREE.Mesh[] = []; private farWalls: THREE.Mesh | null = null;
  /** it is drawn in full within so many metres */
  readonly shown: number;
  /** half the size of the house: distances count from its walls */
  private readonly half: number;
  /** all doors as they stand when shut, one mesh per material: drawn instead of the doors themselves until one is opened */
  private readonly shutDoors: THREE.Mesh[] = []; private doorLook = '';
  /** the doors as they are drawn from afar */
  private farDoors: THREE.Mesh | null = null;
  private tvOn: THREE.MeshBasicMaterial | null = null;
  /** The name card a live station leaves on the screen while nobody is watching it. */
  private tvCard: THREE.MeshBasicMaterial | null = null;

  constructor(readonly site: VillaSite, private lib: MaterialLibrary, private world: World | null, private tex: VillaTextures) {
    this.half = Math.hypot(site.flat[2] - site.flat[0], site.flat[3] - site.flat[1]) / 2;
    this.group.position.set(site.x, floorY(site), site.z);
    this.shown = site.shown ?? SHOWN;
    if (site.zones) { this.light.zoned = true; site.zones.forEach((z, i) => this.light.uniforms.uZones.value[i].set(...z)); }
    if (site.daylight) this.light.uniforms.uSkyCurve.value.x = site.daylight;
    this.group.rotation.y = site.rot * Math.PI / 2;
    this.group.updateMatrixWorld(true);
    this.inv.copy(this.group.matrixWorld).invert();
    this.light.uniforms.uVillaInv.value.copy(this.inv);
    this.interior.visible = false;
    this.group.add(this.interior);
  }

  /** Stand-in model and collision data: small, loaded when the game starts. */
  async loadBase(): Promise<void> {
    const id = this.site.id;
    const [json, lod] = await Promise.all([
      fetch(`${BASE}villa/${id}.json`).then((r) => r.json() as Promise<VillaData>),
      gltfLoader.loadAsync(`${BASE}villa/${id}_lod.glb`),
    ]);
    this.data = json;
    this.light.inSea = json.sea !== undefined;
    const house = lod.scene.getObjectByName('far') as THREE.Mesh | undefined, yard = lod.scene.getObjectByName('yard') as THREE.Mesh | undefined;
    if (house) {
      const parts = yard ? [house, yard] : [house], geo = joinFar(parts), mat = this.lib.make(FAR_HOUSE, 'far', this.light);
      this.lod = new THREE.Mesh(geo, mat);
      if (yard) {                      // the same buffers, only the end of them
        const end = new THREE.BufferGeometry(), n = yard.geometry.index!.count;
        for (const [k, a] of Object.entries(geo.attributes)) end.setAttribute(k, a);
        end.setIndex(geo.index); end.setDrawRange(geo.index!.count - n, n);
        end.boundingSphere = geo.boundingSphere;
        this.yard = new THREE.Mesh(end, mat); this.yard.visible = false; this.yard.receiveShadow = true;
        this.group.add(this.yard);
      }
    } else {                           // a house whose far model was made before tools/villa/far.py
      lod.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.material = this.lib.flat((m.material as THREE.Material).name); });
      this.lod = joinPlain(lod.scene) ?? lod.scene;
    }
    this.group.add(this.lod);
    this.registerCollision();
  }

  /** World-space box of a local one. */
  private worldBox(b: number[]): Block {
    const [ax, az] = toWorld(this.site, b[0], b[2]), [bx, bz] = toWorld(this.site, b[3], b[5]), y = this.group.position.y;
    return { minX: Math.min(ax, bx), maxX: Math.max(ax, bx), minZ: Math.min(az, bz), maxZ: Math.max(az, bz), y0: y + b[1], y1: y + b[4] };
  }

  private registerCollision(): void {
    const d = this.data!, w = this.world;
    const doorBox = new Map<number, DoorData>();
    for (const door of d.doors) doorBox.set(door.box, door);
    d.boxes.forEach((b, i) => {
      const block = this.worldBox(b);
      if (b[6] & 1) block.cam = true;
      if (b[6] & 4) block.clear = true;
      w?.addBlock(block);
      const dd = doorBox.get(i);
      if (dd) {
        const door: Door = { data: dd, node: null, block, open: false, t: 0, swing: 1, through: [0, 1], home: new THREE.Vector3() };
        this.doors.push(door);
        if (this.world) {
          const y = this.group.position.y + dd.y;
          door.leaf = new Leaf(y, y + 2); this.layLeaf(door, 0);
          { const f = door.leaf, x = f.bx - f.ax, z = f.bz - f.az, l = Math.hypot(x, z) || 1; door.through = [-z / l, x / l]; }
          this.world.leaves.add(door.leaf);
        }
        this.doorBoxOf.set(b, door);
      }
      if (b[6] & 1) this.camBoxes.push(b);
    });
    // stairs: a run of low steps, each one walkable
    for (const r of d.ramps) {
      const [x0, z0, x1, z1, ya, yb, axis, open] = r;          // `open`: a flight with another one below it, nowhere solid
      const n = Math.max(1, Math.ceil(Math.abs(yb - ya) / 0.15));
      for (let k = 0; k < n; k++) {
        const t0 = k / n, t1 = (k + 1) / n, top = ya + (yb - ya) * (ya < yb ? t1 : t0);
        // solid down to the floor where there is no headroom underneath, a thin tread higher up
        const base = Math.min(ya, yb), bot = top - base < 2.1 && !open ? base : top - 0.3;
        const box = axis === 0 ? [x0 + (x1 - x0) * t0, bot, z0, x0 + (x1 - x0) * t1, top, z1] : [x0, bot, z0 + (z1 - z0) * t0, x1, top, z0 + (z1 - z0) * t1];
        w?.addBlock(this.worldBox(box));
      }
    }
    for (const p of d.pools) {
      const b = this.worldBox([p.rect[0], 0, p.rect[1], p.rect[2], 0, p.rect[3]]);
      w?.pools.push({ minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ, level: this.group.position.y + p.level, bottom: this.group.position.y + p.floor });
    }
    for (const b of d.dry ?? []) w?.dryRooms.push({ ...this.worldBox(b), sees: !!b[6] });
  }

  /** Puts something of the game's own into the furnished interior (shown and hidden with it). */
  add(...objects: THREE.Object3D[]): void { this.interior.add(...objects); }

  /** One piece of a kit by itself, for things that move: drawn with the materials of the furniture round it, so nothing new is compiled. */
  piece(kit: Kit, name: string): THREE.Group {
    const g = new THREE.Group(), by = new Map<string, Parameters<typeof weld>[0]>(), one = new THREE.Matrix4();
    for (const part of kit.get(name) ?? []) {
      const mix = this.site.welded ? this.lib.weld(part.material, 'kit') : this.lib.mix(part.material), key = mix?.name ?? part.material;
      if (!by.has(key)) by.set(key, []);
      by.get(key)!.push({ geometry: part.geometry, matrix: one, finish: mix });
    }
    for (const [key, list] of by) { const m = new THREE.Mesh(weld(list, key.includes('~')), this.material(key, 'kit')); m.castShadow = m.receiveShadow = true; g.add(m); }
    if (!g.children.length) console.warn('villa kit: missing', name);
    return g;
  }

  /** One of the villa materials, lit by this building's lamps: 'probe' for plain meshes, 'kit' for ones with vertex colours. */
  /** What a material is made of, for joining small parts into one mesh (game/parlour). */
  spec(name: string): { color: number[]; rough: number; metal?: number; tex?: string; alpha?: number } | undefined { return this.lib.specs[name]; }

  material(name: string, mode: 'lm' | 'probe' | 'kit'): THREE.Material {
    const key = `${mode}:${name}`;
    let m = this.mats.get(key);
    if (!m) { m = this.lib.make(name, mode, this.light); this.mats.set(key, m); }
    return m;
  }

  /** For a picture on one of its walls that is drawn in the game, lit like the others. */
  picture(map: THREE.Texture): THREE.Material { const m = this.lib.make('art7', 'probe', this.light) as THREE.MeshStandardMaterial; m.map = map; return m; }

  /** The real building. Called once the player comes near. */
  loadFull(): Promise<void> {
    if (!this.fullJob) {
      this.loading = true;
      this.fullJob = (this.baseJob ?? Promise.resolve()).then(() => this.buildFull()).finally(() => { this.loading = false; });
    }
    return this.fullJob;
  }
  loading = false;
  private fullJob: Promise<void> | null = null;
  /** No loading on approach for now: the game is still being got ready. */
  hold = false;
  /** Prepares a freshly built model for drawing without a stall (Game.warm); set by the manager. */
  warmer: ((obj: THREE.Object3D, more?: THREE.Texture[]) => Promise<void>) | null = null;
  /** Lets the game add its own moving parts (see `add`) before the building is prepared for drawing. */
  dress: ((v: Villa) => Promise<void>) | null = null;
  /** Set by whoever starts `loadBase`, so that `loadFull` can wait for it. */
  baseJob: Promise<void> | null = null;

  private async buildFull(): Promise<void> {
    if (!this.data) return;
    const id = this.site.id, d = this.data;
    const [gltf, kit, own] = await Promise.all([
      gltfLoader.loadAsync(`${BASE}villa/${id}.glb`),
      d.items.length ? loadKit() : Promise.resolve(new Map() as Kit),
      d.kit ? Promise.all(d.kit.split(',').map((k) => loadKit(k))).then((all) => new Map(all.flatMap((k) => [...k]))) : null,
      this.loadLight(),
    ]);
    const root = gltf.scene;
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const name = (m.material as THREE.Material).name;
      const lm = !!m.geometry.getAttribute('uv1');
      m.material = this.material(name, lm ? 'lm' : 'probe');
      const clear = name.startsWith('glass') || name.startsWith('sheer');
      m.castShadow = !clear; m.receiveShadow = !clear;
      if (clear) m.renderOrder = 2;
    });
    if (d.sea !== undefined) this.splitGlass(root, d.sea);
    root.updateMatrixWorld(true);
    for (const door of this.doors) {
      let node = root.getObjectByName(door.data.node) ?? null;
      const h = door.data.hinge;
      if (node && h && door.data.type === 'swing') {
        // compressing the model moved the leaf's origin to its middle: turn it about a pivot on the hinge instead
        const pivot = new THREE.Group();
        pivot.position.set(h[0], door.data.y, h[1]);
        root.add(pivot);
        pivot.updateMatrixWorld(true);
        pivot.attach(node);
        node = pivot;
      }
      door.node = node;
      if (node) door.home.copy(node.position);
    }
    // from afar all its doors are one plain mesh (a house has twenty and more, three draw calls each)
    const plain = new THREE.Group();
    for (const d of this.doors) if (d.node) plain.add(d.node.clone());
    const panes: THREE.Object3D[] = [];           // left out: painted flat they would be dark boards in a lit front at night
    plain.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const name = (m.material as THREE.Material).name;
      if (name.startsWith('glass') || name.startsWith('sheer')) panes.push(m); else m.material = this.lib.flat(name);
    });
    for (const p of panes) p.removeFromParent();
    this.farDoors = joinPlain(plain);
    if (this.farDoors) { this.farDoors.castShadow = this.farDoors.visible = false; root.add(this.farDoors); }
    // the shadow of the whole house is one mesh, and one for each door
    const leaves = new Set(this.doors.flatMap((d) => (d.node ? [d.node] : [])));
    const collect = (o: THREE.Object3D) => {
      if (leaves.has(o) || o === this.farDoors) return;
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry.getAttribute('uv1') && !this.lib.special((m.material as THREE.Material).name)) this.walls.push(m);
      o.children.forEach(collect);
    };
    collect(root);
    const wallGeo = gatherWalls(root, this.walls.map((mesh) => ({ mesh, colour: this.lib.flat((mesh.material as THREE.Material).name).color })));
    if (wallGeo) { this.farWalls = new THREE.Mesh(wallGeo, this.material(FAR, 'lm')); this.farWalls.receiveShadow = true; this.farWalls.visible = false; root.add(this.farWalls); }
    joinShadows(root, true, leaves);
    for (const n of leaves) joinShadows(n, true);
    if (this.site.welded) this.weldShell(root, leaves);
    {
      const byMat = new Map<string, Parameters<typeof weld>[0]>(), inv = root.matrixWorld.clone().invert();
      for (const n of leaves) n.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || m.name === 'shadow') return;
        const name = (m.material as THREE.Material).name, mix = this.site.welded ? this.lib.weld(name, 'trim') : this.lib.mix(name), key = mix?.name ?? name, list = byMat.get(key) ?? [];
        byMat.set(key, list);
        list.push({ geometry: m.geometry, matrix: new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld), finish: mix });
      });
      for (const [name, list] of byMat) {
        const clear = name.startsWith('glass') || name.startsWith('sheer'), mesh = new THREE.Mesh(weld(list, name.includes('~')), this.material(name, 'probe'));
        mesh.receiveShadow = !clear; if (clear) mesh.renderOrder = 2;
        mesh.castShadow = !clear; mesh.visible = false;
        this.shutDoors.push(mesh); root.add(mesh);
      }
    }
    // furniture: every placed piece is copied into one mesh per material (a few dozen draw calls for the whole house)
    const groups = new Map<string, THREE.BufferGeometry[]>();
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pos = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const plainParts = new Map<string, Parameters<typeof weld>[0]>();
    const missing = new Set<string>(), plainer: Record<'i' | 'o', Parameters<typeof gather>[0]> = { i: [], o: [] };
    for (const it of d.items) {
      const parts = own?.get(it.n) ?? kit.get(it.n);
      if (!parts) { missing.add(it.n); continue; }
      m4.compose(pos.set(it.p[0], it.p[1], it.p[2]), q.setFromAxisAngle(up, it.r), sc.setScalar(it.s));
      for (const part of parts) {
        if (part.material === 'screen') { this.addScreen(part.geometry.clone().applyMatrix4(m4)); continue; }
        if (!this.lib.special(part.material)) plainer[it.o ? 'o' : 'i'].push({ geometry: part.geometry, matrix: m4.clone(), colour: this.lib.flat(part.material).color });
        const mix = this.site.welded ? this.lib.weld(part.material, 'kit') : this.lib.mix(part.material);
        if (mix) {
          const key = `${it.o ? 'o' : 'i'}:${mix.name}`;
          if (!plainParts.has(key)) plainParts.set(key, []);
          plainParts.get(key)!.push({ geometry: part.geometry, matrix: m4.clone(), finish: mix });
          continue;
        }
        const g = part.geometry.clone().applyMatrix4(m4), key = `${it.o ? 'o' : 'i'}:${part.material}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key)!.push(g);
      }
    }
    if (missing.size) console.warn('villa kit: missing', [...missing].join(', '));
    const furniture: [string, THREE.BufferGeometry | null][] = [...plainParts].map(([key, list]) => [key, weld(list, key.includes('~'))]);
    for (const [key, list] of groups) {
      furniture.push([key, list.length > 1 ? mergeGeometries(list, false) : list[0]]);
      if (list.length > 1) for (const g of list) g.dispose();
    }
    for (const [key, merged] of furniture) {
      const name = key.slice(2), outdoor = key[0] === 'o';
      if (!merged) continue;
      const clear = name.startsWith('glass') || name.startsWith('sheer');
      const mesh = new THREE.Mesh(merged, this.material(name, 'kit'));
      // indoors the baked light already holds the furniture's shadows; on the terrace the sun draws them
      mesh.castShadow = outdoor && !clear; mesh.receiveShadow = !clear;
      if (clear) mesh.renderOrder = 2;
      if (!outdoor) this.indoorThings.push(mesh);
      if (!this.lib.special(name)) this.fine.push(mesh);
      this.interior.add(mesh);
    }
    const before = new Set(this.interior.children);
    joinShadows(this.interior, true);
    for (const o of this.interior.children) if (!before.has(o)) this.fine.push(o);        // its shadow
    for (const side of ['i', 'o'] as const) {
      const g = await gather(plainer[side]);
      if (!g) continue;
      const mesh = new THREE.Mesh(g, this.material(FAR, 'kit'));
      mesh.name = 'furniture-far'; mesh.castShadow = side === 'o'; mesh.receiveShadow = true; mesh.visible = false;
      if (side === 'i') this.indoorThings.push(mesh);
      this.coarse.push(mesh); this.interior.add(mesh);
    }
    for (const p of d.pools) this.addWater(p);
    for (const [x, y, z, yaw, level] of d.spouts ?? []) this.interior.add(makeSpout(x, y, z, yaw, level));
    if (this.screens.length) {          // specks with the lit-screen materials: the warm-up pass compiles their shaders
      this.makeTv();
      for (const m of [this.tvOn!, this.tvCard!, this.tvHole]) {
        const speck = new THREE.Mesh(new THREE.PlaneGeometry(0.005, 0.005), m);
        speck.position.copy(this.screens[0].at);
        speck.visible = false;
        this.interior.add(speck);
      }
    }
    await this.dress?.(this);
    await this.lib.settled();
    this.full = root;
    this.full.visible = false;
    this.group.add(root);
    // compiled and uploaded in the background while still hidden: shown cold, the house would stop the game for a second
    // the baked light sits in the shaders and not in the materials, so its pictures are named here
    const u = this.light.uniforms;
    if (this.warmer) await this.warmer(this.group, [u.tVillaSky, u.tVillaLamp, u.tProbeUp, u.tProbeDown].map((x) => x.value)).catch(() => {});
    this.ready = true;
  }

  /** Walls, floors and trim that share a picture, or have none, as one mesh each; the colours go into the vertices. */
  private weldShell(root: THREE.Object3D, leaves: Set<THREE.Object3D>): void {
    const lots = new Map<string, { list: Parameters<typeof weld>[0]; lm: boolean; name: string }>(), inv = root.matrixWorld.clone().invert(), gone: THREE.Mesh[] = [];
    const visit = (o: THREE.Object3D): void => {
      if (leaves.has(o) || o === this.farDoors || o === this.farWalls || o.name === 'shadow') return;
      const m = o as THREE.Mesh, mix = m.isMesh ? this.lib.weld((m.material as THREE.Material).name, m.geometry.getAttribute('uv1') ? 'lm' : 'trim') : null;
      if (mix) {
        const lm = !!m.geometry.getAttribute('uv1'), key = `${lm}${mix.name}`;
        if (!lots.has(key)) lots.set(key, { list: [], lm, name: mix.name });
        lots.get(key)!.list.push({ geometry: m.geometry, matrix: new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld), finish: mix });
        gone.push(m);
      }
      o.children.forEach(visit);
    };
    visit(root);
    for (const m of gone) { m.removeFromParent(); const i = this.walls.indexOf(m); if (i >= 0) this.walls.splice(i, 1); }
    for (const { list, lm, name } of lots.values()) {
      const mesh = new THREE.Mesh(weld(list, true), this.material(name, lm ? 'lm' : 'probe'));
      mesh.receiveShadow = true; if (lm) this.walls.push(mesh);
      root.add(mesh);
    }
    for (const m of gone) m.geometry.dispose();
  }

  /** Glass of a house in the sea: what is above the surface and what is below it are drawn before or after the water, whichever is further away. */
  private seaGlass: { above: THREE.Mesh[]; below: THREE.Mesh[] } | null = null;
  private splitGlass(root: THREE.Object3D, sea: number): void {
    const panes: THREE.Mesh[] = [];
    root.updateMatrixWorld(true);
    root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.renderOrder === 2) panes.push(m); });
    this.seaGlass = { above: [], below: [] };
    for (const m of panes) {
      const p = m.geometry.getAttribute('position'), idx = m.geometry.index, parts: number[][] = [[], []], v = this.tmp;
      const count = idx ? idx.count : p.count;
      for (let i = 0; i < count; i += 3) {
        let y = 0;
        const t = [0, 1, 2].map((k) => (idx ? idx.getX(i + k) : i + k));
        for (const k of t) y += v.fromBufferAttribute(p, k).applyMatrix4(m.matrixWorld).y / 3;
        parts[y > sea ? 0 : 1].push(...t);
      }
      if (parts[0].length && parts[1].length) {
        const low = m.clone(); low.geometry = m.geometry.clone();
        m.geometry.setIndex(parts[0]); low.geometry.setIndex(parts[1]);
        m.parent!.add(low);
        this.seaGlass.above.push(m); this.seaGlass.below.push(low);
      } else this.seaGlass[parts[0].length ? 'above' : 'below'].push(m);
    }
  }
  /** Called every frame while the building is shown. */
  private orderGlass(): void {
    if (!this.seaGlass) return;
    const under = G.uUnderwater.value > 0.5;
    for (const m of this.seaGlass.above) m.renderOrder = under ? 2 : 12;
    for (const m of this.seaGlass.below) m.renderOrder = under ? 12 : 2;
    for (const w of this.poolMesh) w.renderOrder = under ? 1 : 11;
  }
  private poolMesh: THREE.Mesh[] = [];

  private async loadLight(): Promise<void> {
    const d = this.data!, id = this.site.id, u = this.light.uniforms;
    const jobs: Promise<void>[] = [];
    if (d.lightmaps) {
      const load = (file: string) => new THREE.TextureLoader().loadAsync(`${BASE}villa/${file}`).then((t) => {
        t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter;
        return t;
      });
      jobs.push(load(`${id}_sky.webp`).then((t) => { u.tVillaSky.value = t; }), load(`${id}_lamp.webp`).then((t) => { u.tVillaLamp.value = t; }));
    }
    if (d.probe) {
      const p = d.probe, [nx, ny, nz] = p.size;
      jobs.push(fetch(`${BASE}villa/${id}_probe.bin`).then((r) => r.arrayBuffer()).then((buf) => {
        const all = new Uint8Array(buf), len = nx * ny * nz * 4;
        const mk = (off: number) => {
          const t = new THREE.Data3DTexture(all.slice(off, off + len), nx, ny, nz);
          t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter;
          t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
          return t;
        };
        u.tProbeUp.value = mk(0); u.tProbeDown.value = mk(len);
        this.probe = { data: all, len, nx, ny, nz, min: p.min, cell: p.cell };
        // texel centres: first probe sits at min, the last at min + (n - 1) * cell
        u.uProbeInv.value.set(1 / (nx * p.cell[0]), 1 / (ny * p.cell[1]), 1 / (nz * p.cell[2]));
        u.uProbeMin.value.set(p.min[0] - p.cell[0] / 2, p.min[1] - p.cell[1] / 2, p.min[2] - p.cell[2] / 2);
      }));
    }
    await Promise.all(jobs);
  }

  private addWater(p: PoolData): void {
    const [x0, z0, x1, z1] = p.rect;
    const [tint, clear, lit] = p.look === 'pond' ? [[0.05, 0.15, 0.1], 0.72, 0] : p.look === 'spring' ? [[0.36, 0.6, 0.55], 0.9, 0.5] : [[0.1, 0.52, 0.6], 0.62, 1];
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: {
        uTime: G.uTime, uCamPos: G.uCamPos, uSunDir: G.uSunDir, uSunColor: G.uSunColor, uSkyZenith: G.uSkyZenith, uSkyHorizon: G.uSkyHorizon, uAmbient: G.uAmbient,
        uFogColor: G.uFogColor, uFogDensity: G.uFogDensity,
        tN: { value: this.tex.waterNormal }, tCaustics: { value: this.tex.caustics }, uDepth: { value: p.level - p.floor }, uLampOn: this.light.uniforms.uLampOn,
        uTint: { value: new THREE.Vector3().fromArray(tint as number[]) }, uClear: { value: clear }, uLit: { value: lit },
      },
      vertexShader: /* glsl */ `varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform vec3 uCamPos; uniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec3 uSkyZenith; uniform vec3 uSkyHorizon; uniform vec3 uAmbient;
        uniform vec3 uFogColor; uniform float uFogDensity;
        uniform sampler2D tN; uniform sampler2D tCaustics; uniform float uDepth; uniform float uLampOn; uniform vec3 uTint; uniform float uClear; uniform float uLit;
        varying vec3 vW;
        void main() {
          vec2 p = vW.xz;
          vec2 n1 = texture2D(tN, p * 0.13 + uTime * vec2(0.012, 0.008)).xy * 2.0 - 1.0;
          vec2 n2 = texture2D(tN, p * 0.31 - uTime * vec2(0.010, 0.016)).xy * 2.0 - 1.0;
          vec3 n = normalize(vec3((n1.x + n2.x) * 0.16, 1.0, (n1.y + n2.y) * 0.16));
          vec3 v = normalize(uCamPos - vW);
          bool under = v.y < 0.0;
          if (under) n = -n;
          float fr = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
          vec3 r = reflect(-v, n);
          vec3 sky = mix(uSkyHorizon, uSkyZenith, clamp(r.y * 1.4, 0.0, 1.0));
          float sun = max(uSunDir.y, 0.0);
          // sunlight dancing on the bottom, seen through the surface
          vec2 q = p + v.xz / max(abs(v.y), 0.3) * uDepth * 0.55 + n.xz * 0.6;
          float c = texture2D(tCaustics, q * 0.42 + uTime * 0.021).r * texture2D(tCaustics, q * 0.33 - uTime * 0.017 + 0.37).r;
          vec3 body = uTint * (uAmbient * 0.55 + uSunColor * 0.22 * sun);
          body *= 0.75 + 8.4 * (1.0 - uClear) * c * sun;          // (cloudy water shows less of it)
          body += mix(uTint, vec3(0.05, 0.42, 0.52), uLit) * uLit * uLampOn * (0.8 + 1.5 * c);          // underwater lights at night
          vec3 col = mix(body, sky, under ? 0.15 : fr);
          col += uSunColor * pow(max(dot(r, uSunDir), 0.0), 500.0) * 2.0;
          float a = under ? 0.5 : mix(uClear, 0.98, fr);
          float fog = 1.0 - exp(-pow(distance(vW, uCamPos) * uFogDensity, 2.0));
          col = mix(col, uFogColor, fog);
          gl_FragColor = vec4(col, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set((x0 + x1) / 2, p.level, (z0 + z1) / 2);
    mesh.renderOrder = 1;
    this.water.push(mat); this.poolMesh.push(mesh);
    this.interior.add(mesh);
    if (p.look === 'spring') this.interior.add(makeSteam(p.rect, p.level, this.group.position.y + p.level, this.light.uniforms.uLampOn));
  }

  /** Player position in this villa's own coordinates. */
  local(world: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    return out.copy(world).applyMatrix4(this.inv);
  }

  private addScreen(g: THREE.BufferGeometry): void {
    const mesh = new THREE.Mesh(g, this.material('screen', 'kit'));
    g.computeBoundingBox();
    const at = g.boundingBox!.getCenter(new THREE.Vector3()), n = new THREE.Vector3(0, 0, 1);
    let bd = Infinity;
    for (const tv of this.data?.tvs ?? []) {
      const d = Math.hypot(tv.p[0] - at.x, tv.p[1] - at.y, tv.p[2] - at.z);
      if (d < bd) { bd = d; n.set(Math.sin(tv.r), 0, Math.cos(tv.r)); }
    }
    const size = g.boundingBox!.getSize(new THREE.Vector3());
    this.screens.push({ mesh, on: false, at, n, w: Math.max(size.x, size.z), h: size.y, station: '', film: false });
    this.interior.add(mesh);
  }

  /** The shared video element and the lit-screen material. Made when the villa loads, so its shader is ready before a set is switched on. */
  private makeTv(): void {
    if (this.video) return;
    const v = document.createElement('video');
    v.loop = true; v.playsInline = true; v.preload = 'none'; v.crossOrigin = 'anonymous';
    const tex = new THREE.VideoTexture(v);
    tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = false;
    this.video = v;
    this.tvOn = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.25, 1.25, 1.25) });
    const card = document.createElement('canvas');
    card.width = 768; card.height = 432;
    const cardTex = new THREE.CanvasTexture(card);
    cardTex.colorSpace = THREE.SRGBColorSpace; cardTex.flipY = false; cardTex.anisotropy = 4;
    this.tvCard = new THREE.MeshBasicMaterial({ map: cardTex, color: new THREE.Color(1.1, 1.1, 1.1) });
  }

  /** Plays one of the films that ship with the game (a path under public/villa) on this set. */
  showFilm(screen: Screen, station: string, file: string): void {
    this.makeTv();
    for (const sc of this.screens) if (sc.film) sc.station = station;          // one picture for all of them
    screen.on = screen.film = true; screen.station = station;
    screen.mesh.material = this.tvOn!;
    this.playFilm(file);
  }

  /** Leaves the name card of a live station on this set. */
  showCard(screen: Screen, station: string, name: string, from: string): void {
    this.makeTv();
    screen.on = true; screen.film = false; screen.station = station;
    const tex = this.tvCard!.map as THREE.CanvasTexture, c = tex.image as HTMLCanvasElement, g = c.getContext('2d')!;
    drawCard(g, c.width, c.height, name, from);
    tex.needsUpdate = true;
    for (const sc of this.screens) if (sc !== screen && sc.on && !sc.film) this.turnOff(sc);          // there is one card
    screen.mesh.material = this.tvCard!;
    if (!this.screens.some((x) => x.film)) this.video!.pause();
  }

  /** The live picture itself lies behind the canvas: the glass becomes a hole to see it through, or the card again. */
  showThrough(screen: Screen, live: boolean): void {
    screen.mesh.material = live ? this.tvHole : this.tvCard!;
  }

  turnOff(screen: Screen): void {
    screen.on = screen.film = false; screen.station = '';
    screen.mesh.material = this.material('screen', 'kit');
    if (!this.screens.some((x) => x.film)) this.video?.pause();
  }

  /** Writes nothing but alpha 0. Without blending, or three.js would make it solid. */
  private readonly tvHole = new THREE.MeshBasicMaterial({ color: 0x000000, opacity: 0, blending: THREE.NoBlending, fog: false });

  private playFilm(file: string): void {
    const v = this.video!;
    if (!v.src.endsWith(file)) v.src = `${BASE}villa/${file}`;
    v.muted = false;
    // browsers may refuse sound that no key press or tap started: then play it silently
    v.play().catch(() => {
      v.muted = true;
      v.play().catch(() => {});
      // phones: the next tap or key press brings the sound back
      const unmute = (): void => {
        window.removeEventListener('pointerup', unmute); window.removeEventListener('keyup', unmute);
        if (!this.screens.some((x) => x.film)) return;
        v.muted = false;
        if (v.paused) v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
      };
      window.addEventListener('pointerup', unmute); window.addEventListener('keyup', unmute);
    });
  }

  private updateTv(player: THREE.Vector3): void {
    const v = this.video;
    if (!v) return;
    let best = Infinity, film = Infinity;
    const l = this.local(player, this.tmp);
    for (const sc of this.screens) if (sc.on) { const d = sc.at.distanceTo(l); best = Math.min(best, d); if (sc.film) film = Math.min(film, d); }
    if (best === Infinity) return;
    if (best > 45) {          // walked away: sets switch themselves off
      for (const sc of this.screens) this.turnOff(sc);
      return;
    }
    v.volume = THREE.MathUtils.clamp(1 - film / 16, 0, 1) ** 2 * 0.55 * this.volume;
  }
  /** Master volume for the televisions, 0..1. */
  volume = 1;

  /** `from`: who opens it (world space). A door swings away from them, if there is room on the other side. */
  toggleDoor(door: Door, from?: THREE.Vector3): void {
    door.open = !door.open;
    if (door.open && door.block) door.block.off = true;
    if (door.open && door.t === 0 && from && door.data.type === 'swing') door.swing = this.swingAway(door, from);
  }

  private swingAway(door: Door, from: THREE.Vector3): number {
    const d = door.data, h = d.hinge, w = this.world, f = door.leaf;
    if (!h || !w || !f) return 1;
    // which side is the open leaf on, and which side is the person?
    const l = this.local(from, this.tmp), ox = d.at[0] - h[0], oz = d.at[1] - h[1], side = (l.x - h[0]) * -oz + (l.z - h[1]) * ox;
    if (side * (d.open ?? 1.5) > 0) return 1;           // it already opens away from them
    const y = this.group.position.y + d.y + 0.02;
    let free = true;
    door.swing = -1;
    for (const t of [0.35, 0.5, 0.65, 0.8, 1]) {
      this.layLeaf(door, t);
      for (let k = 0.35; k <= 1 && free; k += 0.13) {
        const x = f.ax + (f.bx - f.ax) * k, z = f.az + (f.bz - f.az) * k;
        free = !w.blockIn(x - 0.04, x + 0.04, z - 0.04, z + 0.04, y + 0.05, y + 1.95) && !w.atLeaf(x, z, 0.04, y, f) && Math.abs(w.groundAt(x, z, y) - y) < 0.12;
      }
    }
    door.swing = 1;
    this.layLeaf(door, 0);
    return free ? -1 : 1;
  }

  /** Puts the solid leaf of a door where the drawn one is, `t` of the way from shut (0) to open (1). */
  private layLeaf(door: Door, t: number): void {
    const d = door.data, e = t * t * (3 - 2 * t), h = d.hinge;
    let ax: number, az: number, bx: number, bz: number;
    if (d.type === 'swing' && h) {
      const ox = 2 * (d.at[0] - h[0]), oz = 2 * (d.at[1] - h[1]), turn = (d.open ?? 1.5) * e * door.swing, k = Math.cos(turn), m = Math.sin(turn);
      ax = h[0]; az = h[1]; bx = ax + ox * k + oz * m; bz = az - ox * m + oz * k;
    } else {
      const sx = d.slide?.[0] ?? 0, sz = d.slide?.[1] ?? 0, l = Math.hypot(sx, sz) || 1, x = d.at[0] + sx * e, z = d.at[1] + sz * e;
      ax = x - (sx / l) * d.w / 2; az = z - (sz / l) * d.w / 2; bx = x + (sx / l) * d.w / 2; bz = z + (sz / l) * d.w / 2;
    }
    const a = toWorld(this.site, ax, az), b = toWorld(this.site, bx, bz);
    door.leaf!.set(a[0], a[1], b[0], b[1]);
  }

  /** Lamp level 0..1 for the hour of day (or the player's choice at a switch). */
  update(dt: number, player: THREE.Vector3, hour: number, time = 0, loose = true, eye: THREE.Vector3 = player): void {
    this.time = time;
    const s = this.site, dist = Math.hypot(player.x - s.x, player.z - s.z), off = Math.hypot(eye.x - s.x, eye.z - s.z);
    if (!this.ready && dist < LOADED && !this.hold) void this.loadFull();
    const near = this.ready && dist < this.shown;
    if (this.full) this.full.visible = near;
    if (this.lod) this.lod.visible = !near;
    this.interior.visible = this.ready && off < 130;
    if (this.yard) this.yard.visible = near && !this.interior.visible;
    if (this.interior.visible) {
      const was = this.look, indoors = off < (s.indoors ?? 130), coarse = this.coarse.length > 0 && off - this.half > (was?.coarse ? 42 : 45);      // (a little slack, so that it does not flicker on the border)
      if (!was || was.coarse !== coarse || was.indoors !== indoors) {
        this.look = { coarse, indoors };
        for (const m of this.indoorThings) m.visible = indoors;
        for (const m of coarse ? this.fine : this.coarse) m.visible = false;
        for (const m of coarse ? this.coarse : this.fine) m.visible = indoors || !this.indoorThings.includes(m as THREE.Mesh);
      }
    }
    if (this.farWalls && near) {
      const far = off - this.half > 140;
      if (far !== this.farWalls.visible) { this.farWalls.visible = far; for (const m of this.walls) m.visible = !far; }
    }
    if (near) {
      const look = this.farDoors && off > 85 ? 'far' : this.doors.every((d) => !d.open && d.t === 0) ? 'shut' : 'own';
      if (look !== this.doorLook) {
        this.doorLook = look;
        if (this.farDoors) this.farDoors.visible = look === 'far';
        for (const m of this.shutDoors) m.visible = look === 'shut';
        for (const d of this.doors) if (d.node) d.node.visible = look === 'own';
      }
    }
    // lamps: on at night, low by day while someone is indoors (windowless rooms would be gloomy), or as set at a switch
    const night = hour < 6.2 || hour > 17.9;
    if (night !== this.wasNight) { this.wasNight = night; this.lampsWanted = null; }      // dusk and dawn undo what was set at a switch
    const full = this.site.lamp ?? 1;
    let want = night ? full : 0;
    if (this.lampsWanted != null) want = this.lampsWanted ? full : 0;
    else if (!night && near && this.data?.indoor) {
      const l = this.local(player, this.tmp);
      if (this.indoors(l)) want = Math.min(0.6, full);
    }
    const u = this.light.uniforms.uLampOn;
    u.value += (want - u.value) * (1 - Math.exp(-dt * (want > 0 && want < 1 ? 2 : 5)));
    if (!near) return;
    this.orderGlass();
    this.updateTv(player);
    for (const d of this.doors) {
      const target = d.open ? 1 : 0;
      // the whole doorway becomes solid again once the door is shut and nobody stands in it
      const rest = !d.open && d.t === 0 ? d.block : null;
      if (rest?.off && !(player.x > rest.minX - 0.32 && player.x < rest.maxX + 0.32 && player.z > rest.minZ - 0.32 && player.z < rest.maxZ + 0.32 && player.y < rest.y1 && player.y > rest.y0 - 1.7)) rest.off = false;
      if (d.t === target || !d.node) continue;
      const reach = d.data.type === 'swing' ? Math.abs(d.data.open ?? 1.5) * d.data.w : Math.hypot(d.data.slide?.[0] ?? 0, d.data.slide?.[1] ?? 0);
      if (d.leaf) { const f = d.leaf; d.t = turnLeaf(f, d.t, target, dt * 1.6, reach, (t) => this.layLeaf(d, t), player, 0.3, loose ? (x, z) => this.world!.roomBeside(x, z, 0.28, player.y, f) : undefined, d.data.type === 'swing' ? d.through : undefined); }
      else d.t = THREE.MathUtils.clamp(d.t + Math.sign(target - d.t) * dt * 1.6, 0, 1);
      const e = d.t * d.t * (3 - 2 * d.t);
      if (d.data.type === 'swing') d.node.rotation.y = (d.data.open ?? 1.5) * e * d.swing;
      else d.node.position.set(d.home.x + (d.data.slide?.[0] ?? 0) * e, d.home.y, d.home.z + (d.data.slide?.[1] ?? 0) * e);
    }
  }

  /**
   * How far along a ray (world space) the camera may go before it would enter a wall, floor or roof.
   * Returns `max` when nothing is in the way.
   */
  clipRay(origin: THREE.Vector3, dir: THREE.Vector3, max: number): number {
    if (!this.data) return max;
    return this.ray(this.local(origin, this.tmp), this.tmp2.copy(dir).transformDirection(this.inv), max);
  }

  /** True when no wall, floor or closed solid door stands between two points (villa space). */
  sees(a: THREE.Vector3, b: THREE.Vector3): boolean {
    const d = this.tmp2.copy(b).sub(a), len = d.length();
    if (len < 0.3) return true;
    return this.ray(this.tmp.copy(a), d.divideScalar(len), len - 0.25) >= len - 0.25;
  }

  /** Which part with lamps of its own (VillaSite.zones) a point lies in, or -1. */
  zoneAt(l: { x: number; z: number }): number { return this.site.zones?.findIndex((r) => l.x > r[0] && l.x < r[2] && l.z > r[1] && l.z < r[3]) ?? -1; }

  /** True on the floors of the house itself (not the terrace or the garden). */
  indoors(l: THREE.Vector3): boolean {
    return !!this.data?.indoor?.some((r) => l.x > r[0] && l.x < r[2] && l.z > r[1] && l.z < r[3] && l.y > (r[4] ?? -0.5) && l.y < (r[5] ?? 40));
  }

  /**
   * Lamp light arriving at a point (villa space), as baked into the probe grid: writes its colour, scaled so that the
   * brightest channel is 1, into `out` and returns how strong it is (irradiance, with every lamp fully on).
   */
  lampAt(l: THREE.Vector3, out: THREE.Color): number {
    const p = this.probe, zone = this.zoneAt(l), lit = zone < 0 ? 1 : this.light.uniforms.uZoneOn.value[zone];
    if (!p) return 0;
    const ix = Math.round((l.x - p.min[0]) / p.cell[0]), iy = Math.round((l.y - p.min[1]) / p.cell[1]), iz = Math.round((l.z - p.min[2]) / p.cell[2]);
    if (ix < 0 || iy < 0 || iz < 0 || ix >= p.nx || iy >= p.ny || iz >= p.nz) return 0;
    const k = ((iz * p.ny + iy) * p.nx + ix) * 4, a = p.data;
    // light from above and from below, both stored as square roots
    const ch = (c: number) => { const u = a[k + c] / 255, d = a[p.len + k + c] / 255; return (u * u + d * d) * 0.5 * LAMP_RANGE * Math.PI; };
    const r = ch(0), g = ch(1), b = ch(2), m = Math.max(r, g, b);
    if (m < 1e-4) return 0;
    out.setRGB(r / m, g / m, b / m);
    return m * lit;
  }

  /**
   * For a swimmer in one of the pools: the nearest spot on the deck beside it (villa space), or null when the edge is
   * more than `reach` away or there is nothing to stand on beyond it.
   */
  poolExit(l: THREE.Vector3, reach: number, out: THREE.Vector3): boolean {
    const w = this.world;
    if (!this.data || !w) return false;
    for (const p of this.data.pools) {
      const [x0, z0, x1, z1] = p.rect;
      if (l.x < x0 || l.x > x1 || l.z < z0 || l.z > z1 || l.y > p.level + 0.3) continue;
      const cx = THREE.MathUtils.clamp(l.x, x0 + 0.4, x1 - 0.4), cz = THREE.MathUtils.clamp(l.z, z0 + 0.4, z1 - 0.4);
      const sides: [number, number, number][] = [[l.x - x0, x0 - 0.85, cz], [x1 - l.x, x1 + 0.85, cz], [l.z - z0, cx, z0 - 0.85], [z1 - l.z, cx, z1 + 0.85]];
      sides.sort((a, b) => a[0] - b[0]);
      for (const [d, ex, ez] of sides) {
        if (d > reach) break;
        const [wx, wz] = toWorld(this.site, ex, ez), fy = this.group.position.y, g = w.groundAt(wx, wz, fy + p.level + 0.6);
        // a deck at about the height of the rim, with room to stand
        if (g > fy + p.level - 0.1 && g < fy + p.level + 0.3 && !w.blocked(wx, wz, 0.3, g)) { out.set(ex, g - fy, ez); return true; }
      }
    }
    return false;
  }

  private ray(o: THREE.Vector3, d: THREE.Vector3, max: number): number {
    let best = max;
    for (const b of this.camBoxes) {
      let t0 = 0, t1 = best;
      for (let a = 0; a < 3; a++) {
        const oa = a === 0 ? o.x : a === 1 ? o.y : o.z, da = a === 0 ? d.x : a === 1 ? d.y : d.z;
        const lo = b[a], hi = b[a + 3];
        if (Math.abs(da) < 1e-6) { if (oa < lo || oa > hi) { t0 = 1; t1 = 0; break; } continue; }
        let ta = (lo - oa) / da, tb = (hi - oa) / da;
        if (ta > tb) { const q = ta; ta = tb; tb = q; }
        if (ta > t0) t0 = ta;
        if (tb < t1) t1 = tb;
        if (t0 > t1) break;
      }
      if (t0 <= t1 && t0 < best) {
        const door = this.doorBoxOf.get(b);
        if (!door || !door.open) best = t0;
      }
    }
    return best;
  }
}
