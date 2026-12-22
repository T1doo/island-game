import * as THREE from 'three';
import { G, GLSL_COMMON } from '../render/globals';
import { OLD_SUMMIT } from '../render/rockTone';
import { Builder, type RGB, type V3 } from './geo';
import { sharedCaustics } from './material';
import { fbm, noise2 } from './noise';

/** The terrain's own photo textures (one image per layer), handed over by the game; the ruins are cut from the same rock. */
export const sharedLayers: { color: { value: THREE.Texture | null }; normal: { value: THREE.Texture | null } } = { color: { value: null }, normal: { value: null } };
/** How brightly each rune glows: the four rune stones, then the flower in the middle. */
export const runeGlow = { value: [0, 0, 0, 0, 0] };

/**
 * Old stone under the sea: photo rock mapped from three sides, algae and pink crusts on what faces up, the light net of
 * the surface. A vertex with `aSway.x` = 1 belongs to an inlaid rune; `aSway.y` says which.
 * `natural` is living rock (arches, chimneys) instead of pale cut stone.
 */
export function stoneMaterial(natural: boolean): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, G, { tCaustics: sharedCaustics, tLayC: sharedLayers.color, tLayN: sharedLayers.normal, uRune: runeGlow });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aSway;\nvarying vec3 vSt; varying vec3 vSn; varying vec2 vRune;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSt = (modelMatrix * vec4(position, 1.0)).xyz; vSn = mat3(modelMatrix) * normal; vRune = aSway;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        ${GLSL_COMMON}
        uniform highp sampler2DArray tLayC; uniform highp sampler2DArray tLayN;
        uniform sampler2D tCaustics; uniform float uRune[5];
        varying vec3 vSt; varying vec3 vSn; varying vec2 vRune;
        vec3 gBump; float gGlow; vec3 gGlowC;
        const float ROCK = ${natural ? '5.0' : '6.0'};`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        {
          vec3 n = vSn / max(length(vSn), 1e-4), w = pow(abs(n), vec3(5.0)); w /= w.x + w.y + w.z;
          vec3 q = vSt / ${natural ? '4.2' : '1.9'};
          vec3 c = texture(tLayC, vec3(q.zy, ROCK)).rgb * w.x + texture(tLayC, vec3(q.xz, ROCK)).rgb * w.y + texture(tLayC, vec3(q.xy, ROCK)).rgb * w.z;
          vec3 a = texture(tLayN, vec3(q.zy, ROCK)).rgb, b = texture(tLayN, vec3(q.xz, ROCK)).rgb, d = texture(tLayN, vec3(q.xy, ROCK)).rgb;
          float h = a.z * w.x + b.z * w.y + d.z * w.z;
          gBump = vec3(0.0, a.y * 2.0 - 1.0, a.x * 2.0 - 1.0) * w.x + vec3(b.x * 2.0 - 1.0, 0.0, b.y * 2.0 - 1.0) * w.y + vec3(d.x * 2.0 - 1.0, d.y * 2.0 - 1.0, 0.0) * w.z;
          ${natural ? 'c *= vec3(1.3, 1.22, 1.1) * (0.6 + 0.62 * h);' : `c *= ${OLD_SUMMIT}; c = mix(vec3(dot(c, vec3(0.33))), c, 0.45) * vec3(2.15, 2.05, 1.8) * (0.7 + 0.45 * h);`}
          vec2 o = vSt.xz + vSt.y * vec2(0.71, 0.53);
          vec3 n1 = texture2D(uNoiseTex, o * 0.043 + 0.2).rgb, n2 = texture2D(uNoiseTex, o * 0.31 + 0.6).rgb;
          // a carpet of algae and fine sand on what faces up, pink crusts and dark stains lower down
          float up = smoothstep(${natural ? '0.1, 0.8' : '0.35, 0.95'}, n.y + (n2.r - 0.5) * 0.7);
          vec3 turf = texture(tLayC, vec3(vSt.xz / 1.7, 7.0)).rgb * vec3(0.78, 0.98, 0.66);
          c = mix(c, turf, up * ${natural ? '0.75' : '0.55'} * smoothstep(0.3, 0.6, n1.g + n2.b * 0.3));
          float pink = smoothstep(0.5, 0.68, n1.b + (n2.g - 0.5) * 0.5);
          c = mix(c, vec3(dot(c, vec3(0.33))) * vec3(1.34, 0.8, 0.96), pink * ${natural ? '0.7' : '0.5'});
          c *= 0.78 + 0.4 * n1.r;
          diffuseColor.rgb *= c;
          gGlow = 0.0;
          if (vRune.x > 0.5) {
            int k = int(vRune.y + 0.5); gGlow = uRune[k];
            diffuseColor.rgb = mix(diffuseColor.rgb * 0.55, vec3(0.1, 0.4, 0.42), 0.4);
          }
          gGlowC = mix(vec3(0.12, 0.85, 1.0), vec3(0.6, 1.0, 0.9), 0.5 + 0.5 * sin(uTime * 1.7 + vSt.y * 3.0));
        }`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        { vec3 wN = normalize(vSn / max(length(vSn), 1e-4) + gBump * ${natural ? '0.95' : '0.42'}); normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz); }`)
      .replace('#include <opaque_fragment>', /* glsl */ `
        {
          float depth = max(-vSt.y, 0.0);
          vec2 cuv = (vSt.xz - uSunDir.xz * (vSt.y / max(uSunDir.y, 0.35))) * 0.09;
          float c1 = texture2D(tCaustics, cuv + vec2(uTime * 0.021, uTime * 0.013)).r;
          float c2 = texture2D(tCaustics, cuv * 1.3 - vec2(uTime * 0.017, -uTime * 0.019)).g;
          outgoingLight *= 1.0 + (min(c1, c2) * 2.6 + c1 * c2) * 0.9 * exp(-depth * 0.07) * uDay * clamp(dot(normalize(vSn + 1e-5), uSunDir) * 1.2 + 0.1, 0.0, 1.0);
          outgoingLight = max(outgoingLight * seaLight(vSt.y), vec3(0.0));
          outgoingLight += gGlowC * gGlow * 2.6;
        }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `sea-stone-${natural}`;
  return mat;
}

const shade = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];

/** Shapes a stonemason would make, each worn by the sea. All of it goes into one mesh. */
export class Mason extends Builder {
  /** Dents and lost corners: the point pushed in by slow noise. */
  private wear(p: V3, n: V3, amount: number): V3 {
    const k = amount * (fbm(p[0] * 1.3 + p[1] * 0.9, p[2] * 1.3 - p[1] * 0.7, 2, 501) + 0.35 * noise2(p[0] * 5 + p[1] * 3, p[2] * 5 - p[1] * 4, 502));
    return [p[0] + n[0] * k, p[1] + n[1] * k, p[2] + n[2] * k];
  }

  /**
   * A body of revolution about an upright axis: `profile` is [radius, height] from bottom to top. `flute` cuts that many
   * grooves; `slant` breaks the top off along a slope. `at` turns the finished points (a fallen column).
   */
  lathe(profile: [number, number][], sides: number, o: { color?: RGB; flutes?: number; wear?: number; top?: boolean; at?: (p: V3) => V3; jag?: number; ao?: (y: number) => number } = {}): void {
    const col = o.color ?? [1, 1, 1], start = this.count, at = o.at ?? ((p) => p), wear = o.wear ?? 0.03;
    const N = profile.length, H = profile[N - 1][1];
    for (let j = 0; j < N; j++) for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2, [r0, y0] = profile[j];
      const groove = o.flutes ? 0.075 * (1 - Math.pow(Math.abs(Math.cos(a * o.flutes / 2)), 3)) : 0;        // round hollows, sharp ridges between
      let y = y0;
      if (o.jag && y0 > H * 0.6) y -= o.jag * ((y0 - H * 0.6) / (H * 0.4)) * (0.5 + 0.5 * Math.sin(a + 1) + 0.5 * noise2(Math.cos(a) * 2.2, Math.sin(a) * 2.2, 503));
      const n: V3 = [Math.cos(a), 0, Math.sin(a)], r = r0 * (1 - groove);
      const p = this.wear(at([n[0] * r, y, n[2] * r]), n, wear);
      this.vert(p, shade(col, (o.ao ? o.ao(y0) : 1) * (1 - groove * 4.5)));
    }
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < sides; i++) {
      const a = start + j * sides + i, b = start + j * sides + ((i + 1) % sides);
      this.quad(a, a + sides, b + sides, b);
    }
    if (o.top !== false) {                    // a cap of its own vertices, so the rim stays crisp
      const last = profile[N - 1], base = this.count;
      const mid = this.vert(at([0, last[1] - (o.jag ?? 0) * 0.6, 0]), shade(col, 1.02));
      for (let i = 0; i < sides; i++) { const v = (start + (N - 1) * sides + i) * 3; this.vert([this.pos[v], this.pos[v + 1], this.pos[v + 2]], shade(col, 1.02)); }
      for (let i = 0; i < sides; i++) this.tri(mid, base + 1 + ((i + 1) % sides), base + 1 + i);
    }
  }

  /** A cut block with worn edges. `yaw` turns it, `tip` leans it; `at` is its middle. */
  block(at: V3, half: V3, o: { yaw?: number; tip?: number; bevel?: number; wear?: number; color?: RGB; taper?: number } = {}): void {
    const N = 5, bev = o.bevel ?? 0.07, col = o.color ?? [1, 1, 1], cy = Math.cos(o.yaw ?? 0), sy = Math.sin(o.yaw ?? 0), ct = Math.cos(o.tip ?? 0), st = Math.sin(o.tip ?? 0);
    const g = [-1, -0.86, 0, 0.86, 1];
    for (let ax = 0; ax < 3; ax++) for (const sd of [-1, 1]) {
      const start = this.count, u = (ax + 1) % 3, v = (ax + 2) % 3;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const p: V3 = [0, 0, 0]; p[ax] = sd * half[ax]; p[u] = g[i] * half[u]; p[v] = g[j] * half[v];
        // round the edges: pull the point to the surface of a box with rounded corners
        const c: V3 = [0, 1, 2].map((k) => Math.max(-half[k] + bev, Math.min(half[k] - bev, p[k]))) as V3;
        const d: V3 = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], l = Math.hypot(...d) || 1, n: V3 = [d[0] / l, d[1] / l, d[2] / l];
        let q: V3 = [c[0] + n[0] * bev, c[1] + n[1] * bev, c[2] + n[2] * bev];
        if (o.taper) { const k = 1 - o.taper * (q[1] / half[1] * 0.5 + 0.5); q = [q[0] * k, q[1], q[2] * k]; }
        const y1 = q[1] * ct - q[2] * st, z1 = q[1] * st + q[2] * ct;
        const r: V3 = [at[0] + q[0] * cy + z1 * sy, at[1] + y1, at[2] - q[0] * sy + z1 * cy];
        this.vert(this.wear(r, [n[0] * cy + n[2] * sy, n[1], -n[0] * sy + n[2] * cy], o.wear ?? 0.045), shade(col, 0.8 + 0.2 * (q[1] / half[1] * 0.5 + 0.5)));
      }
      for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
        const a = start + j * N + i;
        if (sd > 0) this.quad(a, a + 1, a + N + 1, a + N); else this.quad(a, a + N, a + N + 1, a + 1);
      }
    }
  }

  /** An inlaid line that can glow: rune number `k`. */
  inlay(path: V3[], r: number, k: number): void { this.tube(path, () => r, 6, () => [1, 1, 1], () => 1, k); }

  /** Living rock along a path (an arch, a chimney): a tube swollen and gnawed by noise. */
  rockTube(path: V3[], radius: (t: number) => number, sides: number, seed: number, rough = 0.5): { p: V3; n: V3 }[] {
    const skin: { p: V3; n: V3 }[] = [];
    const n = path.length, start = this.count;
    for (let k = 0; k < n; k++) {
      const p = path[k], a = path[Math.max(0, k - 1)], b = path[Math.min(n - 1, k + 1)];
      const T = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      const U = new THREE.Vector3(0, 0, 1).addScaledVector(T, -T.z).normalize(), V = new THREE.Vector3().crossVectors(T, U);
      for (let s = 0; s < sides; s++) {
        const an = (s / sides) * Math.PI * 2, dx = U.x * Math.cos(an) + V.x * Math.sin(an), dy = U.y * Math.cos(an) + V.y * Math.sin(an), dz = U.z * Math.cos(an) + V.z * Math.sin(an);
        const R = radius(k / (n - 1)), qx = p[0] + dx * R, qy = p[1] + dy * R, qz = p[2] + dz * R;
        const nz = fbm(qx / 3.4 + qy / 4.1, qz / 3.4 - qy / 3.7, 3, seed) + 0.5 * noise2(qx / 1.1 - qy / 1.3, qz / 1.1 + qy / 0.9, seed + 1)
          + 0.22 * Math.pow(1 - Math.abs(noise2(qx / 0.62 + qz / 0.9, qy / 0.34 + qx / 2.3, seed + 2)), 3) - 0.1;      // ledges and gnawed grooves
        const rr = R * (1 + rough * nz);
        this.vert([p[0] + dx * rr, p[1] + dy * rr, p[2] + dz * rr], shade([1, 1, 1], 0.72 + 0.35 * (dy * 0.5 + 0.5) + 0.25 * nz));
        skin.push({ p: [p[0] + dx * rr, p[1] + dy * rr, p[2] + dz * rr], n: [dx, dy, dz] });
      }
    }
    for (let k = 0; k < n - 1; k++) for (let s = 0; s < sides; s++) {
      const a = start + k * sides + s, b = start + k * sides + ((s + 1) % sides);
      this.quad(a, b, b + sides, a + sides);
    }
    return skin;
  }
}
