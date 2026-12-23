import type { Dressing } from '../Dressing';
import type { Landmarks } from '../Landmarks';
import { railAt } from '../rail/line';
import type { Sites } from '../Sites';
import type { World } from '../World';
import { CROSSING, DIG, HUT, out, PEN, SHORE, TABLE, TUB, WALK, YAW } from './plan';

/** What stands on 海龟沙滩: the boards and their gate, 守龟小屋, the hatchery and the tub, and the boards over the railway. What can be done there is in src/game/turtles. */
export class TurtleBeach {
  constructor(private world: World, sites: Sites, private landmarks: Landmarks) {
    const deck = (u0: number, w0: number, u1: number, w1: number, y0: number, y1: number, half: number, clear = 0.4) => {
      const [ax, az] = out(u0, w0), [bx, bz] = out(u1, w1);
      world.addDeck(ax, az, y0, bx, bz, y1, half, undefined, undefined, 0.02, 0.02).wood = true;
      const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.2);
      for (let i = 0; i <= n; i++) world.keepClear(ax + (bx - ax) * i / n, az + (bz - az) * i / n, half + clear);
    };
    const W = WALK, H = HUT, floor = H.ground + H.floor;
    deck(W.u, W.w0, W.u, W.w1, W.y, W.y, W.half);
    deck(W.u - W.half + 0.05, W.cross, W.hut, W.cross, W.y, W.y, W.arm); deck(W.u + W.half - 0.05, W.cross, W.pen, W.cross, W.y, W.y, W.arm);
    deck(H.u, H.w + H.back, H.u, H.w + H.front, floor, floor, H.half, 1.2);
    for (const k of [0, 1]) deck(H.u + H.half + 0.02 + 0.3 * k, H.w + H.step.w, H.u + H.half + 0.345 + 0.3 * k, H.w + H.step.w, H.ground + H.floor * (2 - k) / 3 + 0.02, H.ground + H.floor * (2 - k) / 3 + 0.02, H.step.half);
    // nothing grows in the hatchery, round the tub and where the turtles come up
    for (let u = PEN.u0; u <= PEN.u1; u += 2) for (let w = PEN.w0; w <= PEN.w1; w += 2) world.keepClear(...out(u, w), 2);
    world.keepClear(...out(TUB.u, TUB.w), 2.4); for (const [u, w] of [[-3, -11.4], [0, -11], [3.4, -11], [6, -11.6]]) world.keepClear(...out(u, w), 2.2); world.keepClear(...out(TABLE.u, TABLE.w), 1.2);
    for (let u = DIG.u0 - 2; u <= DIG.u1 + 2; u += 3) for (let w = -1; w <= SHORE + 2; w += 3) world.keepClear(...out(u, w), 2.4);

    const r = railAt(CROSSING.s), nx = -r.dz, nz = r.dx, C = CROSSING;
    world.addDeck(r.x - nx * C.reach, r.z - nz * C.reach, r.y - C.drop, r.x, r.z, r.y, C.half, undefined, undefined, 0.02, 0.02).wood = true;
    world.addDeck(r.x, r.z, r.y, r.x + nx * C.reach, r.z + nz * C.reach, r.y - C.drop, C.half, undefined, undefined, 0.02, 0.02).wood = true;

    for (const x of [-1.85, -0.75]) { const [sx, sz] = out(H.u + x, H.w + 1.8); sites.rests.push({ x: sx, y: floor + 0.442, z: sz, yaw: YAW, pose: 'chair', text: '坐下来看海', r: 0.85 }); }
  }

  build(dressing: Dressing): void {
    const W = WALK, H = HUT, at = (name: string, u: number, w: number, y: number, far: number) => { const [x, z] = out(u, w); dressing.place(name, x, z, YAW, { y, solid: 'mesh', far }); };
    at('turtleHut', H.u, H.w, H.ground, 420); at('turtlePen', (PEN.u0 + PEN.u1) / 2, (PEN.w0 + PEN.w1) / 2, PEN.y, 300);
    at('turtleWalk', W.u, (W.w0 + W.w1) / 2, W.y, 300);
    at('turtleTub', TUB.u, TUB.w, this.sand(TUB.u, TUB.w), 300);
    const r = railAt(CROSSING.s);
    dressing.place('turtleCrossing', r.x, r.z, Math.atan2(-r.dz, r.dx), { y: r.y, solid: 'mesh', far: 160 });
    const label = (text: string, u: number, w: number, y: number, turn: number, wide: number, high: number, o: Parameters<Dressing['label']>[7] = {}) => { const [x, z] = out(u, w); dressing.label(text, x, y, z, YAW + turn, wide, high, { color: '#fff6e0', ...o }); };
    for (const s of [-1, 1]) label('海龟沙滩', W.u, W.w0 + 0.3 + s * 0.026, W.y + 2.05, s < 0 ? Math.PI : 0, 1.22, 0.3);
    for (const s of [-1, 1]) label('小海龟孵化场', (PEN.u0 + PEN.u1) / 2 - 5.82 + s * 0.024, PEN.gate, PEN.y + 1.68, s * Math.PI / 2, 1.02, 0.28);
    label('轻一点，慢一点', W.u + 1.35, W.w1 + 0.75 - 0.041, W.y - 0.28 + 1.12, Math.PI, 1.1, 0.48, { sub: '天黑后，大海龟会上岸来下蛋' });
    // the cot in the hut is slept in like those of the tents (BED and FLOOR in play/Naps.ts)
    const [x, z] = out(H.u - 1.47, H.w - 0.45);
    this.landmarks.spots.tents = [...this.landmarks.spots.tents, { x, y: H.ground + H.floor - 0.16, z, yaw: YAW }];
  }

  private sand(u: number, w: number): number { return this.world.terrainAt(...out(u, w)); }
}
