import * as THREE from 'three';
import { lampLevel, setLamps, switchLamp, type LampSource } from '../render/lamps';
import type { World } from './World';

/** A lamp: where its flame is, how far its light reaches on the ground, its colour, how strong the halo round the flame is (0: none),
 * and the height of the floor it lights when that is up in a building. */
export interface LampSpot { x: number; y: number; z: number; r?: number; color?: [number, number, number]; halo?: number; floor?: number; /** a name, for one that is not always lit (LampGlow.light) */ id?: string }

const DARK: [number, number, number] = [0, 0, 0];

/**
 * The lamps of the island at night: round each flame a small halo, drawn here, and the light on everything about them,
 * which the shaders of the ground, the plants and the buildings add themselves (render/lamps.ts). Both come up at dusk.
 */
export class LampGlow {
  readonly group = new THREE.Group();
  /** 0 by day, 1 at night. */
  night = 0;
  private level = { value: 0 };
  private scale = { value: 600 };
  private halos: THREE.Points;

  private named = new Map<string, { at: number; source: number; halo: [number, number, number]; color: [number, number, number] }>();

  constructor(world: World, lamps: LampSpot[]) {
    const hp = new Float32Array(lamps.length * 3), hc = new Float32Array(lamps.length * 3), sources: LampSource[] = [];
    lamps.forEach((l, n) => {
      const r = l.r ?? 7, c = l.color ?? [1, 0.66, 0.34], h = l.halo ?? 1;
      hp.set([l.x, l.y, l.z], n * 3); hc.set([c[0] * h, c[1] * h, c[2] * h], n * 3);
      if (l.id) this.named.set(l.id, { at: n, source: r < 0.1 ? -1 : sources.length, halo: [c[0] * h, c[1] * h, c[2] * h], color: c });
      if (r < 0.1) return;         // a flame to be seen, not to see by
      const height = THREE.MathUtils.clamp(l.y - (l.floor ?? world.terrainAt(l.x, l.z)), 0.2, 6);
      sources.push({ x: l.x, y: l.y, z: l.z, reach: Math.hypot(r, height) * 1.12, color: c });
    });
    setLamps(sources);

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
    this.group.add(this.halos);
    for (const id of this.named.keys()) this.light(id, false);
  }

  /** Light a lamp that has a name, or put it out. They start unlit. */
  light(id: string, on: boolean): void {
    const l = this.named.get(id);
    if (!l) return;
    const a = this.halos.geometry.getAttribute('color') as THREE.BufferAttribute;
    a.setXYZ(l.at, ...(on ? l.halo : DARK)); a.needsUpdate = true;
    if (l.source >= 0) switchLamp(l.source, on ? l.color : DARK);
  }

  /** `viewHeight` in pixels and the camera's field of view size the halos. */
  update(hour: number, viewHeight: number, fov: number): void {
    const night = THREE.MathUtils.clamp(Math.max((hour - 17.6) / 1.2, (6.4 - hour) / 1.0), 0, 1);
    this.night = night;
    this.level.value = night * 0.5;
    lampLevel(night);
    this.scale.value = viewHeight / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2));
    this.group.visible = night > 0.004;
  }
}
