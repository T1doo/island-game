import * as THREE from 'three';
import type { World } from '../../world/World';
import { SWELL } from '../../world/waves';

/**
 * The surf break off 长浪滩: waves that rise out of the swell, stand up, throw a lip, peel away from the peak in both
 * directions and run to the beach as white water. Everything is a formula of the clock, so the shader
 * (BREAKER_GLSL) and the game (the functions below) agree on where the water is. Keep both in sync.
 *
 * Every wave has its own coordinates: `s` metres in front of the crest (towards the beach, -x), `along` metres from
 * the peak (+z), and `b`, how far the wave has broken there: below 0 still whole, 0 the lip begins to throw, 1 the
 * lip lands, above that white water.
 */
export const BREAK = {
  period: 17, life: 35, x0: 735, speed: 4.6, rush: 24, rushFade: 5,
  /** the middle of the break, where the peaks form */
  z: 52, bend: 0.0011,
  height: 2.75, breakAt: 10.5, peel: 4.9, lip: 8.5,
  taper0: 74, taper1: 112,
  back: 13, faceSwell: 13, faceSteep: 5.4, bore: 3.6,
  /** the rectangle outside which there is nothing to work out */
  minX: 545, maxX: 750, minZ: -90, maxZ: 195,
} as const;
/** Waves that can be on the way at the same time. */
export const ALIVE = 3;

const sm = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

export interface Wave { id: number; age: number; x: number; peakZ: number; height: number; speed: number }

/** One wave of the set at a moment. `slot` 0 is the youngest. */
export function waveAt(slot: number, t: number, out: Wave = { id: 0, age: 0, x: 0, peakZ: 0, height: 0, speed: 0 }): Wave {
  const id = Math.floor(t / BREAK.period) - slot, age = t - id * BREAK.period;
  out.id = id; out.age = age;
  out.x = BREAK.x0 - BREAK.speed * age - BREAK.rush * (1 - Math.exp(-age / BREAK.rushFade));
  out.speed = BREAK.speed + (BREAK.rush / BREAK.rushFade) * Math.exp(-age / BREAK.rushFade);
  out.peakZ = BREAK.z + 15 * Math.sin(id * 2.4);
  // sets: every third wave or so is a big one
  out.height = age < 0 || age > BREAK.life ? 0 : BREAK.height * (1 + (SWELL.value - 1) * 0.55) * (0.86 + 0.2 * Math.sin(id * 1.9 + 0.6)) * sm(0, 8, age) * (1 - sm(BREAK.life - 6.5, BREAK.life, age));
  return out;
}

export interface WavePoint {
  /** metres in front of the crest */
  s: number;
  /** metres from the peak, along the crest */
  along: number;
  /** how far it has broken here (see above) */
  b: number;
  /** height of the crest here */
  amp: number;
  /** height of the water here above the sea */
  y: number;
  /** 0 a rolling swell .. 1 a standing face */
  steep: number;
}

export function pointOn(w: Wave, x: number, z: number, out: WavePoint): WavePoint {
  const along = z - w.peakZ, a = Math.abs(along);
  out.along = along;
  out.s = w.x + BREAK.bend * along * along - x;
  out.b = (BREAK.peel * (w.age - BREAK.breakAt) - a) / BREAK.lip;
  out.amp = w.height * (1 - sm(BREAK.taper0, BREAK.taper1, a));
  out.steep = sm(-2.6, 0, out.b);
  out.y = profile(out.s, out.amp, out.steep, sm(1, 1.9, out.b));
  return out;
}

/** Height of the water `s` metres in front of a crest of height `amp`. */
function profile(s: number, amp: number, steep: number, fallen: number): number {
  const low = amp * mix(1, 0.52, fallen);
  if (s < 0) { const u = -s / BREAK.back; return u >= 1 ? 0 : low * Math.cos(u * Math.PI / 2) ** 2; }
  const u = s / mix(BREAK.faceSwell, BREAK.faceSteep, steep), v = s / BREAK.bore;
  const r = Math.sqrt(u * u + 0.0169) - 0.13;       // rounds off the crest
  const face = u >= 1 ? 0 : amp * mix(Math.cos(u * Math.PI / 2) ** 2, Math.max(0, 1 - r * 1.139) ** 1.9, steep);
  const bore = v >= 1 ? 0 : low * (1 - v * v) ** 0.6;
  return mix(face, bore, fallen);
}

const W: Wave = { id: 0, age: 0, x: 0, peakZ: 0, height: 0, speed: 0 };
const P: WavePoint = { s: 0, along: 0, b: 0, amp: 0, y: 0, steep: 0 };

/** Height the breakers add to the sea at a point. */
export function breakerHeight(x: number, z: number, t: number): number {
  if (x < BREAK.minX || x > BREAK.maxX || z < BREAK.minZ || z > BREAK.maxZ) return 0;
  let y = 0;
  for (let i = 0; i < ALIVE; i++) {
    waveAt(i, t, W);
    if (W.height <= 0) continue;
    pointOn(W, x, z, P);
    if (P.y > y) y = P.y;
  }
  return y;
}

/** The same shapes for the vertex shader. aWave: which part of the profile (0 back, 1 top of the lip, 2 underside of the lip, 3 face), and 0..1 across it. */
export const BREAKER_GLSL = /* glsl */ `
uniform vec4 uWave;        // crest x, peak z, height, age
const float BEND = ${BREAK.bend.toFixed(5)};
float brokenAt(float along) { return (${BREAK.peel.toFixed(3)} * (uWave.w - ${BREAK.breakAt.toFixed(3)}) - abs(along)) / ${BREAK.lip.toFixed(3)}; }
float ampAt(float along) { return uWave.z * (1.0 - smoothstep(${BREAK.taper0.toFixed(1)}, ${BREAK.taper1.toFixed(1)}, abs(along))); }
float crestChurn(float along) { return 0.2 * sin(along * 1.4 + 2.0 * sin(along * 0.6 + uTime * 0.8)) + 0.12 * sin(along * 3.3 + uTime * 2.1); }
float lumps(vec2 p) { return sin(p.x * 1.7 + 3.1 * sin(p.y * 0.9)) * 0.5 + sin(p.y * 2.3 + 2.0 * sin(p.x * 1.1 + uTime)) * 0.5; }
// position in the wave's own space: x = metres in front of the crest, y = height, z = along the crest
vec3 waveSurface(float part, float u, float along) {
  float b = brokenAt(along), amp = ampAt(along);
  float steep = smoothstep(-2.6, 0.0, b), fallen = smoothstep(1.0, 1.9, b);
  float low = amp * mix(1.0, 0.52, fallen);
  float faceLen = mix(${BREAK.faceSwell.toFixed(1)}, ${BREAK.faceSteep.toFixed(1)}, steep);
  float s, y;
  // white water tumbles
  float churn = smoothstep(0.8, 1.5, b) * min(amp, 1.0);
  if (part < 0.5) {                       // the back, from far behind up to the crest; it drags a carpet of foam once broken
    float len = mix(${BREAK.back.toFixed(1)}, 34.0, smoothstep(1.0, 3.0, b));
    s = -len * (1.0 - u) * (1.0 - u * 0.35);
    float v = clamp(-s / ${BREAK.back.toFixed(1)}, 0.0, 1.0);
    float c = cos(v * 1.5708);
    y = low * c * c + churn * mix(0.16 * lumps(vec2(s * 1.3 + uTime * 1.5, along * 1.1)) * smoothstep(0.45, 0.8, u), crestChurn(along), smoothstep(0.8, 1.0, u));
  } else if (part < 2.5) {                // the lip: thrown forwards from the crest, then the tumbling front of the white water
    float thrown = clamp(b * 1.08, 0.0, 1.0);
    float w = part < 1.5 ? u : 1.0 - u;
    float reach = 0.06 + 4.3 * pow(thrown, 0.85);
    float drop = pow(thrown, 1.5);
    s = reach * w;
    y = amp * (1.0 + 0.05 * thrown * sin(w * 3.14159)) - amp * drop * pow(w, 2.3);
    float wob = 0.12 * thrown * sin(along * 1.9 + 2.0 * sin(along * 0.7)) * w;
    s += wob; y += wob * 0.6;
    if (part > 1.5) { y -= (0.34 * (1.0 - w) + 0.05) * thrown; s -= 0.22 * thrown * (1.0 - w); }
    // the tumbling front, and past its foot a tongue of lace running ahead over the flat water
    float wf = min(w / 0.8, 1.0), tail = max(w - 0.8, 0.0) / 0.2;
    float bw = ${BREAK.bore.toFixed(1)} * wf + tail * (1.5 + 0.8 * sin(along * 0.9 + uTime * 0.5) * sin(along * 0.37));
    float by = low * pow(max(1.0 - wf * wf, 0.0), 0.6);
    float n = lumps(vec2(along * 1.25, w * 4.0 - uTime * 3.2)), n2 = lumps(vec2(along * 3.1 + 5.0, w * 8.0 - uTime * 5.0));
    bw += churn * (0.45 * n + 0.2 * n2) * smoothstep(0.0, 0.4, wf); by += churn * mix(crestChurn(along), 0.2 * n2 + 0.2 * n, smoothstep(0.0, 0.3, wf)) * (1.0 - wf) + 0.05 * wf;
    if (part > 1.5) { bw -= 0.25; by -= 0.2; }
    s = mix(s, bw, fallen); y = mix(y, by, fallen);
  } else {                                // the face, from under the lip down to the flat water in front
    float d = faceLen * u;
    float c = cos(u * 1.5708);
    float r = sqrt(u * u + 0.0169) - 0.13;
    y = amp * mix(c * c, pow(max(1.0 - r * 1.139, 0.0), 1.9), steep);
    float hollow = smoothstep(0.0, 0.6, b) * (1.0 - fallen);
    s = d - hollow * 1.05 * sin(3.14159 * clamp(y / max(amp, 0.01), 0.0, 1.0)) * smoothstep(0.0, 0.25, u);
    y = mix(y, y * 0.4, fallen);
  }
  return vec3(s, max(y, -0.4), along);
}
`;

/** The moving water of the break: three meshes that take turns as the waves come in, and the spray they throw. */
export class Breakers {
  readonly group = new THREE.Group();
  /** switched off when nobody is near enough to see it */
  private meshes: { mesh: THREE.Mesh; wave: THREE.Vector4 }[] = [];
  private spray: Spray;
  private w: Wave = { id: 0, age: 0, x: 0, peakZ: 0, height: 0, speed: 0 };

  constructor(private world: World, tex: Record<string, THREE.Texture>, uniforms: Record<string, THREE.IUniform>, glsl: { common: string; waves: string }) {
    const geo = profileGrid();
    const shared = {
      ...uniforms, tNormal: { value: tex.water_n }, tFoam: { value: tex.foam },
      uShallow: { value: new THREE.Color(0x35e0c8) }, uMid: { value: new THREE.Color(0x0e9fc0) }, uDeep: { value: new THREE.Color(0x05386e) },
    };
    for (let i = 0; i < ALIVE; i++) {
      const wave = new THREE.Vector4(0, 0, 0, 0);
      const mat = new THREE.ShaderMaterial({ uniforms: { ...shared, uWave: { value: wave } }, vertexShader: VERT(glsl), fragmentShader: FRAG(glsl), side: THREE.DoubleSide, transparent: true, depthWrite: true, fog: false });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false; mesh.renderOrder = 11;
      this.group.add(mesh);
      this.meshes.push({ mesh, wave });
    }
    this.spray = new Spray();
    this.group.add(this.spray.points);
  }

  update(dt: number, time: number, cam: THREE.Vector3, light: { sun: THREE.Color; ambient: THREE.Color; sunY: number }, viewHeight: number): void {
    const near = Math.hypot(Math.max(0, BREAK.minX - cam.x, cam.x - BREAK.maxX), Math.max(0, BREAK.minZ - cam.z, cam.z - BREAK.maxZ)) < 420;
    this.meshes.forEach(({ mesh, wave }, i) => {
      const w = waveAt(i, time, this.w);
      mesh.visible = near && w.height > 0.05;
      wave.set(w.x, w.peakZ, w.height, w.age);
      if (mesh.visible) this.emit(w, dt, time);
    });
    this.spray.points.visible = near;
    if (near) this.spray.update(dt, light, viewHeight);
  }

  /** Mist where the lip lands, and a veil blown back off the crest. */
  private emit(w: Wave, dt: number, time: number): void {
    const front = BREAK.peel * (w.age - BREAK.breakAt);
    if (front < 0 || w.height < 0.6) return;
    for (const side of [-1, 1]) {
      const n = dt * 46;
      for (let k = Math.floor(n + Math.random()); k > 0; k--) {
        const crest = Math.random() < 0.35;
        const a = front - (crest ? Math.random() * 7 : 8 + Math.random() * 10), along = side * a;
        if (a < 0 || a > BREAK.taper1 - 12) continue;
        const z = w.peakZ + along, cx = w.x + BREAK.bend * along * along, amp = w.height * (1 - sm(BREAK.taper0, BREAK.taper1, a));
        const s = crest ? 0.4 : 2.6 + Math.random() * 1.8, x = cx - s;
        const y = this.world.seaAt(x, z, time) + (crest ? amp : amp * 0.25);
        if (crest) this.spray.add(x, y, z, 1.5 + Math.random() * 2, 1.6 + Math.random() * 1.2, (Math.random() - 0.5) * 1.5, 0.35 + Math.random() * 0.4, 0.9);
        else this.spray.add(x, y, z, -w.speed * 0.7 + (Math.random() - 0.5) * 3, 1.8 + Math.random() * 3.4, (Math.random() - 0.5) * 3, 0.5 + Math.random() * 0.9, 1.3);
      }
    }
  }

  /** A burst of water: a board landing, a fall. */
  splash(x: number, y: number, z: number, size: number): void {
    for (let i = 0; i < 26 * size; i++) {
      const a = Math.random() * 6.283, r = (0.6 + Math.random() * 2.2) * size;
      this.spray.add(x + Math.cos(a) * 0.3, y, z + Math.sin(a) * 0.3, Math.cos(a) * r, 1.6 + Math.random() * 3.2 * size, Math.sin(a) * r, 0.16 + Math.random() * 0.4 * size, 0.8 + Math.random() * 0.5);
    }
  }

  /** The fan of water a hard turn throws off the tail. */
  fan(x: number, y: number, z: number, vx: number, vz: number, k: number): void {
    this.spray.add(x, y, z, vx + (Math.random() - 0.5) * 1.2, 1.2 + Math.random() * 2.4 * k, vz + (Math.random() - 0.5) * 1.2, 0.14 + Math.random() * 0.3 * k, 0.7);
  }
}

function profileGrid(): THREE.BufferGeometry {
  const half = BREAK.taper1 + 1, cols = 240, rows = [14, 22, 6, 11];
  const wave: number[] = [], pos: number[] = [], idx: number[] = [];
  let base = 0;
  rows.forEach((n, part) => {
    for (let r = 0; r < n; r++) for (let c = 0; c <= cols; c++) { wave.push(part, r / (n - 1)); pos.push(0, 0, -half + (2 * half * c) / cols); }
    for (let r = 0; r < n - 1; r++) for (let c = 0; c < cols; c++) {
      const a = base + r * (cols + 1) + c, d = a + cols + 1;
      idx.push(a, d, a + 1, a + 1, d, d + 1);
    }
    base += n * (cols + 1);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aWave', new THREE.Float32BufferAttribute(wave, 2));
  g.setIndex(idx);
  return g;
}

const VERT = (g: { common: string; waves: string }): string => /* glsl */ `
  ${g.common}
  ${g.waves}
  attribute vec2 aWave;
  ${BREAKER_GLSL}
  varying vec3 vWPos;
  varying vec3 vNrm;
  varying vec4 vInfo;        // broken, part, across, height share
  varying float vS;
  void main() {
    float along = position.z;
    vec3 p = waveSurface(aWave.x, aWave.y, along);
    // slopes by stepping inside the same part of the profile
    float du = aWave.y < 0.5 ? 0.06 : -0.06;
    vec3 pu = (waveSurface(aWave.x, aWave.y + du, along) - p) * sign(du);
    vec3 pz = waveSurface(aWave.x, aWave.y, along + 0.7) - p;
    vec3 n = cross(pz, pu);                      // in (forward, up, along) axes
    if (dot(n, n) < 1e-8) n = vec3(0.0, 1.0, 0.0);
    n = normalize(n);
    if (aWave.x > 1.5 && aWave.x < 2.5) n = -n;   // the underside of the lip runs the other way
    if (aWave.x < 0.5 || aWave.x > 2.5) n *= n.y < 0.0 ? -1.0 : 1.0;
    float amp = ampAt(along);
    vec3 wp = vec3(uWave.x + BEND * along * along - p.x, p.y, uWave.y + along);
    float ground = terrainHeight(wp.xz);
    float atten = clamp(-ground / 7.0, 0.05, 1.0) * texture2D(uAuxTex, clamp(mapUv(wp.xz), 0.0, 1.0)).g;
    vec3 gn;
    wp.y += gerstner(wp.xz, uTime, atten, gn).y + 0.03;
    vNrm = normalize(vec3(-n.x, n.y, n.z));
    vWPos = wp;
    vS = p.x;
    vInfo = vec4(brokenAt(along), aWave.x, aWave.y, amp > 0.01 ? p.y / amp : 0.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  }`;

const FRAG = (g: { common: string; waves: string }): string => /* glsl */ `
  ${g.common}
  uniform vec4 uWave;
  uniform sampler2D tNormal;
  uniform sampler2D tFoam;
  uniform vec3 uShallow;
  uniform vec3 uMid;
  uniform vec3 uDeep;
  varying vec3 vWPos;
  varying vec3 vNrm;
  varying vec4 vInfo;
  varying float vS;
  // rounded heads of foam with creases between them
  float billow(vec2 p) {
    float a = abs(texture2D(uNoiseTex, p * 0.045).r * 2.0 - 1.0), b = abs(texture2D(uNoiseTex, p * 0.13 + 0.37).r * 2.0 - 1.0), c = abs(texture2D(uNoiseTex, p * 0.36 + 0.71).r * 2.0 - 1.0);
    return clamp((a * 0.9 + b * 0.75 + c * 0.45) * 1.25, 0.0, 1.0);
  }
  void main() {
    vec3 toCam = uCamPos - vWPos;
    float dist = length(toCam);
    vec3 V = toCam / dist;
    float b = vInfo.x, part = vInfo.y, u = vInfo.z, h = clamp(vInfo.w, 0.0, 1.2);
    float along = vWPos.z - uWave.y, amp = uWave.z;
    bool back = part < 0.5, lipTop = part > 0.5 && part < 1.5, under = part > 1.5 && part < 2.5, face = part > 2.5;
    if ((b > 1.6 && (under || face)) || (b < 0.0 && (under || lipTop))) discard;      // buried in the white water, or not thrown yet
    float across = back ? vS : (face ? vS * 1.1 : 2.0 - vS);

    // water drawn up the face: ripples stretched along the way it flows
    vec2 fl = vec2(vWPos.z * 0.16, across * 0.05 - uTime * (face ? 0.22 : 0.05));
    vec3 n1 = texture2D(tNormal, fl).xyz * 2.0 - 1.0;
    vec3 n2 = texture2D(tNormal, vec2(vWPos.z * 0.42, across * 0.11 - uTime * 0.31)).xyz * 2.0 - 1.0;
    vec3 n3 = texture2D(tNormal, vWPos.xz * 0.13 + uTime * 0.012).xyz * 2.0 - 1.0;
    vec3 N = normalize(vNrm);
    if (part > 0.5 && dot(N, V) < 0.0) N = -N;
    N = normalize(N + vec3(n1.x * 0.34 + n2.x * 0.26, 0.0, n1.y * 0.34 + n2.y * 0.3) * (0.5 + 0.5 * (back ? smoothstep(-3.2, 0.0, vS) : 1.0)) / (1.0 + dist * 0.01) + vec3(n3.x, 0.0, n3.y) * 0.08);
    N = normalize(N + V * max(0.0, 0.04 - dot(N, V)));      // seen edge-on, a ripple must not face away

    vec3 lightCol = uSunColor * max(uSunDir.y, 0.0) * 0.32 + uAmbient * 0.42;
    float ground = terrainHeight(vWPos.xz);
    float depth = max(vWPos.y - ground, 0.0);
    float viewDepth = depth / max(0.25, abs(V.y));
    vec3 body = mix(uShallow, uMid, 1.0 - exp(-viewDepth * 0.2));
    body = mix(body, uDeep, 1.0 - exp(-viewDepth * 0.04));
    float front = back ? 0.2 + 0.8 * smoothstep(-3.2, 0.0, vS) : 1.0;      // the look of the face carries on a little way over the crest
    // the wall of the wave is thin towards the top: daylight comes through it green
    float thin = smoothstep(0.1, 1.0, h) * smoothstep(0.5, 2.0, amp) * smoothstep(-2.6, -0.4, b);
    vec3 glass = mix(vec3(0.01, 0.3, 0.36), vec3(0.1, 0.72, 0.58), thin * thin);
    body = mix(body, glass, 0.8 * front * thin);
    body *= lightCol;
    float through = pow(clamp(dot(V, -uSunDir) * 0.5 + 0.5, 0.0, 1.0), 2.0);
    body += vec3(0.16, 0.78, 0.6) * uSunColor * thin * (0.07 + 0.2 * through) * front;
    if (under) body *= 0.72;
    // in the shade under the lip
    if (face) body *= 1.0 - 0.45 * smoothstep(0.2, 0.9, b) * smoothstep(0.35, 0.95, h);
    // bands of light and dark drawn up the face
    float streak = texture2D(uNoiseTex, vec2(vWPos.z * 0.055, across * 0.012 - uTime * 0.03)).r;
    float fine = texture2D(uNoiseTex, vec2(vWPos.z * 0.21, across * 0.03 - uTime * 0.07)).r;
    body *= mix(1.0, 0.45 + 0.75 * streak + 0.45 * fine, (0.4 + 0.6 * thin) * front);

    float fres = 0.02 + 0.98 * pow(1.0 - clamp(dot(N, V), 0.2, 1.0), 5.0);      // rough water never quite becomes a mirror
    fres *= 0.7 + 0.6 * fine;
    vec3 R = reflect(-V, N); R.y = abs(R.y);
    vec3 refl = skyGradient(R);
    vec3 H = normalize(V + uSunDir);
    float nh = max(dot(N, H), 0.0);
    refl += uSunColor * (pow(nh, 320.0) * 7.0 + pow(nh, 50.0) * 0.3) * smoothstep(-0.02, 0.08, uSunDir.y);
    vec3 col = mix(body, refl, fres * mix(1.0, 0.75, front));

    // ---- foam
    vec2 q = vWPos.xz;
    float f1 = texture2D(tFoam, vec2(q.y * 0.11, across * 0.11 - uTime * 0.12)).r;
    float f2 = texture2D(tFoam, vec2(q.y * 0.31, across * 0.3 - uTime * 0.3)).r;
    float f3 = texture2D(tFoam, q * 0.09 + uTime * vec2(0.006, 0.004)).r;
    float fpat = f1 * 0.6 + f2 * 0.5;
    float broken = smoothstep(0.75, 1.35, b);
    float foam = 0.0;
    if (lipTop) {
      float w = u;
      foam = smoothstep(0.62, 1.0, w) * smoothstep(0.05, 0.4, b) * smoothstep(0.2, 0.7, fpat + w * 0.5);
      foam = max(foam, smoothstep(-0.35, 0.3, b) * smoothstep(0.5, 0.85, fpat + 0.12) * 0.75);
      foam = max(foam, broken);
    } else if (under) {
      foam = smoothstep(0.6, 1.0, 1.0 - u) * smoothstep(0.1, 0.5, b) * 0.8;
      foam = max(foam, broken);
    } else if (back) {
      float fresh = exp(vS * mix(0.5, 0.09, broken));
      foam = max(smoothstep(-0.5, 0.2, b) * smoothstep(-1.5, -0.1, vS) * smoothstep(0.35, 0.7, fpat + 0.1) * 0.8, broken * fresh * smoothstep(0.86 - fresh * 0.75, 1.1 - fresh * 0.5, f3 * 0.75 + f2 * 0.4 + 0.1));
    } else {
      // lace drawn up the face from the white water beside it, a line of froth at the foot under the lip
      foam = smoothstep(-0.7, 0.6, b) * smoothstep(0.62, 1.05, fpat) * 0.45;
      foam = max(foam, smoothstep(0.45, 1.0, b) * smoothstep(0.35, 0.0, h) * smoothstep(0.25, 0.6, fpat + 0.25));
      foam = max(foam, broken);
    }
    foam = clamp(foam, 0.0, 1.0);
    // white water has its own light: soft, brighter where it faces the sun, blue in the hollows
    vec2 fp = vec2(q.y, across * 1.15 - uTime * (back ? 0.0 : 1.5));
    float puff = billow(fp), px = billow(fp + vec2(0.16, 0.0)), py = billow(fp + vec2(0.0, 0.16));
    vec3 fn = normalize(vNrm + vec3((py - puff), 0.0, -(px - puff)) * 2.2 / (1.0 + dist * 0.02));
    float lam = clamp(dot(fn, uSunDir) * 0.6 + 0.4, 0.0, 1.0);
    vec3 foamCol = uSunColor * max(uSunDir.y, 0.0) * 0.36 * lam + uAmbient * 0.5 * (0.55 + 0.45 * clamp(fn.y, 0.0, 1.0)) * mix(vec3(0.5, 0.82, 0.9), vec3(1.0), smoothstep(0.05, 0.5, puff));
    foamCol *= 0.62 + 0.42 * smoothstep(0.0, 0.6, puff);
    col = mix(col, foamCol, foam * 0.95);

    if (uRain.w > 0.0) col += mix(vec3(0.01, 0.16, 0.75), vec3(0.12, 0.85, 1.25), foam) * (foam * (0.35 + 0.7 * smoothstep(0.4, 0.8, fpat)) + 0.12 * thin * front) * uRain.w;

    // ---- edges melt into the sea around them
    float alpha = 0.97;
    float lift = smoothstep(0.02, 0.3, h * max(amp, 0.0));
    if (back) alpha = max(lift * 0.95, foam * smoothstep(0.0, 0.22, u));
    if (face) alpha *= max(smoothstep(0.0, 0.16, h * amp), foam * (1.0 - smoothstep(0.93, 1.0, u)));
    alpha *= smoothstep(0.0, 0.5, amp * (1.0 - smoothstep(${BREAK.taper0.toFixed(1)}, ${BREAK.taper1.toFixed(1)}, abs(along))));
    if (lipTop || under) {           // the edge of the thrown lip tears into drops
      float tip = lipTop ? u : 1.0 - u;
      alpha *= mix(1.0, smoothstep(0.0, 0.3, fpat + f2 * 0.4 - (tip - 0.72) * 3.2), smoothstep(0.72, 0.8, tip) * (1.0 - smoothstep(0.9, 1.3, b)));
    }
    if (lipTop && b > 1.0) {         // the foot of the white water frays into lace
      float tail = smoothstep(0.74, 1.0, u);
      alpha *= mix(1.0, smoothstep(0.1 + tail * 0.6, 0.35 + tail * 0.6, fpat), smoothstep(1.0, 1.9, b) * smoothstep(0.0, 0.25, tail));
    }
    alpha *= smoothstep(0.0, 0.12, depth);
    if (alpha < 0.02) discard;
    col = applyMist(applyFog(col, dist), vWPos);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** Drops and mist: soft round points that fly, fall and fade. */
class Spray {
  readonly points: THREE.Points;
  private n = 520;
  private next = 0;
  private pos = new Float32Array(this.n * 3);
  private vel = new Float32Array(this.n * 3);
  private info = new Float32Array(this.n * 2);        // size, opacity
  private life = new Float32Array(this.n * 2);        // age, span
  private mat: THREE.ShaderMaterial;
  private geo = new THREE.BufferGeometry();

  constructor() {
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aInfo', new THREE.BufferAttribute(this.info, 2).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(1, 1, 1) }, uPx: { value: 700 } },
      transparent: true, depthWrite: false,
      vertexShader: `attribute vec2 aInfo; uniform float uPx; varying float vA;
        void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vA = aInfo.y * smoothstep(0.8, 4.5, -mv.z); gl_PointSize = aInfo.y <= 0.001 ? 0.0 : clamp(aInfo.x * uPx / max(0.3, -mv.z), 1.0, 220.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uColor; varying float vA;
        void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = (1.0 - smoothstep(0.1, 1.0, d)) * vA; if (a < 0.004) discard; gl_FragColor = vec4(uColor, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false; this.points.renderOrder = 13;
  }

  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, span: number): void {
    const i = this.next; this.next = (i + 1) % this.n;
    this.pos.set([x, y, z], i * 3); this.vel.set([vx, vy, vz], i * 3);
    this.info[i * 2] = size; this.life[i * 2] = 0; this.life[i * 2 + 1] = span;
  }

  update(dt: number, light: { sun: THREE.Color; ambient: THREE.Color; sunY: number }, viewHeight: number): void {
    const { pos, vel, info, life } = this;
    for (let i = 0; i < this.n; i++) {
      const span = life[i * 2 + 1];
      if (span <= 0) continue;
      const age = (life[i * 2] += dt);
      if (age >= span) { life[i * 2 + 1] = 0; info[i * 2 + 1] = 0; continue; }
      const size = info[i * 2], heavy = size < 0.3 ? 8 : 3.6, drag = Math.exp(-dt * (size < 0.3 ? 0.4 : 1.7));
      vel[i * 3] *= drag; vel[i * 3 + 2] *= drag; vel[i * 3 + 1] = vel[i * 3 + 1] * drag - heavy * dt;
      pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      if (size >= 0.3) info[i * 2] += dt * 0.9;
      const k = age / span;
      info[i * 2 + 1] = (size < 0.3 ? 0.75 : 0.3) * Math.min(1, k * 8) * (1 - k) ** 1.3;
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.aInfo.needsUpdate = true;
    this.mat.uniforms.uPx.value = viewHeight * 0.95;
    const c = this.mat.uniforms.uColor.value as THREE.Color, s = Math.max(light.sunY, 0) * 0.34;
    c.setRGB(light.sun.r * s + light.ambient.r * 0.6, light.sun.g * s + light.ambient.g * 0.6, light.sun.b * s + light.ambient.b * 0.6);
  }
}
