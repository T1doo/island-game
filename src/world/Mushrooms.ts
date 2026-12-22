import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import { pickUniforms } from '../render/globals';
import { lampLit } from '../render/lamps';
import { StaticBatch, type BatchItem } from '../render/StaticBatch';
import { hullOf } from './Hull';
import type { LampSpot } from './LampGlow';
import { mazeEdge } from './Maze';
import { giant, shelves, tuft, type Kind } from './mushroomModels';
import { rangeEdge } from './Range';
import { TYPES } from './Vegetation';
import { GLADES, GROVE, WEST_PATHS, gladeEdge, hash, mulberry, noise } from './West';
import type { World } from './World';

/** A mushroom to jump on: its middle, the height of its cap and the cap's radius. */
export interface Giant { x: number; y: number; z: number; top: number; r: number; tint: THREE.Color; item: number; yaw: number }

/** The colours they shine in, from the lake's green to the rose of the old forest. */
const HUES = [0x35f0b4, 0x3fd2f2, 0x6f9bff, 0xa07cff, 0xe07cf0, 0xff8fb0, 0xffc078].map((c) => new THREE.Color(c));
/** The ring of giants: height and radius of each cap. The last and tallest stands in the middle. */
const RING: [number, number][] = [[0.78, 1.15], [1.25, 1.2], [1.8, 1.25], [2.4, 1.3], [3.0, 1.35], [3.6, 1.4], [4.4, 1.9]];
const RING_R = 3.7;
const NEAR = 22, FAR = 95;

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler();

/**
 * The glowing mushrooms of the western rainforest: tufts beside the paths and at the feet of trees, brackets on trunks,
 * a trail of them from the path to the hollow where seven giants stand. By day they are pale things in the undergrowth;
 * they come up with the lamps at dusk and light the ground round them the way lamps do (render/lamps.ts). No lights.
 */
export class Mushrooms {
  readonly group = new THREE.Group();
  readonly lamps: LampSpot[] = [];
  readonly giants: Giant[] = [];
  /** where spores rise at night: x, y, z, r, g, b of every tuft */
  readonly tufts: number[] = [];
  private batch: StaticBatch;
  private uniforms = {
    uGlow: { value: 0 }, uWho: { value: new THREE.Vector3(0, -99, 0) },
    /** rings of light running outwards: middle, seconds since it began (negative: none), strength */
    uWaves: { value: [0, 1, 2].map(() => new THREE.Vector4(0, 0, -1, 0)) },
  };
  private wave = 0;
  private items: BatchItem[] = [];

  constructor(private world: World, private assets: GameAssets, instances: Record<string, number[]>, lampPosts: readonly { x: number; z: number }[]) {
    this.scatter(instances, lampPosts);
    this.ring();
    this.batch = new StaticBatch(this.items, this.material(), true);
    this.batch.castShadow = this.batch.receiveShadow = true;
    this.group.add(this.batch);
    this.items = [];
  }

  /** 0 by day, 1 at night. */
  static night(hour: number): number { return THREE.MathUtils.clamp(Math.max((hour - 17.8) / 1.2, (6.2 - hour) / 1.0), 0, 1); }

  private models = new Map<string, [THREE.BufferGeometry, THREE.BufferGeometry]>();
  private model(key: string, make: (fine: number) => THREE.BufferGeometry): [THREE.BufferGeometry, THREE.BufferGeometry] {
    let m = this.models.get(key);
    if (!m) this.models.set(key, m = [make(1), make(0)]);
    return m;
  }

  private put(geos: [THREE.BufferGeometry, THREE.BufferGeometry], matrix: THREE.Matrix4, tint: THREE.Color, near = NEAR, far = FAR, shade = 13): void {
    this.items.push({ geometry: geos[0], matrix, tint, far: near, shade }, { geometry: geos[1], matrix, tint, near, far, shade });
  }

  /** The colour of a place: neighbours look alike, and one colour gives way to the next across the forest. */
  private hue(x: number, z: number, jitter: number): THREE.Color {
    const v = THREE.MathUtils.clamp((noise(x, z, 46, 71) - 0.5) * 1.7 + 0.5, 0, 0.999) * 5 + jitter, i = THREE.MathUtils.clamp(Math.floor(v), 0, 4);
    return HUES[i].clone().lerp(HUES[i + 1], THREE.MathUtils.clamp(v - i, 0, 1));
  }

  /** A tuft on the ground, standing with the slope. */
  private tuft(kind: Kind, x: number, z: number, size: number, tint: THREE.Color): void {
    const w = this.world, seed = Math.floor(hash(x, z, 3) * 4), n = w.normalAt(x, z, new THREE.Vector3());
    _q.setFromUnitVectors(_p.set(0, 1, 0), n.lerp(_p, 0.45).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(_p.set(0, 1, 0), hash(x, z, 4) * 6.283));
    const y = w.terrainAt(x, z) - 0.01;
    this.put(this.model(`${kind}${seed}`, (fine) => tuft(kind, seed + 1, 1, fine)), new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q, _s.setScalar(size)), tint);
    this.tufts.push(x, y + size * 0.8, z, tint.r, tint.g, tint.b);
  }

  private light(x: number, y: number, z: number, r: number, tint: THREE.Color, power: number, halo = 0.16): void {
    // (paler than the mushroom itself: grass under a pure green or blue light looks painted)
    const c = [tint.r, tint.g, tint.b].map((v) => (v * 0.74 + 0.26 * 0.6) * power) as [number, number, number];
    this.lamps.push({ x, y, z, r, color: c, halo: halo / power });
  }

  private scatter(instances: Record<string, number[]>, posts: readonly { x: number; z: number }[]): void {
    const w = this.world, rnd = mulberry(77031), n = new THREE.Vector3(), lines = w.meta.paths;
    const off = (x: number, z: number) => {
      let d = 99;
      for (const p of lines) for (let k = 1; k < p.pts.length; k++) {
        const a = p.pts[k - 1], b = p.pts[k];
        if (Math.min(a[0], b[0]) - 9 > x || Math.max(a[0], b[0]) + 9 < x || Math.min(a[2], b[2]) - 9 > z || Math.max(a[2], b[2]) + 9 < z) continue;
        const dx = b[0] - a[0], dz = b[2] - a[2], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1)));
        d = Math.min(d, Math.hypot(a[0] + dx * t - x, a[2] + dz * t - z));
      }
      return d;
    };
    const ok = (x: number, z: number, path = 1.35) => {
      const y = w.terrainAt(x, z);
      return y > 2 && off(x, z) > path && w.waterAt(x, z, 0) < y - 0.05 && w.normalAt(x, z, n).y > 0.8 && mazeEdge(x, z) > 1.2 && rangeEdge(x, z) > 1.5
        && w.floorAt(x, z, y + 1.5) < y + 0.05 && !w.insideBuilt(x, z, 0.35, y + 0.1, y + 1) && !posts.some((p) => Math.hypot(p.x - x, p.z - z) < 5.5) && !GLADES.some((g) => gladeEdge(g, x, z) < -3.5);
    };
    // trees with a trunk broad enough to grow at the foot of, by square
    const trunks: { x: number; y: number; z: number; r: number; type: string; rot: number; s: number; ys: number }[] = [];
    for (const type of Object.keys(instances).filter((t) => /^(tree[ABC]|log|stump)/.test(t))) {
      const l = instances[type];
      if (l) for (let k = 0; k < l.length; k += 6) if (l[k] < -110 && l[k] > -430 && l[k + 2] > -230 && l[k + 2] < 175) trunks.push({ x: l[k], y: l[k + 1], z: l[k + 2], rot: l[k + 3], s: l[k + 4], ys: l[k + 5], r: TYPES[type].collider * l[k + 4], type });
    }
    const patch = (x: number, z: number, many: number, bright: number) => {
      const tint = this.hue(x, z, (rnd() - 0.5) * 0.5), kind: Kind = noise(x, z, 17, 73) < 0.4 ? 'dish' : noise(x, z, 17, 73) < 0.62 ? 'bell' : 'horn';
      let sx = 0, sz = 0, got = 0;
      for (let k = 0; k < many; k++) {
        const a = rnd() * 6.283, d = k ? 0.35 + rnd() * 0.8 : 0, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
        if (k && !ok(px, pz)) continue;
        this.tuft(k % 3 === 2 ? (kind === 'bell' ? 'dish' : 'bell') : kind, px, pz, (kind === 'dish' ? 0.3 : 0.36) * (k ? 0.5 + rnd() * 0.45 : 0.85 + rnd() * 0.45), tint);
        sx += px; sz += pz; got++;
      }
      if (got) this.light(sx / got, w.terrainAt(sx / got, sz / got) + 0.42, sz / got, 2.5 + got * 0.35, tint, bright);
    };
    // beside the paths: in stretches, with dark between them
    for (const p of WEST_PATHS) for (let k = 1; k + 1 < p.pts.length; k++) {
      const [ax, az] = p.pts[k - 1], [bx, bz] = p.pts[k + 1], l = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / l, nz = (bx - ax) / l;
      for (const side of [-1, 1]) {
        if (noise(p.pts[k][0] + side * 40, p.pts[k][1], 15, 75) < 0.5) continue;
        const d = 1.6 + rnd() * 1.6;
        let x = p.pts[k][0] + nx * d * side + (rnd() - 0.5) * 2, z = p.pts[k][1] + nz * d * side + (rnd() - 0.5) * 2;
        // where a tree is near, they stand at its foot, on the side of the path
        let near = 4.2, at = -1;
        trunks.forEach((t, i) => { const q = Math.hypot(t.x - x, t.z - z); if (q < near) { near = q; at = i; } });
        if (at >= 0) {
          const t = trunks[at], dx = p.pts[k][0] - t.x, dz = p.pts[k][1] - t.z, q = Math.hypot(dx, dz) || 1, r = t.r * 1.5 + 0.35;
          if (q > r + 1.4) { x = t.x + dx / q * r; z = t.z + dz / q * r; }
        }
        if (ok(x, z)) patch(x, z, 1 + Math.floor(rnd() * 3), 0.32);
      }
    }
    // brackets on every other trunk that can be seen from a path, turned towards it
    for (const t of trunks) {
      if (!t.type.startsWith('tree') || hash(t.x, t.z, 8) < 0.15 || off(t.x, t.z) > 8.5) continue;
      let near = 99, yaw = 0;
      for (const p of lines) for (const [x, , z] of p.pts) { const d = Math.hypot(x - t.x, z - t.z); if (d < near) { near = d; yaw = Math.atan2(x - t.x, z - t.z); } }
      this.bracket(t, yaw + (rnd() - 0.5) * 1.2, 0.75 + rnd() * 0.75);
    }
    // off the paths, where few pass: fewer, larger
    for (let k = 0, got = 0; k < 900 && got < 46; k++) {
      const x = -415 + rnd() * 290, z = -215 + rnd() * 375;
      if (noise(x, z, 24, 79) < 0.55 || off(x, z) < 3.9 || Math.hypot(x - GROVE.x, z - GROVE.z) < GROVE.r + 2 || !ok(x, z)) continue;
      patch(x, z, 2 + Math.floor(rnd() * 3), 0.36); got++;
    }
    // the trail to the hollow
    const [sx, sz] = GROVE.from, len = Math.hypot(GROVE.x - sx, GROVE.z - sz) - GROVE.r * 0.7, dx = (GROVE.x - sx) / (len + GROVE.r * 0.7), dz = (GROVE.z - sz) / (len + GROVE.r * 0.7);
    for (let d = 2.2, i = 0; d < len; d += 2.5, i++) {
      const side = (i % 2 ? 1 : -1) * (0.95 + rnd() * 0.4), x = sx + dx * d - dz * side, z = sz + dz * d + dx * side, tint = HUES[0].clone().lerp(HUES[3], d / len);
      if (w.floorAt(x, z, w.terrainAt(x, z) + 1) > w.terrainAt(x, z) + 0.05) continue;
      this.tuft(i % 3 ? 'bell' : 'dish', x, z, 0.24 + 0.2 * d / len + rnd() * 0.06, tint);
      this.light(x, w.terrainAt(x, z) + 0.4, z, 2.4, tint, 0.34);
    }
  }

  private faces = new Map<string, Float32Array>();
  /** Brackets on the bark, where a level line from outside first meets the trunk. */
  private bracket(t: { x: number; y: number; z: number; rot: number; s: number; ys: number; type: string }, yaw: number, h: number): void {
    let f = this.faces.get(t.type);
    if (!f) {
      const out: number[] = [];
      for (const p of this.assets.props.get(TYPES[t.type].asset) ?? []) {
        if (!p.kind.startsWith('bark')) continue;
        const g = p.lods[0], pos = g.getAttribute('position'), idx = g.index, n = idx ? idx.count : pos.count;
        for (let i = 0; i < n; i += 3) {
          const v = [0, 1, 2].map((q) => (idx ? idx.getX(i + q) : i + q)), ys = v.map((q) => pos.getY(q));
          if (Math.min(...ys) < 3 && Math.max(...ys) > 0.1) for (const q of v) out.push(pos.getX(q), pos.getY(q), pos.getZ(q));
        }
      }
      this.faces.set(t.type, f = new Float32Array(out));
    }
    const local = yaw - t.rot, dir = new THREE.Vector3(-Math.sin(local), 0, -Math.cos(local)), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), hit = new THREE.Vector3(), ray = new THREE.Ray();
    const meet = (y: number): number => {
      ray.set(new THREE.Vector3(-dir.x * 3, y / (t.s * t.ys), -dir.z * 3), dir);
      let best = Infinity;
      for (let i = 0; i < f!.length; i += 9) { a.fromArray(f!, i); b.fromArray(f!, i + 3); c.fromArray(f!, i + 6); if (ray.intersectTriangle(a, b, c, false, hit)) best = Math.min(best, hit.distanceTo(ray.origin)); }
      return best < 3 ? (3 - best) * t.s : NaN;
    };
    // the bark must be fairly upright here: no brackets across the hollow between two roots
    const d0 = meet(h), d1 = meet(h + 0.45);
    if (!(d0 > 0.05) || !(d1 > 0.05) || Math.abs(d0 - d1) > 0.16) return;
    const seed = Math.floor(hash(t.x, t.z, 6) * 3), x = t.x + Math.sin(yaw) * d0, z = t.z + Math.cos(yaw) * d0, y = t.y + h, tint = this.hue(t.x, t.z, 0.4), size = 0.85 + hash(t.x, t.z, 7) * 0.5;
    _e.set(Math.atan2(d1 - d0, 0.45), yaw, 0, 'YXZ');
    this.put(this.model(`shelf${seed}`, (fine) => shelves(seed, fine)), new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e), _s.setScalar(size)), tint);
    this.light(x + Math.sin(yaw) * 0.35, y + 0.25, z + Math.cos(yaw) * 0.35, 2.3, tint, 0.36);
  }

  /** The seven giants of the hollow, and a carpet of small ones round their feet. */
  private ring(): void {
    const w = this.world, rnd = mulberry(515), start = Math.atan2(GROVE.from[1] - GROVE.z, GROVE.from[0] - GROVE.x) + 0.35;
    RING.forEach(([top, r], i) => {
      const last = i === RING.length - 1, a = start + i * Math.PI / 3, x = GROVE.x + (last ? 0 : Math.cos(a) * RING_R), z = GROVE.z + (last ? 0 : Math.sin(a) * RING_R), y = w.terrainAt(x, z), tint = HUES[i], yaw = i * 1.7;
      const geos: [THREE.BufferGeometry, THREE.BufferGeometry] = [giant(top, r, i, 1), giant(top, r, i, 0)];
      this.giants.push({ x, y, z, top, r, tint, item: this.items.length, yaw });
      this.put(geos, new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z), tint, 34, 220, 120);
      const g = giant(top, r, i, 1, true), p = g.getAttribute('position'), idx = g.index!, tris = new Float32Array(idx.count * 3);
      for (let k = 0; k < idx.count; k++) { const v = idx.getX(k); tris[k * 3] = p.getX(v); tris[k * 3 + 1] = p.getY(v); tris[k * 3 + 2] = p.getZ(v); }
      const hull = hullOf(tris);
      if (hull) w.addHull('giantMushroom', hull, x, y, z, yaw);
      // the light comes from the gills: it falls on the ground under the cap
      this.light(x, y + Math.max(0.45, top - 0.55), z, 3.2 + top * 0.5, tint, 0.4, 0.05);
    });
    for (let k = 0, got = 0; k < 200 && got < 22; k++) {
      const a = rnd() * 6.283, d = GROVE.r * (0.62 + 0.4 * rnd()), x = GROVE.x + Math.cos(a) * d, z = GROVE.z + Math.sin(a) * d;
      if (this.giants.some((g) => Math.hypot(g.x - x, g.z - z) < g.r + 0.7) || Math.abs(Math.atan2(Math.sin(a - start + 0.35), Math.cos(a - start + 0.35))) < 0.2) continue;
      const i = Math.min(5, Math.max(0, ((a - start) / (Math.PI / 3) % 6 + 6) % 6)), tint = HUES[Math.floor(i)];
      this.tuft((['bell', 'dish', 'horn'] as const)[got % 3], x, z, 0.24 + rnd() * 0.3, tint);
      if (got++ % 3 === 0) this.light(x, w.terrainAt(x, z) + 0.4, z, 2.6, tint, 0.36);
    }
  }

  private material(): THREE.Material {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0 });
    const uniforms = { ...this.uniforms, ...pickUniforms('uTime', 'uNoiseTex') };
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 look; varying vec4 vLook; varying vec3 vTint; varying vec3 vAt; varying vec3 vFoot; varying vec3 vMy; varying float vBig;')
        .replace('#include <color_vertex>', /* glsl */ `
          vColor = vec4(color.rgb, 1.0); vLook = look; vMy = position;
          vTint = getBatchingColor(getIndirectIndex(gl_DrawID)).rgb;`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * batchingMatrix * vec4(position, 1.0)).xyz; vFoot = (modelMatrix * batchingMatrix[3]).xyz; vBig = length(batchingMatrix[0].xyz);');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', /* glsl */ `#include <common>
          uniform float uGlow; uniform float uTime; uniform vec3 uWho; uniform vec4 uWaves[3]; uniform sampler2D uNoiseTex;
          varying vec4 vLook; varying vec3 vTint; varying vec3 vAt; varying vec3 vFoot; varying vec3 vMy; varying float vBig; float mShine; float mFibre;`)
        .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
          {
            // gills: fine blades from the stem to the rim, drawn only where they are wide enough to be seen
            float turn = vLook.z * 46.0, px = fwidth(turn), blade = abs(fract(turn) - 0.5) * 2.0, gill = mix(0.72, 0.42 + 0.58 * smoothstep(0.08, 0.6, blade), clamp(1.4 - px * 1.6, 0.0, 1.0));
            gill = mix(1.0, gill, smoothstep(0.35, 0.8, vLook.w));
            // skin: a little blotchy, with faint streaks towards the rim
            float blot = texture2D(uNoiseTex, vMy.xz * 0.35 + vFoot.xz * 0.13 + vMy.y * 0.21).r, fleck = texture2D(uNoiseTex, vMy.xz * 1.7 + vMy.y * 1.3).g;
            vec3 own = mix(vec3(1.0), 0.16 + 0.86 * vTint, vLook.y * 0.92);
            // the stem: long fibres, damp and mossy at the foot
            float stem = 1.0 - smoothstep(0.42, 0.6, vLook.y), above = vAt.y - vFoot.y;
            mFibre = stem * (texture2D(uNoiseTex, vec2(vLook.z * 3.0, vMy.y * 0.07 + vFoot.x)).r * 0.65 + texture2D(uNoiseTex, vec2(vLook.z * 9.0, vMy.y * 0.16)).g * 0.35);
            own *= mix(1.0, 0.62 + 0.62 * mFibre, stem);
            own = mix(own, own * vec3(0.42, 0.5, 0.26), stem * (1.0 - smoothstep(0.02, 0.4, above + 0.25 * (blot - 0.5))) * 0.8);
            mFibre = mFibre * 0.03 + (1.0 - stem) * blot * 0.02 + (1.0 - stem) * fleck * 0.004;
            mFibre *= vBig * vBig;
            // thin caps show the gills through as fine lines near the rim
            float thin = (1.0 - stem) * (1.0 - smoothstep(0.35, 0.8, vLook.w)) * smoothstep(0.2, 0.75, vLook.x) * step(vBig, 0.9);
            own *= 1.0 - 0.3 * thin * (1.0 - smoothstep(0.1, 0.7, blade)) * clamp(1.4 - px * 1.6, 0.0, 1.0);
            diffuseColor.rgb *= own * gill * (0.78 + 0.34 * blot) * (0.9 + 0.2 * fleck);
            mShine = vLook.x * mix(1.0, gill, 0.8) * (0.72 + 0.5 * blot);
          }`)
        .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
          {
            // the same relief as light and shade
            vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
            float det = dot(sx, r1);
            normal = normalize(abs(det) * normal - sign(det) * (dFdx(mFibre) * r1 + dFdy(mFibre) * r2));
          }`)
        .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
          {
            float seed = vFoot.x * 1.7 + vFoot.z * 2.3, breath = 0.84 + 0.16 * sin(uTime * 0.9 + seed), who = distance(vFoot.xz, uWho.xz);
            float near = exp(-who * who / 9.0) * step(abs(vFoot.y - uWho.y), 7.0), run = 0.0;
            for (int i = 0; i < 3; i++) if (uWaves[i].z >= 0.0) {
              float r = distance(vAt.xz, uWaves[i].xy) - uWaves[i].z * 8.5;
              run += uWaves[i].w * exp(-r * r / 2.6) * exp(-uWaves[i].z * 0.75);
            }
            float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5) * vLook.y;
            float up = uGlow * (breath + 0.55 * near) + run * (0.35 + 0.85 * uGlow);
            totalEmissiveRadiance += (vTint * vTint * 0.62 + vTint * 0.3 + 0.06) * (mShine + 0.22 * rim) * up * 1.05;
          }`);
      lampLit(shader, 0.6);
    };
    mat.customProgramCacheKey = () => 'mushrooms-v3';
    return mat;
  }

  /** Press a giant's cap in: 1 is at rest, less is flatter. */
  squash(i: number, k: number): void {
    const g = this.giants[i], wide = 1 + (1 - k) * 0.35;
    _m.compose(_p.set(g.x, g.y, g.z), _q.setFromAxisAngle(_s.set(0, 1, 0), g.yaw), new THREE.Vector3(wide, k, wide));
    this.batch.setMatrixAt(g.item, _m); this.batch.setMatrixAt(g.item + 1, _m);
  }

  /** A ring of light that runs outwards from here through all the mushrooms it meets. */
  ripple(x: number, z: number, strength: number): void { this.uniforms.uWaves.value[this.wave = (this.wave + 1) % 3].set(x, z, 0, strength); }

  /** `boost`: glow at least this much, whatever the hour. */
  update(dt: number, hour: number, who: THREE.Vector3, drawScale: number, boost = 0): void {
    this.uniforms.uGlow.value = Math.max(Mushrooms.night(hour), boost);
    this.uniforms.uWho.value.copy(who);
    for (const w of this.uniforms.uWaves.value) if (w.z >= 0 && (w.z += dt) > 7) w.z = -1;
    this.batch.drawScale = drawScale;
  }
}
