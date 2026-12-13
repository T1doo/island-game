import * as THREE from 'three';
import { GLSL_COMMON, allUniforms } from '../render/globals';

/**
 * Endless grass: a fixed pool of tufts that wraps around the camera. Each tuft looks up the terrain
 * height and ground type on the GPU, so it only grows where the splat map says grass.
 */
export class Grass {
  readonly mesh: THREE.Mesh;
  private total: number;

  constructor(range = 72, count = 84000) {
    // one tuft = 5 curved blades, 3 segments each
    const BLADES = 5, SEG = 2;
    const pos: number[] = [], bladeInfo: number[] = [], idx: number[] = [];
    let v = 0;
    for (let b = 0; b < BLADES; b++) {
      const ang = (b / BLADES) * Math.PI * 2 + (b % 2) * 0.4;
      const r = b === 0 ? 0 : 0.1 + 0.04 * (b % 3);
      const h = 1 - 0.12 * (b % 3);
      for (let s = 0; s <= SEG; s++) {
        const t = s / SEG;
        const w = 0.026 * (1 - t * t * 0.92);
        // local blade coords: x = across, y = up (0..1), z = lean. stored raw; the shader orients them
        pos.push(-w, t * h, 0, w, t * h, 0);
        bladeInfo.push(Math.cos(ang) * r, Math.sin(ang) * r, ang, t, Math.cos(ang) * r, Math.sin(ang) * r, ang, t);
        if (s < SEG) { idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); }
        v += 2;
      }
    }
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('blade', new THREE.Float32BufferAttribute(bladeInfo, 4));
    geo.setIndex(idx);
    const off = new Float32Array(count * 4);
    let seed = 99;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const side = Math.ceil(Math.sqrt(count));
    for (let i = 0; i < count; i++) {
      const gx = i % side, gz = Math.floor(i / side);
      off[i * 4] = ((gx + rand()) / side) * range;
      off[i * 4 + 1] = ((gz + rand()) / side) * range;
      off[i * 4 + 2] = rand();
      off[i * 4 + 3] = rand();
    }
    for (let i = count - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      for (let k = 0; k < 4; k++) { const tmp = off[i * 4 + k]; off[i * 4 + k] = off[j * 4 + k]; off[j * 4 + k] = tmp; }
    }
    geo.setAttribute('offset', new THREE.InstancedBufferAttribute(off, 4));
    geo.instanceCount = count;
    this.total = count;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);

    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    const uniforms = { ...allUniforms(), uRange: { value: range } };
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', /* glsl */ `#include <common>
          ${GLSL_COMMON}
          attribute vec4 blade;
          attribute vec4 offset;
          uniform float uRange;
          varying vec3 vGrassCol;`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
        .replace('#include <begin_vertex>', /* glsl */ `
          vec2 cell = mod(offset.xy - uCamPos.xz, uRange) - uRange * 0.5;
          vec2 wxz = uCamPos.xz + cell;
          float dist = length(cell);
          float ground = terrainHeight(wxz);
          vec2 muv = mapUv(wxz);
          vec4 sp = texture2D(uSplatTex, muv);
          vec4 ax = texture2D(uAuxTex, muv);
          float grassW = 1.0 - sp.r - sp.g * 1.35 - sp.b * 1.6;
          float macro = texture2D(uNoiseTex, wxz * 0.0031).r;
          float patchN = texture2D(uNoiseTex, wxz * 0.035).g;
          // density: thinner under the canopy and where the ground is not grass
          float keep = step(offset.z, smoothstep(0.35, 0.8, grassW) * (1.0 - ax.b * 0.55) * (0.55 + 0.9 * patchN));
          keep *= step(0.7, ground);
          // no grass on faces that are too steep to walk on: those are bare rock (see Terrain.ts)
          vec2 rise = vec2(terrainHeight(wxz + vec2(1.2, 0.0)), terrainHeight(wxz + vec2(0.0, 1.2))) - ground;
          keep *= step(dot(rise, rise), 1.25);
          float fade = 1.0 - smoothstep(uRange * 0.33, uRange * 0.48, dist);
          float hgt = (0.2 + 0.24 * offset.w) * (0.65 + 0.75 * patchN) * (1.0 - ax.b * 0.3) * keep * fade;
          hgt *= smoothstep(0.7, 2.4, distance(vec3(wxz.x, ground + 0.2, wxz.y), uCamPos));
          float t = blade.w;
          float yaw = blade.z + offset.z * 6.283;
          vec2 dir = vec2(cos(yaw), sin(yaw));
          vec2 perp = vec2(-dir.y, dir.x);
          // wind
          float gust = sin(uTime * 0.6 + wxz.x * 0.035 + wxz.y * 0.027) * 0.5 + 0.5;
          float swing = sin(uTime * 2.1 + wxz.x * 0.6 + wxz.y * 0.45 + offset.w * 6.0) * 0.5 + gust;
          vec2 bend = dir * (0.18 + 0.1 * offset.w) + uWind.xz * swing * 0.22 * uWind.y;
          vec2 base = wxz + mat2(dir.x, dir.y, -dir.y, dir.x) * blade.xy * (0.8 + offset.w);
          vec3 transformed = vec3(
            base.x + perp.x * position.x * (1.2 + offset.w) * step(0.001, hgt) + bend.x * t * t * hgt * 2.0,
            ground + position.y * hgt - 0.02,
            base.y + perp.y * position.x * (1.2 + offset.w) * step(0.001, hgt) + bend.y * t * t * hgt * 2.0);
          // colour: dark at the root (matches the ground), bright tips
          vec3 root = mix(vec3(0.055, 0.15, 0.03), vec3(0.03, 0.1, 0.035), ax.b);
          vec3 tip = mix(vec3(0.22, 0.42, 0.075), vec3(0.11, 0.3, 0.08), ax.b);
          tip = mix(tip, vec3(0.4, 0.44, 0.12), smoothstep(0.55, 0.8, texture2D(uNoiseTex, wxz * 0.0031).b) * (1.0 - ax.b) * 0.6);
          vGrassCol = mix(root, tip, t) * (0.8 + 0.45 * macro) * (0.9 + 0.2 * offset.w);
          // a sprinkling of wildflowers on open meadows
          float flower = step(0.965, fract(offset.w * 17.0 + offset.z * 3.0)) * step(ax.b, 0.25) * step(blade.x * blade.x + blade.y * blade.y, 0.0001);
          vec3 fc = mix(mix(vec3(1.0, 0.95, 0.85), vec3(1.0, 0.8, 0.2), step(0.5, offset.z)), vec3(0.95, 0.35, 0.5), step(0.75, offset.w));
          vGrassCol = mix(vGrassCol, fc, flower * smoothstep(0.6, 0.95, t));
          transformed.xz += perp * position.x * flower * t * 3.0;
        `)
        .replace('#include <project_vertex>', /* glsl */ `
          vec4 mvPosition = viewMatrix * vec4(transformed, 1.0);
          gl_Position = projectionMatrix * mvPosition;`)
        .replace('#include <worldpos_vertex>', 'vec4 worldPosition = vec4(transformed, 1.0);');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vGrassCol;')
        .replace('#include <color_fragment>', 'diffuseColor.rgb = vGrassCol;')
        .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
    };
    mat.customProgramCacheKey = () => 'grass-v3';
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = false;
    this.mesh.matrixAutoUpdate = false;
  }

  /** Draw only a fraction of the tufts (they are shuffled, so the lawn thins evenly). */
  setDensity(f: number): void {
    (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.max(1, Math.floor(this.total * f));
  }
}
