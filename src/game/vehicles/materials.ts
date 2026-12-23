import * as THREE from 'three';
import { G } from '../../render/globals';

/**
 * Materials for the vehicles. The models carry plain glTF materials named `<vehicle>_<kind>`; the kind picks the look:
 * lacquer and gel coat get a clear coat that mirrors the sky, chrome mirrors it fully, glass is tinted and see-through,
 * lamps glow. The game has no environment map, so the mirror image is the sky gradient above and the ground below.
 */
const OUT = 'vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;';

interface Look {
  /** strength of the mirrored sky */
  gloss: number;
  /** reflectance looking straight at the surface (0.04 lacquer … 1 chrome) */
  f0: number;
  /** the mirror image takes the colour of the surface (metals) */
  metal?: boolean;
  /** planks: dark seams every `planks` metres across the vehicle */
  planks?: number;
  /** one material for a whole model: metal, roughness, gloss and f0 come with every corner (attribute aLook, see `onePiece`) */
  each?: boolean;
}
const PLAIN: Look = { gloss: 0, f0: 0 };
/** How much sand sticks to the lower parts of the car, by kind of surface. */
const DUST: Record<string, number> = { paint: 0.34, stripe: 0.3, flare: 0.5, black: 0.42, tube: 0.4, rubber: 0.6, steel: 0.5, rim: 0.28, dark: 0.4, chrome: 0.12 };

const LOOKS: Record<string, Look> = {
  black: { gloss: 0.12, f0: 0.04 }, rubber: { gloss: 0.05, f0: 0.04 }, seat: { gloss: 0.1, f0: 0.035 },
  paint: { gloss: 0.55, f0: 0.045 }, stripe: { gloss: 0.8, f0: 0.06 }, white: { gloss: 0.9, f0: 0.07 }, hull: { gloss: 0.9, f0: 0.07 },
  board: { gloss: 0.7, f0: 0.05 }, board2: { gloss: 0.7, f0: 0.05 }, red: { gloss: 0.6, f0: 0.05 }, cowl: { gloss: 0.9, f0: 0.07 },
  chrome: { gloss: 1.0, f0: 0.92, metal: true }, steel: { gloss: 0.5, f0: 0.6, metal: true }, rim: { gloss: 0.6, f0: 0.55, metal: true },
  tube: { gloss: 0.35, f0: 0.08 }, flare: { gloss: 0.15, f0: 0.04 }, glass: { gloss: 1.0, f0: 0.1 }, teak: { gloss: 0.12, f0: 0.04, planks: 0.115 },
  blade: { gloss: 0.3, f0: 0.06 },
};
const GLOW = new Set(['lamp', 'tail', 'amber', 'screen', 'navr', 'navg', 'strobe']);

export interface VehicleMaterials {
  /** by glTF material name */
  all: Map<string, THREE.MeshStandardMaterial>;
  /** lamps that are switched with `setLights` */
  lamps: THREE.MeshStandardMaterial[];
}

export const kindOf = (name: string): string => name.slice(name.indexOf('_') + 1).replace(/\d+$/, '');

/** The mirrored sky, the shade baked into the model (attribute _ao), planks and dust. */
function gloss(mat: THREE.MeshStandardMaterial, look: Look, glass: boolean, dust = 0): void {
  const uniforms = {
    uSkyZenith: G.uSkyZenith, uSkyHorizon: G.uSkyHorizon, uSkyGlow: G.uSkyGlow, uSunDisc: G.uSunDisc, uAmbient: G.uAmbient,
    uVehGloss: { value: look.gloss }, uVehF0: { value: look.f0 }, uVehPlanks: { value: look.planks ?? 0 }, uVehDust: { value: dust },
  };
  mat.onBeforeCompile = (shader) => {
    if (!shader.fragmentShader.includes(OUT)) return;
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float _ao;\nvarying vec3 vVehPos; varying float vVehAo;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvVehPos = position; vVehAo = _ao;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uSkyZenith; uniform vec3 uSkyHorizon; uniform vec3 uSkyGlow; uniform vec3 uSunDisc; uniform vec3 uAmbient;
        uniform float uVehGloss; uniform float uVehF0; uniform float uVehPlanks; uniform float uVehDust;
        varying vec3 vVehPos; varying float vVehAo;
        float vehHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float vehNoise(vec3 p) {
          vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(vehHash(i), vehHash(i + vec3(1, 0, 0)), f.x), mix(vehHash(i + vec3(0, 1, 0)), vehHash(i + vec3(1, 1, 0)), f.x), f.y),
            mix(mix(vehHash(i + vec3(0, 0, 1)), vehHash(i + vec3(1, 0, 1)), f.x), mix(vehHash(i + vec3(0, 1, 1)), vehHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
        }
        float vehDirt = 0.0;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (uVehPlanks > 0.0) {
          float px = vVehPos.x / uVehPlanks, id = floor(px);
          float seam = smoothstep(0.0, 0.07, abs(fract(px) - 0.5) * 2.0 - 0.86);
          float tone = 0.9 + 0.2 * fract(sin(id * 12.9898) * 43758.5453);
          float grain = 0.94 + 0.06 * sin(vVehPos.z * 46.0 + id * 9.0 + sin(vVehPos.z * 7.0 + id) * 3.0);
          diffuseColor.rgb *= tone * grain * mix(1.0, 0.32, seam);
        }
        if (uVehDust > 0.0) {      // sand thrown up by the wheels: thick at the bottom, in the corners, none on the roof
          float low = 1.0 - smoothstep(0.3, 1.02, vVehPos.y);
          float patches = vehNoise(vVehPos * 7.0) * 0.6 + vehNoise(vVehPos * 23.0) * 0.4;
          vehDirt = clamp(uVehDust * low * (0.25 + 1.3 * patches) * mix(1.35, 0.85, vVehAo), 0.0, 0.8);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.265, 0.165), vehDirt);
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.95, vehDirt);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - vehDirt;')
      .replace('vec3 totalDiffuse =', 'reflectedLight.indirectDiffuse *= vVehAo;\nreflectedLight.directDiffuse *= mix(0.72, 1.0, vVehAo);\nvec3 totalDiffuse =')
      .replace(OUT, `${OUT}
        {
          vec3 vn = normalize(normal), vv = normalize(vViewPosition);
          vec3 rw = normalize((vec4(reflect(-vv, vn), 0.0) * viewMatrix).xyz);
          float up = clamp(rw.y, 0.0, 1.0);
          vec3 sky = mix(uSkyHorizon, uSkyZenith, 1.0 - pow(1.0 - up, 3.2));
          float sd = clamp(dot(rw, uSunDisc), 0.0, 1.0);
          sky += uSkyGlow * (pow(sd, 6.0) * 0.25 + pow(sd, 90.0) * 1.2) * smoothstep(-0.2, 0.05, uSunDisc.y);
          vec3 ground = uAmbient * vec3(0.46, 0.42, 0.34) + uSkyHorizon * 0.12;
          vec3 env = mix(ground, sky, smoothstep(-0.14, 0.06, rw.y)) * vVehAo * (1.0 - vehDirt);
          float fres = uVehF0 + (1.0 - uVehF0) * pow(1.0 - clamp(dot(vn, vv), 0.0, 1.0), 5.0);
          ${look.metal ? 'outgoingLight += env * fres * uVehGloss * mix(vec3(1.0), diffuseColor.rgb, 0.85);' : 'outgoingLight += env * fres * uVehGloss;'}
          ${glass ? 'diffuseColor.a = mix(diffuseColor.a, 1.0, clamp(fres * 1.5, 0.0, 0.85));' : ''}
        }`);
  };
  if (look.each) {
    const plain = mat.onBeforeCompile;
    mat.onBeforeCompile = (shader, r) => {
      plain(shader, r);
      shader.vertexShader = shader.vertexShader.replace('attribute float _ao;', 'attribute float _ao; attribute vec4 aLook; attribute vec2 aGlow; varying vec4 vLook; varying vec2 vGlow;').replace('vVehAo = _ao;', 'vVehAo = _ao; vLook = aLook; vGlow = aGlow;');
      Object.assign(shader.uniforms, { uVehLit: LIT_BY });
      shader.fragmentShader = shader.fragmentShader
        .replace('varying vec3 vVehPos;', 'varying vec3 vVehPos; varying vec4 vLook; varying vec2 vGlow; uniform vec4 uVehLit;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (vGlow.x * uVehLit.w * vec3(1.0, 0.72, 0.4) + vGlow.y * uVehLit.rgb);')
        .replace('#include <color_fragment>', `#include <color_fragment>
        if (vLook.x < -0.5) {      // timber: the grain runs along x (-1), y (-2) or z (-3)
          vec3 gp = vLook.x < -2.5 ? vVehPos.zxy : vLook.x < -1.5 ? vVehPos.yxz : vVehPos.xyz;
          float fine = vehNoise(vec3(gp.x * 5.0, gp.yz * 130.0)), wide = vehNoise(vec3(gp.x * 1.7, gp.yz * 32.0));
          diffuseColor.rgb *= 0.74 + 0.22 * fine + 0.3 * wide;
        }`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vLook.y;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = max(vLook.x, 0.0);')
        .replace('float fres = uVehF0 + (1.0 - uVehF0)', 'float fres = vLook.w + (1.0 - vLook.w)')
        .replace('outgoingLight += env * fres * uVehGloss;', 'outgoingLight += env * fres * vLook.z * mix(vec3(1.0), diffuseColor.rgb, 0.85 * step(0.5, vLook.x));');
    };
  }
  mat.customProgramCacheKey = () => `veh-${look.each ? 'e' : look.metal ? 'm' : 'c'}${glass ? 'g' : ''}`;
}

/** Turn the materials of a loaded vehicle model into the game's own. `paint` recolours every `<vehicle>_paint`. */
export function dressVehicle(root: THREE.Object3D, dusty: boolean, paint?: THREE.ColorRepresentation, paint2?: THREE.ColorRepresentation): VehicleMaterials {
  const all = new Map<string, THREE.MeshStandardMaterial>(), lamps: THREE.MeshStandardMaterial[] = [];
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const src = mesh.material as THREE.MeshStandardMaterial;
    let mat = all.get(src.name);
    if (!mat) {
      const kind = kindOf(src.name), look = LOOKS[kind], glass = kind === 'glass';
      mat = new THREE.MeshStandardMaterial({ name: src.name, color: src.color, metalness: src.metalness, roughness: src.roughness });
      if (kind === 'paint' && paint !== undefined) mat.color = new THREE.Color(paint);
      if (kind === 'paint2' && paint2 !== undefined) mat.color = new THREE.Color(paint2);
      if (glass) { mat.transparent = true; mat.opacity = src.opacity < 1 ? src.opacity : 0.3; mat.depthWrite = false; mat.side = THREE.DoubleSide; }
      if (GLOW.has(kind)) { mat.emissive = src.color.clone(); mat.emissiveIntensity = 0.25; mat.userData.glow = src.emissiveIntensity || 1; lamps.push(mat); }
      if (!GLOW.has(kind)) gloss(mat, kind === 'paint2' ? LOOKS.paint : look ?? PLAIN, glass, dusty ? DUST[kind] ?? 0 : 0);
      all.set(src.name, mat);
    }
    mesh.material = mat;
    const g = mesh.geometry;
    if (!g.getAttribute('_ao')) g.setAttribute('_ao', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(1), 1));      // built with --fast
    mesh.castShadow = !mat.transparent;
    mesh.receiveShadow = !mat.transparent;
  });
  return { all, lamps };
}

/** All parts of a `<vehicle>_far` node as one mesh with one material: the colours of the dressed materials go into the vertices. */
export function farMesh(node: THREE.Object3D, mats: VehicleMaterials): THREE.Mesh {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], ao: number[] = [], index: number[] = [];
  node.updateMatrixWorld(true);
  const v = new THREE.Vector3(), dark = new THREE.Color(0x0b1418);
  node.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const g = mesh.geometry, p = g.getAttribute('position'), n = g.getAttribute('normal'), a = g.getAttribute('_ao'), first = pos.length / 3;
    const name = (mesh.material as THREE.Material).name, mat = mats.all.get(name), glass = kindOf(name) === 'glass', c = glass ? dark : mat?.color ?? dark;
    if (glass && !name.startsWith('heli')) return;      // open cars and boats: one looks through the screen
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld); pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).transformDirection(mesh.matrixWorld); nor.push(v.x, v.y, v.z);
      col.push(c.r, c.g, c.b); ao.push(a ? a.getX(i) : 1);
    }
    for (let i = 0; i < g.index!.count; i++) index.push(first + g.index!.getX(i));
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setAttribute('_ao', new THREE.Float32BufferAttribute(ao, 1));
  geo.setIndex(index);
  const mat = new THREE.MeshStandardMaterial({ name: 'vehicle_far', vertexColors: true, roughness: 0.45, metalness: 0.05 });
  gloss(mat, { gloss: 0.35, f0: 0.05 }, false);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'vehicle-far'; mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}

/** The surfaces of the train and the bicycles: metal, roughness, gloss, f0. Whatever is missing is dull. */
const ONE: Record<string, [number, number, number, number]> = {
  paint: [0.05, 0.3, 0.6, 0.05], lining: [0.1, 0.4, 0.4, 0.05], black: [0.15, 0.45, 0.4, 0.05], frame: [0.05, 0.45, 0.3, 0.05], brass: [1, 0.22, 0.75, 0.85], copper: [1, 0.3, 0.6, 0.8],
  steel: [0.9, 0.36, 0.5, 0.6], teak: [-1, 0.45, 0.25, 0.04], oak: [-1, 0.6, 0.12, 0.04], cream: [0, 0.4, 0.35, 0.05], teal: [0.05, 0.34, 0.5, 0.05], roof: [0.05, 0.6, 0.12, 0.04], red: [0, 0.4, 0.4, 0.05], soot: [0, 0.5, 0.3, 0.05],
  chrome: [0.85, 0.24, 0.42, 0.55], tyre: [0, 0.75, 0.08, 0.04], leather: [0, 0.46, 0.22, 0.045],
};

/** Light that is baked into the train: rgb = the open fire, w = the lamps of the carriages. */
export const LIT_BY = { value: new THREE.Vector4(0, 0, 0, 0) };
/** A lamp (`fire` false) or the fire that lights the corners round it, in the space of the model. */
export interface Baked { at: [number, number, number]; r: number; power: number; fire?: boolean }

/** The material that `onePiece` meshes share. */
export function oneMaterial(name: string): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ name, vertexColors: true, metalness: 1, roughness: 1 });
  gloss(mat, { gloss: 0, f0: 0, each: true }, false);
  return mat;
}

/**
 * Everything under `node` that does not glow as ONE geometry for `oneMaterial`, in the node's own space, and what glows by kind.
 * Every plank gets a tone of its own and grain along its length.
 */
export function onePiece(node: THREE.Object3D, lights: Baked[] = []): { body: THREE.BufferGeometry | null; glow: Map<string, THREE.BufferGeometry> } {
  const parts = new Map<string, { pos: number[]; nor: number[]; col: number[]; ao: number[]; look: number[]; index: number[] }>();
  node.updateMatrixWorld(true);
  const inv = node.matrixWorld.clone().invert(), m = new THREE.Matrix4(), v = new THREE.Vector3();
  node.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const g = mesh.geometry, p = g.getAttribute('position'), n = g.getAttribute('normal'), a = g.getAttribute('_ao'), src = mesh.material as THREE.MeshStandardMaterial, kind = kindOf(src.name);
    const key = GLOW.has(kind) || kind === 'ember' ? kind : '';
    let to = parts.get(key);
    if (!to) parts.set(key, to = { pos: [], nor: [], col: [], ao: [], look: [], index: [] });
    const first = to.pos.length / 3, look = ONE[kind] ?? [0, src.roughness, 0, 0.04], wood = look[0] < 0 ? planks(g) : null;
    m.multiplyMatrices(inv, mesh.matrixWorld);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m); to.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).transformDirection(m); to.nor.push(v.x, v.y, v.z);
      const t = wood ? wood.tone[i] : 1;
      to.col.push(src.color.r * t, src.color.g * t, src.color.b * t); to.ao.push(a ? a.getX(i) : 1);
      to.look.push(wood ? wood.axis[i] : look[0], look[1], look[2], look[3]);
    }
    for (let i = 0; i < g.index!.count; i++) to.index.push(first + g.index!.getX(i));
  });
  let body: THREE.BufferGeometry | null = null;
  const glow = new Map<string, THREE.BufferGeometry>();
  for (const [key, to] of parts) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(to.pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(to.nor, 3));
    if (!key) { geo.setAttribute('color', new THREE.Float32BufferAttribute(to.col, 3)); geo.setAttribute('_ao', new THREE.Float32BufferAttribute(to.ao, 1)); geo.setAttribute('aLook', new THREE.Float32BufferAttribute(to.look, 4)); geo.setAttribute('aGlow', shine(to.pos, to.nor, to.ao, lights)); }
    geo.setIndex(to.index);
    if (key) glow.set(key, geo); else body = geo;
  }
  return { body, glow };
}

function shine(pos: number[], nor: number[], ao: number[], lights: Baked[]): THREE.BufferAttribute {
  const out = new Float32Array((pos.length / 3) * 2);
  for (let i = 0; i < pos.length / 3; i++) for (const l of lights) {
    const x = l.at[0] - pos[i * 3], y = l.at[1] - pos[i * 3 + 1], z = l.at[2] - pos[i * 3 + 2], d = Math.hypot(x, y, z) || 1e-3;
    if (d > l.r) continue;
    const face = Math.max(0, 0.25 + (0.75 * (x * nor[i * 3] + y * nor[i * 3 + 1] + z * nor[i * 3 + 2])) / d), fade = (1 - d / l.r) ** 2;
    out[i * 2 + (l.fire ? 1 : 0)] += (l.power * face * fade * (0.3 + 0.7 * ao[i])) / (0.35 + d * d);
  }
  return new THREE.BufferAttribute(out, 2);
}

/** The loose pieces of a wooden part: a tone and the direction of the grain for each corner. */
function planks(g: THREE.BufferGeometry): { tone: Float32Array; axis: Float32Array } {
  const p = g.getAttribute('position'), idx = g.index!, up = new Int32Array(p.count), at = new Map<string, number>();
  const root = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < p.count; i++) { const k = `${Math.round(p.getX(i) * 5e3)},${Math.round(p.getY(i) * 5e3)},${Math.round(p.getZ(i) * 5e3)}`, j = at.get(k); if (j === undefined) at.set(k, i); up[i] = j ?? i; }
  for (let i = 0; i < idx.count; i += 3) { const a = root(idx.getX(i)); up[root(idx.getX(i + 1))] = a; up[root(idx.getX(i + 2))] = a; }
  const box = new Map<number, THREE.Box3>(), v = new THREE.Vector3(), tone = new Float32Array(p.count), axis = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) { const r = root(i); let b = box.get(r); if (!b) box.set(r, b = new THREE.Box3()); b.expandByPoint(v.fromBufferAttribute(p, i)); }
  for (let i = 0; i < p.count; i++) {
    const b = box.get(root(i))!; b.getSize(v);
    const s = Math.sin(b.min.x * 127.1 + b.min.y * 311.7 + b.min.z * 74.7) * 43758.5453;
    tone[i] = 0.84 + 0.3 * (s - Math.floor(s)); axis[i] = v.x > v.y && v.x > v.z ? -1 : v.y > v.z ? -2 : -3;
  }
  return { tone, axis };
}
