import * as THREE from 'three';
import { lampLit } from './lamps';
import { ROCK_TONE } from './rockTone';
import { G, pickUniforms } from './globals';
import { wetProp } from './wet';

const WIND_UNIFORMS = () => pickUniforms('uTime', 'uWind', 'uCamPos', 'uSunDir', 'uSunColor', 'uAmbient', 'uNoiseTex', 'uClose', 'uRain', 'uRoof', 'uRoofBox', 'uSkyZenith', 'uSkyHorizon');

const WIND_PARS = /* glsl */ `
attribute vec2 uv1;
uniform float uTime;
uniform vec3 uWind;
uniform vec3 uCamPos;
uniform float uFadeFar;
uniform float uWindAmp;
varying float vFade;
#if defined(USE_BATCHING)
  #define OBJ_MATRIX batchingMatrix
#elif defined(USE_INSTANCING)
  #define OBJ_MATRIX instanceMatrix
#else
  #define OBJ_MATRIX mat4(1.0)
#endif
`;

// World-space sway applied in instance-local space (instances only rotate about Y and scale uniformly).
const WIND_VERTEX = /* glsl */ `
{
  mat4 im = OBJ_MATRIX;
  vec3 origin = (modelMatrix * im * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec3 wpos = (modelMatrix * im * vec4(transformed, 1.0)).xyz;
  float w = uv1.x * uWindAmp;
  float ph = uv1.y * 6.2831 + origin.x * 0.31 + origin.z * 0.23;
  float gust = 0.5 + 0.5 * sin(uTime * 0.6 + origin.x * 0.035 + origin.z * 0.027) ;
  gust *= 0.6 + 0.4 * sin(uTime * 0.23 + origin.z * 0.011);
  float sway = sin(uTime * 1.4 + ph) * 0.55 + sin(uTime * 2.7 + ph * 1.7) * 0.25 + gust * 0.9;
  vec3 disp = vec3(uWind.x, 0.0, uWind.z) * sway * w * uWind.y;
  disp.y += sin(uTime * 4.3 + ph * 2.3 + wpos.y * 1.7) * 0.05 * w * uWind.y;
  disp.xz += vec2(sin(uTime * 5.1 + wpos.y * 2.1 + ph), cos(uTime * 4.4 + wpos.x * 1.9 + ph)) * 0.022 * w * uWind.y;
  mat3 rm = mat3(im);
  transformed += (disp * rm) / dot(rm[0], rm[0]);
  vFade = 1.0;
  if (uFadeFar > 0.0) {
    float d = distance(origin, uCamPos);
    vFade = 1.0 - smoothstep(uFadeFar * 0.72, uFadeFar, d);
    transformed *= vFade;
  }
}
`;

export interface FoliageOpts {
  kind: 'leaf' | 'frond' | 'bark' | 'solid' | 'rock' | 'dark' | 'tex-rock' | 'tex-leaf' | 'tex-solid' | 'tri-thatch' | 'tri-bamboo' | 'tri-planks' | 'tri-wood' | 'tri-plaster' | 'tri-stone';
  /** textured source material (scanned assets) */
  src?: THREE.MeshStandardMaterial;
  /** colour multiplier used to sit scans into the island palette */
  tint?: THREE.ColorRepresentation;
  map?: THREE.Texture;
  fadeFar?: number;
  /** the same distance as a uniform shared with whoever changes it (the draw distance setting) */
  fade?: THREE.IUniform<number>;
  windAmp?: number;
  rockTex?: THREE.Texture;
  /** tiling bark albedo / normal (+roughness in blue) for kind 'bark', mapped from two sides */
  barkTex?: THREE.Texture;
  /** `solid`: a normal map of rough plaster that gives plain coloured parts a surface, with a little wear in the colour */
  surface?: THREE.Texture;
  barkNormal?: THREE.Texture;
  barkScale?: number;
  rockNormal?: THREE.Texture;
  /** `rock`: pale limestone, the picture turned on its side so that its layers run down the walls as flutes and stains */
  lime?: boolean;
  /** `rock`: the living rock of the mountain, for crags that are models (the islands off the bay): the terrain's layers of photographs */
  crag?: { color: THREE.IUniform; normal: THREE.IUniform };
  /** `rock`: loose rocks and natural stones that lie on the island (tools/blender/stonework.py), in the living rock of the mountain and bedded in the ground they lie on */
  live?: { color: THREE.IUniform; normal: THREE.IUniform; /** how far up the ground creeps, in metres */ skirt: number; /** 0: trodden clean of moss */ moss?: number; /** too small for the cracks of whole cliffs */ small?: boolean; /** volcanic ash, soft to hew: greyer and more even */ ash?: boolean };
  /** roofs and walls: dither a hole open wherever they hide the player from the camera (default for the tri- kinds) */
  cutaway?: boolean;
  /** leaves: no two plants have the same green, from yellowish to bluish (not for blossom, whose colours are its own); bark: moss at the foot */
  greens?: boolean;
  /** plants: the same, but only as wide as the player, and from head to foot */
  seeThrough?: boolean;
}

/** Photographed rock laid on from three sides: colour, relief (as an offset of the world normal) and height. */
const ROCK_SIDES = /* glsl */ `
  void side(vec2 uv, float layer, float w, inout vec3 c, inout vec2 n, inout float h) {
    vec3 t = texture(tLayN, vec3(uv, layer)).rgb; c += texture(tLayC, vec3(uv, layer)).rgb * w; n = (t.xy * 2.0 - 1.0) * w; h += t.z * w;
  }
  void sides(vec3 q, vec3 w, float layer, out vec3 c, out vec3 wn, out float h) {
    vec2 a, b, d; c = vec3(0.0); h = 0.0;
    side(q.zy, layer, w.x, c, a, h); side(q.xz, layer, w.y, c, b, h); side(q.xy, layer, w.z, c, d, h);
    wn = vec3(b.x + d.x, a.y + d.y, a.x + b.y);
  }`;

const NO_FLIP = THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', '');

/** Standard material with wind sway, distance fade and foliage translucency. */
export function makePropMaterial(o: FoliageOpts): THREE.Material {
  if (o.kind === 'dark') return new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide });
  const textured = o.kind.startsWith('tex-');
  const foliage = o.kind === 'leaf' || o.kind === 'frond' || o.kind === 'tex-leaf';
  const mat = textured
    ? new THREE.MeshStandardMaterial({
      metalness: 0, roughness: o.src?.roughnessMap ? 1 : o.kind === 'tex-leaf' ? 0.62 : 0.85,
      // scans are photographed in flat light and come out dark next to the painted palette: lift the foliage
      color: o.tint !== undefined ? new THREE.Color(o.tint) : o.kind === 'tex-leaf' ? new THREE.Color(2.1, 2.2, 1.65) : new THREE.Color(1.25, 1.22, 1.18),
      map: o.src?.map ?? null, normalMap: o.src?.normalMap ?? null, roughnessMap: o.src?.roughnessMap ?? null,
      aoMap: o.src?.aoMap ?? null, aoMapIntensity: 0.8,
      side: foliage ? THREE.DoubleSide : THREE.FrontSide,
      alphaTest: o.kind === 'tex-leaf' ? 0.4 : 0,
    })
    : new THREE.MeshStandardMaterial({
      vertexColors: true, metalness: 0,
      roughness: o.kind === 'leaf' ? 0.88 : o.kind === 'frond' ? 0.62 : 0.92,
      side: foliage ? THREE.DoubleSide : THREE.FrontSide,
      map: o.kind === 'leaf' ? o.map ?? null : null,
      alphaTest: o.kind === 'leaf' ? 0.42 : 0,
    });
  if (textured && o.src?.normalScale) mat.normalScale.copy(o.src.normalScale);
  const uniforms: Record<string, THREE.IUniform> = {
    ...WIND_UNIFORMS(), uFadeFar: o.fade ?? { value: o.fadeFar ?? 0 }, uWindAmp: { value: o.windAmp ?? 1 },
    tRock: { value: o.rockTex ?? null }, tRockN: { value: o.rockNormal ?? null },
    tBark: { value: o.barkTex ?? null }, tBarkN: { value: o.barkNormal ?? o.surface ?? null }, uBarkScale: { value: o.barkScale ?? 0.5 },
  };
  const live = o.kind === 'rock' ? o.live : undefined;
  const plant = !!o.seeThrough, cutaway = plant || (o.cutaway ?? o.kind.startsWith('tri-'));
  if (cutaway) Object.assign(uniforms, pickUniforms('uFocus'));
  if (o.kind === 'tri-stone') Object.assign(uniforms, pickUniforms('uAuxTex', 'uWorldSize'));
  if (live) Object.assign(uniforms, pickUniforms('uHeightTex', 'uSplatTex', 'uAuxTex', 'uWorldSize', 'uHeightN'), { tLayC: live.color, tLayN: live.normal, uSkirt: { value: live.skirt }, uMoss: { value: live.moss ?? 1 } });
  if (o.crag) Object.assign(uniforms, { tLayC: o.crag.color, tLayN: o.crag.normal });
  const cutLeaves = o.kind === 'leaf' || o.kind === 'tex-leaf';
  if (cutLeaves) mat.alphaToCoverage = true;       // with multisampling the edge of a leaf is a line, not a staircase
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${WIND_PARS}\nvarying vec3 vWPos2;\nvarying vec3 vWNrm2;\nvarying vec2 vLeafUv;\nvarying vec3 vObjPos;\nvarying vec3 vObjNrm;${o.greens && o.kind === 'leaf' ? '\nuniform sampler2D uNoiseTex;' : ''}`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        vObjPos = mat3(OBJ_MATRIX) * position; vObjNrm = mat3(OBJ_MATRIX) * normal;
        ${WIND_VERTEX}
        ${o.greens && o.kind === 'leaf' ? /* glsl */ `{
          vec3 at = OBJ_MATRIX[3].xyz;
          float g1 = fract(sin(dot(at.xz, vec2(12.9898, 78.233))) * 43758.5453);
          float g2 = texture2D(uNoiseTex, at.xz * 0.0043).g;          // and whole stands of trees lean one way or the other
          vColor.rgb *= mix(vec3(1.42, 1.04, 0.5), vec3(0.74, 0.88, 1.1), clamp(g1 * 0.75 + (g2 - 0.5) * 1.1 + 0.12, 0.0, 1.0));
        }` : ''}`)
      .replace('#include <fog_vertex>', /* glsl */ `#include <fog_vertex>
        vLeafUv = uv;
        vWPos2 = (modelMatrix * OBJ_MATRIX * vec4(transformed, 1.0)).xyz;
        vWNrm2 = normalize(mat3(modelMatrix) * mat3(OBJ_MATRIX) * objectNormal);`);
    let fs = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec3 uCamPos; uniform vec3 uAmbient; uniform float uClose;
        uniform sampler2D tRock; uniform sampler2D tRockN; uniform sampler2D uNoiseTex;
        uniform sampler2D tBark; uniform sampler2D tBarkN; uniform float uBarkScale;
        varying vec3 vWPos2; varying vec3 vWNrm2; varying float vFade; varying vec2 vLeafUv; varying vec3 vObjPos; varying vec3 vObjNrm;
        vec3 gRockN;
        ${cutaway ? 'uniform vec3 uFocus;' : ''}
        ${o.kind === 'tri-stone' ? 'uniform sampler2D uAuxTex; uniform float uWorldSize;' : ''}`);
    if (cutLeaves) fs = fs.replace('#include <map_fragment>', /* glsl */ `#include <map_fragment>
      {
        // The small copies of a picture blur leaves and gaps into one another, and a cut at a fixed level then eats the
        // leaves: far trees went bald. The smaller the copy, the more of it is kept.
        vec2 tx = vMapUv * vec2(textureSize(map, 0)), gx = dFdx(tx), gy = dFdy(tx);
        diffuseColor.a *= 1.0 + 0.24 * clamp(0.5 * log2(max(dot(gx, gx), dot(gy, gy))), 0.0, 6.0);
      }`);
    fs = fs.replace('#include <clipping_planes_fragment>', /* glsl */ `#include <clipping_planes_fragment>
      {
        float dCam = distance(vWPos2, uCamPos) * uClose;
        float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        if (dCam < ${foliage ? '2.6' : '0.9'} && ign > smoothstep(${foliage ? '0.9, 2.6' : '0.35, 0.9'}, dCam)) discard;
        ${cutaway ? /* glsl */ `
        // a cone from the eye to the player: whatever stands in it is dithered away, so the view indoors is never blocked
        vec3 toF = uFocus - uCamPos; float lf = max(length(toF), 0.001); vec3 fdir = toF / lf;
        vec3 rel = vWPos2 - uCamPos; float along = dot(rel, fdir);
        // (only above the player's waist: the floor and the stairs they stand on stay whole)
        if (along > 0.0 && along < lf - 0.3${plant ? '' : ' && vWPos2.y > uFocus.y - 0.45'}) {
          float rad = max(${plant ? '0.2, 1.25' : '0.12, 1.7'} * along / lf);
          if (ign < 1.0 - smoothstep(rad * 0.62, rad, length(rel - fdir * along))) discard;
        }` : ''}
      }`);
    if (foliage) {
      if (!textured) {
        fs = fs.replace('#include <normal_fragment_begin>', NO_FLIP)
          // multisampling shades thin leaves at points just outside them, where the painted colour runs far past its
          // range: far trees glittered, and showed black dots through window glass
          .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = clamp( diffuseColor.rgb, 0.0, 1.0 );');
      }
      fs = fs
        // light glowing through leaves when looking towards the sun
        .replace('#include <opaque_fragment>', /* glsl */ `
          {
            vec3 vdir = normalize(vWPos2 - uCamPos);
            float toSun = max(dot(vdir, uSunDir), 0.0), back = toSun * toSun * toSun;
            outgoingLight += diffuseColor.rgb * uSunColor * back * 0.32 * vec3(1.05, 1.0, 0.55);
            outgoingLight += diffuseColor.rgb * uAmbient * 0.1 * vec3(0.85, 1.0, 0.6);
            // From below, a crown is lit through its leaves: the sun and the sky on the far side make it glow yellow-green.
            float under = smoothstep(-0.05, 0.75, vdir.y);
            outgoingLight += diffuseColor.rgb * (uSunColor * max(uSunDir.y, 0.0) * 0.3 + uAmbient * 0.35) * under * vec3(1.0, 1.05, 0.45);
          }
          #include <opaque_fragment>`);
    }
    if (o.kind === 'tri-wood' && o.barkTex) {
      // timber: one photograph of weathered wood, its grain along every piece. The models carry metres across and along
      // the grain in uv (tools/blender/kit.py); uv.x starts at a ten that differs from piece to piece and sets its tone.
      // Parts without it (uv.x < 8) are projected along their flattest side with the grain upright.
      fs = fs.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        vec2 woodUv; vec2 woodDx; vec2 woodDy; float woodTone = 0.5;
        {
          vec3 dx = dFdx(vObjPos), dy = dFdy(vObjPos), an = abs(vObjNrm);
          vec2 gx = dFdx(vLeafUv), gy = dFdy(vLeafUv);
          if (vLeafUv.x > 8.0) { woodUv = vLeafUv; woodDx = gx; woodDy = gy; woodTone = fract(floor(vLeafUv.x * 0.1) * 0.618); }
          else if (an.x > an.y && an.x > an.z) { woodUv = vObjPos.zy; woodDx = dx.zy; woodDy = dy.zy; }
          else if (an.y > an.z) { woodUv = vObjPos.xz; woodDx = dx.xz; woodDy = dy.xz; }
          else { woodUv = vObjPos.xy; woodDx = dx.xy; woodDy = dy.xy; }
          vec2 k = vec2(1.0, 0.55) * uBarkScale;
          vec3 c = textureGrad(tBark, woodUv * k, woodDx * k, woodDy * k).rgb;
          float worn = texture2D(uNoiseTex, vObjPos.xz * 0.23 + vObjPos.y * 0.31).r;
          diffuseColor.rgb *= c * vec3(2.75, 2.2, 1.72) * mix(0.8, 1.22, woodTone) * mix(0.86, 1.12, worn);
        }`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = 0.84;')
        .replace('#include <normal_fragment_maps>', /* glsl */ `
          {
            vec2 k = vec2(1.0, 0.55) * uBarkScale;
            vec2 t = textureGrad(tBarkN, woodUv * k, woodDx * k, woodDy * k).xy * 2.0 - 1.0;
            vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition), q1p = cross(q1, normal), q0p = cross(normal, q0);
            vec3 T = q1p * woodDx.x + q0p * woodDy.x, B = q1p * woodDx.y + q0p * woodDy.y;
            float m = max(dot(T, T), dot(B, B));
            if (m > 0.0) normal = normalize(normal + (T * t.x + B * t.y) * (0.9 * faceDirection / sqrt(m)));
          }`);
    } else if (o.kind.startsWith('tri-') && o.barkTex) {
      // buildings: tiling photographed material projected from three sides in object space
      fs = fs.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        {
          vec3 n = normalize(vObjNrm);
          vec3 w = pow(abs(n), vec3(5.0)); w /= (w.x + w.y + w.z);
          vec3 p = vObjPos * uBarkScale;
          vec3 c = texture2D(tBark, p.zy).rgb * w.x + texture2D(tBark, p.xz).rgb * w.y + texture2D(tBark, p.xy).rgb * w.z;
          vec2 tx = texture2D(tBarkN, p.zy).xy * 2.0 - 1.0, ty = texture2D(tBarkN, p.xz).xy * 2.0 - 1.0, tz = texture2D(tBarkN, p.xy).xy * 2.0 - 1.0;
          gRockN = vec3(0.0, tx.y, tx.x) * w.x + vec3(ty.x, 0.0, ty.y) * w.y + vec3(tz.x, tz.y, 0.0) * w.z;
          diffuseColor.rgb *= c * ${o.kind === 'tri-thatch' ? 'vec3(4.0, 3.2, 2.05)' : o.kind === 'tri-plaster' ? 'vec3(1.3, 1.29, 1.26)' : o.kind === 'tri-stone' ? 'vec3(2.12, 2.02, 1.86)' : o.kind === 'tri-planks' ? 'vec3(2.2, 1.9, 1.6)' : 'vec3(1.7, 1.6, 1.45)'};
          ${o.kind === 'tri-plaster' ? /* glsl */ `
          // rain has run down it and the foot is damp
          float run = texture2D(uNoiseTex, vec2((vObjPos.x + vObjPos.z) * 0.42, vObjPos.y * 0.045)).r, blot = texture2D(uNoiseTex, vObjPos.xz * 0.11 + vObjPos.y * 0.13).g;
          diffuseColor.rgb *= mix(vec3(0.72, 0.69, 0.62), vec3(1.05), smoothstep(0.22, 0.62, run * 0.6 + blot * 0.5)) * (1.0 - 0.25 * smoothstep(1.6, 0.2, vObjPos.y) * blot);` : ''}
          ${o.kind === 'tri-stone' ? /* glsl */ `
          // weather, laid on in the world so that no two posts are alike: broad stains, and moss that settles from the
          // damp corners outwards, most of it under the trees
          vec3 gn = normalize(vWNrm2), an = abs(gn), q = vWPos2; vec2 sq = an.y > 0.6 ? q.xz : an.x > an.z ? q.zy : q.xy;
          vec3 st = texture2D(uNoiseTex, q.xz * 0.07 + q.y * 0.05).rgb, fi = texture2D(uNoiseTex, sq * 0.61).rgb, gr = texture2D(uNoiseTex, sq * 3.7).rgb;
          diffuseColor.rgb *= mix(0.84, 1.12, st.r * 0.6 + fi.r * 0.4);
          float damp = texture2D(uAuxTex, q.xz / uWorldSize + 0.5).b * (1.0 - smoothstep(95.0, 135.0, q.y));
          float moss = smoothstep(0.52, 0.86, st.g * 0.42 + fi.g * 0.4 + gr.g * 0.22 + damp * 0.14 + 0.3 * (0.6 - vColor.g)) * (0.25 + 0.75 * damp) * (0.55 + 0.45 * gn.y) * smoothstep(1.8, 3.4, q.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.13, 0.04) * (0.6 + 0.9 * gr.b), moss * 0.8);
          // lichen: a pale bloom of small spots on the dry sunny stones higher up
          float lich = smoothstep(0.56, 0.8, gr.r * 0.6 + fi.b * 0.4) * smoothstep(0.45, 0.7, st.b) * (1.0 - damp);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.51, 0.42), lich * 0.28);` : ''}
        }`)
        .replace('#include <normal_fragment_maps>', /* glsl */ `
          { vec3 wN = normalize(normalize(vWNrm2) + gRockN * 0.9);
            normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz); }`);
    }
    if (o.kind === 'bark' && o.barkTex) {
      // photographed bark wrapped from two sides in object space (so it does not swim when the trunk sways)
      fs = fs.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        {
          vec3 n = normalize(vWNrm2);
          vec2 w = pow(abs(n.xz) + 0.001, vec2(3.0)); w /= (w.x + w.y);
          vec2 uvA = vObjPos.zy * uBarkScale, uvB = vObjPos.xy * uBarkScale;
          vec2 ax = dFdx(uvA), ay = dFdy(uvA), bx = dFdx(uvB), by = dFdy(uvB);
          // The knots of the photograph would come round every couple of metres and ring the trunk like a bamboo. Two
          // places of it take turns in patches, so that no height of the trunk is marked all the way round.
          vec3 blot = texture2D(uNoiseTex, vec2(vObjPos.x + vObjPos.z * 0.7, vObjPos.y * 0.6) * 0.17).rgb;
          float turn = smoothstep(0.44, 0.56, blot.r);
          vec3 bc = vec3(0.0); vec2 ta = vec2(0.0), tb = vec2(0.0);
          for (int i = 0; i < 2; i++) {
            float k = i == 0 ? 1.0 - turn : turn;
            if (k < 0.01) continue;
            vec2 off = i == 0 ? vec2(0.0) : vec2(0.37, 0.43);
            bc += (textureGrad(tBark, uvA + off, ax, ay).rgb * w.x + textureGrad(tBark, uvB + off, bx, by).rgb * w.y) * k;
            ta += (textureGrad(tBarkN, uvA + off, ax, ay).xy * 2.0 - 1.0) * k;
            tb += (textureGrad(tBarkN, uvB + off, bx, by).xy * 2.0 - 1.0) * k;
          }
          gRockN = vec3(0.0, ta.y, ta.x * sign(n.x)) * w.x + vec3(tb.x * -sign(n.z), tb.y, 0.0) * w.y;
          float shadeV = dot(diffuseColor.rgb, vec3(0.45, 0.4, 0.15));     // vertex colours carry the baked shading
          diffuseColor.rgb = bc * clamp(shadeV * 2.9, 0.42, 1.5) * ${o.greens ? '2.9' : '2.0'};
          ${o.greens ? /* glsl */ `// moss climbs out of the damp ground, more on one side, and lies on whatever faces up
          float damp = smoothstep(3.4, 0.0, vObjPos.y + (blot.g - 0.5) * 5.0) * (0.55 + 0.45 * n.z) + smoothstep(0.35, 0.8, n.y) * 0.5;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.15, 0.22, 0.05) * (0.6 + bc.g * 3.6), clamp(damp, 0.0, 1.0) * 0.72 * smoothstep(0.3, 0.55, blot.b));` : ''}
        }`)
        .replace('#include <opaque_fragment>', /* glsl */ `${o.greens ? `// green light that the leaves around throw back: without it trunks in the shade were black
          outgoingLight += diffuseColor.rgb * uAmbient * vec3(0.26, 0.3, 0.2);` : ''}
          #include <opaque_fragment>`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = 0.86;')
        .replace('#include <normal_fragment_maps>', /* glsl */ `
          { vec3 wN = normalize(normalize(vWNrm2) + gRockN * 1.1);
            normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz); }`);
    } else if (o.kind === 'bark') {
      // furrowed bark: stretched noise wrapped around the trunk
      fs = fs.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        {
          vec2 q = vec2((vWPos2.x + vWPos2.z) * 1.1, vWPos2.y * 0.16);
          float g1 = texture2D(uNoiseTex, q).r, g2 = texture2D(uNoiseTex, q * vec2(2.7, 2.1) + 0.31).g;
          float furrow = smoothstep(0.25, 0.75, g1 * 0.65 + g2 * 0.35);
          diffuseColor.rgb *= mix(0.62, 1.18, furrow);
        }`);
    }
    if (o.kind === 'frond') {
      // leaf uv: u < 0 plain; v 0..1 a broad leaf (midrib at u = 0.5, fine side veins); v 2..3 a palm leaflet folded along u = 0.5
      fs = fs.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        if (vLeafUv.x >= 0.0) {
          float ax = abs(vLeafUv.x - 0.5) * 2.0;
          if (vLeafUv.y < 1.5) {
            float ph = vLeafUv.y * 430.0 - ax * 26.0;
            float veins = mix(0.5 + 0.5 * sin(ph), 0.5, smoothstep(0.9, 2.6, fwidth(ph)));      // fade out before they shimmer
            float streak = texture2D(uNoiseTex, vec2(vLeafUv.y * 2.3 - ax * 0.14, ax * 0.12)).r;
            diffuseColor.rgb *= mix(0.9, 1.07, veins) * mix(0.84, 1.1, streak) * mix(1.05, 0.9, ax * ax);
            float rib = smoothstep(0.085, 0.03, ax);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.66, 0.78, 0.34), rib * 0.75);
          } else {
            float lit = step(0.5, vLeafUv.x);
            diffuseColor.rgb *= mix(0.8, 1.12, lit);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.8, 0.4), smoothstep(0.2, 0.03, ax) * 0.45);
          }
        }`)
        .replace('#include <roughnessmap_fragment>', /* glsl */ `#include <roughnessmap_fragment>
        if (vLeafUv.x >= 0.0) roughnessFactor = 0.46;`);
    }
    if (o.kind === 'solid' && o.surface) {
      // plain coloured parts: a hand-made surface (seen from the flattest side) and a little wear in the colour
      fs = fs.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        float wearN;
        {
          vec3 an = abs(vObjNrm);
          vec2 p; vec2 t;
          if (an.x > an.y && an.x > an.z) { p = vObjPos.zy; t = texture2D(tBarkN, p * 0.9).xy * 2.0 - 1.0; gRockN = vec3(0.0, t.y, t.x); }
          else if (an.y > an.z) { p = vObjPos.xz; t = texture2D(tBarkN, p * 0.9).xy * 2.0 - 1.0; gRockN = vec3(t.x, 0.0, t.y); }
          else { p = vObjPos.xy; t = texture2D(tBarkN, p * 0.9).xy * 2.0 - 1.0; gRockN = vec3(t.x, t.y, 0.0); }
          vec3 w1 = texture2D(uNoiseTex, p * vec2(0.55, 0.3) + 0.21).rgb;
          wearN = w1.r * 0.6 + texture2D(uNoiseTex, p * 2.3).g * 0.4;
          diffuseColor.rgb *= mix(0.84, 1.1, wearN);
        }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + (wearN - 0.5) * 0.35, 0.3, 1.0);')
        .replace('#include <normal_fragment_maps>', /* glsl */ `
          { vec3 wN = normalize(normalize(vWNrm2) + gRockN * 0.4);
            normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz); }`);
    }
    if (live) {
      // The stone of the mountain itself (world/Terrain.ts, the rock layer) at the size of a boulder: fine grain close by, the
      // cracks and blocks of the cliffs made small, one scale of colours. Moss lies on top as it does on the ground around,
      // running water and the sea keep the foot dark, and the ground is heaped against it.
      fs = fs.replace('#include <common>', `#include <common>\n${ROCK_TONE}\nuniform highp sampler2DArray tLayC; uniform highp sampler2DArray tLayN; float gLiveRough;
        uniform float uSkirt; uniform float uMoss; uniform sampler2D uHeightTex; uniform sampler2D uSplatTex; uniform sampler2D uAuxTex; uniform float uWorldSize; uniform float uHeightN;
        ${ROCK_SIDES}`).replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        {
          vec3 n = normalize(vWNrm2), p = vWPos2;
          vec3 w = pow(abs(n), vec3(6.0)); w /= (w.x + w.y + w.z);
          float y = p.y;
          vec2 ob = p.xz + y * vec2(0.71, 0.53);
          vec3 big = texture2D(uNoiseTex, ob * 0.0043 + 0.19).rgb, mid = texture2D(uNoiseTex, ob * 0.021 + 0.37).rgb, fine = texture2D(uNoiseTex, ob * 0.19 + 0.11).rgb;
          float peak = smoothstep(92.0, 150.0, y + (big.g - 0.5) * 60.0 + (mid.r - 0.5) * 30.0);
          vec3 c, wn; float h;
          sides(p / (peak > 0.5 ? 4.2 : 2.3), w, peak > 0.5 ? 6.0 : 5.0, c, wn, h);
          gRockN = wn * 0.95;
          c = rockTone(c, peak, mid.b) * (0.78 + 0.42 * big.g) * (0.62 + 0.62 * h);
          ${live.small ? '' : /* glsl */ `
          vec3 cb, nb; float hb;
          sides(p / 9.0 + 0.3, w, 9.0, cb, nb, hb);
          gRockN += nb * 0.8;
          c *= mix(1.0, clamp(dot(cb, vec3(0.3, 0.55, 0.15)) / CRAG_LUM, 0.3, 1.5) * (0.55 + 0.75 * hb), 0.8);`}
          ${live.ash ? 'c = mix(c, vec3(1.0, 0.96, 0.88) * (0.085 + 0.42 * dot(c, vec3(0.3, 0.5, 0.2))), 0.8); gRockN *= 0.72;' : ''}
          vec2 muv = p.xz / uWorldSize + 0.5;
          vec4 sp = texture2D(uSplatTex, muv), ax = texture2D(uAuxTex, muv);
          float sandW = smoothstep(0.3, 0.7, sp.r), lowland = (1.0 - smoothstep(70.0, 120.0, y)) * smoothstep(0.7, 1.4, y);
          // (what is painted into the model: crevices, worn edges, the kind of stone; a mean of 0.45)
          float deep = min(dot(vColor.rgb, vec3(0.3, 0.45, 0.25)) * 2.0, 1.15);
          c *= vColor.rgb * 2.4;
          // moss settles on what faces up, in the hollows of the stone first, thick under the trees and hardly any on the beach
          float lies = n.y + (mid.r - 0.5) * 0.45 + (fine.g - 0.5) * 0.5 + (h - 0.6) * 0.5 + ax.b * 0.42 - sandW * 0.5;
          float moss = smoothstep(0.66, 0.92, lies) * lowland * uMoss;
          c = mix(c, texture(tLayC, vec3(p.xz / 1.9, 7.0)).rgb * vec3(0.8, 0.95, 0.7) * (0.4 + 0.7 * deep), moss * 0.85);
          gRockN *= 1.0 - 0.55 * moss;
          // lichen: pale rings and spots on dry stone in the open
          float lich = smoothstep(0.6, 0.72, texture2D(uNoiseTex, ob * 0.83).g * 0.7 + fine.b * 0.3) * smoothstep(0.4, 0.62, mid.g) * (1.0 - moss) * (1.0 - 0.7 * ax.b) * smoothstep(1.4, 2.6, y);
          c = mix(c, vec3(0.42, 0.42, 0.34), lich * 0.4);
          // where it meets the ground (measured square to it, and not on bare rock, where stone simply meets stone): a drift with a
          // broken edge, the hollows of the stone filled first
          vec2 huv = muv * ((uHeightN - 1.0) / uHeightN) + 0.5 / uHeightN;
          float e = uWorldSize / uHeightN, h0 = texture2D(uHeightTex, huv).r;
          float gny = e / length(vec3(texture2D(uHeightTex, huv + vec2(1.0 / uHeightN, 0.0)).r - h0, e, texture2D(uHeightTex, huv + vec2(0.0, 1.0 / uHeightN)).r - h0));
          float above = (y - h0) * gny, bare = max(smoothstep(0.3, 0.7, sp.b) * (1.0 - sandW), smoothstep(0.84, 0.74, gny));
          float drift = above / uSkirt + (h - 0.6) * 0.8 + (fine.r - 0.5) * 0.9 + (mid.b - 0.5) * 0.5 - max(n.y, 0.0) * 0.4 + sandW * 0.15;
          float soiled = (1.0 - smoothstep(0.2, 0.34, drift)) * (1.0 - bare) * step(-0.4, y);
          vec3 soil = mix(mix(vec3(0.085, 0.13, 0.035), vec3(0.17, 0.125, 0.078), smoothstep(0.42, 0.8, sp.g + ax.b * 0.4)), texture(tLayC, vec3(p.xz / 2.6, 0.0)).rgb * vec3(1.98, 1.86, 1.66), sandW) * (0.75 + 0.4 * fine.b);
          c *= mix(0.55, 1.0, smoothstep(0.0, uSkirt * 1.6, above));         // (the foot stands in its own shade)
          // the sea leaves a dark, slippery band with a pale line of salt over it; streams keep their stones dark
          float wash = y + (fine.b - 0.5) * 0.7 + (h - 0.6) * 0.4, wet = max(1.0 - smoothstep(0.35, 1.0, wash), smoothstep(0.2, 0.8, 1.0 - ax.a + (fine.r - 0.5) * 0.4) * (1.0 - smoothstep(0.3, 1.1, above + (h - 0.6) * 0.6)));
          c *= 1.0 + 0.25 * smoothstep(0.85, 1.25, wash) * (1.0 - smoothstep(1.3, 2.1, wash));
          c *= mix(vec3(1.0), vec3(0.52, 0.56, 0.48), wet);
          c = mix(c, soil, soiled * 0.92);
          gRockN *= 1.0 - 0.8 * soiled;
          gLiveRough = mix(0.88, 0.32, wet * (1.0 - soiled));
          diffuseColor.rgb = c * 1.12;
        }`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gLiveRough;')
        .replace('#include <normal_fragment_maps>', /* glsl */ `
          { vec3 wN = normalize(normalize(vWNrm2) + gRockN); normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz); }`);
    } else if (o.kind === 'rock' && o.crag) {
      // The same stone as the mountain (world/Terrain.ts, the rock layer): grain, whole blocks and ledges, one scale of
      // colours from umber at the foot to pale grey on top, only that here the whole height is a few dozen metres.
      fs = fs.replace('#include <common>', `#include <common>\n${ROCK_TONE}\nuniform highp sampler2DArray tLayC; uniform highp sampler2DArray tLayN; float gCragRough;
        ${ROCK_SIDES}`).replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        {
          vec3 n = normalize(vWNrm2), p = vWPos2;
          vec3 w = pow(abs(n), vec3(5.0)); w /= (w.x + w.y + w.z);
          float y = p.y;
          vec2 ob = p.xz + y * vec2(0.71, 0.53);
          vec3 big = texture2D(uNoiseTex, ob * 0.0083 + 0.19).rgb, mid = texture2D(uNoiseTex, ob * 0.021 + 0.37).rgb, fine = texture2D(uNoiseTex, ob * 0.13 + 0.11).rgb;
          float peak = smoothstep(4.0, 30.0, y + (big.g - 0.5) * 26.0 + (mid.r - 0.5) * 16.0);
          vec3 c, wn, cb, nb; float h, hb;
          float near = 1.0 - smoothstep(60.0, 160.0, distance(p, uCamPos));
          sides(p / (peak > 0.5 ? 7.5 : 4.2) * (near > 0.5 ? 1.0 : 0.3), w, peak > 0.5 ? 6.0 : 5.0, c, wn, h);
          sides(p / 27.0 + 0.3, w, 9.0, cb, nb, hb);
          gRockN = wn * 0.75 + nb * 0.8;
          c = rockTone(c, peak, mid.b) * (0.78 + 0.42 * big.g);
          float strat = texture2D(uNoiseTex, vec2((p.x + p.z * 0.6) * 0.0047 + big.r * 0.1, y * 0.043 + mid.g * 0.12)).g;
          c *= mix(vec3(0.76, 0.72, 0.68), vec3(1.16, 1.13, 1.08), smoothstep(0.3, 0.68, strat));
          c *= (0.72 + 0.5 * h) * mix(1.0, clamp(dot(cb, vec3(0.3, 0.55, 0.15)) / CRAG_LUM, 0.3, 1.5) * (0.55 + 0.75 * hb), 0.85);
          // grass wherever soil can lie, moss creeping down from it
          float soil = n.y + (mid.r - 0.5) * 0.3 + (fine.g - 0.5) * 0.35 + (h - 0.6) * 0.25;
          float high = smoothstep(2.2, 5.0, y + (fine.r - 0.5) * 3.0);
          float grass = smoothstep(0.56, 0.7, soil) * high, moss = smoothstep(0.3, 0.62, soil) * high * 0.75;
          c = mix(c, texture(tLayC, vec3(p.xz / 3.0, 7.0)).rgb * vec3(0.8, 0.95, 0.7), moss);
          c = mix(c, texture(tLayC, vec3(p.xz / 2.3, 2.0)).rgb * vec3(0.8, 0.95, 0.72) * (0.8 + 0.42 * big.r), grass);
          gRockN *= 1.0 - 0.7 * grass;
          // the tide: dark and wet at the foot, a pale line of salt over it
          float wash = y + (fine.b - 0.5) * 1.2;
          float wet = 1.0 - smoothstep(0.5, 1.5, wash);
          c *= mix(vec3(1.0), vec3(0.42, 0.44, 0.4), wet);
          c *= 1.0 + 0.22 * smoothstep(1.3, 1.9, wash) * (1.0 - smoothstep(2.0, 3.2, wash));
          gCragRough = mix(0.86, 0.35, wet);
          diffuseColor.rgb *= c * 1.22;
        }`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gCragRough;')
        .replace('#include <normal_fragment_maps>', /* glsl */ `
          { vec3 wN = normalize(normalize(vWNrm2) + gRockN); normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz); }`);
    } else if (o.kind === 'rock') {
      fs = fs.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        {
          vec3 n = normalize(vWNrm2);
          vec3 w = pow(abs(n), vec3(4.0)); w /= (w.x + w.y + w.z);
          vec3 p = ${o.lime ? 'vWPos2.yyy * vec3(0.0, 0.05, 0.0) + vWPos2 * vec3(0.11, 0.0, 0.11)' : 'vWPos2 * 0.22'};
          vec3 rc = texture2D(tRock, ${o.lime ? 'p.yz' : 'p.zy'}).rgb * w.x + texture2D(tRock, p.xz).rgb * w.y + texture2D(tRock, ${o.lime ? 'p.yx' : 'p.xy'}).rgb * w.z;
          ${o.lime ? /* glsl */ `
          vec3 fineC = texture2D(tRock, vWPos2.yz * vec2(0.17, 0.43)).rgb * w.x + texture2D(tRock, vWPos2.xz * 0.4).rgb * w.y + texture2D(tRock, vWPos2.yx * vec2(0.17, 0.43)).rgb * w.z;
          float stain = dot(rc, vec3(0.34)) * 0.62 + dot(fineC, vec3(0.34)) * 0.38;
          diffuseColor.rgb *= mix(vec3(1.0), rc / max(dot(rc, vec3(0.34)), 0.02), 0.25) * mix(0.42, 1.5, smoothstep(0.08, 0.42, stain));` : 'diffuseColor.rgb *= rc * 2.5;'}
          vec3 rn = (texture2D(tRockN, ${o.lime ? 'p.yz' : 'p.zy'}).xyz * w.x + texture2D(tRockN, p.xz).xyz * w.y + texture2D(tRockN, ${o.lime ? 'p.yx' : 'p.xy'}).xyz * w.z) * 2.0 - 1.0;
          gRockN = rn;
        }`)
        .replace('#include <normal_fragment_maps>', /* glsl */ `
          { vec3 wN = normalize(normalize(vWNrm2) + vec3(gRockN.x, 0.0, gRockN.y) * 0.9);
            normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz); }`);
    }
    fs = wetProp(fs, o.kind, foliage, foliage || !!live || o.kind === 'bark');
    shader.fragmentShader = fs;
    // the light painted leaves send back is that of full daylight: under a lamp a bush would outshine the lawn around it
    lampLit(shader, foliage ? 0.5 : 1);
  };
  mat.userData.lampLit = true;
  mat.customProgramCacheKey = () => `prop4-${o.kind}${o.barkTex || o.surface ? '-tex' : ''}${live ? live.small ? '-pebble' : live.ash ? '-ash' : '-live' : ''}${o.lime ? '-lime' : ''}${o.crag ? '-crag' : ''}${plant ? '-see' : cutaway ? '-cut' : ''}${o.greens ? '-greens' : ''}`;
  return mat;
}

/** Depth material matching the wind animation (and alpha test) so shadows follow the leaves. */
export function makeDepthMaterial(o: FoliageOpts): THREE.MeshDepthMaterial {
  const cut = o.kind === 'leaf' || o.kind === 'tex-leaf';
  const mat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: o.kind === 'leaf' ? o.map ?? null : o.kind === 'tex-leaf' ? o.src?.map ?? null : null,
    alphaTest: cut ? 0.42 : 0,
    side: cut || o.kind === 'frond' ? THREE.DoubleSide : THREE.FrontSide,
  });
  const uniforms: Record<string, THREE.IUniform> = { ...WIND_UNIFORMS(), uFadeFar: o.fade ?? { value: o.fadeFar ?? 0 }, uWindAmp: { value: o.windAmp ?? 1 } };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${WIND_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${WIND_VERTEX}`);
  };
  mat.customProgramCacheKey = () => `depth-${o.kind}`;
  return mat;
}
void G;
