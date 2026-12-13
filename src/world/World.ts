import * as THREE from 'three';
import type { GameAssets, WorldMeta } from '../core/Assets';
import { seaHeight } from './waves';

export interface Platform { minX: number; maxX: number; minZ: number; maxZ: number; y: number }

/** CPU-side view of the baked island: heights, zones, water, colliders. */
export class World {
  readonly meta: WorldMeta;
  readonly n: number;
  readonly size: number;
  readonly half: number;
  readonly cell: number;
  readonly height: Float32Array;
  readonly heightTex: THREE.DataTexture;
  readonly splatTex: THREE.DataTexture;
  readonly auxTex: THREE.DataTexture;
  readonly platforms: Platform[] = [];
  private readonly aux: Uint8ClampedArray;
  private readonly mapSize: number;
  private readonly zones: Uint8Array;
  private readonly grid = new Map<number, number[]>(); // spatial hash → [x, z, r, x, z, r, ...]
  private static readonly HASH = 8;

  constructor(assets: GameAssets) {
    this.meta = assets.meta;
    this.n = assets.meta.n; this.size = assets.meta.size; this.half = this.size / 2;
    this.cell = this.size / (this.n - 1);
    this.height = assets.height;
    this.aux = assets.aux; this.mapSize = assets.mapSize; this.zones = assets.zones;

    const half = new Uint16Array(this.n * this.n);
    for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(this.height[i]);
    this.heightTex = new THREE.DataTexture(half, this.n, this.n, THREE.RedFormat, THREE.HalfFloatType);
    this.heightTex.magFilter = this.heightTex.minFilter = THREE.LinearFilter;
    this.heightTex.needsUpdate = true;

    const mk = (data: Uint8ClampedArray) => {
      const t = new THREE.DataTexture(new Uint8Array(data.buffer), this.mapSize, this.mapSize, THREE.RGBAFormat, THREE.UnsignedByteType);
      t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
      t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
      return t;
    };
    this.splatTex = mk(assets.splat);
    this.auxTex = mk(assets.aux);
  }

  heightAt(x: number, z: number): number {
    const n = this.n;
    let fx = (x + this.half) / this.cell, fz = (z + this.half) / this.cell;
    fx = fx < 0 ? 0 : fx > n - 1.001 ? n - 1.001 : fx;
    fz = fz < 0 ? 0 : fz > n - 1.001 ? n - 1.001 : fz;
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j;
    const h = this.height, k = j * n + i;
    return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + n] * (1 - u) + h[k + n + 1] * u) * v;
  }

  normalAt(x: number, z: number, out: THREE.Vector3): THREE.Vector3 {
    const e = 0.8;
    out.set(this.heightAt(x - e, z) - this.heightAt(x + e, z), 2 * e, this.heightAt(x, z - e) - this.heightAt(x, z + e));
    return out.normalize();
  }

  private auxAt(x: number, z: number, ch: number): number {
    const s = this.mapSize;
    let i = ((x + this.half) / this.size * s) | 0, j = ((z + this.half) / this.size * s) | 0;
    i = i < 0 ? 0 : i >= s ? s - 1 : i; j = j < 0 ? 0 : j >= s ? s - 1 : j;
    return this.aux[(j * s + i) * 4 + ch] / 255;
  }

  /** wave exposure 0..1 (sheltered lagoon → open ocean) */
  exposureAt(x: number, z: number): number { return this.auxAt(x, z, 1); }

  zoneAt(x: number, z: number): number {
    const s = this.meta.zonesN;
    let i = ((x + this.half) / this.size * s) | 0, j = ((z + this.half) / this.size * s) | 0;
    i = i < 0 ? 0 : i >= s ? s - 1 : i; j = j < 0 ? 0 : j >= s ? s - 1 : j;
    return this.zones[j * s + i];
  }

  /** Walkable ground: terrain or a platform top when the feet are near/above it. */
  groundAt(x: number, z: number, feetY: number): number {
    let g = this.heightAt(x, z);
    for (const p of this.platforms) {
      if (x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ && feetY > p.y - 0.75 && p.y > g) g = p.y;
    }
    return g;
  }

  /** Water surface height at a point, or -Infinity when there is no water body there. */
  waterAt(x: number, z: number, time: number): number {
    const pool = this.meta.landmarks.pool;
    const dx = x - pool.x, dz = z - pool.z;
    if (dx * dx + dz * dz < (pool.r + 3) * (pool.r + 3)) return pool.level;
    const ground = this.heightAt(x, z);
    if (ground > 1.5) return -Infinity;
    return seaHeight(x, z, time, this.waveAtten(x, z, ground));
  }

  waveAtten(x: number, z: number, ground = this.heightAt(x, z)): number {
    const depth = -ground;
    const d = Math.min(1, Math.max(0.05, depth / 7));
    return d * this.exposureAt(x, z);
  }

  addCollider(x: number, z: number, r: number): void {
    const H = World.HASH;
    const key = (Math.floor(x / H) + 512) * 2048 + (Math.floor(z / H) + 512);
    let list = this.grid.get(key);
    if (!list) { list = []; this.grid.set(key, list); }
    list.push(x, z, r);
  }

  /** Push a circle out of static colliders (tree trunks, boulders). Mutates pos. */
  resolveColliders(pos: THREE.Vector3, radius: number): void {
    const H = World.HASH;
    const cx = Math.floor(pos.x / H), cz = Math.floor(pos.z / H);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const list = this.grid.get((cx + a + 512) * 2048 + (cz + b + 512));
      if (!list) continue;
      for (let k = 0; k < list.length; k += 3) {
        const dx = pos.x - list[k], dz = pos.z - list[k + 1], rr = list[k + 2] + radius;
        const d2 = dx * dx + dz * dz;
        if (d2 < rr * rr && d2 > 1e-6) {
          const d = Math.sqrt(d2), push = (rr - d) / d;
          pos.x += dx * push; pos.z += dz * push;
        }
      }
    }
  }
}
