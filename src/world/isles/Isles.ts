import * as THREE from 'three';
import type { GameAssets } from '../../core/Assets';
import { type Hull, hullOf } from '../Hull';
import type { BoatSpot } from '../../game/play/Boats';
import type { FishingSpot } from '../../game/play/Fishing';
import type { SolidShape } from '../Solids';
import type { Arm } from '../Signposts';
import type { Trail } from '../Trail';
import type { World } from '../World';
import { TeaHouse } from './TeaHouse';
import type { IsleArch, IsleData } from './data';

/** What an arm of a signpost is painted that points to the water (see Signposts.ts). */
const SEA = 0x27788a;

/** An island as upright columns of stone, for whoever only needs to know what stands in the way of a view: x, z, radius. */
export const ISLE_COLUMNS: number[][] = [
  [57, 579, 17], [40, 579, 14], [22, 577, 13], [2, 577, 12], [-28, 578, 13], [-49, 584, 6], [72, 573, 14], [88, 574, 12], [102, 570, 9], [74, 552, 9],
  [-103, 546, 12], [-116, 548, 11], [-83, 537, 9], [-74, 533, 6], [-60, 541, 4], [211, 544, 9], [221, 541, 7],
];

/**
 * What the islands off Crescent Bay have besides ground and plants: the stone arch over the passage, drawn with the
 * material of the ground so that it grows out of it, and solid as it is drawn. Its piers are rock to climb on; what hangs
 * over the water is a hull. The paths are laid in the stone of the summit trail and furnished like it (`lay`).
 */
export class Isles {
  readonly group = new THREE.Group();
  /** The islands by id (gate, horns, skerry): their footpaths, and the places on them. */
  readonly at: Record<string, Pick<IsleData, 'paths' | 'spots'>> = {};

  /** The terrace on the summit of the big island and what stands on it. */
  house!: TeaHouse;
  /** The boat landing: rowing boats lie beside its head, and there is room to cast a line from its end. */
  readonly boats: BoatSpot[] = [];
  readonly fishing: FishingSpot[] = [];
  /** Signposts to set up: where, at what height, and their arms. */
  readonly signs: { id: string; x: number; y: number; z: number; arms: Arm[] }[] = [];

  constructor(private world: World, private assets: GameAssets, ground: THREE.Material) {
    for (const { id, paths, spots } of assets.isles.isles) this.at[id] = { paths, spots };
    for (const isle of assets.isles.isles) {
      if (!isle.arch) continue;
      const mesh = new THREE.Mesh(archGeometry(isle.arch), ground);
      mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
      this.group.add(mesh);
      const { pos, index, origin: [ox, , oz] } = isle.arch, cx = ox + 18, cz = oz + 16, tris = new Float32Array(index.length * 3);
      for (let k = 0; k < index.length; k++) { const v = index[k] * 3; tris[k * 3] = pos[v] - cx; tris[k * 3 + 1] = pos[v + 1]; tris[k * 3 + 2] = pos[v + 2] - cz; }
      const hull = hullOf(tris);
      if (hull) {
        world.addSolid(piers(hull, isle.arch.x - cx, isle.arch.half), cx, 0, cz, 0, 1);
        world.addHull('isleArch', hull, cx, 0, cz, 0);
      }
    }
  }

  /** The footpaths in stone, with railings, carved boulders, lanterns, benches and places for the signposts. Before the plants. */
  lay(trail: Trail): void {
    const ways = this.assets.isles.ways, side = trail.side, w = this.world, way = (id: string) => ways.find((p) => p.id === id)!;
    const main = way('main'), top = way('top'), S = main.stations, T = top.stations, pier = way('pier'), Q = pier.stations, fork = main.places.landing, home = w.meta.landmarks.spawn;
    for (const o of ways) {
      const joins = o === main ? [[T[0].x, T[0].z, 2.3]] : [];
      if (o !== pier) trail.annex(o.stations, o.ground, o.bridge, joins);
    }
    // the landing stands on the bed of the sea; both sides of its head are open to the boats
    const head = Q[pier.places.head], a = { x: head.x - head.dz * 3, z: head.z + head.dx * 3 }, b = { x: head.x + head.dz * 3, z: head.z - head.dx * 3 };
    trail.annex(Q, (x, z) => w.surfaceTerrainAt(x, z), null, [[a.x, a.z, 4.1], [b.x, b.z, 4.1]], true);
    /** a point beside station `i`: `l` metres to the right of it, `f` metres on */
    const at = (P: typeof S, i: number, l: number, f = 0): { x: number; y: number; z: number } => { const s = P[i]; return { x: s.x - s.dz * l + s.dx * f, y: s.y, z: s.z + s.dx * l + s.dz * f }; };
    const facing = (s: { dx: number; dz: number }): number => Math.atan2(-s.dx, -s.dz);

    // the foot of the path on the beach
    for (const k of [-1, 1]) { const p = at(S, 0, k * (S[0].half + 0.45), 0.6); side.lantern(p.x, w.terrainAt(p.x, p.z) - 0.03, p.z, facing(S[0])); }
    side.boulder(S, 1.5, 11, 'A', '石门岛');
    // the landing on the saddle, where the way over the arch and the way to the summit part
    const part = S[fork], free = (T[0].z - part.z) * part.dx - (T[0].x - part.x) * part.dz > 0 ? -1 : 1, edge = (part.half - 0.46) * free;
    { const p = at(S, fork, edge, 0.95); side.lantern(p.x, part.y, p.z, facing(part)); }
    side.boulder(S, S[fork].dist + 3, S[main.bridge![0]].dist, 'B', '凌波');
    // half-way up, on the level stretch in the valley: a bench with the bay in view
    for (let i = 24, done = false; i < fork - 8 && !done; i++) for (const sd of [1, -1]) {
      if (done || Math.abs(S[i + 1].y - S[i - 1].y) > 0.24) continue;
      const p = side.stand(i, sd, 0.62, 0.42, false, S);
      if (p && Math.cos(p.yaw - Math.atan2(home.x - p.x, home.z - p.z)) > 0.3) { side.bench(p.x, Math.max(p.y, w.terrainAt(p.x, p.z)) - 0.02, p.z, p.yaw); done = true; }
    }
    // the head of the landing: a lantern for whoever comes in at dusk, boats on both sides
    const turned = Math.atan2(head.dx, head.dz), last = Q.length - 1;
    for (const k of [-1, 1]) { const p = at(Q, last, k * (Q[last].half - 0.45), -0.45); side.lantern(p.x, p.y, p.z, turned); }
    for (const [k, tint] of [[-1, 0xd9534a], [1, 0x2f8fa3]] as const) { const p = at(Q, pier.places.head, k * (head.half + 1.15), -0.6); this.boats.push({ x: p.x, z: p.z, yaw: turned + (k > 0 ? 0.06 : Math.PI - 0.05), tint }); }
    { const p = at(Q, last, 0, -0.62); this.fishing.push({ x: p.x, z: p.z, y: p.y, yaw: turned, water: 'sea' }); }
    this.house = new TeaHouse(w, side);
    // the horned island, and the reef with its palms
    const H = way('horn').stations;
    side.boulder(H, 0, 9, 'A', '双角岛');
    for (const k of [-1, 1]) { const p = at(H, 0, k * (H[0].half + 0.45), 0.6); side.lantern(p.x, w.terrainAt(p.x, p.z) - 0.03, p.z, facing(H[0])); }
    { const x = 207.6, z = 529.4; side.rock('A', '椰影礁', x, w.terrainAt(x, z) - 0.16, z, Math.PI + 0.35); }

    // signposts: at the beach and on the landing
    const towards = (P: typeof S, i: number): [number, number] => [P[i].x, P[i].z], length = (P: typeof S) => P[P.length - 1].dist, far = (m: number) => `${Math.round(m / 10) * 10} 米`;
    const post = (id: string, P: typeof S, i: number, arms: Arm[]) => {
      for (const off of [0.75, 1.1, 1.5]) for (const k of [1, -1]) for (const j of [i, i + 1, i - 1, i + 2, i - 2, i + 3, i + 4]) {
        const s = P[j]; if (!s) continue;
        const p = at(P, j, k * (s.half + off)), y = w.terrainAt(p.x, p.z);
        if (Math.abs(y - s.y) > 0.6 || !side.free(p.x, p.z, 0.45) || ways.some((o) => o.stations.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < q.half + 0.35))) continue;
        side.take(p.x, p.z, 0.4);
        this.signs.push({ id, x: p.x, y, z: p.z, arms });
        return;
      }
      if (import.meta.env.DEV) console.info('[isles] no place for the signpost', id);
    };
    post('gateBeach', S, 3, [{ text: '听潮轩', sub: far(S[fork].dist + length(T)), towards: towards(S, 11) }, { text: '石拱门', sub: far(S[main.bridge![0]].dist), towards: towards(S, 11) }, { text: '月牙湾', sub: '隔海相望', towards: [home.x, home.z], tint: SEA }]);
    this.signs.push({ id: 'gateFork', ...at(S, fork, edge, -0.95), arms: [{ text: '听潮轩', sub: far(length(T)), towards: towards(T, 7) }, { text: '石拱门', sub: far(S[main.bridge![0]].dist - S[fork].dist), towards: towards(S, fork + 7) }, { text: '沙滩码头', sub: far(S[fork].dist), towards: towards(S, fork - 6), tint: SEA }] });
  }
}

/**
 * Takes the two piers out of the hull and returns them as rock with a height, which can be climbed. `x`: the middle of
 * the opening in the hull's own space, `half`: half its width at the water.
 */
function piers(hull: Hull, x: number, half: number): SolidShape {
  const { nx, nz, cell, start: from, spans: all } = hull, every = 2, n = Math.ceil(Math.max(nx, nz) / every) + 1, h = new Float32Array(n * n).fill(-Infinity);
  const foot = (c: number): boolean => from[c] < from[c + 1] && all[from[c] * 2] < 0.5;
  const start = new Uint32Array(from.length), spans: number[] = [], mid = (x - hull.minX) / cell, inner = new Int32Array(nz * 2).fill(-1);
  // where each row of columns meets the water on either side of the opening
  for (let j = 0; j < nz; j++) for (const side of [0, 1]) for (let i = Math.floor(mid); i >= 0 && i < nx; i += side ? 1 : -1) if (foot(j * nx + i)) { inner[j * 2 + side] = i; break; }
  const first = new Int32Array(nx).fill(nz), last = new Int32Array(nx).fill(-1);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (foot(j * nx + i)) { first[i] = Math.min(first[i], j); last[i] = Math.max(last[i], j); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const c = j * nx + i, a = from[c], b = from[c + 1], z = hull.minZ + j * cell, out = Math.abs(i - mid) * cell - half * (1 + Math.min(0.13, 0.0016 * z * z)),      // (wider at both mouths, as it was carved)
      edge = inner[j * 2 + (i > mid ? 1 : 0)];
    start[c] = spans.length / 2;
    if (a === b) continue;
    if (out > 0.3 || foot(c) || (out > -2 && edge >= 0 && (i > mid ? i >= edge : i <= edge) && j >= first[i] && j <= last[i])) {
      const k = Math.round((j + 0.5) / every) * n + Math.round((i + 0.5) / every);
      h[k] = Math.max(h[k], all[b * 2 - 1]);
    } else for (let q = a * 2; q < b * 2; q++) spans.push(all[q]);
  }
  start[start.length - 1] = spans.length / 2;
  hull.start = start; hull.spans = new Float32Array(spans);
  return { n, minX: hull.minX, minZ: hull.minZ, cell: cell * every, h, radius: hull.radius, camera: true, rock: true };
}

function archGeometry(a: IsleArch): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(a.pos, 3));
  g.setIndex(new THREE.BufferAttribute(a.index, 1));
  g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}
