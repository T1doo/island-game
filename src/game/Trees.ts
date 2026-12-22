import * as THREE from 'three';
import type { GameAssets, PropPart } from '../core/Assets';
import type { Climbable } from '../player/Player';
import type { TypeDef } from '../world/Vegetation';
import type { World } from '../world/World';

const SLICE = 0.25;
/** Seconds for one picked fruit to grow back. */
const REGROW = 75;

/** Centre line and radius of a trunk, measured from the bark geometry in model space. */
interface Profile { cx: number[]; cz: number[]; r: number[]; top: number }

export interface Tree extends Climbable {
  readonly type: string;
  readonly x: number; readonly z: number;
  /** Radius of the trunk at chest height. */
  readonly girth: number;
  /** Coconuts or bananas left to pick. */
  fruit: number;
  /** How many it carries when nothing has been picked. */
  fruitMax: number;
  /** Which instance of its kind this is, in the order of the vegetation's instance list. */
  index: number;
  regrowAt: number;
  /** Where the fruit hangs, for a plant picked from the ground. */
  readonly bunch: { x: number; y: number; z: number } | null;
}

/** The middle of the lower half of what hangs on a plant besides trunk and leaves (the bananas), in model space. */
function hanging(parts: PropPart[]): THREE.Vector3 | null {
  const pos = parts.find((p) => p.kind === 'solid')?.lods[0].attributes.position, box = new THREE.Box3(), out = new THREE.Vector3(), v = new THREE.Vector3();
  if (!pos) return null;
  for (let i = 0; i < pos.count; i++) box.expandByPoint(v.fromBufferAttribute(pos, i));
  const low = box.min.y + (box.max.y - box.min.y) * 0.3, high = box.min.y + (box.max.y - box.min.y) * 0.65; let n = 0;
  for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); if (v.y > low && v.y < high) { out.add(v); n++; } }
  return n ? out.divideScalar(n) : null;
}

function traceTrunk(parts: PropPart[]): Profile | null {
  const bark = parts.find((p) => p.kind === 'bark');
  if (!bark) return null;
  const pos = bark.lods[0].attributes.position as THREE.BufferAttribute;
  const verts: [number, number, number][] = [];
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) > -0.05) verts.push([pos.getY(i), pos.getX(i), pos.getZ(i)]);
  verts.sort((a, b) => a[0] - b[0]);
  // Trunks are built from rings of vertices. Walk up ring by ring, following the centre line, so that
  // leaning trunks, wide root flares and widely spaced rings are all measured properly.
  const rings: { y: number; cx: number; cz: number; r: number }[] = [];
  let cx = 0, cz = 0, reach = Infinity;
  for (let a = 0; a < verts.length;) {
    let b = a + 1;
    while (b < verts.length && verts[b][0] - verts[b - 1][0] < 0.08 && verts[b][0] - verts[a][0] < 0.5) b++;
    let sx = 0, sz = 0, sy = 0, n = 0;
    for (let k = a; k < b; k++) if (Math.hypot(verts[k][1] - cx, verts[k][2] - cz) < reach) { sx += verts[k][1]; sz += verts[k][2]; sy += verts[k][0]; n++; }
    const last = rings[rings.length - 1];
    // many more vertices around than on the trunk itself: the branches of the crown start here
    if (rings.length > 2 && b - a > n * 3 + 6) break;
    if (n >= 4) {
      const nx = sx / n, nz = sz / n;
      let mean = 0, max = 0;
      for (let k = a; k < b; k++) if (Math.hypot(verts[k][1] - cx, verts[k][2] - cz) < reach) { const d = Math.hypot(verts[k][1] - nx, verts[k][2] - nz); mean += d; max = Math.max(max, d); }
      mean /= n;
      const r = mean + (max - mean) * 0.35;          // lean towards the outline so buttress roots are cleared
      // a sudden swelling means the trunk has split into its crown: stop there
      if (rings.length > 2 && r > last.r * 1.9 + 0.1) break;
      // a few stray vertices to one side (a knot, an aerial root) are not a ring around the trunk
      if (last && (Math.hypot(nx - last.cx, nz - last.cz) > Math.max(0.35, r * 0.6) || r < last.r * 0.45)) { a = b; continue; }
      rings.push({ y: sy / n, cx: nx, cz: nz, r });
      cx = nx; cz = nz; reach = r * 1.7 + 0.25;
    } else if (last && verts[a][0] - last.y > 3) break;
    a = b;
  }
  while (rings.length && rings[rings.length - 1].r < 0.06) rings.pop();
  if (rings.length < 3) return null;
  // stay below the canopy: a climber inside the leaves cannot be seen
  let crown = Infinity;
  for (const p of parts) if (p.kind === 'leaf') { const a = p.lods[0].attributes.position as THREE.BufferAttribute; for (let i = 0; i < a.count; i++) crown = Math.min(crown, a.getY(i)); }
  const top = Math.min(rings[rings.length - 1].y, crown + 0.6);
  if (top < 2) return null;
  const prof: Profile = { cx: [], cz: [], r: [], top };
  let k = 0;
  for (let y = 0; y <= top + 1e-6; y += SLICE) {       // resample to even slices
    while (k < rings.length - 2 && rings[k + 1].y < y) k++;
    const p = rings[k], q = rings[k + 1], u = THREE.MathUtils.clamp((y - p.y) / Math.max(1e-6, q.y - p.y), 0, 1);
    prof.cx.push(p.cx + (q.cx - p.cx) * u); prof.cz.push(p.cz + (q.cz - p.cz) * u); prof.r.push(p.r + (q.r - p.r) * u);
  }
  return prof;
}

/** Looks up climbable trees and fruit plants near a point. Built from the vegetation instances. */
export class Trees {
  private profiles = new Map<string, Profile | null>();
  private bunches = new Map<string, THREE.Vector3 | null>();
  private grid = new Map<number, number[]>();            // cell → indices into `rows`
  private rows: { type: string; i: number }[] = [];
  private made = new Map<number, Tree>();
  /** How many times each kind of plant can be picked when full (see Fruit.ts); set by the game. */
  picks: Record<string, number> = {};
  /** Called when a plant's fruit count changes: plant kind, its index among the instances of that kind, share left 0..1. */
  onFruit: (type: string, index: number, share: number) => void = () => {};
  private static readonly CELL = 12;

  constructor(private world: World, assets: GameAssets, types: Record<string, TypeDef>, private instances: Record<string, number[]>) {
    for (const [type, list] of Object.entries(instances)) {
      const def = types[type], parts = def && assets.props.get(def.asset);
      if (!parts || def.collider <= 0 || def.climb === false) continue;
      const prof = traceTrunk(parts);
      this.profiles.set(type, prof);
      if (type === 'banana') this.bunches.set(type, hanging(parts));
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
      const f = THREE.MathUtils.clamp((h + baseY - y) / sy / SLICE, 0, prof.r.length - 1.001);
      const a = f | 0, u = f - a;
      const mx = prof.cx[a] + (prof.cx[a + 1] - prof.cx[a]) * u, mz = prof.cz[a] + (prof.cz[a + 1] - prof.cz[a]) * u;
      out.set(x + (mx * cos + mz * sin) * sc, baseY + h, z + (-mx * sin + mz * cos) * sc);
      return (prof.r[a] + (prof.r[a + 1] - prof.r[a]) * u) * sc;
    };
    const tmp = new THREE.Vector3(), b = this.bunches.get(type);
    t = {
      type, x, z, baseY, girth: at(1, tmp),
      // feet stop where the head reaches the crown
      top: Math.max(0.5, prof.top * sy - (baseY - y) - (palm ? 2.0 : 1.7)),
      below: Math.max(0.5, prof.top * sy - (baseY - y) - (palm ? 2.9 : 2.5)),
      trunkAt: at,
      fruit: this.picks[type] ?? (palm ? 3 : banana ? 2 : 0), regrowAt: 0,
      fruitMax: this.picks[type] ?? (palm ? 3 : banana ? 2 : 0), index: i / 6,
      bunch: b ? { x: x + (b.x * cos + b.z * sin) * sc, y: y + b.y * sy, z: z + (-b.x * sin + b.z * cos) * sc } : null,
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

  /** Take one fruit (a nut, a hand of bananas) off a plant. */
  pick(t: Tree, time: number): boolean {
    if (t.fruit <= 0) return false;
    t.fruit--;
    if (!t.regrowAt) t.regrowAt = time + REGROW;
    this.onFruit(t.type, t.index, t.fruit / t.fruitMax);
    return true;
  }

  /** Fruit grows back a while after it was picked. */
  update(time: number): void {
    for (const t of this.made.values()) {
      if (t.regrowAt > 0 && time > t.regrowAt) {
        t.fruit++;
        t.regrowAt = t.fruit < t.fruitMax ? time + REGROW : 0;
        this.onFruit(t.type, t.index, t.fruit / t.fruitMax);
      }
    }
  }
}
