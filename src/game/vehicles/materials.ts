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

const LOOKS: Record<string, Look> = {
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

function gloss(mat: THREE.MeshStandardMaterial, look: Look, glass: boolean): void {
  const uniforms = {
    uSkyZenith: G.uSkyZenith, uSkyHorizon: G.uSkyHorizon, uSkyGlow: G.uSkyGlow, uSunDisc: G.uSunDisc, uAmbient: G.uAmbient,
    uVehGloss: { value: look.gloss }, uVehF0: { value: look.f0 }, uVehPlanks: { value: look.planks ?? 0 },
  };
  mat.onBeforeCompile = (shader) => {
    if (!shader.fragmentShader.includes(OUT)) return;
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vVehPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvVehPos = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uSkyZenith; uniform vec3 uSkyHorizon; uniform vec3 uSkyGlow; uniform vec3 uSunDisc; uniform vec3 uAmbient;
        uniform float uVehGloss; uniform float uVehF0; uniform float uVehPlanks;
        varying vec3 vVehPos;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (uVehPlanks > 0.0) {
          float px = vVehPos.x / uVehPlanks, id = floor(px);
          float seam = smoothstep(0.0, 0.07, abs(fract(px) - 0.5) * 2.0 - 0.86);
          float tone = 0.9 + 0.2 * fract(sin(id * 12.9898) * 43758.5453);
          float grain = 0.94 + 0.06 * sin(vVehPos.z * 46.0 + id * 9.0 + sin(vVehPos.z * 7.0 + id) * 3.0);
          diffuseColor.rgb *= tone * grain * mix(1.0, 0.32, seam);
        }`)
      .replace(OUT, `${OUT}
        {
          vec3 vn = normalize(normal), vv = normalize(vViewPosition);
          vec3 rw = normalize((vec4(reflect(-vv, vn), 0.0) * viewMatrix).xyz);
          float up = clamp(rw.y, 0.0, 1.0);
          vec3 sky = mix(uSkyHorizon, uSkyZenith, 1.0 - pow(1.0 - up, 3.2));
          float sd = clamp(dot(rw, uSunDisc), 0.0, 1.0);
          sky += uSkyGlow * (pow(sd, 6.0) * 0.25 + pow(sd, 90.0) * 1.2) * smoothstep(-0.2, 0.05, uSunDisc.y);
          vec3 ground = uAmbient * vec3(0.46, 0.42, 0.34) + uSkyHorizon * 0.12;
          vec3 env = mix(ground, sky, smoothstep(-0.14, 0.06, rw.y));
          float fres = uVehF0 + (1.0 - uVehF0) * pow(1.0 - clamp(dot(vn, vv), 0.0, 1.0), 5.0);
          ${look.metal ? 'outgoingLight += env * fres * uVehGloss * mix(vec3(1.0), diffuseColor.rgb, 0.85);' : 'outgoingLight += env * fres * uVehGloss;'}
          ${glass ? 'diffuseColor.a = mix(diffuseColor.a, 1.0, clamp(fres * 1.5, 0.0, 0.85));' : ''}
        }`);
  };
  mat.customProgramCacheKey = () => `veh-${look.metal ? 'm' : 'c'}${glass ? 'g' : ''}`;
}

/** Turn the materials of a loaded vehicle model into the game's own. `paint` recolours every `<vehicle>_paint`. */
export function dressVehicle(root: THREE.Object3D, paint?: THREE.ColorRepresentation, paint2?: THREE.ColorRepresentation): VehicleMaterials {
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
      if (look) gloss(mat, look, glass);
      else if (kind === 'paint2') gloss(mat, LOOKS.paint, false);
      all.set(src.name, mat);
    }
    mesh.material = mat;
    mesh.castShadow = !mat.transparent;
    mesh.receiveShadow = !mat.transparent;
  });
  return { all, lamps };
}
