import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import { GLSL_COMMON, allUniforms } from '../render/globals';
import type { World } from './World';

const FRESH_FRAG = /* glsl */ `
  ${GLSL_COMMON}
  uniform sampler2D tNormal;
  uniform sampler2D tFoam;
  uniform float uFlow;
  varying vec3 vWPos;
  varying vec2 vUv;      // x: across (0..1), y: metres along
  varying float vFoamy;
  void main() {
    vec3 toCam = uCamPos - vWPos;
    float dist = length(toCam);
    vec3 V = toCam / dist;
    float ground = terrainHeight(vWPos.xz);
    float depth = max(vWPos.y - ground, 0.0);
    vec2 fuv = vec2(vUv.x * 2.2, vUv.y * 0.22);
    vec3 n1 = texture2D(tNormal, fuv * 0.9 + vec2(0.0, -uTime * 0.16 * uFlow)).xyz * 2.0 - 1.0;
    vec3 n2 = texture2D(tNormal, fuv * 2.1 + vec2(0.3, -uTime * 0.27 * uFlow)).xyz * 2.0 - 1.0;
    vec3 N = normalize(vec3(n1.x + n2.x, 3.2, n1.y + n2.y));
    float fres = 0.03 + 0.97 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
    vec3 lightCol = uSunColor * max(uSunDir.y, 0.0) * 0.3 + uAmbient * 0.27;
    float a1 = 1.0 - exp(-depth * 1.9);
    float shade = texture2D(uAuxTex, mapUv(vWPos.xz)).b;
    vec3 body = mix(vec3(0.3, 0.8, 0.7), vec3(0.02, 0.34, 0.42), a1) * lightCol;
    vec3 R = reflect(-V, N); R.y = abs(R.y);
    // fresh water sits under trees and cliffs: it mirrors foliage more than sky
    vec3 env = mix(vec3(0.05, 0.16, 0.07), vec3(0.16, 0.3, 0.14), R.y) * (uSunColor * 0.25 + uAmbient * 0.5);
    vec3 refl = mix(skyGradient(R), env, 0.5 + 0.35 * shade);
    vec3 H = normalize(V + uSunDir);
    refl += uSunColor * pow(max(dot(N, H), 0.0), 300.0) * 5.0 * smoothstep(0.0, 0.1, uSunDir.y);
    vec3 col = mix(body, refl, fres * 0.8);
    float alpha = clamp(0.5 + a1 * 0.42 + fres * 0.5, 0.0, 0.96) * smoothstep(0.0, 0.1, depth);
    // foam: streaks on the current, more where the bed is shallow or near the falls
    float fp = texture2D(tFoam, fuv * 1.3 + vec2(0.0, -uTime * 0.22 * uFlow)).r;
    float fp2 = texture2D(tFoam, fuv * 3.1 + vec2(0.1, -uTime * 0.31 * uFlow)).r;
    float foam = smoothstep(0.78, 1.0, fp * 0.5 + fp2 * 0.4 + vFoamy * 0.5 + smoothstep(0.18, 0.0, depth) * 0.25);
    foam *= smoothstep(0.0, 0.05, depth);
    col = mix(col, lightCol * 1.25, foam * 0.85);
    alpha = max(alpha, foam * 0.9);
    col = applyFog(col, dist);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const FRESH_VERT = /* glsl */ `
  attribute float foamy;
  varying vec3 vWPos;
  varying vec2 vUv;
  varying float vFoamy;
  void main() {
    vUv = uv; vFoamy = foamy;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;

/** River ribbon, waterfall pool, the waterfall sheet and its mist. */
export class Waterworks {
  readonly group = new THREE.Group();
  private mist: THREE.Points;
  private mistData: Float32Array;
  private impact = new THREE.Vector3();

  constructor(world: World, assets: GameAssets) {
    const tex = assets.tex;
    const freshMat = (flow: number) => new THREE.ShaderMaterial({
      uniforms: { ...allUniforms(), tNormal: { value: tex.water_n }, tFoam: { value: tex.foam }, uFlow: { value: flow } },
      vertexShader: FRESH_VERT, fragmentShader: FRESH_FRAG, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    });
    const lm = world.meta.landmarks;

    const ribbon = (pts: number[][], lift: number, extra: number, flow: number, foamEnds: [number, number]) => {
      const pos: number[] = [], uv: number[] = [], foamy: number[] = [], idx: number[] = [];
      let along = 0;
      const ACROSS = 4;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
        let tx = b[0] - a[0], tz = b[2] - a[2];
        const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
        if (i > 0) along += Math.hypot(p[0] - pts[i - 1][0], p[2] - pts[i - 1][2]);
        const half = p[3] / 2 + extra;
        const t = i / (pts.length - 1);
        const f = Math.max(foamEnds[0] * Math.max(0, 1 - t * 14), foamEnds[1] * Math.max(0, 1 - (1 - t) * 14));
        // steeper stretches foam more
        const slope = i > 0 ? Math.max(0, (pts[i - 1][1] - p[1]) / Math.max(0.1, Math.hypot(p[0] - pts[i - 1][0], p[2] - pts[i - 1][2]))) : 0;
        for (let k = 0; k <= ACROSS; k++) {
          const s = k / ACROSS * 2 - 1;
          pos.push(p[0] - tz * half * s, p[1] + lift, p[2] + tx * half * s);
          uv.push(k / ACROSS, along);
          foamy.push(Math.min(1, f * 0.8 + Math.max(0, slope - 0.05) * 3));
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
    ribbon(river, 0.05, 0.7, 1, [1, 0]);
    ribbon(world.meta.upper, 0.08, 0.7, 1.5, [0, 1]);

    // pool: a disc with a few rings so it can carry per-vertex foam
    let poolGeo: THREE.BufferGeometry;
    {
      const pos: number[] = [], uv: number[] = [], foamy: number[] = [], idx: number[] = [];
      const RINGS = 8, SEGS = 40, R = lm.pool.r + 6;
      const fx = lm.fall.x + lm.fall.dirX * 2.5, fz = lm.fall.z + lm.fall.dirZ * 2.5;
      for (let r = 0; r <= RINGS; r++) for (let s = 0; s < SEGS; s++) {
        const a = (s / SEGS) * Math.PI * 2, rad = (r / RINGS) * R;
        const x = lm.pool.x + Math.cos(a) * rad, z = lm.pool.z + Math.sin(a) * rad;
        pos.push(x, lm.pool.level, z);
        uv.push(x * 0.16, z * 1.6);
        foamy.push(Math.max(0, 1 - Math.hypot(x - fx, z - fz) / 9));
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
      poolGeo = g;
      const m = new THREE.Mesh(g, freshMat(0.25));
      m.renderOrder = 8;
      this.group.add(m);
    }

    // waterfall: a sheet that leaves the lip and arcs into the pool
    {
      const f = lm.fall, H = f.top - f.bottom;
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
      this.impact.set(f.x + f.dirX * (out + 0.3), f.bottom, f.z + f.dirZ * (out + 0.3));
      {
        const pp = poolGeo.getAttribute('position'), fo = poolGeo.getAttribute('foamy') as THREE.BufferAttribute;
        for (let i = 0; i < pp.count; i++) fo.setX(i, Math.max(0, 1 - Math.hypot(pp.getX(i) - this.impact.x, pp.getZ(i) - this.impact.z) / 9));
      }
      rows.forEach(([o, y], i) => {
        const t = Math.max(0, i - 1) / SEG;
        const w = hw * (1 + 0.2 * t);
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
            float edge = smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x);
            float body = smoothstep(0.32, 0.7, streak + 0.12);
            float fine = texture2D(tFoam, vec2(vUv.x * 5.0 + a * 0.2, fall * 0.11 - sp * 0.85)).r;
            float alpha = edge * (0.3 + 0.62 * body + 0.2 * fine);
            alpha *= mix(1.0, 0.85, smoothstep(0.75, 1.0, vUv.y));
            vec3 lightCol = uSunColor * 0.16 + uAmbient * 0.3;
            vec3 col = mix(vec3(0.38, 0.72, 0.8), vec3(0.93, 0.98, 1.0), clamp(body * 0.75 + fine * 0.35, 0.0, 1.0)) * lightCol;
            col = mix(col, lightCol, smoothstep(0.85, 1.0, vUv.y) * 0.7);
            col = applyFog(col, distance(vWPos, uCamPos));
            gl_FragColor = vec4(col, alpha * 0.93);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      });
      const m = new THREE.Mesh(g, mat);
      m.renderOrder = 9;
      this.group.add(m);

      // mist
      const COUNT = 160;
      this.mistData = new Float32Array(COUNT * 4);
      const mp = new Float32Array(COUNT * 3), ms = new Float32Array(COUNT * 2);
      for (let i = 0; i < COUNT; i++) { this.mistData[i * 4] = Math.random(); this.mistData[i * 4 + 1] = Math.random() * Math.PI * 2; this.mistData[i * 4 + 2] = 0.4 + Math.random(); this.mistData[i * 4 + 3] = Math.random(); }
      const mg = new THREE.BufferGeometry();
      mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
      mg.setAttribute('seed', new THREE.BufferAttribute(ms, 2));
      const mm = new THREE.ShaderMaterial({
        uniforms: { ...allUniforms(), uScale: { value: 600 } },
        transparent: true, depthWrite: false, fog: false,
        vertexShader: /* glsl */ `
          attribute vec2 seed; varying float vA; uniform float uScale;
          void main() { vA = seed.x; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = seed.y * uScale / max(1.0, -mv.z); }`,
        fragmentShader: /* glsl */ `
          ${GLSL_COMMON}
          varying float vA;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            float a = smoothstep(1.0, 0.0, d); a *= a;
            vec3 col = uSunColor * 0.14 + uAmbient * 0.3;
            gl_FragColor = vec4(col, a * vA * 0.16);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      });
      this.mist = new THREE.Points(mg, mm);
      this.mist.frustumCulled = false;
      this.mist.renderOrder = 11;
      this.mist.userData.base = this.impact.clone();
      this.mist.userData.dir = new THREE.Vector3(f.dirX, 0, f.dirZ);
      this.group.add(this.mist);
    }
  }

  update(dt: number, viewportH: number): void {
    const pos = this.mist.geometry.getAttribute('position') as THREE.BufferAttribute;
    const seed = this.mist.geometry.getAttribute('seed') as THREE.BufferAttribute;
    const base = this.mist.userData.base as THREE.Vector3, dir = this.mist.userData.dir as THREE.Vector3;
    (this.mist.material as THREE.ShaderMaterial).uniforms.uScale.value = viewportH * 1.1;
    const d = this.mistData;
    for (let i = 0; i < d.length / 4; i++) {
      d[i * 4] += dt * 0.22 * d[i * 4 + 2];
      if (d[i * 4] > 1) { d[i * 4] -= 1; d[i * 4 + 1] = Math.random() * Math.PI * 2; d[i * 4 + 3] = Math.random(); }
      const life = d[i * 4], a = d[i * 4 + 1], r = 1.0 + life * 6.5 * (0.4 + d[i * 4 + 3]);
      pos.setXYZ(i, base.x + Math.cos(a) * r * 0.9 + dir.x * life * 2.5, base.y + 0.3 + life * (2.0 + d[i * 4 + 3] * 5.0), base.z + Math.sin(a) * r * 0.9 + dir.z * life * 2.5);
      seed.setXY(i, Math.sin(life * Math.PI), 2.2 + life * 5.5);
    }
    pos.needsUpdate = true; seed.needsUpdate = true;
  }
}
