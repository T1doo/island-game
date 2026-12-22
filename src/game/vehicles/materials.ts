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
  mat.customProgramCacheKey = () => `veh-${look.metal ? 'm' : 'c'}${glass ? 'g' : ''}`;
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
