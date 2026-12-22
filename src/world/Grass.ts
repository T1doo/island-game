import * as THREE from 'three';
import { lampLit } from '../render/lamps';
import { GLSL_COMMON, allUniforms } from '../render/globals';
import type { World } from './World';

interface RingOpts { range: number; count: number; blades: number; width: number; height: number; spread: number; seed: number; /** blades that bend in the middle */ joint: boolean }

/**
 * Endless grass: pools of tufts that wrap around the camera. Each tuft looks up the terrain height and
 * ground type on the GPU, so it only grows where the splat map says grass. A dense ring of fine blades
 * sits close to the camera; a sparser ring of broader blades carries the lawn into the distance.
 *
 * Each pool is cut into a grid of tiles, and `update` draws only the tiles the camera can see: most of the lawn
 * around the camera is behind it or off to the sides. A pool is one draw call all the same: where its tufts stand is kept
 * in a texture, every tile holds equally many, and the shader is told the numbers of the tiles that are in view.
 */
export class Grass {
  readonly mesh = new THREE.Group();
  private rings: Ring[] = [];
  /** ground that is built over, as a map of squares half a metre wide that repeats around the camera */
  private bare = new THREE.DataTexture(new Uint8Array(BARE_N * BARE_N), BARE_N, BARE_N, THREE.RedFormat, THREE.UnsignedByteType);
  private bareRects: Rect[] = [];
  private paved: Rect[] = [];
  private bareAt = new THREE.Vector2(1e9, 1e9);

  constructor() {
    this.bare.wrapS = this.bare.wrapT = THREE.RepeatWrapping;
    this.bare.magFilter = this.bare.minFilter = THREE.NearestFilter;
    this.bare.needsUpdate = true;
    // (counts are squares of a multiple of TILES, so that every tile gets equally many)
    this.addRing({ range: 30, count: 216 ** 2, blades: 9, width: 0.0105, height: 1.12, spread: 0.24, seed: 99, joint: true });
    // (a blade in the distance is a few pixels: one triangle each, and twice as many of them)
    this.addRing({ range: 96, count: 248 ** 2, blades: 11, width: 0.024, height: 1.08, spread: 0.5, seed: 7, joint: false });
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
      // base pair, mid pair, tip.  position = (side, t, relative height)
      const verts = o.joint ? [[-1, 0], [1, 0], [-0.78, 0.5], [0.78, 0.5], [0, 1]] : [[-1, 0], [1, 0], [0, 1]];
      for (const [side, t] of verts) {
        pos.push(side, t, h);
        bladeInfo.push(Math.cos(ang) * r, Math.sin(ang) * r, ang, rand());
      }
      // every vertex of a blade must share the random: overwrite with the first
      const first = bladeInfo[v * 4 + 3];
      for (let k = 1; k < verts.length; k++) bladeInfo[(v + k) * 4 + 3] = first;
      if (o.joint) idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2, v + 2, v + 3, v + 4); else idx.push(v, v + 1, v + 2);
    }
    const position = new THREE.Float32BufferAttribute(pos, 3), blade = new THREE.Float32BufferAttribute(bladeInfo, 4);
    const index = new THREE.Uint16BufferAttribute(idx, 1);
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
    // the tufts of each tile, still in shuffled order, so that drawing fewer of them thins the lawn evenly
    const size = o.range / TILES;
    const lists: number[][] = Array.from({ length: TILES * TILES }, () => []);
    for (let i = 0; i < o.count; i++) {
      const tx = Math.min(TILES - 1, Math.floor(off[i * 4] / size)), tz = Math.min(TILES - 1, Math.floor(off[i * 4 + 1] / size));
      lists[tz * TILES + tx].push(off[i * 4], off[i * 4 + 1], off[i * 4 + 2], off[i * 4 + 3]);
    }
    const per = Math.max(...lists.map((l) => l.length / 4)), rows = Math.ceil(per * lists.length / TUFTS_W);
    const places = new Float32Array(TUFTS_W * rows * 4).fill(2);          // (a tuft that a tile is short of has 2 for its chance to grow: it never does)
    lists.forEach((list, t) => places.set(list, t * per * 4));
    const tufts = new THREE.DataTexture(places, TUFTS_W, rows, THREE.RGBAFormat, THREE.FloatType);
    tufts.needsUpdate = true;
    const ring: Ring = { range: o.range, size, per, tiles: { value: new Int32Array(TILES * TILES).map((_, t) => t) }, each: { value: per }, count: TILES * TILES, mesh: null!, geo: new THREE.InstancedBufferGeometry() };

    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    const uniforms = { ...allUniforms(), uRange: { value: o.range }, uWidth: { value: o.width }, uHeight: { value: o.height }, uBare: { value: this.bare }, uTufts: { value: tufts }, uTiles: ring.tiles, uEach: ring.each };
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', /* glsl */ `#include <common>
          ${GLSL_COMMON}
          attribute vec4 blade;
          uniform highp sampler2D uTufts;
          uniform int uTiles[${TILES * TILES}];
          uniform int uEach;
          uniform float uRange, uWidth, uHeight, uClose;
          uniform sampler2D uBare;
          varying vec3 vGrassCol;
          varying vec3 vGrassN;
          varying float vTip;`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
        .replace('#include <begin_vertex>', /* glsl */ `
          int tuft = uTiles[gl_InstanceID / uEach] * ${per} + gl_InstanceID % uEach;
          vec4 offset = texelFetch(uTufts, ivec2(tuft % ${TUFTS_W}, tuft / ${TUFTS_W}), 0);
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
          keep *= step(0.7, ground) * step(texture2D(uBare, base / float(${BARE_N * BARE_M})).r, 0.5);
          float fade = 1.0 - smoothstep(uRange * 0.36, uRange * 0.49, dist);
          float hgt = (0.1 + 0.13 * offset.w + 0.12 * step(0.86, fract(offset.w * 9.7)) * clump) * (0.55 + 0.8 * patchN) * (0.65 + 0.7 * clump) * (1.0 - ax.b * 0.45) * position.z * uHeight * keep * fade;
          hgt *= smoothstep(0.5, 1.8, distance(vec3(base.x, ground + 0.2, base.y), uCamPos) * uClose);
          // blades get broader with distance so the lawn keeps its cover with fewer of them
          float wid = uWidth * (0.6 + dist * 0.06) * (0.75 + 0.5 * rnd) * step(0.001, hgt);
          // wind: rolling gusts plus a fast flutter
          float gust = sin(uTime * 0.6 + base.x * 0.035 + base.y * 0.027) * 0.5 + 0.5;
          float swing = sin(uTime * 2.1 + base.x * 0.6 + base.y * 0.45 + rnd * 6.0) * 0.5 + gust;
          vec2 bend = dir * (0.12 + 0.42 * rnd * rnd) + uWind.xz * swing * 0.24 * uWind.y;
          float curve = t * t;
          vec3 transformed = vec3(
            base.x + perp.x * position.x * wid + bend.x * curve * hgt * 2.0,
            ground + t * hgt * (1.0 - 0.18 * curve) - 0.015,
            base.y + perp.y * position.x * wid + bend.y * curve * hgt * 2.0);
          // soft lighting: mostly the ground normal, a little of the blade's own facing
          vGrassN = normalize(vec3(-gx * 0.4 + dir.x * 0.35 + bend.x * curve, 1.0, -gz * 0.4 + dir.y * 0.35 + bend.y * curve));
          // colour: dark at the root (matches the ground), bright tips, every blade a little different
          vec3 root = mix(vec3(0.045, 0.088, 0.02), vec3(0.03, 0.068, 0.022), ax.b);
          vec3 tip = mix(vec3(0.17, 0.32, 0.055), vec3(0.105, 0.25, 0.065), ax.b);
          float hue = texture2D(uNoiseTex, wxz0 * 0.013 + 0.6).b;                   // stretches of bluer and of yellower grass
          tip *= mix(vec3(0.74, 0.94, 1.2), vec3(1.3, 1.05, 0.72), smoothstep(0.3, 0.7, hue + (offset.w - 0.5) * 0.3));
          tip = mix(tip, vec3(0.34, 0.38, 0.09), sunny * 0.55);
          tip = mix(tip, vec3(0.4, 0.37, 0.16), step(0.93, rnd) * 0.6);            // a few dry blades
          tip *= 0.78 + 0.44 * fract(rnd * 7.31);
          tip = mix(tip, tip * vec3(0.78, 0.86, 0.8), uRain.y); root *= 1.0 - 0.3 * uRain.y;      // rain makes a lawn deeper green
          vGrassCol = mix(root, tip, t * (0.55 + 0.45 * t)) * (0.78 + 0.42 * macro);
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
      lampLit(shader);
    };
    mat.userData.lampLit = true;
    mat.customProgramCacheKey = () => `grass-v8-${per}`;
    const geo = ring.geo;
    geo.setAttribute('position', position);
    geo.setAttribute('blade', blade);
    geo.setIndex(index);
    geo.instanceCount = ring.count * per;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    const mesh = ring.mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;          // `update` decides
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.matrixAutoUpdate = false;
    this.mesh.add(mesh);
    this.rings.push(ring);
  }

  /** Draw only a fraction of the tufts (they are shuffled, so the lawn thins evenly). */
  setDensity(f: number): void {
    for (const r of this.rings) { r.each.value = Math.max(1, Math.min(r.per, Math.round(r.per * f))); r.geo.instanceCount = r.count * r.each.value; }
  }

  /** Ground without grass: the floors of houses that the player has built. */
  setBare(rects: Rect[]): void { this.bareRects = rects; this.bareAt.set(1e9, 1e9); }

  /** Ground that never has grass: floors of the island's own tents and huts. */
  pave(rects: Rect[]): void { this.paved = rects; this.bareAt.set(1e9, 1e9); }

  private paintBare(x: number, z: number): void {
    if (Math.abs(x - this.bareAt.x) < 12 && Math.abs(z - this.bareAt.y) < 12) return;
    const blank = this.bareAt.x > 1e8;
    this.bareAt.set(x, z);
    if (!this.bareRects.length && !this.paved.length && !blank) return;
    const data = this.bare.image.data as unknown as Uint8Array, half = BARE_N * BARE_M / 2;
    data.fill(0);
    for (const r of [...this.paved, ...this.bareRects]) {
      if (r.minX > x + half || r.maxX < x - half || r.minZ > z + half || r.maxZ < z - half) continue;
      const wrap = (i: number) => ((i % BARE_N) + BARE_N) % BARE_N;
      for (let j = Math.round(r.minZ / BARE_M); j < Math.round(r.maxZ / BARE_M); j++) for (let i = Math.round(r.minX / BARE_M); i < Math.round(r.maxX / BARE_M); i++) {
        if (Math.abs((i + 0.5) * BARE_M - x) < half && Math.abs((j + 0.5) * BARE_M - z) < half) data[wrap(j) * BARE_N + wrap(i)] = 255;
      }
    }
    this.bare.needsUpdate = true;
  }

  /** Show the tiles that are in view. The camera must be where the shaders' uCamPos says it is. */
  update(camera: THREE.Camera, world: World): void {
    camera.updateMatrixWorld();
    _frustum.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const cx = camera.matrixWorld.elements[12], cz = camera.matrixWorld.elements[14];
    this.paintBare(cx, cz);
    for (const r of this.rings) {
      const R = r.range, half = R / 2, h = r.size / 2, edge = half - h - 0.01, padY = r.size * 0.25 + 0.6;
      r.count = 0;
      for (let t = 0; t < TILES * TILES; t++) {
        // where the shader puts this tile: wrapped into the square around the camera
        const rx = (((t % TILES + 0.5) * r.size - cx) % R + R) % R - half, rz = (((Math.floor(t / TILES) + 0.5) * r.size - cz) % R + R) % R - half;
        let visible = false;
        // a tile on the seam of the wrap shows on both sides of the square
        for (let ix = 0; ix < (Math.abs(rx) > edge ? 2 : 1) && !visible; ix++) {
          const x = ix ? rx - Math.sign(rx) * R : rx;
          for (let iz = 0; iz < (Math.abs(rz) > edge ? 2 : 1) && !visible; iz++) {
            const z = iz ? rz - Math.sign(rz) * R : rz;
            // past the radius where the blades have faded to nothing
            if (Math.hypot(Math.max(0, Math.abs(x) - h), Math.max(0, Math.abs(z) - h)) > R * 0.49 + 0.5) continue;
            const wx = cx + x, wz = cz + z;
            let lo = Infinity, hi = -Infinity;
            for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const y = world.surfaceTerrainAt(wx + a * h, wz + b * h); if (y < lo) lo = y; if (y > hi) hi = y; }
            if (hi + padY < 0.7) continue;                       // nothing grows at the water's edge or under it
            _box.min.set(wx - h - 0.6, lo - padY, wz - h - 0.6);
            _box.max.set(wx + h + 0.6, hi + padY + 0.5, wz + h + 0.6);
            visible = _frustum.intersectsBox(_box);
          }
        }
        if (visible) r.tiles.value[r.count++] = t;
      }
      r.mesh.visible = r.count > 0;
      r.geo.instanceCount = r.count * r.each.value;
    }
  }
}

/** `per`: tufts in a tile, of which the first `each` are drawn. `tiles`: numbers of the tiles in view, the first `count` of them. */
interface Ring { range: number; size: number; per: number; tiles: { value: Int32Array }; each: { value: number }; count: number; mesh: THREE.Mesh; geo: THREE.InstancedBufferGeometry }
interface Rect { minX: number; maxX: number; minZ: number; maxZ: number }
/** The map of bare ground: squares a side, and the size of a square in metres. Together wider than the lawn (96 m). */
const BARE_N = 256, BARE_M = 0.5;
/** Tiles along each side of a pool. */
const TILES = 8;
/** Width of the texture that holds the places of the tufts. */
const TUFTS_W = 256;
const _frustum = new THREE.Frustum(), _m = new THREE.Matrix4(), _box = new THREE.Box3();
