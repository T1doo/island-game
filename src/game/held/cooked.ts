import * as THREE from 'three';
import { fish, fishScale, foodMaterial, Held } from './index';

/** Bites out of a fish: x and y of the middle and the radius, in fish lengths (mouth 0, tail -1). A radius of 0: none. */
export const BITES = 4;

/**
 * A fish over the fire and on its way into the mouth: each flank browns by itself, and bites come out of the back until the
 * bones are left between head and tail. One material for all kinds, so that nothing has to be compiled at the campfire.
 */
export class CookedFish extends THREE.Group {
  private u = { uCook: { value: new THREE.Vector2() }, uBites: { value: Array.from({ length: BITES }, () => new THREE.Vector3()) }, uGone: { value: 0 } };
  private bodies = new Map<string, THREE.Group>();
  private bones = new Held('fishBones');
  private mat: THREE.MeshStandardMaterial;
  private shown: THREE.Group | null = null;
  /** length in metres as it is drawn */
  length = 0.3;

  constructor() {
    super();
    const { from, own } = foodMaterial(), base = from.onBeforeCompile;
    this.mat = own;
    this.mat.name = 'held-cooked';
    this.mat.side = THREE.DoubleSide;
    this.mat.onBeforeCompile = (sh, r) => {
      base.call(from, sh, r);
      Object.assign(sh.uniforms, this.u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFish;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFish = position;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', /* glsl */ `#include <common>
          varying vec3 vFish; uniform vec2 uCook; uniform vec3 uBites[${BITES}]; uniform float uGone;
          float fHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
          float fNoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(mix(fHash(i), fHash(i + vec3(1, 0, 0)), f.x), mix(fHash(i + vec3(0, 1, 0)), fHash(i + vec3(1, 1, 0)), f.x), f.y),
              mix(mix(fHash(i + vec3(0, 0, 1)), fHash(i + vec3(1, 0, 1)), f.x), mix(fHash(i + vec3(0, 1, 1)), fHash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
        .replace('#include <map_fragment>', /* glsl */ `#include <map_fragment>
          float grain = fNoise(vFish * 38.0) * 0.6 + fNoise(vFish * 95.0) * 0.4;
          // how near the edge of a bite: below 0 is gone
          float rim = 1.0;
          for (int i = 0; i < ${BITES}; i++) if (uBites[i].z > 0.0) rim = min(rim, distance(vFish.xy, uBites[i].xy) - uBites[i].z * (0.9 + 0.22 * grain));
          if (uGone > 0.5) rim = min(rim, -min(-0.215 - vFish.x, vFish.x + 0.86) + 0.05 * (grain - 0.5));
          if (rim < 0.0) discard;
          float side = smoothstep(-0.018, 0.018, vFish.z + 0.012 * (grain - 0.5));
          float cook = mix(uCook.y, uCook.x, side);
          // skin: dull and pale first, then gold, brown, and black where it blisters
          float c = cook + (grain - 0.5) * 0.5 * smoothstep(0.2, 0.9, cook);
          vec3 skin = diffuseColor.rgb; float lum = dot(skin, vec3(0.3, 0.55, 0.15));
          skin = mix(skin, mix(vec3(lum), skin, 0.55) * 0.85 + vec3(0.10, 0.085, 0.06), smoothstep(0.1, 0.55, c));
          skin = mix(skin, vec3(0.62, 0.30, 0.075) * (0.45 + 1.1 * lum), 0.86 * smoothstep(0.5, 0.95, c));
          skin = mix(skin, vec3(0.20, 0.075, 0.022) * (0.5 + 0.9 * lum), 0.9 * smoothstep(1.15, 1.6, c));
          skin = mix(skin, vec3(0.012, 0.010, 0.010), 0.95 * smoothstep(1.55, 1.95, c));
          // the flesh inside
          float in_ = gl_FrontFacing ? 1.0 - smoothstep(0.006, 0.02, rim) : 1.0;
          vec3 flesh = mix(vec3(0.86, 0.62, 0.52), vec3(0.93, 0.86, 0.72), smoothstep(0.3, 0.7, cook)) * (0.78 + 0.3 * fNoise(vec3(vFish.x * 26.0, vFish.y * 80.0, vFish.z * 30.0)));
          diffuseColor.rgb = mix(skin, flesh, in_);`)
        .replace('#include <roughnessmap_fragment>', /* glsl */ `#include <roughnessmap_fragment>
          roughnessFactor = mix(mix(roughnessFactor, 0.26 + 0.2 * grain, smoothstep(0.3, 0.8, cook)), 0.92, max(in_, smoothstep(1.4, 1.9, c)));`)
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n          metalnessFactor *= 1.0 - max(in_, smoothstep(0.1, 0.5, cook));');
    };
    this.mat.customProgramCacheKey = () => 'held-cooked';
    this.bones.visible = false;
    this.add(this.bones);
    this.setFish('bream', 30);
  }

  /** The body of one kind, with its points in fish lengths (the packs keep theirs under nodes of their own). */
  private body(id: string): THREE.Group {
    let g = this.bodies.get(id);
    if (g) return g;
    g = new THREE.Group();
    const src = fish(id), m = new THREE.Matrix4();
    src.updateMatrixWorld(true);
    const inv = src.matrixWorld.clone().invert();
    src.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const geo = mesh.geometry.clone(), at = geo.getAttribute('position');
      geo.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: at.count * 3 }, (_, i) => at.getComponent(Math.floor(i / 3), i % 3)), 3));
      geo.applyMatrix4(m.multiplyMatrices(inv, mesh.matrixWorld));
      const copy = new THREE.Mesh(geo, this.mat);
      copy.castShadow = copy.receiveShadow = true;
      g!.add(copy);
    });
    const box = new THREE.Box3().setFromObject(g);
    g.userData.deep = Math.max(box.max.y, -box.min.y);
    this.bodies.set(id, g);
    return g;
  }

  /** Raw and whole. Mouth at the origin, nose along +X, as the fish of the pack. */
  setFish(id: string, cm: number): void {
    const g = this.body(id);
    if (this.shown !== g) { this.shown?.removeFromParent(); this.add(g); this.shown = g; }
    this.length = fishScale(cm);
    g.scale.setScalar(this.length);
    this.bones.scale.set(this.length, this.length * Math.min(1.3, Math.max(0.3, (g.userData.deep as number) / 0.17)), this.length);
    this.setCook(0, 0);
    this.whole();
  }

  /** 0 raw, about 1 golden, 1.5 brown, 2 black: the flank towards +Z, and the other one. */
  setCook(a: number, b: number): void { this.u.uCook.value.set(a, b); }
  whole(): void { for (const b of this.u.uBites.value) b.set(0, 0, 0); this.u.uGone.value = 0; this.bones.visible = false; }
  /** A bite out of the back (or, `y` below 0, the belly) at `x` metres behind the mouth. */
  bite(i: number, x: number, y: number, r: number): void { this.u.uBites.value[i % BITES].set(-x / this.length, y, r / this.length); this.bones.visible = true; }
  /** Nothing but bones between the head and the tail. */
  picked(): void { this.u.uGone.value = 1; this.bones.visible = true; }
}
