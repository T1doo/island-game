import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ItemId } from './defs';

/**
 * Models of the things found in chests, built from code: tools, the glider, the jetpack and the decorations.
 * Everything is in metres, +Y up, +Z forward, +X to the wearer's left.
 */

const std = (color: number, roughness = 0.7, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
const M = {
  steel: std(0xb4bec6, 0.38, 0.55), dark: std(0x39424a, 0.5, 0.4), black: std(0x1d2126, 0.6, 0.1),
  wood: std(0x8a5a3a, 0.8), rope: std(0xd9c49a, 0.95), orange: std(0xf08a4b, 0.45, 0.2), red: std(0xd9483e, 0.42, 0.15),
  white: std(0xf6f1e7, 0.6), gold: std(0xf2bf3c, 0.3, 0.45, { emissive: 0x4a2c00, emissiveIntensity: 0.55 }),
  ruby: std(0xd3283a, 0.15, 0.1, { emissive: 0x5a0010, emissiveIntensity: 0.5 }), teal: std(0x2fb0a6, 0.15, 0.1, { emissive: 0x003a36, emissiveIntensity: 0.5 }),
  felt: std(0x23252c, 0.95), pink: std(0xec7fa0, 0.7), cream: std(0xfbf3df, 0.7), yellow: std(0xf2c84b, 0.6), shell: std(0xf4c3ae, 0.45),
  lens: std(0x1f3444, 0.12, 0.1, { emissive: 0x0a1822, emissiveIntensity: 0.6 }), hibiscus: std(0xe8485f, 0.62),
  leaf: std(0x4caf7a, 0.7), blue: std(0x3f7fd6, 0.6), beak: std(0xf3ead2, 0.4), strap: std(0x4a4038, 0.9),
};

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
const rot = <T extends THREE.Object3D>(o: T, x: number, y = 0, z = 0): T => { o.rotation.set(x, y, z); return o; };
const scaled = <T extends THREE.Object3D>(o: T, x: number, y = x, z = x): T => { o.scale.set(x, y, z); return o; };

// ------------------------------------------------------------------------------------------ rope

let ropeTex: THREE.CanvasTexture | null = null;
function ropeTexture(): THREE.CanvasTexture {
  if (ropeTex) return ropeTex;
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e3d0a4'; g.fillRect(0, 0, 32, 32);
  g.strokeStyle = '#a98f5e'; g.lineWidth = 5;
  for (let k = -2; k < 4; k++) { g.beginPath(); g.moveTo(-4, k * 16 + 20); g.lineTo(36, k * 16 - 4); g.stroke(); }
  ropeTex = new THREE.CanvasTexture(c);
  ropeTex.wrapS = ropeTex.wrapT = THREE.RepeatWrapping;
  ropeTex.colorSpace = THREE.SRGBColorSpace;
  return ropeTex;
}

/** A rope between two points that sags when it is slack. Call `set` every frame. */
export class Rope {
  readonly mesh: THREE.Mesh;
  private pos: THREE.BufferAttribute; private uv: THREE.BufferAttribute;
  private static readonly SEG = 20; private static readonly SIDES = 6;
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
        uv.setXY(i, r / R, len * 9);
      }
    }
    pos.needsUpdate = true; uv.needsUpdate = true; nor.needsUpdate = true;
    this.mesh.visible = true;
  }

  hide(): void { this.mesh.visible = false; }
}

// ------------------------------------------------------------------------------------------ tools

/** Three-pronged hook. The shaft runs along +Z, the prongs open backwards. */
export function makeHook(): THREE.Group {
  const g = new THREE.Group();
  g.add(rot(mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.13, 8), M.steel, 0, 0, -0.035), Math.PI / 2));
  g.add(rot(mesh(new THREE.ConeGeometry(0.02, 0.05, 8), M.steel, 0, 0, 0.05), Math.PI / 2));
  for (let k = 0; k < 3; k++) {
    const arm = new THREE.Group();
    const prong = mesh(new THREE.TorusGeometry(0.045, 0.008, 6, 10, Math.PI * 0.9), M.steel, 0, 0.045, 0.02);
    prong.rotation.set(0, Math.PI / 2, 0);
    arm.add(prong);
    arm.rotation.z = (k / 3) * Math.PI * 2;
    g.add(arm);
  }
  g.add(mesh(new THREE.TorusGeometry(0.016, 0.005, 6, 10), M.dark, 0, 0, -0.105));
  return g;
}

/** Hand-held rope launcher. Barrel along +Z, grip down -Y. `hook` is the loaded hook, hidden while it is out. */
export function makeRopeGun(): { group: THREE.Group; hook: THREE.Group; muzzle: THREE.Object3D } {
  const g = new THREE.Group();
  g.add(rot(mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.2, 12), M.dark, 0, 0.035, 0.08), Math.PI / 2));          // barrel
  g.add(rot(mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.03, 12), M.orange, 0, 0.035, 0.175), Math.PI / 2));      // muzzle ring
  g.add(rot(mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.02, 12), M.orange, 0, 0.035, 0.02), Math.PI / 2));
  g.add(mesh(new THREE.BoxGeometry(0.044, 0.05, 0.11), M.dark, 0, 0.012, 0.0));                                       // receiver
  g.add(rot(mesh(new THREE.BoxGeometry(0.036, 0.115, 0.042), M.wood, 0, -0.055, -0.03), 0.28));                       // grip
  g.add(rot(mesh(new THREE.TorusGeometry(0.022, 0.004, 5, 10, Math.PI), M.steel, 0, -0.02, 0.03), Math.PI, Math.PI / 2));
  const reel = new THREE.Group();                                                                                       // rope drum on the side
  reel.add(rot(mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.034, 16), M.rope), 0, 0, Math.PI / 2));
  for (const s of [-1, 1]) reel.add(rot(mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.006, 16), M.steel, s * 0.02), 0, 0, Math.PI / 2));
  reel.add(rot(mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.06, 8), M.orange), 0, 0, Math.PI / 2));
  reel.position.set(-0.045, 0.02, -0.02);
  g.add(reel);
  const hook = scaled(makeHook(), 0.8);
  hook.position.set(0, 0.035, 0.25);
  g.add(hook);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.035, 0.19);
  g.add(muzzle);
  return { group: g, hook, muzzle };
}

/** A piton with a carabiner. +Z points out of the rock; the blade is driven in along -Z. */
export function makePiton(): THREE.Group {
  const g = new THREE.Group();
  const blade = mesh(new THREE.CylinderGeometry(0.004, 0.02, 0.16, 4), M.steel, 0, 0, -0.06);
  blade.rotation.set(Math.PI / 2, 0, 0); blade.scale.set(1, 1, 0.45);
  g.add(blade);
  g.add(mesh(new THREE.BoxGeometry(0.05, 0.022, 0.03), M.steel, 0, 0, 0.03));
  g.add(rot(mesh(new THREE.TorusGeometry(0.022, 0.007, 6, 12), M.steel, 0, -0.012, 0.055), 0, Math.PI / 2));
  const biner = mesh(new THREE.TorusGeometry(0.03, 0.0065, 6, 14), M.orange, 0, -0.058, 0.058);
  biner.scale.set(0.72, 1.25, 1);
  g.add(biner);
  return g;
}

/** Wall hammer. Origin in the middle of the grip, handle along +Y, the striking face looks along +Z 0.2 m up. */
export function makeHammer(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.011, 0.014, 0.3, 8), M.strap, 0, 0.07, 0));
  g.add(mesh(new THREE.BoxGeometry(0.03, 0.036, 0.07), M.steel, 0, 0.2, 0.005));
  const face = mesh(new THREE.CylinderGeometry(0.019, 0.017, 0.03, 10), M.steel, 0, 0.2, 0.05); face.rotation.x = Math.PI / 2; g.add(face);
  const pick = mesh(new THREE.ConeGeometry(0.016, 0.09, 4), M.steel, 0, 0.197, -0.07); pick.rotation.x = -Math.PI / 2 - 0.15; g.add(pick);
  return g;
}

// ------------------------------------------------------------------------------------------ glider

/** Paraglider wing. The pilot hangs at the origin; the canopy arches about 3.3 m overhead. */
export function makeGlider(): THREE.Group {
  const g = new THREE.Group();
  const SPAN = 28, CH = 8, R = 3.3, ARC = 0.92;
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const stripes = [new THREE.Color(0xf0705a), new THREE.Color(0xfbf3df), new THREE.Color(0x35b8b0), new THREE.Color(0xfbf3df)];
  const point = (u: number, v: number, top: boolean, out: number[]) => {
    const th = u * ARC, chord = 1.75 * (1 - 0.5 * Math.pow(Math.abs(u), 2.6));            // tips taper
    const cell = Math.abs(Math.sin(((u + 1) / 2) * SPAN * Math.PI));                        // each cell billows between its ribs
    const thick = Math.sin(Math.pow(v, 0.55) * Math.PI) * 0.13 * (chord / 1.75);
    const rr = R + (top ? thick * (0.75 + 0.25 * cell) : -thick * 0.25) + 0.05 * cell * Math.sin(v * Math.PI);
    out.push(Math.sin(th) * rr, Math.cos(th) * rr - R + 3.25, 0.62 - v * chord - Math.abs(u) * Math.abs(u) * 0.35);
  };
  for (const top of [true, false]) {
    const base = pos.length / 3;
    for (let i = 0; i <= SPAN * 2; i++) for (let j = 0; j <= CH; j++) {
      const u = (i / (SPAN * 2)) * 2 - 1;
      point(u, j / CH, top, pos);
      const c = stripes[Math.floor(Math.min(SPAN - 1, i / 2) / 2) % 4].clone();
      if (!top) c.multiplyScalar(0.8);
      if (j === 0) c.lerp(new THREE.Color(0x2d7f8a), 0.55);                                 // darker leading edge
      col.push(c.r, c.g, c.b);
    }
    for (let i = 0; i < SPAN * 2; i++) for (let j = 0; j < CH; j++) {
      const a = base + i * (CH + 1) + j, b = a + CH + 1;
      if (top) idx.push(a, a + 1, b, b, a + 1, b + 1); else idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide });
  // thin cloth: daylight shines through, so the underside is never dull
  cloth.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * 0.32;'); };
  const wing = new THREE.Mesh(geo, cloth);
  wing.castShadow = true;
  g.add(wing);

  // suspension lines: two rows under the wing gather into a riser above each shoulder
  const lines: number[] = [];
  const tmp: number[] = [];
  for (const s of [-1, 1]) for (let k = 0; k < 7; k++) for (const v of [0.12, 0.62]) {
    tmp.length = 0;
    point(s * (0.1 + k * 0.14), v, false, tmp);
    lines.push(tmp[0], tmp[1], tmp[2], s * 0.37, 0.86, 0.04);
  }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x3a4650, transparent: true, opacity: 0.75 })));
  // the risers run down to the front of the harness
  for (const s of [-1, 1]) {
    const top = new THREE.Vector3(s * 0.37, 0.86, 0.04), low = new THREE.Vector3(s * 0.15, -0.06, 0.13), d = top.clone().sub(low);
    const riser = mesh(new THREE.CylinderGeometry(0.011, 0.011, d.length(), 6), M.strap);
    riser.position.copy(low).addScaledVector(d, 0.5); riser.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    g.add(riser);
  }
  g.add(rot(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.32, 6), M.strap, 0, -0.06, 0.13), 0, 0, Math.PI / 2));
  return g;
}

// ------------------------------------------------------------------------------------------ jetpack

export interface Jetpack { group: THREE.Group; flames: THREE.Mesh[]; light: THREE.PointLight }

/** Twin-tank jetpack worn on the back. Origin between the shoulder blades, +Z is the wearer's front. */
export function makeJetpack(): Jetpack {
  const g = new THREE.Group();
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
  for (const s of [-1, 1]) {
    const x = s * 0.115;
    g.add(mesh(new THREE.CapsuleGeometry(0.075, 0.26, 6, 14), M.red, x, -0.02, -0.02));
    g.add(mesh(new THREE.CylinderGeometry(0.0775, 0.0775, 0.035, 14), M.white, x, 0.07, -0.02));
    g.add(mesh(new THREE.CylinderGeometry(0.0775, 0.0775, 0.018, 14), M.white, x, 0.025, -0.02));
    g.add(mesh(new THREE.SphereGeometry(0.03, 10, 8), M.steel, x, 0.2, -0.02));
    g.add(mesh(new THREE.CylinderGeometry(0.04, 0.062, 0.09, 12, 1, true), M.dark, x, -0.255, -0.02));
    g.add(mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.03, 12), M.steel, x, -0.2, -0.02));
    const geo = new THREE.ConeGeometry(0.05, 0.42, 12, 4, true);
    geo.translate(0, -0.21, 0);
    const f = new THREE.Mesh(geo, flameMat);
    f.position.set(x, -0.29, -0.02);
    f.frustumCulled = false; f.visible = false;
    g.add(f); flames.push(f);
    // shoulder strap curving over to the chest
    const strap = mesh(new THREE.TorusGeometry(0.15, 0.014, 5, 14, Math.PI * 1.05), M.strap, x * 0.95, 0.03, 0.1);
    strap.rotation.set(0, Math.PI / 2, 0.25); strap.scale.set(1, 1.15, 1);
    g.add(strap);
  }
  g.add(mesh(new THREE.BoxGeometry(0.15, 0.2, 0.07), M.dark, 0, 0.0, 0.0));
  g.add(mesh(new THREE.BoxGeometry(0.09, 0.05, 0.02), M.orange, 0, 0.04, -0.04));
  g.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.23, 8), M.steel, 0, 0.11, -0.03).rotateZ(Math.PI / 2));
  const light = new THREE.PointLight(0xffa040, 0, 5, 2);
  light.position.set(0, -0.5, -0.05);
  g.add(light);
  return { group: g, flames, light };
}

// ------------------------------------------------------------------------------------------ decorations

function makePirateHat(): THREE.Group {
  const g = new THREE.Group();
  g.add(scaled(mesh(new THREE.SphereGeometry(0.108, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.felt), 1, 0.78, 1.08));
  // brim: three sides folded up against the crown, three corners left sticking out
  const A = 48, T = 6, rin = 0.104, w = 0.115;
  const pos: number[] = [], idx: number[] = [], edge: THREE.Vector3[] = [];
  for (let i = 0; i <= A; i++) {
    const a = (i / A) * Math.PI * 2, fold = Math.pow(0.5 - 0.5 * Math.cos(3 * a), 0.8);      // 0 at the front corner, 1 on the folded sides
    for (let j = 0; j <= T; j++) {
      const t = j / T, r = rin + t * w * (1 - 0.72 * fold), y = t * t * w * 0.95 * fold + t * 0.012;
      pos.push(Math.sin(a) * r, y, Math.cos(a) * r * 1.1);
      if (j === T && i < A) edge.push(new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r * 1.1));
    }
  }
  for (let i = 0; i < A; i++) for (let j = 0; j < T; j++) { const p = i * (T + 1) + j, q = p + T + 1; idx.push(p, q, p + 1, p + 1, q, q + 1); }
  const brim = new THREE.BufferGeometry();
  brim.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  brim.setIndex(idx); brim.computeVertexNormals();
  const felt2 = M.felt.clone(); felt2.side = THREE.DoubleSide;
  g.add(mesh(brim, felt2));
  g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge, true), 96, 0.0065, 5, true), M.gold));
  // skull and crossbones on the fold at the front right... kept simple: a white badge
  const badge = new THREE.Group();
  badge.add(scaled(mesh(new THREE.SphereGeometry(0.02, 10, 8), M.white, 0, 0.008, 0), 1, 1, 0.5));
  for (const s of [-1, 1]) badge.add(rot(mesh(new THREE.CapsuleGeometry(0.0045, 0.045, 3, 6), M.white, 0, -0.004, -0.002), 0, 0, s * 0.9));
  badge.position.set(0, 0.062, 0.118); badge.rotation.x = -0.25;
  g.add(badge);
  // a feather tucked into the band
  const feather = mesh(new THREE.SphereGeometry(0.05, 8, 6), M.red, -0.1, 0.12, -0.03);
  feather.scale.set(0.16, 1.5, 0.5); feather.rotation.set(-0.5, 0, 0.5);
  g.add(feather);
  return g;
}

function makeCrown(): THREE.Group {
  const g = new THREE.Group();
  const r = 0.088, N = 6;
  g.add(mesh(new THREE.CylinderGeometry(r, r * 0.96, 0.045, 28, 1, true), M.gold.clone(), 0, 0.022, 0));
  (g.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>).material.side = THREE.DoubleSide;
  for (const y of [0.002, 0.044]) g.add(rot(mesh(new THREE.TorusGeometry(r * (y > 0.02 ? 1 : 0.965), 0.006, 6, 28), M.gold, 0, y, 0), Math.PI / 2));
  for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2, x = Math.sin(a) * r, z = Math.cos(a) * r;
    const spike = mesh(new THREE.ConeGeometry(0.03, 0.07, 4), M.gold, x, 0.078, z);
    spike.rotation.y = a + Math.PI / 4; spike.scale.set(1, 1, 0.35);
    spike.rotation.set(0, a, 0);
    g.add(spike);
    g.add(mesh(new THREE.SphereGeometry(0.011, 8, 6), M.gold, x, 0.118, z));
    const gem = mesh(new THREE.OctahedronGeometry(0.013, 1), k % 2 ? M.teal : M.ruby, Math.sin(a) * (r + 0.004), 0.024, Math.cos(a) * (r + 0.004));
    gem.scale.set(1, 1.2, 0.6); gem.rotation.y = a;
    g.add(gem);
  }
  return g;
}

/** One small five-petalled flower, facing +Z. */
function flowerGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 5; k++) {
    const p = new THREE.SphereGeometry(0.013, 6, 4);
    p.scale(1, 1.5, 0.45); p.translate(0, 0.016, 0); p.rotateX(0.5); p.rotateZ((k / 5) * Math.PI * 2);
    parts.push(p);
  }
  return mergeGeometries(parts)!;
}

function makeLei(): THREE.Group {
  const g = new THREE.Group();
  const N = 30, petals = flowerGeometry(), heart = new THREE.SphereGeometry(0.006, 6, 4);
  const flowers = [new THREE.InstancedMesh(petals, M.pink, N / 2), new THREE.InstancedMesh(petals, M.cream, N / 2)];
  const hearts = new THREE.InstancedMesh(heart, M.yellow, N);
  const d = new THREE.Object3D(), out = new THREE.Vector3();
  for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2, front = 0.5 + 0.5 * Math.cos(a);                         // 1 on the chest, 0 at the nape
    // lies on the shoulders, hangs down the chest in front
    d.position.set(Math.sin(a) * (0.118 + 0.012 * front), 0.045 - 0.12 * front * front - 0.02 * Math.abs(Math.sin(a)), Math.cos(a) * 0.092 + 0.012 + 0.055 * front);
    out.set(Math.sin(a), 0.5 - front * 0.3, Math.cos(a) + 0.4 * front).normalize();
    d.lookAt(d.position.clone().add(out));
    d.rotateZ(k * 1.7); d.scale.setScalar(1.25 + 0.2 * Math.sin(k * 2.3));
    d.updateMatrix();
    flowers[k % 2].setMatrixAt(k >> 1, d.matrix);
    d.position.addScaledVector(out, 0.008); d.scale.setScalar(1); d.updateMatrix();
    hearts.setMatrixAt(k, d.matrix);
  }
  for (const m of [...flowers, hearts]) { m.castShadow = true; m.frustumCulled = false; g.add(m); }
  return g;
}

function makeNecklace(): THREE.Group {
  const g = new THREE.Group();
  const pts: THREE.Vector3[] = [], N = 40;
  const at = (a: number) => { const front = 0.5 + 0.5 * Math.cos(a); return new THREE.Vector3(Math.sin(a) * (0.086 + 0.01 * front), 0.07 - 0.105 * front * front, Math.cos(a) * 0.075 + 0.01 + 0.05 * front); };
  for (let k = 0; k < N; k++) pts.push(at((k / N) * Math.PI * 2));
  g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 80, 0.0028, 5, true), M.wood));
  for (const a of [-0.62, -0.42, -0.23, 0.23, 0.42, 0.62]) {
    const p = at(a), bead = mesh(new THREE.SphereGeometry(0.0095, 8, 6), M.cream, p.x, p.y, p.z + 0.004);
    bead.scale.set(1, 1.15, 0.7);
    g.add(bead);
  }
  const p = at(0);
  const conch = mesh(new THREE.ConeGeometry(0.017, 0.042, 10), M.shell, p.x, p.y - 0.018, p.z + 0.008);
  conch.rotation.set(Math.PI + 0.15, 0, 0);
  g.add(conch);
  g.add(mesh(new THREE.SphereGeometry(0.0165, 10, 8), M.shell, p.x, p.y + 0.003, p.z + 0.008));
  return g;
}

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

/** Aviator sunglasses. Origin between the eyes on the bridge of the nose; lenses face +Z. */
function makeShades(): THREE.Group {
  const g = new THREE.Group();
  const lens = new THREE.SphereGeometry(0.5, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const rim = new THREE.TorusGeometry(0.5, 0.045, 6, 28);
  for (const s of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(s * 0.0335, -0.004, 0);
    eye.rotation.set(0.06, s * 0.2, 0);
    const glass = mesh(lens, M.lens);
    glass.rotation.x = Math.PI / 2; glass.scale.set(0.052, 0.012, 0.043);
    const frame = mesh(rim, M.gold);
    frame.scale.set(0.052, 0.043, 0.05);
    eye.add(glass, frame);
    g.add(eye);
    // temple arm back to the ear
    const arm = mesh(new THREE.CylinderGeometry(0.0016, 0.0016, 0.1, 5), M.gold, s * 0.068, 0.004, -0.052);
    arm.rotation.set(Math.PI / 2 - 0.04, 0, s * 0.1);
    g.add(arm);
  }
  const bridge = mesh(new THREE.TorusGeometry(0.01, 0.0018, 5, 10, Math.PI), M.gold, 0, 0.002, 0.002);
  g.add(bridge);
  return g;
}

/** A hibiscus tucked behind the ear. The bloom faces +X (outwards) and a little forwards. */
function makeEarFlower(): THREE.Group {
  const g = new THREE.Group();
  const bloom = new THREE.Group();
  const petal = new THREE.SphereGeometry(0.5, 10, 6);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2, p = mesh(petal, M.hibiscus, Math.cos(a) * 0.021, Math.sin(a) * 0.021, 0.004);
    p.rotation.set(0, 0, a); p.rotateY(-0.5);
    p.scale.set(0.036, 0.028, 0.007);
    bloom.add(p);
  }
  bloom.add(mesh(new THREE.SphereGeometry(0.008, 8, 6), M.ruby, 0, 0, 0.004));
  const stamen = mesh(new THREE.CylinderGeometry(0.0022, 0.003, 0.03, 5), M.yellow, 0, 0, 0.018);
  stamen.rotation.x = Math.PI / 2;
  bloom.add(stamen, mesh(new THREE.SphereGeometry(0.005, 6, 5), M.yellow, 0, 0, 0.034));
  bloom.rotation.y = Math.PI / 2 - 0.45;
  g.add(bloom);
  for (const [a, len] of [[2.5, 0.05], [-2.2, 0.042]] as const) {
    const leaf = mesh(petal, M.leaf, 0, 0, 0);
    leaf.scale.set(len, 0.02, 0.004);
    leaf.position.set(-0.006, Math.sin(a) * len * 0.5, -0.012 + Math.cos(a) * len * 0.5);
    leaf.rotation.set(0, Math.PI / 2 - 0.3, 0); leaf.rotateZ(a);
    g.add(leaf);
  }
  return g;
}

export function makeWearable(id: ItemId): THREE.Group | null {
  return id === 'hatPirate' ? makePirateHat() : id === 'crown' ? makeCrown() : id === 'lei' ? makeLei() : id === 'necklace' ? makeNecklace() : id === 'parrot' ? makeParrot()
    : id === 'shades' ? makeShades() : id === 'flower' ? makeEarFlower() : null;
}

// ------------------------------------------------------------------------------------------ chest extras

/** Heap of coins that fills an open chest (about 0.8 x 0.4 m). */
export function makeCoinPile(): THREE.Group {
  const g = new THREE.Group();
  const heap = mesh(new THREE.SphereGeometry(0.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.gold);
  heap.scale.set(0.78, 0.2, 0.38);
  g.add(heap);
  const N = 46, coins = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.032, 0.032, 0.007, 10), M.gold, N);
  const d = new THREE.Object3D();
  let seed = 11;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let k = 0; k < N; k++) {
    const a = rand() * 6.283, r = Math.sqrt(rand()) * 0.92, x = Math.cos(a) * r * 0.39, z = Math.sin(a) * r * 0.19;
    d.position.set(x, 0.1 * Math.sqrt(Math.max(0, 1 - r * r)) + 0.004 + rand() * 0.01, z);
    d.rotation.set((rand() - 0.5) * 1.1, rand() * 3, (rand() - 0.5) * 1.1);
    d.updateMatrix();
    coins.setMatrixAt(k, d.matrix);
  }
  coins.castShadow = false; coins.receiveShadow = true;
  g.add(coins);
  return g;
}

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
