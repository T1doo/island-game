import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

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

export interface PropPart { kind: string; lods: THREE.BufferGeometry[] }

export interface GameAssets {
  meta: WorldMeta;
  height: Float32Array;
  splat: Uint8ClampedArray; aux: Uint8ClampedArray; mapSize: number;
  zones: Uint8Array;
  veg: Float32Array;
  tex: Record<string, THREE.Texture>;
  props: Map<string, PropPart[]>;
  mapImage: HTMLImageElement;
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

export async function loadAssets(onProgress: (f: number, label: string) => void): Promise<GameAssets> {
  let done = 0;
  const total = 26;
  const tick = (label: string) => { done++; onProgress(Math.min(1, done / total), label); };
  const track = <T>(p: Promise<T>, label: string): Promise<T> => p.then((v) => { tick(label); return v; });

  const texLoader = new THREE.TextureLoader();
  const loadTex = (name: string, srgb: boolean, repeat = true) => track(texLoader.loadAsync(`${BASE}textures/${name}.png`).then((t) => {
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    t.anisotropy = 8;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  }), '贴图');

  const texNames: [string, boolean][] = [
    ['sand', true], ['grass', true], ['dirt', true], ['rock', true],
    ['sand_n', false], ['grass_n', false], ['dirt_n', false], ['rock_n', false],
    ['water_n', false], ['foam', false], ['noise', false], ['caustics', false], ['leaves', true],
  ];

  const [metaBuf, heightBuf, splatIm, auxIm, zonesBuf, vegBuf, gltf, mapImage, ...texList] = await Promise.all([
    track(fetchBuf('data/world.json'), '世界数据'),
    track(fetchBuf('data/height.bin'), '地形'),
    track(loadImage('data/splat.png'), '地表'),
    track(loadImage('data/aux.png'), '海岸'),
    track(fetchBuf('data/zones.bin'), '区域'),
    track(fetchBuf('data/veg.bin'), '植被'),
    track(new GLTFLoader().loadAsync(`${BASE}models/props.glb`), '模型'),
    track(loadImage('data/map.png'), '地图'),
    ...texNames.map(([n, s]) => loadTex(n, s)),
  ]);

  const meta = JSON.parse(new TextDecoder().decode(metaBuf)) as WorldMeta;
  const h16 = new Uint16Array(heightBuf);
  const height = new Float32Array(h16.length);
  const range = meta.hMax - meta.hMin;
  for (let i = 0; i < h16.length; i++) height[i] = meta.hMin + (h16[i] / 65535) * range;

  const tex: Record<string, THREE.Texture> = {};
  texNames.forEach(([n], i) => { tex[n] = texList[i]; });

  // model parts: "<asset>__<kind>__lod<N>"
  const props = new Map<string, PropPart[]>();
  gltf.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const match = /^(.+?)__(.+?)__lod(\d)/.exec(m.name);
    if (!match) return;
    const [, asset, kind, lod] = match;
    if (!props.has(asset)) props.set(asset, []);
    const parts = props.get(asset)!;
    let part = parts.find((p) => p.kind === kind);
    if (!part) { part = { kind, lods: [] }; parts.push(part); }
    const g = m.geometry;
    g.computeBoundingSphere(); g.computeBoundingBox();
    part.lods[Number(lod)] = g;
  });

  tick('完成');
  return {
    meta, height, splat: imageData(splatIm), aux: imageData(auxIm), mapSize: splatIm.width,
    zones: new Uint8Array(zonesBuf), veg: new Float32Array(vegBuf), tex, props, mapImage,
  };
}
