import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { G } from '../../render/globals';

/**
 * What water does in a bathroom: it falls from the rain head and splashes off a body, runs from a tap, fills the tub and foams, steams
 * and mists up the glass. Everything moves in the shaders; the game only says how much of it there is. One mesh, one draw call each.
 */

const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }`;

type U = Record<string, THREE.IUniform>;

function mesh(geo: THREE.BufferGeometry, name: string, order: number, uniforms: U, vertexShader: string, fragmentShader: string): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { uTime: G.uTime, ...uniforms }, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  m.name = 'bath-' + name; m.renderOrder = order; m.visible = false; m.frustumCulled = false;
  return m;
}

/** `n` little squares, each with its number in `aSeed` and its corner (-1..1) in `position`. */
function squares(n: number): THREE.BufferGeometry {
  const at = new Float32Array(n * 12), seed = new Float32Array(n * 4), index: number[] = [];
  for (let i = 0; i < n; i++) {
    at.set([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], i * 12); seed.fill(i, i * 4, i * 4 + 4);
    const k = i * 4; index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1)); g.setIndex(index);
  return g;
}

/** The light at the place where the water is: colour times strength. Shared by all of them. */
export const LIT = { value: new THREE.Color(0.6, 0.6, 0.6) };

/** Water falling from a rain head, as thin streaks; whoever stands under it makes it burst and run off round them. */
export function rain(): { mesh: THREE.Mesh; amount: THREE.IUniform<number>; body: THREE.IUniform<THREE.Vector4>; head: THREE.IUniform<THREE.Vector4>; box: THREE.IUniform<THREE.Vector2> } {
  const amount = { value: 0 }, body = { value: new THREE.Vector4(0, 0, 0, 0) }, head = { value: new THREE.Vector4(0, 2.12, 0, 0.12) }, box = { value: new THREE.Vector2(0.5, 0.45) };
  const m = mesh(squares(340), 'rain', 4, { uAmount: amount, uBody: body, uHead: head, uBox: box, uLit: LIT }, /* glsl */ `
    attribute float aSeed;
    uniform float uTime, uAmount; uniform vec4 uBody, uHead; uniform vec2 uBox;
    varying vec2 vC; varying float vA;
    void main() {
      vC = position.xy;
      float s = aSeed, a = s * 2.39996, r = uHead.w * sqrt(fract(s * 0.61803 + 0.13)), life = 0.72;
      float turn = uTime / life + fract(s * 0.7548777), t = fract(turn) * life, odd = fract(sin(floor(turn) * 7.13 + s * 91.7) * 43758.5453);
      a += odd * 0.35;
      vec3 at = uHead.xyz + vec3(cos(a) * r, 0.0, sin(a) * r), v = vec3(cos(a) * 0.12 * r / uHead.w, -2.3 - 9.8 * t, sin(a) * 0.12 * r / uHead.w);
      at += vec3(v.x * t, -2.3 * t - 4.9 * t * t, v.z * t);
      float size = 0.0021 + 0.0009 * odd, streak = 0.0105;
      vec2 off = at.xz - uBody.xy;
      float top = uBody.z - 0.05 * odd - 1.3 * dot(off, off) * 3.0;
      if (uBody.w > 0.0 && dot(off, off) < uBody.w * uBody.w && at.y < top) {      // it lands on head and shoulders
        float hit = (-2.3 + sqrt(5.29 + 19.6 * max(0.0, uHead.y - top))) / 9.8, since = t - hit;
        vec2 way = normalize(off + 0.03 * vec2(cos(s * 4.1), sin(s * 4.1)) + 1e-4);
        float go = 0.45 + 1.35 * fract(s * 0.317 + odd), up = 0.35 + 1.3 * fract(s * 0.731 + odd);
        v = vec3(way.x * go, up - 9.8 * since, way.y * go);
        at = vec3(uBody.x + off.x, top, uBody.y + off.y) + vec3(way.x * (0.05 + go * since), up * since - 4.9 * since * since, way.y * (0.05 + go * since));
        size *= 1.25; streak = 0.009;
        vec2 kept = clamp(at.xz, -uBox, uBox);      // on the glass and the tiles it runs down
        if (kept != at.xz) { at.xz = kept; v = vec3(0.0, -1.2, 0.0); }
      }
      vA = step(fract(s * 0.367 + 0.01), uAmount) * step(0.03, at.y);
      vec3 p = (modelViewMatrix * vec4(at, 1.0)).xyz, dir = mat3(modelViewMatrix) * v, side = normalize(cross(dir, p));
      gl_Position = projectionMatrix * vec4(p + side * position.x * size + normalize(dir) * position.y * (size + length(v) * streak * 0.5), 1.0);
      if (vA < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      vA *= smoothstep(0.12, 0.5, -p.z);      // drops right before the eye are only a glimmer
    }`, /* glsl */ `
    uniform vec3 uLit; varying vec2 vC; varying float vA;
    void main() { float a = smoothstep(1.0, 0.25, dot(vC, vC)); gl_FragColor = vec4(uLit * vec3(0.95, 1.05, 1.12), a * 0.66 * vA); }`);
  return { mesh: m, amount, body, head, box };
}

/** Rings where drops land, on a floor or in a basin. */
export function rings(n: number, order = 3): { mesh: THREE.Mesh; amount: THREE.IUniform<number>; place: THREE.IUniform<THREE.Vector4> } {
  const amount = { value: 0 }, place = { value: new THREE.Vector4(0, 0, 0, 0.3) };
  const m = mesh(squares(n), 'rings', order, { uAmount: amount, uPlace: place, uLit: LIT }, /* glsl */ `
    attribute float aSeed; uniform float uTime, uAmount; uniform vec4 uPlace;
    varying vec2 vC; varying float vT; varying float vA;
    void main() {
      float s = aSeed, turn = uTime * (1.7 + 0.6 * fract(s * 0.37)) + fract(s * 0.618), n = floor(turn);
      vT = fract(turn); vC = position.xy;
      float a = fract(sin(n * 12.9898 + s * 78.233) * 43758.5453) * 6.2832, r = sqrt(fract(sin(n * 39.35 + s * 11.135) * 24634.6345)) * uPlace.w;
      float size = (0.012 + 0.075 * sqrt(vT)) * min(1.0, uPlace.w / 0.12);
      vA = step(fract(s * 0.367 + 0.01), uAmount);
      vec3 at = uPlace.xyz + vec3(cos(a) * r + position.x * size, 0.0004 * fract(s * 0.71) * 4.0, sin(a) * r + position.y * size);
      gl_Position = vA < 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * modelViewMatrix * vec4(at, 1.0);
    }`, /* glsl */ `
    uniform vec3 uLit; varying vec2 vC; varying float vT;
    void main() { float d = length(vC), ring = smoothstep(0.26, 0.0, abs(d - 0.78)) + 0.5 * smoothstep(0.2, 0.0, abs(d - 0.42)); gl_FragColor = vec4(uLit * 1.25, ring * (1.0 - vT) * (1.0 - vT) * 0.5); }`);
  return { mesh: m, amount, place };
}

/** Water running out of a tap: a smooth rope that gets thinner and livelier on the way down. */
export function stream(): { mesh: THREE.Mesh; amount: THREE.IUniform<number>; size: THREE.IUniform<THREE.Vector2> } {
  const g = new THREE.CylinderGeometry(1, 1, 1, 14, 18, true).translate(0, -0.5, 0), amount = { value: 0 }, size = { value: new THREE.Vector2(0.008, 0.15) };
  const m = mesh(g, 'stream', 3, { uAmount: amount, uSize: size, uLit: LIT }, /* glsl */ `
    uniform float uTime, uAmount; uniform vec2 uSize; varying vec3 vN; varying vec3 vV; varying vec2 vP;
    void main() {
      float down = -position.y, a = atan(position.z, position.x);
      float r = uSize.x * (0.55 + 0.45 * uAmount) * (1.0 - 0.32 * smoothstep(0.0, 0.7, down)) * (1.0 + (0.03 + 0.12 * down) * sin(a * 3.0 + down * 9.0 - uTime * 21.0) + 0.09 * down * sin(a * 2.0 - down * 17.0 + uTime * 33.0));
      vec3 at = vec3(position.x * r, -down * uSize.y, position.z * r);
      at.x += 0.0009 * down * sin(uTime * 13.0 + down * 6.0);
      vec4 p = modelViewMatrix * vec4(at, 1.0);
      vN = mat3(modelViewMatrix) * vec3(position.x, 0.0, position.z); vV = -p.xyz; vP = vec2(a, down * uSize.y);
      gl_Position = projectionMatrix * p;
    }`, /* glsl */ `
    uniform vec3 uLit; uniform float uTime, uAmount; varying vec3 vN; varying vec3 vV; varying vec2 vP;
    ${NOISE}
    void main() {
      float edge = 1.0 - abs(dot(normalize(vN), normalize(vV))), streak = noise(vec2(vP.x * 2.2, vP.y * 34.0 - uTime * 26.0));
      float shine = smoothstep(0.62, 0.95, streak) + 0.9 * edge * edge;
      gl_FragColor = vec4(uLit * (0.62 + 0.75 * shine), (0.3 + 0.55 * shine) * smoothstep(0.0, 0.25, uAmount));
    }`);
  return { mesh: m, amount, size };
}

/** The water standing in a tub, with foam on it that heaps up along the rim. `size`: half width, half length; `foam`: how much of it is covered; `churn`: how lively it is. */
export function pool(order = 3): { mesh: THREE.Mesh; size: THREE.IUniform<THREE.Vector2>; foam: THREE.IUniform<number>; churn: THREE.IUniform<THREE.Vector3>; heap: THREE.IUniform<number> } {
  const size = { value: new THREE.Vector2(0.38, 0.83) }, foam = { value: 0 }, churn = { value: new THREE.Vector3(0, 0, 0) }, heap = { value: 0.05 };
  const g = new THREE.RingGeometry(0.0001, 1, 56, 26).rotateX(-Math.PI / 2);
  const mask = /* glsl */ `
    float cover(vec2 p, vec2 unit) {      // 0 clear water .. 1 deep in the foam
      float far = length(unit), n = noise(p * 5.5 + vec2(uTime * 0.03, 3.7)) * 0.62 + noise(p * 13.0 - vec2(uTime * 0.02, 0.0)) * 0.38;
      return smoothstep(0.0, 0.3, n * 0.75 + far * far * 0.42 - 1.02 + uFoam * 0.98);
    }`;
  const m = mesh(g, 'pool', order, { uSize: size, uFoam: foam, uChurn: churn, uHeap: heap, uLit: LIT }, /* glsl */ `
    uniform float uTime, uFoam, uHeap; uniform vec2 uSize; uniform vec3 uChurn; varying vec2 vUnit; varying vec2 vP; varying vec3 vW; varying float vC;
    ${NOISE}${mask}
    void main() {
      vUnit = position.xz; vP = position.xz * uSize;
      float c = cover(vP, vUnit), rim = 1.0 - smoothstep(0.9, 1.0, length(vUnit)) * 0.75;
      float lump = noise(vP * 11.0 + 2.0) * 0.6 + noise(vP * 27.0) * 0.4, d = distance(vP, uChurn.xy);
      float h = c * uHeap * (0.35 + 0.9 * lump) * rim + 0.0028 * sin(vP.x * 23.0 + uTime * 2.3) * cos(vP.y * 17.0 - uTime * 1.7) + uChurn.z * 0.012 * exp(-d * 9.0) * sin(d * 70.0 - uTime * 24.0);
      vC = c;
      vec4 w = modelMatrix * vec4(vP.x, h, vP.y, 1.0); vW = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`, /* glsl */ `
    uniform float uTime, uFoam; uniform vec3 uLit, uChurn; varying vec2 vUnit; varying vec2 vP; varying vec3 vW;
    ${NOISE}${mask}
    vec2 cells(vec2 p) {      // nearest bubble: distance to its middle, and its number
      vec2 i = floor(p), f = fract(p); float best = 8.0, id = 0.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), o = vec2(hash(i + g), hash(i + g + 41.0)); vec2 r = g + 0.15 + 0.7 * o - f; float d = dot(r, r); if (d < best) { best = d; id = hash(i + g + 7.0); } }
      return vec2(sqrt(best), id);
    }
    void main() {
      vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); if (n.y < 0.0) n = -n;
      vec3 see = normalize(cameraPosition - vW);
      float c = cover(vP, vUnit), far = length(vUnit), d = distance(vP, uChurn.xy);
      // clear water: the light on its small waves, whiter where one looks along it
      float wave = noise(vP * 16.0 + vec2(uTime * 0.6, uTime * 0.37)) - noise(vP * 19.0 - vec2(uTime * 0.45, uTime * 0.52));
      float glance = pow(1.0 - clamp(see.y, 0.0, 1.0), 3.0), net = smoothstep(0.055, 0.0, abs(wave)) * 0.55;
      vec3 water = mix(vec3(0.44, 0.71, 0.73), vec3(0.95), clamp(glance + net * 0.45, 0.0, 1.0));
      float a = clamp(0.42 + glance * 0.45 + net * 0.25, 0.0, 0.92);
      float froth = uChurn.z * smoothstep(0.16, 0.02, d) * (0.55 + 0.45 * noise(vP * 90.0 + uTime * 9.0));      // where the tap falls into it
      // foam: big bubbles among small ones, every one with a bright rim
      vec2 big = cells(vP * 42.0), small = cells(vP * 120.0);
      float soft = 0.86 + 0.14 * n.y, rim = smoothstep(0.28, 0.52, big.x) * 0.1 + smoothstep(0.25, 0.6, small.x) * 0.07;
      vec3 white = vec3(0.9, 0.93, 0.95) * soft * (0.86 + rim * 1.2) + 0.05 * step(0.72, big.y) * vec3(-0.4, 0.2, 0.5);
      float over = clamp(smoothstep(0.02, 0.34, c + (big.x < 0.34 ? 0.08 : -0.06)) + froth, 0.0, 1.0);
      gl_FragColor = vec4(uLit * mix(water, white, over), mix(a, 0.97, over));
    }`);
  return { mesh: m, size, foam, churn, heap };
}

/** Steam: soft billows rising from a patch of `span` (x, z) and thinning out at `rise` metres. */
export function steam(n = 20): { mesh: THREE.Mesh; amount: THREE.IUniform<number>; span: THREE.IUniform<THREE.Vector4> } {
  const amount = { value: 0 }, span = { value: new THREE.Vector4(0.4, 0.4, 1.6, 0.42) };
  const m = mesh(squares(n), 'steam', 6, { uAmount: amount, uSpan: span, uLit: LIT }, /* glsl */ `
    attribute float aSeed; uniform float uTime, uAmount; uniform vec4 uSpan; varying vec2 vC; varying float vA; varying float vS;
    void main() {
      float s = aSeed, turn = uTime * (0.13 + 0.05 * fract(s * 0.43)) + fract(s * 0.618), t = fract(turn), n = floor(turn);
      float a = fract(sin(n * 12.9898 + s * 78.233) * 43758.5453) * 6.2832, r = sqrt(fract(s * 0.755 + n * 0.569));
      vec3 at = vec3(cos(a) * r * uSpan.x + 0.1 * sin(uTime * 0.4 + s) * t, uSpan.z * pow(t, 0.8), sin(a) * r * uSpan.y + 0.1 * cos(uTime * 0.33 + s * 2.0) * t);
      vec4 p = modelViewMatrix * vec4(at, 1.0);
      vC = position.xy; vS = s * 3.7 + n; vA = uAmount * smoothstep(0.0, 0.25, t) * pow(1.0 - t, 1.3) * smoothstep(0.15, 0.7, -p.z);
      p.xy += position.xy * uSpan.w * (0.55 + 0.75 * t);
      gl_Position = projectionMatrix * p;
    }`, /* glsl */ `
    uniform vec3 uLit; uniform float uTime; varying vec2 vC; varying float vA; varying float vS;
    ${NOISE}
    void main() {
      float d = dot(vC, vC); if (d > 1.0) discard;
      float b = noise(vC * 1.6 + vec2(vS, vS * 0.7 - uTime * 0.16)) * 0.62 + noise(vC * 3.7 - vec2(vS * 0.3, uTime * 0.24)) * 0.38;
      gl_FragColor = vec4(uLit * 1.08, vA * 0.3 * (1.0 - d) * (1.0 - d) * smoothstep(0.18, 0.72, b + 0.22 * (1.0 - d)));
    }`);
  return { mesh: m, amount, span };
}

/** A pane that mists over from the top and is wept clear again by drops running down it. One metre square: scale it. */
export function mist(amount: THREE.IUniform<number>): THREE.Mesh {
  return mesh(new THREE.PlaneGeometry(1, 1), 'mist', 5, { uAmount: amount, uLit: LIT }, /* glsl */ `
    varying vec2 vP; varying vec2 vQ; void main() { vQ = uv; vP = uv * vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, /* glsl */ `
    uniform vec3 uLit; uniform float uAmount, uTime; varying vec2 vP; varying vec2 vQ;
    ${NOISE}
    void main() {
      float n = noise(vP * 3.1) * 0.6 + noise(vP * 9.0) * 0.4, on = smoothstep(0.0, 0.45, uAmount * 1.5 - (1.0 - vQ.y) * 0.62 - n * 0.4);
      float col = floor(vP.x * 26.0), h = hash(vec2(col, 3.0)), run = step(0.7, h), y = fract(h * 7.0 + uTime * (0.014 + 0.03 * h)), x = abs(fract(vP.x * 26.0 + 0.16 * sin(vP.y * 21.0 + h * 40.0)) - 0.5);
      float track = run * smoothstep(0.24, 0.1, x) * smoothstep(1.0 - y - 0.01, 1.0 - y + 0.02, vQ.y) * smoothstep(0.75, 0.0, vQ.y - (1.0 - y));
      float bead = run * smoothstep(0.26, 0.05, length(vec2(x, (vQ.y - 1.0 + y) * 22.0)));
      float edge = smoothstep(0.0, 0.02, vQ.x) * smoothstep(1.0, 0.98, vQ.x);
      gl_FragColor = vec4(uLit * (0.92 + 0.35 * bead), edge * (on * (0.3 + 0.04 * noise(mat2(0.8, -0.6, 0.6, 0.8) * vP * 170.0) + 0.05 * noise(mat2(0.6, 0.8, -0.8, 0.6) * vP * 23.0)) * (1.0 - 0.82 * track) + 0.35 * bead * on));
    }`);
}

/** Soap bubbles that wobble up into the air and burst. `amount` 0..1. */
export function bubbles(n = 14): { mesh: THREE.Mesh; amount: THREE.IUniform<number>; span: THREE.IUniform<THREE.Vector2> } {
  const amount = { value: 0 }, span = { value: new THREE.Vector2(0.3, 0.6) };
  const m = mesh(squares(n), 'bubbles', 7, { uAmount: amount, uSpan: span, uLit: LIT }, /* glsl */ `
    attribute float aSeed; uniform float uTime, uAmount; uniform vec2 uSpan; varying vec2 vC; varying float vS; varying float vA;
    void main() {
      float s = aSeed, turn = uTime * (0.16 + 0.07 * fract(s * 0.43)) + fract(s * 0.618), t = fract(turn), n = floor(turn), a = fract(sin(n * 12.9898 + s * 78.233) * 43758.5453) * 6.2832, r = sqrt(fract(s * 0.755 + n * 0.569));
      vec3 at = vec3(cos(a) * r * uSpan.x + 0.05 * sin(uTime * 1.3 + s * 5.0), 0.03 + 0.95 * t, sin(a) * r * uSpan.y + 0.05 * cos(uTime * 1.1 + s * 3.0));
      vC = position.xy; vS = s + uTime * 0.2; vA = step(fract(s * 0.367 + 0.01), uAmount) * smoothstep(0.0, 0.08, t) * step(t, 0.94);
      vec4 p = modelViewMatrix * vec4(at, 1.0); p.xy += position.xy * (0.008 + 0.017 * fract(s * 0.27)) * (1.0 + 0.06 * sin(uTime * 7.0 + s)) * (0.4 + 0.6 * smoothstep(0.0, 0.12, t));
      gl_Position = projectionMatrix * p;
    }`, /* glsl */ `
    uniform vec3 uLit; varying vec2 vC; varying float vS; varying float vA;
    void main() {
      float d = length(vC); if (d > 1.0 || vA < 0.01) discard;
      float rim = pow(d, 5.0) * smoothstep(1.0, 0.94, d), dot1 = smoothstep(0.2, 0.05, distance(vC, vec2(-0.42, 0.45))), dot2 = smoothstep(0.12, 0.02, distance(vC, vec2(0.4, -0.48)));
      vec3 film = 0.75 + 0.35 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + d * 1.4 + vC.y * 0.35 + vS));
      gl_FragColor = vec4(uLit * (film * 1.15 + dot1 + dot2 * 0.6), vA * (0.05 + 0.75 * rim + 0.9 * dot1 + 0.5 * dot2));
    }`);
  return { mesh: m, amount, span };
}

/** The rubber duck: 11 cm long, floats at its origin, looks along +z. */
export function duck(): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, color: number, at: [number, number, number], scale: [number, number, number] = [1, 1, 1], rot: [number, number, number] = [0, 0, 0]) => {
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale)));
    const c = new THREE.Color(color), n = g.getAttribute('position').count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); parts.push(g.index ? g.toNonIndexed() : g);
  };
  const ball = (r: number, w = 24, h = 16) => new THREE.SphereGeometry(r, w, h), YELLOW = 0xffc414, ORANGE = 0xf2660f;
  // the body: a hull, flat below, drawn up into a tail behind and swelling into the breast in front
  const hull = ball(1, 36, 26), p = hull.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), tail = THREE.MathUtils.smoothstep(-z, 0.35, 1);
    p.setXYZ(i, x * 0.036 * (1 - 0.45 * tail), Math.max(-0.02, y * 0.03 + tail * 0.026) + 0.006 * Math.max(0, z), z * 0.052 - tail * 0.007);
  }
  hull.computeVertexNormals();
  add(hull, YELLOW, [0, 0.006, 0]);
  add(ball(0.0255, 28, 20), YELLOW, [0, 0.055, 0.026], [1, 0.98, 1.02]);
  add(ball(0.016), YELLOW, [0, 0.033, 0.024], [1.15, 1, 1.1]);
  for (const s of [-1, 1]) {
    add(ball(0.02), YELLOW, [s * 0.031, 0.013, -0.008], [0.38, 0.72, 1.25], [0.28, s * 0.12, 0]);        // wings
    add(ball(0.0052, 14, 10), 0xffffff, [s * 0.0135, 0.0615, 0.0465], [0.9, 1.1, 0.55]);
    add(ball(0.0033, 12, 8), 0x14110f, [s * 0.0142, 0.0615, 0.0492], [0.9, 1.1, 0.5]);
  }
  add(ball(0.0125, 18, 10), ORANGE, [0, 0.0525, 0.053], [1, 0.3, 0.95], [0.14, 0, 0]);
  add(ball(0.0115, 18, 10), ORANGE, [0, 0.0488, 0.051], [0.95, 0.26, 0.85], [-0.2, 0, 0]);
  const geo = mergeGeometries(parts, false)!, m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0 }));
  m.name = 'bath-duck'; m.visible = false; m.receiveShadow = true;
  return m;
}
