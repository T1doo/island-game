import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';

/** Which models carry fruit that can be picked, and how one fruit is told apart from stalks and flowers. */
const SPECS: Record<string, { round: boolean; min: number; max: number; picks: number }> = {
  palm: { round: true, min: 0.2, max: 0.5, picks: 0 },       // every nut is picked on its own
  palmB: { round: true, min: 0.2, max: 0.5, picks: 0 },
  banana: { round: false, min: 0.1, max: 0.4, picks: 6 },    // picked a hand at a time
};

/**
 * Finds the separate fruits in a plant model (each nut or banana is its own closed shell) and numbers them in a
 * vertex attribute `aPiece` (0..1, -1 for everything that is not fruit). The plant material hides the pieces
 * above an instance's `aFruit`, so picked fruit disappears from that one plant.
 * Returns how many times each model can be picked.
 */
export function tagFruit(assets: GameAssets): Record<string, number> {
  const picks: Record<string, number> = {};
  for (const [name, spec] of Object.entries(SPECS)) {
    const part = assets.props.get(name)?.find((p) => p.kind === 'solid');
    if (!part) continue;
    part.lods.forEach((geo, lod) => {
      const n = tag(geo, spec.round, spec.min, spec.max);
      if (lod === 0 && n > 0) picks[name] = spec.picks || n;
    });
  }
  return picks;
}

function tag(geo: THREE.BufferGeometry, round: boolean, min: number, max: number): number {
  const pos = geo.attributes.position as THREE.BufferAttribute, count = pos.count, idx = geo.index;
  // weld by position, then join through triangles: one group per closed shell
  const parent = new Int32Array(count);
  const find = (a: number): number => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  const seen = new Map<string, number>();
  for (let i = 0; i < count; i++) {
    const key = `${Math.round(pos.getX(i) * 2000)},${Math.round(pos.getY(i) * 2000)},${Math.round(pos.getZ(i) * 2000)}`;
    const j = seen.get(key);
    if (j === undefined) { seen.set(key, i); parent[i] = i; } else parent[i] = j;
  }
  const tris = idx ? idx.count : count;
  for (let t = 0; t < tris; t += 3) {
    const a = find(idx ? idx.getX(t) : t), b = find(idx ? idx.getX(t + 1) : t + 1), c = find(idx ? idx.getX(t + 2) : t + 2);
    if (b !== a) parent[b] = a;
    const c2 = find(c); if (c2 !== a) parent[c2] = a;
  }
  interface Shell { n: number; lo: number[]; hi: number[]; id: number }
  const shells = new Map<number, Shell>();
  for (let i = 0; i < count; i++) {
    const r = find(i);
    let s = shells.get(r);
    if (!s) { s = { n: 0, lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity], id: r }; shells.set(r, s); }
    s.n++;
    const p = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    for (let k = 0; k < 3; k++) { s.lo[k] = Math.min(s.lo[k], p[k]); s.hi[k] = Math.max(s.hi[k], p[k]); }
  }
  // fruit: shells of the right size (and roundness); all fruit on one model have the same number of vertices
  const cands: Shell[] = [], byCount = new Map<number, number>();
  for (const s of shells.values()) {
    const e = [s.hi[0] - s.lo[0], s.hi[1] - s.lo[1], s.hi[2] - s.lo[2]], big = Math.max(...e), small = Math.min(...e);
    if (big < min || big > max || (round && small / big < 0.5)) continue;
    cands.push(s); byCount.set(s.n, (byCount.get(s.n) ?? 0) + 1);
  }
  let mode = 0, most = 0;
  for (const [n, c] of byCount) if (c > most) { most = c; mode = n; }
  const fruit = cands.filter((s) => s.n === mode);
  // the highest come off last: picking works its way up the bunch
  fruit.sort((a, b) => (b.lo[1] + b.hi[1]) - (a.lo[1] + a.hi[1]));
  const rank = new Map<number, number>();
  fruit.forEach((s, i) => rank.set(s.id, (i + 0.5) / fruit.length));
  const piece = new Float32Array(count);
  for (let i = 0; i < count; i++) piece[i] = rank.get(find(i)) ?? -1;
  geo.setAttribute('aPiece', new THREE.BufferAttribute(piece, 1));
  return fruit.length;
}
