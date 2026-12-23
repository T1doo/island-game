import * as THREE from 'three';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { bakedMaterial, makeMaterials, makeMirror, PULL, type HeldMaterials } from './materials';

/**
 * Everything the player holds, eats, catches or wears. The models and their baked surfaces come from tools/held
 * (public/models/held.glb); all of them share a handful of materials.
 *
 * Whatever is held in a fist has its origin in the middle of the grip, +Y out of the thumb side and +Z the way the
 * knuckles point. Named points (`at('tip')`) and hinged parts (`part('crank')`) are nodes of the model. Sizes are real metres.
 */

const v = new THREE.Vector3();
let library: Map<string, THREE.Object3D> | null = null;
let mats: HeldMaterials | null = null;

/** Called once while loading, with all packs. */
export async function loadHeld(loader: GLTFLoader, urls: string[]): Promise<void> {
  const packs = await Promise.all(urls.map((u) => loader.loadAsync(u))), sheets = new Map<string, THREE.MeshStandardMaterial>();
  for (const g of packs) g.scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m) sheets.set(m.name, m); });
  mats = makeMaterials((n) => sheets.get(n)!);
  for (const g of packs) g.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const kind = (m.material as THREE.Material).name as keyof HeldMaterials;
    m.material = mats![kind]; m.castShadow = kind !== 'water' && kind !== 'glass'; m.receiveShadow = true;
  });
  library = new Map(packs.flatMap((g) => g.scene.children).map((o) => [o.name, o]));
}

/** One more pack, during play: things few visits need (the instruments). Whatever is made of it has to be warmed up before it is shown. */
export async function addHeld(loader: GLTFLoader, url: string): Promise<void> {
  const g = await loader.loadAsync(url), made = new Map<string, THREE.MeshStandardMaterial>();
  g.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const from = m.material as THREE.MeshStandardMaterial;
    let own = made.get(from.name);
    if (!own) { own = bakedMaterial(from.name, from); made.set(from.name, own); mirroring(own); }
    m.material = own; m.castShadow = m.receiveShadow = true;
  });
  for (const o of g.scene.children) library?.set(o.name, o);
}

let mirror: THREE.Texture | null = null;
/** A material made elsewhere that mirrors the same sky. */
export function mirroring(m: THREE.MeshStandardMaterial): void { if (mirror) m.envMap = mirror; else relatives.push(m); }

/** Gives polished surfaces something to mirror. Call before the first frame is drawn. */
export function lightHeld(renderer: THREE.WebGLRenderer): void {
  if (!mats) return;
  mirror = makeMirror(renderer);
  for (const m of [mats.food, mats.gear, mats.pals, mats.finds, mats.catch, mats.lamp, mats.water, mats.lens, mats.glass, ...relatives]) m.envMap = mirror;
}

/** Materials made from the shared ones elsewhere: they mirror the same sky. */
const relatives: THREE.MeshStandardMaterial[] = [];
/** The baked surface of everything edible, as a material of one's own (cooked.ts). */
export function foodMaterial(): { from: THREE.MeshStandardMaterial; own: THREE.MeshStandardMaterial } { const from = mats!.food, own = from.clone(); relatives.push(own); return { from, own }; }

/** How brightly the flame of the lantern shines, 0 to 1: in its glass, and a little on its own enamel and brass. */
export function glowLamp(level: number): void { if (mats) { mats.glass.emissiveIntensity = level * 1.1; mats.lamp.emissiveIntensity = level * 0.3; } }

interface Bendable { mesh: THREE.Mesh; pos: THREE.BufferAttribute; nor: THREE.BufferAttribute; rest: Float32Array; restNor: Float32Array }

/** Turn the normal of vertex `i` (index of its first number) from its rest direction by `t` about X. */
function turn(b: Bendable, i: number, t: number): void {
  const n = b.nor.array as Float32Array, y = b.restNor[i + 1], z = b.restNor[i + 2], c = Math.cos(t), s = Math.sin(t);
  n[i + 1] = y * c - z * s; n[i + 2] = y * s + z * c;
}

/** A copy of one model. Copies share their geometry and materials. */
export class Held extends THREE.Group {
  constructor(readonly model: string) {
    super();
    const src = library?.get(model);
    if (!src) throw new Error(`no held model "${model}"`);
    this.name = `held:${model}`;
    const copy = src.clone(true);
    copy.position.set(0, 0, 0);
    this.add(copy);
  }

  /** A hinged or separate part, by its short name: `rod.part('crank')`. */
  part(name: string): THREE.Object3D { return this.find(`${this.model}__${name}`); }

  /** A named point, whichever part it sits on: `rod.at('gripL')`. */
  at(name: string): THREE.Object3D {
    let r: THREE.Object3D | null = null;
    this.traverse((o) => { if (!r && o.name.endsWith(`__at_${name}`)) r = o; });
    if (!r) throw new Error(`${this.model} has no point "${name}"`);
    return r;
  }

  protected find(name: string): THREE.Object3D {
    const o = this.getObjectByName(name);
    if (!o) throw new Error(`${this.model} has no part "${name}"`);
    return o;
  }

  /** Give one mesh its own vertices, so that it can be bent without bending every copy. */
  protected own(name: string): Bendable {
    const mesh = this.find(name) as THREE.Mesh, g = mesh.geometry.clone(), n = g.getAttribute('normal');
    const pos = new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').array), 3), nor = new THREE.BufferAttribute(new Float32Array(n.count * 3), 3);
    for (let i = 0; i < n.count; i++) nor.setXYZ(i, n.getX(i), n.getY(i), n.getZ(i));
    g.setAttribute('position', pos); g.setAttribute('normal', nor); mesh.geometry = g;
    return { mesh, pos, nor, rest: new Float32Array(pos.array), restNor: new Float32Array(nor.array) };
  }
}

/** Spinning rod, 2.7 m, the tip along +Y and the reel on +Z. Points: gripL (crank knob), foregrip, butt, tip, spool. */
export class Rod extends Held {
  private static readonly LEN = 2.28; private static readonly FROM = 0.42;
  private blank = this.own('rod'); private bend = 0; private tipNode = this.at('tip'); private tipRest = this.tipNode.position.clone();
  private crank = this.part('crank'); private rotor = this.part('rotor'); private spool = this.part('spool'); private spoolY = this.spool.position.y;

  constructor() { super('rod'); this.blank.mesh.geometry.boundingSphere!.radius += 0.6; }

  /** 0 straight, 1 the tip pulled right over towards +Z. */
  setBend(k: number): void {
    k = THREE.MathUtils.clamp(k, 0, 1);
    if (Math.abs(k - this.bend) < 0.002 && (k > 0 || this.bend === 0)) return;
    this.bend = k;
    const { pos, nor, rest } = this.blank, a = pos.array as Float32Array;
    for (let i = 0; i < rest.length; i += 3) {
      const t = this.curve(rest[i + 1], rest[i + 2], k);
      a[i + 1] = v.y; a[i + 2] = v.z; turn(this.blank, i, t);
    }
    pos.needsUpdate = nor.needsUpdate = true;
    this.curve(this.tipRest.y, this.tipRest.z, k);
    this.tipNode.position.set(this.tipRest.x, v.y, v.z);
  }

  /** Stiff at the butt, softer and softer towards the tip: the turn grows with the square of the distance from the grip. */
  private curve(y: number, z: number, k: number): number {
    const s = y - Rod.FROM;
    if (s <= 0 || k === 0) { v.set(0, y, z); return 0; }
    const u = s / Rod.LEN, t = 1.55 * k * u * u, t2 = t * t;
    // the integrals of cos and sin of that turn, as series
    v.set(0, Rod.FROM + s * (1 - t2 / 10 + t2 * t2 / 216) - z * Math.sin(t), s * (t / 3 - t * t2 / 42) + z * Math.cos(t));
    return t;
  }

  /** Turn the crank to an angle: the rotor runs round five times as fast and the spool moves in and out. */
  setReel(angle: number): void {
    this.crank.rotation.x = angle; this.rotor.rotation.y = -angle * 5; this.spool.position.y = this.spoolY + 0.005 * Math.sin(angle * 0.9);
  }
}

/** A banana, 0.21 m along +Y. */
export class Banana extends Held {
  private strips = [0, 1, 2].map((i) => ({ ...this.own(`banana__peel${i}`), k: 0 }));
  private flesh = [0, 1, 2].map((i) => this.part(`flesh${i}`));

  constructor() { super('banana'); for (const s of this.strips) s.mesh.frustumCulled = false; }

  /** Strip `i` of the peel, 0 closed, 1 hanging down over the fist. */
  setPeel(i: number, k: number): void {
    const s = this.strips[i];
    if (!s || s.k === k) return;
    s.k = k;
    const a = s.pos.array as Float32Array, r = s.rest, L = 0.0966, first = 1.35 * k, more = 1.75 * k;       // the turn at the hinge, and what is added on the way to the tip
    for (let j = 0; j < r.length; j += 3) {
      const y = r[j + 1], z = r[j + 2], u = Math.max(0, y / L), f = Math.min(1, u * 5), t = first * f * f * (3 - 2 * f) + more * u;
      // walk along the bent middle line in a few steps
      let cy = y < 0 ? y : 0, cz = 0;
      if (y > 0) for (let n = 0; n < 6; n++) { const q = u * (n + 0.5) / 6, g = Math.min(1, q * 5), w = first * g * g * (3 - 2 * g) + more * q; cy += Math.cos(w) * y / 6; cz += Math.sin(w) * y / 6; }
      a[j + 1] = cy - z * Math.sin(t); a[j + 2] = cz + z * Math.cos(t);
      turn(s, j, t);
    }
    s.pos.needsUpdate = s.nor.needsUpdate = true;
  }

  /** How many of the three bites have been taken. */
  setBites(n: number): void { this.flesh.forEach((f, i) => { f.visible = i < 3 - n; }); }

  /** The end that is bitten next, in the world. */
  tip(out: THREE.Vector3): THREE.Vector3 { const f = [...this.flesh].reverse().find((q) => q.visible) ?? this.flesh[0]; return new THREE.Box3().setFromObject(f).getCenter(out); }

  /** Whole again. */
  reset(): void { for (let i = 0; i < 3; i++) this.setPeel(i, 0); this.setBites(0); }
}

/**
 * Paraglider. Origin between the two carabiners at the pilot's chest; the wing arches 4.2 m overhead.
 * Points: clipL/R, pulleyL/R. `brakeL` and `brakeR` are the two toggles: move them (down to 0.6 m) and call `setBrakes`.
 */
export class Glider extends Held {
  readonly brakeL = this.part('brakeL'); readonly brakeR = this.part('brakeR');
  private rest = [this.brakeL.position.clone(), this.brakeR.position.clone()];
  private pulley = [this.at('pulleyL').position.clone(), this.at('pulleyR').position.clone()];
  private fans: { line: THREE.LineSegments; at: Float32Array; pos: THREE.BufferAttribute; knot: THREE.Vector3 }[] = [];

  constructor() {
    super('glider');
    const src = JSON.parse(library!.get('glider')!.userData.lines as string) as Record<string, number[]>, line = mats!.line;
    const main = new THREE.BufferGeometry(); main.setAttribute('position', new THREE.Float32BufferAttribute(src.main, 3));
    this.add(new THREE.LineSegments(main, line));
    for (const [i, side] of ['brakeL', 'brakeR'].entries()) {
      // the last two segments run toggle - pulley - knot, the rest is the fan from the knot to the trailing edge
      const at = new Float32Array([...src[side], ...new Array(12).fill(0)]), pos = new THREE.BufferAttribute(at.slice(), 3), g = new THREE.BufferGeometry();
      g.setAttribute('position', pos);
      const l = new THREE.LineSegments(g, line); l.frustumCulled = false; this.add(l);
      this.fans.push({ line: l, at, pos, knot: new THREE.Vector3(...(src[`${side}0`] as [number, number, number])) });
    }
    (this.find('glider__canopy') as THREE.Mesh).frustumCulled = false;
    this.setBrakes();
  }

  /** After the toggles were moved: lines follow, and the trailing edge comes down on that side. */
  setBrakes(): void {
    [this.brakeL, this.brakeR].forEach((b, i) => {
      const f = this.fans[i], a = f.pos.array as Float32Array, n = a.length - 12, pull = THREE.MathUtils.clamp((this.rest[i].y - b.position.y) / 0.6, 0, 1.2), s = i ? -1 : 1;
      if (i) PULL.value.y = pull; else PULL.value.x = pull;
      const down = 0.42 * pull;
      // fan points: those at the knot come down most, those on the cloth as much as the cloth there
      for (let k = 0; k < n; k += 3) {
        const w = k % 30 === 0 ? 0.9 : 1, tip = Math.min(1, Math.max(0, (Math.abs(f.at[k]) - 2.3) / 0.9));
        a[k] = f.at[k] - s * 0.12 * pull; a[k + 1] = f.at[k + 1] - down * w * (1 - 0.6 * tip); a[k + 2] = f.at[k + 2];
      }
      const knot = v.set(a[0], a[1], a[2]), p = this.pulley[i];
      a.set([knot.x, knot.y, knot.z, p.x, p.y, p.z, p.x, p.y, p.z, b.position.x, b.position.y + 0.098, b.position.z], n);
      f.pos.needsUpdate = true;
    });
  }
}

interface Models { rod: Rod; banana: Banana; glider: Glider }

/** Make one item. `rod`, `banana` and `glider` come with methods of their own. */
export function make<K extends string>(name: K): K extends keyof Models ? Models[K] : Held {
  return (name === 'rod' ? new Rod() : name === 'banana' ? new Banana() : name === 'glider' ? new Glider() : new Held(name)) as K extends keyof Models ? Models[K] : Held;
}

/** Real lengths, except that small fish are shown larger: at true size a 10 cm fish is a speck on a phone. */
export const fishScale = (cm: number): number => (cm / 100) * (1 + 0.9 * Math.exp(-cm / 22));

/** A caught fish: the mouth at the origin, nose along +X, back up. `id` is the id in the fishing tables. */
export function fish(id: string, cm = 100): Held {
  const f = new Held(`fish_${id}`);
  f.scale.setScalar(cm === 100 ? 1 : fishScale(cm));
  return f;
}
