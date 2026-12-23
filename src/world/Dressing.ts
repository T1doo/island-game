import * as THREE from 'three';
import type { GameAssets, PropPart } from '../core/Assets';
import { dressMaterial, glowLevel, type DressMaterial } from './dressMaterials';
import { layoutOf, StaticBatch, type BatchItem } from '../render/StaticBatch';
import { buildHull, type Hull } from './Hull';
import { buildShape, type SolidShape } from './Solids';
import { TYPES } from './Vegetation';
import type { World } from './World';

export interface PlaceOptions {
  /** height of the model's origin; the ground when left out */
  y?: number;
  scale?: number;
  /** tipped forward by this angle after turning (things fixed to a rock face) */
  pitch?: number;
  /** turned about the axis it looks along, after that (something hung crooked) */
  roll?: number;
  /** colour of the painted and cloth parts */
  tint?: THREE.ColorRepresentation;
  /**
   * how it collides: 'low' can be stepped on where it is low enough, 'tall' blocks everywhere it stands, 'post' is a
   * thin pole. 'mesh' collides exactly as drawn, with floors, stairs, doorways, railings and ceilings (see Hull): the
   * right choice for anything that can be entered, climbed or walked under.
   */
  solid?: 'low' | 'tall' | 'post' | 'mesh';
  /** metres pushed into the ground */
  sink?: number;
  /** which parts collide (default: everything but cloth, nets and lamps) */
  kinds?: string[];
  /** hidden beyond this distance (default 280 m) */
  far?: number;
}

interface Queued { asset: string; m: THREE.Matrix4; tint: THREE.Color; far: number }
/** Something with its own mesh (a painted sign, a run of stairs), hidden beyond `far`. */
interface Loose { obj: THREE.Object3D; center: THREE.Vector3; radius: number; far: number }

/** parts that never collide: cloth, nets, lamps, and anything marked -deco */
const SOFT = /^(canvas|cloth|net|glow|frond|leaf)|-deco$/;
/** Models with an inside, a way up or a way under: these always collide as drawn, whatever `solid` says. */
const AS_DRAWN = new Set([
  'lifeguard', 'watchtower', 'hexPavilion', 'bellTower', 'cabana', 'stallFruit', 'stallDrinks', 'stallFish', 'shrine', 'torii', 'welcomeArch',
  'stoneArch', 'dolmen', 'well', 'swingFrame', 'noticeBoard', 'netRack', 'fishRack', 'boardRack', 'clothesline', 'grill', 'lighthouse',
  'tent', 'stoneHeadA', 'stoneHeadB', 'monolithA', 'monolithB', 'monolithC', 'monolithD',
]);
/** Metres from which the far model of a set piece is drawn, if it has one. */
const FAR = 24;
/** The same for things that are large and seen whole from further away. */
const FAR_OF: Record<string, number> = { ranchStable: 60, ranchEntry: 40, ranchRack: 36, farmArbour: 42, orangeTree: 34, mangoTree: 36, lycheeTree: 34, sunsetDeck: 60, seaBalcony: 60, boatSeat: 40, whaleBones: 60, shadowTerrace: 40, flowerVaultA: 45, flowerVaultB: 45, flowerVaultC: 45, treeHouse: 75, treeDeck: 75, canopyFirst: 60, canopySecond: 60, canopyThird: 70, poolDeck: 70, poolTree: 80, raftLanding: 60, raftStage: 60, watchtower: 60, climbShelter: 45, strawButt: 32, slideRail: 45, gourdFrame: 45, strawBank: 45, archeryShed: 45, lakeJetty: 45, brookBridge: 40, waterSlide: 60, railHamlet: 70, railTea: 70, railSurf: 70, railTower: 70, railCoal: 40, cableHall: 70, cableTop: 45, cableLow: 45, cableTowerA: 70, cableTowerB: 70, cableTowerC: 70, mangroveDock: 45, mangroveHide: 45 };
const FONT = '"Noto Serif SC", "Songti SC", "STKaiti", "KaiTi", "SimSun", serif';

/** Buildings whose stone parts are dressed blocks: they get the cut granite of the terraces they stand on, not the picture of a cliff. */
const HEWN = new Set(['lighthouse', 'hexPavilion', 'torii', 'stoneTable']);

/**
 * Places the set pieces of scenery.glb and dressing.glb (huts, bridges' towers, lanterns, signs…).
 * Pieces are queued with `place`, then `build` puts everything on the island that has the same material into one batch,
 * drawn with a single call (see StaticBatch); `update` hides loose pieces that are far away and lights the lamps at night.
 */
export class Dressing {
  readonly group = new THREE.Group();
  private queue: Queued[] = [];
  private batches: StaticBatch[] = [];
  private loose: Loose[] = [];
  private mats = new Map<string, DressMaterial>();
  private shapes = new Map<string, SolidShape | null>();
  private hulls = new Map<string, Hull | null>();
  private dummy = new THREE.Object3D();

  constructor(private world: World, private assets: GameAssets) {}

  has(asset: string): boolean { return this.assets.props.has(asset); }

  place(asset: string, x: number, z: number, yaw = 0, o: PlaceOptions = {}): void {
    const parts = this.assets.props.get(asset);
    if (!parts) { console.warn('dressing: no model', asset); return; }
    const scale = o.scale ?? 1;
    const y = (o.y ?? this.world.terrainAt(x, z)) - (o.sink ?? 0);
    const d = this.dummy;
    d.position.set(x, y, z); d.rotation.set(o.pitch ?? 0, yaw, o.roll ?? 0, 'YXZ'); d.scale.setScalar(scale); d.updateMatrix();
    this.queue.push({ asset, m: d.matrix.clone(), tint: new THREE.Color(o.tint ?? 0xffffff), far: o.far ?? 280 });
    if (o.solid === 'mesh' || AS_DRAWN.has(asset)) {
      if (!this.hulls.has(asset)) this.hulls.set(asset, buildHull(parts, (p) => (o.kinds ? o.kinds.includes(p.kind) : !SOFT.test(p.key)) && !(asset in FAR_OF && p.key === 'solid-shade')));
      const hull = this.hulls.get(asset);
      // a sign on two posts and a slide on legs are no wall: the camera looks past it
      // walls marked -cut open up in front of the player by themselves: the camera may stay outside those
      if (hull) this.world.addHull(asset, hull, x, y, z, yaw, scale, hull.radius * scale > 1 && asset !== 'noticeBoard' && asset !== 'waterSlide' && !parts.some((p) => p.key.endsWith('-cut')));
    } else if (o.solid === 'post') this.world.addCollider(x, z, 0.12 * scale);
    else if (o.solid) {
      const key = `${asset}:${o.solid}:${o.kinds ?? ''}`;
      if (!this.shapes.has(key)) {
        const kinds = o.kinds ?? [...new Set(parts.filter((p) => !SOFT.test(p.key)).map((p) => p.kind))];
        this.shapes.set(key, buildShape(parts, { kinds, tall: o.solid === 'tall', below: o.solid === 'tall' ? 1.6 : undefined }));
      }
      const shape = this.shapes.get(key);
      if (shape) this.world.addSolid(shape, x, y, z, yaw, scale);
    }
  }

  /** A painted sign: text on a board-coloured or clear ground. `w` × `h` metres, facing +Z before `yaw`. */
  label(text: string, x: number, y: number, z: number, yaw: number, w: number, h: number, o: { color?: string; bg?: string; tilt?: number; sub?: string; /** a sign that shines by itself, so much */ lit?: number } = {}): void {
    const cv = document.createElement('canvas');
    const px = 96;
    cv.width = Math.round(w * px * 2); cv.height = Math.round(h * px * 2);
    const g = cv.getContext('2d')!;
    if (o.bg) { g.fillStyle = o.bg; g.fillRect(0, 0, cv.width, cv.height); }
    g.fillStyle = o.color ?? '#3a2a1c';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = cv.height * (o.sub ? 0.5 : 0.66);
    g.font = `700 ${size}px ${FONT}`;
    const fit = cv.width * 0.9 / g.measureText(text).width;
    if (fit < 1) { size *= fit; g.font = `700 ${size}px ${FONT}`; }
    g.fillText(text, cv.width / 2, cv.height * (o.sub ? 0.38 : 0.52));
    if (o.sub) {
      let small = cv.height * 0.2;
      g.font = `600 ${small}px ${FONT}`;
      small *= Math.min(1, cv.width * 0.92 / g.measureText(o.sub).width);
      g.font = `600 ${small}px ${FONT}`;
      g.fillText(o.sub, cv.width / 2, cv.height * 0.8); }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, transparent: !o.bg, alphaTest: o.bg ? 0 : 0.35, roughness: 0.9, metalness: 0, ...(o.lit ? { emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: o.lit } : {}) }));
    mesh.position.set(x, y, z); mesh.rotation.set(o.tilt ?? 0, yaw, 0, 'YXZ');
    const holder = new THREE.Group(); holder.add(mesh);
    this.group.add(holder);
    this.loose.push({ obj: holder, center: new THREE.Vector3(x, y, z), radius: w, far: 90 });
  }

  /** Collision for what is drawn in world coordinates: triangles from Batch.solids. `masonry`: solid stone down to the ground, though only its outside is drawn. */
  solid(name: string, tris: number[], masonry = false): void { this.world.addTimber(name, tris, masonry); }

  /** Add something built elsewhere (a run of stairs) so that it is hidden with distance like the rest. */
  adopt(obj: THREE.Object3D, center: THREE.Vector3, radius: number, far: number): void {
    this.group.add(obj);
    this.loose.push({ obj, center, radius, far });
  }

  /** A batch made elsewhere (the stone path), drawn and hidden with the others. */
  batch(b: StaticBatch): void { this.group.add(b); this.batches.push(b); }

  private material(asset: string, part: PropPart): DressMaterial {
    // plants of the forest pack set out by hand look as they do in the forest: their own picture of leaves, plain stems
    const def = TYPES[asset], atlas = part.src ? undefined : asset.startsWith('mazeWall') || part.key === 'leaf-bloom' ? 'blossom' : def?.atlas, leaf = atlas && part.kind.startsWith('leaf');
    if (part.key === 'rock' && HEWN.has(asset)) part = { ...part, key: 'tri-stone-hewn', kind: 'tri-stone' };
    if (part.key === 'rock' && /^rock[SML]\d/.test(asset)) part = { ...part, key: 'rock-live' };
    if (atlas && part.key === 'bark' && !def?.bark) part = { ...part, key: 'bark-plain' };
    const key = part.src ? `${part.kind}:${part.src.uuid}` : leaf ? `${atlas}:${part.key}` : part.key;
    let m = this.mats.get(key);
    if (!m) { m = dressMaterial(part, this.assets.tex, leaf ? this.assets.tex[atlas] : undefined); this.mats.set(key, m); if (key === 'tri-stone-hewn') (m.mat as THREE.MeshStandardMaterial).color.setScalar(1.4); }
    return m;
  }

  build(): void {
    const groups = new Map<string, { dm: DressMaterial; keep: string[] | null; cast: boolean; plain: boolean; items: BatchItem[] }>();
    const tops = new Map<string, number>();
    for (const q of this.queue) {
      const parts = this.assets.props.get(q.asset)!;
      // the shadow of a towel or a cool box is too small to see from afar, and costs as much as the thing itself
      if (!tops.has(q.asset)) tops.set(q.asset, parts.reduce((t, p) => {
        const g = p.lods[0];
        if (!g.boundingBox) g.computeBoundingBox();
        const b = g.boundingBox!;
        return Math.max(t, b.max.y, 0.3 * (b.max.x - b.min.x), 0.3 * (b.max.z - b.min.z));
      }, 0));
      const shade = 60 * tops.get(q.asset)! * q.m.getMaxScaleOnAxis() + 20;
      const living = parts.some((p) => p.key === 'bark');                     // a tree in it throws its own shadow, only what is built in it has a stand-in
      for (const part of parts) {
        const dm = this.material(q.asset, part);
        // the second set of uv holds the wind's grip, which only cloth and leaves need
        const keep = part.src || /^(canvas|cloth|frond|bark|leaf)/.test(part.key) ? null : ['position', 'normal', 'color', 'uv'];
        // (creepers lie flat on their rock: a shadow of their own would not be seen)
        // some finely made things bring a plain shape that throws the shadow for all of them
        const plain = part.key.endsWith('-shade'), cast = dm.shadow && !/^creeper/.test(q.asset) && (plain || (living && /^(leaf|bark)$/.test(part.key)) || !parts.some((p) => p.key.endsWith('-shade')));
        // finely made pieces bring a plainer model for the distance (tools/blender/squeeze.mjs)
        const turn = FAR_OF[q.asset] ?? FAR, swap = part.lods[2] ? turn : Infinity;
        for (const [g, near, far] of [[part.lods[0], undefined, Math.min(q.far + 30, swap)], [part.lods[2], turn, q.far + 30]] as const) {
          if (!g) continue;
          const key = `${dm.mat.uuid}|${layoutOf(g, keep)}|${cast}`;
          let to = groups.get(key);
          if (!to) groups.set(key, to = { dm, keep, cast, plain, items: [] });
          to.items.push({ geometry: g, matrix: q.m, tint: q.tint, near, far, shade });
        }
      }
    }
    this.queue = [];
    for (const { dm, keep, cast, plain, items } of groups.values()) {
      const b = new StaticBatch(items, dm.mat, dm.tinted, keep);
      b.speck = !(dm.mat as THREE.MeshBasicMaterial).isMeshBasicMaterial;        // lamps glow however far away
      b.castShadow = cast; b.receiveShadow = true; b.shadowOnly = plain;
      if (dm.depth) b.customDepthMaterial = dm.depth;
      this.group.add(b);
      this.batches.push(b);
    }
  }

  update(cam: THREE.Vector3, hour: number, drawScale = 1): void {
    for (const b of this.batches) b.drawScale = drawScale;
    for (const l of this.loose) l.obj.visible = l.center.distanceTo(cam) - l.radius < l.far * drawScale;
    // lamps and flames: dim by day, bright from dusk to dawn
    const night = THREE.MathUtils.clamp(Math.max((hour - 17.6) / 1.2, (6.4 - hour) / 1.0), 0, 1);
    glowLevel.value = 1 + 1.6 * night;
  }
}
