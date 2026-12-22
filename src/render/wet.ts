/**
 * Wet ground and wet things, all of it here: the materials only hook these pieces in. Everything follows `G.uRain`
 * (x: rain falling, y: how wet the island is, z: size of the puddles, w: light of the sea at night), which is 0 on a dry day.
 */

/**
 * `openAbove(p)`: 1 under the open sky, 0 under a roof (only known around the player;
 * further off everything counts as open). `rainRings(p)`: slope of the rings that drops draw on still water.
 */
export const WET_GLSL = /* glsl */ `
#ifndef ISLAND_WET
#define ISLAND_WET
uniform sampler2D uRoof;
uniform vec4 uRoofBox;
float gPool = 0.0; float gShine = 0.0; vec3 gGlow = vec3(0.0);
float openAbove(vec3 p) {
  vec2 uv = (p.xz - uRoofBox.xy) / max(uRoofBox.z, 1.0);
  if (uRoofBox.z < 1.0 || uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 1.0;
  // the wind carries drops in under an edge, and a beam alone keeps nothing dry
  // (nine heights, weighed by how near they are, so that the pixels of the map never show on the ground)
  vec2 at = uv * float(textureSize(uRoof, 0).x), c = floor(at), f = at - c;
  vec2 w[3]; w[0] = 0.5 * (1.0 - f) * (1.0 - f); w[1] = 0.5 + f * (1.0 - f); w[2] = 0.5 * f * f;
  float o = 0.0;
  for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) {
    vec4 h = texelFetch(uRoof, ivec2(c) + ivec2(i - 1, j - 1), 0);
    o += w[i].x * w[j].y * (1.0 - step(0.5, h.a) * smoothstep(0.12, 0.3, h.r + uRoofBox.w - p.y));
  }
  // towards the rim of the map its answer fades out, so that the rim never cuts a line across the ground
  vec2 rim = abs(uv - 0.5);
  return max(smoothstep(0.05, 0.65, o), smoothstep(0.42, 0.5, max(rim.x, rim.y)));
}
vec2 ringsAt(vec2 p, float t) {
  vec2 cell = floor(p), f = fract(p) - 0.5;
  float h = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453), age = fract(t + h), n = floor(t + h);
  vec2 o = (fract(sin(vec2(dot(cell, vec2(269.5, 183.3)) + n * 7.7, dot(cell, vec2(113.5, 271.9)) + n * 3.1)) * 43758.5453) - 0.5) * 0.5;
  vec2 q = f - o; float r = length(q), w = r - age * 0.36;
  return q / max(r, 0.01) * sin(w * 62.0) * smoothstep(0.075, 0.0, abs(w)) * (1.0 - age) * (1.0 - age);
}
vec2 rainRings(vec2 p, float t) { return ringsAt(p * 2.6, t * 1.7) + ringsAt(p * 3.7 + 11.3, t * 2.1 + 0.4) + ringsAt(p * 5.3 + 4.7, t * 2.4 + 0.7) * 0.7; }
#endif
`;


/** Terrain, after the colour, the normal and the roughness of the ground are known. */
export const WET_GROUND = /* glsl */ `
if (uRain.y > 0.0 && y > 0.05) {
  // rain: what drinks water turns dark, stone and leaves only shine, and the hollows of paths and flat ground fill up
  float open = openAbove(vWPos) * (1.0 - gWet);
  float wet = uRain.y * open, drinks = clamp(wSandAll * 0.9 + wDirt + wLitter * 0.7 + rockB * 0.62 + pebB * 0.6 + wGrass * 0.3, 0.0, 1.0);
  // it dries in patches
  wet *= smoothstep(0.0, 0.35, wet * 1.35 - macro2.g * 0.35);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.56, 0.565, 0.6), drinks * wet);
  gRough = mix(gRough, 0.5, wet * 0.75);
  float hollow = macro2.r * 0.62 + fine.b * 0.2 + macro.g * 0.18 - nb.x * nb.y * 0.2;
  float holds = clamp(wDirt * 1.25 + wPebble * 0.8 + wLitter * 0.45 + wGrass * 0.25 + wSandAll * 0.35, 0.0, 1.0) * smoothstep(0.975, 0.995, wn.y);
  gPool = smoothstep(0.0, 0.045, hollow - mix(0.86, 0.56, uRain.z * holds)) * step(0.001, uRain.z) * open * smoothstep(0.02, 0.2, holds);
  gPool *= 1.0 - smoothstep(60.0, 110.0, camDist);
  diffuseColor.rgb *= 1.0 - 0.5 * gPool;
  gTerrainN *= 1.0 - gPool;
  if (gPool > 0.0 && uRain.x > 0.02 && camDist < 26.0) { vec2 rr = rainRings(vWPos.xz, uTime) * smoothstep(26.0, 12.0, camDist) * min(uRain.x * 1.6, 1.0) * gPool; gTerrainN += vec3(rr.x, 0.0, rr.y) * 0.22; }
  gRough = mix(gRough, 0.07, gPool);
  gShine = max(gPool, wet * (0.3 + 0.25 * drinks));
}
// the last of a wave leaves sparks behind in the sand on a glowing night
gGlow = vec3(0.0);
if (uRain.w > 0.0 && y < 0.95) {
  float edge = smoothstep(waterline + 0.42, waterline + 0.02, y) * smoothstep(waterline - 0.7, waterline - 0.05, y);
  vec2 sp = vWPos.xz * 9.0, sc = floor(sp);
  vec3 sh = fract(sin(vec3(dot(sc, vec2(127.1, 311.7)), dot(sc, vec2(269.5, 183.3)), dot(sc, vec2(419.2, 371.9)))) * 43758.5453);
  float spark = smoothstep(0.2, 0.0, length(fract(sp) - 0.25 - 0.5 * sh.xy)) * step(0.72, sh.z) * (0.5 + 0.5 * sin(uTime * (1.0 + 2.0 * sh.x) + sh.y * 40.0)) * smoothstep(34.0, 9.0, camDist);
  gGlow = vec3(0.03, 0.5, 1.0) * edge * (0.07 * (0.5 + macro.g) + spark * 1.5) * uRain.w;
}
`;

/** Terrain, before the light is written out. */
export const WET_GROUND_LIGHT = /* glsl */ `
if (gShine > 0.0) {      // wet ground mirrors the sky at a low angle, a puddle clearly so
  vec3 wV = normalize(uCamPos - vWPos), wN2 = normalize(mix(normalize(vWNormal), vec3(0.0, 1.0, 0.0), gPool) + gTerrainN * 0.6);
  float fr = 0.03 + 0.97 * pow(1.0 - clamp(dot(wN2, wV), 0.0, 1.0), 5.0);
  vec3 rf = reflect(-wV, wN2); rf.y = abs(rf.y);
  outgoingLight += skyGradient(rf) * fr * gShine * mix(0.35, 0.95, gPool) * (1.0 - 0.6 * texture2D(uAuxTex, mapUv(vWPos.xz)).b);
}
outgoingLight += gGlow;
`;

/**
 * Props and plants (render/materials.ts): wood, cloth, plaster and stone drink the rain and turn darker, leaves only shine.
 * What is under a roof stays dry, unless `open` says that it always stands outside.
 */
export function wetProp(fs: string, kind: string, foliage: boolean, open: boolean): string {
  const drinks = { bark: 0.4, rock: 0.42, 'tex-rock': 0.42, 'tri-thatch': 0.42, 'tri-wood': 0.44, 'tri-planks': 0.44, 'tri-bamboo': 0.3, 'tri-plaster': 0.24, 'tri-gravel': 0.4, solid: 0.24, 'tex-solid': 0.28 }[kind] ?? 0.12;
  return fs.replace('varying vec3 vWPos2;', `varying vec3 vWPos2; uniform vec4 uRain; uniform vec3 uSkyHorizon; uniform vec3 uSkyZenith;\n${WET_GLSL}\nfloat gDamp = 0.0;`)
    .replace('#include <lights_physical_fragment>', /* glsl */ `
      if (uRain.y > 0.0) {
        float up = clamp(normalize(vWNrm2).y, 0.0, 1.0);
        gDamp = uRain.y * ${open ? '1.0' : 'openAbove(vWPos2)'} * step(0.0, vWPos2.y);
        diffuseColor.rgb *= 1.0 - ${drinks.toFixed(2)} * gDamp * (0.45 + 0.55 * up);
        roughnessFactor = mix(roughnessFactor, ${foliage ? '0.34' : '0.36'}, gDamp * (0.35 + 0.5 * up));
        gDamp *= up;
      }
      #include <lights_physical_fragment>`)
    .replace('#include <opaque_fragment>', /* glsl */ `
      if (gDamp > 0.0) {      // a film of water shows a little of the sky
        vec3 wV = normalize(uCamPos - vWPos2);
        float fr = 0.03 + 0.97 * pow(1.0 - clamp(dot(normalize(vWNrm2), wV), 0.0, 1.0), 4.0);
        outgoingLight += mix(uSkyHorizon, uSkyZenith, 0.5) * fr * gDamp * ${foliage ? '0.1' : '0.4'};
      }
      #include <opaque_fragment>`);
}
