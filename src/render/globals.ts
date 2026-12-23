import * as THREE from 'three';
import { SWELL } from '../world/waves';
import { MIST, MIST_COLOR, MIST_GLSL, MIST_SUN } from './mist';

/** How many stirred places the sea remembers. */
export const STIRS = 10;

/** Uniforms shared by every custom shader. Objects are shared by reference. */
export const G = {
  uTime: { value: 0 },
  uCamPos: { value: new THREE.Vector3() },
  uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.4).normalize() },   // direction TO the main light (sun or moon)
  uSunColor: { value: new THREE.Color(1, 1, 1) },                       // light colour * intensity
  uSunDisc: { value: new THREE.Vector3(0.4, 0.8, 0.4).normalize() },   // true sun direction (for the sky)
  uMoonDir: { value: new THREE.Vector3(-0.4, 0.6, -0.4).normalize() },
  uAmbient: { value: new THREE.Color(0.5, 0.6, 0.7) },
  uSkyZenith: { value: new THREE.Color(0.1, 0.35, 0.8) },
  uSkyHorizon: { value: new THREE.Color(0.6, 0.8, 0.95) },
  uSkyGlow: { value: new THREE.Color(1, 0.8, 0.5) },
  uCloudColor: { value: new THREE.Color(1, 1, 1) },
  uCloudShade: { value: new THREE.Color(0.6, 0.65, 0.75) },
  uStars: { value: 0 },
  uDay: { value: 1 },
  uFogColor: { value: new THREE.Color(0.7, 0.85, 0.95) },
  uFogDensity: { value: 0.0004 },
  uWind: { value: new THREE.Vector3(0.8, 0, 0.6) },   // xz = direction, y = strength
  uHeightTex: { value: null as THREE.Texture | null },
  uSplatTex: { value: null as THREE.Texture | null },
  uAuxTex: { value: null as THREE.Texture | null },
  uNoiseTex: { value: null as THREE.Texture | null },
  uWorldSize: { value: 1600 },
  uHeightN: { value: 1025 },
  /** 1: the camera looks through water (fog, sea floor, the surface seen from below) */
  uUnderwater: { value: 0 },
  /** 1: the camera is in the water itself. 0 with uUnderwater 1: it looks out into the sea from a dry room behind glass */
  uWet: { value: 0 },
  /** metres of sea above the camera; 0 when the camera is not under the sea */
  uCamDepth: { value: 0 },
  /** Things melt away when they stand right in front of the camera. Set by `lookFrom`, see there. */
  uClose: { value: 1 },
  /** samples per pixel of the scene picture: how many steps a fade has that covers a pixel in part (set by Post) */
  uCover: { value: 1 },
  // ---- the weather (written by world/Weather.ts and what belongs to it; everything is 0 on a clear day)
  /** low mist, shared with three.js's own materials: see mist.ts */
  uMist: { value: MIST }, uMistColor: { value: MIST_COLOR }, uMistSun: { value: MIST_SUN },
  /** x: how much more of the sky the clouds cover (0..1), y: how grey and dim the day is (0..1), z: a flash of lightning, w: how much of the moon is lit (-1 new .. 0 full .. 1 new) */
  uSky: { value: new THREE.Vector4(0, 0, 0, 0) },
  /** x: rain falling right now, y: how wet the island is, z: size of the puddles, w: light of the sea at night */
  uRain: { value: new THREE.Vector4(0, 0, 0, 0) },
  /** where the last lightning stood: direction from the camera, w: strength of its light on the clouds there */
  uFlash: { value: new THREE.Vector4(0, 0.2, 1, 0) },
  /** the swell: 1 = an ordinary day. The game reads the same object (see waves.ts) */
  uSwell: SWELL,
  /** the highest built thing over every spot around the player (metres above uRoofBox.w): what the rain falls on. See render/roofs.ts */
  uRoof: { value: null as THREE.Texture | null },
  /** west and north edge of that map, its size, and the height it counts from */
  uRoofBox: { value: new THREE.Vector4(0, 0, 0, 0) },
  /** the last places where something stirred the glowing sea: x, z, age in seconds, strength */
  /** where the whole sea shines, not only what breaks or is stirred: middle (x, z), how far out, how strongly (stories/Glow.ts) */
  uShoal: { value: new THREE.Vector4(0, 0, 1, 0) },
  uStir: { value: new Float32Array(STIRS * 4) },
  /** the player's chest: buildings open a see-through hole between the camera and this point */
  uFocus: { value: new THREE.Vector3(0, -1e4, 0) },
};

/** True while the picture is seen through the character's own eyes. */
export let throughEyes = false;

/**
 * The one switch for everything that is faded, cut open or left out because it would stand between the camera and the
 * character. In third person all of it works towards `chest`; through the character's eyes none of it does: what is there is
 * seen. A new effect of this kind takes `uFocus` and `uClose` in a shader, or `throughEyes` in code, and nothing else.
 */
export function lookFrom(eyes: boolean, camera: THREE.Vector3, chest: THREE.Vector3): void {
  throughEyes = eyes;
  G.uFocus.value.copy(eyes ? camera : chest);          // no way between the two: no hole
  G.uClose.value = eyes ? 30 : 1;                      // only a leaf that touches the lens
}

/** GLSL declarations + helpers matching G. */
export const GLSL_COMMON = /* glsl */ `
uniform float uTime;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSunDisc;
uniform vec3 uMoonDir;
uniform vec3 uAmbient;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform vec3 uSkyGlow;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uDay;
uniform vec3 uWind;
uniform sampler2D uHeightTex;
uniform sampler2D uSplatTex;
uniform sampler2D uAuxTex;
uniform sampler2D uNoiseTex;
uniform float uWorldSize;
uniform float uHeightN;
uniform float uCamDepth;
uniform vec4 uSky;
uniform vec4 uRain;
uniform vec4 uFlash;

// Sunlight left at height y under the sea: water takes the red first, then the green. What the colour grade
// already takes away for the camera's own depth (render/Post.ts) is left out here, so nothing is darkened twice.
const vec3 SEA_ABSORB = vec3(0.052, 0.016, 0.0085);
vec3 seaLight(float y) { return exp(-clamp(max(-y, 0.0) - uCamDepth, -12.0, 90.0) * SEA_ABSORB); }

vec2 mapUv(vec2 xz) { return xz / uWorldSize + 0.5; }
float terrainHeight(vec2 xz) {
  vec2 uv = (xz / uWorldSize + 0.5) * ((uHeightN - 1.0) / uHeightN) + 0.5 / uHeightN;
  return texture2D(uHeightTex, clamp(uv, 0.0, 1.0)).r;
}
// How far p lies in front of the ground (negative: under it), measured straight off the slope. Unlike terrainHeight this is
// the surface as it is drawn, two flat triangles to a cell: on a cliff the smooth in-between height is metres off, and in steps.
float groundGap(vec3 p, out float flat_) {   // flat_: 1 on level ground, towards 0 on a cliff
  vec2 q = clamp((p.xz / uWorldSize + 0.5) * (uHeightN - 1.0), 0.0, uHeightN - 1.001);
  ivec2 i = ivec2(q); vec2 f = q - vec2(i);
  float b = texelFetch(uHeightTex, i + ivec2(1, 0), 0).r, c = texelFetch(uHeightTex, i + ivec2(0, 1), 0).r;
  vec2 g; float h;
  if (f.x + f.y <= 1.0) { float a = texelFetch(uHeightTex, i, 0).r; g = vec2(b - a, c - a); h = a + dot(g, f); }
  else { float d = texelFetch(uHeightTex, i + ivec2(1, 1), 0).r; g = vec2(d - c, d - b); h = d - dot(g, 1.0 - f); }
  flat_ = 1.0 / length(vec3(g * (uHeightN - 1.0) / uWorldSize, 1.0));
  return (p.y - h) * flat_;
}
float groundGap(vec3 p) { float f; return groundGap(p, f); }
vec3 skyGradient(vec3 d) {
  // clamped at both ends: a direction a hair longer than 1 (straight up, as in a reflection seen from right above)
  // would hand pow() a negative number, and the pixel that comes out of that is not a colour at all
  float h = clamp(d.y, 0.0, 1.0);
  vec3 c = mix(uSkyHorizon, uSkyZenith, 1.0 - pow(1.0 - h, 3.2));
  float sd = clamp(dot(d, uSunDisc), 0.0, 1.0);
  float low = 1.0 - smoothstep(0.0, 0.45, uSunDisc.y);
  c += uSkyGlow * (pow(sd, 5.0) * (0.16 + 0.3 * low) + pow(sd, 48.0) * 0.4) * (1.0 - 0.6 * h) * smoothstep(-0.3, 0.02, uSunDisc.y) * (1.0 - 0.94 * uSky.y);
  return c;
}
${MIST_GLSL}
// fog by distance, then the low mist in front of a point of the world
vec3 applyMist(vec3 col, vec3 at) { return uMist.x > 0.0 ? misty(col, uCamPos, at - uCamPos) : col; }
vec3 applyFog(vec3 col, float dist) {
  float f = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
  return mix(col, uFogColor, f);
}
`;

export const pickUniforms = (...names: (keyof typeof G)[]) => {
  const o: Record<string, THREE.IUniform> = {};
  for (const n of names) o[n] = G[n];
  return o;
};
export const allUniforms = () => ({ ...G }) as Record<string, THREE.IUniform>;
