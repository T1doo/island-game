import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { G } from '../../render/globals';
import { LIT_BY, oneMaterial, onePiece, type Baked } from '../vehicles/materials';
import { SPEC } from './spec.gen';

/** The vehicles from the front to the back. */
export const CARS = ['loco', 'tender', 'coach', 'obs'] as const;
export type CarKind = (typeof CARS)[number];
/** Half the length of each vehicle over its beams. */
export const HALF: Record<CarKind, number> = { loco: SPEC.loco, tender: SPEC.tender, coach: SPEC.coach, obs: SPEC.coach };
/** Where the axles of each vehicle stand: z along it, and the radius. */
export const AXLES: Record<CarKind, { z: readonly number[]; r: number }> = {
  loco: { z: SPEC.pony, r: SPEC.axle }, tender: { z: SPEC.tenderAxles, r: SPEC.axle }, coach: { z: SPEC.coachAxles, r: SPEC.axle }, obs: { z: SPEC.coachAxles, r: SPEC.axle },
};
const F = SPEC.cab.floor, C = SPEC.coach_floor;
const PARTS = ['door', 'regulator', 'reverser', 'brake', 'needle', 'cord', 'bell'] as const;
export type Part = (typeof PARTS)[number] | 'fire' | 'coal';

/** The lamps and the fire, baked into the models. */
const LIGHTS: Record<CarKind, Baked[]> = {
  loco: [{ at: [0, F + 0.5, -1.15], r: 1.9, power: 1.3, fire: true }, { at: [0, 2.5, -1.4], r: 2.2, power: 1.4 }],
  tender: [{ at: [0, F + 0.6, 2.2], r: 2.6, power: 1.2, fire: true }],
  coach: [{ at: [0, C + 2.03, 0.9], r: 3.4, power: 5 }, { at: [0, C + 2.03, -0.9], r: 3.4, power: 5 }],
  obs: [{ at: [0, C + 2.03, 0], r: 3.4, power: 5 }, { at: [0, C + 2.03, -1.75], r: 3.4, power: 5 }],
};

export interface Car { kind: CarKind; root: THREE.Group; near: THREE.Mesh; far: THREE.Mesh }

/** The train put together from public/models/train.glb: one mesh for each vehicle, the wheels and rods as instances, the moving handles by themselves. */
export interface TrainModel {
  root: THREE.Group;
  cars: Car[];
  /** 0 to 10 small axles in the order of the vehicles; 0 and 1 the driving wheels */
  axles: THREE.InstancedMesh; drivers: THREE.InstancedMesh;
  /** left and right side of the engine */
  couple: THREE.InstancedMesh; rod: THREE.InstancedMesh; cross: THREE.InstancedMesh;
  parts: Record<Part, THREE.Mesh>;
  /** the shovel for the hands, and the coal lying on it */
  shovel: THREE.Mesh; lump: THREE.Mesh;
  /** head lamps and carriage lamps, tail lamps, the open fire */
  lamp: THREE.MeshStandardMaterial; tail: THREE.MeshStandardMaterial; ember: THREE.MeshStandardMaterial;
}

let pack: Promise<THREE.Group> | null = null;
export function loadTrain(): Promise<THREE.Group> {
  return pack ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${import.meta.env.BASE_URL}models/train.glb`).then((g) => g.scene);
}

export function buildTrain(pack: THREE.Group): TrainModel {
  const root = new THREE.Group();
  root.name = 'train';
  const mat = oneMaterial('train');
  const glowing = (color: number, name: string) => new THREE.MeshStandardMaterial({ name, color, emissive: color, emissiveIntensity: 0.2, roughness: 0.35 });
  const lamp = glowing(0xffe2a0, 'train-lamp'), tail = glowing(0xff3522, 'train-tail'), ember = glowing(0xff7a1e, 'train-ember');
  ember.onBeforeCompile = (sh) => {      // glowing coals below, flames licking up over them
    sh.uniforms.uTime = G.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFire;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFire = position.xy / 0.14;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uTime; varying vec2 vFire;
      float fh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float fn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fh(i), fh(i + vec2(1, 0)), f.x), mix(fh(i + vec2(0, 1)), fh(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <emissivemap_fragment>', `
      float lick = fn(vec2(vFire.x * 3.4, vFire.y * 2.2 - uTime * 3.1)) * 0.6 + fn(vec2(vFire.x * 7.0 + 3.0, vFire.y * 4.5 - uTime * 5.3)) * 0.4;
      float flame = smoothstep(0.15, 0.75, lick - vFire.y * 0.42 + 0.12), coal = fn(vFire * 6.0) * fn(vFire * 13.0 + uTime * 0.2);
      vec3 hot = mix(vec3(0.5, 0.05, 0.004), vec3(1.0, 0.55, 0.12), flame) + vec3(1.0, 0.24, 0.03) * coal * smoothstep(-0.1, -0.5, vFire.y) * 1.4;
      totalEmissiveRadiance = hot * length(emissive);`);
  };
  const glows: Record<string, THREE.MeshStandardMaterial> = { lamp, tail, ember };
  const node = (name: string): THREE.Object3D => { const n = pack.getObjectByName(`train_${name}`); if (!n) throw new Error(`train.glb has no node train_${name}`); return n; };
  /** the meshes of one node: its body, and what glows under it */
  const make = (name: string, lights: Baked[] = []): THREE.Mesh => {
    const { body, glow } = onePiece(node(name), lights), mesh = body ? new THREE.Mesh(body, mat) : new THREE.Mesh(glow.get('ember'), ember);
    mesh.name = `train-${name}`; mesh.castShadow = mesh.receiveShadow = !!body;
    if (body) for (const [kind, geo] of glow) mesh.add(new THREE.Mesh(geo, glows[kind]));
    return mesh;
  };
  const many = (name: string, n: number): THREE.InstancedMesh => {
    const im = new THREE.InstancedMesh(onePiece(node(name)).body!, mat, n);
    im.name = `train-${name}`; im.castShadow = im.receiveShadow = true; im.frustumCulled = false; root.add(im);
    return im;
  };
  const cars = CARS.map((kind): Car => {
    const g = new THREE.Group(), near = make(kind, LIGHTS[kind]), far = make(`${kind}_far`, LIGHTS[kind]);
    // (the lamps shine from both, so that they are seen from far away)
    far.visible = false; g.name = `train-car-${kind}`; g.add(near, far); root.add(g);
    return { kind, root: g, near, far };
  });
  const parts = {} as Record<Part, THREE.Mesh>;
  for (const p of [...PARTS, 'fire', 'coal'] as Part[]) {
    const mesh = parts[p] = make(p, p === 'coal' ? LIGHTS.tender : []);
    mesh.position.copy(node(p).position);
    (p === 'coal' ? cars[1] : cars[0]).root.add(mesh);
  }
  parts.fire.castShadow = false;
  signs(cars);
  const shovel = make('shovel'), lump = make('lump');
  shovel.add(lump); lump.visible = false;
  return { root, cars, axles: many('axle', 11), drivers: many('drive', 2), couple: many('couple', 2), rod: many('rod', 2), cross: many('cross', 2), parts, shovel, lump, lamp, tail, ember };
}

/** `lit` 0 to 1 the lamps, `fire` 0 to 1 the light that falls out of the open fire door, `heat` how bright the fire itself is. */
export function setLight(m: TrainModel, lit: number, fire: number, heat: number): void {
  m.lamp.emissiveIntensity = 0.2 + 2.1 * lit; m.tail.emissiveIntensity = 0.25 + 1.6 * lit; m.ember.emissiveIntensity = 0.25 + 2.6 * heat;
  LIT_BY.value.set(1.0 * fire, 0.36 * fire, 0.09 * fire, 1.15 * lit);
}

/** The painted names: the engine's plates and the line on the carriages, all from one sheet. */
function signs(cars: Car[]): void {
  const W = 1024, H = 384, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!, KAI = '"Kaiti SC", STKaiti, KaiTi, "Noto Serif CJK SC", "Songti SC", serif';
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = '#f0c25a'; c.font = `700 104px ${KAI}`;
  '茶山号'.split('').forEach((ch, i) => c.fillText(ch, 100 + i * 156, 66));
  c.fillStyle = '#f0c25a'; c.font = `700 88px ${KAI}`; c.fillText('壹', 640, 64); c.fillText('贰', 780, 64);
  const stops = ['渔村', '茶山', '长浪滩'], at = [150, 512, 850];
  c.fillStyle = '#23606f'; c.font = `700 96px ${KAI}`;
  stops.forEach((t, i) => c.fillText(t, at[i], 200));
  c.fillStyle = '#b8442f'; c.strokeStyle = '#b8442f'; c.lineWidth = 6;
  for (const [a, b] of [[270, 392], [632, 690]]) { c.beginPath(); c.moveTo(a, 202); c.lineTo(b, 202); c.stroke(); for (const x of [a, b]) { c.beginPath(); c.arc(x, 202, 10, 0, 7); c.fill(); } }
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({ name: 'train-signs', map, transparent: true, depthWrite: false, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  /** a sheet on the side `s` (1 left, -1 right) at x, y, z, w wide, h tall, showing the box u, v, uw, vh of the canvas */
  const put = (car: Car, list: [number, number, number, number, number, number[]][], inside: [number, number, number, number, number, number[]][] = []): void => {
    const pos: number[] = [], uv: number[] = [], nor: number[] = [], index: number[] = [];
    for (const [x, y, z, w, h, [u, v, uw, vh]] of list) for (const s of [1, -1]) {
      const n = pos.length / 3;
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(s * x, y + (j * h) / 2, z - (s * i * w) / 2); uv.push((u + (uw * (i + 1)) / 2) / W, 1 - (v + (vh * (1 - j)) / 2) / H); nor.push(s, 0, 0); }
      index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
    // (on a wall across the vehicle, read by whoever looks ahead)
    for (const [x, y, z, w, h, [u, v, uw, vh]] of inside) {
      const n = pos.length / 3;
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x - (i * w) / 2, y + (j * h) / 2, z); uv.push((u + (uw * (i + 1)) / 2) / W, 1 - (v + (vh * (1 - j)) / 2) / H); nor.push(0, 0, -1); }
      index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
    const mesh = new THREE.Mesh(g, mat);
    mesh.receiveShadow = true; mesh.name = 'train-sign'; car.near.add(mesh);
  };
  put(cars[0], [[0.8875, 1.3, -0.98, 0.56, 0.135, [0, 4, 512, 124]]], [[0, 2.36, -0.654, 0.7, 0.0915, [30, 136, 964, 126]]]);
  const y = C + 0.65, num = C + 0.18;
  put(cars[2], [[0.974, y, 0.89, 1.62, 0.21, [30, 136, 964, 126]], [0.974, y, -0.89, 1.62, 0.21, [30, 136, 964, 126]], [0.974, num, 1.34, 0.2, 0.2, [576, 4, 128, 124]]]);
  put(cars[3], [[0.974, y, 0.83, 1.62, 0.21, [30, 136, 964, 126]], [0.974, num, 0.355, 0.2, 0.2, [716, 4, 128, 124]]]);
}

const _m = new THREE.Matrix4(), _r = new THREE.Matrix4(), _q = new THREE.Vector3();
/**
 * Turn the wheels of the engine and move its rods: `angle` of the driving wheels, `m` where the engine stands. The left crank is a quarter turn
 * behind the right one (see wheelset() in vehicle_train.py).
 */
export function moveRods(t: TrainModel, angle: number, m: THREE.Matrix4): void {
  SPEC.drivers.forEach((z, i) => t.drivers.setMatrixAt(i, _r.makeRotationX(angle).premultiply(_m.makeTranslation(0, SPEC.wheel, z)).premultiply(m)));
  [1, -1].forEach((s, i) => {
    const a = angle + (s > 0 ? -Math.PI / 2 : 0), dy = -Math.sin(a) * SPEC.crank, dz = Math.cos(a) * SPEC.crank, x = s * 0.56;
    const side = (sx: number) => _m.makeRotationY(0).scale(_q.set(sx, 1, 1));
    // coupling rod: rides on both pins, always level
    t.couple.setMatrixAt(i, side(1).setPosition(x, SPEC.wheel + dy, SPEC.drivers[1] + dz).premultiply(m));
    // connecting rod: big end on the rear pin, small end in the crosshead on the level of the cylinder
    const y = SPEC.wheel + dy, z = SPEC.drivers[1] + dz, drop = SPEC.cylinder[1] - y, run = Math.sqrt(SPEC.rod ** 2 - drop ** 2);
    t.rod.setMatrixAt(i, _r.makeRotationX(-Math.atan2(drop, run)).setPosition(s * SPEC.cylinder[0], y, z).premultiply(m));
    t.cross.setMatrixAt(i, _m.makeTranslation(s * SPEC.cylinder[0], SPEC.cylinder[1], z + run).premultiply(m));
  });
  for (const im of [t.drivers, t.couple, t.rod, t.cross]) im.instanceMatrix.needsUpdate = true;
}
