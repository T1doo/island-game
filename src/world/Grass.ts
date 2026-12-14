import * as THREE from 'three';
import { GLSL_COMMON, allUniforms } from '../render/globals';

interface RingOpts { range: number; count: number; blades: number; width: number; height: number; spread: number; seed: number }

/**
 * Endless grass: pools of tufts that wrap around the camera. Each tuft looks up the terrain height and
 * ground type on the GPU, so it only grows where the splat map says grass. A dense ring of fine blades
 * sits close to the camera; a sparser ring of broader blades carries the lawn into the distance.
 */
export class Grass {
  readonly mesh = new THREE.Group();
  private rings: { geo: THREE.InstancedBufferGeometry; total: number }[] = [];

  constructor() {
    this.addRing({ range: 30, count: 46000, blades: 8, width: 0.017, height: 1.0, spread: 0.2, seed: 99 });
    this.addRing({ range: 96, count: 62000, blades: 6, width: 0.03, height: 1.12, spread: 0.42, seed: 7 });
  }

  private addRing(o: RingOpts): void {
    const pos: number[] = [], bladeInfo: number[] = [], idx: number[] = [];
    let seed = o.seed;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let b = 0; b < o.blades; b++) {
      const ang = rand() * Math.PI * 2;
      const r = b === 0 ? 0 : o.spread * Math.sqrt(rand());
      const h = 0.62 + 0.38 * rand();
      const v = pos.length / 3;
      // 5 vertices: base pair, mid pair, tip.  position = (side, t, relative height)
      for (const [side, t] of [[-1, 0], [1, 0], [-0.72, 0.5], [0.72, 0.5], [0, 1]]) {
        pos.push(side, t, h);
        bladeInfo.push(Math.cos(ang) * r, Math.sin(ang) * r, ang, rand());
      }
      // every vertex of a blade must share the random: overwrite with the first
      const first = bladeInfo[v * 4 + 3];
      for (let k = 1; k < 5; k++) bladeInfo[(v + k) * 4 + 3] = first;
      idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2, v + 2, v + 3, v + 4);
    }
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('blade', new THREE.Float32BufferAttribute(bladeInfo, 4));
    geo.setIndex(idx);
    const off = new Float32Array(o.count * 4);
    const side = Math.ceil(Math.sqrt(o.count));
    for (let i = 0; i < o.count; i++) {
      const gx = i % side, gz = Math.floor(i / side);
      off[i * 4] = ((gx + rand()) / side) * o.range;
      off[i * 4 + 1] = ((gz + rand()) / side) * o.range;
      off[i * 4 + 2] = rand();
      off[i * 4 + 3] = rand();
    }
    for (let i = o.count - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      for (let k = 0; k < 4; k++) { const tmp = off[i * 4 + k]; off[i * 4 + k] = off[j * 4 + k]; off[j * 4 + k] = tmp; }
    }
    geo.setAttribute('offset', new THREE.InstancedBufferAttribute(off, 4));
    geo.instanceCount = o.count;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);

    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    const uniforms = { ...allUniforms(), uRange: { value: o.range }, uWidth: { value: o.width }, uHeight: { value: o.height } };
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', /* glsl */ `#include <common>
          ${GLSL_COMMON}
          attribute vec4 blade;
          attribute vec4 offset;
          uniform float uRange, uWidth, uHeight;
          varying vec3 vGrassCol;
          varying vec3 vGrassN;
          varying float vTip;`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
        .replace('#include <begin_vertex>', /* glsl */ `
          vec2 cell = mod(offset.xy - uCamPos.xz, uRange) - uRange * 0.5;
          vec2 wxz0 = uCamPos.xz + cell;
          float dist = length(cell);
          float rnd = blade.w, t = position.y;
          float yaw = blade.z + offset.z * 6.283;
          vec2 dir = vec2(cos(yaw), sin(yaw));
          vec2 perp = vec2(-dir.y, dir.x);
          float c0 = cos(offset.w * 6.283), s0 = sin(offset.w * 6.283);
          vec2 base = wxz0 + mat2(c0, s0, -s0, c0) * blade.xy;
          float ground = terrainHeight(base);
          vec2 muv = mapUv(wxz0);
          vec4 sp = texture2D(uSplatTex, muv);
          vec4 ax = texture2D(uAuxTex, muv);
          float grassW = 1.0 - sp.r - sp.g * 1.5 - sp.b * 1.7;
          float macro = texture2D(uNoiseTex, wxz0 * 0.0031).r;
          float sunny = smoothstep(0.55, 0.8, texture2D(uNoiseTex, wxz0 * 0.0031).b) * (1.0 - ax.b);
          float patchN = texture2D(uNoiseTex, wxz0 * 0.035).g;
          float clump = texture2D(uNoiseTex, wxz0 * 0.19 + 0.3).r;
          // steep ground is bare rock in the terrain shader: keep the lawn off it
          float gx = terrainHeight(base + vec2(1.2, 0.0)) - terrainHeight(base - vec2(1.2, 0.0));
          float gz = terrainHeight(base + vec2(0.0, 1.2)) - terrainHeight(base - vec2(0.0, 1.2));
          float flatness = 1.0 - smoothstep(1.7, 2.25, length(vec2(gx, gz)));
          // density: thinner under the canopy and where the ground is not grass
          float keep = step(offset.z, smoothstep(0.3, 0.75, grassW) * (1.0 - ax.b * 0.6) * (0.5 + 0.95 * patchN) * flatness);
          keep *= step(0.7, ground);
          float fade = 1.0 - smoothstep(uRange * 0.36, uRange * 0.49, dist);
          float hgt = (0.12 + 0.14 * offset.w) * (0.6 + 0.7 * patchN) * (0.8 + 0.4 * clump) * (1.0 - ax.b * 0.45) * position.z * uHeight * keep * fade;
          hgt *= smoothstep(0.5, 1.8, distance(vec3(base.x, ground + 0.2, base.y), uCamPos));
          // blades get broader with distance so the lawn keeps its cover with fewer of them
          float wid = uWidth * (0.6 + dist * 0.06) * (0.75 + 0.5 * rnd) * step(0.001, hgt);
          // wind: rolling gusts plus a fast flutter
          float gust = sin(uTime * 0.6 + base.x * 0.035 + base.y * 0.027) * 0.5 + 0.5;
          float swing = sin(uTime * 2.1 + base.x * 0.6 + base.y * 0.45 + rnd * 6.0) * 0.5 + gust;
          vec2 bend = dir * (0.16 + 0.22 * rnd) + uWind.xz * swing * 0.24 * uWind.y;
          float curve = t * t;
          vec3 transformed = vec3(
            base.x + perp.x * position.x * wid + bend.x * curve * hgt * 2.0,
            ground + t * hgt * (1.0 - 0.18 * curve) - 0.015,
            base.y + perp.y * position.x * wid + bend.y * curve * hgt * 2.0);
          // soft lighting: mostly the ground normal, a little of the blade's own facing
          vGrassN = normalize(vec3(-gx * 0.4 + dir.x * 0.35 + bend.x * curve, 1.0, -gz * 0.4 + dir.y * 0.35 + bend.y * curve));
          // colour: dark at the root (matches the ground), bright tips, every blade a little different
          vec3 root = mix(vec3(0.05, 0.105, 0.022), vec3(0.022, 0.065, 0.024), ax.b);
          vec3 tip = mix(vec3(0.2, 0.36, 0.06), vec3(0.085, 0.24, 0.06), ax.b);
          tip = mix(tip, vec3(0.36, 0.4, 0.09), sunny * 0.6);
          tip = mix(tip, vec3(0.42, 0.4, 0.14), step(0.9, rnd) * 0.55);            // a few dry blades
          tip *= 0.82 + 0.36 * fract(rnd * 7.31);
          vGrassCol = mix(root, tip, smoothstep(0.0, 0.85, t)) * (0.78 + 0.42 * macro);
          vTip = t;
        `)
        .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalize((viewMatrix * vec4(vGrassN, 0.0)).xyz);')
        .replace('#include <project_vertex>', /* glsl */ `
          vec4 mvPosition = viewMatrix * vec4(transformed, 1.0);
          gl_Position = projectionMatrix * mvPosition;`)
        .replace('#include <worldpos_vertex>', 'vec4 worldPosition = vec4(transformed, 1.0);');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', /* glsl */ `#include <common>
          uniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec3 uCamPos;
          varying vec3 vGrassCol; varying vec3 vGrassN; varying float vTip;`)
        .replace('#include <color_fragment>', 'diffuseColor.rgb = vGrassCol;')
        .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''))
        // sunlight glowing through the blade tips when looking towards the sun
        .replace('#include <opaque_fragment>', /* glsl */ `
          {
            vec3 vdir = normalize(-vViewPosition);
            vec3 sunV = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
            float back = pow(max(dot(-vdir, sunV), 0.0), 4.0);
            outgoingLight += vGrassCol * uSunColor * back * vTip * 0.5 * vec3(1.0, 1.0, 0.5);
          }
          #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => 'grass-v4';
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.matrixAutoUpdate = false;
    this.mesh.add(mesh);
    this.rings.push({ geo, total: o.count });
  }

  /** Draw only a fraction of the tufts (they are shuffled, so the lawn thins evenly). */
  setDensity(f: number): void {
    for (const r of this.rings) r.geo.instanceCount = Math.max(1, Math.floor(r.total * f));
  }
}
