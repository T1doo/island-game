import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import { GLSL_COMMON, allUniforms } from '../render/globals';
import type { World } from './World';

/** Along x, where Crescent Bay has an open sandy shore; metres of sea and of sand on either side of the waterline. */
const WEST = -146, EAST = 126, STEP = 1.6, SEA = 9, SAND = 6.4, ACROSS = 20;

/** The waterline of the bay, evened out along the beach: its z for every step of x from the west. */
function waterline(world: World): number[] {
  const line = Array.from({ length: Math.round((EAST - WEST) / STEP) + 1 }, (_, i) => { const x = WEST + i * STEP; let z = 205; while (z < 268 && world.terrainAt(x, z) > 0) z += 0.2; return z; });
  return line.map((_, i) => { let sum = 0, n = 0; for (let k = -3; k <= 3; k++) if (line[i + k] !== undefined) { sum += line[i + k]; n++; } return sum / n; });
}

const fract = (v: number) => v - Math.floor(v), hash = (n: number) => fract(Math.sin(n * 12.9898) * 43758.5453);

/** The same waves in numbers, for what they reach on the sand. */
export class Shore {
  private line: number[];
  constructor(world: World) { this.line = waterline(world); }
  /** z of the waterline at `x` */
  at(x: number): number { const f = Math.min(this.line.length - 1.001, Math.max(0, (x - WEST) / STEP)), i = Math.floor(f); return this.line[i] + (this.line[i + 1] - this.line[i]) * (f - i); }
  /** How far up the beach the water stands at `x` just now: metres from the waterline. `time` is uTime; the shader below draws the same. */
  front(x: number, time: number): number {
    let most = -9;
    for (let i = 0; i < 2; i++) {
      const c = time / 9.5 + i * 0.5 + 0.1 * Math.sin(x * 0.043) + 0.06 * Math.sin(x * 0.017 + 1.7), k = Math.floor(c), u = c - k, n = k + i * 17;
      const R = 2.3 + 1.5 * hash(n) + 0.7 * Math.sin(x * 0.13 + n * 2.1) + 0.35 * Math.sin(x * 0.41 + n * 5.3), up = Math.min(1, u / 0.42), down = Math.max(0, (u - 0.42) / 0.58);
      most = Math.max(most, -8 + (R + 8) * (1 - (1 - up) ** 1.9) - (R + 2.5) * down ** 1.7);
    }
    return most;
  }
}

/**
 * The last of each wave on the sand of Crescent Bay: a line of foam rolls in, runs up the beach as a thin sheet of water,
 * slides back and leaves lace and a wet shine that mirrors the sky. After dark the foam glows blue, as it does on
 * warm coasts on some summer nights. One strip laid over the beach, one draw call; the sea itself is Ocean.ts.
 */
export class Swash {
  readonly mesh: THREE.Mesh;

  constructor(world: World, assets: GameAssets) {
    const pos: number[] = [], shore: number[] = [], idx: number[] = [], cols = Math.round((EAST - WEST) / STEP);
    waterline(world).forEach((z0, i) => {
      const x = WEST + i * STEP, edge = Math.min(1, i / 8, (cols - i) / 8);
      for (let j = 0; j <= ACROSS; j++) {
        const s = -SEA + (SEA + SAND) * j / ACROSS, z = z0 - s;          // s: metres up the beach from the waterline
        pos.push(x, Math.max(world.terrainAt(x, z) + 0.03, 0.045), z);
        shore.push(s, edge);
      }
    });
    const n = ACROSS + 1;
    for (let i = 0; i < cols; i++) for (let j = 0; j < ACROSS; j++) { const a = i * n + j, b = a + n; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('shore', new THREE.Float32BufferAttribute(shore, 2));
    geo.setIndex(idx);

    const mat = new THREE.ShaderMaterial({
      uniforms: { ...allUniforms(), tNormal: { value: assets.tex.water_n }, tFoam: { value: assets.tex.foam } },
      transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: /* glsl */ `
        attribute vec2 shore;
        varying vec2 vShore;
        varying vec3 vP;
        void main() {
          vShore = shore; vP = position;
          gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        ${GLSL_COMMON}
        uniform sampler2D tNormal;
        uniform sampler2D tFoam;
        varying vec2 vShore;
        varying vec3 vP;
        const float START = -8.0;
        float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
        // how far up the beach a wave gets here
        float reach(float x, float k) { return 2.3 + 1.5 * hash(k) + 0.7 * sin(x * 0.13 + k * 2.1) + 0.35 * sin(x * 0.41 + k * 5.3); }

        void main() {
          float s = vShore.x, x = vP.x;
          vec3 toCam = uCamPos - vP; float dist = length(toCam); vec3 V = toCam / dist;
          vec3 f1 = texture2D(tFoam, vP.xz * 0.12 + vec2(uTime * 0.006, 0.0)).rgb, f2 = texture2D(tFoam, vP.xz * 0.31 - vec2(0.0, uTime * 0.01)).rgb;
          float lace = f1.r * 0.6 + f2.r * 0.55;
          float foam = 0.0, film = 0.0, wet = 0.0, glow = 0.0;
          // two waves, half a beat apart
          for (int i = 0; i < 2; i++) {
            float c = uTime / 9.5 + float(i) * 0.5 + 0.1 * sin(x * 0.043) + 0.06 * sin(x * 0.017 + 1.7), k = floor(c), u = fract(c);
            float R = reach(x, k + float(i) * 17.0);
            float up = clamp(u / 0.42, 0.0, 1.0), down = clamp((u - 0.42) / 0.58, 0.0, 1.0);
            float front = mix(START, R, 1.0 - pow(1.0 - up, 1.9)) - (R + 2.5) * pow(down, 1.7);
            front += (f1.g - 0.5) * 0.7;
            float back = front - s, live = smoothstep(0.0, 0.05, u);          // metres behind the edge of the water
            // the roll of foam at the edge: broad while it comes in, a thread while it slides back
            float width = mix(1.5, 0.22, smoothstep(-3.0, R, front)) * (1.0 - 0.5 * down);
            float roll = smoothstep(-0.05, 0.06, back) * smoothstep(width, 0.0, back) * live * (1.0 - 0.75 * smoothstep(0.1, 0.9, down));
            // lace trailing behind it, thinning with time
            float trail = smoothstep(0.0, 0.1, back) * smoothstep(4.6, 0.3, back) * live * (1.0 - smoothstep(0.25, 1.0, down));
            foam += roll * smoothstep(0.12, 0.42, lace + 0.12) + trail * smoothstep(0.5 + 0.22 * down, 0.8, lace + 0.1) * 0.75;
            // what the wave leaves where it turned
            float mark = smoothstep(0.16, 0.02, abs(s - R + 0.12 - (f1.g - 0.5) * 0.7)) * smoothstep(0.0, 0.12, down) * (1.0 - down);
            foam += mark * smoothstep(0.42, 0.7, lace + 0.1) * 0.6;
            film = max(film, smoothstep(0.0, 0.5, back) * live * (0.4 + 0.6 * smoothstep(0.0, 2.6, back)));
            wet = max(wet, smoothstep(R + 0.25, R - 0.5, s) * step(0.42, u) * (1.0 - 0.8 * down));
            glow += (roll + trail * 0.3 + mark * 0.35) * live;
          }
          foam = clamp(foam, 0.0, 1.0);
          float onSand = smoothstep(-1.4, 0.3, s), edge = vShore.y * smoothstep(-8.9, -7.4, s) * smoothstep(${(SAND - 0.05).toFixed(2)}, ${(SAND - 0.8).toFixed(2)}, s);

          // a thin sheet of water, and the shine it leaves: both mirror the sky
          vec3 rip = texture2D(tNormal, vP.xz * 0.16 + uTime * vec2(0.03, -0.05)).xyz * 2.0 - 1.0;
          vec3 N = normalize(vec3(rip.x * 0.16 * film, 1.0, 0.075 + rip.y * 0.16 * film));
          float fres = 0.03 + 0.97 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0);
          vec3 R3 = reflect(-V, N); R3.y = abs(R3.y);
          vec3 sky = skyGradient(R3) + uSunColor * pow(max(dot(N, normalize(V + uSunDir)), 0.0), 240.0) * 4.0 * smoothstep(-0.02, 0.08, uSunDir.y);
          vec3 light = uSunColor * max(uSunDir.y, 0.0) * 0.32 + uAmbient * 0.42;
          vec3 water = vec3(0.36, 0.78, 0.72) * light;
          float sheet = film * onSand, shine = max(sheet, wet * 0.55 * onSand);
          vec3 col = mix(water, sky, clamp(fres * 1.25, 0.0, 1.0));
          float alpha = max(sheet * (0.2 + 0.75 * fres), shine * fres * 0.85);

          vec3 foamCol = uSunColor * max(uSunDir.y, 0.0) * 0.33 + uAmbient * 0.58;
          col = mix(col, foamCol, foam); alpha = max(alpha, foam * 0.94);
          col = applyMist(applyFog(col, dist), vP);

          // the blue light of the sea at night, brightest where the water is stirred
          float night = 1.0 - smoothstep(0.0, 0.05, uDay);
          float spark = pow(texture2D(tFoam, vP.xz * 0.9 + uTime * vec2(0.05, 0.03)).r, 3.0);
          vec3 blue = vec3(0.02, 0.34, 1.0) * clamp(glow, 0.0, 1.3) * (0.4 + 0.9 * lace + 2.2 * spark) * night;
          col += blue * 1.1 / max(alpha, 0.35); alpha = max(alpha, clamp(glow * night * 0.55, 0.0, 0.8));
          gl_FragColor = vec4(col, alpha * edge);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.renderOrder = 11;          // after the sea
    this.mesh.matrixAutoUpdate = false;
  }
}
