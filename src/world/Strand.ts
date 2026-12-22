import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import { StaticBatch, type BatchItem } from '../render/StaticBatch';
import type { Dressing } from './Dressing';
import { dressMaterial } from './dressMaterials';
import type { World } from './World';

/** Something small on the sand that can be picked up. */
export interface Find { kind: string; x: number; y: number; z: number; scale: number }

const SHELLS: [string, number][] = [
  ['shellFan', 20], ['shellFanB', 20], ['shellBowl', 18], ['shellAuger', 9], ['shellMoon', 9], ['shellTurban', 7], ['shellCone', 6], ['shellCowrie', 5], ['shellWhelk', 4], ['sandDollar', 6], ['urchinCase', 4], ['coralBit', 12],
];
const STARS: [string, number][] = [['starOrange', 5], ['starRed', 3], ['starBlue', 2]];
const DRIFT = ['driftA', 'driftB', 'driftC'];
/** How high above the still sea the last tide came. */
const LINE = 0.66;
/** Metres from which a plainer model does, and beyond which nothing is seen of it; seaweed is larger. */
const NEAR = 6.5, FAR = 48, WRACK_NEAR = 11, WRACK_FAR = 95;
/** The starting point has shells and flowers of its own (Bay.ts): here only the line of weed goes through. */
const HOME = { x0: -36, x1: 27, z0: 196, z1: 232 };

/**
 * What the tide leaves behind. The last high water draws a line along every sandy shore: seaweed, and caught in it
 * and below it shells in little heaps, starfish at the wet edge, now and then a bleached branch with more of all that
 * in its lee. Between those places the sand is bare, as it is on a beach.
 */
export class Strand {
  readonly group = new THREE.Group();
  /** what can be picked up, in the order of `take` */
  readonly finds: Find[] = [];
  private batch: StaticBatch | null = null;
  private slot: number[][] = [];
  private grid = new Map<number, number[]>();
  private rnd: () => number;

  constructor(private world: World, private assets: GameAssets, dressing: Dressing) {
    let seed = 20261;
    this.rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const line = this.tideLine(), items: { asset: string; m: THREE.Matrix4; find: boolean }[] = [];
    const near = new Map<number, [number, number][]>(), key = (x: number, z: number) => Math.floor(x / 20) * 4096 + Math.floor(z / 20);
    for (const [x, z] of line) {
      // the weed lies in long bands, with bare stretches between them
      const band = this.noise(x * 0.021, z * 0.021), thick = band > 0.42, gap = thick ? 2.3 : 6.5 + 6 * band, home = x > HOME.x0 && x < HOME.x1 && z > HOME.z0 && z < HOME.z1;
      let free = true;
      for (let a = -1; a <= 1 && free; a++) for (let b = -1; b <= 1 && free; b++) for (const [u, v] of near.get(key(x + a * 20, z + b * 20)) ?? []) if (Math.hypot(u - x, v - z) < gap) { free = false; break; }
      if (!free) continue;
      const k = key(x, z); if (!near.has(k)) near.set(k, []); near.get(k)!.push([x, z]);
      this.heap(x, z, home, thick, items, dressing);
    }
    this.build(items);
  }

  private noise(a: number, b: number): number { return 0.5 + 0.25 * (Math.sin(a * 5.1 + b * 2.3) + Math.sin(b * 6.7 - a * 1.9 + 2)); }

  /** Places on the sand as high as the last tide, in a random order. */
  private tideLine(): [number, number][] {
    const w = this.world, sandy = new Set(['月牙湾', '海滩营地', '翡翠泻湖', '长浪滩', '老栈桥', '海岸']), out: [number, number][] = [], n = new THREE.Vector3();
    for (let x = -640; x < 640; x += 3) for (let z = -500; z < 500; z += 3) {
      const h = w.terrainAt(x, z);
      if (h < 0.2 || h > 1.5 || !sandy.has(w.meta.zoneNames[w.zoneAt(x, z)] ?? '')) continue;
      // up or down the slope to the line itself
      w.terrainNormalAt(x, z, n);
      const steep = Math.hypot(n.x, n.z) / n.y;
      if (steep < 0.012 || steep > 0.3) continue;
      const to = LINE + 0.12 * (this.noise(x * 0.08, z * 0.08) - 0.5), d = (h - to) / steep;
      if (Math.abs(d) > 6) continue;
      const px = x + n.x / Math.hypot(n.x, n.z) * d, pz = z + n.z / Math.hypot(n.x, n.z) * d;
      if (Math.abs(w.terrainAt(px, pz) - to) < 0.1 && this.bare(px, pz, 0.5)) out.push([px, pz]);
    }
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  }

  /** Sand with nothing else on it. */
  private bare(x: number, z: number, r: number): boolean {
    const w = this.world, y = w.terrainAt(x, z);
    return !w.isClear(x, z, r * 0.4) && !w.blocked(x, z, r, y) && Math.abs(w.groundAt(x, z, y + 0.4) - y) < 0.03 && w.insideBuilt(x, z, r, y + 0.02, y + 0.4) <= 0;
  }

  private pick(from: [string, number][]): string {
    let r = this.rnd() * from.reduce((a, f) => a + f[1], 0);
    return (from.find((f) => (r -= f[1]) < 0) ?? from[0])[0];
  }

  /** One of the places where the sea has left something. */
  private heap(x: number, z: number, home: boolean, thick: boolean, items: { asset: string; m: THREE.Matrix4; find: boolean }[], dressing: Dressing): void {
    const w = this.world, n = w.terrainNormalAt(x, z, new THREE.Vector3()), l = Math.hypot(n.x, n.z) || 1, sx = n.x / l, sz = n.z / l;      // towards the water
    const ax = -sz, az = sx, along = Math.atan2(-az, ax), r = this.rnd, what = thick ? 0.06 + r() * 1.5 : r(), R3 = () => (r() + r() + r()) / 1.5 - 1;
    const lay = (asset: string, a: number, s: number, yaw: number, scale: number, sink = 0, find = true) => {
      const px = x + ax * a + sx * s, pz = z + az * a + sz * s;
      if (!this.bare(px, pz, 0.12) || w.terrainAt(px, pz) < 0.24) return;
      w.terrainNormalAt(px, pz, n);
      const q = new THREE.Quaternion().setFromUnitVectors(UP, n).multiply(new THREE.Quaternion().setFromAxisAngle(UP, yaw));
      items.push({ asset, find, m: new THREE.Matrix4().compose(new THREE.Vector3(px, w.terrainAt(px, pz) - sink, pz), q, new THREE.Vector3().setScalar(scale)) });
      if (find) this.finds.push({ kind: asset, x: px, y: w.terrainAt(px, pz), z: pz, scale });
    };
    const weed = (a: number, s: number, k: number) => lay(r() < 0.5 ? 'wrackA' : 'wrackB', a, s, along + (r() - 0.5) * 0.5 + (r() < 0.5 ? Math.PI : 0), k, 0.004, false);
    const shells = (count: number, a0: number, s0: number, wide: number, deep: number) => {
      // each heap has two or three kinds that come again and again
      const mix = [this.pick(SHELLS), this.pick(SHELLS), this.pick(SHELLS)];
      for (let i = 0; i < count; i++) lay(mix[Math.floor(r() * r() * 3)], a0 + R3() * wide, s0 + R3() * deep, r() * Math.PI * 2, 0.72 + r() * 0.5, r() < 0.4 ? 0.012 * r() : 0);
    };
    if (thick && what > 0.75) { weed((r() - 0.5) * 0.6, (r() - 0.5) * 0.5, 0.7 + r() * 0.5); if (!home && what > 1.3) shells(1 + Math.floor(r() * 3), 0, 0.2, 1, 0.35); return; }
    if (home) { if (what < 0.5) weed(0, 0, 0.8 + r() * 0.3); return; }
    if (what < 0.12) {                                                 // a branch, weed caught in it, shells in its lee
      const asset = DRIFT[Math.floor(r() * 3)], yaw = along + (r() - 0.5) * 0.9, up = -1.6 - r() * 2, px = x + sx * up, pz = z + sz * up;
      if (this.bare(px, pz, 1.7)) {
        const s = Math.sin(yaw) * 0.8, c = Math.cos(yaw) * 0.8;
        dressing.place(asset, px, pz, yaw, { y: w.terrainAt(px, pz) - 0.03, scale: 0.85 + r() * 0.4, solid: 'low', far: 170, pitch: Math.atan2(w.terrainAt(px - s, pz - c) - w.terrainAt(px + s, pz + c), 1.6) });
        weed(0.5 - r(), up + 0.55, 0.75 + r() * 0.3); shells(5 + Math.floor(r() * 4), 0, up + 0.9, 1.1, 0.35);
        return;
      }
    }
    if (what < 0.55) { weed(0, 0, 0.8 + r() * 0.45); if (r() < 0.45) weed(1.7 + r(), 0.2 - 0.4 * r(), 0.65 + r() * 0.3); shells(2 + Math.floor(r() * 4), 0, 0.15, 1.0, 0.3); }
    else shells(5 + Math.floor(r() * 6), 0, 0.3, 0.85, 0.4);
    if (r() < 0.34) { const k = r() < 0.25 ? 2 : 1; for (let i = 0; i < k; i++) lay(this.pick(STARS), R3() * 1.2, 1.2 + r() * 1.6, r() * 6.28, 0.8 + r() * 0.5); }
  }

  private build(items: { asset: string; m: THREE.Matrix4; find: boolean }[]): void {
    const list: BatchItem[] = [];
    let mat: ReturnType<typeof dressMaterial> | null = null;
    for (const it of items) {
      const weed = !it.find, own: number[] = [];
      for (const part of this.assets.props.get(it.asset) ?? []) {
        mat ??= dressMaterial(part, this.assets.tex);
        const swap = part.lods[2] ? (weed ? WRACK_NEAR : NEAR) : Infinity, far = weed ? WRACK_FAR : FAR;
        own.push(list.length); list.push({ geometry: part.lods[0], matrix: it.m, far: Math.min(swap, far), shade: weed ? 9 : 7 });
        if (part.lods[2]) { own.push(list.length); list.push({ geometry: part.lods[2], matrix: it.m, near: swap, far, shade: 0 }); }
      }
      if (it.find) this.slot.push(own);
    }
    if (!mat || !list.length) return;
    this.batch = new StaticBatch(list, mat.mat, false, ['position', 'normal', 'color', 'uv']);
    this.batch.receiveShadow = true;          // it lies too flat to throw a shadow worth a second pass
    if (mat.depth) this.batch.customDepthMaterial = mat.depth;
    this.group.add(this.batch);
    this.finds.forEach((f, i) => { const k = this.cell(f.x, f.z), c = this.grid.get(k); if (c) c.push(i); else this.grid.set(k, [i]); });
  }

  private cell(x: number, z: number): number { return Math.floor(x / 2) * 4096 + Math.floor(z / 2); }

  /** The nearest thing to pick up within `r` metres (at most 2), or -1. */
  near(x: number, z: number, r: number, not: (i: number) => boolean): number {
    let best = -1, d = r;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const i of this.grid.get(this.cell(x + a * 2, z + b * 2)) ?? []) {
      const f = this.finds[i], e = Math.hypot(f.x - x, f.z - z);
      if (e < d && !not(i)) { d = e; best = i; }
    }
    return best;
  }

  /** Take it off the sand, or lay it back. */
  take(i: number, gone = true): void { for (const k of this.slot[i]) this.batch?.hide(k, gone); }

  update(drawScale = 1): void { if (this.batch) this.batch.drawScale = drawScale; }
}

const UP = new THREE.Vector3(0, 1, 0);
