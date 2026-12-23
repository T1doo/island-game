import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { shadowOnly } from '../../render/joinShadows';
import { oneMaterial, onePiece } from '../vehicles/materials';
import { SPEC } from './spec.gen';

export { SPEC };

/** The paints of the island's bicycles. */
export const PAINTS = { mint: 0x8fcfc0, coral: 0xe5806a, butter: 0xefc35c, sky: 0x86b6d8, cream: 0xf0e2c0, moss: 0x6d9670 } as const;
export type Paint = keyof typeof PAINTS;

const PARTS = ['body', 'steer', 'wheel', 'crank', 'pedal', 'stand', 'far'] as const;
type Part = (typeof PARTS)[number];
/** The axis that the fork and the bars turn on. */
export const AXIS = new THREE.Vector3(0, Math.cos(SPEC.tilt), -Math.sin(SPEC.tilt));

/** One bicycle taken apart, for riding. */
export interface Rig { root: THREE.Group; steer: THREE.Mesh; front: THREE.Mesh; rear: THREE.Mesh; crank: THREE.Mesh; pedals: [THREE.Mesh, THREE.Mesh]; stand: THREE.Mesh; paint(p: Paint): void }
/** One bicycle that stands: a single mesh near by, a light one further off, and the light one's shadow. */
export interface Parked { root: THREE.Group; near: THREE.Mesh; far: THREE.Mesh; shade: THREE.Mesh }

const glowing = (color: number, name: string) => new THREE.MeshStandardMaterial({ name, color, emissive: color, emissiveIntensity: 0.25, roughness: 0.35 });

/** The geometry and the materials of all bicycles, from public/models/bike.glb. */
export class BikePack {
  readonly mat = oneMaterial('bike');
  readonly lamp = glowing(0xffe9b8, 'bike-lamp'); readonly tail = glowing(0xff3522, 'bike-tail');
  private parts = {} as Record<Part, THREE.BufferGeometry>;
  private glow = new Map<string, THREE.BufferGeometry>();
  private stock = new THREE.Color();
  private whole: THREE.BufferGeometry;
  private painted = new Map<string, THREE.BufferGeometry>();

  constructor(pack: THREE.Object3D) {
    pack.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m?.name === 'bike_paint') this.stock.copy(m.color); });
    for (const part of PARTS) {
      const node = pack.getObjectByName(`bike_${part}`);
      if (!node) throw new Error(`bike.glb has no node bike_${part}`);
      const { body, glow } = onePiece(node);
      this.parts[part] = body!;
      if (part !== 'far') for (const [kind, g] of glow) this.glow.set(kind, g);
    }
    // the one that stands: all parts in place, the bars turned a little
    const m = new THREE.Matrix4(), turned = new THREE.Matrix4().makeTranslation(...SPEC.steer).multiply(m.makeRotationAxis(AXIS, 0.16).clone()), at = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);
    const crank = at(0, SPEC.bracket, 0).multiply(new THREE.Matrix4().makeRotationX(0.7)), level = new THREE.Matrix4().makeRotationX(-0.7);
    this.whole = join([
      [this.parts.body, at(0, 0, 0)], [this.parts.steer, turned], [this.parts.wheel, at(0, SPEC.wheel, SPEC.rear)],
      [this.parts.wheel, turned.clone().multiply(at(0, SPEC.wheel - SPEC.steer[1], SPEC.front - SPEC.steer[2]))], [this.parts.crank, crank],
      [this.parts.pedal, crank.clone().multiply(at(SPEC.pedal, -SPEC.crank, 0)).multiply(level)], [this.parts.pedal, crank.clone().multiply(at(-SPEC.pedal, SPEC.crank, 0)).multiply(level)],
      [this.parts.stand, at(...SPEC.stand)],
    ], [...this.glow].map(([kind, g]) => [g, kind === 'tail' ? this.tail.color : this.lamp.color]));
  }

  /** The same geometry in another paint: only the colours are its own. */
  private inPaint(name: string, from: THREE.BufferGeometry, p: Paint): THREE.BufferGeometry {
    const key = `${name}-${p}`;
    let g = this.painted.get(key);
    if (!g) {
      this.painted.set(key, g = new THREE.BufferGeometry());
      for (const [n, a] of Object.entries(from.attributes)) if (n !== 'color') g.setAttribute(n, a);
      g.setIndex(from.index);
      g.setAttribute('color', new THREE.BufferAttribute(this.coloured(from, p), 3));
    }
    return g;
  }
  private coloured(from: THREE.BufferGeometry, p: Paint): Float32Array {
    const src = from.getAttribute('color').array, to = new Float32Array(src), c = new THREE.Color(PAINTS[p]), s = this.stock;
    for (let i = 0; i < to.length; i += 3) if (Math.abs(src[i] - s.r) + Math.abs(src[i + 1] - s.g) + Math.abs(src[i + 2] - s.b) < 1e-4) { to[i] = c.r; to[i + 1] = c.g; to[i + 2] = c.b; }
    return to;
  }

  parked(p: Paint): Parked {
    const root = new THREE.Group(), near = new THREE.Mesh(this.inPaint('whole', this.whole, p), this.mat), far = new THREE.Mesh(this.inPaint('far', this.parts.far, p), this.mat), shade = shadowOnly(this.parts.far);
    root.name = 'bike-parked'; near.receiveShadow = far.receiveShadow = far.castShadow = true; near.visible = false;
    root.add(near, far, shade);
    return { root, near, far, shade };
  }

  rig(): Rig {
    const root = new THREE.Group(), own = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
    root.name = 'bike';
    const mesh = (part: Part): THREE.Mesh => {
      const from = this.parts[part];
      let g = own.get(from);
      if (!g) { own.set(from, g = from.clone()); (g.getAttribute('color') as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage); }
      const m = new THREE.Mesh(g, this.mat);
      m.name = `bike-${part}`; m.receiveShadow = true;
      return m;
    };
    const body = mesh('body'), steer = mesh('steer'), front = mesh('wheel'), rear = mesh('wheel'), crank = mesh('crank'), stand = mesh('stand'), pedals: [THREE.Mesh, THREE.Mesh] = [mesh('pedal'), mesh('pedal')];
    steer.position.set(...SPEC.steer); front.position.set(0, SPEC.wheel, SPEC.front).sub(steer.position); steer.add(front);
    rear.position.set(0, SPEC.wheel, SPEC.rear); crank.position.set(0, SPEC.bracket, 0); stand.position.set(...SPEC.stand);
    pedals.forEach((p, i) => p.position.set((i ? -1 : 1) * SPEC.pedal, (i ? 1 : -1) * SPEC.crank, 0)); crank.add(...pedals);
    root.add(body, steer, rear, crank, stand, shadowOnly(this.parts.far));
    for (const [kind, g] of this.glow) body.add(new THREE.Mesh(g, kind === 'tail' ? this.tail : this.lamp));
    return { root, steer, front, rear, crank, pedals, stand, paint: (p) => {
      for (const [from, g] of own) { const a = g.getAttribute('color') as THREE.BufferAttribute; a.array.set(this.coloured(from, p)); a.needsUpdate = true; }
    } };
  }
}

/** Several pieces as one, each in its place; `plain` are the lamps, in a colour of their own. */
function join(pieces: [THREE.BufferGeometry, THREE.Matrix4][], plain: [THREE.BufferGeometry, THREE.Color][]): THREE.BufferGeometry {
  const all: [THREE.BufferGeometry, THREE.Matrix4 | null, THREE.Color | null][] = [...pieces.map(([g, m]) => [g, m, null] as [THREE.BufferGeometry, THREE.Matrix4, null]), ...plain.map(([g, c]) => [g, null, c] as [THREE.BufferGeometry, null, THREE.Color])];
  const n = all.reduce((s, [g]) => s + g.getAttribute('position').count, 0), out = new THREE.BufferGeometry(), index: number[] = [], v = new THREE.Vector3();
  const size = { position: 3, normal: 3, color: 3, _ao: 1, aLook: 4, aGlow: 2 } as const, data = Object.fromEntries(Object.entries(size).map(([k, s]) => [k, new Float32Array(n * s)])) as Record<keyof typeof size, Float32Array>;
  let at = 0;
  for (const [g, m, c] of all) {
    const count = g.getAttribute('position').count;
    for (const [k, s] of Object.entries(size) as [keyof typeof size, number][]) {
      const a = g.getAttribute(k);
      for (let i = 0; i < count; i++) for (let j = 0; j < s; j++) data[k][(at + i) * s + j] = a ? a.array[i * s + j] : k === '_ao' ? 1 : k === 'aLook' ? [0, 0.3, 0.5, 0.05][j] : k === 'color' ? [c!.r, c!.g, c!.b][j] : 0;
    }
    if (m) for (let i = at; i < at + count; i++) {
      v.fromArray(data.position, i * 3).applyMatrix4(m).toArray(data.position, i * 3);
      v.fromArray(data.normal, i * 3).transformDirection(m).toArray(data.normal, i * 3);
    }
    for (let i = 0; i < g.index!.count; i++) index.push(at + g.index!.getX(i));
    at += count;
  }
  for (const [k, s] of Object.entries(size) as [keyof typeof size, number][]) out.setAttribute(k, new THREE.BufferAttribute(data[k], s));
  out.setIndex(index);
  return out;
}

let pack: Promise<BikePack> | null = null;
export function loadBikes(): Promise<BikePack> {
  return pack ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${import.meta.env.BASE_URL}models/bike.glb`).then((g) => new BikePack(g.scene));
}
