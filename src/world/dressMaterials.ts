import * as THREE from 'three';
import type { PropPart } from '../core/Assets';
import { makeDepthMaterial, makePropMaterial, type FoliageOpts } from '../render/materials';
import { mistOnly } from '../render/mist';
import { sharedLayers } from '../sea/stone';

const TRI_SCALE: Record<string, number> = { 'tri-thatch': 0.62, 'tri-bamboo': 0.8, 'tri-planks': 0.66, 'tri-wood': 1.05, 'tri-plaster': 0.45, 'tri-stone': 0.5 };

export interface DressMaterial {
  mat: THREE.Material;
  depth: THREE.MeshDepthMaterial | null;
  /** casts a shadow */
  shadow: boolean;
  /** multiplied by the placement's tint colour */
  tinted: boolean;
}

/** Lamps and flames: unlit, brightened at night so the bloom picks them up. */
export const glowLevel = { value: 1 };

/**
 * Materials for the set pieces of tools/blender/scenery_*.py and the scans of the `dressing` pack.
 * The part key picks the look:
 *   leaf               twig cards of a plant, cut out of the picture in `leaves`
 *   solid, paint       baked vertex colours (paint also takes the placement's tint)
 *   canvas, cloth      double-sided cloth that moves in the wind (cloth takes the tint)
 *   net, net-sq        a sheet drawn as a mesh of cords, uv counts the cells (diamond or square)
 *   glow               unlit lamp or flame
 *   art                a picture from textures/art.webp (tools/textures/make_trade_art.py)
 *   leaf-bloom         the same, cut out of the flowering twigs of blossom.webp
 *   rock-lime          pale fluted limestone
 *   rock-live          the living rock of the mountain, bedded in the ground it stands on (tools/blender/stonework.py); -trod: stepped on, with little moss; -ash: grey and even, for what was hewn; -basalt: columns of dark lava (BasaltCoast.ts); -wet: a cliff behind falling water (seafall/)
 *   rock, tri-*        tiling rock or photographed timber (tri-wood: grain along every piece) / planks / bamboo / thatch / plaster
 * The suffix -whole keeps a tri- part closed where it hides the player (a stone one is photographed beside).
 * A key may carry a suffix after a second dash (solid-b, tri-planks-b) to keep parts apart; the suffix -cut (solid-cut,
 * paint-cut) makes walls and roofs open a see-through hole wherever they hide the player from the camera.
 */
/** `leaves`: the picture on the twig cards of a plant (the ordinary leaves when left out). */
export function dressMaterial(part: PropPart, tex: Record<string, THREE.Texture>, leaves = tex.leaves): DressMaterial {
  const key = part.key;
  if (part.src) {
    const o: FoliageOpts = { kind: `tex-${part.kind}` as FoliageOpts['kind'], src: part.src, windAmp: 0, tint: part.kind === 'leaf' ? 0xffffff : undefined };
    const mat = makePropMaterial(o);
    if (part.kind !== 'rock') mat.side = THREE.DoubleSide;
    return { mat, depth: makeDepthMaterial(o), shadow: true, tinted: false };
  }
  if (key.startsWith('tri-')) {
    const kind = key.split('-').slice(0, 2).join('-');
    const name = kind.slice(4);
    const o: FoliageOpts = { kind: kind as FoliageOpts['kind'], windAmp: 0, barkTex: tex[`${name}_c`], barkNormal: tex[`${name}_n`], barkScale: TRI_SCALE[kind] ?? 0.7, cutaway: key.endsWith('-whole') ? false : undefined };
    return { mat: makePropMaterial(o), depth: makeDepthMaterial(o), shadow: true, tinted: false };
  }
  const kind = key.split('-')[0];
  if (kind === 'glow') {
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: true });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uGlow = glowLevel;
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uGlow;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= uGlow;');
    };
    return { mat: mistOnly(mat, 'glow', 0.12), depth: null, shadow: false, tinted: false };
  }
  if (kind === 'art') {
    const o: FoliageOpts = { kind: 'tex-solid', windAmp: 0, cutaway: true, tint: 0xffffff, src: new THREE.MeshStandardMaterial({ map: tex.art }) };
    const mat = makePropMaterial(o) as THREE.MeshStandardMaterial;
    mat.roughness = 0.42;
    return { mat, depth: makeDepthMaterial(o), shadow: true, tinted: false };
  }
  if (kind === 'net') return { mat: netMaterial(key !== 'net-sq'), depth: null, shadow: false, tinted: false };
  if (kind === 'canvas' || kind === 'cloth') {
    const o: FoliageOpts = { kind: 'frond', cloth: true, windAmp: 0.7 };
    return { mat: makePropMaterial(o), depth: makeDepthMaterial(o), shadow: true, tinted: kind === 'cloth' };
  }
  if (kind === 'bark' || kind === 'frond') {      // plants and logs, as the vegetation draws them
    const palm = key === 'bark-palm';
    const o: FoliageOpts = kind === 'frond' ? { kind, windAmp: 0.6 } : key === 'bark-plain' ? { kind, windAmp: 0.6 }
      : { kind, windAmp: 0, barkTex: tex[palm ? 'bark_palm_c' : 'bark_jungle_c'], barkNormal: tex[palm ? 'bark_palm_n' : 'bark_jungle_n'], barkScale: palm ? 0.75 : 1.1 };
    return { mat: makePropMaterial(o), depth: makeDepthMaterial(o), shadow: true, tinted: false };
  }
  if (kind === 'leaf') {
    const o: FoliageOpts = { kind, windAmp: 0.8, map: leaves };
    return { mat: makePropMaterial(o), depth: makeDepthMaterial(o), shadow: true, tinted: false };
  }
  if (kind === 'rock') {
    const o: FoliageOpts = { kind: 'rock', windAmp: 0, rockTex: tex.rock, rockNormal: tex.rock_n, lime: key === 'rock-lime', live: key === 'rock-live' ? { ...sharedLayers, skirt: 0.3 } : key === 'rock-live-trod' ? { ...sharedLayers, skirt: 0.05, moss: 0.25 } : key === 'rock-live-ash' ? { ...sharedLayers, skirt: 0.3, ash: true } : key === 'rock-live-basalt' ? { ...sharedLayers, skirt: 0.3, moss: 0.55, basalt: true } : key === 'rock-live-wet' ? { ...sharedLayers, skirt: 0.42, moss: 0.9, wet: true } : undefined };
    return { mat: makePropMaterial(o), depth: makeDepthMaterial(o), shadow: true, tinted: false };
  }
  const o: FoliageOpts = { kind: 'solid', windAmp: 0, cutaway: key.endsWith('-cut'), surface: tex.plaster_n };
  const mat = makePropMaterial(o) as THREE.MeshStandardMaterial;
  if (kind === 'paint') mat.roughness = 0.78;
  if (key.endsWith('-gloss')) mat.roughness = 0.34;                         // lacquer
  if (key.endsWith('-shade')) mat.colorWrite = mat.depthWrite = false;      // a plain shape that throws the shadow of a finely made thing
  return { mat, depth: makeDepthMaterial(o), shadow: true, tinted: kind === 'paint' };
}

/** Knotted net: only the cords of a diamond (or square) mesh are drawn, and they never get thinner than a pixel. */
function netMaterial(diamond: boolean): THREE.Material {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, metalness: 0 });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vNetUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvNetUv = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vNetUv;')
      .replace('#include <clipping_planes_fragment>', /* glsl */ `#include <clipping_planes_fragment>
        {
          vec2 q = ${diamond ? 'vec2(vNetUv.x + vNetUv.y, vNetUv.x - vNetUv.y) * 0.7071' : 'vNetUv'};
          vec2 f = abs(fract(q) - 0.5);
          vec2 fw = fwidth(q);
          if (max(fw.x, fw.y) > 0.45) {
            // too far to draw single cords: keep about a third of the pixels instead of turning into a solid sheet
            if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > 0.3) discard;
          } else {
            vec2 w = max(vec2(0.07), fw * 0.85);
            if (f.x < 0.5 - w.x && f.y < 0.5 - w.y) discard;
          }
        }`);
  };
  mat.customProgramCacheKey = () => `net-${diamond}`;
  return mat;
}
