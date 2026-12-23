import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { loadHeld } from '../game/held';
import { whenRestored } from '../render/lost';
import { AS_STORED, onPhone } from './phoneTextures';
import { parseCave, type CaveData } from '../cave/data';
import { parseIsles, type Isles } from '../world/isles/data';
import type { FineGround } from '../world/isles/ground';

const BASE = import.meta.env.BASE_URL;

export interface Landmarks {
  spawn: { x: number; y: number; z: number };
  camp: { x: number; y: number; z: number };
  clearing: { x: number; y: number; z: number; r: number };
  pool: { x: number; z: number; r: number; level: number };
  summit: { x: number; y: number; z: number };
  cave: { x: number; y: number; z: number; dirX: number; dirZ: number };
  pier: { x: number; z: number; y: number; len: number; width: number; deck: number; yaw: number };
  surf: { x: number; y: number; z: number };
  lagoon: { x: number; z: number; r: number };
  islet: { x: number; y: number; z: number };
  cliffs: { x: number; y: number; z: number };
  fall: { x: number; z: number; top: number; bottom: number; dirX: number; dirZ: number; width: number };
}

export interface WorldMeta {
  size: number; n: number; hMin: number; hMax: number; zonesN: number;
  zoneNames: string[];
  landmarks: Landmarks;
  river: number[][]; upper: number[][];
  paths: { id: string; pts: number[][] }[];
  veg: Record<string, { offset: number; count: number }>;
}

/** One material slice of a model. Scanned assets carry their own textured material in `src`. */
export interface PropPart { kind: string; key: string; lods: THREE.BufferGeometry[]; src?: THREE.MeshStandardMaterial }

/** Third-party scans processed by tools/assets/build_models.mjs. */
const SCAN_PACKS = ['flora', 'props2', 'items'];
/** Models built by the Blender scripts: props.glb (build_all.py) and scenery.glb (build_scenery.py). */
// later packs override assets of the same name in earlier ones (plants.glb: remodelled palms, banana plant and camp;
// trees.glb: the jungle's trees and bushes; stones.glb: every natural and carved stone, build_stones.py;
// woodwork.glb: the timber things of the forests; springs.glb: the hot spring terraces, build_springs.py; seafall.glb: the cliff of 海崖瀑布, build_seafall.py; spa.glb: the hut and the egg stall beside them, build_spa.py; rail.glb: the stations of the little railway; cable.glb: the cable car, build_cable.py; mangrove.glb: everything of 红树湾, build_mangrove.py; turtles.glb: what stands on 海龟沙滩, build_turtles.py; garden.glb: what stands and grows in 半亩园, build_garden.py; pastimes.glb: the stands of the bicycles and of the sticks for writing in the sand, build_pastimes.py; coast.glb: what stands along the two coast paths, build_coast.py; canopy.glb: the canopy walk, build_canopy.py; days.glb: 七日滩 and what stands there from day to day, build_days.py; tales.glb: what goes from hand to hand in the residents' wishes, build_tales.py;
// park.glb: the amusement park, build_park.py, first because its names are its own; ranch.glb: the riding stable 云坡牧场, build_ranch.py; home.glb: frames, letter box, clock and quilt for one's own house, build_home.py)
// phoenix.glb: the old tree and the swing of 凤凰花谷, build_phoenix.py
const MODEL_PACKS = ['park', 'props', 'plants', 'trees', 'scenery', 'play', 'surf', 'shore', 'build', 'sail', 'npc', 'forest', 'bay', 'trail', 'harbor', 'summit', 'newyear', 'woodwork', 'stones', 'springs', 'seafall', 'turtles', 'mirror', 'spa', 'strand', 'teahouse', 'tea', 'rail', 'cable', 'mangrove', 'garden', 'phoenix', 'pastimes', 'canopy', 'days', 'tales', 'coast', 'haul', 'ranch', 'home'];

export interface GameAssets {
  meta: WorldMeta;
  height: Float32Array;
  splat: Uint8ClampedArray; aux: Uint8ClampedArray; mapSize: number;
  zones: Uint8Array;
  veg: Float32Array;
  tex: Record<string, THREE.Texture>;
  terrain: { color: THREE.DataArrayTexture; normal: THREE.DataArrayTexture };
  props: Map<string, PropPart[]>;
  mapImage: HTMLImageElement;
  /** 回声洞: rock, lights and mouths (tools/cave/bake.mjs) */
  cave: CaveData;
  /** the islands off Crescent Bay (tools/terrain/isles.mjs) */
  isles: Isles;
  /** set by applyIsles: their ground on a finer grid, and grid points where the water shaders are given a lower ground */
  fine?: FineGround; waterline?: Map<number, number>;
}

async function fetchBuf(url: string): Promise<ArrayBuffer> {
  const r = await fetch(BASE + url);
  if (!r.ok) throw new Error(`加载失败: ${url}`);
  return r.arrayBuffer();
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error(`加载失败: ${url}`));
    im.src = BASE + url;
  });
}

function imageData(im: HTMLImageElement): Uint8ClampedArray {
  const c = document.createElement('canvas');
  c.width = im.width; c.height = im.height;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(im, 0, 0);
  return g.getImageData(0, 0, im.width, im.height).data;
}

/** Terrain layers, in texture-array order (must match tools/assets/pack_terrain.mjs). */
const TERRAIN_LAYERS = ['sand', 'ripple', 'grass', 'litter', 'dirt', 'cliff', 'summit', 'moss', 'pebbles', 'crag'];

/** Loads `<name><suffix>.webp` for every layer into one 2D array texture. */
async function loadLayerArray(suffix: string, srgb: boolean, tick: () => void): Promise<THREE.DataArrayTexture> {
  const S = onPhone() ? 512 : 1024, n = TERRAIN_LAYERS.length;
  const read = async (tick?: () => void): Promise<Uint8Array<ArrayBuffer>> => {
    const data = new Uint8Array(S * S * 4 * n);
    await Promise.all(TERRAIN_LAYERS.map(async (name, i) => {
      const r = await fetch(`${BASE}textures/terrain/${name}${suffix}.webp`);
      if (!r.ok) throw new Error(`加载失败: ${name}${suffix}`);
      // (bottom row first: the shaders let v run upwards, and the normals lean the right way only then)
      const bmp = await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', colorSpaceConversion: 'none', premultiplyAlpha: 'none', resizeWidth: S, resizeHeight: S, resizeQuality: 'high' });
      const c = document.createElement('canvas');
      c.width = S; c.height = S;
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(bmp, 0, 0, S, S);
      data.set(g.getImageData(0, 0, S, S).data, i * S * S * 4);
      bmp.close();
      tick?.();
    }));
    return data;
  };
  const t = new THREE.DataArrayTexture(await read(tick), S, S, n);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8;
  t.needsUpdate = true;
  // 36 MB each: once on the graphics card they are not kept in main memory, but read again if the card is taken away
  t.onUpdate = () => { t.image.data = null as unknown as Uint8Array<ArrayBuffer>; };
  whenRestored(() => { void read().then((data) => { t.image.data = data; t.needsUpdate = true; }); });
  return t;
}

/**
 * Sorts the meshes of a model pack into parts per asset.
 * Model parts are named "<asset>__<kind>__lod<N>"; scans use "<asset>__tex-<family>-<material>__lod<N>".
 */
export function registerParts(props: Map<string, PropPart[]>, g: GLTF, scan: boolean, replace = false): void {
  g.scene.updateMatrixWorld(true);
  // a pack loaded with `replace` takes over the assets it shares with earlier packs (remodelled palms, banana, camp)
  const fresh = new Set<string>();
  g.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const match = /^(.+?)__(.+?)__lod(\d)/.exec(m.name);
    if (!match) return;
    const [, asset, key, lod] = match;
    if (replace && !fresh.has(asset)) { fresh.add(asset); props.delete(asset); }
    // scans are named tex-<family>-<material>: the part keeps the plain family (rock, leaf, solid) as its kind
    const kind = scan ? key.split('-')[1] : key;
    if (!props.has(asset)) props.set(asset, []);
    const parts = props.get(asset)!;
    let part = parts.find((p) => p.key === key);
    if (!part) { part = { kind, key, lods: [] }; parts.push(part); }
    const geo = m.geometry;
    const src = geo.getAttribute('position');
    if (scan || !(src.array instanceof Float32Array)) {
      // meshopt-quantised positions live in integer space with the scale on the node: bake it into floats
      const pos = new Float32Array(src.count * 3);
      for (let i = 0; i < src.count; i++) { pos[i * 3] = src.getX(i); pos[i * 3 + 1] = src.getY(i); pos[i * 3 + 2] = src.getZ(i); }
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.applyMatrix4(m.matrixWorld);
    }
    if (scan) {
      part.src = m.material as THREE.MeshStandardMaterial;
      if (kind === 'leaf') {
        // wind weights for the shared sway shader: stiff at the root, loose at the tips
        geo.computeBoundingBox();
        const top = Math.max(0.2, geo.boundingBox!.max.y), p = geo.getAttribute('position');
        const wind = new Float32Array(p.count * 2);
        for (let i = 0; i < p.count; i++) {
          wind[i * 2] = Math.pow(Math.min(1, Math.max(0, p.getY(i) / top)), 1.4) * Math.min(1, top * 0.6) * 0.8;
          wind[i * 2 + 1] = Math.sin(p.getX(i) * 3.1 + p.getZ(i) * 2.3) * 0.5 + 0.5;
        }
        geo.setAttribute('uv1', new THREE.BufferAttribute(wind, 2));
      }
      for (const t of [part.src.map, part.src.normalMap, part.src.roughnessMap]) if (t) t.anisotropy = 4;
    }
    geo.computeBoundingSphere(); geo.computeBoundingBox();
    part.lods[Number(lod)] = geo;
  });
}

export async function loadAssets(onProgress: (f: number, label: string) => void): Promise<GameAssets> {
  let done = 0;
  const total = 35 + TERRAIN_LAYERS.length * 2 + SCAN_PACKS.length + MODEL_PACKS.length;
  const tick = (label: string) => { done++; onProgress(Math.min(1, done / total), label); };
  const track = <T>(p: Promise<T>, label: string): Promise<T> => p.then((v) => { tick(label); return v; });

  const texLoader = new THREE.TextureLoader();
  const loadTex = (name: string, srgb: boolean, repeat = true) => track(texLoader.loadAsync(`${BASE}textures/${name.includes('.') ? name : name + '.png'}`).then((t) => {
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    t.anisotropy = 8;
    if (AS_STORED.test(name)) t.flipY = false;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  }), '贴图');

  const texNames: [string, boolean][] = [
    ['rock', true], ['rock_n', false],
    ['water_n', false], ['foam', false], ['noise', false], ['caustics', false], ['leaves2.webp', true], ['blossom.webp', true], ['art.webp', true],
    ['bark_jungle_c.webp', true], ['bark_jungle_n.webp', false], ['bark_palm_c.webp', true], ['bark_palm_n.webp', false],
    ['thatch_c.webp', true], ['thatch_n.webp', false], ['bamboo_c.webp', true], ['bamboo_n.webp', false], ['planks_c.webp', true], ['planks_n.webp', false],
    ['wood_c.webp', true], ['wood_n.webp', false], ['plaster_c.webp', true], ['plaster_n.webp', false], ['stone_c.webp', true], ['stone_n.webp', false], ['carved_c.webp', true], ['carved_n.webp', false], ['boards_c.webp', true], ['boards_n.webp', false], ['isles_c.webp', true], ['isles_n.webp', false], ['gravel_c.webp', true], ['gravel_n.webp', false],
  ];

  const scanLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const scansP = Promise.all(SCAN_PACKS.map((n) => track(scanLoader.loadAsync(`${BASE}models/${n}.glb`), '模型')));
  const heldP = track(loadHeld(scanLoader, ['held', 'pals', 'finds', 'catch', 'lamp'].map((n) => `${BASE}models/${n}.glb`)), '物品');
  const terrainP = Promise.all([loadLayerArray('_c', true, () => tick('地表')), loadLayerArray('_n', false, () => tick('地表'))]);
  const gltfsP = Promise.all(MODEL_PACKS.map((n) => track(scanLoader.loadAsync(`${BASE}models/${n}.glb`), '模型')));
  const caveP = track(fetchBuf('data/cave.dat').then(parseCave), '洞穴');
  const islesP = track(loadImage('data/isles.png').then((im) => parseIsles(imageData(im))), '小岛');
  const [metaBuf, heightBuf, splatIm, auxIm, zonesBuf, vegBuf, mapImage, ...texList] = await Promise.all([
    track(fetchBuf('data/world.json'), '世界数据'),
    track(fetchBuf('data/height.bin'), '地形'),
    track(loadImage('data/splat.png'), '地表'),
    track(loadImage('data/aux.png'), '海岸'),
    track(fetchBuf('data/zones.bin'), '区域'),
    track(fetchBuf('data/veg.bin'), '植被'),
    track(loadImage('data/map.png'), '地图'),
    ...texNames.map(([n, s]) => loadTex(n, s)),
  ]);

  const scans = await scansP, gltfs = await gltfsP;
  await heldP;
  const meta = JSON.parse(new TextDecoder().decode(metaBuf)) as WorldMeta;
  const h16 = new Uint16Array(heightBuf);
  const height = new Float32Array(h16.length);
  const range = meta.hMax - meta.hMin;
  for (let i = 0; i < h16.length; i++) height[i] = meta.hMin + (h16[i] / 65535) * range;

  const tex: Record<string, THREE.Texture> = {};
  texNames.forEach(([n], i) => { tex[n.replace('.webp', '')] = texList[i]; });
  tex.leaves = tex.leaves2;      // photographed twig atlas (tools/textures/make_leaf_atlas.py)

  const props = new Map<string, PropPart[]>();
  gltfs.forEach((g, i) => registerParts(props, g, false, i > 0));
  for (const g of scans) registerParts(props, g, true);

  const [terrainColor, terrainNormal] = await terrainP;
  tick('完成');
  return {
    meta, terrain: { color: terrainColor, normal: terrainNormal }, height, splat: imageData(splatIm), aux: imageData(auxIm), mapSize: splatIm.width,
    zones: new Uint8Array(zonesBuf), veg: new Float32Array(vegBuf), tex, props, mapImage, cave: await caveP, isles: await islesP,
  };
}
