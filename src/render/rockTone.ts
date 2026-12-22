/**
 * The colour of the island's living rock, for every shader that shows it: the mountain (world/Terrain.ts), the boulders
 * lying on it (render/materials.ts) and the rims of the cave mouths (cave/Cave.ts). Two photographs of stone are used,
 * a brown one low down and a grey one high up; both are brought to one scale of colours, so no border shows between them.
 */
export const ROCK_TONE = /* glsl */ `
  // mean brightness of the rock layers of the terrain (linear, measured on the files)
  const float CLIFF_LUM = 0.151, SUMMIT_LUM = 0.273, CRAG_LUM = 0.209;
  // c: the photograph; peak: 0 low down, 1 towards the summit (the grey one is used above 0.5); drift: slow noise
  vec3 rockTone(vec3 c, float peak, float drift) {
    float grain = dot(c, vec3(0.3, 0.55, 0.15));
    vec3 stone = mix(vec3(0.18, 0.138, 0.1), vec3(0.225, 0.215, 0.2), smoothstep(0.1, 0.9, peak + (drift - 0.5) * 0.7));
    return stone * grain / (peak > 0.5 ? SUMMIT_LUM : CLIFF_LUM) * mix(vec3(1.0), c / max(grain, 0.02), 0.3);
  }`;
/** The grey stone was photographed paler than the one the cave and the temple were painted with: this brings it back. */
export const OLD_SUMMIT = 'vec3(0.74, 0.62, 0.455)';
