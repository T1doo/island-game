import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import { GLSL_COMMON, allUniforms } from '../render/globals';
import { WET_GLSL } from '../render/wet';
import { BROOK, FALL, LAKE_CENTRE, LAKE_LEVEL, SLIDE, lakeEdge, slidePoint } from './Lake';
import type { World } from './World';
import type { CaveField } from '../cave/field';

const FRESH_FRAG = /* glsl */ `
  ${GLSL_COMMON}
  ${WET_GLSL}
  uniform sampler2D tNormal;
  uniform sampler2D tFoam;
  uniform sampler2D tNoise;
  uniform float uFlow;
  varying vec3 vWPos;
  varying vec2 vUv;      // x: across (0..1), y: metres along
  varying float vFoamy;
  #ifdef CUT
    uniform vec4 uCut;     // x0, z0, x1, z1
  #endif
  #ifdef BED
    varying float vBed;
  #endif
  void main() {
    #ifdef CUT
      if (vWPos.x > uCut.x && vWPos.z > uCut.y && vWPos.x < uCut.z && vWPos.z < uCut.w) discard;
    #endif
    vec3 toCam = uCamPos - vWPos;
    float dist = length(toCam);
    vec3 V = toCam / dist;
    #ifdef BED
      float ground = vBed;
    #else
      float ground = terrainHeight(vWPos.xz);
    #endif
    float depth = max(vWPos.y - ground, 0.0);
    vec2 fuv = vec2(vUv.x * 2.2, vUv.y * 0.22);
    vec3 n1 = texture2D(tNormal, fuv * 0.9 + vec2(0.0, -uTime * 0.16 * uFlow)).xyz * 2.0 - 1.0;
    vec3 n2 = texture2D(tNormal, fuv * 2.1 + vec2(0.3, -uTime * 0.27 * uFlow)).xyz * 2.0 - 1.0;
    vec3 N = normalize(vec3(n1.x + n2.x, 2.3, n1.y + n2.y));
    if (uRain.x > 0.02 && dist < 34.0) { vec2 rr = rainRings(vWPos.xz, uTime); N = normalize(N + vec3(rr.x, 0.0, rr.y) * 0.28 * smoothstep(34.0, 14.0, dist) * min(uRain.x * 1.5, 1.0)); }
    float fres = 0.03 + 0.97 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0);
    float shade = texture2D(uAuxTex, mapUv(vWPos.xz)).b;
    vec3 lightCol = (uSunColor * max(uSunDir.y, 0.0) * 0.3 + uAmbient * 0.27) * (1.0 - 0.45 * shade);
    float a1 = 1.0 - exp(-depth * 1.1);
    // clear over the shallows so the bed shows, deepening to a green-blue
    vec3 body = mix(vec3(0.15, 0.4, 0.32), vec3(0.012, 0.15, 0.16), a1) * lightCol;
    vec3 R = reflect(-V, N); R.y = abs(R.y);
    // fresh water sits under trees and cliffs: it mirrors foliage more than sky
    vec3 env = mix(vec3(0.05, 0.16, 0.07), vec3(0.16, 0.3, 0.14), R.y) * (uSunColor * 0.25 + uAmbient * 0.5);
    vec3 refl = mix(skyGradient(R), env, 0.66 + 0.3 * shade);
    vec3 H = normalize(V + uSunDir);
    refl += uSunColor * pow(max(dot(N, H), 0.0), 300.0) * 5.0 * smoothstep(0.0, 0.1, uSunDir.y);
    vec3 col = mix(body, refl, fres * 0.8);
    float alpha = clamp(0.34 + a1 * 0.58 + fres * 0.5, 0.0, 0.96) * smoothstep(0.0, 0.12, depth);
    // quiet water: a few flecks drifting on the current and a soft line of foam along the bank
    float fp = texture2D(tFoam, fuv * 1.3 + vec2(0.0, -uTime * 0.22 * uFlow)).r;
    float fp2 = texture2D(tFoam, fuv * 3.1 + vec2(0.1, -uTime * 0.31 * uFlow)).r;
    float bank = smoothstep(0.2, 0.03, depth);
    float foam = smoothstep(0.93, 1.1, fp * 0.5 + fp2 * 0.4 + min(vFoamy, 0.3) * 0.6 + bank * 0.3);
    // white water: where the bed drops, streaks race downstream and the surface turns opaque
    float tt = uTime * uFlow;
    float s1 = texture2D(tNoise, vec2(vUv.x * 1.7 + 0.13, vUv.y * 0.1 - tt * 0.5)).g;
    float s2 = texture2D(tNoise, vec2(vUv.x * 3.9, vUv.y * 0.22 - tt * 0.85)).b;
    float s3 = texture2D(tFoam, vec2(vUv.x * 2.3, vUv.y * 0.3 - tt * 1.05)).r;
    float streak = s1 * 0.55 + s2 * 0.35 + s3 * 0.25;
    float rough = smoothstep(0.03, 0.25, vFoamy);
    float white = smoothstep(0.72, 1.2, streak + vFoamy * 0.62) * rough;
    foam = max(foam * 0.8, white) * smoothstep(0.0, 0.06, depth);
    // lit like the big fall, so a whole chute of it does not glow
    vec3 spray = (uSunColor * 0.16 + uAmbient * 0.3) * mix(vec3(0.5, 0.78, 0.84), vec3(0.95, 0.99, 1.0), smoothstep(0.45, 0.8, streak + vFoamy * 0.25));
    col = mix(col, mix(lightCol * 1.25, spray, rough), foam * 0.9);
    alpha = max(alpha, foam * 0.92);
    // a chute frays at the sides instead of ending on a ruled line
    float sl = texture2D(tNoise, vec2(0.37, vUv.y * 0.21 - tt * 0.3)).r, sr = texture2D(tNoise, vec2(0.81, vUv.y * 0.19 - tt * 0.27)).r;
    float sides = smoothstep(0.0, 0.08 + 0.3 * sl, vUv.x) * smoothstep(1.0, 0.92 - 0.3 * sr, vUv.x);
    alpha *= mix(1.0, sides * (0.55 + 0.45 * smoothstep(0.4, 0.7, streak)), smoothstep(0.55, 0.95, vFoamy));
    col = applyMist(applyFog(col, dist), vWPos);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const FRESH_VERT = /* glsl */ `
  attribute float foamy;
  varying vec3 vWPos;
  varying vec2 vUv;
  varying float vFoamy;
  #ifdef BED
    attribute float bed;
    varying float vBed;
  #endif
  void main() {
    #ifdef BED
      vBed = bed;
    #endif
    vUv = uv; vFoamy = foamy;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;

interface Fall { x: number; z: number; dirX: number; dirZ: number; top: number; bottom: number; width: number }
/** Spray that rises where a fall lands. */
interface Mist { points: THREE.Points; data: Float32Array; base: THREE.Vector3; dir: THREE.Vector3; size: number }

/** River, pool and waterfall on the mountain, and the brook, the fall and the lake in the western forest. */
export class Waterworks {
  readonly group = new THREE.Group();
  private mists: Mist[] = [];
  /** where the forest fall lands (sound, spray on whoever stands there) */
  readonly lakeFall = new THREE.Vector3();

  constructor(world: World, assets: GameAssets, cave: CaveField) {
    const tex = assets.tex;
    const freshMat = (flow: number) => new THREE.ShaderMaterial({
      uniforms: { ...allUniforms(), tNormal: { value: tex.water_n }, tFoam: { value: tex.foam }, tNoise: { value: tex.noise }, uFlow: { value: flow } },
      vertexShader: FRESH_VERT, fragmentShader: FRESH_FRAG, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    });
    const lm = world.meta.landmarks;

    const ribbon = (pts: number[][], lift: number, extra: number, flow: number, foamEnds: [number, number], draped = true) => {
      const pos: number[] = [], uv: number[] = [], foamy: number[] = [], idx: number[] = [];
      let along = 0, carried = 0;
      const ACROSS = 6;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
        let tx = b[0] - a[0], tz = b[2] - a[2];
        const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
        const step = i > 0 ? Math.hypot(p[0] - pts[i - 1][0], p[2] - pts[i - 1][2]) : 0;
        along += step;
        const half = p[3] / 2 + extra;
        const t = i / (pts.length - 1);
        const f = Math.max(foamEnds[0] * Math.max(0, 1 - t * 14), foamEnds[1] * Math.max(0, 1 - (1 - t) * 14));
        // steep stretches turn white, and the churn carries a few metres into the pool below
        const slope = Math.max(0, (a[1] - b[1]) / l);
        carried = Math.max(Math.min(1, Math.max(0, slope - 0.05) * 3), carried - step * 0.3);
        // on a chute the water is a skin sliding over the rock, so it is draped on the ground itself
        const chute = !draped ? 0 : Math.min(1, Math.max(0, (slope - 0.15) / 0.25));
        const hw = half - 0.35 * chute;
        for (let k = 0; k <= ACROSS; k++) {
          const s = k / ACROSS * 2 - 1, x = p[0] - tz * hw * s, z = p[2] + tx * hw * s;
          const y = p[1] + lift;
          pos.push(x, chute > 0 ? y + (world.terrainAt(x, z) + 0.4 - y) * chute : y, z);
          uv.push(k / ACROSS, along);
          foamy.push(Math.min(1, f * 0.8 + carried));
        }
        if (i < pts.length - 1) for (let k = 0; k < ACROSS; k++) {
          const a0 = i * (ACROSS + 1) + k, b0 = a0 + 1, c0 = a0 + ACROSS + 1, d0 = c0 + 1;
          idx.push(a0, c0, b0, b0, c0, d0);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('foamy', new THREE.Float32BufferAttribute(foamy, 1));
      g.setIndex(idx);
      const m = new THREE.Mesh(g, freshMat(flow));
      m.renderOrder = 8;
      this.group.add(m);
    };
    const river = world.meta.river.filter((p) => p[1] > -0.2);
    ribbon(river, 0.05, 1.2, 1, [0.5, 0]);       // wide enough to run under the banks; churned where it leaves the pool
    ribbon(world.meta.upper, 0.08, 0.7, 1.5, [0.45, 0.6]);   // wells up at the spring, quickens at the lip

    // still water: a disc with a few rings so it can carry per-vertex foam
    const disc = (c: { x: number; z: number; level: number }, reach: number[], RINGS: number, cut?: THREE.Vector4): THREE.BufferGeometry => {
      const pos: number[] = [], uv: number[] = [], foamy: number[] = [], idx: number[] = [], SEGS = reach.length;
      for (let r = 0; r <= RINGS; r++) for (let s = 0; s < SEGS; s++) {
        const a = (s / SEGS) * Math.PI * 2, rad = (r / RINGS) * reach[s];
        const x = c.x + Math.cos(a) * rad, z = c.z + Math.sin(a) * rad;
        pos.push(x, c.level, z);
        uv.push(x * 0.16, z * 1.6);
        foamy.push(0);
      }
      for (let r = 0; r < RINGS; r++) for (let s = 0; s < SEGS; s++) {
        const a = r * SEGS + s, b = r * SEGS + ((s + 1) % SEGS), c = a + SEGS, d = b + SEGS;
        idx.push(a, b, c, b, d, c);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('foamy', new THREE.Float32BufferAttribute(foamy, 1));
      g.setIndex(idx);
      const mat = freshMat(0.25);
      if (cut) { mat.defines = { CUT: '' }; mat.uniforms.uCut = { value: cut }; }
      const m = new THREE.Mesh(g, mat);
      m.renderOrder = 8;
      this.group.add(m);
      return g;
    };
    let poolGeo: THREE.BufferGeometry;
    // Behind the fall the pool runs on into the cave. The ground of the island says nothing about the bed there, so this part
    // of the surface carries its own: the lower of the shore and the floor of the passage.
    const IN = new THREE.Vector4(15.5, -76.5, 26, -66);
    {
      const SEGS = 72, R = lm.pool.r + 6;
      // the surface is cut to the shore: it reaches just under the bank where the ground rises out of the water,
      // and stops at the rim where the outlet opens, so no edge of it ever hangs in the air
      const reach: number[] = [];
      for (let s = 0; s < SEGS; s++) {
        const a = (s / SEGS) * Math.PI * 2;
        let rr = lm.pool.r + 1.0;
        for (let d = 4; d <= R; d += 0.5) if (world.terrainAt(lm.pool.x + Math.cos(a) * d, lm.pool.z + Math.sin(a) * d) > lm.pool.level + 0.05) { rr = Math.min(R, d + 0.9); break; }
        reach.push(rr);
      }
      const sm = reach.map((_, k) => Math.min(reach[k], (reach[(k + SEGS - 1) % SEGS] + reach[k] + reach[(k + 1) % SEGS]) / 3 + 0.4));
      poolGeo = disc(lm.pool, sm, 8, IN);
    }
    const inlet = this.inlet(world, cave, IN, lm.pool.level);
    {
      const mat = freshMat(0.25);
      mat.defines = { BED: '' };
      const m = new THREE.Mesh(inlet, mat);
      m.renderOrder = 8;
      this.group.add(m);
    }
    // the lake in the forest, cut just under its bank
    const lakeGeo = disc({ ...LAKE_CENTRE, level: LAKE_LEVEL }, Array.from({ length: 96 }, (_, s) => {
      const a = (s / 96) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a);
      for (let d = 8; d < 26; d += 0.25) if (lakeEdge(LAKE_CENTRE.x + c * d, LAKE_CENTRE.z + q * d) > 0.7) return d;
      return 26;
    }), 10);
    // the brook: it lies a little under its banks and gathers speed towards the edge
    const brook = BROOK.map(([x, z, w]) => [x, world.terrainAt(x, z) + 0.3, z, w]);
    for (let i = 1; i < brook.length; i++) brook[i][1] = Math.min(brook[i][1], brook[i - 1][1] - 0.02);
    const fine: number[][] = [];
    for (let i = 0; i + 1 < brook.length; i++) for (let q = 0; q < 4; q++) fine.push(brook[i].map((v, k) => v + (brook[i + 1][k] - v) * q / 4));
    fine.push(brook[brook.length - 1]);
    ribbon(fine, 0, 0.45, 1.2, [0.35, 0.3]);
    // and a skin of it running down the bamboo slide
    const flume: number[][] = [], q = { x: 0, y: 0, z: 0 };
    for (let s = 0; s <= SLIDE.length - 1.02; s += 0.125) { slidePoint(s, q); flume.push([q.x, q.y, q.z, 0.6]); }
    ribbon(flume, 0.055, 0, 3.2, [0.6, 0.6], false);
    const lip = brook[brook.length - 1][1];

    // waterfall: a sheet that leaves the lip and arcs into the pool
    const pour = (f: Fall, waters: THREE.BufferGeometry[], landing: THREE.Vector3, churn: number, drops: number, spread: number): void => {
      const H = f.top - f.bottom;
      const SEG = 40, ACROSS = 8;
      const pos: number[] = [], uv: number[] = [], idx: number[] = [];
      const sx = -f.dirZ, sz = f.dirX;
      const hw = f.width * 0.5;
      // furthest distance along the fall direction at which rock still reaches height y
      const clear = (y: number): number => {
        let m = -3;
        for (let d = -3; d <= 24; d += 0.25) for (const s of [-1, -0.5, 0, 0.5, 1]) {
          if (world.heightAt(f.x + f.dirX * d + sx * hw * s, f.z + f.dirZ * d + sz * hw * s) > y - 0.35) m = d;
        }
        return m;
      };
      const d0 = clear(f.top - 1.2);            // where the lip actually breaks
      let out = d0 - 3.0;
      const rows: [number, number][] = [[out, f.top + 0.12], [d0 - 1.2, f.top + 0.12]];
      for (let i = 1; i <= SEG; i++) {
        const t = i / SEG;
        const y = f.top + 0.12 - (H + 0.4) * (0.4 * t * t + 0.6 * t);
        out = Math.max(out, clear(y) + 0.5, d0 + 2.4 * Math.sqrt(t));
        rows.push([out, y]);
      }
      landing.set(f.x + f.dirX * (out + 0.3), f.bottom, f.z + f.dirZ * (out + 0.3));
      for (const water of waters) {
        const pp = water.getAttribute('position'), fo = water.getAttribute('foamy') as THREE.BufferAttribute;
        for (let i = 0; i < pp.count; i++) fo.setX(i, Math.max(0, 1 - Math.hypot(pp.getX(i) - landing.x, pp.getZ(i) - landing.z) / churn));
      }
      rows.forEach(([o, y], i) => {
        const t = i === 0 ? -0.06 : Math.max(0, i - 1) / SEG;     // the run-up to the lip is the stream still
        const w = hw * (1 + 0.2 * Math.max(0, t));
        for (let k = 0; k <= ACROSS; k++) {
          const s = (k / ACROSS) * 2 - 1;
          const bulge = (1 - s * s) * 0.45 * Math.min(1, i / 3);
          pos.push(f.x + f.dirX * (o + bulge) + sx * w * s, y, f.z + f.dirZ * (o + bulge) + sz * w * s);
          uv.push(k / ACROSS, t);
        }
        if (i < rows.length - 1) for (let k = 0; k < ACROSS; k++) {
          const a = i * (ACROSS + 1) + k, b = a + 1, c = a + ACROSS + 1, d = c + 1;
          idx.push(a, c, b, b, c, d);
        }
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      const mat = new THREE.ShaderMaterial({
        uniforms: { ...allUniforms(), tFoam: { value: tex.foam }, tNoise: { value: tex.noise }, uHeight: { value: H } },
        transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
        vertexShader: /* glsl */ `
          varying vec2 vUv; varying vec3 vWPos;
          void main() { vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vWPos = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
        fragmentShader: /* glsl */ `
          ${GLSL_COMMON}
          uniform sampler2D tFoam; uniform sampler2D tNoise; uniform float uHeight;
          varying vec2 vUv; varying vec3 vWPos;
          void main() {
            float fall = vUv.y * uHeight;
            // streaks accelerate as they fall
            float sp = uTime * (0.55 + vUv.y * 0.5);
            float a = texture2D(tNoise, vec2(vUv.x * 1.6, fall * 0.035 - sp * 0.35)).g;
            float b = texture2D(tNoise, vec2(vUv.x * 4.0 + 0.3, fall * 0.07 - sp * 0.6)).b;
            float c = texture2D(tFoam, vec2(vUv.x * 2.0, fall * 0.06 - sp * 0.5)).r;
            float streak = a * 0.55 + b * 0.35 + c * 0.35;
            // ragged sides, and veils that keep their place across the lip
            float ragL = texture2D(tNoise, vec2(0.37, fall * 0.045 - sp * 0.22)).r, ragR = texture2D(tNoise, vec2(0.81, fall * 0.05 - sp * 0.25)).r;
            float edge = smoothstep(0.0, 0.06 + 0.24 * ragL, vUv.x) * smoothstep(1.0, 0.94 - 0.24 * ragR, vUv.x);
            float veil = mix(0.62, 1.0, smoothstep(0.34, 0.58, texture2D(tNoise, vec2(vUv.x * 1.25 + 0.2, 0.31)).g));
            float body = smoothstep(0.32, 0.7, streak + 0.12);
            float fine = texture2D(tFoam, vec2(vUv.x * 5.0 + a * 0.2, fall * 0.11 - sp * 0.85)).r;
            // over the lip the water is still glassy and green; it tears into white a few metres down
            float torn = smoothstep(0.0, 0.11, vUv.y + (streak - 0.55) * 0.1);
            float alpha = edge * mix(0.6, veil * (0.3 + 0.62 * body + 0.2 * fine), torn);
            alpha *= smoothstep(-0.02, 0.03, vUv.y) * mix(1.0, 0.85, smoothstep(0.75, 1.0, vUv.y));
            vec3 lightCol = uSunColor * 0.16 + uAmbient * 0.3;
            vec3 white = mix(vec3(0.38, 0.72, 0.8), vec3(0.93, 0.98, 1.0), clamp(body * 0.75 + fine * 0.35, 0.0, 1.0));
            vec3 glass = mix(vec3(0.16, 0.5, 0.5), vec3(0.75, 0.93, 0.95), smoothstep(0.5, 0.8, streak));
            vec3 col = mix(glass, white, torn) * lightCol;
            col = mix(col, lightCol, smoothstep(0.85, 1.0, vUv.y) * 0.7);
            col = applyMist(applyFog(col, distance(vWPos, uCamPos)), vWPos);
            // where the sheet brushes the cliff it goes over into it instead of being cut along the rock's facets
            alpha *= smoothstep(0.0, 0.35, groundGap(vWPos));
            gl_FragColor = vec4(col, alpha * 0.93);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      });
      const m = new THREE.Mesh(g, mat);
      m.renderOrder = 9;
      this.group.add(m);

      // mist
      const COUNT = drops, data = new Float32Array(COUNT * 4);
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
          varying float vA; varying vec3 vC; varying vec3 vX; varying vec3 vY;
          void main() {
            vec2 o = gl_PointCoord * 2.0 - 1.0;
            float d = length(o);
            float a = smoothstep(1.0, 0.0, d); a *= a;
            // thins out towards the rock, so the puffs are not cut off along its edges
            a *= smoothstep(0.0, 1.1, groundGap(vC + vX * o.x - vY * o.y));
            vec3 col = uSunColor * 0.14 + uAmbient * 0.3;
            gl_FragColor = vec4(col, a * vA * 0.1);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      });
      const points = new THREE.Points(mg, mm);
      points.frustumCulled = false;
      points.renderOrder = 11;
      this.mists.push({ points, data, base: landing.clone(), dir: new THREE.Vector3(f.dirX, 0, f.dirZ), size: spread });
      this.group.add(points);
    };
    pour(lm.fall, [poolGeo, inlet], new THREE.Vector3(), 9, 260, 1);
    pour({ ...FALL, top: lip, bottom: LAKE_LEVEL }, [lakeGeo], this.lakeFall, 5, 90, 0.5);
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
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { pos.push(X(i), level, Z(j)); uv.push(X(i) * 0.16, Z(j) * 1.6); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
      if (![a, b, c, d].some((k) => Number.isNaN(bed[k]))) idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('foamy', new THREE.BufferAttribute(new Float32Array(pos.length / 3), 1));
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
      seed.setXY(i, Math.sin(life * Math.PI) * (0.55 + 0.45 * q), (1.6 + life * 4.5) * (0.4 + 0.6 * size));
    }
    pos.needsUpdate = true; seed.needsUpdate = true;
  }
}
