import * as THREE from 'three';
import * as held from '../held';
import type { ItemId } from './defs';

/**
 * The things found in chests, as the game shows them. The models come from tools/held (see src/game/held); what is
 * drawn by code here moves or glows: ropes, flames, light. Metres, +Y up, +Z forward, +X to the wearer's left.
 */

const std = (color: number, roughness = 0.7, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
const M = {
  dark: std(0x39424a, 0.5, 0.4), black: std(0x1d2126, 0.6, 0.1), red: std(0xd9483e, 0.42, 0.15), yellow: std(0xf2c84b, 0.6), blue: std(0x3f7fd6, 0.6), beak: std(0xf3ead2, 0.4),
};

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
const scaled = <T extends THREE.Object3D>(o: T, x: number, y = x, z = x): T => { o.scale.set(x, y, z); return o; };

// ------------------------------------------------------------------------------------------ rope

let ropeTex: THREE.CanvasTexture | null = null;
/** Three laid strands with a coloured tracer yarn: one turn of the lay, repeated along the rope. */
function ropeTexture(): THREE.CanvasTexture {
  if (ropeTex) return ropeTex;
  const N = 96, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!, im = g.createImageData(N, N), d = im.data;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const lay = ((x / N) * 3 + (y / N) * 3) % 1, strand = Math.floor(((x / N) * 3 + (y / N) * 3) % 3);
    const round = Math.sin(lay * Math.PI) ** 0.55, yarn = 0.9 + 0.1 * Math.sin(lay * 26 + (x - y) * 0.42), k = (0.36 + 0.64 * round) * yarn;
    const tracer = strand === 1 && Math.abs(lay - 0.5) < 0.17, i = (y * N + x) * 4;
    d[i] = (tracer ? 226 : 235) * k; d[i + 1] = (tracer ? 104 : 214) * k; d[i + 2] = (tracer ? 58 : 170) * k; d[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  ropeTex = new THREE.CanvasTexture(c);
  ropeTex.wrapS = ropeTex.wrapT = THREE.RepeatWrapping;
  ropeTex.colorSpace = THREE.SRGBColorSpace; ropeTex.anisotropy = 4;
  return ropeTex;
}

/** A rope between two points that sags when it is slack. Call `set` every frame. */
export class Rope {
  readonly mesh: THREE.Mesh;
  private pos: THREE.BufferAttribute; private uv: THREE.BufferAttribute;
  private static readonly SEG = 20; private static readonly SIDES = 8;
  private p = new THREE.Vector3(); private t = new THREE.Vector3(); private a = new THREE.Vector3(); private b = new THREE.Vector3(); private prev = new THREE.Vector3();

  constructor(private radius = 0.014) {
    const S = Rope.SEG, R = Rope.SIDES, n = (S + 1) * (R + 1);
    const geo = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    this.uv = new THREE.BufferAttribute(new Float32Array(n * 2), 2);
    geo.setAttribute('position', this.pos);
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute('uv', this.uv);
    const idx: number[] = [];
    for (let s = 0; s < S; s++) for (let r = 0; r < R; r++) {
      const i = s * (R + 1) + r, j = i + R + 1;
      idx.push(i, j, i + 1, i + 1, j, j + 1);
    }
    geo.setIndex(idx);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: ropeTexture(), roughness: 0.95 }));
    this.mesh.frustumCulled = false; this.mesh.castShadow = true;
    this.mesh.visible = false;
  }

  /** @param slack how far the middle hangs below the straight line, in metres */
  set(from: THREE.Vector3, to: THREE.Vector3, slack = 0): void {
    const S = Rope.SEG, R = Rope.SIDES, pos = this.pos, uv = this.uv, nor = this.mesh.geometry.getAttribute('normal') as THREE.BufferAttribute;
    let len = 0;
    for (let s = 0; s <= S; s++) {
      const u = s / S;
      this.p.lerpVectors(from, to, u);
      this.p.y -= slack * 4 * u * (1 - u);
      if (s > 0) len += this.p.distanceTo(this.prev);
      this.prev.copy(this.p);
      // tangent, then any two directions across it
      this.t.subVectors(to, from); this.t.y -= slack * 4 * (1 - 2 * u); this.t.normalize();
      this.a.set(0, 1, 0); if (Math.abs(this.t.y) > 0.95) this.a.set(1, 0, 0);
      this.a.cross(this.t).normalize(); this.b.crossVectors(this.t, this.a);
      for (let r = 0; r <= R; r++) {
        const an = (r / R) * Math.PI * 2, c = Math.cos(an), sn = Math.sin(an), i = s * (R + 1) + r;
        const nx = this.a.x * c + this.b.x * sn, ny = this.a.y * c + this.b.y * sn, nz = this.a.z * c + this.b.z * sn;
        pos.setXYZ(i, this.p.x + nx * this.radius, this.p.y + ny * this.radius, this.p.z + nz * this.radius);
        nor.setXYZ(i, nx, ny, nz);
        uv.setXY(i, r / R, len / (this.radius * 9));
      }
    }
    pos.needsUpdate = true; uv.needsUpdate = true; nor.needsUpdate = true;
    this.mesh.visible = true;
  }

  hide(): void { this.mesh.visible = false; }
}

// ------------------------------------------------------------------------------------------ tools

/** Folding three-pronged hook. The shaft runs along +Z, the prongs open backwards; the rope is tied at `at('tail')`. */
export const makeHook = (): held.Held => held.make('hook');

/** Hand-held rope launcher, held by its pistol grip, barrel along +Z. `hook` is the loaded hook, hidden while it is out. */
export function makeRopeGun(): { group: held.Held; hook: THREE.Object3D; muzzle: THREE.Object3D } {
  const group = held.make('ropegun');
  return { group, hook: group.part('hook'), muzzle: group.at('muzzle') };
}

/** A piton with a carabiner, real size. +Z points out of the rock; the blade is driven in along -Z. */
export const makePiton = (): held.Held => held.make('piton');

/** Wall hammer. Origin in the middle of the grip, handle along +Y, the striking face looks along +Z at `at('face')`. */
export const makeHammer = (): held.Held => held.make('hammer');

/** Paraglider wing with its lines, risers and brake toggles. */
export const makeGlider = (): held.Glider => held.make('glider');

// ------------------------------------------------------------------------------------------ jetpack

export interface Jetpack { group: THREE.Group; flames: THREE.Mesh[]; light: THREE.PointLight }

/** Twin-tank jetpack worn on the back. Laid out round the upper spine bone, +Z is the wearer's front. */
export function makeJetpack(): Jetpack {
  const g = held.make('jetpack');
  const flames: THREE.Mesh[] = [];
  const flameMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uPower: { value: 0 }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      uniform float uPower; uniform float uTime; varying float vV;
      void main() {
        vV = uv.y;
        vec3 p = position;
        float k = 1.0 - uv.y;                      // 0 at the nozzle, 1 at the tip
        p.xz *= 1.0 + 0.25 * sin(uTime * 40.0 + k * 9.0) * k;
        p.y *= 0.35 + uPower * (0.9 + 0.2 * sin(uTime * 31.0));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uPower; varying float vV;
      void main() {
        float k = 1.0 - vV;
        vec3 c = mix(vec3(1.0, 0.95, 0.75), vec3(1.0, 0.45, 0.08), smoothstep(0.0, 0.55, k));
        c = mix(c, vec3(0.25, 0.45, 1.0), smoothstep(0.0, 0.12, 0.12 - k) * 0.6);
        float a = (1.0 - k) * (1.0 - k) * (0.35 + 0.65 * uPower);
        gl_FragColor = vec4(c * a * 1.15, a);
      }`,
  });
  for (const side of ['flameL', 'flameR']) {
    const geo = new THREE.ConeGeometry(0.05, 0.42, 16, 5, true);
    geo.translate(0, -0.2, 0);
    const f = new THREE.Mesh(geo, flameMat);
    f.frustumCulled = false; f.visible = false;
    g.at(side).add(f); flames.push(f);
  }
  const light = new THREE.PointLight(0xffa040, 0, 5, 2);
  light.position.set(0, -0.5, -0.05);
  g.add(light);
  return { group: g, flames, light };
}

// ------------------------------------------------------------------------------------------ decorations

/** A scarlet macaw perched on the right shoulder. `head` nods a little. */
function makeParrot(): THREE.Group {
  const g = new THREE.Group();
  const body = scaled(mesh(new THREE.SphereGeometry(0.05, 14, 10), M.red, 0, 0.075, 0), 0.82, 1.3, 0.9);
  body.rotation.x = 0.18;
  g.add(body);
  const head = new THREE.Group();
  head.name = 'head';
  head.add(mesh(new THREE.SphereGeometry(0.036, 14, 10), M.red));
  head.add(scaled(mesh(new THREE.SphereGeometry(0.02, 10, 8), M.beak, 0, -0.002, 0.024), 1.25, 1.1, 0.8));           // bare white cheeks
  const upper = mesh(new THREE.ConeGeometry(0.017, 0.04, 8), M.beak, 0, -0.004, 0.045);
  upper.rotation.set(2.15, 0, 0);
  head.add(upper);
  const lower = mesh(new THREE.ConeGeometry(0.011, 0.02, 8), M.black, 0, -0.02, 0.033);
  lower.rotation.set(2.6, 0, 0);
  head.add(lower);
  for (const s of [-1, 1]) head.add(mesh(new THREE.SphereGeometry(0.0055, 6, 6), M.black, s * 0.021, 0.006, 0.028));
  head.position.set(0, 0.155, 0.012);
  g.add(head);
  for (const s of [-1, 1]) {
    const wing = scaled(mesh(new THREE.SphereGeometry(0.05, 10, 8), M.blue, s * 0.036, 0.07, -0.012), 0.28, 1.25, 0.85);
    wing.rotation.set(0.3, 0, s * 0.1);
    g.add(wing);
    const band = scaled(mesh(new THREE.SphereGeometry(0.03, 8, 6), M.yellow, s * 0.04, 0.1, -0.004), 0.25, 0.8, 0.9);
    g.add(band);
    g.add(mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.03, 5), M.dark, s * 0.017, 0.012, 0.0));
    g.add(scaled(mesh(new THREE.SphereGeometry(0.009, 6, 5), M.dark, s * 0.017, 0.0, 0.006), 1, 0.6, 1.6));
  }
  for (const [c, x] of [[M.red, 0], [M.blue, 0.012], [M.blue, -0.012]] as [THREE.Material, number][]) {
    const tail = scaled(mesh(new THREE.ConeGeometry(0.016, 0.19, 6), c, x, -0.045, -0.05), 1, 1, 0.4);
    tail.rotation.set(Math.PI - 0.38, 0, x * 6);
    g.add(tail);
  }
  return g;
}

export const makeWearable = (id: ItemId): THREE.Group | null => (id === 'parrot' ? makeParrot() : held.make(id));

// ------------------------------------------------------------------------------------------ chest extras

/** Heap of coins, stones and pearls that fills an open chest (about 0.8 x 0.4 m). */
export const makeCoinPile = (): THREE.Group => held.make('coinPile');

let glowTex: THREE.CanvasTexture | null = null;
/** Soft round glow for sparkles and light shafts. */
export function glowTexture(): THREE.CanvasTexture {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!, grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.25, 'rgba(255,255,255,0.55)'); grad.addColorStop(0.6, 'rgba(255,255,255,0.12)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}
