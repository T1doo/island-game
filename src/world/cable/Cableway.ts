import * as THREE from 'three';
import type { GameAssets } from '../../core/Assets';
import { StaticBatch, type BatchItem } from '../../render/StaticBatch';
import type { Dressing } from '../Dressing';
import type { Landmarks } from '../Landmarks';
import type { Sites } from '../Sites';
import { underCabins } from '../phoenix/plan';
import { TimberKit } from '../Timber';
import type { World } from '../World';
import { APART, beside, DOWN, GROUND, HANG, LENGTH, NAMES, PLINTH, ropeAt, STATIONS, TOWERS, type StationId } from './line';

const WARM: [number, number, number] = [0.8, 0.5, 0.26];
/** The colour of each station. The numbers of the model (hall in tools/blender/scenery_cable.py): where the hall gives way to the docks, half the width of the platform between them. */
export const TINT: Record<StationId, number> = { top: 0x3d6f64, low: 0x2f7f94 };
const DOCK = -1.75, ISLE = 1.24;
/** The big wheel: its middle, how far out the haul rope lies on it. That rope hangs a little further in and lower than the one the cabins roll on. */
export const WHEEL = { y: 4.5, z: -4.2, r: APART - 0.14 } as const;
/** Benches of the hall: x, z (left of the middle there is less room). */
const BENCHES: Record<StationId, [number, number][]> = { top: [[3.5, -6.2], [3.5, -4.6], [3.5, -3], [-3.5, -6.5], [-3.5, -2.58]], low: [[3.5, -6.2], [3.5, -4.6], [3.5, -3], [-3.5, -2.75]] };

/** The stations, towers and ropes of the cable car. What moves is in src/game/cable. */
export class Cableway {
  /** everything drawn here, for measuring what it costs */
  readonly meshes: THREE.Object3D[] = [];

  constructor(world: World, sites: Sites, landmarks: Landmarks) {
    const w = world;
    for (const id of ['top', 'low'] as const) {
      const f = STATIONS[id];
      const deck = (za: number, ya: number, zb: number, half: number, wood: boolean, lap = 0.04) => { const a = f.at(0, ya, za), b = f.at(0, ya, zb); w.addDeck(a[0], a[2], a[1], b[0], b[2], b[1], half, undefined, undefined, lap, lap).wood = wood; };
      deck(PLINTH.back, 0, DOCK, PLINTH.half, true); deck(DOCK, 0, PLINTH.front, ISLE, true);
      for (let k = 0; k < 3; k++) deck(PLINTH.back - 0.36 * k, -0.175 * (k + 1), PLINTH.back - 0.36 * (k + 1), 1.1, false, 0);
      for (let x = -4.5; x <= 4.5; x += 1.5) for (let z = PLINTH.back - 1.5; z <= PLINTH.front + 3; z += 1.5) { const p = f.at(x, 0, z); w.keepClear(p[0], p[2], 1.6); }
      for (const [x, z] of BENCHES[id]) { const p = f.at(x, 0.455, z); sites.rests.push({ x: p[0], y: p[1], z: p[2], yaw: f.yaw - Math.sign(x) * Math.PI / 2, pose: 'chair', text: '坐在长椅上等缆车', r: 0.85 }); }
      const lamp = (x: number, y: number, z: number, r: number) => { const p = f.at(x, y, z); landmarks.lamps.push({ x: p[0], y: p[1], z: p[2], r, color: WARM, floor: p[1] - y, halo: 0.8 }); };
      lamp(0, 2.34, PLINTH.front - 0.32, 6); for (const s of [-1, 1]) lamp(s * 1.1, 2.72, -6.84, 5.5); lamp(0, 2.72, -7.6, 5.5);
    }
    for (const t of TOWERS) { const [x, z] = beside(t.s); w.keepClear(x, z, 4.2); }
    for (const [s, off] of [[153, 10.3], [113, 11.9]]) for (const q of [-off, off]) { const [x, z] = beside(s, q); w.keepClear(x, z, 0.8); }      // two giants further off that lean in
    const before = world.opened;
    world.opened = (x, z, type, scale = 1) => (lane(x, z, 9) && !underCabins(type, x, z, w.terrainAt(x, z), scale)) || !!before?.(x, z, type, scale);       // the low blossoming trees of 凤凰花谷 stay where the cabins float over them
    // a lane through the trees, as wide as the cabins need it: where they pass far above the ground only the big trees beside it give way
    for (let s = 2; s < LENGTH - 2; s += 2) for (const off of [-APART, APART]) { const [x, z] = beside(s, off); if (ropeAt(s) - HANG - w.terrainAt(x, z) < 11) w.keepClear(x, z, 3.1); }
  }

  build(assets: GameAssets, dressing: Dressing): void {
    for (const id of ['top', 'low'] as const) {
      const f = STATIONS[id], o = { y: f.y, solid: 'mesh' as const, far: 700, tint: TINT[id] };
      dressing.place('cableHall', f.x, f.z, f.yaw, o);
      dressing.place(id === 'top' ? 'cableTop' : 'cableLow', f.x, f.z, f.yaw, { ...o, far: 90 });
      const next = `缆车 · 往${NAMES[id === 'top' ? 'low' : 'top']}`;
      for (const s of [-1, 1]) { const p = f.at(0, 3.62, -7.23 + s * 0.04); dressing.label(NAMES[id], p[0], p[1], p[2], f.yaw + (s < 0 ? Math.PI : 0), 2.5, 0.62, { color: '#fbf3df', sub: next }); }
    }
    for (const t of TOWERS) { const [x, z] = beside(t.s); dressing.place(`cableTower${t.id}`, x, z, DOWN, { y: t.y, solid: 'mesh', far: 700 }); }

    const kit = new TimberKit(assets), items: BatchItem[] = [], M = new THREE.Matrix4();
    const line = (off: number, drop: number, from: number, to: number) => { const n = Math.ceil((to - from) / 1.6), out: THREE.Vector3[] = []; for (let i = 0; i <= n; i++) { const s = from + (to - from) * i / n, [x, z] = beside(s, off); out.push(new THREE.Vector3(x, ropeAt(s) - drop, z)); } return out; };
    for (const side of [-1, 1]) for (let k = 0; k < 4; k++) {
      const a = -7.1 + (LENGTH + 14.2) * k / 4, b = -7.1 + (LENGTH + 14.2) * (k + 1) / 4;
      items.push({ geometry: strand(line(side * APART, 0, a, b), 0.036, 6, [0.42, 0.42, 0.41]), matrix: M, far: 1e6, shade: 0 });
      const from = Math.max(WHEEL.z, a), to = Math.min(LENGTH - WHEEL.z, b);
      items.push({ geometry: strand(line(side * WHEEL.r, 0.1, from, to), 0.016, 5, [0.3, 0.29, 0.27]), matrix: M, far: 150, shade: 0 });
    }
    for (const id of ['top', 'low'] as const) {      // round the wheels
      const f = STATIONS[id], pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 28; i++) { const a = Math.PI * i / 28; pts.push(new THREE.Vector3(...f.at(Math.cos(a) * WHEEL.r, WHEEL.y, WHEEL.z - Math.sin(a) * WHEEL.r))); }
      items.push({ geometry: strand(pts, 0.016, 5, [0.3, 0.29, 0.27]), matrix: M, far: 90, shade: 0 });
    }
    const m = new StaticBatch(items, kit.plain, false, ['position', 'normal', 'color']);
    m.customDepthMaterial = kit.depth.plain; m.castShadow = false; m.receiveShadow = true; m.name = 'cable-ropes';
    dressing.batch(m); this.meshes.push(m);
  }
}

/** Is this place less than `wide` metres beside the line, where crowns would reach the cabins? */
function lane(x: number, z: number, wide: number): boolean {
  const [ox, oz] = beside(0), [ex, ez] = beside(1), dx = x - ox, dz = z - oz, s = dx * (ex - ox) + dz * (ez - oz);
  return s > 1 && s < LENGTH - 1 && Math.abs(dz * (ex - ox) - dx * (ez - oz)) < wide;
}

/** A rope of steel through points. */
function strand(pts: THREE.Vector3[], r: number, sides: number, color: [number, number, number]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [], T = new THREE.Vector3(), S = new THREE.Vector3(), U = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  pts.forEach((p, i) => {
    T.subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize(); S.crossVectors(T, up).normalize(); U.crossVectors(S, T);
    for (let k = 0; k < sides; k++) {
      const a = 2 * Math.PI * k / sides, c = Math.cos(a), n = Math.sin(a), x = S.x * c + U.x * n, y = S.y * c + U.y * n, z = S.z * c + U.z * n;
      pos.push(p.x + x * r, p.y + y * r, p.z + z * r); nor.push(x, y, z); col.push(...color);
      if (i) { const q = i * sides, o = q - sides, l = (k + 1) % sides; idx.push(o + k, o + l, q + k, o + l, q + l, q + k); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}
