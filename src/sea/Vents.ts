import * as THREE from 'three';
import { G } from '../render/globals';
import type { World } from '../world/World';
import type { V3 } from './geo';
import { SEA_SITES } from './seabed';
import { Mason, stoneMaterial } from './stone';

const PER = 170;
/** Where air rises from the sea floor: a diver who swims into the bubbles can fill their lungs without going up. */
const SPOTS: [number, number][] = [
  [SEA_SITES.ruins.x + 19, SEA_SITES.ruins.z - 4], [SEA_SITES.arch.x + 2, SEA_SITES.arch.z + 7], [SEA_SITES.blueHole.x + 5, SEA_SITES.blueHole.z + 3],
  [60, 545], [-118, 645], [140, 648], [262, 470], [-250, 520],
];

/** Chimneys on the sea floor with columns of bubbles. The bubbles are a formula of time in the vertex shader. */
export class Vents {
  readonly group = new THREE.Group();
  readonly list: { x: number; y: number; z: number; h: number }[] = [];
  private pts: THREE.Points;

  constructor(world: World) {
    const m = new Mason(), pos: number[] = [], seed: number[] = [];
    SPOTS.forEach(([x, z], k) => {
      const y = world.terrainAt(x, z), H = 1.5 + (k * 0.37 % 1) * 1.1;
      const stack = (dx: number, dz: number, h: number, r: number, s: number) => {
        const n = 30, path: V3[] = Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [x + dx + Math.sin(t * 2.4 + s) * 0.22 * h * t, y - 0.5 + (h + 0.5) * t, z + dz + Math.cos(t * 2.1 + s) * 0.18 * h * t]; });
        m.rockTube(path, (t) => r * (1.5 - 1.05 * t + 0.5 * Math.pow(1 - t, 5)) , 30, 640 + k * 3 + Math.round(s), 0.55);
        return path[n];
      };
      const top = stack(0, 0, H, 0.5, k);
      stack(0.75, 0.35, H * 0.55, 0.34, k + 1.3); stack(-0.5, 0.65, H * 0.4, 0.3, k + 2.6); stack(-0.35, -0.75, H * 0.3, 0.36, k + 4);
      const h = Math.min(17, -top[1] - 0.4);
      this.list.push({ x: top[0], y: top[1], z: top[2], h });
      for (let i = 0; i < PER; i++) { pos.push(top[0], top[1], top[2]); seed.push(i / PER + Math.sin(i * 12.9) * 0.01, Math.abs(Math.sin(i * 78.233 + k) * 43758.5) % 1, h); }
      world.addBlock({ minX: x - 0.55, maxX: x + 0.55, minZ: z - 0.55, maxZ: z + 0.55, y0: y - 1, y1: y + H - 0.1 });
    });
    const rock = new THREE.Mesh(m.build(), stoneMaterial(true));
    rock.name = 'sea-chimneys'; rock.receiveShadow = true; rock.castShadow = true; rock.frustumCulled = false;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 3));
    this.pts = new THREE.Points(g, new THREE.ShaderMaterial({
      name: 'sea-vents', transparent: true, depthWrite: false,
      uniforms: { uTime: G.uTime, uScale: { value: 600 }, uFogColor: G.uFogColor },
      vertexShader: /* glsl */ `
        attribute vec3 aSeed; uniform float uTime; uniform float uScale; varying float vFade;
        void main() {
          float h = aSeed.z, t = fract(aSeed.x + uTime * (0.95 + 0.5 * aSeed.y) / h), up = t * h, a = aSeed.y * 40.0;
          float wide = 0.07 + 0.62 * (1.0 - exp(-up * 0.22));
          vec3 p = position + vec3(cos(a + up * 0.9) * wide * fract(aSeed.y * 7.3), up, sin(a + up * 0.8) * wide * fract(aSeed.y * 5.1));
          p.xz += vec2(sin(uTime * 4.0 + a), cos(uTime * 3.6 + a * 1.7)) * 0.03;
          vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
          float d = max(-mv.z, 0.05), size = (0.045 + 0.17 * pow(fract(aSeed.y * 13.7), 3.0)) * (0.7 + 0.5 * t);
          gl_PointSize = clamp(size * uScale / d, 1.5, 110.0);
          vFade = exp(-d * 0.045) * smoothstep(0.0, 0.03, t) * (1.0 - smoothstep(0.93, 1.0, t));
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uFogColor; varying float vFade;
        void main() {
          vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q);
          if (r > 1.0 || vFade < 0.01) discard;
          float rim = smoothstep(0.45, 1.0, r), glint = smoothstep(0.16, 0.0, length(q - vec2(-0.32, -0.38)));
          vec3 c = mix(uFogColor * 1.5 + 0.12, vec3(0.86, 0.98, 1.0), rim * 0.8) + glint * 0.6;
          gl_FragColor = vec4(c, (0.1 + 0.62 * rim + glint * 0.7) * vFade);
        }`,
    }));
    this.pts.name = 'sea-vents'; this.pts.frustumCulled = false; this.pts.renderOrder = 12;
    this.group.add(rock, this.pts);
  }

  setScale(s: number): void { (this.pts.material as THREE.ShaderMaterial).uniforms.uScale.value = s; }
  /** The point is inside a column of bubbles. */
  inside(p: THREE.Vector3): boolean { return this.list.some((v) => Math.hypot(p.x - v.x, p.z - v.z) < 1.7 && p.y + 1.2 > v.y - 0.8 && p.y < v.y + v.h); }
  update(cam: THREE.Vector3, underwater: boolean): void { this.group.visible = underwater && this.list.some((v) => Math.hypot(cam.x - v.x, cam.z - v.z) < 90); }
}
