import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { childOf } from './child';
import { addFaceShapes } from './face';
import { addSwayShapes } from './sway';
import type { BodyKind } from './looks';
import { decodeAnims, type AnimLibrary } from './clips';

const BASE = import.meta.env.BASE_URL + 'models/characters/';

export interface GarmentMeta { slot: string; hideBit?: number; lift?: number }
export interface BodyMeta {
  height: number; pelvis: number; hair: string[];
  head: { top: number; cy: number; half_w: number; half_d: number; eye_z: number; eye_y: number; eye_x: number; ear_x: number };
  garments: Record<string, GarmentMeta>;
  /** a child's body (see child.ts) */
  child?: boolean;
}
export interface BodyAsset { scene: THREE.Group; meta: BodyMeta }

const bodies = new Map<BodyKind, Promise<BodyAsset>>();
let metaP: Promise<Record<BodyKind, BodyMeta>> | null = null;
let animsP: Promise<AnimLibrary> | null = null;
const textures = new Map<string, THREE.Texture>();
const images = new Map<string, Promise<HTMLImageElement>>();
const texLoader = new THREE.TextureLoader();

async function get(url: string): Promise<Response> {
  const r = await fetch(BASE + url);
  if (!r.ok) throw new Error(`加载失败: ${url}`);
  return r;
}

export function loadBody(kind: BodyKind): Promise<BodyAsset> {
  let p = bodies.get(kind);
  if (!p) {
    metaP ??= get('characters.json').then((r) => r.json());
    p = Promise.all([new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(BASE + kind + '.glb'), metaP]).then(([gltf, meta]) => { addFaceShapes(gltf.scene); addSwayShapes(gltf.scene); return { scene: gltf.scene, meta: meta[kind] }; });
    bodies.set(kind, p);
  }
  return p;
}

const children = new Map<BodyKind, Promise<BodyAsset>>();
/** The same body as a child's. */
export function loadChild(kind: BodyKind): Promise<BodyAsset> {
  let p = children.get(kind);
  if (!p) children.set(kind, (p = loadBody(kind).then(childOf)));
  return p;
}

export function loadAnims(): Promise<AnimLibrary> {
  animsP ??= get('anims.bin').then((r) => r.arrayBuffer()).then(decodeAnims);
  return animsP;
}

/** A shared texture from tex/. Colour textures are sRGB, data textures (normals, roughness) linear. */
export function tex(name: string, srgb: boolean, repeat = 0): THREE.Texture {
  const key = `${name}|${repeat}`;
  let t = textures.get(key);
  if (!t) {
    t = texLoader.load(BASE + 'tex/' + name);
    t.flipY = false;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 4;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
    textures.set(key, t);
  }
  return t;
}

export function image(name: string): Promise<HTMLImageElement> {
  let p = images.get(name);
  if (!p) {
    p = new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => rej(new Error(`加载失败: ${name}`));
      im.src = BASE + 'tex/' + name;
    });
    images.set(name, p);
  }
  return p;
}

/** Fetch everything a character of this body needs, so it appears fully dressed on the first frame. */
export async function preloadCharacters(kinds: BodyKind[]): Promise<void> {
  await Promise.all([loadAnims(), ...kinds.map(loadBody), ...kinds.flatMap((k) => [image(`skin_${k}.webp`), image(`skin_${k}_r.webp`)])]);
}
