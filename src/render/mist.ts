import * as THREE from 'three';

/**
 * Low mist: air that is thick near the sea and in the valleys and thins out with height, so that the summit looks down
 * on a white sea. It is worked out in the same few lines for every material: three.js's own fog chunks are extended
 * here once, before any shader is built, and the island's own shaders call `applyMist` (see globals.ts).
 *
 * x: thickness at the base (per metre, 0 = no mist), y: height of the base, z: how fast it thins upwards (per metre),
 * w: a slow clock that lets the banks drift.
 */
export const MIST = new Float32Array([0, 2, 1 / 32, 0]);
/** Its colour (linear), and w: how much of it glows towards the sun. */
export const MIST_COLOR = new Float32Array([0.7, 0.75, 0.8, 0]);
/** Where the light comes from, and w: 1 when a sun ray in the mist is worth drawing. */
export const MIST_SUN = new Float32Array([0, 1, 0, 0]);

/**
 * `mistOver(eye, v)`: how much of what lies at `eye + v` is hidden. `misty(col, eye, v)`: the colour with the mist in front.
 * `mistySky(col, eye, dir)`: the same for the sky behind everything.
 */
export const MIST_GLSL = /* glsl */ `
#ifndef ISLAND_MIST
#define ISLAND_MIST
uniform vec4 uMist;
uniform vec4 uMistColor;
uniform vec4 uMistSun;
float mistOver(vec3 eye, vec3 v) {
  float d = length(v), k = uMist.z;
  float t = clamp(k * v.y, -40.0, 40.0);
  // thickness along the way: the integral of an exponential, from the eye to the point
  float lean = abs(t) > 0.001 ? (1.0 - exp(-t)) / t : 1.0;
  // the banks are thicker here and thinner there. A long way through them evens that out: without the fading the waves of
  // this pattern would be drawn all the way to the horizon, as rings of dots on the sky
  vec2 p = eye.xz + v.xz;
  float bank = 0.72 + (0.28 * sin(p.x * 0.013 + uMist.w) * sin(p.y * 0.016 - uMist.w * 0.7) + 0.16 * sin(p.x * 0.041 - uMist.w * 1.6 + p.y * 0.033)) / (1.0 + d * d / 78400.0);
  return 1.0 - exp(-min(uMist.x * bank * exp(-clamp(k * (eye.y - uMist.y), -1.0, 40.0)) * lean * d, 40.0));
}
vec3 mistTint(vec3 v) {
  float s = max(dot(v, uMistSun.xyz) / max(length(v), 0.001), 0.0);
  return uMistColor.rgb * (1.0 + uMistColor.w * (s * s * 0.5 + pow(s, 16.0) * 1.2));
}
vec3 misty(vec3 col, vec3 eye, vec3 v) { return mix(col, mistTint(v), mistOver(eye, v)); }
// (haze lies above the mist proper as well, or the clouds would stand sharp over a beach that is grey; the light comes in from above)
vec3 mistySky(vec3 col, vec3 eye, vec3 dir) { return mix(col, mistTint(dir) * (1.0 + 0.45 * max(dir.y, 0.0)), 1.0 - pow(1.0 - mistOver(eye, dir * 5000.0), 1.7)); }
#endif
`;

const chunk = THREE.ShaderChunk as Record<string, string>;
const swap = (name: string, from: string, to: string) => {
  if (!chunk[name].includes(from)) { console.warn('[mist] three.js changed its fog:', name); return; }
  chunk[name] = chunk[name].replace(from, to);
};
swap('fog_pars_vertex', 'varying float vFogDepth;', 'varying vec3 vFogView;');
swap('fog_vertex', 'vFogDepth = - mvPosition.z;', 'vFogView = mvPosition.xyz;');
swap('fog_pars_fragment', 'varying float vFogDepth;', `varying vec3 vFogView;\n#define vFogDepth ( - vFogView.z )\n${MIST_GLSL}`);
// (the view matrix only turns and shifts, so its transpose turns back)
swap('fog_fragment', 'gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );', `gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
	if ( uMist.x > 0.0 ) gl_FragColor.rgb = misty( gl_FragColor.rgb, cameraPosition, vFogView * mat3( viewMatrix ) );`);
// Every built-in material copies its uniforms from here. Typed arrays are handed on as they are, so all materials share these three.
for (const lib of Object.values(THREE.ShaderLib) as { uniforms: Record<string, THREE.IUniform> }[]) {
  if (lib.uniforms.fogColor) Object.assign(lib.uniforms, { uMist: { value: MIST }, uMistColor: { value: MIST_COLOR }, uMistSun: { value: MIST_SUN } });
}

/**
 * For a material without fog, such as a lamp that has to shine far through the night: on a misty morning the mist lies in
 * front of it all the same. `through` 0..1: how much of it still comes through where everything else is gone.
 */
export function mistOnly<T extends THREE.Material & { fog: boolean }>(mat: T, name: string, through = 0): T {
  const before = mat.onBeforeCompile;
  mat.fog = true;
  mat.onBeforeCompile = (shader, renderer) => {
    before.call(mat, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', `if ( uMist.x > 0.0 ) gl_FragColor.rgb = mix( misty( gl_FragColor.rgb, cameraPosition, vFogView * mat3( viewMatrix ) ), gl_FragColor.rgb, ${through.toFixed(2)} );`);
  };
  mat.customProgramCacheKey = () => `mist-only-${name}`;
  return mat;
}
