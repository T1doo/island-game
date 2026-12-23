import * as THREE from 'three';
import type { Dressing } from '../Dressing';
import type { Landmarks } from '../Landmarks';
import type { Sites } from '../Sites';
import type { World } from '../World';
import { forestWays } from '../waysGround';
import { noise } from '../West';
import { BENCH, golden, HEAPS, LAMPS, OLD, SWING, valley } from './plan';

/** Where the ground of the valley is laid out with petals, and how wide one square of that sheet is. */
const AREA = { x0: 224, z0: -196, x1: 392, z1: -60 } as const, SQUARE = 1.5;
const RED = new THREE.Color(0xff4f28).multiplyScalar(1.15), GOLD = new THREE.Color(0xffc822).multiplyScalar(1.1), ORANGE = new THREE.Color(0xff8c48).multiplyScalar(1.15);
/** How far the crowns reach at scale 1. */
const REACH: Record<string, number> = { flameTree: 5.8, goldTree: 4.6, phoenixTree: 9.4 };

/** 凤凰花谷: the swing under the old flame tree, its lanterns, the bench, and the petals that lie on the ground. What can be done there is in src/game/phoenix. */
export class Valley {
  readonly group = new THREE.Group();
  /** the crowns petals fall from: x, height of the lowest twigs, z, how far they reach, 1 where they are golden */
  readonly crowns: { x: number; y: number; z: number; r: number; gold: number }[] = [];
  /** 0: the path is swept clean, 1: petals cover it */
  readonly drift = { value: 0 };
  private sheets: THREE.Mesh[] = [];

  constructor(private world: World, sites: Sites, landmarks: Landmarks) {
    const limb = world.terrainAt(OLD.x, OLD.z) - 0.15 + OLD.limb;
    landmarks.spots.swings.push({ x: SWING.x, z: SWING.z, yaw: SWING.yaw, limb, rattan: true });
    // nothing taller than grass in the way of the swing
    const fx = Math.sin(SWING.yaw), fz = Math.cos(SWING.yaw);
    for (const d of [-3.2, -1.6, 0, 1.6, 3.2]) world.keepClear(SWING.x + fx * d, SWING.z + fz * d, 1.2);
    for (const h of HEAPS) world.keepClear(h.x, h.z, 0.9);
    const c = Math.cos(BENCH.yaw), s = Math.sin(BENCH.yaw), y = world.terrainAt(BENCH.x, BENCH.z) + 0.46;
    world.keepClear(BENCH.x, BENCH.z, 1.5);
    for (const e of [-0.42, 0.42]) sites.rests.push({ x: BENCH.x + c * e, y, z: BENCH.z - s * e, yaw: BENCH.yaw, pose: 'chair', text: '坐下来看花海', r: 0.85 });
    for (const l of LAMPS) {
      const floor = world.terrainAt(l.x, l.z);
      landmarks.lamps.push({ x: l.x, y: limb + l.up - 0.95, z: l.z, r: 6.5, color: [0.86, 0.5, 0.24], floor, halo: 0.75 });
    }
  }

  build(dressing: Dressing, plants: Record<string, number[]>): void {
    dressing.place('bench', BENCH.x, BENCH.z, BENCH.yaw, { solid: 'low' });
    const limb = this.world.terrainAt(OLD.x, OLD.z) - 0.15 + OLD.limb;
    for (const l of LAMPS) dressing.place('rattanLamp', l.x, l.z, l.x * 3, { y: limb + l.up, far: 160 });
    for (const h of HEAPS) dressing.place(h.gold ? 'petalHeapB' : 'petalHeapA', h.x, h.z, h.x * 5, { scale: h.scale, sink: 0.015, far: 90 });
    for (const type of ['flameTree', 'goldTree', 'phoenixTree']) {
      const l = plants[type] ?? [];
      for (let k = 0; k < l.length; k += 6) if (l[k] > AREA.x0 - 8 && l[k] < AREA.x1 + 8 && l[k + 2] > AREA.z0 - 8 && l[k + 2] < AREA.z1 + 8) this.crowns.push({ x: l[k], y: l[k + 1] + (type === 'goldTree' ? 5.6 : type === 'phoenixTree' ? 6 : 4.8) * l[k + 4], z: l[k + 2], r: REACH[type] * l[k + 4], gold: type === 'goldTree' ? 1 : 0 });
    }
    const mat = this.material();
    this.sheets.push(new THREE.Mesh(this.floor(), mat), new THREE.Mesh(this.path(), mat));
    for (const m of this.sheets) { m.receiveShadow = true; m.renderOrder = 1; m.name = 'petals'; this.group.add(m); }
  }

  /** Hidden from afar, where it would only cost. */
  update(cam: THREE.Vector3): void { this.group.visible = Math.hypot(cam.x - 312, cam.z + 118) < 320; }

  /** How thickly petals lie at a place (0..1), and whether they are golden there. */
  thick(x: number, z: number): { much: number; gold: number } {
    let much = 0, gold = 0, all = 0;
    for (const c of this.crowns) {
      const d = Math.hypot(c.x - x, c.z - z) / c.r;
      if (d > 1.7) continue;
      const w = 1 - THREE.MathUtils.smoothstep(d, 0.35, 1.5);
      much = Math.max(much, w); gold += w * c.gold; all += w;
    }
    return { much, gold: all > 0 ? gold / all : golden(x, z) };
  }

  private floor(): THREE.BufferGeometry {
    const nx = Math.ceil((AREA.x1 - AREA.x0) / SQUARE) + 1, nz = Math.ceil((AREA.z1 - AREA.z0) / SQUARE) + 1, w = this.world;
    const id = new Int32Array(nx * nz).fill(-1), pos: number[] = [], nor: number[] = [], col: number[] = [], cov: number[] = [], idx: number[] = [], n = new THREE.Vector3(), c = new THREE.Color();
    const cover = new Float32Array(nx * nz), gold = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = AREA.x0 + i * SQUARE, z = AREA.z0 + j * SQUARE, t = this.thick(x, z);
      w.normalAt(x, z, n);
      // thick under the crowns, in drifts; none on the steep bank
      cover[j * nx + i] = t.much * (0.62 + 0.75 * (noise(x, z, 5.5, 41) - 0.35)) * THREE.MathUtils.smoothstep(n.y, 0.72, 0.9) * Math.min(1, valley(x, z) * 2);
      gold[j * nx + i] = t.gold;
    }
    const vert = (i: number, j: number): number => {
      const k = j * nx + i;
      if (id[k] >= 0) return id[k];
      const x = AREA.x0 + i * SQUARE, z = AREA.z0 + j * SQUARE;
      w.normalAt(x, z, n); tone(c, gold[k], noise(x, z, 4, 43));
      pos.push(x, w.terrainAt(x, z) + 0.022, z); nor.push(n.x, n.y, n.z); col.push(c.r, c.g, c.b); cov.push(cover[k], 0.2);
      return id[k] = pos.length / 3 - 1;
    };
    for (let j = 0; j + 1 < nz; j++) for (let i = 0; i + 1 < nx; i++) {
      if (Math.max(cover[j * nx + i], cover[j * nx + i + 1], cover[(j + 1) * nx + i], cover[(j + 1) * nx + i + 1]) < 0.06) continue;
      const a = vert(i, j), b = vert(i + 1, j), d = vert(i, j + 1), e = vert(i + 1, j + 1);
      idx.push(a, d, b, b, d, e);
    }
    return sheet(pos, nor, col, cov, idx);
  }

  /** The same over the paving of the path, a little above the stones; petals only blow there in a good wind. */
  private path(): THREE.BufferGeometry {
    const S = forestWays().find((w) => w.id === 'flowers')?.stations ?? [], pos: number[] = [], nor: number[] = [], col: number[] = [], cov: number[] = [], idx: number[] = [], c = new THREE.Color(), ACROSS = 6;
    for (let i = 1; i < S.length; i++) for (const t of [0, 0.5]) {
      const a = S[i - 1], b = S[i], x0 = a.x + (b.x - a.x) * t, z0 = a.z + (b.z - a.z) * t, dx = a.dx + (b.dx - a.dx) * t, dz = a.dz + (b.dz - a.dz) * t, y = a.y + (b.y - a.y) * t;
      for (let k = 0; k <= ACROSS; k++) {
        const o = (k / ACROSS * 2 - 1) * (a.half - 0.2), x = x0 - dz * o, z = z0 + dx * o, q = this.thick(x, z), edge = Math.abs(k / ACROSS * 2 - 1);
        pos.push(x, Math.min(y + 0.14, Math.max(y - 0.12, this.world.groundAt(x, z, y + 0.25))) + 0.02, z); nor.push(0, 1, 0);
        tone(c, q.gold, noise(x, z, 3, 47)); col.push(c.r, c.g, c.b);
        cov.push(q.much * (0.1 + 0.42 * edge ** 3) * (0.5 + noise(x, z, 2.2, 53)), 0.32 + 0.6 * q.much);
      }
      const row = pos.length / 3 / (ACROSS + 1) - 1;
      if (row > 0) for (let k = 0; k < ACROSS; k++) { const p = (row - 1) * (ACROSS + 1) + k, r = p + ACROSS + 1; idx.push(p, r, p + 1, p + 1, r, r + 1); }
    }
    return sheet(pos, nor, col, cov, idx, true);
  }

  /** One material for all petals on the ground: a tile of single petals laid over itself twice, each petal shown once enough of them lie there. */
  private material(): THREE.MeshStandardMaterial {
    const mat = new THREE.MeshStandardMaterial({ map: tile(), vertexColors: true, transparent: true, depthWrite: false, roughness: 0.82, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide });
    const drift = this.drift;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uDrift = drift;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 cover;\nvarying vec2 vCover;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCover = cover;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_pars_fragment>', `#include <map_pars_fragment>
        uniform float uDrift;
        varying vec2 vCover;
        vec2 petals(vec2 uv, float much) {
          vec3 t = texture2D(map, uv).rgb;
          float far = clamp((length(fwidth(uv)) - 0.004) * 60.0, 0.0, 1.0), soft = mix(0.04, 0.5, far), rank = t.g / max(t.b, 0.02);
          return vec2(t.b * smoothstep(rank - soft, rank + soft, much), t.r / max(t.b, 0.02));
        }`).replace('#include <map_fragment>', `
        float much = clamp(vCover.x + vCover.y * uDrift, 0.0, 1.0);
        vec2 low = petals(vMapUv, much), top = petals(mat2(0.79, 0.61, -0.61, 0.79) * vMapUv * 0.83 + 0.37, much * 0.92);
        float light = mix(low.y * 0.82, top.y, top.x);
        // every flower has one pale petal: the lightest ones of the tile
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.78, 0.55), smoothstep(0.9, 0.95, light)) * light;
        diffuseColor.a = 1.0 - (1.0 - low.x) * (1.0 - top.x);
        if (diffuseColor.a < 0.02) discard;`);
    };
    mat.customProgramCacheKey = () => 'petals';
    return mat;
  }

  /** What the wind of the moment (its strength in G.uWind, about 0.3 on an ordinary day) does to the path: a gust strews it with petals, afterwards they are slowly gone again. */
  blow(dt: number, wind: number): void {
    const want = THREE.MathUtils.smoothstep(wind, 0.38, 0.62), v = this.drift.value;
    this.drift.value = v + (want - v) * (1 - Math.exp(-dt / (want > v ? 25 : 240)));
  }
}

function tone(c: THREE.Color, gold: number, n: number): void { c.copy(RED).lerp(ORANGE, 0.55 * n).lerp(GOLD, THREE.MathUtils.smoothstep(gold + (n - 0.5) * 0.5, 0.3, 0.7)); }

function sheet(pos: number[], nor: number[], col: number[], cov: number[], idx: number[], up = false): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), uv = new Float32Array(pos.length / 3 * 2);
  for (let i = 0; i < uv.length / 2; i++) { uv[i * 2] = pos[i * 3] / 2.2; uv[i * 2 + 1] = pos[i * 3 + 2] / 2.2; }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('cover', new THREE.Float32BufferAttribute(cov, 2)); g.setIndex(idx);
  if (up) g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/**
 * A square of loose petals that repeats without a seam, 2.2 m wide. Not a picture to look at: red is how light a spot is, green the
 * rank of the petal (which ones come first when only a few lie there), blue where there is a petal at all.
 */
function tile(): THREE.CanvasTexture {
  const N = 1024, cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
  let a = 7;
  const rnd = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
  const COUNT = 900;
  for (let k = 0; k < COUNT; k++) {
    // drawn from the last to the first: those that always lie there are never hidden by the ones that come and go
    const rank = 1 - k / COUNT, x = rnd() * N, y = rnd() * N, turn = rnd() * 7, long = (0.024 + 0.014 * rnd()) / 2.2 * N, wide = long * (0.42 + 0.2 * rnd()), light = 0.62 + 0.38 * rnd();
    const at = (s: number) => `rgb(${Math.round(255 * light * s)},${Math.round(255 * Math.min(1, rank * 0.94 + 0.03))},255)`;
    for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) {
      const px = x + ox, py = y + oy;
      if (px < -long * 2 || px > N + long * 2 || py < -long * 2 || py > N + long * 2) continue;
      g.save(); g.translate(px, py); g.rotate(turn);
      const shade = g.createLinearGradient(-long, -wide, long * 0.6, wide);
      shade.addColorStop(0, at(0.55)); shade.addColorStop(0.45, at(1)); shade.addColorStop(1, at(0.72));
      g.fillStyle = shade; g.beginPath(); g.moveTo(-long, 0);
      g.bezierCurveTo(-long * 0.5, -wide * 0.35, -long * 0.1, -wide * 1.3, long * 0.6, -wide * 0.85); g.bezierCurveTo(long * 1.05, -wide * 0.4, long * 1.05, wide * 0.4, long * 0.6, wide * 0.85);
      g.bezierCurveTo(-long * 0.1, wide * 1.3, -long * 0.5, wide * 0.35, -long, 0); g.fill(); g.restore();
    }
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace;
  return t;
}
