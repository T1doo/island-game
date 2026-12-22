import * as THREE from 'three';
import type { World } from './World';

/** A lamp: where its flame is, how far its light reaches on the ground, its colour, how strong the halo round the flame is (0: none),
 * and the height of the floor it lights when that is up in a building. `flat`: the light lies exactly at that height and evenly (a table top). */
export interface LampSpot { x: number; y: number; z: number; r?: number; color?: [number, number, number]; halo?: number; floor?: number; flat?: boolean }

/** How strongly the pools brighten what they lie on, and how much of their own even glow they add. */
const LIFT = 30, EVEN = 0.34;
const RINGS = [0.14, 0.3, 0.48, 0.66, 0.83, 1], SEG = 22;

/**
 * The light of the lamp posts at night, without a single real light (a light that appears costs a recompile of every
 * shader, and dozens of them would cost frames all the time): under each lamp a soft pool of warm light is laid over
 * the ground, following its shape, and round each flame a small halo. Both are added on top of the picture and fade
 * in at dusk with the lamps themselves.
 */
export class LampGlow {
  readonly group = new THREE.Group();
  private level = { value: 0 };
  private scale = { value: 600 };
  private pools: THREE.Mesh[];
  private halos: THREE.Points;

  /** `surface`: the height of what is underfoot at a point, where that is not the bare ground (a plank walk). */
  constructor(world: World, lamps: LampSpot[], surface: (x: number, z: number) => number = (x, z) => world.terrainAt(x, z)) {
    const per = 1 + RINGS.length * SEG;
    const pos = new Float32Array(lamps.length * per * 3), col = new Float32Array(lamps.length * per * 3), fade = new Float32Array(lamps.length * per), index: number[] = [];
    const hp = new Float32Array(lamps.length * 3), hc = new Float32Array(lamps.length * 3);
    // on broken ground the sheet of light rides on the highest point close by, or edges of rock would cut dark shards out of it
    const over = (x: number, z: number) => { let y = surface(x, z); for (const [a, b] of [[0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]]) y = Math.max(y, Math.min(y + 0.5, surface(x + a, z + b))); return y; };
    lamps.forEach((l, n) => {
      const r = l.r ?? 7, c = l.color ?? [1, 0.66, 0.34], base = n * per;
      // a lamp high above the ground lights it less
      const height = Math.max(0.5, l.y - (l.floor ?? world.terrainAt(l.x, l.z))), gain = Math.min(1, 2.6 / height) ** 0.5;
      const set = (i: number, x: number, z: number, f: number) => {
        const k = (base + i) * 3;
        pos[k] = x; pos[k + 1] = (l.floor ?? over(x, z)) + (l.flat ? 0.001 : 0.06 + 0.05 * f); pos[k + 2] = z;
        col[k] = c[0] * gain; col[k + 1] = c[1] * gain; col[k + 2] = c[2] * gain;
        fade[base + i] = l.flat ? Math.min(0.9, f * 3) : f;
      };
      set(0, l.x, l.z, 1);
      RINGS.forEach((t, ring) => {
        for (let s = 0; s < SEG; s++) {
          const a = (s + (ring % 2) * 0.5) / SEG * Math.PI * 2;
          set(1 + ring * SEG + s, l.x + Math.cos(a) * r * t, l.z + Math.sin(a) * r * t, 1 - t);
        }
      });
      for (let s = 0; s < SEG; s++) index.push(base, base + 1 + (s + 1) % SEG, base + 1 + s);
      for (let ring = 0; ring < RINGS.length - 1; ring++) for (let s = 0; s < SEG; s++) {
        const a = base + 1 + ring * SEG + s, b = base + 1 + ring * SEG + (s + 1) % SEG, c2 = a + SEG, d = b + SEG;
        index.push(a, b, d, a, d, c2);
      }
      const h = l.halo ?? 1;
      hp[n * 3] = l.x; hp[n * 3 + 1] = l.y; hp[n * 3 + 2] = l.z;
      hc[n * 3] = c[0] * h; hc[n * 3 + 1] = c[1] * h; hc[n * 3 + 2] = c[2] * h;
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aFade', new THREE.BufferAttribute(fade, 1));
    g.setIndex(index);
    // Light laid over the night in two goes: first what is there already, many times brighter and in the colour of the
    // lamp (so grass, stones and boards show in it), then a faint even glow for what is too dark to be brightened.
    const lay = (gain: number, lift: boolean) => new THREE.ShaderMaterial({
      uniforms: { uLevel: this.level, uGain: { value: gain }, uTint: { value: lift ? new THREE.Color(1.2, 0.86, 0.72) : new THREE.Color(1, 1, 1) } },
      vertexShader: /* glsl */ `
        attribute float aFade; varying vec3 vColor; varying float vFade;
        void main() { vColor = color; vFade = aFade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uLevel, uGain; uniform vec3 uTint; varying vec3 vColor; varying float vFade;
        void main() {
          // bright under the lamp, falling away quickly, with a long faint skirt
          float f = clamp(vFade, 0.0, 1.0);
          gl_FragColor = vec4(vColor * uTint * uLevel * uGain * (0.75 * f * f * f + 0.25 * f * f), 1.0);
        }`,
      vertexColors: true, depthWrite: false, transparent: true, toneMapped: false, side: THREE.DoubleSide,
      ...(lift ? { blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor } : { blending: THREE.AdditiveBlending }),
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    });
    this.pools = [lay(LIFT, true), lay(EVEN, false)].map((m, i) => { const p = new THREE.Mesh(g, m); p.frustumCulled = false; p.renderOrder = 3 + i * 0.1; return p; });

    const hg = new THREE.BufferGeometry();
    hg.setAttribute('position', new THREE.BufferAttribute(hp, 3));
    hg.setAttribute('color', new THREE.BufferAttribute(hc, 3));
    const halo = new THREE.ShaderMaterial({
      uniforms: { uLevel: this.level, uScale: this.scale },
      vertexShader: /* glsl */ `
        uniform float uScale; varying vec3 vColor; varying float vFar;
        void main() {
          vColor = color;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float d = max(0.5, -mv.z);
          // a halo keeps some size far away, so a line of lamps reads as a string of lights up the mountain
          gl_PointSize = clamp(1.7 * uScale / d, 3.0, 90.0);
          vFar = clamp(1.0 - d / 700.0, 0.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uLevel; varying vec3 vColor; varying float vFar;
        void main() {
          float d = clamp(1.0 - length(gl_PointCoord - 0.5) * 2.0, 0.0, 1.0);
          gl_FragColor = vec4(vColor * (d * d * d * 0.55 + pow(d, 12.0) * 0.9) * uLevel * vFar, 1.0);
        }`,
      vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false,
    });
    this.halos = new THREE.Points(hg, halo);
    this.halos.frustumCulled = false; this.halos.renderOrder = 4;
    this.group.add(...this.pools, this.halos);
  }

  /** `viewHeight` in pixels and the camera's field of view size the halos. */
  update(hour: number, viewHeight: number, fov: number): void {
    const night = THREE.MathUtils.clamp(Math.max((hour - 17.6) / 1.2, (6.4 - hour) / 1.0), 0, 1);
    this.level.value = night * 0.5;
    this.scale.value = viewHeight / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2));
    this.group.visible = night > 0.004;
  }
}
