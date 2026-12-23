import type { GameAssets } from '../../core/Assets';
import type { Station } from '../routePlan';
import { digBed, drawIn } from '../trailGround';
import { BRANCHES, forestWays, layWay, type Joint, type Way } from '../waysGround';

import { HOUSES, LANES, ofHouse, onSquare, SQUARE, STEP_DOWN, TREE, VILLAGE, wide, YARDS, type House, type Rect } from './plan';

const smooth = (t: number): number => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u); };

/** Levels the yards and the square and lets the ground run from one to the next. After the paths that exist already. */
export function applyVillage(assets: GameAssets): void {
  const { n, size } = assets.meta, half = size / 2, cell = size / (n - 1), h = assets.height, V = VILLAGE;
  // every level place, with its height: a point of the ground belongs to all of them, the more the nearer it lies
  const flats = [...HOUSES.map((o, i) => ({ r: YARDS[i], y: o.y - STEP_DOWN - 0.05 })), { r: [-6, -6.2, 5.4, 6.7] as Rect, y: -0.12 }, { r: [SQUARE.x0, -3, SQUARE.x1, 3.6] as Rect, y: -0.12 }, { r: [6.4, 9.8, 9.6, 13] as Rect, y: -0.7 }];
  const FLAT = cell * 0.5, FADE = 6.5;
  for (let j = Math.floor((V.z - 34 + half) / cell); j <= (V.z + 34 + half) / cell; j++) for (let i = Math.floor((V.x - 34 + half) / cell); i <= (V.x + 34 + half) / cell; i++) {
    const x = -half + i * cell - V.x, z = -half + j * cell - V.z;
    let sum = 0, all = 0, near = Infinity;
    for (const f of flats) {
      const d = Math.max(0, Math.hypot(Math.max(f.r[0] - x, 0, x - f.r[2]), Math.max(f.r[1] - z, 0, z - f.r[3])) - FLAT), w = 1 / (d * d + 0.004);
      sum += w * f.y; all += w; near = Math.min(near, d);
    }
    if (near >= FADE) continue;
    const k = j * n + i;
    h[k] += (V.y + sum / all - h[k]) * smooth(1 - near / FADE);
  }
  lanes(assets);
  plant(assets);
}

function lanes(assets: GameAssets): void {
  const V = VILLAGE, river = forestWays().find((w) => w.id === 'river')?.stations, W = (p: [number, number]): [number, number] => [V.x + p[0], V.z + p[1]];
  // the square: one short broad way, laid like the others
  const S: Station[] = [], ways = forestWays() as Way[], N = 18;
  for (let i = 0; i <= N; i++) { const x = SQUARE.x0 + (SQUARE.x1 - SQUARE.x0) * i / N; S.push({ x: V.x + x, z: V.z + SQUARE.z, y: V.y, ground: V.y, dx: 1, dz: 0, dist: x - SQUARE.x0, kind: 0, half: wide(x) }); }
  digBed(assets, S, 0.1); drawIn(assets, S, [], 1.45);
  /** a lane begins at its edge: the line it is cut along, and the opening in the edging */
  const mouth = (x: number, z: number, nx: number, nz: number, r = 0.8): Joint => { const [wx, wz] = W([x, z]); BRANCHES.push({ x: wx, z: wz, r }); return { x: wx, z: wz, nx, nz }; };
  const at = (id: string): House => HOUSES.find((h) => h.id === id)!, front = (id: string, out: number): [number, number] => ofHouse(at(id), at(id).gate, out), foot = (id: string) => V.y + at(id).y - STEP_DOWN + 0.01;
  const top = SQUARE.z - SQUARE.half, low = SQUARE.z + SQUARE.half, L = 0.62;

  // from the river
  let main: Station[] = [];
  if (river) {
    const m = river.reduce((p, s) => (Math.hypot(s.x - 179, s.z - 104) < Math.hypot(p.x - 179, p.z - 104) ? s : p)), side = Math.sign((V.x - m.x) * -m.dz + (V.z - m.z) * m.dx) || 1, nx = -m.dz * side, nz = m.dx * side;
    BRANCHES.push({ x: m.x + nx * m.half, z: m.z + nz * m.half, r: 1.3 });
    layWay(assets, 'village', [[m.x, m.z], [m.x + nx * 4, m.z + nz * 4], W([28.5, -6.2]), W([23, -3.9]), W([15, -3.35]), W([10.5, -2.2]), W([7.2, -1.4])], m.y, V.y, 0.94,
      [{ x: m.x + nx * (m.half + 0.012), z: m.z + nz * (m.half + 0.012), nx, nz }, mouth(SQUARE.x1 + 0.01, -1.6, 1, 0, 1.1)]);
    main = ways[ways.length - 1].stations;
  }
  ways.push({ id: 'villageSquare', kind: 'stone', stations: S, joints: [], mouths: [], boards: null });
  layWay(assets, 'villageHai', [[front('hai', 0)[0], -4.6], [front('hai', 0)[0], top - 0.6], front('hai', at('hai').foot)].map((p) => W(p as [number, number])), V.y, foot('hai'), L, [mouth(front('hai', 0)[0], top - 0.01, 0, -1)]);
  if (main.length) {
    const [gx, gz] = W(front('liu', 0)), s = main.reduce((p, q) => (Math.abs(q.x - gx) + Math.abs(q.z - gz) * 0.01 < Math.abs(p.x - gx) + Math.abs(p.z - gz) * 0.01 ? q : p)), up = s.z - s.half;
    BRANCHES.push({ x: gx, z: up, r: 0.8 });
    layWay(assets, 'villageLiu', [[gx, s.z], [gx, up - 0.6], W(front('liu', at('liu').foot))], s.y, foot('liu'), L, [{ x: gx, z: up - 0.012, nx: 0, nz: -1 }]);
  }
  const end = SQUARE.x0 - 0.01;
  layWay(assets, 'villageMi', [[-7.4, -1.7], [-9.8, -2.7], [-12.8, -4.7], [-15.6, -5.3], front('mi', 7.1), front('mi', at('mi').foot)].map((p) => W(p as [number, number])), V.y, foot('mi'), L, [mouth(end, -2.4, -1, 0, 0.95)]);
  layWay(assets, 'villageTang', [[-7.4, 1.4], [-9.8, 1.7], front('tang', 6.6), front('tang', at('tang').foot)].map((p) => W(p as [number, number])), V.y, foot('tang'), L, [mouth(end, 1.6, -1, 0)]);
  layWay(assets, 'villageGui', [[7, 2.3], [9, 2.4], front('gui', 6.4), front('gui', at('gui').foot)].map((p) => W(p as [number, number])), V.y, foot('gui'), L, [mouth(SQUARE.x1 + 0.01, 2.4, 1, 0)]);
  layWay(assets, 'villagePeng', [[-3.4, 5.4], [-4.6, 7.6], [-8.4, 9.2], [-12, 9.9], front('peng', 6.5), front('peng', at('peng').foot)].map((p) => W(p as [number, number])), V.y, foot('peng'), L, [mouth(-4.2, low + 0.01, 0, 1, 0.95)]);
  layWay(assets, 'villageShi', [[front('shi', 0)[0], 5], [front('shi', 0)[0], low + 0.6], front('shi', 6.9), front('shi', at('shi').foot)].map((p) => W(p as [number, number])), V.y, foot('shi'), L, [mouth(front('shi', 0)[0], low + 0.01, 0, 1)]);
  layWay(assets, 'villageZhong', [[4.6, 4.8], [6.4, 7.4], [8.6, 10.4], [11.6, 11.3], [14.6, 11.5], front('zhong', 6.3), front('zhong', at('zhong').foot)].map((p) => W(p as [number, number])), V.y, foot('zhong'), L, [mouth(5.6, low - 0.75, 0.68, 0.73, 1)]);
}

/** Takes away what grew on the yards, the square and the lanes; the big tree on the square is the one that is new. */
function plant(assets: GameAssets): void {
  const meta = assets.meta, V = VILLAGE, lists: Record<string, number[]> = {}, ways = forestWays().filter((w) => (LANES as readonly string[]).includes(w.id) && w.id !== 'villageSquare');
  const BIG = new Set(['treeA', 'treeB', 'treeC', 'palm', 'palmB', 'rockB', 'rockC', 'cliff']);
  for (const [type, info] of Object.entries(meta.veg)) {
    const l: number[] = lists[type] = [], start = info.offset / 4, room = type === 'treeC' ? 3 : BIG.has(type) ? 2 : 0.5;
    for (let k = 0; k < info.count; k++) {
      const o = start + k * 4, wx = assets.veg[o], wz = assets.veg[o + 1], x = wx - V.x, z = wz - V.z;
      if (Math.abs(x) < 50 && Math.abs(z) < 40) {
        if (YARDS.some((r) => x > r[0] - room && x < r[2] + room && z > r[1] - room && z < r[3] + room) || onSquare(x, z, -room)) continue;
        if (ways.some((w) => w.stations.some((s) => Math.hypot(s.x - wx, s.z - wz) < s.half + room * 0.8))) continue;
      }
      l.push(wx, wz, assets.veg[o + 2], assets.veg[o + 3]);
    }
  }
  (lists.flameTree ??= []).push(V.x + TREE.x, V.z + TREE.z, 0.9, 1.75);
  const total = Object.values(lists).reduce((s, l) => s + l.length, 0), veg = new Float32Array(total), info: typeof meta.veg = {};
  let o = 0;
  for (const [type, l] of Object.entries(lists)) { veg.set(l, o); info[type] = { ...meta.veg[type], offset: o * 4, count: l.length / 4 }; o += l.length; }
  assets.veg = veg; meta.veg = info;
}
