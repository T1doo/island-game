import * as THREE from 'three';
import type { GameAssets, PropPart } from '../core/Assets';
import type { Climbable } from '../player/Player';
import type { TypeDef } from '../world/Vegetation';
import type { World } from '../world/World';

const SLICE = 0.25;

/** Centre line and radius of a trunk, measured from the bark geometry in model space. */
interface Profile { cx: number[]; cz: number[]; r: number[]; top: number }

export interface Tree extends Climbable {
  readonly type: string;
  readonly x: number; readonly z: number;
  /** Radius of the trunk at chest height. */
  readonly girth: number;
  /** Coconuts or bananas left to pick. */
  fruit: number;
  regrowAt: number;
}

function traceTrunk(parts: PropPart[]): Profile | null {
  const bark = parts.find((p) => p.kind === 'bark');
  if (!bark) return null;
  const pos = bark.lods[0].attributes.position as THREE.BufferAttribute;
  const slices: number[][] = [];
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y < 0) continue;
    (slices[Math.floor(y / SLICE)] ??= []).push(pos.getX(i), pos.getZ(i));
  }
  const prof: Profile = { cx: [], cz: [], r: [], top: 0 };
  let cx = 0, cz = 0, reach = 1.5;
  for (let s = 0; s < slices.length; s++) {
    const v = slices[s];
    // rings of trunk vertices can be further apart than a slice: skip the gaps, stop when the trunk really ends
    if (!v) { if (s - prof.r.length > 5) break; continue; }
    let sx = 0, sz = 0, n = 0;
    for (let k = 0; k < v.length; k += 2) if (Math.hypot(v[k] - cx, v[k + 1] - cz) < reach) { sx += v[k]; sz += v[k + 1]; n++; }
    if (n < 3) { if (s - prof.r.length > 5) break; continue; }
    const nx = sx / n, nz = sz / n;
    let sr = 0;
    for (let k = 0; k < v.length; k += 2) if (Math.hypot(v[k] - cx, v[k + 1] - cz) < reach) sr += Math.hypot(v[k] - nx, v[k + 1] - nz);
    const r = sr / n;
    // a sudden swelling means the trunk has split into its crown: stop there
    if (prof.r.length > 4 && r > prof.r[prof.r.length - 1] * 1.9 + 0.08) break;
    const from = prof.r.length;
    for (let g = from; g < s; g++) {        // fill a gap by blending from the last ring to this one
      const u = from ? (g - from + 1) / (s - from + 1) : 1, l = from - 1;
      prof.cx.push(from ? prof.cx[l] + (nx - prof.cx[l]) * u : nx); prof.cz.push(from ? prof.cz[l] + (nz - prof.cz[l]) * u : nz); prof.r.push(from ? prof.r[l] + (r - prof.r[l]) * u : r);
    }
    prof.cx.push(nx); prof.cz.push(nz); prof.r.push(r);
    cx = nx; cz = nz; reach = r * 1.7 + 0.2;
  }
  while (prof.r.length && prof.r[prof.r.length - 1] < 0.06) { prof.r.pop(); prof.cx.pop(); prof.cz.pop(); }
  if (prof.r.length < 8) return null;
  // a slice often catches only part of a ring of vertices: smooth the centre line and keep the widest nearby radius
  const n = prof.r.length, avg = (a: number[], i: number) => { let t = 0, c = 0; for (let k = Math.max(0, i - 2); k <= Math.min(n - 1, i + 2); k++) { t += a[k]; c++; } return t / c; };
  const cx2 = prof.cx.map((_, i) => avg(prof.cx, i)), cz2 = prof.cz.map((_, i) => avg(prof.cz, i));
  const r2 = prof.r.map((_, i) => Math.max(...prof.r.slice(Math.max(0, i - 2), i + 3)));
  prof.cx = cx2; prof.cz = cz2; prof.r = r2;
  prof.top = n * SLICE;
  return prof;
}

/** Looks up climbable trees and fruit plants near a point. Built from the vegetation instances. */
export class Trees {
  private profiles = new Map<string, Profile | null>();
  private grid = new Map<number, number[]>();            // cell → indices into `rows`
  private rows: { type: string; i: number }[] = [];
  private made = new Map<number, Tree>();
  private static readonly CELL = 12;

  constructor(private world: World, assets: GameAssets, types: Record<string, TypeDef>, private instances: Record<string, number[]>) {
    for (const [type, list] of Object.entries(instances)) {
      const def = types[type], parts = def && assets.props.get(def.asset);
      if (!parts || def.collider <= 0) continue;
      const prof = traceTrunk(parts);
      this.profiles.set(type, prof);
      if (!prof) continue;
      for (let i = 0; i < list.length; i += 6) {
        if (list[i + 1] < 0.2) continue;
        const key = this.key(list[i], list[i + 2]);
        let cell = this.grid.get(key);
        if (!cell) { cell = []; this.grid.set(key, cell); }
        cell.push(this.rows.length);
        this.rows.push({ type, i });
      }
    }
  }

  private key(x: number, z: number): number {
    return (Math.floor(x / Trees.CELL) + 512) * 2048 + (Math.floor(z / Trees.CELL) + 512);
  }

  private make(row: number): Tree {
    let t = this.made.get(row);
    if (t) return t;
    const { type, i } = this.rows[row];
    const L = this.instances[type], prof = this.profiles.get(type)!;
    const x = L[i], y = L[i + 1], z = L[i + 2], cos = Math.cos(L[i + 3]), sin = Math.sin(L[i + 3]), sc = L[i + 4], sy = sc * L[i + 5];
    const baseY = this.world.heightAt(x, z);
    const palm = type.startsWith('palm'), banana = type === 'banana';
    const at = (h: number, out: THREE.Vector3): number => {
      const f = THREE.MathUtils.clamp((h + baseY - y) / sy / SLICE - 0.5, 0, prof.r.length - 1.001);
      const a = f | 0, u = f - a;
      const mx = prof.cx[a] + (prof.cx[a + 1] - prof.cx[a]) * u, mz = prof.cz[a] + (prof.cz[a + 1] - prof.cz[a]) * u;
      out.set(x + (mx * cos + mz * sin) * sc, baseY + h, z + (-mx * sin + mz * cos) * sc);
      return (prof.r[a] + (prof.r[a + 1] - prof.r[a]) * u) * sc;
    };
    const tmp = new THREE.Vector3();
    t = {
      type, x, z, baseY, girth: at(1, tmp),
      // feet stop where the head reaches the crown
      top: Math.max(0.5, prof.top * sy - (baseY - y) - (palm ? 2.0 : 1.7)),
      trunkAt: at,
      fruit: palm ? 3 : banana ? 2 : 0, regrowAt: 0,
    };
    this.made.set(row, t);
    return t;
  }

  /** The closest tree whose trunk surface is within `reach` metres, or null. */
  nearest(x: number, z: number, reach: number, filter?: (type: string) => boolean): Tree | null {
    let best: Tree | null = null, bestD = reach;
    const C = Trees.CELL, tmp = new THREE.Vector3();
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const cell = this.grid.get(this.key(x + a * C, z + b * C));
      if (!cell) continue;
      for (const row of cell) {
        const r = this.rows[row], L = this.instances[r.type];
        if (filter && !filter(r.type)) continue;
        if (Math.abs(L[r.i] - x) > reach + 4 || Math.abs(L[r.i + 2] - z) > reach + 4) continue;
        const t = this.make(row);
        const rad = t.trunkAt(0.8, tmp);
        const d = Math.hypot(tmp.x - x, tmp.z - z) - rad;
        if (d < bestD) { bestD = d; best = t; }
      }
    }
    return best;
  }

  /** Fruit grows back a while after it was picked. */
  update(time: number): void {
    for (const t of this.made.values()) {
      if (t.regrowAt > 0 && time > t.regrowAt) {
        t.fruit++;
        t.regrowAt = t.fruit < (t.type.startsWith('palm') ? 3 : 2) ? time + 90 : 0;
      }
    }
  }
}
