import * as THREE from 'three';

/**
 * The light of the lamp posts, lanterns and stalls. There are hundreds of them, so they are no real lights: a light that
 * appears costs a recompile of every shader, and each one costs time on every pixel. Instead the island is divided into
 * squares, each of which knows the few lamps that reach it, and the shaders of the ground, the plants and everything
 * built ask for the light of just those. Away from lamps that is one look into a small table, by day not even that.
 * The lantern in the player's hand goes the same way (`handLamp`).
 */
export interface LampSource { x: number; y: number; z: number; /** how far its light reaches, straight through the air */ reach: number; color: [number, number, number] }

/** Squares of 8 m over the 1600 m of the island and its water; the lamps of a square, strongest first (four to a texel, the rest one table further down). */
const CELL = 8, CELLS = 200, HALF = CELL * CELLS / 2, PER = 8, ROW = 256;

const table = (w: number, h: number, data = new Float32Array(w * h * 4)): THREE.DataTexture => {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
};

const LAMPS = {
  uLampLevel: { value: 0 },
  uLampCells: { value: table(1, 1) },
  uLampData: { value: table(1, 1) },
  uBurst: { value: new THREE.Color(0, 0, 0) },
  uBurstAt: { value: new THREE.Vector3() },
};
/** The one lamp that moves: the lantern the player carries. */
const HAND = { uHandLamp: { value: new THREE.Vector4(0, 0, 0, 1) }, uHandColor: { value: new THREE.Color(0, 0, 0) } };

/** Where the carried lantern is, how far it reaches (metres) and its light; black when it is out. Works by day and underground too. */
export function handLamp(at: THREE.Vector3, reach: number, color: THREE.Color): void { HAND.uHandLamp.value.set(at.x, at.y, at.z, reach); HAND.uHandColor.value.copy(color); }

/** Nobody carries a burning lantern just now: another lamp that moves may have its light. */
export const handDark = (): boolean => HAND.uHandColor.value.r <= 0;

/** 0 by day, 1 at night. */
export function lampLevel(level: number): void { LAMPS.uLampLevel.value = level; }

/** The light of fireworks: one colour from one place high up, for everything the lamps shine on. Black: none. */
export function flash(x: number, y: number, z: number, r: number, g: number, b: number): void { LAMPS.uBurst.value.setRGB(r, g, b); LAMPS.uBurstAt.value.set(x, y, z); }

/** Places kept free at the end of the list for the lamps in the houses the player builds. */
const ROOM = 40;
/** the squares as the fixed lamps leave them, and how much each lamp matters there */
let fixed: { n: number; cells: Float32Array; power: Float32Array } | null = null, rooms: LampSource[] = [];

/** Hand over all the lamps there are. Once, before the first picture. */
export function setLamps(lamps: LampSource[]): void {
  const cells = new Float32Array(CELLS * CELLS * PER), power = new Float32Array(CELLS * CELLS * PER), data = new Float32Array(ROW * 2 * Math.ceil((lamps.length + ROOM) / ROW) * 4);
  spread(lamps, 0, cells, power, data);
  fixed = { n: lamps.length, cells: cells.slice(), power };
  LAMPS.uLampCells.value = table(CELLS, CELLS * PER / 4, cells);
  LAMPS.uLampData.value = table(ROW, data.length / 4 / ROW, data);
  if (rooms.length) roomLamps(rooms);
}

/** The lamps that burn in the player's own houses; replaces those named before. */
export function roomLamps(lamps: LampSource[]): void {
  if (!lamps.length && !rooms.length) return;
  rooms = lamps.slice(0, ROOM);
  if (!fixed) return;
  const cells = LAMPS.uLampCells.value.image.data as Float32Array, data = LAMPS.uLampData.value.image.data as Float32Array;
  cells.set(fixed.cells);
  spread(rooms, fixed.n, cells, fixed.power.slice(), data);
  LAMPS.uLampCells.value.needsUpdate = LAMPS.uLampData.value.needsUpdate = true;
}

/** Writes lamps into the tables, the first of them at place `from`. */
function spread(lamps: LampSource[], from: number, cells: Float32Array, power: Float32Array, data: Float32Array): void {
  lamps.forEach((l, k) => {
    const n = from + k;
    const row = Math.floor(n / ROW) * 2, a = (row * ROW + n % ROW) * 4, b = a + ROW * 4;
    data.set([l.x, l.y, l.z, l.reach], a); data.set([...l.color, 0], b);
    const at = (v: number) => Math.floor((v + HALF) / CELL);
    for (let j = Math.max(0, at(l.z - l.reach)); j <= Math.min(CELLS - 1, at(l.z + l.reach)); j++) for (let i = Math.max(0, at(l.x - l.reach)); i <= Math.min(CELLS - 1, at(l.x + l.reach)); i++) {
      // the nearest point of the square decides how much this lamp matters there
      const x0 = i * CELL - HALF, z0 = j * CELL - HALF, dx = Math.max(x0 - l.x, 0, l.x - x0 - CELL), dz = Math.max(z0 - l.z, 0, l.z - z0 - CELL), d = Math.hypot(dx, dz);
      if (d >= l.reach) continue;
      let p = (1 - d / l.reach) * Math.max(...l.color), id = n + 1;
      for (let s = 0; s < PER; s++) {
        const k = ((Math.floor(s / 4) * CELLS + j) * CELLS + i) * 4 + s % 4;
        if (p > power[k]) { const q = power[k], o = cells[k]; power[k] = p; cells[k] = id; p = q; id = o; }
      }
    }
  });
}

/** Put one lamp out or light it (a stall that is not always there). `n`: its place in the list given to setLamps. */
export function switchLamp(n: number, color: readonly [number, number, number]): void {
  const t = LAMPS.uLampData.value, a = ((Math.floor(n / ROW) * 2 + 1) * ROW + n % ROW) * 4;
  (t.image.data as Float32Array).set(color, a); t.needsUpdate = true;
}

const PARS = /* glsl */ `
uniform float uLampLevel;
uniform vec3 uBurst;
uniform vec3 uBurstAt;
uniform highp sampler2D uLampCells;
uniform highp sampler2D uLampData;
vec3 lampLight(vec3 p, vec3 n) {
  vec3 sum = vec3(0.0);
  ivec2 c = ivec2(floor((p.xz + ${HALF.toFixed(1)}) / ${CELL.toFixed(1)}));
  if (c.x < 0 || c.y < 0 || c.x >= textureSize(uLampCells, 0).x || c.y >= textureSize(uLampCells, 0).x) return sum;
  vec4 ids = texelFetch(uLampCells, c, 0);
  for (int k = 0; k < ${PER}; k++) {
    if (k == 4) ids = texelFetch(uLampCells, c + ivec2(0, ${CELLS}), 0);
    int id = int(ids[k & 3] + 0.5) - 1;
    if (id < 0) break;
    ivec2 at = ivec2(id % ${ROW}, (id / ${ROW}) * 2);
    vec4 l = texelFetch(uLampData, at, 0);
    vec3 to = l.xyz - p;
    float d = length(to), w = 1.0 - (d * d) / (l.w * l.w);
    if (w <= 0.0) continue;
    // soft: light also comes round a little from the sides, as it does from a frosted lantern
    float facing = clamp((dot(n, to) / max(d, 0.001) + 0.3) / 1.3, 0.0, 1.0);
    sum += texelFetch(uLampData, at + ivec2(0, 1), 0).rgb * (w * w * facing * 40.0 / (10.0 + d * d));
  }
  return sum;
}
`;
/** For a shader written from scratch: `lampLight(place, way it faces)` times `uLampLevel`, and what it reads. */
export const LAMP_GLSL = PARS;
export const lampUniforms = (): Record<string, THREE.IUniform> => ({ ...LAMPS });
const ADD = /* glsl */ `#include <lights_fragment_end>
if (uLampLevel > 0.0 || uBurst.r + uBurst.g + uBurst.b > 0.0) {
  // where this is in the world, from where it is in front of the camera
  vec3 lampAt = cameraPosition - transpose(mat3(viewMatrix)) * vViewPosition;
  vec3 lampN = transpose(mat3(viewMatrix)) * normal, up = uBurstAt - lampAt;
  if (uLampLevel > 0.0) reflectedLight.directDiffuse += diffuseColor.rgb * uLampLevel * lampLight(lampAt, lampN);
  reflectedLight.directDiffuse += diffuseColor.rgb * uBurst * (0.3 + 0.7 * max(0.0, dot(lampN, normalize(up)))) / (1.0 + dot(up, up) / 14000.0);
}`;
const HAND_PARS = /* glsl */ `
uniform vec4 uHandLamp;
uniform vec3 uHandColor;
`;
const HAND_ADD = /* glsl */ `#include <lights_fragment_end>
if (uHandColor.r > 0.0) {
  vec3 to = (viewMatrix * vec4(uHandLamp.xyz, 1.0)).xyz + vViewPosition;
  float d = length(to), w = max(0.0, 1.0 - (d * d) / (uHandLamp.w * uHandLamp.w));
  // weaker close by than it would be, so that whoever carries it is not burnt out while the path ahead is still dark
  float facing = clamp((dot(normal, to) / max(d, 0.001) + 0.35) / 1.35, 0.0, 1.0);
  #ifdef DOUBLE_SIDED
    facing = mix(facing, 1.0, 0.3);      // leaves and cloth: some of it comes through
  #endif
  facing = mix(facing, 1.0, 0.4 * (1.0 - smoothstep(0.3, 2.2, d)));      // right beside it the ground and the glass throw light back: the hand that holds it, the dog
  float close = 0.4 + 0.6 * smoothstep(0.25, 1.8, d);
  reflectedLight.directDiffuse += diffuseColor.rgb * uHandColor * (w * w * facing * close * 22.0 / (22.0 + d * d));
}`;

type Shader = Pick<THREE.WebGLProgramParametersWithUniforms, 'uniforms' | 'fragmentShader'>;

/** For a material with its own `onBeforeCompile` (built on a lit one of three.js): lets the lamps shine on it. Call it last. `gain`: how much of it is taken. */
export function lampLit(shader: Shader, gain = 1): void {
  if (shader.uniforms.uLampLevel) return;
  Object.assign(shader.uniforms, LAMPS);
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${PARS}`).replace('#include <lights_fragment_end>', gain === 1 ? ADD : ADD.replace('diffuseColor.rgb * uLampLevel', `diffuseColor.rgb * ${gain.toFixed(2)} * uLampLevel`));
  handLit(shader, (1 + gain) / 2);      // there is nothing else to see the plants by where it is carried
}

/** Only the carried lantern: for the villas, which have the light of their own lamps baked in. */
export function handLit(shader: Shader, gain = 1): void {
  if (shader.uniforms.uHandLamp) return;
  Object.assign(shader.uniforms, HAND);
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${HAND_PARS}`).replace('#include <lights_fragment_end>', gain === 1 ? HAND_ADD : HAND_ADD.replace('diffuseColor.rgb * uHandColor', `diffuseColor.rgb * ${gain.toFixed(2)} * uHandColor`));
}

const LIT = new WeakSet<THREE.Material['onBeforeCompile']>();

/** The same for a finished material that may or may not have one: characters, animals, things made elsewhere. */
export function takeLampLight(mat: THREE.Material): void {
  const m = mat as THREE.MeshStandardMaterial;
  if (!(m.isMeshStandardMaterial || (mat as THREE.MeshLambertMaterial).isMeshLambertMaterial)) return;
  // a copy of a material takes over userData, but onBeforeCompile only where it is copied by hand
  if (LIT.has(mat.onBeforeCompile) || (mat.userData.lampLit && mat.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile)) return;
  mat.userData.lampLit = true;
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey.call(mat);
  LIT.add(mat.onBeforeCompile = (shader, renderer) => { before.call(mat, shader, renderer); lampLit(shader); });
  mat.customProgramCacheKey = () => `${key}-lamps`;
  mat.needsUpdate = true;       // it may have been drawn already: the player's dog and cat, the ship, whatever a picture was taken of
}
