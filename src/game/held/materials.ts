import * as THREE from 'three';
import { G } from '../../render/globals';

/** Pulls on the brake toggles of the paraglider: left and right, 0 to 1. The cloth shader bends the trailing edge with it. */
export const PULL = { value: new THREE.Vector2() };

const NO_ENV = new THREE.Texture();

/**
 * What bright metal, varnish and glass mirror: a sky with a soft sun over a beach. The game has no reflections of its
 * own, and without any a polished surface is black. Drawn once, while loading.
 */
export function makeMirror(renderer: THREE.WebGLRenderer): THREE.Texture {
  const scene = new THREE.Scene();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec3 vD;
      void main() {
        vec3 d = normalize(vD);
        float a = atan(d.z, d.x);
        vec3 sky = mix(vec3(1.25, 1.2, 1.12), vec3(0.42, 0.62, 0.95), smoothstep(0.02, 0.75, d.y));
        vec3 sand = mix(vec3(0.62, 0.52, 0.38), vec3(0.3, 0.26, 0.2), smoothstep(0.0, -0.7, d.y));
        float trees = 0.09 + 0.06 * sin(a * 3.0 + 1.0) + 0.035 * sin(a * 11.0) + 0.02 * sin(a * 29.0);
        vec3 c = d.y < 0.0 ? sand : sky;
        c = mix(c, vec3(0.07, 0.12, 0.07), smoothstep(-0.02, 0.0, d.y) * smoothstep(trees + 0.03, trees, d.y));
        c += vec3(1.0, 0.92, 0.78) * 9.0 * smoothstep(0.95, 0.985, dot(d, normalize(vec3(0.5, 0.75, 0.45))));
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  scene.add(dome);
  const pmrem = new THREE.PMREMGenerator(renderer), rt = pmrem.fromScene(scene, 0.01, 0.1, 50);
  pmrem.dispose(); dome.geometry.dispose(); dome.material.dispose();
  return rt.texture;
}

/** Only the mirror image comes from the picture, dimmed and tinted by the light of the hour; soft light stays the job of the game's own sky light. */
function mirrored<T extends THREE.MeshStandardMaterial>(m: T, more?: (sh: THREE.WebGLProgramParametersWithUniforms) => void): T {
  m.envMap = NO_ENV;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uAmbient = G.uAmbient;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uAmbient;\nvec3 hourLight() { return mix(vec3(dot(uAmbient, vec3(0.3, 0.5, 0.2))), uAmbient, 0.2); }')
      .replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps.replace(/iblIrradiance \+= getIBLIrradiance[^;]*;/, '')
        .replace(/radiance \+= getIBLRadiance([^;]*);/g, 'radiance += getIBLRadiance$1 * hourLight();'));
    more?.(sh);
  };
  return m;
}

export interface HeldMaterials {
  food: THREE.MeshStandardMaterial; gear: THREE.MeshStandardMaterial; pals: THREE.MeshStandardMaterial; finds: THREE.MeshStandardMaterial; catch: THREE.MeshStandardMaterial; lamp: THREE.MeshStandardMaterial; cloth: THREE.MeshStandardMaterial;
  water: THREE.MeshStandardMaterial; lens: THREE.MeshStandardMaterial; glass: THREE.MeshStandardMaterial; line: THREE.LineBasicMaterial;
}

/** The material of one baked sheet. */
export function bakedMaterial(name: string, s: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  for (const t of [s.map, s.normalMap, s.roughnessMap]) if (t) t.anisotropy = 4;
  return mirrored(new THREE.MeshStandardMaterial({ name: `held-${name}`, map: s.map, normalMap: s.normalMap, roughnessMap: s.roughnessMap, metalnessMap: s.metalnessMap, aoMap: s.aoMap, roughness: 1, metalness: 1 }));
}
/** Plain and polished: strings, wire. */
export const polished = (name: string, o: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial => mirrored(new THREE.MeshStandardMaterial({ name, ...o }));

export function makeMaterials(sheet: (name: string) => THREE.MeshStandardMaterial): HeldMaterials {
  const baked = (name: string) => bakedMaterial(name, sheet(name));
  const picture = sheet('cloth').map!;
  picture.anisotropy = 8;
  const cloth = new THREE.MeshStandardMaterial({ name: 'held-cloth', map: picture, roughness: 0.72 });
  cloth.onBeforeCompile = (sh) => {
    sh.uniforms.uPull = PULL; sh.uniforms.uTime = G.uTime;
    // each skin has its own half of the picture; v runs from the leading edge back
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 uPull; uniform float uTime;')
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        float chordAt = clamp((uv.y - (uv.y < 0.5 ? 0.002 : 0.502)) / 0.496, 0.0, 1.0), span = uv.x * 2.0 - 1.0, back = smoothstep(0.55, 1.0, chordAt);
        float pull = (span > 0.0 ? uPull.x : uPull.y) * smoothstep(0.06, 0.3, abs(span)) * (1.0 - 0.6 * smoothstep(0.7, 1.0, abs(span)));
        transformed.y -= back * back * pull * 0.42; transformed.x -= sign(span) * back * back * pull * 0.12;
        transformed.y += back * 0.014 * sin(uTime * 11.0 + span * 38.0) + chordAt * 0.02 * sin(uTime * 2.3 + span * 5.0);`);
    // thin cloth: daylight shines through, so the underside is never dull
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * 0.30;');
  };
  const lamp = baked('lamp');
  lamp.emissiveMap = lamp.map; lamp.emissive.set(0xffc489); lamp.emissiveIntensity = 0;
  return {
    food: baked('food'), gear: baked('gear'), pals: baked('pals'), finds: baked('finds'), catch: baked('catch'), lamp, cloth,
    water: mirrored(new THREE.MeshStandardMaterial({ name: 'held-water', color: 0xe6efe6, roughness: 0.06, transparent: true, opacity: 0.8 })),
    lens: mirrored(new THREE.MeshStandardMaterial({ name: 'held-lens', color: 0x141f27, roughness: 0.05, metalness: 0.35 })),
    // the globe of the lantern; `glowLamp` lights it up from inside
    glass: mirrored(new THREE.MeshStandardMaterial({ name: 'held-glass', color: 0xfff4e2, roughness: 0.05, transparent: true, opacity: 0.16, depthWrite: false, emissive: 0xff9a3c, emissiveIntensity: 0 })),
    line: new THREE.LineBasicMaterial({ name: 'held-line', color: 0x35424c, transparent: true, opacity: 0.8 }),
  };
}
