import * as THREE from 'three';
import type { Dressing } from '../Dressing';
import type { Landmarks } from '../Landmarks';
import type { Sites } from '../Sites';
import type { World } from '../World';
import { beside, COAL, EDGE, GATES, PLATFORM, railAt, STOPS, TANK, type Stop, type StopId } from './line';

/** Sizes of the models (STATIONS in tools/blender/scenery_rail.py): the shelter's middle and width, the name board, benches [x, z], lamps. */
const MODEL: Record<StopId, { asset: string; hut: [number, number]; board: number; benches: [number, number][]; lamps: number[]; next: string; color: string; bg: string }> = {
  hamlet: { asset: 'railHamlet', hut: [-3.9, 5.6], board: 0.65, benches: [[-2.5, -2.42], [6.7, -2.48]], lamps: [-8.05, 8.05], next: '茶山 · 长浪滩', color: '#fdf6e3', bg: '#2f7f94' },
  tea: { asset: 'railTea', hut: [-3.4, 4.6], board: 0.4, benches: [[-4.55, -1.92], [-2.25, -1.92], [4.0, -1.98]], lamps: [-7.55, 5.3], next: '渔村 · 长浪滩', color: '#f6efd8', bg: '#5d7f45' },
  surf: { asset: 'railSurf', hut: [-3, 5.6], board: 1.55, benches: [[-4.4, -2.42], [-1.6, -2.42], [6.7, -2.48]], lamps: [-8.05, 8.05], next: '茶山 · 渔村', color: '#fff6e8', bg: '#e8795a' },
};
const WARM: [number, number, number] = [0.8, 0.5, 0.26];

/** The space of a station's model: +z looks at the track, x runs along it, y = 0 is the top of the rails. */
export interface Frame { x: number; y: number; z: number; yaw: number; at(x: number, y: number, z: number): [number, number, number] }
export function stationFrame(stop: Stop): Frame {
  const s = (stop.from + stop.to) / 2, p = railAt(s), o = beside(s, stop.side * EDGE), tx = p.dz * stop.side, tz = -p.dx * stop.side, yaw = Math.atan2(tx, tz), c = Math.cos(yaw), n = Math.sin(yaw);
  return { x: o[0], y: p.y, z: o[2], yaw, at: (x, y, z) => [o[0] + x * c + z * n, p.y + y, o[2] - x * n + z * c] };
}

/** Where things of the hamlet station stand that the game brings to life. */
export const HAMLET = { stamp: [-5.0, PLATFORM + 0.981, -2.4] as const, desk: -5.3 };
/** The departure bell of a station, in the space of its model. */
export const bellAt = (id: StopId): [number, number] => [MODEL[id].hut[0] + MODEL[id].hut[1] / 2 + 0.62, id === 'tea' ? -1.05 : -1.2];

/** The three stations: what one walks on, the seats and lamps, before the plants; the models with the dressing. */
export class Stations {
  constructor(private world: World, sites: Sites, landmarks: Landmarks) {
    const w = world;
    for (const stop of STOPS) {
      const f = stationFrame(stop), m = MODEL[stop.id], L = stop.to - stop.from, D = stop.out - EDGE, T = f.y + PLATFORM;
      const a = f.at(-L / 2, 0, -D / 2), b = f.at(L / 2, 0, -D / 2);
      w.addDeck(a[0], a[2], T, b[0], b[2], T, D / 2, undefined, undefined, 0.04, 0.04).wood = true;
      const gate = -stop.side * GATES[stop.id][0], wide = GATES[stop.id][1];
      if (stop.id !== 'tea') for (const j of [0, 1]) {
        const p = f.at(gate - wide, 0, -D - 0.16 - 0.32 * j), q = f.at(gate + wide, 0, -D - 0.16 - 0.32 * j), y = T - 0.24 * (j + 1);
        w.addDeck(p[0], p[2], y, q[0], q[2], y, 0.17, undefined, undefined, 0, 0).wood = true;
      }
      for (let x = -L / 2; x <= L / 2 + 0.01; x += 1.7) for (const z of [-0.6, -D + 0.4]) { const p = f.at(x, 0, z); w.keepClear(p[0], p[2], 2.3); }
      for (const z of [-D - 1, -D - 2.2]) { const p = f.at(gate, 0, z); w.keepClear(p[0], p[2], 1.8); }
      for (const [x, z] of m.benches) for (const o of [-0.38, 0.38]) {
        const p = f.at(x + o, PLATFORM + 0.455, z + 0.02);
        sites.rests.push({ x: p[0], y: p[1], z: p[2], yaw: f.yaw, pose: 'chair', text: '坐在长椅上等火车', r: 0.8 });
      }
      const lamp = (x: number, y: number, z: number, r: number, halo = 1) => { const p = f.at(x, y, z); landmarks.lamps.push({ x: p[0], y: p[1], z: p[2], r, color: WARM, floor: T, halo }); };
      for (const x of m.lamps) lamp(x, PLATFORM + 2.66, -D + 0.42, 6.5);
      lamp(m.hut[0] + 0.02, PLATFORM + 2.08, (-1.05 - D + 0.14) / 2, 5.5, 0.8);
    }
    for (const [o, r] of [[TANK, 1.7], [COAL, 1.5]] as const) { const p = beside(o.s, o.off); w.keepClear(p[0], p[2], r); }
  }

  build(dressing: Dressing): void {
    for (const stop of STOPS) {
      const f = stationFrame(stop), m = MODEL[stop.id], D = stop.out - EDGE;
      dressing.place(m.asset, f.x, f.z, f.yaw, { y: f.y, solid: 'mesh', far: 520 });
      const p = f.at(m.board, PLATFORM + 1.67, -D + 0.3 + 0.022), q = f.at(m.board, PLATFORM + 1.67, -D + 0.3 - 0.022);
      dressing.label(`${stop.name}站`, p[0], p[1], p[2], f.yaw, 1.84, 0.46, { color: m.color, sub: m.next });
      dressing.label(`${stop.name}站`, q[0], q[1], q[2], f.yaw + Math.PI, 1.84, 0.46, { color: m.color, sub: m.next });
      const [bx, bz] = bellAt(stop.id), b = f.at(bx, PLATFORM, bz);
      dressing.place('railBell', b[0], b[2], f.yaw, { y: b[1], solid: 'post', far: 160 });
    }
    const put = (asset: string, o: { s: number; off: number }, far: number) => {
      const p = beside(o.s, o.off), d = railAt(o.s), side = Math.sign(o.off), yaw = Math.atan2(d.dz * side, -d.dx * side);
      let y = -Infinity; for (const [a, b] of [[-0.9, -0.6], [0.9, -0.6], [-0.9, 0.6], [0.9, 0.6]]) y = Math.max(y, this.world.terrainAt(p[0] + a, p[2] + b));
      dressing.place(asset, p[0], p[2], yaw, { y: y - 0.04, solid: 'mesh', far });
    };
    put('railTower', TANK, 520); put('railCoal', COAL, 200);
  }
}

/** The hinge of the spout on the water tank, and which way it swings out. */
export function spoutHinge(world: World): THREE.Vector3 {
  const p = beside(TANK.s, TANK.off - 1.14); let y = -Infinity;
  const c = beside(TANK.s, TANK.off);
  for (const [a, b] of [[-0.9, -0.6], [0.9, -0.6], [-0.9, 0.6], [0.9, 0.6]]) y = Math.max(y, world.terrainAt(c[0] + a, c[2] + b));
  return new THREE.Vector3(p[0], y - 0.04 + 3.62, p[2]);
}
