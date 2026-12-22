// Gerstner wave set shared by the ocean shader (GLSL) and gameplay (TS). Keep both in sync.
// [dirX, dirZ, wavelength, amplitude]
export const WAVES: [number, number, number, number][] = [
  [-0.98, 0.18, 64, 0.5],
  [-0.78, 0.62, 37, 0.28],
  [0.16, -0.99, 46, 0.26],
  [-0.62, -0.78, 19, 0.12],
  [0.42, -0.91, 9.5, 0.055],
  [-0.92, 0.38, 5.7, 0.03],
];
const G = 9.81;
export const SWASH_AMP = 0.07;
/** Height of the swell, 1 on an ordinary day. The weather changes it slowly; the shader and the game read this one object. */
export const SWELL = { value: 1 };

/** Sea surface height (y) at world x,z. atten = local wave strength 0..1. */
export function seaHeight(x: number, z: number, t: number, atten: number): number {
  let y = SWASH_AMP * Math.sin(t * 0.55 + x * 0.021 + z * 0.017);
  for (const [dx, dz, len, amp] of WAVES) {
    const k = (2 * Math.PI) / len, w = Math.sqrt(G * k);
    y += amp * SWELL.value * atten * Math.sin(k * (dx * x + dz * z) - w * t);
  }
  return y;
}

export const WAVES_GLSL = /* glsl */ `
uniform float uSwell;
#define WAVE_COUNT ${WAVES.length}
const vec4 WAVES[WAVE_COUNT] = vec4[WAVE_COUNT](${WAVES.map((w) => `vec4(${w.map((v) => v.toFixed(4)).join(', ')})`).join(', ')});
// returns displaced offset (xyz) and accumulates the analytic normal
vec3 gerstner(vec2 p, float t, float atten, out vec3 nrm) {
  vec3 d = vec3(0.0);
  vec2 slope = vec2(0.0);
  for (int i = 0; i < WAVE_COUNT; i++) {
    vec4 w = WAVES[i];
    float k = 6.28318 / w.z;
    float om = sqrt(9.81 * k);
    float ph = k * dot(w.xy, p) - om * t;
    float a = w.w * atten * uSwell;
    float s = sin(ph), c = cos(ph);
    d.y += a * s;
    d.xz -= w.xy * a * c * 0.55;      // horizontal bunching → sharper crests
    slope += w.xy * (a * k * c);
  }
  float sw = ${SWASH_AMP.toFixed(3)} * sin(t * 0.55 + p.x * 0.021 + p.y * 0.017);
  d.y += sw;
  nrm = normalize(vec3(-slope.x, 1.0, -slope.y));
  return d;
}
`;
