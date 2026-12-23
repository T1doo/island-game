import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GameAssets } from '../core/Assets';
import { GLSL_COMMON, allUniforms } from '../render/globals';
import { WET_GLSL } from '../render/wet';
import { BROOK, BROOK_SPRING, FALL, LAKE_CENTRE, LAKE_LEVEL, lakeEdge } from './Lake';
import { LAGOON_SLIDE } from '../villa/lagoon';
import { LAKE_SLIDE } from './slides';
import { rockFoam } from './RiverTrip';
import { SPRING, resample, soften } from './Streams';
import { from, SPOUT, springBrook } from './springs/ground';
import { ALONG, bedAt, BROOK_BED, FALLS, OUT, out, OUTLET_BED, POOLS, RUN, SPRING as SEA_SPRING, type PoolPlan } from './seafall/ground';
import type { World } from './World';
import type { CaveField } from '../cave/field';

/**
 * One skin for all fresh water. A sheet carries, besides its place, a small frame of its own (`nrm` out of the water, `down`
 * along the current) and `flow`: x the time a drop has been under way, y how much white water there is, z 1 where it falls
 * freely, w 0..1 to fade it out. Every pattern is looked up by that travel time, so it is drawn out where the water
 * quickens and closes up where it slows down: a brook turns into a fall and a fall into a pool without a join.
 */
const FRESH_VERT = /* glsl */ `
  attribute vec3 nrm;
  attribute vec3 down;
  attribute vec2 across;   // metres from the middle of the stream, and -1..1 from side to side
  attribute vec4 flow;
  varying vec3 vWPos;
  varying vec3 vNrm;
  varying vec3 vDown;
  varying vec2 vAcross;
  varying vec4 vFlow;
  #ifdef BED
    attribute float bed;
    varying float vBed;
  #endif
  void main() {
    #ifdef BED
      vBed = bed;
    #endif
    vAcross = across; vFlow = flow; vNrm = nrm; vDown = down;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;

/** Light on white water. The sky of the night is deep blue; foam lit by it alone would glow like a neon tube, so it loses most of its colour. */
export const SPRAY_LIGHT = /* glsl */ `
  vec3 sprayLight(float sun) {
    vec3 l = uSunColor * 0.16 * sun + uAmbient * 0.3;
    return mix(l, vec3(dot(l, vec3(0.3, 0.55, 0.15))) * vec3(0.9, 1.0, 1.12), 0.9 - 0.65 * uDay);
  }`;

const FRESH_FRAG = /* glsl */ `
  ${GLSL_COMMON}
  ${WET_GLSL}
  ${SPRAY_LIGHT}
  uniform sampler2D tNormal;
  uniform sampler2D tFoam;
  uniform sampler2D tNoise;
  uniform sampler2D tCaustics;
  uniform float uFlow;
  uniform vec4 uLand;      // where a fall comes down on this water: x, z, half its width, how far it churns (0: nothing falls here)
  uniform vec4 uCut;       // x0, z0, x1, z1: left out, drawn by another sheet
  uniform float uSea;      // from this z on the river takes the colour of the sea
  varying vec3 vWPos;
  varying vec3 vNrm;
  varying vec3 vDown;
  varying vec2 vAcross;
  varying vec4 vFlow;
  #ifdef BED
    varying float vBed;
  #endif
  void main() {
    if (vWPos.x > uCut.x && vWPos.z > uCut.y && vWPos.x < uCut.z && vWPos.z < uCut.w) discard;
    vec3 toCam = uCamPos - vWPos;
    float dist = length(toCam);
    vec3 V = toCam / dist;
    float air = clamp(vFlow.z, 0.0, 1.0);
    #ifdef BED
      float depth = max(vWPos.y - vBed, 0.0), gap = depth;
    #elif defined(ROCK)
      float depth = 0.12, gap = 1.0;      // a thin skin on a stone, which the map of heights knows nothing of
    #else
      float level_; float gap = groundGap(vWPos, level_);
      float depth = max(gap, 0.0) / max(level_, 0.25);
      #ifdef SAND
        // (the edge licks in and out over the grains instead of following the facets of the ground)
        depth = max(0.0, depth + (texture2D(tNoise, vWPos.xz * 0.23).g - 0.5) * 0.07 + sin(uTime * 1.3 + vFlow.x * 2.1) * 0.004);
      #endif
    #endif
    float t = uTime * uFlow;
    vec2 P = vec2(vAcross.x, vFlow.x - t);
    vec3 Ng = normalize(vNrm), T = normalize(vDown), B = cross(T, Ng);

    // ---- the surface: wavelets carried along by the current
    vec2 n1 = texture2D(tNormal, P * vec2(0.34, 0.27)).xy * 2.0 - 1.0;
    vec2 n2 = texture2D(tNormal, P * vec2(0.83, 0.61) + vec2(0.3, t * 0.13)).xy * 2.0 - 1.0;
    vec2 n3 = texture2D(tNormal, vWPos.xz * 0.21 + uTime * vec2(0.017, 0.011)).xy * 2.0 - 1.0;
    float F = clamp(vFlow.y, 0.0, 1.0);
    vec2 nn = (n1 + n2 * 0.7) * (0.18 + 0.3 * F) + n3 * 0.06;
    #ifdef SAND
      vec2 n4 = texture2D(tNormal, P * vec2(1.9, 1.15) + vec2(0.0, t * 0.2)).xy * 2.0 - 1.0;
      nn = nn * 1.5 + n4 * 0.3;
    #endif
    vec3 N = normalize(Ng + B * nn.x + T * nn.y);
    vec3 radial = vec3(0.0); float reach = 0.0, away = 0.0;
    if (uLand.w > 0.0) {
      // rings run out from where the fall comes down
      vec2 q = vWPos.xz - uLand.xy; float d = length(q); radial = vec3(q.x, 0.0, q.y) / max(d, 0.01);
      away = max(0.0, d - uLand.z); reach = exp(-away / uLand.w * 2.6);
      float ph = d * 2.3 - uTime * 4.2 + n3.x * 1.6;
      N = normalize(N + radial * (sin(ph) + 0.5 * sin(ph * 1.73 + 1.0)) * 0.2 * exp(-away / uLand.w * 1.5) * smoothstep(0.0, 1.5, away));
    }
    if (uRain.x > 0.02 && dist < 34.0 && air < 0.1) { vec2 rr = rainRings(vWPos.xz, uTime); N = normalize(N + vec3(rr.x, 0.0, rr.y) * 0.28 * smoothstep(34.0, 14.0, dist) * min(uRain.x * 1.5, 1.0)); }
    if (dot(N, V) < 0.0) N = -N;

    float shade = texture2D(uAuxTex, mapUv(vWPos.xz)).b;
    float fres = 0.025 + 0.975 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0);
    vec3 lightCol = (uSunColor * max(uSunDir.y, 0.0) * 0.3 + uAmbient * 0.27) * (1.0 - 0.45 * shade);
    lightCol = mix(lightCol, vec3(dot(lightCol, vec3(0.3, 0.55, 0.15))) * vec3(0.85, 1.05, 1.1), 0.7 - 0.7 * uDay);
    // ---- the body: clear as glass over the shallows, a green that deepens with the way the eye goes through it
    float through = depth / max(0.35, abs(V.y));
    float a1 = 1.0 - exp(-through * 0.42), a2 = 1.0 - exp(-through * 0.15);
    vec3 body = mix(mix(vec3(0.17, 0.34, 0.24), vec3(0.035, 0.2, 0.15), a1), vec3(0.006, 0.085, 0.085), a2) * lightCol;
    float sea = smoothstep(uSea, uSea + 26.0, vWPos.z);
    body = mix(body, vec3(0.14, 0.62, 0.56) * lightCol * 1.25, sea);
    vec3 R = reflect(-V, N); R.y = abs(R.y);
    // fresh water sits under trees and cliffs: it mirrors foliage more than sky
    vec3 env = mix(vec3(0.075, 0.13, 0.065), vec3(0.18, 0.3, 0.18), R.y) * (uSunColor * 0.25 + uAmbient * 0.5);
    // (a glance along the water meets the far bank or the cliff, only a steeper one the sky)
    vec3 refl = mix(skyGradient(R), env, mix(0.94, 0.42 + 0.45 * shade, smoothstep(0.06, 0.55, R.y)) * (1.0 - sea));
    vec3 H = normalize(V + uSunDir);
    refl += uSunColor * (pow(max(dot(N, H), 0.0), 260.0) * 4.0 + pow(max(dot(N, H), 0.0), 40.0) * 0.12) * smoothstep(0.0, 0.1, uSunDir.y) * (1.0 - 0.8 * shade);
    vec3 col = mix(body, refl, clamp(fres * 0.85, 0.0, 1.0));
    float alpha = clamp(0.06 + a1 * 0.78 + a2 * 0.24 + fres * 0.6, 0.0, 0.96) * smoothstep(0.0, 0.1, depth);

    #ifdef SAND
      // a hand deep over pale sand under the open sky: one sees the ground, the ripples and the net of light they throw on it
      vec2 cp = P * 0.42 + n1 * 0.035;
      float net = pow(min(texture2D(tCaustics, cp).r, texture2D(tCaustics, cp * 1.31 + vec2(0.37, 0.11 * t)).r) * 1.5, 1.6) * smoothstep(0.0, 0.07, depth) * smoothstep(45.0, 10.0, dist) * (1.0 - 0.9 * shade) * smoothstep(0.0, 0.2, uSunDir.y);
      float glint = pow(max(dot(N, H), 0.0), 420.0) * 1.6 * (1.0 - 0.85 * shade) * smoothstep(0.0, 0.1, uSunDir.y);
      float mirror = clamp(fres * 1.1, 0.0, 0.85), tint = clamp(depth * 1.15, 0.0, 0.3);
      vec3 open = vec3(0.2, 0.5, 0.42) * lightCol, sky = mix(skyGradient(R), env, 0.25 + 0.5 * shade);
      alpha = clamp(tint + mirror + net * 0.2 + min(glint, 1.0) * 0.5, 0.0, 0.95);
      col = (open * tint + sky * mirror + sprayLight(1.0) * vec3(1.0, 0.98, 0.86) * net * 0.2 + uSunColor * min(glint, 1.0) * 0.16) / max(tint + mirror + net * 0.2 + min(glint, 1.0) * 0.5, 0.01);
      alpha *= smoothstep(0.0, 0.04, depth);
    #endif

    // ---- white water: strands that the current draws out, closing up the more there is of it
    float s1 = texture2D(tNoise, P * vec2(0.42, 0.21)).g;
    float s2 = texture2D(tNoise, P * vec2(1.25, 0.43) + 0.37).b;
    float s3 = texture2D(tFoam, P * vec2(0.62, 0.36) + s1 * 0.08).r;
    float s4 = texture2D(tFoam, P * vec2(1.7, 0.85) + 0.21).r;
    float strand = s1 * 0.42 + s2 * 0.3 + s3 * 0.26 + s4 * 0.2;                 // about 0.35 .. 0.85
    float lanes = texture2D(tNoise, vec2(vAcross.x * 0.21 + 0.1, P.y * 0.045 + vFlow.x * 0.03)).r - 0.5;      // broad lanes with more and with less of it
    float white = smoothstep(1.0 - 0.66 * F, 1.3 - 0.66 * F, strand + lanes * 0.42) * smoothstep(0.02, 0.2, F);
    // still reaches: a few flecks that drift along, and a thin seam where the water licks the bank
    float bank = smoothstep(0.16, 0.02, depth) * (1.0 - air);
    white = max(white, smoothstep(0.8, 1.0, s3 * 0.62 + s4 * 0.5 + bank * 0.24) * 0.5 * (1.0 - F));
    if (reach > 0.01) {
      // under the fall the pool boils; the foam breaks up into cells on its way out (two takes that hand over to each other)
      float p0 = fract(uTime * 0.42), p1 = fract(uTime * 0.42 + 0.5);
      vec2 w = vWPos.xz * 0.36, o = radial.xz * 0.62;
      float f0 = texture2D(tFoam, w - o * p0).r * 0.6 + texture2D(tFoam, w * 2.3 - o * p0 * 1.6).r * 0.5;
      float f1 = texture2D(tFoam, w + 0.43 - o * p1).r * 0.6 + texture2D(tFoam, w * 2.3 + 0.17 - o * p1 * 1.6).r * 0.5;
      float cells = mix(f0, f1, abs(1.0 - 2.0 * p0));
      white = max(white, smoothstep(0.95 - 0.95 * reach, 1.3 - 0.95 * reach, cells) * smoothstep(0.03, 0.2, reach));
    }
    vec3 lit = sprayLight(1.0 - 0.5 * shade * (1.0 - air));
    // the strands are round: bright on top, blue-green in the folds between them
    vec3 spray = lit * mix(vec3(0.42, 0.7, 0.74), vec3(0.97, 1.0, 1.0), smoothstep(0.42, 0.8, strand + 0.06 * F + lanes * 0.3));
    float solid = mix(smoothstep(0.0, 0.07, depth), 1.0, air);
    white *= solid;
    col = mix(col, spray, white * 0.94);
    alpha = max(alpha, white * 0.95);

    // ---- in the air: glassy where it goes over the edge, then torn into strands with the rock showing between them
    if (air > 0.0) {
      float side = abs(vAcross.y);
      float rag = texture2D(tNoise, vec2(vAcross.x > 0.0 ? 0.37 : 0.81, P.y * 0.55)).r;
      float edge = smoothstep(1.0, 0.62 - 0.45 * rag, side);
      float veil = texture2D(tNoise, vec2(vAcross.x * 0.17 + 0.4, vFlow.x * 0.1)).g - 0.5;                    // folds that keep their place in the curtain
      float hold = smoothstep(0.5 + 0.14 * side, 0.86, strand + 0.2 * (1.0 - side) + 0.3 * (1.0 - air) + veil * 0.8 + lanes * 0.3);
      float a = edge * mix(0.75, hold, air);
      // it goes over into the rock it brushes instead of being cut along its facets
      a *= smoothstep(-0.05, 0.3, gap);
      vec3 glass = lit * mix(vec3(0.2, 0.52, 0.48), vec3(0.8, 0.95, 0.94), smoothstep(0.5, 0.75, strand));
      col = mix(col, mix(glass, spray, smoothstep(0.0, 0.6, air)), smoothstep(0.0, 0.25, air));
      alpha = mix(alpha, a * 0.95, smoothstep(0.0, 0.25, air));
    }
    // a chute frays at the sides instead of ending on a ruled line
    float fr = texture2D(tNoise, vec2(vAcross.x > 0.0 ? 0.13 : 0.61, P.y * 0.3)).r;
    alpha *= mix(1.0, smoothstep(1.0, 0.8 - 0.35 * fr, abs(vAcross.y)), smoothstep(0.12, 0.6, F) * (1.0 - air));
    alpha *= vFlow.w;
    col = applyMist(applyFog(col, dist), vWPos);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

interface Edge { x: number; z: number; dirX: number; dirZ: number; width: number }
interface Fall extends Edge { top: number; bottom: number }
/** Spray that rises where a fall lands. */
interface Mist { points: THREE.Points; data: Float32Array; base: THREE.Vector3; dir: THREE.Vector3; size: number }
/** One cross-section of running water: its middle, half its width, the direction it goes in, and the values of `flow`. */
interface Row { x: number; y: number; z: number; half: number; dx: number; dy: number; dz: number; time: number; foam: number; air: number; fade: number; bulge?: number; drape?: number }

/** Attributes for a level sheet of still water whose places are set already: the pattern drifts slowly towards +z. */
function still(g: THREE.BufferGeometry, fade?: (x: number, z: number) => number): void {
  const p = g.getAttribute('position'), n = p.count, nrm = new Float32Array(n * 3), down = new Float32Array(n * 3), across = new Float32Array(n * 2), flow = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    nrm[i * 3 + 1] = 1; down[i * 3 + 2] = 1; across[i * 2] = p.getX(i); flow[i * 4] = p.getZ(i); flow[i * 4 + 3] = fade ? fade(p.getX(i), p.getZ(i)) : 1;
  }
  g.setAttribute('nrm', new THREE.BufferAttribute(nrm, 3)); g.setAttribute('down', new THREE.BufferAttribute(down, 3));
  g.setAttribute('across', new THREE.BufferAttribute(across, 2)); g.setAttribute('flow', new THREE.BufferAttribute(flow, 4));
}
const ease = (a: number, b: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** River, pool and waterfall on the mountain, and the brook, the fall and the lake in the western forest. */
export class Waterworks {
  readonly group = new THREE.Group();
  private mists: Mist[] = [];
  /** where the forest fall lands (sound, spray on whoever stands there) */
  readonly lakeFall = new THREE.Vector3();
  /** where the three falls of the sea cliff land, from the top down */
  readonly seaFall: THREE.Vector3[] = [];
  private readonly tex: GameAssets['tex'];

  constructor(private readonly world: World, assets: GameAssets, cave: CaveField) {
    this.tex = assets.tex;
    const lm = world.meta.landmarks, pool = lm.pool;

    // ---- the two great falls first: the pools have to know where they land
    const big = this.drop(lm.fall, 1.6, pool.level);
    const brook = this.brookLine(), edge = brook[brook.length - 1];
    const small = this.drop({ ...FALL, top: edge[1], bottom: LAKE_LEVEL }, 1.5, LAKE_LEVEL);

    // ---- still water
    // Behind the fall the pool runs on into the cave. The ground of the island says nothing about the bed there, so this part
    // of the surface carries its own: the lower of the shore and the floor of the passage.
    const IN = new THREE.Vector4(15.5, -76.5, 26, -66), bigLand = new THREE.Vector4(big.land.x, big.land.z, 1.8, 11);
    const mouth = world.meta.river[0];
    {
      const SEGS = 96, R = pool.r + 6, reach: number[] = [];
      // the surface is cut to the shore: it reaches just under the bank where the ground rises out of the water,
      // and stops at the rim where the outlet opens, so no edge of it ever hangs in the air
      for (let s = 0; s < SEGS; s++) {
        const a = (s / SEGS) * Math.PI * 2;
        let rr = pool.r + 1.0;
        for (let d = 4; d <= R; d += 0.5) if (world.terrainAt(pool.x + Math.cos(a) * d, pool.z + Math.sin(a) * d) > pool.level + 0.05) { rr = Math.min(R, d + 0.9); break; }
        reach.push(rr);
      }
      const sm = reach.map((_, k) => Math.min(reach[k], (reach[(k + SEGS - 1) % SEGS] + reach[k] + reach[(k + 1) % SEGS]) / 3 + 0.4));
      // where the river leaves, the pool hands over to it
      const out = Math.hypot(mouth[0] - pool.x, mouth[2] - pool.z);
      this.disc(pool, sm, 14, bigLand, IN, (x, z) => 1 - ease(out + 0.4, out + 2.2, Math.hypot(x - pool.x, z - pool.z)) * ease(5, 3.4, Math.hypot(x - mouth[0], z - mouth[2])));
    }
    this.add(this.inlet(world, cave, IN, pool.level), this.material(0.25, { land: bigLand, bed: true }));
    // the lake in the forest, cut just under its bank
    this.disc({ ...LAKE_CENTRE, level: LAKE_LEVEL }, Array.from({ length: 96 }, (_, s) => {
      const a = (s / 96) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a);
      for (let d = 8; d < 26; d += 0.25) if (lakeEdge(LAKE_CENTRE.x + c * d, LAKE_CENTRE.z + q * d) > 0.7) return d;
      return 26;
    }), 14, new THREE.Vector4(small.land.x, small.land.z, 1.3, 5.5));

    // ---- running water
    const rows = this.course(world.meta.river, 0.9, 1.2, 0.05, { from: 2.2, to: 5 }, 216);
    world.brook = rows.flatMap((r) => [r.x, r.y, r.z]);
    this.sheet(rows, 10, this.material(1, { sea: 278 }), 8, rockFoam(world.river));
    this.sheet(this.over(this.course(world.meta.upper, 0.4, 0.7, 0.06, { from: 0, to: 0 }), big.rows), 10, this.material(1));
    this.sheet(this.over(this.course(brook, 0.4, 0.45, 0, { from: 0, to: 0 }), small.rows), 10, this.material(1));
    this.sheet(this.course(springBrook(), 0.5, 1.2, 0, { from: 1.6, to: 6 }), 12, this.material(1, { sand: true }));      // out of the hot springs to the sea
    {
      // the hollowed log beside them: a hand's breadth of water that falls into the tub
      const rows: Row[] = [], dx = Math.sin(SPOUT.yaw), dz = Math.cos(SPOUT.yaw);
      for (let i = 0; i <= 14; i++) {
        const z = -1.22 + i * 0.12, t = Math.max(0, z - 0.42) / 0.9;
        rows.push({ ...from(SPOUT, 0, z), y: SPOUT.y + 0.965 - (z + 1.22) * 0.099, half: 0.052, dx, dy: -0.1, dz, time: i * 0.12 / 1.1, foam: 0.3, air: 0, fade: ease(0, 2, i + 0.3) });
        if (z > 0.43 && t > 0) break;
      }
      const lip = rows[rows.length - 1];
      for (let i = 1; i <= 7; i++) {
        const t = i * 0.042, q = 0.9 * t, v = Math.hypot(0.9, 9.8 * t);
        rows.push({ ...lip, x: lip.x + dx * q, z: lip.z + dz * q, y: lip.y - 4.9 * t * t - 0.05 * t, half: 0.05 - 0.02 * i / 7, dx: dx * 0.9 / v, dy: -9.8 * t / v, dz: dz * 0.9 / v, time: lip.time + t, foam: 0.5, air: Math.min(1, i / 4), fade: 1 });
      }
      this.sheet(rows, 2, this.material(1));
    }
    this.strands(lm.fall, big.rows, [[-0.62, 0.55, 0.3, 0.0], [0.55, 0.62, 0.38, 0.05], [-0.12, 0.7, 0.62, 0.02], [0.98, 0.34, 0.1, 0.24], [-1.02, 0.3, 0.05, 0.16]]);
    this.strands(FALL, small.rows, [[-0.45, 0.55, 0.22, 0], [0.5, 0.5, 0.26, 0.04], [0.98, 0.3, 0.05, 0.1]]);
    this.seep(SPRING, SPRING.basin.level + 0.06, 1);
    this.seep(BROOK_SPRING, brook[0][1], BROOK_SPRING.scale);
    // a skin of it running down the water slides
    for (const line of [LAKE_SLIDE, LAGOON_SLIDE]) {
      const rows: Row[] = [], q = { x: 0, y: 0, z: 0 }, e = { x: 0, y: 0, z: 0 };
      let time = 0;
      for (let s = 0; s <= line.points.length - 1.02; s += 0.125) {
        line.at(s, q); line.at(Math.min(line.points.length - 1.001, s + 0.05), e);
        const l = Math.hypot(e.x - q.x, e.y - q.y, e.z - q.z) || 1, last = rows[rows.length - 1];
        if (last) time += Math.hypot(q.x - last.x, q.y + 0.055 - last.y, q.z - last.z) / 3.2;
        rows.push({ x: q.x, y: q.y + 0.055, z: q.z, half: 0.3, dx: (e.x - q.x) / l, dy: (e.y - q.y) / l, dz: (e.z - q.z) / l, time, foam: 0.62, air: 0, fade: 1 });
      }
      this.sheet(rows, 4, this.material(1));
    }

    // ---- and what flies up where it lands
    this.mist(big.land, lm.fall, 300, 1);
    this.mist(small.land, FALL, 100, 0.5);
    this.lakeFall.copy(small.land);
    this.splash(big.land, lm.fall, 420, 1);
    this.splash(small.land, FALL, 160, 0.55);
    this.cliffFall();
  }

  /**
   * 海崖瀑布: a brook over the meadow and three falls into three pools, the last of them on the beach. It all runs over a rock
   * model (seafall/), of which the map of heights knows nothing: the beds come from the numbers the model was made with.
   */
  private cliffFall(): void {
    /** A stream over the rock: u, w, height of the rock, width; the water keeps `deep` over it and never climbs. */
    const run = (bed: readonly (readonly number[])[], deep: number, level = Infinity, foam0 = 0): Row[] => {
      const p = bed.map(([u, w, y, wide]) => { const [x, z] = out(u, w); return [x, y + deep, z, wide]; });
      p[0][1] = Math.min(p[0][1], level);
      for (let i = 1; i < p.length; i++) p[i][1] = Math.min(p[i][1], p[i - 1][1] - 0.004);
      const smooth = p.map((_, i) => { const a = p[Math.max(0, i - 1)][1], b = p[Math.min(p.length - 1, i + 1)][1]; return Math.max(p[i][1], (a + b + p[i][1]) / 3); });
      const rows: Row[] = [];
      let time = 0, v = 0.8, foam = foam0;
      p.forEach(([x, , z, wide], i) => {
        const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, slope = Math.max(0, (smooth[Math.max(0, i - 1)] - smooth[Math.min(p.length - 1, i + 1)]) / l), k = Math.hypot(1, slope), ds = i ? Math.hypot(x - p[i - 1][0], z - p[i - 1][2]) * k : 0;
        v += (0.75 + 3.6 * Math.sqrt(Math.min(1.8, slope)) - v) * (1 - Math.exp(-ds * 1.1)); time += ds / v;
        const torn = Math.min(0.9, Math.max(0, slope - 0.05) * 1.7);
        foam += (torn - foam) * (1 - Math.exp(-ds * (torn > foam ? 1.4 : 0.6)));
        rows.push({ x, y: smooth[i], z, half: wide / 2 + 0.18, dx: (b[0] - a[0]) / l / k, dy: -slope / k, dz: (b[2] - a[2]) / l / k, time, foam, air: 0, fade: 1 });
      });
      return rows;
    };
    const skins: THREE.BufferGeometry[] = [], veils: THREE.BufferGeometry[] = [], edge = { dirX: OUT.x, dirZ: OUT.z };
    FALLS.forEach((f, i) => {
      const pool = POOLS[i], [x, z] = out(f.u, f.w), H = f.y - pool.y + 0.3, rows: Row[] = [], up = i ? POOLS[i - 1] : null;
      let y = f.y, vy = 0, time = 0, o = 0;
      for (const DT = 0.05; ; time += DT) {
        const q = Math.min(1, (f.y - y) / H), l = Math.hypot(f.v, vy);
        rows.push({
          x: x + OUT.x * o, y, z: z + OUT.z * o, dx: OUT.x * f.v / l, dy: -vy / l, dz: OUT.z * f.v / l, time,
          half: f.width * (0.44 - 0.08 * ease(0, 0.14, q) + 0.24 * q), foam: ease(-0.6, 2.2, f.y - y), air: ease(0, 2.4, f.y - y), fade: 1 - 0.75 * ease(H - 1.4, H, f.y - y), bulge: 0.42 * ease(0, 0.1, q),
        });
        if (q >= 1) break;
        vy = Math.min(13, vy + 9.8 * DT * (1 - (vy / 15) ** 2)); y -= vy * DT; o += f.v * DT;
      }
      // the brook, or what comes over the sill of the pool above
      const from: Row[] = up ? run([[f.u - 3.1, f.w - 0.4], [f.u - 2.6, f.w - 0.3], [f.u - 2.1, f.w - 0.2], [f.u - 1.6, f.w - 0.1], [f.u - 1.1, f.w]].map(([u, w], k) => [u, w, up.y - 0.02 * k - 0.02, f.width * (1.5 - 0.12 * k)]), 0) : run(BROOK_BED.slice(0, -2), 0.17);
      if (up) from.forEach((r, k) => { r.fade = k / 4; });
      const land = new THREE.Vector3(rows[rows.length - 1].x, pool.y, rows[rows.length - 1].z), at: Edge = { x, z, ...edge, width: f.width };
      this.seaFall.push(land);
      skins.push(this.skin(this.over(from, rows), 10));
      veils.push(...this.veils(at, rows, i === 2 ? [[-0.6, 0.5, 0.26, 0], [0.55, 0.56, 0.32, 0.05], [-0.1, 0.66, 0.5, 0.02], [0.98, 0.3, 0.08, 0.2], [-1.02, 0.28, 0.05, 0.12]] : [[-0.5, 0.52, 0.24, 0], [0.5, 0.5, 0.3, 0.05], [1, 0.28, 0.06, 0.16]]));
      this.basin(pool, new THREE.Vector4(land.x, land.z, f.width * 0.42, i === 2 ? 5.5 : 3));
      this.mist(land, at, [60, 60, 170][i], [0.42, 0.42, 0.72][i], 0.38);
      this.splash(land, at, [110, 110, 260][i], [0.5, 0.5, 0.75][i], 11.4);
    });
    // out of the lowest pool over its sill, down to the sand and through it into the sea
    const last = POOLS[2], sill = OUTLET_BED.map((b) => [...b]), sand = RUN.slice(2).map(([u, w, y, wide]) => [u, w, y - 0.1, wide]);
    const off = run([...sill.filter((b) => b[0] < sand[0][0] - 0.3), ...resample(sand, 0.4)], 0.1, last.y);
    off.forEach((r, k) => { r.fade = ease(0, 2, k) * (1 - ease(off.length - 9, off.length - 1, k)); });
    skins.push(this.skin(off, 6));
    const skin = this.material(1, { rock: true });
    this.add(mergeGeometries(skins), skin, 11.2);          // (after the sea, which would paint over them)
    this.add(mergeGeometries(veils), skin, 11.3);
    const [sx, sz] = out(SEA_SPRING.u, SEA_SPRING.w);
    this.seep({ x: sx, z: sz, yaw: Math.atan2(OUT.x, OUT.z) }, 56.5, SEA_SPRING.scale);
  }

  /** Still water in a bowl of the rock model: a fine net that ends where the bed comes up through it. */
  private basin(p: PoolPlan, land: THREE.Vector4): void {
    const S = 0.3, nw = Math.ceil(p.rw * 2.7 / S), nu = Math.ceil(p.ru * 2.7 / S), pos: number[] = [], bed: number[] = [], idx: number[] = [], W = nw + 1;
    for (let j = 0; j <= nu; j++) for (let i = 0; i <= nw; i++) {
      const w = p.w + (i / nw - 0.5) * p.rw * 2.7, u = p.u + (j / nu - 0.5) * p.ru * 2.7, [x, z] = out(u, w);
      pos.push(x, p.y, z); bed.push(bedAt(p, u, w));
    }
    for (let j = 0; j < nu; j++) for (let i = 0; i < nw; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; if (Math.min(bed[a], bed[b], bed[c], bed[d]) < p.y) idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    still(g);
    g.setAttribute('bed', new THREE.Float32BufferAttribute(bed, 1));
    g.setIndex(idx);
    this.add(g, this.material(0.25, { land, bed: true }), 11.1);
  }

  private material(speed: number, o: { land?: THREE.Vector4; cut?: THREE.Vector4; bed?: boolean; sea?: number; rock?: boolean; sand?: boolean } = {}): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: {
        ...allUniforms(), tNormal: { value: this.tex.water_n }, tFoam: { value: this.tex.foam }, tNoise: { value: this.tex.noise }, tCaustics: { value: this.tex.caustics }, uFlow: { value: speed },
        uLand: { value: o.land ?? new THREE.Vector4() }, uCut: { value: o.cut ?? new THREE.Vector4() }, uSea: { value: o.sea ?? 1e6 },
      },
      defines: o.bed ? { BED: '' } : o.rock ? { ROCK: '' } : o.sand ? { SAND: '' } : {},
      vertexShader: FRESH_VERT, fragmentShader: FRESH_FRAG, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    });
  }

  private add(g: THREE.BufferGeometry, mat: THREE.ShaderMaterial, order = 8): void {
    const m = new THREE.Mesh(g, mat);
    m.renderOrder = order;
    this.group.add(m);
  }

  /** Still water: rings of points out to `reach`. */
  private disc(c: { x: number; z: number; level: number }, reach: number[], RINGS: number, land: THREE.Vector4, cut?: THREE.Vector4, fade?: (x: number, z: number) => number): void {
    const pos: number[] = [], idx: number[] = [], SEGS = reach.length;
    for (let r = 0; r <= RINGS; r++) for (let s = 0; s < SEGS; s++) {
      const a = (s / SEGS) * Math.PI * 2, rad = (r / RINGS) * reach[s];
      pos.push(c.x + Math.cos(a) * rad, c.level, c.z + Math.sin(a) * rad);
    }
    for (let r = 0; r < RINGS; r++) for (let s = 0; s < SEGS; s++) {
      const a = r * SEGS + s, b = r * SEGS + ((s + 1) % SEGS), c = a + SEGS, d = b + SEGS;
      idx.push(a, b, c, b, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    still(g, fade);
    g.setIndex(idx);
    this.add(g, this.material(0.25, { land, cut }));
  }

  /** The brook in the forest: it lies a little under its banks and gathers speed towards the edge. */
  private brookLine(): number[][] {
    const line = BROOK.map(([x, z, w]) => [x, this.world.terrainAt(x, z) + 0.3, z, w]);
    for (let i = 1; i < line.length; i++) line[i][1] = Math.min(line[i][1], line[i - 1][1] - 0.02);
    return line;
  }

  /**
   * Cross-sections along a stream (points x, level, z, width). The water keeps the level it is given, but where that falls
   * faster than a brook can follow it becomes a skin on the rock, rounded where it bends over and where it runs out.
   * `ends`: metres over which it comes in and goes out.
   */
  private course(line: readonly number[][], step: number, extra: number, lift: number, ends: { from: number; to: number }, wild = 1e6): Row[] {
    const w = this.world, p = resample(line, step), n = p.length, at = [0];
    for (let i = 1; i < n; i++) at.push(at[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][2] - p[i - 1][2]));
    const dir = p.map((_, i) => { const a = p[Math.max(0, i - 2)], b = p[Math.min(n - 1, i + 2)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; return [(b[0] - a[0]) / l, (b[2] - a[2]) / l]; });
    // how much of a chute it is, from the fall of the level over two metres
    const steep = p.map((_, i) => { let a = i, b = i; while (a > 0 && at[i] - at[a] < 0.9) a--; while (b < n - 1 && at[b] - at[i] < 0.9) b++; return (p[a][1] - p[b][1]) / Math.max(0.1, at[b] - at[a]); });
    const chute = p.map((_, i) => [ease(0.18, 0.5, steep[i])]);
    for (let i = 0; i < n; i++) p[i][1] += lift;
    // over the rock it is as high as the highest ground under its middle
    const over = (i: number): number => { let g = -Infinity; for (const s of [-0.45, 0, 0.45]) g = Math.max(g, w.terrainAt(p[i][0] - dir[i][1] * p[i][3] * 0.5 * s, p[i][2] + dir[i][0] * p[i][3] * 0.5 * s)); return g; };
    const ground = p.map((_, i) => over(i));
    for (let i = 0; i < n; i++) if (chute[i][0] > 0) p[i][1] = Math.max(p[i][1] - 0.35 * chute[i][0], ground[i] + 0.22);
    soften(p, 1, 0.9);
    for (let i = 0; i < n; i++) if (chute[i][0] > 0) p[i][1] = Math.max(p[i][1], ground[i] + 0.12);
    soften(p, 1, 0.5);
    // it draws together towards an edge and stays narrow on the way down
    for (let i = 0; i < n; i++) p[i][3] += extra * 2 * (1 - 0.75 * chute[i][0]);
    soften(p, 3, 1.8);
    const rows: Row[] = [];
    let time = 0, v = 0.8, foam = 0;
    for (let i = 0; i < n; i++) {
      const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, dy = (b[1] - a[1]) / l, k = Math.hypot(1, dy);
      const ds = i > 0 ? (at[i] - at[i - 1]) * Math.hypot(1, (p[i][1] - p[i - 1][1]) / Math.max(0.01, at[i] - at[i - 1])) : 0, slope = Math.max(0, -dy);
      // it speeds up down a slope at once and takes a few metres to calm down again, and so does the foam
      const want = 0.75 + 4.2 * Math.sqrt(Math.min(1.6, slope));
      v += (want - v) * (1 - Math.exp(-ds * (want > v ? 1.6 : 0.7)));
      if (i > 0) time += ds / v;
      const rapid = p[i][2] > wild && p[i][2] < 262, torn = Math.min(0.92, Math.max(0, slope - 0.06) * (rapid ? 4.4 : 2.4));       // (from `wild` on, the rapids of the river: more of it, and it lasts longer)
      foam += (torn - foam) * (1 - Math.exp(-ds * (torn > foam ? 0.95 : rapid ? 0.24 : 0.55)));
      rows.push({
        x: p[i][0], y: p[i][1], z: p[i][2], half: p[i][3] / 2, dx: dir[i][0] / k, dy: dy / k, dz: dir[i][1] / k, time, foam, air: 0, drape: chute[i][0],
        fade: (ends.from ? ease(0, ends.from, at[i]) : 1) * (ends.to ? 1 - ease(at[n - 1] - ends.to, at[n - 1], at[i]) : 1),
      });
    }
    return rows;
  }

  /** The way of a drop from the lip of a fall down to `bottom`: a throw at `v0` metres a second that keeps clear of the cliff. */
  private drop(f: Fall, v0: number, bottom: number): { rows: Row[]; land: THREE.Vector3 } {
    const w = this.world, sx = -f.dirZ, sz = f.dirX, hw = f.width * 0.42;
    // furthest distance along the fall direction at which rock still reaches height y
    const clear = (y: number): number => {
      let m = -3;
      for (let d = -3; d <= 24; d += 0.2) for (const s of [-1, -0.5, 0, 0.5, 1]) if (w.heightAt(f.x + f.dirX * d + sx * hw * s, f.z + f.dirZ * d + sz * hw * s) > y - 0.2) m = d;
      return m;
    };
    const top = f.top + 0.06, d0 = clear(top - 0.9), H = top - bottom + 0.35, path: number[][] = [];
    // (falling water is torn apart and held up by the air: it never gets faster than about 13 m/s)
    let y = top, vy = 0, time = 0;
    const DT = 0.05;
    while (top - y < H) {
      path.push([d0 - 0.4 + v0 * time, y, time]);
      vy = Math.min(13, vy + 9.8 * DT * (1 - (vy / 15) ** 2)); y -= vy * DT; time += DT;
    }
    path.push([d0 - 0.4 + v0 * time, bottom - 0.35, time]);
    for (let i = 0; i < path.length; i++) path[i][0] = Math.max(path[i][0], clear(path[i][1]) + 0.55 * ease(0, 6, i), i > 0 ? path[i - 1][0] : -9);
    // no kinks: the line is the tightest one round the rocks that bends only outwards, then rounded off
    for (let pass = 0; pass < 40; pass++) for (let i = 1; i + 1 < path.length; i++) {
      const a = path[i - 1], b = path[i + 1], u = (path[i][1] - a[1]) / (b[1] - a[1] || -1);
      path[i][0] = Math.max(path[i][0], a[0] + (b[0] - a[0]) * u - 0.004);
    }
    const rows = path.map(([o, py, pt], i): Row => {
      const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, q = (top - py) / H;
      return {
        x: f.x + f.dirX * o, y: py, z: f.z + f.dirZ * o, dx: f.dirX * (b[0] - a[0]) / l, dy: (b[1] - a[1]) / l, dz: f.dirZ * (b[0] - a[0]) / l, time: pt,
        // drawn together below the edge, then spread by the air
        half: f.width * (0.44 - 0.09 * ease(0, 0.14, q) + 0.28 * q), foam: ease(-0.6, 2.2, top - py), air: ease(0, 2.6, top - py), fade: 1 - 0.75 * ease(H - 1.6, H, top - py), bulge: 0.5 * ease(0, 0.1, q),
      };
    });
    const end = path[path.length - 1][0];
    return { rows, land: new THREE.Vector3(f.x + f.dirX * end, bottom, f.z + f.dirZ * end) };
  }

  /** Hangs the rows of a fall on to the end of a stream: the stream swings into the direction of the fall and takes over its width. */
  private over(stream: Row[], fall: Row[]): Row[] {
    const lip = fall[0], keep = stream.filter((r) => (r.x - lip.x) * lip.dx + (r.z - lip.z) * lip.dz < -0.25 || Math.hypot(r.x - lip.x, r.z - lip.z) > 9);
    const last = keep[keep.length - 1], dx = lip.x - last.x, dz = lip.z - last.z, gap = Math.hypot(dx, dz), n = Math.max(2, Math.round(gap / 0.4)), hx = Math.hypot(lip.dx, lip.dz) || 1;
    const v = 1.4, rows = [...keep];
    for (let i = 1; i < n; i++) {
      const t = i / n, s = t * t * (3 - 2 * t);
      rows.push({ x: last.x + dx * t, y: last.y + (lip.y - last.y) * s, z: last.z + dz * t, half: last.half + (lip.half - last.half) * s, dx: dx / gap, dy: 0, dz: dz / gap, time: last.time + gap * t / v, foam: last.foam * (1 - t), air: 0, fade: 1 });
    }
    // the last metres before the edge keep the width of the fall, turn into its direction and lie level with it
    for (let i = Math.max(0, rows.length - 8); i < rows.length; i++) {
      const r = rows[i], t = (i - (rows.length - 8)) / 8;
      r.dx += (lip.dx / hx - r.dx) * t; r.dz += (lip.dz / hx - r.dz) * t; r.y += (lip.y - r.y) * t * t; r.drape = 0; r.half += (Math.max(r.half, lip.half) - r.half) * t;
      const l = Math.hypot(r.dx, r.dz) || 1; r.dx /= l; r.dz /= l; r.dy = 0;
      r.foam = Math.max(r.foam, 0.16 * t);
    }
    const t0 = last.time + gap / v;
    for (const r of fall) rows.push({ ...r, time: t0 + r.time });
    return rows;
  }

  /** What comes out of the cleft between the spring stones (`springRocks`), over their ledge and down into the basin at `level`. */
  private seep(s: { x: number; z: number; yaw: number }, level: number, scale: number): void {
    const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), rows: Row[] = [];
    // forward, up, half width, foam, air: along the ledge, round its edge, down
    const line = [[-0.6, 0.635, 0.3, 0, 0], [-0.3, 0.63, 0.34, 0, 0], [0, 0.625, 0.38, 0.05, 0], [0.2, 0.61, 0.4, 0.12, 0], [0.34, 0.56, 0.4, 0.3, 0.1], [0.43, 0.44, 0.38, 0.45, 0.45], [0.49, 0.28, 0.36, 0.55, 0.7], [0.54, 0.1, 0.37, 0.6, 0.8], [0.57, -0.06, 0.4, 0.6, 0.8]];
    let time = 0;
    line.forEach(([f, y, half, foam, air], i) => {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (i) time += Math.hypot(f - a[0], y - a[1]) * scale / (0.6 + 1.6 * air);
      rows.push({ x: s.x + fx * f * scale, y: level + y * scale, z: s.z + fz * f * scale, half: half * scale, dx: fx * (b[0] - a[0]) / l, dy: (b[1] - a[1]) / l, dz: fz * (b[0] - a[0]) / l, time, foam, air, fade: 1, bulge: 0.05 });
    });
    this.sheet(rows, 6, this.material(1, { rock: true }), 9);
  }

  /** Loose strands before and beside the main body of a fall: [place across -1..1, width, how far in front, where they part from it 0..1]. */
  private strands(f: Edge, fall: Row[], list: readonly (readonly number[])[]): void { for (const g of this.veils(f, fall, list)) this.add(g, this.material(1), 9); }

  private veils(f: Edge, fall: Row[], list: readonly (readonly number[])[]): THREE.BufferGeometry[] {
    const sx = -f.dirZ, sz = f.dirX;
    return list.map(([s, wide, front, from], k) => {
      const rows: Row[] = [];
      fall.forEach((r, i) => {
        const q = i / (fall.length - 1);
        if (q < from) return;
        const u = (q - from) / (1 - from), off = s * r.half * (0.72 + 0.12 * u) + 0.22 * Math.sin(q * 7 + k * 2.1) * u, o = front * ease(0, 0.35, u) + 0.05;
        rows.push({ ...r, x: r.x + sx * off + f.dirX * o, z: r.z + sz * off + f.dirZ * o, half: f.width * 0.5 * wide * (0.55 + 0.7 * u), time: r.time * (1 + 0.03 * (k % 3)) + k * 3.7, air: Math.max(r.air, 0.6), fade: r.fade * ease(0.02, 0.2, u) * 0.85, bulge: 0.25 });
      });
      return this.skin(rows, 5);
    });
  }

  /** Draws cross-sections as one sheet, ACROSS cells wide. */
  private sheet(rows: Row[], ACROSS: number, mat: THREE.ShaderMaterial, order = 8, foam?: (x: number, z: number) => number): void { this.add(this.skin(rows, ACROSS, foam), mat, order); }

  private skin(rows: Row[], ACROSS: number, foam?: (x: number, z: number) => number): THREE.BufferGeometry {
    const w = this.world, pos: number[] = [], nrm: number[] = [], down: number[] = [], across: number[] = [], flow: number[] = [], idx: number[] = [];
    rows.forEach((r, i) => {
      const h = Math.hypot(r.dx, r.dz) || 1, bx = -r.dz / h, bz = r.dx / h, steep = -r.dy, nx = r.dx / h * steep, ny = h, nz = r.dz / h * steep;       // (across, and out of the water)
      const mid = r.drape ? w.terrainAt(r.x, r.z) : 0;
      for (let k = 0; k <= ACROSS; k++) {
        const s = (k / ACROSS) * 2 - 1, x = r.x + bx * r.half * s, z = r.z + bz * r.half * s, b = (r.bulge ?? 0) * (1 - s * s);
        let y = r.y;
        // a skin on the rock dips and rises with it
        if (r.drape) y += Math.max(-0.7, Math.min(0.5, w.terrainAt(x, z) - mid)) * r.drape * 0.9 + 0.06 * (1 - s * s) * r.drape;
        pos.push(x + nx * b, y + ny * b, z + nz * b);
        const lean = (r.bulge ? 0.5 : 0) * s, l = Math.hypot(1, lean);
        nrm.push((nx + bx * lean) / l, ny / l, (nz + bz * lean) / l);
        down.push(r.dx, r.dy, r.dz);
        across.push(r.half * s, s);
        flow.push(r.time, foam ? Math.min(0.95, Math.max(r.foam, r.foam * 0.5 + foam(x, z))) : r.foam, r.air, r.fade);
      }
      if (i < rows.length - 1) for (let k = 0; k < ACROSS; k++) {
        const a = i * (ACROSS + 1) + k, b = a + 1, c = a + ACROSS + 1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('nrm', new THREE.Float32BufferAttribute(nrm, 3));
    g.setAttribute('down', new THREE.Float32BufferAttribute(down, 3));
    g.setAttribute('across', new THREE.Float32BufferAttribute(across, 2));
    g.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 4));
    g.setIndex(idx);
    return g;
  }

  /** Drops thrown up where a fall comes down: each flies its arc over and over, worked out in the shader. */
  private splash(land: THREE.Vector3, f: Edge, count: number, size: number, order = 10): void {
    const pos = new Float32Array(count * 3), seed = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const s = (Math.random() * 2 - 1) * f.width * 0.62, o = (Math.random() - 0.4) * 1.3 * size;
      pos.set([land.x - f.dirZ * s + f.dirX * o, land.y, land.z + f.dirX * s + f.dirZ * o], i * 3);
      const a = Math.random() * Math.PI * 2, v = (0.4 + Math.random() * 1.7) * Math.sqrt(size);
      seed.set([Math.cos(a) * v + f.dirX * 0.8, (1.6 + Math.random() ** 2 * 4.6) * Math.sqrt(size), Math.sin(a) * v + f.dirZ * 0.8, Math.random()], i * 4);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    g.boundingSphere = new THREE.Sphere(land.clone(), 8);
    const m = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: allUniforms(), transparent: true, depthWrite: false, fog: false,
      vertexShader: /* glsl */ `
        uniform float uTime; attribute vec4 seed; varying float vA; varying float vS;
        void main() {
          float life = seed.y / 4.9 + 0.12, t = fract(uTime / life + seed.w * 7.0) * life;
          vec3 p = position + vec3(seed.x, seed.y, seed.z) * t; p.y -= 4.9 * t * t;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float r = ${(0.1 * Math.sqrt(size)).toFixed(3)} + ${(0.27 * size).toFixed(3)} * t;
          gl_PointSize = min(90.0, r * projectionMatrix[1][1] * 700.0 / max(0.5, -mv.z));
          vA = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.55, 1.0, t / life)) * smoothstep(0.6, 2.0, -mv.z);
          vS = seed.w;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunColor; uniform vec3 uAmbient; uniform float uDay; varying float vA; varying float vS;
        ${SPRAY_LIGHT}
        void main() {
          vec2 o = gl_PointCoord * 2.0 - 1.0;
          // a handful of drops of different sizes
          float a = 0.0;
          for (int i = 0; i < 5; i++) {
            float k = float(i), w = vS * 41.0 + k * 2.4;
            a += smoothstep(1.0, 0.25, length(o - vec2(cos(w), sin(w * 1.7)) * 0.68) / (0.13 + 0.17 * fract(vS * 13.0 + k * 0.37)));
          }
          a = min(1.0, a) * 0.85 + 0.12 * smoothstep(1.0, 0.0, length(o));
          gl_FragColor = vec4(sprayLight(0.9), a * vA * 0.6);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    m.renderOrder = order;
    this.group.add(m);
  }

  /** Fine spray that drifts away from the foot of a fall. */
  private mist(landing: THREE.Vector3, f: Edge, COUNT: number, spread: number, bow = 0): void {
    const data = new Float32Array(COUNT * 4);
    const mp = new Float32Array(COUNT * 3), ms = new Float32Array(COUNT * 2);
    for (let i = 0; i < COUNT; i++) { data[i * 4] = Math.random(); data[i * 4 + 1] = Math.random() * Math.PI * 2; data[i * 4 + 2] = 0.4 + Math.random(); data[i * 4 + 3] = Math.random(); }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
    mg.setAttribute('seed', new THREE.BufferAttribute(ms, 2));
    const mm = new THREE.ShaderMaterial({
      uniforms: { ...allUniforms(), uScale: { value: 600 } },
      transparent: true, depthWrite: false, fog: false,
      vertexShader: /* glsl */ `
        attribute vec2 seed; varying float vA; varying vec3 vC; varying vec3 vX; varying vec3 vY; uniform float uScale;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
          gl_PointSize = seed.y * uScale / max(1.0, -mv.z);
          // right in front of the lens a puff would be one flat pane
          vA = seed.x * smoothstep(0.8, 4.0, -mv.z);
          // the puff as it stands in the world: its middle, and its half width and height
          float half_ = seed.y * 1.1 / projectionMatrix[1][1] * min(1.0, -mv.z);
          vC = position; vX = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * half_; vY = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * half_;
        }`,
      fragmentShader: /* glsl */ `
        ${GLSL_COMMON}
        ${SPRAY_LIGHT}
          varying float vA; varying vec3 vC; varying vec3 vX; varying vec3 vY;
        void main() {
          vec2 o = gl_PointCoord * 2.0 - 1.0;
          float d = length(o);
          float a = smoothstep(1.0, 0.0, d); a *= a;
          // thins out towards the rock, so the puffs are not cut off along its edges
          a *= smoothstep(0.0, 1.1, groundGap(vC + vX * o.x - vY * o.y));
          vec3 col = sprayLight(0.9); col = mix(col, vec3(dot(col, vec3(0.3, 0.55, 0.15))), 0.5);
          ${bow ? /* glsl */ `
          // with the sun behind whoever looks, a bow stands in the drops
          float turn = degrees(acos(clamp(dot(normalize(vC + vX * o.x - vY * o.y - uCamPos), -uSunDir), -1.0, 1.0))), b = (turn - 40.0) / 1.7;
          vec3 hue = clamp(vec3(1.5 - abs(b - 1.05) * 2.2, 1.5 - abs(b - 0.55) * 3.2, 1.5 - abs(b - 0.12) * 3.4), 0.0, 1.0);
          col += hue * uSunColor * ${bow.toFixed(2)} * smoothstep(0.0, 0.12, uSunDir.y) * smoothstep(5.0, 20.0, distance(vC, uCamPos)) * step(-0.4, b) * step(b, 1.8);` : ''}
          gl_FragColor = vec4(col, a * vA * 0.055);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const points = new THREE.Points(mg, mm);
    points.frustumCulled = false;
    points.renderOrder = bow ? 11.5 : 11;
    this.mists.push({ points, data, base: landing.clone(), dir: new THREE.Vector3(f.dirX, 0, f.dirZ), size: spread });
    this.group.add(points);
  }

  /** The pool where it reaches in behind the fall: a fine net over the box `r`, with the bed at every corner. */
  private inlet(world: World, cave: CaveField, r: THREE.Vector4, level: number): THREE.BufferGeometry {
    const S = 0.35, nx = Math.ceil((r.z - r.x) / S), nz = Math.ceil((r.w - r.y) / S), W = nx + 1, bed = new Float32Array(W * (nz + 1)).fill(NaN);
    const X = (i: number) => r.x + (r.z - r.x) * i / nx, Z = (j: number) => r.y + (r.w - r.y) * j / nz;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = X(i), z = Z(j), g = world.surfaceTerrainAt(x, z), f = cave.floorBelow(x, level + 1.2, z, 3);
      if (g < level + 0.3) bed[j * W + i] = Number.isNaN(f) ? g : Math.min(g, f);
      else if (!Number.isNaN(f)) bed[j * W + i] = f;
    }
    // inside the rock: as deep as the water beside it, so the surface runs into the wall instead of fading out before it
    for (let pass = 0; pass < 4; pass++) {
      const was = bed.slice();
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
        if (!Number.isNaN(was[j * W + i])) continue;
        let sum = 0, n = 0;
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const v = i + a < 0 || i + a > nx || j + b < 0 || j + b > nz ? NaN : was[(j + b) * W + i + a];
          if (!Number.isNaN(v)) { sum += v; n++; }
        }
        if (n) bed[j * W + i] = sum / n;
      }
    }
    const pos: number[] = [], idx: number[] = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) pos.push(X(i), level, Z(j));
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
      if (![a, b, c, d].some((k) => Number.isNaN(bed[k]))) idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    still(g);
    g.setAttribute('bed', new THREE.BufferAttribute(bed.map((v) => (Number.isNaN(v) ? level + 1 : v)), 1));
    g.setIndex(idx);
    return g;
  }

  update(dt: number, viewportH: number, cam: THREE.Vector3): void {
    for (const m of this.mists) {
      m.points.visible = m.base.distanceTo(cam) < 260;
      if (m.points.visible) this.drift(m, dt, viewportH);
    }
  }

  private drift(m: Mist, dt: number, viewportH: number): void {
    const pos = m.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    const seed = m.points.geometry.getAttribute('seed') as THREE.BufferAttribute;
    const { base, dir, data: d, size } = m;
    (m.points.material as THREE.ShaderMaterial).uniforms.uScale.value = viewportH * 1.1;
    for (let i = 0; i < d.length / 4; i++) {
      d[i * 4] += dt * 0.22 * d[i * 4 + 2];
      if (d[i * 4] > 1) { d[i * 4] -= 1; d[i * 4 + 1] = Math.random() * Math.PI * 2; d[i * 4 + 3] = Math.random(); }
      // spray is thrown out low across the water and only then drifts up and thins
      const life = d[i * 4], a = d[i * 4 + 1], q = d[i * 4 + 3], r = (0.6 + Math.sqrt(life) * 8.5 * (0.35 + q)) * size;
      pos.setXYZ(i, base.x + Math.cos(a) * r + dir.x * life * 3 * size, base.y + 0.15 + (life * life * (1.2 + q * 5.5) + Math.sqrt(life) * 0.5) * size, base.z + Math.sin(a) * r + dir.z * life * 3 * size);
      seed.setXY(i, Math.sin(life * Math.PI) * (0.55 + 0.45 * q), (2.6 + life * 6.5) * (0.4 + 0.6 * size));
    }
    pos.needsUpdate = true; seed.needsUpdate = true;
  }
}
