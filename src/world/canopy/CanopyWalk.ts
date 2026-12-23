import type { Dressing } from '../Dressing';
import type { Landmarks } from '../Landmarks';
import type { Sites } from '../Sites';
import type { World } from '../World';
import { HOUSE, LIFT, LOOKOUT, NET, spans, TREES } from './plan';

const WARM: [number, number, number] = [0.8, 0.5, 0.26];
/** The giants of the forest reach higher than the look-out: none stand between it and the sea in the south, or the garden and the mountain in the west. */
const inView = (x: number, z: number): boolean => { const dx = x - LOOKOUT.x, dz = z - LOOKOUT.z, d = Math.hypot(dx, dz), a = Math.atan2(dz, dx) * 180 / Math.PI; return d < 20 || (a > 5 && a < 130 && d < 95) || (Math.abs(a) > 160 && d < 60); };

/** What stands along 树冠栈道: the three trees with their decks, the floors of the bridges and the net, lamps and seats. The bridges are drawn by play/Zipline.ts, the lift and the orchids are in src/game/canopy. */
export class CanopyWalk {
  constructor(private world: World, sites: Sites, landmarks: Landmarks) {
    const w = world, y0 = w.terrainAt(HOUSE.foot[0], HOUSE.foot[1]) + HOUSE.h;
    for (const s of spans(y0)) {
      w.addDeck(s.ax, s.az, s.ay, s.bx, s.bz, s.by, 0.5, (t) => -s.sag * 4 * t * (1 - t));
      landmarks.spots.walks.push(s);
    }
    // tall trees keep away from the bridges and the crowns; what is low may grow under them
    const before = w.opened, ways = spans(y0);
    w.opened = (x, z, kind) => TREES.some((t) => Math.hypot(x - t.x, z - t.z) < 6.8) || Math.hypot(x - LIFT.x, z - LIFT.z) < 5.5 || ways.some((s) => {
      const dx = s.bx - s.ax, dz = s.bz - s.az, k = Math.min(1, Math.max(0, ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz)));
      return Math.hypot(s.ax + dx * k - x, s.az + dz * k - z) < 4.4;
    }) || (kind === 'treeC' && inView(x, z)) || !!before?.(x, z, kind);
    for (const t of TREES) w.keepClear(t.x, t.z, 2.3);
    w.keepClear(LIFT.x, LIFT.z, 1.7);
    // on the map the bridges are a path like any other (the signposts, which are up already, lead along the ground)
    w.meta.paths.push({ id: 'canopy', pts: [[HOUSE.x, y0, HOUSE.z], ...TREES.map((t): [number, number, number] => [t.x, t.y, t.z])] });
    const lamp = (x: number, y: number, z: number, floor: number, r = 5) => landmarks.lamps.push({ x, y, z, r, color: WARM, floor, halo: 0.8 });
    const [a, b, c] = TREES, L = LOOKOUT, by = (t: { x: number; z: number }, deg: number, r: number): [number, number] => [t.x + Math.cos(deg * Math.PI / 180) * r, t.z + Math.sin(deg * Math.PI / 180) * r];
    { const [x, z] = by(a, 20, 1.34); lamp(x, a.y + 2.15, z, a.y); }
    { const [x, z] = by(b, 200, 1.51); lamp(x, b.y + 2.15, z, b.y); }
    lamp(c.x - 2.25, c.y + 2.45, c.z - 0.72, c.y);
    { const [x, z] = by(L, -104, 1.87); lamp(x, L.y + 2.02, z, L.y); }
    // the bench on the look-out, and the net
    for (const deg of [-68, -40]) { const [x, z] = by(L, deg, 2.1), q = deg * Math.PI / 180; sites.rests.push({ x, y: L.y + 0.455, z, yaw: Math.atan2(-Math.cos(q), -Math.sin(q)), pose: 'chair', text: '坐到树顶的长凳上', r: 0.8 }); }
    const ux = Math.cos(NET.a), uz = Math.sin(NET.a), rim = b.R - 0.09;
    w.addDeck(b.x + ux * rim, b.z + uz * rim, b.y, b.x + ux * (rim + NET.out), b.z + uz * (rim + NET.out), b.y, NET.half - 0.12, (t) => -0.03 - 0.26 * (4 * t * (1 - t)) ** 0.7);
    landmarks.seats.push({ x: b.x + ux * (rim + 1.2), y: b.y - 0.24, z: b.z + uz * (rim + 1.2), yaw: Math.atan2(ux, uz), text: '躺到绳网上', lie: true });
  }

  build(dressing: Dressing): void {
    for (const t of TREES) if (dressing.has(t.model)) dressing.place(t.model, t.x, t.z, 0, { y: t.y - t.h, far: 520, solid: 'mesh' });
    if (dressing.has('canopyThird')) for (const s of [-1, 1]) dressing.label('树冠栈道', LIFT.x + 0.7 + s * 0.022, LIFT.high + 2.55, LIFT.z, s * Math.PI / 2, 0.9, 0.24, { color: '#fff6e0' });
  }
}
