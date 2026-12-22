import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GameAssets } from '../core/Assets';
import { G, GLSL_COMMON, allUniforms } from '../render/globals';
import { OLD_SUMMIT, ROCK_TONE } from '../render/rockTone';
import type { Dressing } from '../world/Dressing';
import type { Ladder, Route } from '../world/Route';
import type { Terrain } from '../world/Terrain';
import type { World } from '../world/World';
import type { CaveData } from './data';
import { CaveField } from './field';
import { buildCavePlan, type CavePlan } from './plan';
import * as fx from './fx';
import { Forms } from './forms';
import { FORM, FORM_STRIDE, formSolids, SKIN } from './formtable';
import { PICTURES, paintMurals } from './murals';
import * as props from './props';
import { Sleepers, WAKE_GLSL, wakeUniforms } from './Sleepers';
import { Underground } from './Underground';

const DRAW = 118;               // metres: rock further than this from the camera is lost in the dark and not drawn
const LAMP = new THREE.Color(1.0, 0.8, 0.46);

/** Declarations shared by everything that is lit by the cave's own light. */
const LIT = /* glsl */ `
uniform vec3 uLampPos;
uniform vec3 uLampColor;
uniform float uGlint;    // how much of the lamp's light the damp floor throws back
uniform vec3 uDayLight;
uniform vec3 uTune;      // strength of the baked light; how much colour it keeps; albedo
/** The light the player carries: falls off with distance, gone by 15 m. */
vec3 lampLight(vec3 p, vec3 n, float open) {
  vec3 L = uLampPos - p;
  float d2 = dot(L, L), w = clamp(1.0 - d2 / 225.0, 0.0, 1.0);
  float ndl = max(dot(n, L * inversesqrt(d2 + 1e-4)), 0.0) * 0.8 + 0.2;
  return uLampColor * (w * w / (1.0 + d2 / 5.3)) * ndl * open;
}
uniform float uEyes;     // 1: used to the dark; 0: out in the daylight, where the lamplight inside is as good as black
vec3 caveFog(vec3 col, vec3 p, float day) {
  col *= mix(0.1 + 0.9 * smoothstep(0.12, 0.95, day), 1.0, uEyes);
  float d = distance(p, uCamPos) * 0.0135;
  return mix(col, vec3(0.003, 0.004, 0.007), (1.0 - exp(-d * d)) * (1.0 - 0.85 * day));
}
${WAKE_GLSL}`;

const ROCK_VERT = /* glsl */ `
#ifdef FORM
attribute vec2 aForm;       // what it is made of; how far along it is
attribute vec4 aSpike;      // light, daylight
attribute vec4 aSide;       // how much of it comes from +x, -x, +z, -z
attribute float aTip;       // light at the tip against the foot
varying vec3 vForm;
#ifdef FLOW
// the wall behind it: how far back it is, and its light; SKIN in formtable.ts. Eight flows lie side by side in each row of the pictures
attribute float aSkin;
uniform highp sampler2D tSkin;
uniform sampler2D tSkinLight;
varying vec3 vRock;       // how thick the stone lies on the wall here (metres), height over the floor, how far across it
const ivec2 GRID = ivec2(${SKIN.COLS}, ${SKIN.ROWS + SKIN.FLOORS});
ivec2 corner() { int k = int(aSkin + 0.5); return ivec2(k % 8, k / 8) * GRID; }
vec2 place(vec2 p) { return clamp(vec2((p.x / ${SKIN.SPAN.toFixed(3)} + 1.0) * 0.5, (p.y - (${SKIN.LOW.toFixed(3)})) / ${(SKIN.HIGH - SKIN.LOW).toFixed(3)}), 0.0, 1.0) * vec2(${SKIN.COLS - 1}.0, ${SKIN.ROWS - 1}.0); }
vec4 pick(sampler2D t, vec2 c, ivec2 lo, ivec2 hi) {
  ivec2 i = clamp(ivec2(floor(c)), lo, hi), j = min(i + 1, hi), o = corner(); vec2 f = clamp(c - vec2(i), 0.0, 1.0);
  return mix(mix(texelFetch(t, o + i, 0), texelFetch(t, o + ivec2(j.x, i.y), 0), f.x), mix(texelFetch(t, o + ivec2(i.x, j.y), 0), texelFetch(t, o + j, 0), f.x), f.y);
}
float hug(vec2 c) { return pick(tSkin, c, ivec2(0), ivec2(${SKIN.COLS - 1}, ${SKIN.ROWS - 1})).r; }
#endif
#else
attribute vec4 aN;
attribute vec4 aLight;
attribute float aAo;
attribute vec4 aGlow;      // light of the sleeping crystals near by, and where along the light's way they are
varying vec2 vGlow;
#endif
varying vec3 vW;
varying vec3 vN;
varying vec3 vLight;
varying float vSky;
varying float vAo;
void main() {
  #ifdef FORM
    mat3 m = mat3(instanceMatrix);
    vec3 at = position, nl = normal;
    #ifdef FLOW
      float deep = length(m[2]), thick = at.z * deep; vec2 c = place(at.xy), cell = vec2(${((2 * SKIN.SPAN) / (SKIN.COLS - 1)).toFixed(4)}, ${((SKIN.HIGH - SKIN.LOW) / (SKIN.ROWS - 1)).toFixed(4)});
      nl.xy += nl.z * vec2(hug(c + vec2(1.0, 0.0)) - hug(c - vec2(1.0, 0.0)), hug(c + vec2(0.0, 1.0)) - hug(c - vec2(0.0, 1.0))) / (2.0 * cell) / deep;
      at.z -= hug(c) / deep;
    #endif
    vec4 w = modelMatrix * instanceMatrix * vec4(at, 1.0);
    vN = normalize(m * (nl / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2]))));
    vec3 n2 = vN * vN;
    float side = n2.x * (vN.x > 0.0 ? aSide.x : aSide.y) + n2.z * (vN.z > 0.0 ? aSide.z : aSide.w) + n2.y;
    vLight = aSpike.rgb * side * 2.0 * mix(1.0, aTip, min(aForm.y, 1.0)) / (1.0 + aTip); vSky = aSpike.a; vAo = 0.85;
    #ifdef FLOW
      // where it is thin it has the light of the wall it lies on, so nothing shows where it begins
      vec4 on = pick(tSkinLight, c, ivec2(0), ivec2(${SKIN.COLS - 1}, ${SKIN.ROWS - 1}));
      float own = smoothstep(0.02, 0.55, thick) * 0.75;
      vLight = mix(on.rgb * on.rgb * 8.0, vLight, own); vSky = mix(on.a, vSky, own);
      vRock = vec3(thick, w.y - instanceMatrix[3].y - pick(tSkin, vec2(c.x, ${SKIN.ROWS}.0 + thick / ${SKIN.STEP.toFixed(2)} - 1.0), ivec2(0, ${SKIN.ROWS}), ivec2(${SKIN.COLS - 1}, ${SKIN.ROWS + SKIN.FLOORS - 1})).r, at.x * length(m[0]));
    #else
      // stones are darkest where they meet the ground
      if (aForm.x < 0.5) { float foot = mix(0.5, 1.0, smoothstep(0.0, 0.42, aForm.y)); vLight *= foot; vAo *= foot; }
    #endif
    vForm = vec3(aForm, fract(dot(instanceMatrix[3].xz, vec2(0.371, 0.713))));
  #else
    vec4 w = modelMatrix * vec4(position, 1.0);
    vN = aN.xyz; vLight = aLight.rgb * aLight.rgb * 8.0; vSky = max(aN.w, 0.0); vAo = aAo; vGlow = aGlow.xy;
  #endif
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const ROCK_FRAG = /* glsl */ `
precision highp sampler2DArray;
${GLSL_COMMON}
${LIT}
uniform sampler2DArray tLayC;
uniform sampler2DArray tLayN;
varying vec3 vW;
varying vec3 vN;
varying vec3 vLight;
varying float vSky;
varying float vAo;
#ifdef FORM
varying vec3 vForm;
#ifdef FLOW
varying vec3 vRock;
#endif
#else
varying vec2 vGlow;
#endif
// noise drawn out downwards, for what has run down a wall, whichever way the wall faces
vec4 runs(vec3 bw, float across, float down, float shift) { return mix(texture2D(uNoiseTex, vec2(vW.x * across, vW.y * down + shift)), texture2D(uNoiseTex, vec2(vW.z * across + 0.37, vW.y * down + shift)), smoothstep(0.35, 0.65, bw.x / (bw.x + bw.z + 1e-4))); }
const float L_CLIFF = 5.0, L_SUMMIT = 6.0, L_PEBBLE = 8.0;
${ROCK_TONE}
void main() {
  #ifdef MOUTH
    // the passage runs on a little way past the mountainside: only what is under the ground is drawn, and a little more, so
    // that it laps over the rim of the hole in the terrain: up to a hand's width on a cliff, with a broken edge
    float level, gap = groundGap(vW, level);
    if (gap > mix(0.1 + 0.08 * texture2D(uNoiseTex, vec2(vW.x + vW.z, vW.y - vW.x) * 0.11).g, 0.08, smoothstep(0.35, 0.75, level))) discard;
  #endif
  #ifdef FORM
    // what hangs right in front of the lens thins out
    float lens = distance(vW, uCamPos);
    if (lens < 0.9 && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) > (lens - 0.3) / 0.6) discard;
  #endif
  vec3 n = normalize(vN);
  vec3 bw = pow(abs(n), vec3(4.0)); bw /= (bw.x + bw.y + bw.z);
  vec3 macro = texture2D(uNoiseTex, vW.xz * 0.013 + vW.y * 0.021).rgb;
  // pale limestone high in the mountain, warm brown rock lower down
  float high = smoothstep(96.0, 128.0, vW.y + (macro.g - 0.5) * 24.0);
  float layer = mix(L_CLIFF, L_SUMMIT, step(0.5, high));
  vec3 old = layer > 5.5 ? ${OLD_SUMMIT} : vec3(1.0);
  #if defined(FORM) && !defined(FLOW)
    float stone = step(vForm.x, 0.5);
    vec3 q = vW / mix(3.7, 1.45, stone) + stone * vForm.z * 7.0;
  #else
    vec3 q = vW / 3.7;
  #endif
  vec3 alb = vec3(0.0), wn = vec3(0.0); float h = 0.0;
  if (bw.x > 0.02) { vec3 t = texture(tLayN, vec3(q.zy, layer)).rgb; alb += texture(tLayC, vec3(q.zy, layer)).rgb * old * bw.x; vec2 tn = t.xy * 2.0 - 1.0; wn += vec3(0.0, tn.y, tn.x) * bw.x; h += t.z * bw.x; }
  if (bw.z > 0.02) { vec3 t = texture(tLayN, vec3(q.xy, layer)).rgb; alb += texture(tLayC, vec3(q.xy, layer)).rgb * old * bw.z; vec2 tn = t.xy * 2.0 - 1.0; wn += vec3(tn.x, tn.y, 0.0) * bw.z; h += t.z * bw.z; }
  if (bw.y > 0.02) {
    // what is walked on is gravel and grit, the roof is rock
    float gravel = smoothstep(0.72, 0.9, n.y);
    #if defined(FORM) && !defined(FLOW)
      gravel *= 1.0 - stone;
    #endif
    vec3 t = texture(tLayN, vec3(q.xz, layer)).rgb; vec3 c = texture(tLayC, vec3(q.xz, layer)).rgb * old;
    if (gravel > 0.01) { vec2 uv = vW.xz / 2.6; t = mix(t, texture(tLayN, vec3(uv, L_PEBBLE)).rgb, gravel); c = mix(c, texture(tLayC, vec3(uv, L_PEBBLE)).rgb * vec3(0.8, 0.74, 0.68), gravel); }
    alb += c * bw.y; vec2 tn = t.xy * 2.0 - 1.0; wn += vec3(tn.x, 0.0, tn.y) * bw.y; h += t.z * bw.y;
  }
  vec3 raw = alb / old;
  // beds of different stone, a hand's width to a metre thick, and rusty seeps down the walls
  float bed = texture2D(uNoiseTex, vec2(vW.y * 0.057 + macro.r * 0.12, 0.31 + macro.b * 0.02)).r;
  alb *= mix(vec3(0.95, 0.88, 0.8), vec3(1.02, 1.02, 1.06), high) * (0.74 + 0.5 * bed) * (0.74 + 0.5 * h);
  float seep = smoothstep(0.6, 0.85, texture2D(uNoiseTex, vec2((vW.x + vW.z) * 0.09, vW.y * 0.012)).g) * (1.0 - abs(n.y));
  alb = mix(alb, alb * vec3(1.25, 0.82, 0.5), seep * 0.55);
  #ifdef MOUTH
    // at the rim the rock is as bleached as the mountainside it goes over into
    float rim = smoothstep(-1.5, 0.0, gap);
    alb = mix(alb, rockTone(raw, high, macro.b) * (0.72 + 0.5 * h), rim);
  #endif
  float wet = 0.0;
  vec3 bump = wn * 1.25;
  #ifdef FORM
    if (vForm.x > 0.5 && vForm.x < 1.5) {
      // lime: cream to honey, laid down in rings, with rust where iron came along; at the foot it goes over into the rock
      #ifdef FLOW
        float run = vW.y * 0.55;
      #else
        float run = vForm.y;
      #endif
      vec2 at = vec2(run * 0.62 + macro.b * 0.05, vForm.z), fin = vec2(run * 1.3 + macro.r * 0.08, vForm.z + 0.37);
      float ring = texture2D(uNoiseTex, at).r, fine = texture2D(uNoiseTex, fin).g;
      vec3 lime = mix(vec3(0.33, 0.215, 0.125), vec3(0.54, 0.42, 0.285), smoothstep(0.32, 0.68, ring));
      lime = mix(lime, vec3(0.34, 0.14, 0.06), smoothstep(0.54, 0.74, fine) * 0.55 * (0.2 + vForm.z));
      lime = mix(lime, vec3(0.56, 0.56, 0.53), high * 0.45);
      float grime = texture2D(uNoiseTex, vW.xz * 0.21 + vW.y * 0.17).b;
      #ifdef FLOW
        // streaked downwards, as the water runs
        float streak = texture2D(uNoiseTex, vec2(vRock.z * 0.29 + macro.r * 0.05 + vForm.z, vW.y * 0.03 + vForm.z)).g;
        float thread = texture2D(uNoiseTex, vec2(vRock.z * 1.15 + macro.b * 0.06, vW.y * 0.07 + vForm.z)).r;
        vec3 runny = mix(vec3(0.33, 0.21, 0.115), vec3(0.58, 0.46, 0.315), smoothstep(0.3, 0.7, streak * 0.65 + thread * 0.35));
        // the lip of each terrace is washed pale, the hollow under it stays dark and brown
        lime = mix(runny, lime, 0.45) * mix(vec3(0.5, 0.43, 0.37), vec3(1.14, 1.15, 1.17), smoothstep(0.08, 0.85, vForm.y + (thread - 0.5) * 0.35));
      #endif
      lime *= 0.2 + 0.95 * h + 0.5 * grime;
      #ifdef FLOW
        // it begins as single runs on the bare rock, which join as the stone gets thicker; at the floor it is stained with mud
        float cover = smoothstep(0.03, 0.34, vRock.x + (streak - 0.5) * 0.34 + (h - 0.5) * 0.26 - 0.04);
        float veil = smoothstep(0.56, 0.76, runs(bw, 0.085, 0.017, 0.4).b * 0.8 + 0.25 * macro.r) * (1.0 - smoothstep(0.35, 0.8, abs(n.y)));
        alb = mix(alb, vec3(0.6, 0.5, 0.37) * (0.5 + 0.7 * h), veil * 0.42);
        alb = mix(alb, lime, cover);
        float mud = 1.0 - smoothstep(0.0, 0.32, vRock.y + (h - 0.5) * 0.16 + (grime - 0.5) * 0.3);
        alb *= mix(vec3(1.0), vec3(0.4, 0.34, 0.29), mud);
      #else
        alb = mix(alb, lime, smoothstep(0.02, 0.3, vForm.y + (h - 0.5) * 0.2));
      #endif
      #ifdef FLOW
        bump *= mix(1.0, 0.8, cover);
      #else
        bump = bump * 0.8 + vec3(0.0, (texture2D(uNoiseTex, fin + vec2(0.012, 0.0)).g - fine) * 1.6 + (texture2D(uNoiseTex, at + vec2(0.01, 0.0)).r - ring) * 2.2, 0.0);
      #endif
      #ifdef FLOW
        wet = mix(veil * 0.6, 1.0, cover) * (1.0 - 0.6 * mud);
      #else
        wet = 0.5 + 0.5 * min(vForm.y, 1.0);
      #endif
    } else if (vForm.x > 2.5) { alb = mix(vec3(0.13, 0.085, 0.05), vec3(0.24, 0.17, 0.1), h); bump *= 0.5; }
    else if (vForm.x < 0.5) {
      // broken stone, each piece a little different; dust has settled on top, grit has been washed against its foot
      alb = mix(vec3(dot(alb, vec3(0.3, 0.55, 0.15))), alb, 0.72) * (0.95 + 0.4 * vForm.z);
      alb = mix(alb, vec3(0.3, 0.245, 0.185) * (0.55 + 0.6 * h), smoothstep(0.55, 0.95, n.y) * 0.5);
      alb *= mix(vec3(0.62, 0.58, 0.55), vec3(1.0), smoothstep(0.02, 0.3, vForm.y + (h - 0.5) * 0.25));
      bump *= 1.15;
    }
    else if (vForm.x > 1.5) {
      // still water behind a rim of lime
      vec2 rip = texture2D(uNoiseTex, vW.xz * 0.35 + uTime * 0.012).rg - texture2D(uNoiseTex, vW.xz * 0.31 - uTime * 0.01).gr;
      alb = mix(vec3(0.03, 0.09, 0.09), vec3(0.09, 0.19, 0.17), h * 0.6); bump = vec3(rip.x, 0.0, rip.y) * 0.22; wet = 2.4;
    }
  #else
    // lime that has run down the walls in veils
    float veil = smoothstep(0.56, 0.76, runs(bw, 0.085, 0.017, 0.4).b * 0.8 + 0.25 * macro.r) * (1.0 - smoothstep(0.35, 0.8, abs(n.y)));
    alb = mix(alb, vec3(0.6, 0.5, 0.37) * (0.5 + 0.7 * h), veil * 0.42);
    wet = veil * 0.6;
    // puddles in the hollows of the floor
    float pud = smoothstep(0.9, 0.97, n.y) * smoothstep(0.6, 0.67, texture2D(uNoiseTex, vW.xz * 0.043 + 0.17).r - h * 0.09);
    alb = mix(alb, alb * vec3(0.34, 0.37, 0.38), pud); bump *= 1.0 - 0.94 * pud; wet = mix(wet, 2.4, pud);
  #endif
  // green where daylight reaches
  float moss = smoothstep(0.1, 0.55, vSky) * smoothstep(0.46, 0.7, macro.b * 0.75 + texture2D(uNoiseTex, vW.xz * 0.11 + vW.y * 0.07).r * 0.4 + h * 0.2) * smoothstep(-0.3, 0.5, n.y);
  #ifdef MOUTH
    moss *= 1.0 - 0.8 * rim;
  #endif
  alb = mix(alb, vec3(0.1, 0.15, 0.05) * (0.6 + 0.8 * h), moss * 0.62);
  vec3 N = normalize(n + bump);

  // torches gutter: the baked light breathes a little, differently from place to place
  float fl = 0.93 + 0.07 * sin(uTime * 9.0 + vW.x * 0.37 + 1.7 * sin(uTime * 5.3 + vW.z * 0.41 + vW.y * 0.3));
  vec3 baked = mix(vec3(dot(vLight, vec3(0.3, 0.5, 0.2))), vLight, uTune.y) * uTune.x * mix(0.18, 1.0, uEyes);
  alb *= uTune.z;
  vec3 light = baked * fl * (0.82 + 0.3 * h);
  light += uDayLight * vSky * (0.75 + 0.25 * N.y);
  light += lampLight(vW, N, 0.35 + 0.65 * vAo) + wakeLight(vW, N) * (0.35 + 0.65 * vAo);
  #ifndef FORM
    if (vGlow.x > 0.0 && uWake.x > 0.0) light += wakeHue(vGlow.y * 255.0) * vGlow.x * wakeOn(vGlow.y * 255.0) * 3.2 * (0.4 + 0.6 * max(dot(N, n), 0.0));
  #endif
  vec3 col = alb * light;
  // damp rock glints in the lamp
  vec3 V = normalize(uCamPos - vW), Ld = normalize(uLampPos - vW);
  float spec = pow(max(dot(N, normalize(V + Ld)), 0.0), 34.0);
  col += uLampColor * uGlint * spec * 0.05 * clamp(1.0 - distance(uLampPos, vW) / 9.0, 0.0, 1.0) * (0.3 + bed + wet * 1.6);
  // and wet stone and water take on the light of the torches, most at a slant
  float slant = pow(clamp(1.0 - max(dot(N, V), 0.0), 0.0, 1.0), 4.0);
  col += (baked * fl + uDayLight * vSky * 0.6) * wet * (0.012 + 0.16 * slant) * (0.5 + 0.9 * h);
  col = caveFog(col, vW, vSky);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** An old picture, laid over the very triangles of the rock it was painted on. */
const MURAL_VERT = /* glsl */ `
attribute vec4 aN;
attribute vec4 aLight;
varying vec3 vW;
varying vec3 vN;
varying vec3 vLight;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vN = aN.xyz; vLight = aLight.rgb * aLight.rgb * 8.0; vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const MURAL_FRAG = /* glsl */ `
${GLSL_COMMON}
${LIT}
uniform sampler2D tMural;
uniform vec3 uAt;
uniform vec4 uFace;      // direction into the passage (x, z), width, which picture
varying vec3 vW;
varying vec3 vN;
varying vec3 vLight;
void main() {
  vec3 d = vW - uAt, n = normalize(vN);
  vec2 uv = vec2(dot(d.xz, vec2(uFace.y, -uFace.x)) / uFace.z + 0.5, d.y / (uFace.z * 0.5) + 0.5);
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0 || abs(dot(d.xz, uFace.xy)) > 1.6 || dot(n.xz, uFace.xy) < 0.2) discard;
  vec4 ink = texture2D(tMural, vec2(uv.x, (uv.y + ${(PICTURES - 1).toFixed(1)} - uFace.w) / ${PICTURES.toFixed(1)}));
  // flaked and faded, but still there
  float wear = texture2D(uNoiseTex, vW.xy * 0.6 + vW.zy * 0.47).r * 0.6 + texture2D(uNoiseTex, vW.zy * 2.1 + vW.xy * 1.7).g * 0.4;
  float a = ink.a * smoothstep(0.1, 0.42, wear) * 0.9;
  if (a < 0.02) discard;
  vec3 light = mix(vec3(dot(vLight, vec3(0.3, 0.5, 0.2))), vLight, uTune.y) * uTune.x * 1.25;
  light += lampLight(vW, n, 1.0);
  vec3 col = caveFog(ink.rgb / max(ink.a, 0.01) * light * uTune.z, vW, 0.0);
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Wooden and iron things in the cave: ladders, torch holders, signposts. Lit by the light found at each corner when they were built. */
const PROP_VERT = /* glsl */ `
#ifdef LETTERS
varying vec2 vUv;
#else
attribute vec4 aStuff;
varying vec4 vStuff;
#endif
#ifdef MANY
attribute vec4 iAt;           // where, and which way it looks
attribute vec4 iAmb;          // the light there: all of it, the strongest single one, where that comes from; and the sky
attribute vec3 iKey;
attribute vec3 iDir;
#else
attribute vec4 aLit;
#endif
varying vec3 vW;
varying vec3 vN;
varying vec3 vLight;
varying float vSky;
void main() {
  #ifdef MANY
    float c = cos(iAt.w), s = sin(iAt.w);
    mat3 turn = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
    vec4 w = vec4(turn * position + iAt.xyz, 1.0);
    vW = w.xyz; vN = turn * normal; vSky = iAmb.a;
    vLight = (iAmb.rgb - iKey) * 0.45 + iKey * (0.3 + 0.7 * max(dot(vN, iDir), 0.0));
  #else
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz; vN = normal; vLight = aLit.rgb; vSky = aLit.a;
  #endif
  #ifdef LETTERS
    vUv = uv;
  #else
    vStuff = aStuff;
  #endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const PROP_FRAG = /* glsl */ `
${GLSL_COMMON}
${LIT}
#ifdef LETTERS
uniform sampler2D tText;
varying vec2 vUv;
#else
varying vec4 vStuff;
#endif
varying vec3 vW;
varying vec3 vN;
varying vec3 vLight;
varying float vSky;
void main() {
  vec3 n = normalize(vN);
  #ifdef LETTERS
    float ink = texture2D(tText, vUv).a;
    if (ink < 0.35) discard;
    vec3 alb = vec3(0.82, 0.74, 0.56);
  #else
    // grain along the length of the piece is not known here: streaks from two slow noises read as weathered wood
    float a = texture2D(uNoiseTex, vec2(vW.y * 0.21 + vW.x * 0.6, vW.z * 2.3 + vW.x * 1.9)).r;
    float b = texture2D(uNoiseTex, vec2((vW.x + vW.z) * 3.1, vW.y * 0.9)).g;
    vec3 alb = vStuff.rgb * mix(1.0, 0.45 + 0.75 * a + 0.45 * b, vStuff.a);
  #endif
  vec3 light = mix(vec3(dot(vLight, vec3(0.3, 0.5, 0.2))), vLight, uTune.y) * uTune.x + 0.012;
  light += uDayLight * vSky * (0.75 + 0.25 * n.y) + lampLight(vW, n, 1.0);
  vec3 V = normalize(uCamPos - vW), Ld = normalize(uLampPos - vW);
  float spec = pow(max(dot(n, normalize(V + Ld)), 0.0), 24.0) * clamp(1.0 - distance(uLampPos, vW) / 8.0, 0.0, 1.0);
  vec3 col = alb * light + uLampColor * spec * 0.03;
  gl_FragColor = vec4(caveFog(col, vW, vSky), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function hsl(h: number, s: number, l: number): THREE.Color { return new THREE.Color().setHSL(h, s, l); }

/**
 * 回声洞: the cave inside the mountain. Draws the rock (meshed and lit by tools/cave/bake.mjs), the torches, crystals,
 * glow-worms, stalactites, water and ladders, opens the ground at the mouths, and while the player is inside
 * takes over the ground (see Underground) and the light.
 */
export class Cave {
  readonly group = new THREE.Group();
  readonly plan: CavePlan;
  readonly field: CaveField;
  readonly under: Underground;
  /** 0 out in the open, 1 well inside. */
  depth = 0;
  /** True when the player has just come in (for a message), cleared by whoever reads it. */
  entered = false;
  private readonly data: CaveData;
  private readonly chunks: { mesh: THREE.Mesh; centre: THREE.Vector3; radius: number }[] = [];
  private readonly lampUniforms = { uLampPos: { value: new THREE.Vector3(0, -1e4, 0) }, uLampColor: { value: new THREE.Color(0, 0, 0) }, uGlint: { value: 1 }, uDayLight: { value: new THREE.Color(1, 1, 1) }, uTune: { value: new THREE.Vector3(0.34, 0.8, 0.85) }, uEyes: { value: 0 }, ...wakeUniforms() };
  /** Balance of the lighting: baked light, saturation and albedo are in `uTune`; these are daylight (sun, sky), the lamp, and the light on the character. */
  readonly tune = { sun: 0.16, sky: 0.24, lamp: 2.4, body: 0.34, key: 0.6 };
  private readonly firefly: THREE.Sprite;
  private readonly lamp = new THREE.Vector3();
  private readonly lightGrid = new Map<number, number[]>();
  private readonly mouths: THREE.Vector3[] = [];
  private hiddenOutdoors: THREE.Object3D[] | null = null;
  private wasActive = false;
  private lampOn = 0;
  private beam: THREE.Mesh | null = null;
  /** the quartz that lights up when the cave is answered (see Echo) */
  sleepers!: Sleepers;
  private readonly amb = new THREE.Color();
  private readonly key = new THREE.Color();
  private readonly keyDir = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private readonly tmpC = new THREE.Color();

  constructor(private world: World, assets: GameAssets, terrain: Terrain) {
    const data = this.data = assets.cave;
    this.plan = buildCavePlan();
    this.field = new CaveField(this.plan.tubes, this.plan.rooms, this.plan.solids);
    this.addBodies();
    this.under = new Underground(this.field, (x, z) => world.surfaceTerrainAt(x, z), this.plan.waters);
    world.under = this.under;

    // ---- the ground opens at the mouths, and nothing grows in them
    terrain.cutHoles(data.holes.map((h) => {
      const volume = new THREE.Data3DTexture(h.vol, h.n[0], h.n[1], h.n[2]);
      volume.format = THREE.RedFormat; volume.type = THREE.UnsignedByteType;
      volume.minFilter = volume.magFilter = THREE.LinearFilter; volume.unpackAlignment = 1;
      volume.wrapS = volume.wrapT = volume.wrapR = THREE.ClampToEdgeWrapping;
      volume.needsUpdate = true;
      return { cx: h.chunk[0], cz: h.chunk[1], volume, origin: new THREE.Vector3(...h.origin), size: new THREE.Vector3(...h.size) };
    }));
    for (const h of data.holes) {
      this.mouths.push(new THREE.Vector3(...h.centre));
      world.keepClear(h.centre[0], h.centre[2], Math.sqrt(h.area) * 0.8 + 3);
    }
    this.planDressing();

    // ---- rock
    const uniforms = () => ({ ...allUniforms(), ...this.lampUniforms, tLayC: { value: assets.terrain.color }, tLayN: { value: assets.terrain.normal } });
    const rock = new THREE.ShaderMaterial({ uniforms: uniforms(), vertexShader: ROCK_VERT, fragmentShader: ROCK_FRAG });
    const rockMouth = new THREE.ShaderMaterial({ uniforms: uniforms(), vertexShader: ROCK_VERT, fragmentShader: ROCK_FRAG, defines: { MOUTH: '' } });
    const half = 8;
    for (const c of data.chunks) {
      const g = new THREE.BufferGeometry();
      const ib = new THREE.InterleavedBuffer(c.pos, 4);
      g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0));
      g.setAttribute('aAo', new THREE.InterleavedBufferAttribute(ib, 1, 3, true));
      g.setAttribute('aN', new THREE.BufferAttribute(c.nrm, 4, true));
      g.setAttribute('aLight', new THREE.BufferAttribute(c.col, 4, true));
      g.setIndex(new THREE.BufferAttribute(c.idx, 1));
      g.computeBoundingSphere(); g.computeBoundingBox();
      const centre = new THREE.Vector3(c.origin[0] + half, c.origin[1] + half, c.origin[2] + half);
      const mouth = this.mouths.some((m) => Math.abs(m.x - centre.x) < half + 16 && Math.abs(m.z - centre.z) < half + 16 && Math.abs(m.y - centre.y) < half + 30);
      const mesh = new THREE.Mesh(g, mouth ? rockMouth : rock);
      mesh.position.set(c.origin[0], c.origin[1], c.origin[2]);
      mesh.scale.setScalar(data.unit);
      mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      mesh.visible = false;
      this.group.add(mesh);
      this.chunks.push({ mesh, centre, radius: 14 });
    }

    // the cave's own lights, by 16 m cell, for lighting the player
    const L = data.lights;
    for (let i = 0; i < L.length; i += 8) {
      const R = L[i + 7];
      for (let a = Math.floor((L[i] - R) / 16); a <= Math.floor((L[i] + R) / 16); a++) for (let b = Math.floor((L[i + 2] - R) / 16); b <= Math.floor((L[i + 2] + R) / 16); b++) {
        const k = a * 4096 + b; let list = this.lightGrid.get(k);
        if (!list) { list = []; this.lightGrid.set(k, list); }
        list.push(i);
      }
    }

    this.buildMurals();
    this.buildForms(uniforms);
    this.buildTorches(assets);
    this.buildSigns(assets);
    this.buildCrystals();
    this.sleepers = new Sleepers(this.plan, this.field, this.lampUniforms, data.torches, (x, y, z) => { this.lightAt(x, y, z); return this.amb; }, GLSL_COMMON + LIT, this.lampUniforms);
    this.group.add(this.sleepers.group);
    data.chunks.forEach((c, i) => {
      const a = this.sleepers.shine(c.origin, data.unit, c.pos, c.nrm);
      if (a) this.chunks[i].mesh.geometry.setAttribute('aGlow', new THREE.BufferAttribute(a, 4, true));
    });
    this.buildWorms();
    this.buildWater(assets);
    this.buildBeam();
    this.buildAir();

    // the light the player is given inside: a firefly that keeps them company
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g2 = c.getContext('2d')!, gr = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,236,170,0.85)'); gr.addColorStop(0.5, 'rgba(255,190,90,0.22)'); gr.addColorStop(1, 'rgba(255,170,60,0)');
    g2.fillStyle = gr; g2.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    this.firefly = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(2.6, 2.2, 1.4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    this.firefly.scale.setScalar(0.001);
    this.group.add(this.firefly);
  }

  // ---------------------------------------------------------------- pieces
  /** What stands in the cave besides the rock is solid too: giant crystals, the larger clusters, stalagmites, columns, boulders. */
  private addBodies(): void {
    const { beams: B, crystals: C, forms: F } = this.data;
    for (let i = 0; i < B.length; i += 9) {
      const len = B[i + 6] - B[i + 7] * 0.6;
      this.field.addSolid({ kind: 'rod', x: B[i], y: B[i + 1], z: B[i + 2], r: B[i + 7] * 0.96, h: 0, to: [B[i] + B[i + 3] * len, B[i + 1] + B[i + 4] * len, B[i + 2] + B[i + 5] * len] });
    }
    for (let i = 0; i < C.length; i += 8) {
      const s = C[i + 3];
      if (s < 0.4) continue;
      this.field.addSolid({ kind: 'rod', x: C[i], y: C[i + 1], z: C[i + 2], r: s * 0.34, h: 0, to: [C[i] + C[i + 5] * s * 0.95, C[i + 1] + C[i + 6] * s * 0.95, C[i + 2] + C[i + 7] * s * 0.95] });
    }
    for (let i = 0; i < F.length; i += FORM_STRIDE) for (const solid of formSolids(F, i)) this.field.addSolid(solid);
  }

  /** Props built in place, with the cave's light at each corner worked out once. */
  private addProp(g: THREE.BufferGeometry, text?: THREE.Texture): void {
    const pos = g.attributes.position, nor = g.attributes.normal, lit = new Float32Array(pos.count * 4), c = this.tmpC;
    for (let i = 0; i < pos.count; i++) {
      const nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i);
      this.lightAt(pos.getX(i) + nx * 0.05, pos.getY(i) + ny * 0.05, pos.getZ(i) + nz * 0.05);
      const ndl = 0.3 + 0.7 * Math.max(0, nx * this.keyDir.x + ny * this.keyDir.y + nz * this.keyDir.z);
      c.copy(this.amb).sub(this.key).multiplyScalar(0.45);
      lit.set([c.r + this.key.r * ndl, c.g + this.key.g * ndl, c.b + this.key.b * ndl, this.skyAt(pos.getX(i), pos.getY(i), pos.getZ(i))], i * 4);
    }
    g.setAttribute('aLit', new THREE.BufferAttribute(lit, 4));
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...allUniforms(), ...this.lampUniforms, ...(text ? { tText: { value: text } } : {}) }, vertexShader: PROP_VERT, fragmentShader: PROP_FRAG,
      defines: text ? { LETTERS: '' } : {}, polygonOffset: !!text, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    }));
    this.group.add(mesh);
  }

  private readonly skies = new Map<string, number>();
  /** How much of the sky reaches a point near a mouth: what the bake found on the rock around it. */
  private skyAt(x: number, y: number, z: number): number {
    if (!this.mouths.some((m) => Math.abs(m.x - x) < 26 && Math.abs(m.y - y) < 26 && Math.abs(m.z - z) < 26)) return 0;
    const S = 0.6, cx = Math.round(x / S), cy = Math.round(y / S), cz = Math.round(z / S), key = `${cx},${cy},${cz}`, known = this.skies.get(key);
    if (known !== undefined) return known;
    let sum = 0, all = 0;
    for (const c of this.data.chunks) {
      const u = this.data.unit, px = (cx * S - c.origin[0]) / u, py = (cy * S - c.origin[1]) / u, pz = (cz * S - c.origin[2]) / u, r = 1.5 / u, far = 16 / u + r;
      if (px < -r || py < -r || pz < -r || px > far || py > far || pz > far) continue;
      for (let i = 0; i < c.pos.length; i += 4) {
        const d = (c.pos[i] - px) ** 2 + (c.pos[i + 1] - py) ** 2 + (c.pos[i + 2] - pz) ** 2;
        if (d < r * r) { const w = 1 - d / (r * r); sum += (Math.max(0, c.nrm[i + 3]) / 127) * w; all += w; }
      }
    }
    const sky = all ? sum / all : 0;
    this.skies.set(key, sky);
    return sky;
  }

  /** How the walls run behind the flows of stone, as pictures for their shader: eight flows to a row. */
  private wallPictures(): Record<string, THREE.IUniform> {
    const { depth, light } = this.data.skins, C = SKIN.COLS, R = SKIN.ROWS + SKIN.FLOORS, n = depth.length / (C * R), W = C * 8, H = R * Math.ceil(n / 8), d = new Float32Array(W * H), l = new Uint8Array(W * H * 4);
    for (let k = 0; k < n; k++) for (let j = 0; j < R; j++) {
      const from = (k * R + j) * C, to = ((k >> 3) * R + j) * W + (k % 8) * C;
      for (let i = 0; i < C; i++) d[to + i] = depth[from + i] / 1000;
      l.set(light.subarray(from * 4, (from + C) * 4), to * 4);
    }
    const a = new THREE.DataTexture(d, W, H, THREE.RedFormat, THREE.FloatType), b = new THREE.DataTexture(l, W, H, THREE.RGBAFormat);
    a.needsUpdate = b.needsUpdate = true;
    return { tSkin: { value: a }, tSkinLight: { value: b } };
  }

  private forms!: Forms;
  private buildForms(uniforms: () => Record<string, THREE.IUniform>): void {
    const mat = new THREE.ShaderMaterial({ uniforms: uniforms(), vertexShader: ROCK_VERT, fragmentShader: ROCK_FRAG, defines: { FORM: '', MOUTH: '' } });
    const flow = new THREE.ShaderMaterial({ uniforms: uniforms(), vertexShader: ROCK_VERT, fragmentShader: ROCK_FRAG, defines: { FORM: '', FLOW: '', MOUTH: '' } });
    Object.assign(flow.uniforms, this.wallPictures());
    this.forms = new Forms(this.data.forms, this.data.leans, mat, flow);
    this.group.add(this.forms.group);
  }

  /** The old pictures: the pieces of rock they are on, drawn once more with the paint alone. */
  private buildMurals(): void {
    const M = this.data.murals, tex = paintMurals();
    for (let i = 0; i < M.length; i += 7) {
      const at = new THREE.Vector3(M[i], M[i + 1], M[i + 2]), w = M[i + 5];
      const mat = new THREE.ShaderMaterial({
        uniforms: { ...allUniforms(), ...this.lampUniforms, tMural: { value: tex }, uAt: { value: at }, uFace: { value: new THREE.Vector4(M[i + 3], M[i + 4], w, M[i + 6]) } },
        vertexShader: MURAL_VERT, fragmentShader: MURAL_FRAG, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
      });
      const box = new THREE.Box3().setFromCenterAndSize(at, new THREE.Vector3(w + 0.5, w * 0.5, w + 0.5)), piece = new THREE.Box3();
      for (const c of [...this.chunks]) {
        piece.setFromCenterAndSize(c.centre, new THREE.Vector3(16.5, 16.5, 16.5));
        if (c.radius !== 14 || !piece.intersectsBox(box)) continue;
        const mesh = new THREE.Mesh(c.mesh.geometry, mat);
        mesh.matrixAutoUpdate = false; mesh.matrix.copy(c.mesh.matrix); mesh.visible = false; mesh.renderOrder = 1;
        this.group.add(mesh);
        this.chunks.push({ mesh, centre: at, radius: 40 - DRAW });
      }
    }
  }

  private holders: { at: Float32Array; data: THREE.InstancedInterleavedBuffer; g: THREE.InstancedBufferGeometry; from: THREE.Vector3 } | null = null;
  /** Only the torch holders near by are drawn; further off one sees the flame alone. */
  private nearHolders(cam: THREE.Vector3): void {
    const h = this.holders;
    if (!h || h.from.distanceToSquared(cam) < 16) return;
    h.from.copy(cam);
    let n = 0;
    for (let i = 0; i < h.at.length; i += 14) if ((h.at[i] - cam.x) ** 2 + (h.at[i + 1] - cam.y) ** 2 + (h.at[i + 2] - cam.z) ** 2 < 48 * 48) (h.data.array as Float32Array).set(h.at.subarray(i, i + 14), n++ * 14);
    h.g.instanceCount = n;
    h.data.needsUpdate = true;
  }

  private buildTorches(assets: GameAssets): void {
    const T = this.data.torches, n = T.length / 5;
    if (!n) return;
    const at = new Float32Array(n * 14);
    // flame and glow: two upright cards per torch
    const quad = new THREE.PlaneGeometry(1, 1); quad.translate(0, 0.5, 0);
    const fg = new THREE.InstancedBufferGeometry();
    fg.index = quad.index; fg.setAttribute('position', quad.attributes.position); fg.setAttribute('uv', quad.attributes.uv);
    const tips: number[] = [];
    const base = new Float32Array(n * 2 * 3), info = new Float32Array(n * 2 * 4);
    for (let i = 0; i < n; i++) {
      const o = i * 5, nx = T[o + 3], nz = T[o + 4];
      // lit from the air in front of it
      this.lightAt(T[o] + nx * 0.25, T[o + 1] + 0.2, T[o + 2] + nz * 0.25);
      at.set([T[o] - nx * 0.05, T[o + 1], T[o + 2] - nz * 0.05, Math.atan2(nx, nz), ...this.amb.toArray(), this.skyAt(T[o], T[o + 1], T[o + 2]), ...this.key.toArray(), ...this.keyDir.toArray()], i * 14);
      const fx = T[o] + nx * 0.4, fy = T[o + 1] + 0.56, fz = T[o + 2] + nz * 0.4, seed = (i * 0.618) % 1;
      base.set([fx, fy, fz, fx, fy + 0.12, fz], i * 6);
      info.set([seed, 0.36, 0.66, 0, seed, 1.7, 1.7, 1], i * 8);
      tips.push(fx, fy, fz);
    }
    fg.setAttribute('aBase', new THREE.InstancedBufferAttribute(base, 3));
    fg.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 4));
    fg.instanceCount = n * 2;
    const flames = new THREE.Mesh(fg, new THREE.ShaderMaterial({
      uniforms: { uTime: G.uTime, uNoiseTex: G.uNoiseTex },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec3 aBase; attribute vec4 aInfo;
        varying vec2 vUv; varying float vSeed; varying float vKind;
        void main() {
          vUv = uv; vSeed = aInfo.x; vKind = aInfo.w;
          vec3 toCam = normalize(cameraPosition - aBase);
          vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), toCam));
          vec3 upv = vKind > 0.5 ? cross(toCam, right) : vec3(0.0, 1.0, 0.0);
          vec3 p = aBase + right * position.x * aInfo.y + upv * (position.y - vKind * 0.5) * aInfo.z + toCam * 0.06;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform sampler2D uNoiseTex;
        varying vec2 vUv; varying float vSeed; varying float vKind;
        void main() {
          float t = uTime * 1.5 + vSeed * 17.0;
          if (vKind > 0.5) {         // the glow round the flame
            float r = length(vUv - 0.5) * 2.0;
            float a = pow(max(1.0 - r, 0.0), 2.6) * (0.2 + 0.035 * sin(t * 6.0) + 0.02 * sin(t * 13.7));
            gl_FragColor = vec4(vec3(1.0, 0.52, 0.16) * 1.5, a);
          } else {
            // three tongues that lick upwards at their own pace, joined at the root
            float y = vUv.y, heat = 0.0;
            for (int k = 0; k < 3; k++) {
              float fk = float(k), s = vSeed * 7.0 + fk * 0.37;
              float sway = (texture2D(uNoiseTex, vec2(s, y * 0.22 - t * (0.3 + 0.07 * fk))).r - 0.5) * 1.5 * y;
              float tall = 0.62 + 0.55 * texture2D(uNoiseTex, vec2(s + 0.5, t * 0.21)).g - 0.14 * fk;
              float q = clamp(y / tall, 0.0, 1.0), x = (vUv.x - 0.5) * 2.0 + sway + (fk - 1.0) * 0.26 * smoothstep(0.0, 0.35, y);
              float wd = 0.5 * sqrt(q + 0.03) * (1.0 - q) * 1.9 + 0.02;
              heat = max(heat, smoothstep(wd, wd * 0.15, abs(x)) * (1.0 - q * q));
            }
            heat *= smoothstep(0.0, 0.07, y);
            float core = smoothstep(0.45, 1.0, heat) * (1.0 - 0.75 * y);
            vec3 col = mix(vec3(0.95, 0.13, 0.015), vec3(1.0, 0.42, 0.07), smoothstep(0.1, 0.55, heat));
            col = mix(col, vec3(1.0, 0.8, 0.42), core) * (1.0 + 1.3 * core);
            col += vec3(0.05, 0.12, 0.5) * smoothstep(0.16, 0.0, y) * heat;
            gl_FragColor = vec4(col, smoothstep(0.02, 0.4, heat));
          }
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    flames.frustumCulled = false;
    flames.renderOrder = 4;
    this.group.add(flames, fx.embers(tips));
    const src = props.model(assets, 'caveTorch', true), g = new THREE.InstancedBufferGeometry(), data = new THREE.InstancedInterleavedBuffer(new Float32Array(at.length), 14).setUsage(THREE.DynamicDrawUsage);
    g.index = src.index; for (const k of ['position', 'normal', 'aStuff']) g.setAttribute(k, src.getAttribute(k));
    [['iAt', 4, 0], ['iAmb', 4, 4], ['iKey', 3, 8], ['iDir', 3, 11]].forEach(([k, size, from]) => g.setAttribute(k as string, new THREE.InterleavedBufferAttribute(data, size as number, from as number)));
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...allUniforms(), ...this.lampUniforms }, vertexShader: PROP_VERT, fragmentShader: PROP_FRAG, defines: { MANY: '' } }));
    mesh.frustumCulled = false;
    g.instanceCount = 0;
    this.group.add(mesh);
    this.holders = { at, data, g, from: new THREE.Vector3(1e6, 0, 0) };
  }

  /** Crystals large and small: dark and deep at the root, gathering light towards the tip, with veils and flaws inside. */
  private buildCrystals(): void {
    const { crystals: C, beams: B, fungi: F } = this.data;
    const crystal = new THREE.ShaderMaterial({
      uniforms: { ...allUniforms(), ...this.lampUniforms },
      vertexShader: /* glsl */ `
        attribute float aH; attribute float aE;
        varying vec3 vN; varying vec3 vW; varying vec3 vC; varying float vH; varying float vE; varying vec3 vP;
        void main() {
          mat3 m = mat3(instanceMatrix);
          vec4 w = instanceMatrix * vec4(position, 1.0);
          vW = w.xyz; vN = normalize(m * (normal / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2])))); vC = instanceColor; vH = aH; vE = aE;
          vP = vec3(position.x * length(m[0]), position.y * length(m[1]), position.z * length(m[2]));
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        ${GLSL_COMMON}
        ${LIT}
        uniform vec4 uFlare;
        varying vec3 vN; varying vec3 vW; varying vec3 vC; varying float vH; varying float vE; varying vec3 vP;
        void main() {
          vec3 n = normalize(vN), v = normalize(uCamPos - vW);
          float ndv = abs(dot(n, v)), rim = pow(1.0 - ndv, 3.0);
          // look a little way into the stone: the same veils slide against each other as the eye moves
          vec3 r = refract(-v, n, 0.65);
          vec3 a = vP * 0.8 + r * 0.3, b = vP * 1.4 + r * 0.8;
          float veil = texture2D(uNoiseTex, vec2(a.x * 0.42 + a.z * 0.31, a.y * 0.07)).r;
          float deep = texture2D(uNoiseTex, vec2(b.z * 0.36 - b.x * 0.2 + 0.4, b.y * 0.045)).g;
          float flaw = texture2D(uNoiseTex, vec2(b.y * 0.1 + b.x * 0.4, b.z * 0.45 + b.y * 0.06)).r;
          float cracks = smoothstep(0.018, 0.0, abs(flaw - 0.52)) * smoothstep(0.45, 0.6, deep);
          float pulse = 0.88 + 0.12 * sin(uTime * 0.7 + vW.x * 0.9 + vW.z * 0.7 - vH * 3.0);
          // dark where it leaves the rock, clear and bright towards the point; every facet turns a different way to the light
          float grow = smoothstep(0.0, 0.95, vH), facet = 0.5 + 0.5 * dot(n, normalize(vec3(0.35, 0.75, -0.5)));
          float glow = (0.02 + 0.16 * grow + 0.8 * grow * smoothstep(0.42, 0.72, veil) * (0.4 + deep) + 0.4 * pow(vH, 4.0)) * mix(0.14, 1.5, facet * facet) * pulse;
          if (uFlare.w > 0.0) glow *= 1.0 + uFlare.w * (1.5 + 0.5 * sin(uTime * 1.4 - distance(vW, uFlare.xyz) * 0.5)) * smoothstep(20.0, 13.0, distance(vW, uFlare.xyz));
          vec3 tint = mix(vC, vC.gbr * 0.25 + vC * 0.9, 0.35 * deep), pale = mix(vC, vec3(1.0), 0.3);
          vec3 col = tint * glow + pale * (cracks * 0.3 * grow + smoothstep(0.93, 1.0, abs(vE)) * (0.02 + 0.32 * grow) + rim * (0.06 + 0.4 * grow));
          // the lamp shines on the faces and a little way into them
          vec3 L = normalize(uLampPos - vW);
          float reach = clamp(1.0 - distance(uLampPos, vW) / 11.0, 0.0, 1.0);
          float glint = pow(max(dot(reflect(-L, n), v), 0.0), 40.0);
          col += uLampColor * reach * (glint * 0.4 + 0.012 * (0.3 + veil) + 0.05 * max(dot(n, L), 0.0) * vC);
          gl_FragColor = vec4(caveFog(col, vW, 0.0), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), turn = new THREE.Quaternion(), v = new THREE.Vector3(), d = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number, set: (i: number) => THREE.Color) => {
      if (!n) return;
      const mesh = new THREE.InstancedMesh(geo, mat, n);
      for (let i = 0; i < n; i++) { const c = set(i); mesh.setMatrixAt(i, m); mesh.setColorAt(i, c); }
      mesh.frustumCulled = false;
      this.group.add(mesh);
    };
    const pose = (dx: number, dy: number, dz: number, spin: number) => q.setFromUnitVectors(up, d.set(dx, dy, dz).normalize()).multiply(turn.setFromAxisAngle(up, spin));
    add(props.crystals(), crystal, C.length / 8, (i) => {
      const o = i * 8;
      m.compose(v.set(C[o], C[o + 1], C[o + 2]), pose(C[o + 5], C[o + 6], C[o + 7], i * 1.9), sc.setScalar(C[o + 3]));
      return hsl(C[o + 4], 0.88, 0.5).multiplyScalar(1.15);
    });
    add(props.giantCrystal(), crystal, B.length / 9, (i) => {
      const o = i * 9;
      m.compose(v.set(B[o], B[o + 1], B[o + 2]), pose(B[o + 3], B[o + 4], B[o + 5], i * 2.3), sc.set(B[o + 7], B[o + 6], B[o + 7]));
      return hsl(B[o + 8], 0.88, 0.47);
    });
    add(props.mushroom(), new THREE.ShaderMaterial({
      uniforms: { ...allUniforms(), ...this.lampUniforms },
      vertexShader: /* glsl */ `
        attribute float aH; varying vec3 vN; varying vec3 vW; varying vec3 vC; varying float vH;
        void main() { vec4 w = instanceMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(instanceMatrix) * normal); vC = instanceColor; vH = aH; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        ${GLSL_COMMON}
        ${LIT}
        varying vec3 vN; varying vec3 vW; varying vec3 vC; varying float vH;
        void main() {
          vec3 n = normalize(vN), v = normalize(uCamPos - vW);
          float gills = exp(-pow((vH - 0.52) * 7.0, 2.0)), top = smoothstep(0.7, 1.0, vH);
          float breathe = 0.8 + 0.2 * sin(uTime * 0.8 + vW.x * 1.3 + vW.z * 1.7);
          float spots = smoothstep(0.6, 0.72, texture2D(uNoiseTex, vW.xz * 1.9 + vW.y).r) * top;
          vec3 skin = mix(vec3(0.55, 0.6, 0.56), vC * 0.45, top);
          vec3 col = vC * breathe * (1.3 * gills + 0.12 * top + 0.08 + 0.8 * spots) + vC * pow(1.0 - abs(dot(n, v)), 2.0) * 0.5;
          col += skin * lampLight(vW, n, 1.0) * 0.4;
          gl_FragColor = vec4(caveFog(col, vW, 0.0), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }), F.length / 5, (i) => {
      const o = i * 5;
      m.compose(v.set(F[o], F[o + 1], F[o + 2]), pose(Math.sin(i * 3.1) * 0.2, 1, Math.cos(i * 4.7) * 0.2, i * 1.7), sc.set(F[o + 3] * (0.85 + 0.35 * ((i * 0.618) % 1)), F[o + 3], F[o + 3] * (0.85 + 0.35 * ((i * 0.618) % 1))));
      return hsl(F[o + 4], 0.85, 0.5);
    });
  }

  /** The fall into the lake, water dripping from the roof, dust in the lamplight. */
  private buildAir(): void {
    const f = this.field, lake = this.plan.waters.find((w) => w.id === 'lake')!;
    // out of a hole in the roof, straight down into the middle of the lake: seen from every way in, and one can wade through it
    const { x, z } = this.plan.fall, top = new THREE.Vector3(x, f.ceilAbove(x, lake.level + 2, z) + 0.5, z);
    this.fallAt.set(x, lake.level + 0.5, z);
    this.group.add(fx.cascade(top, lake.level, 1.5, this.lampUniforms));
    const F = this.data.forms, drops: number[] = [], wet = ['drip', 'lake', 'tide', 'river'].map((id) => this.plan.places.find((p) => p.id === id)).filter((p) => !!p);
    for (let i = 0; i < F.length && drops.length < 4 * 170; i += FORM_STRIDE) {
      if (!FORM.stalactite.includes(F[i]) || F[i + 7] < 0.7 || !wet.some((p) => Math.hypot(p.x - F[i + 1], p.z - F[i + 3]) < p.r && Math.abs(F[i + 2] - p.y) < 14)) continue;
      const x = F[i + 1], z = F[i + 3], y = F[i + 2] - F[i + 7], floor = f.floorBelow(x, y - 0.15, z, 30);
      if (!Number.isNaN(floor) && y - floor > 1) drops.push(x, y, z, Math.max(floor, this.under.levelAt(x, z, floor)));
    }
    if (drops.length) this.group.add(fx.drips(drops));
    this.dust = fx.motes(this.lampUniforms);
    this.group.add(this.dust);
  }
  /** Where the waterfall in 镜湖 lands (for its sound). */
  readonly fallAt = new THREE.Vector3();
  private dust: THREE.Points | null = null;

  private buildWorms(): void {
    this.wormPoints(this.data.worms);
    // and again upside down in still water, the way the lake would show them
    for (const w of this.plan.waters) {
      if (w.hidden) continue;
      const W: number[] = [], c = Math.cos(w.yaw), s = Math.sin(w.yaw);
      for (let i = 0; i < this.data.worms.length; i += 3) {
        const dx = this.data.worms[i] - w.x, dz = this.data.worms[i + 2] - w.z, y = this.data.worms[i + 1];
        if (y > w.level && y < w.level + 22 && ((dx * c + dz * s) / w.rx) ** 2 + ((dz * c - dx * s) / w.rz) ** 2 < 1.3) W.push(this.data.worms[i], y, this.data.worms[i + 2]);
      }
      this.wormPoints(W, w);
    }
  }
  private wormPoints(W: number[], mirror?: { x: number; z: number; level: number; rx: number; rz: number; yaw: number }): void {
    const n = W.length / 3;
    if (!n) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(W), 3));
    const seed = new Float32Array(n);
    for (let i = 0; i < n; i++) seed[i] = (i * 0.7548) % 1;
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: G.uTime, uScale: fx.pointScale, uCamPos: G.uCamPos, uNoiseTex: G.uNoiseTex, uPool: { value: new THREE.Vector4(mirror?.x, mirror?.z, mirror?.rx, mirror?.rz) }, uPoolAt: { value: new THREE.Vector2(mirror?.level, mirror?.yaw) } },
      defines: mirror ? { MIRROR: '' } : {},
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aSeed; uniform float uScale; uniform float uTime; varying float vA;
        #ifdef MIRROR
          uniform vec3 uCamPos; uniform sampler2D uNoiseTex; uniform vec4 uPool; uniform vec2 uPoolAt;
        #endif
        void main() {
          vec3 p = position; float shown = 1.0;
          #ifdef MIRROR
            // where the line from the eye to the mirror image goes through the water; the point is drawn there, so that what stands in front hides it
            p.y = 2.0 * uPoolAt.x - p.y;
            vec3 hit = mix(uCamPos, p, (uCamPos.y - uPoolAt.x) / max(uCamPos.y - p.y, 0.01));
            vec2 sway = textureLod(uNoiseTex, hit.xz * 0.21 + uTime * 0.021, 0.0).rg - 0.5;
            hit.xz += sway * vec2(0.5, 0.9) * clamp(distance(hit, uCamPos) * 0.12, 0.1, 1.0);
            vec2 d = hit.xz - uPool.xy, e = vec2(d.x * cos(uPoolAt.y) + d.y * sin(uPoolAt.y), d.y * cos(uPoolAt.y) - d.x * sin(uPoolAt.y)) / uPool.zw;
            vec3 eye = normalize(uCamPos - hit);
            shown = step(dot(e, e), 1.0) * step(uPoolAt.x, uCamPos.y) * (0.4 + 0.6 * pow(1.0 - max(eye.y, 0.0), 2.0));
            p = hit + vec3(0.0, 0.015, 0.0);
          #endif
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          #ifdef MIRROR
            mv.z = min(mv.z, -distance(uCamPos, vec3(position.x, 2.0 * uPoolAt.x - position.y, position.z)));
          #endif
          float size = (0.06 + 0.09 * aSeed) * uScale / max(-mv.z, 0.5);
          vA = (0.55 + 0.45 * sin(uTime * (0.4 + aSeed * 0.9) + aSeed * 40.0)) * clamp(size / 1.6, 0.25, 1.0) * clamp(1.5 - (-mv.z) / 60.0, 0.0, 1.0) * shown;
          gl_PointSize = max(size, 1.6);
        }`,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          float a = pow(max(1.0 - r, 0.0), 1.6) * vA;
          gl_FragColor = vec4(vec3(0.2, 0.95, 1.0) * 3.4, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const pts = new THREE.Points(g, mat);
    pts.frustumCulled = false;
    pts.renderOrder = 3;
    this.group.add(pts);
  }

  private buildWater(assets: GameAssets): void {
    for (const w of this.plan.waters) {
      if (w.hidden) continue;
      const geo = new THREE.CircleGeometry(1, 40);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
        uniforms: { ...this.lampUniforms, uTime: G.uTime, uCamPos: G.uCamPos, uNoiseTex: G.uNoiseTex, tWaterN: { value: assets.tex.water_n }, uFall: { value: w.id === 'lake' ? new THREE.Vector3(this.plan.fall.x, this.plan.fall.z, 1.5) : new THREE.Vector3(1e4, 1e4, 1) } },
        transparent: true, depthWrite: false,
        vertexShader: /* glsl */ `varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: /* glsl */ `
          uniform float uTime; uniform vec3 uCamPos; uniform sampler2D uNoiseTex; uniform sampler2D tWaterN;
          uniform vec3 uLampPos; uniform vec3 uLampColor; uniform vec3 uFall; uniform float uEyes;
          varying vec3 vW;
          void main() {
            vec2 uv = vW.xz * 0.11;
            vec3 a = texture2D(tWaterN, uv + uTime * vec2(0.011, 0.007)).xyz * 2.0 - 1.0;
            vec3 b = texture2D(tWaterN, uv * 1.7 - uTime * vec2(0.008, 0.012)).xyz * 2.0 - 1.0;
            // rings where drops fall
            vec2 ring = vec2(0.0);
            for (int k = 0; k < 2; k++) {
              float size = k == 0 ? 3.4 : 5.1; vec2 g = vW.xz / size + float(k) * 0.37, id = floor(g);
              float h = fract(sin(dot(id, vec2(12.99, 78.23))) * 43758.5), age = fract(uTime * (0.16 + 0.1 * h) + h * 7.0) * 2.2;
              vec2 c = (fract(g) - 0.5 - (vec2(h, fract(h * 7.3)) - 0.5) * 0.4) * size; float d = length(c);
              ring += (c / max(d, 0.05)) * sin((d - age * 0.9) * 17.0) * smoothstep(0.32, 0.0, abs(d - age * 0.9)) * max(1.0 - age, 0.0) * smoothstep(size * 0.3, size * 0.2, d) * 2.4;
            }
            vec3 N = normalize(vec3(a.x + b.x + ring.x, 5.0, a.y + b.y + ring.y));
            vec3 V = normalize(uCamPos - vW);
            float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
            // still black water: it shows the lamp, and the glow-worms on the roof like stars
            vec3 L = uLampPos - vW; float d2 = dot(L, L);
            float spec = pow(max(dot(N, normalize(normalize(L) + V)), 0.0), 260.0) / (1.0 + d2 * 0.05);
            // the roof in the water: rock in the faint light of the glow-worms, taken where the reflected ray meets it
            vec3 R = reflect(-V, N); vec2 at = vW.xz + R.xz * min(9.0 / max(R.y, 0.12), 26.0);
            float rock = texture2D(uNoiseTex, at * 0.05).r * 0.6 + texture2D(uNoiseTex, at * 0.21).g * 0.4;
            // the white column of the fall, broken up by the ripples
            vec2 to = uFall.xy - vW.xz, way = normalize(R.xz + vec2(1e-4));
            float side = abs(to.x * way.y - to.y * way.x), high = dot(to, way) * R.y / max(length(R.xz), 0.05);
            float fall = smoothstep(uFall.z, uFall.z * 0.4, side + N.x * 6.0 * (0.5 - rock)) * step(0.0, dot(to, way)) * smoothstep(12.0, 8.0, high) * (0.5 + 0.7 * rock);
            float foam = smoothstep(uFall.z * 2.1, uFall.z * 0.8, length(to * vec2(1.0, 1.3)) + (texture2D(uNoiseTex, vW.xz * 0.6 - normalize(to) * uTime * -0.12).r - 0.5) * 2.2);
            vec3 roof = mix(vec3(0.004, 0.012, 0.011), vec3(0.05, 0.12, 0.085), smoothstep(0.3, 0.75, rock));
            vec3 col = mix(vec3(0.004, 0.03, 0.036), roof, 0.15 + 0.8 * fres) + uLampColor * spec * 0.22;
            col += vec3(0.25, 0.6, 0.6) * smoothstep(0.02, 0.12, length(ring)) * 0.05 + vec3(0.3, 0.62, 0.64) * (fall * (0.1 + 0.6 * fres) + foam * 0.55);
            col += uLampColor * 0.02 / (1.0 + d2 * 0.05);
            gl_FragColor = vec4(col * mix(0.15, 1.0, uEyes), mix(0.55, 0.96, fres));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }));
      mesh.position.set(w.x, w.level, w.z);
      mesh.rotation.y = -w.yaw;
      mesh.scale.set(w.rx, 1, w.rz);
      mesh.renderOrder = 2;
      this.group.add(mesh);
    }
  }

  /** Daylight falling down the summit shaft into 天光厅. */
  private buildBeam(): void {
    const sky = this.plan.mouths.find((m) => m.shaft), hole = this.data.holes.find((h) => h.id === sky?.id);
    if (!sky || !hole) return;
    const floor = this.field.floorBelow(sky.x, hole.centre[1] - 12, sky.z, 60), top = hole.centre[1], h = top - floor;
    const geo = new THREE.CylinderGeometry(1.9, 3.1, h, 28, 1, true);
    this.beam = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { uCamPos: G.uCamPos, uColor: { value: new THREE.Color() }, uTop: { value: top }, uTime: G.uTime, uNoiseTex: G.uNoiseTex },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `varying vec3 vW; varying vec3 vN; varying float vY; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vY = uv.y; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uCamPos; uniform vec3 uColor; uniform float uTime; uniform float uTop; uniform sampler2D uNoiseTex;
        varying vec3 vW; varying vec3 vN; varying float vY;
        void main() {
          float facing = abs(dot(normalize(vN), normalize(uCamPos - vW)));
          float dust = 0.7 + 0.6 * texture2D(uNoiseTex, vec2(atan(vN.z, vN.x) * 0.6, vW.y * 0.03 - uTime * 0.01)).r;
          float a = pow(facing, 1.6) * (0.25 + 0.75 * vY) * smoothstep(0.0, 0.12, vY) * smoothstep(1.0, 0.8, vY) * smoothstep(2.0, -4.0, uCamPos.y - uTop) * dust * 0.05;
          gl_FragColor = vec4(uColor, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.beam.position.set(sky.x, floor + h / 2, sky.z);
    this.beam.renderOrder = 5;
    this.group.add(this.beam);
  }

  // ---------------------------------------------------------------- outside
  private readonly rocks: { asset: string; x: number; z: number; yaw: number; scale: number; sink: number }[] = [];
  private readonly boards: { x: number; z: number; yaw: number; text: string; sub: string }[] = [];

  /** Boulders either side of each mouth and a board that says where it leads. Decided now, so the plants keep off. */
  private planDressing(): void {
    const w = this.world;
    const SIGN: Record<string, [string, string]> = {
      main: ['回声洞', '大洞口 · 山里还有六个出口'], tide: ['潮音洞', '回声洞北口 · 千回梯上山腰'], pine: ['听松洞', '回声洞西口 · 通滴水厅'],
      gully: ['溪谷洞', '回声洞南口 · 盘云梯通峰顶'], east: ['东坡洞', '回声洞东口 · 通晶洞'],
    };
    let seed = 23;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (const m of this.plan.mouths) {
      if (m.shaft || !SIGN[m.id]) continue;
      // which way is out: away from the passage a few metres in
      let inner: { x: number; z: number } | null = null, bd = 1e9;
      for (const path of this.plan.paths) for (const a of path.pts) {
        const d = Math.abs(Math.hypot(a.x - m.x, a.z - m.z) - 8) + Math.abs(a.y - m.y) * 0.4;
        if (d < bd && w.surfaceTerrainAt(a.x, a.z) > a.y + 3) { bd = d; inner = a; }
      }
      if (!inner) continue;
      let ox = m.x - inner.x, oz = m.z - inner.z; const l = Math.hypot(ox, oz); ox /= l; oz /= l;
      const sx = -oz, sz = ox;
      const hole = (x: number, z: number) => this.under.holeAt(x, z) || this.field.sdf(x, w.surfaceTerrainAt(x, z) + 0.8, z) < 0.6;
      for (const sg of [-1, 1]) {
        for (let k = 0; k < 3; k++) {
          const side = 3.3 + k * 1.5 + rnd() * 0.8, fwd = 0.5 - k * 1.3 + rnd() * 1.6;
          const x = m.x + sx * sg * side + ox * fwd, z = m.z + sz * sg * side + oz * fwd;
          if (hole(x, z) || w.steepAt(x, z) < 0.8 || w.surfaceTerrainAt(x, z) > m.y + 2.5) continue;      // (on a cliff face it would hang in the air)
          const big = k === 2;
          this.rocks.push({ asset: big ? `rockL${1 + Math.floor(rnd() * 3)}` : `rockM${1 + Math.floor(rnd() * 4)}`, x, z, yaw: rnd() * 6.28, scale: big ? 0.75 + rnd() * 0.3 : 0.9 + rnd() * 0.6, sink: big ? 1.1 : 0.35 });
          w.keepClear(x, z, big ? 2.4 : 1.3);
        }
      }
      // the board stands beside the way in, facing whoever arrives
      for (const [side, fwd] of [[3.4, 5.5], [-3.4, 5.5], [4.2, 3.5], [-4.2, 3.5]]) {
        const x = m.x + sx * side + ox * fwd, z = m.z + sz * side + oz * fwd;
        if (hole(x, z) || w.steepAt(x, z) < 0.8 || w.surfaceTerrainAt(x, z) < 0.6) continue;
        this.boards.push({ x, z, yaw: Math.atan2(ox, oz), text: SIGN[m.id][0], sub: SIGN[m.id][1] });
        w.keepClear(x, z, 1.4);
        break;
      }
    }
  }

  /** Hand the outdoor pieces to the dressing (which draws and culls them). Call before `dressing.build()`. */
  dress(dressing: Dressing): void {
    for (const r of this.rocks) if (dressing.has(r.asset)) dressing.place(r.asset, r.x, r.z, r.yaw, { scale: r.scale, sink: r.sink, far: 260 });
    for (const b of this.boards) {
      if (!dressing.has('noticeBoard')) break;
      dressing.place('noticeBoard', b.x, b.z, b.yaw, { solid: 'post', far: 160 });
      dressing.label(b.text, b.x + Math.sin(b.yaw) * 0.06, this.world.surfaceTerrainAt(b.x, b.z) + 1.4, b.z + Math.cos(b.yaw) * 0.06, b.yaw, 1.4, 0.95, { color: '#f4ead2', sub: b.sub });
    }
  }

  /** Stand the ladders up and make them climbable. Call after the trail's own ladders are registered. */
  attach(route: Route, assets: GameAssets): void {
    const parts: THREE.BufferGeometry[] = [];
    for (const L of this.data.ladders) {
      const foot = new THREE.Vector3(...L.foot), head = new THREE.Vector3(...L.head), exit = new THREE.Vector3(...L.exit);
      const l = route.addLadder(foot, head, exit, L.side);
      l.byHand = L.id === 'well' || L.id === 'sky';      // these stand in the middle of a passage and of a hall
      route.setRungs(l, 0.08, 0.3, 0.88, 1);                // (as `props.ladder` draws them)
      this.ladders.push(l);
      l.speed = head.y - foot.y > 20 ? 3.6 : 2.6;
      parts.push(props.ladder(foot, head, new THREE.Vector3(-Math.sin(l.fixed!), 0, Math.cos(l.fixed!))));
    }
    if (parts.length) this.addProp(mergeGeometries(parts)!);
  }

  /** Signposts where the passages meet, set against the wall that is farthest from any way on. */
  readonly signsAt: { x: number; y: number; z: number; jx: number; jz: number }[] = [];
  private buildSigns(assets: GameAssets): void {
    const texts = [...new Set(this.plan.signs.flatMap((s) => s.boards.map((b) => b.text)))], posts: THREE.BufferGeometry[] = [], letters: THREE.BufferGeometry[] = [];
    const post = props.model(assets, 'cavePost'), arm = props.model(assets, 'caveArm');
    const cv = document.createElement('canvas'), H = 64;
    cv.width = 300; cv.height = texts.length * H;
    const g = cv.getContext('2d')!;
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    texts.forEach((t, i) => {
      let size = 46;
      const font = (px: number) => { g.font = `700 ${px}px "Noto Serif SC", "Songti SC", "STKaiti", "KaiTi", "SimSun", serif`; };
      font(size); size *= Math.min(1, 284 / g.measureText(t).width); font(size);
      g.fillText(t, 150, (i + 0.53) * H);
    });
    const tex = new THREE.CanvasTexture(cv);
    tex.anisotropy = 8;
    for (const s of this.plan.signs) {
      const dirs = s.boards.map((b) => {
        const pts = this.plan.paths.find((p) => p.id === b.path)!.pts;
        let at = 0;
        pts.forEach((p, i) => { const d = (p.x - s.x) ** 2 + (p.z - s.z) ** 2 + (p.y - s.y) ** 2, e = pts[at]; if (d < (e.x - s.x) ** 2 + (e.z - s.z) ** 2 + (e.y - s.y) ** 2) at = i; });
        const to = pts[THREE.MathUtils.clamp(at + b.way * 3, 0, pts.length - 1)], l = Math.hypot(to.x - s.x, to.z - s.z) || 1;
        return { x: (to.x - s.x) / l, z: (to.z - s.z) / l, row: texts.indexOf(b.text) };
      });
      let best = { score: -9, x: s.x, z: s.z };
      for (let k = 0; k < 24; k++) {
        const a = k * 0.2618, c = Math.cos(a), t = Math.sin(a), room = this.field.ray(s.x, s.y + 1.2, s.z, c, 0, t, 9, 0.05), d = Math.min(room - 0.85, 4.2);
        if (d < 1.1) continue;
        const f = this.field.floorBelow(s.x + c * d, s.y + 1.2, s.z + t * d, 4);
        if (Number.isNaN(f) || Math.abs(f - s.y) > 0.9) continue;
        const score = -Math.max(...dirs.map((q) => q.x * c + q.z * t)) + d * 0.08;
        if (score > best.score) best = { score, x: s.x + c * d, z: s.z + t * d };
      }
      const y = this.field.floorBelow(best.x, s.y + 1.2, best.z, 4);
      posts.push(props.signpost(post, arm, best.x, y, best.z, dirs, texts.length, letters));
      this.field.addSolid({ kind: 'rod', x: best.x, y, z: best.z, r: 0.1, h: 0, to: [best.x, y + 1.9, best.z] });
      this.signsAt.push({ x: best.x, y, z: best.z, jx: s.x, jz: s.z });
    }
    this.addProp(mergeGeometries(posts)!);
    this.addProp(mergeGeometries(letters)!, tex);
  }

  // ---------------------------------------------------------------- every frame
  /** Is the player underground? Call first thing in a frame, before anything asks the world about the ground. */
  /** `driving`: in a car, boat or helicopter, which keep to the island's surface. */
  track(pos: THREE.Vector3, driving = false): void {
    if (driving) this.under.active = false; else this.under.track(pos.x, pos.y, pos.z);
    if (this.under.active && !this.wasActive) this.entered = true;
    this.wasActive = this.under.active;
  }

  /** The light of the cave at a point in its air, without shadows: ambient colour, and the strongest single light. */
  private lightAt(x: number, y: number, z: number): void {
    const L = this.data.lights, list = this.lightGrid.get(Math.floor(x / 16) * 4096 + Math.floor(z / 16));
    this.amb.setRGB(0, 0, 0); this.key.setRGB(0, 0, 0); this.keyDir.set(0, 1, 0);
    let best = 0;
    if (list) for (const i of list) {
      const dx = L[i] - x, dy = L[i + 1] - y, dz = L[i + 2] - z, d2 = dx * dx + dy * dy + dz * dz, R = L[i + 7];
      if (d2 > R * R) continue;
      const win = 1 - (d2 / (R * R)) ** 2, att = (win * win) / (1 + d2 / (L[i + 6] * L[i + 6]));
      this.amb.r += L[i + 3] * att; this.amb.g += L[i + 4] * att; this.amb.b += L[i + 5] * att;
      const s = (L[i + 3] + L[i + 4] + L[i + 5]) * att;
      if (s > best) { best = s; this.key.setRGB(L[i + 3] * att, L[i + 4] * att, L[i + 5] * att); this.keyDir.set(dx, dy, dz).normalize(); }
    }
  }

  /**
   * Draw distance, the player's lamp, and the light on everything that is not rock (the character, what they carry).
   * Call after the sky has set the sun for this frame: inside, the sun and sky light are swapped for the cave's.
   */
  update(dt: number, time: number, player: { pos: THREE.Vector3; yaw: number }, camera: THREE.PerspectiveCamera, sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight, scene: THREE.Scene, viewportH: number, lantern?: { level: number; flame: THREE.Vector3 }): void {
    const p = player.pos, cam = camera.position, active = this.under.active;
    let near = Infinity;
    for (const m of this.mouths) near = Math.min(near, m.distanceTo(p));
    const want = active ? THREE.MathUtils.smoothstep(near, 3, 24) : 0;
    this.depth += (want - this.depth) * (1 - Math.exp(-dt * 5));
    if (!active && this.depth < 0.01) this.depth = 0;
    const eyes = this.lampUniforms.uEyes;
    eyes.value += ((active ? THREE.MathUtils.smoothstep(near, 0.5, 8) : 0) - eyes.value) * (1 - Math.exp(-dt * 2.5));

    this.sleepers.update(dt, p);
    this.sleepers.show(active, cam, DRAW);

    // rock: only what is near enough to be seen; nothing at all when the player is far from every mouth
    let camNear = Infinity;
    for (const m of this.mouths) camNear = Math.min(camNear, m.distanceTo(cam));
    const show = active || camNear < 150;
    this.group.visible = show;
    if (show) {
      for (const c of this.chunks) c.mesh.visible = c.centre.distanceTo(cam) < DRAW + c.radius;
      this.forms.update(camera);
      this.nearHolders(cam);
    }

    // the firefly: at the shoulder, wandering a little
    this.lampOn += ((active ? 1 : 0) - this.lampOn) * (1 - Math.exp(-dt * 2.5));
    const a = time * 0.9;
    this.lamp.set(p.x + Math.cos(a) * 0.42 + Math.sin(player.yaw) * 0.15, p.y + 1.72 + Math.sin(time * 1.7) * 0.12, p.z + Math.sin(a) * 0.42 + Math.cos(player.yaw) * 0.15);
    const lampI = this.tune.lamp * this.lampOn * (0.92 + 0.08 * Math.sin(time * 7.1));
    this.lampUniforms.uLampPos.value.copy(this.lamp);
    this.lampUniforms.uLampColor.value.copy(LAMP).multiplyScalar(lampI);
    this.lampUniforms.uGlint.value = 1 - 0.7 * (lantern?.level ?? 0);
    if (lantern && lantern.level > 0) {      // the player's lantern outshines the firefly
      this.lampUniforms.uLampPos.value.lerp(lantern.flame, lantern.level);
      this.lampUniforms.uLampColor.value.multiplyScalar(1 + 1.8 * lantern.level);
    }
    this.firefly.position.copy(this.lamp);
    this.firefly.scale.setScalar(Math.max(0.001, 0.3 * this.lampOn * THREE.MathUtils.smoothstep(this.lamp.distanceTo(cam), 0.7, 2.6)));
    if (this.dust) this.dust.visible = active;
    // daylight that reaches in at the mouths: what the sun and sky are giving right now
    this.lampUniforms.uDayLight.value.copy(G.uSunColor.value).multiplyScalar(this.tune.sun).add(this.tmpC.copy(G.uAmbient.value).multiplyScalar(this.tune.sky));
    if (this.beam) (this.beam.material as THREE.ShaderMaterial).uniforms.uColor.value.copy(G.uSunColor.value).multiplyScalar(0.9).add(this.tmpC.copy(G.uAmbient.value).multiplyScalar(0.25));
    fx.pointScale.value = viewportH / (2 * Math.tan((camera.fov * Math.PI) / 360));

    // the character and whatever else uses the scene's lights: sun and sky give way to torchlight
    const d = this.depth;
    sun.shadow.intensity = 1 - d;       // the mountain overhead must not shade what the torches light
    if (d > 0) {
      this.lightAt(p.x, p.y + 1.1, p.z);
      if (this.sleepers.awake) this.sleepers.lightOn(p, this.amb);
      const lampAmb = lampI * 0.16;
      const b = this.tune.body * 0.3;
      this.tmpC.setRGB(this.amb.r * b + LAMP.r * lampAmb + 0.012, this.amb.g * b + LAMP.g * lampAmb + 0.014, this.amb.b * b + LAMP.b * lampAmb + 0.02);
      const ambI = Math.max(this.tmpC.r, this.tmpC.g, this.tmpC.b, 1e-3);
      this.tmpC.multiplyScalar(1 / ambI);
      hemi.color.lerp(this.tmpC, d);
      hemi.groundColor.lerp(this.tmpC.multiplyScalar(0.55), d);
      hemi.intensity += (ambI * 2.2 - hemi.intensity) * d;
      // the sun becomes the nearest flame (or, with none near, the firefly)
      let keyI = Math.max(this.key.r, this.key.g, this.key.b);
      if (keyI < lampI * 0.25) { this.key.copy(LAMP).multiplyScalar(lampI * 0.3); keyI = lampI * 0.3; this.keyDir.set(Math.cos(a) * 0.5, 0.8, Math.sin(a) * 0.5).normalize(); }
      this.tmpC.copy(this.key).multiplyScalar(1 / Math.max(keyI, 1e-3));
      sun.color.lerp(this.tmpC, d);
      sun.intensity += (Math.min(keyI * this.tune.key, 2.2) - sun.intensity) * d;
      const dir = this.tmp.copy(sun.position).sub(sun.target.position).normalize().lerp(this.keyDir, d).normalize();
      sun.position.copy(sun.target.position).addScaledVector(dir, 300);
    }

    // far inside, the island above is not drawn at all
    // (the sky stays, so a far mouth still shows as a patch of daylight)
    this.hideOutdoors(scene, active && near > (this.hiddenOutdoors ? 40 : 46));
  }

  private hideOutdoors(scene: THREE.Scene, hide: boolean): void {
    if (hide === !!this.hiddenOutdoors) return;
    if (!hide) { for (const o of this.hiddenOutdoors!) o.visible = true; this.hiddenOutdoors = null; return; }
    const hasLight = (o: THREE.Object3D): boolean => { let f = false; o.traverse((c) => { if ((c as THREE.Light).isLight) f = true; }); return f; };
    // never anything with a light in it: a light that goes dark rebuilds every shader (see Game.prewarm)
    this.hiddenOutdoors = scene.children.filter((o) => o.visible && o !== this.group && !this.keep.has(o) && !(o as THREE.Camera).isCamera && !hasLight(o));
    for (const o of this.hiddenOutdoors) o.visible = false;
  }
  /** Things that stay drawn when the island is hidden (the player). */
  readonly keep = new Set<THREE.Object3D>();
  /** The cave's ladders as the trail knows them, in the order of `CaveData.ladders`. */
  readonly ladders: Ladder[] = [];

  /** Name of the part of the cave the player is in, or null out of doors. */
  zoneName(p: THREE.Vector3): string | null {
    if (!this.under.active) return null;
    let best: string | null = null, bd = Infinity;
    for (const q of this.plan.places) {
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < q.r && Math.abs(p.y - q.y) < q.r * 0.6 + 6 && d / q.r < bd) { bd = d / q.r; best = q.name; }
    }
    if (best) return best;
    for (const path of this.plan.paths) for (const a of path.pts) {
      const d = Math.hypot(a.x - p.x, a.z - p.z) + Math.abs(a.y - p.y);
      if (d < bd) { bd = d; best = path.name; }
    }
    return bd < 9 && best ? best : '回声洞';
  }

  blurb(name: string): string { return this.plan.places.find((q) => q.name === name)?.blurb ?? (name === '回声洞' ? '' : '回声洞'); }
}
