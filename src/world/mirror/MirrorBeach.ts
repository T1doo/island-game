import type { Dressing } from '../Dressing';
import type { Landmarks } from '../Landmarks';
import type { LampSpot } from '../LampGlow';
import type { Sites } from '../Sites';
import type { World } from '../World';
import { ARM, BENCH, CLOCK, FLOOR, HUT, LEVEL, out, PIER, RACK, STOVE, SWING, VIEW, WALK, YAW } from './plan';

const LAMP: LampSpot['color'] = [1, 0.7, 0.38];

/** What stands on 镜海滩: the arch of ribs and the boards out over the flat, the tide clock, 赶海小棚, the swing in the water and the old pier. What can be done there is in src/game/mirror. */
export class MirrorBeach {
  constructor(private world: World, sites: Sites, private landmarks: Landmarks) {
    const deck = (u0: number, w0: number, u1: number, w1: number, y0: number, y1: number, half: number, clear = 0.4) => {
      const [ax, az] = out(u0, w0), [bx, bz] = out(u1, w1);
      world.addDeck(ax, az, y0, bx, bz, y1, half, undefined, undefined, 0.02, 0.02).wood = true;
      const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.2);
      for (let i = 0; i <= n; i++) world.keepClear(ax + (bx - ax) * i / n, az + (bz - az) * i / n, half + clear);
    };
    const W = WALK, H = HUT, E = W.stage + W.deep;
    deck(0, W.w0, 0, W.wa, W.y0, W.y0, W.half); deck(0, W.wa, 0, W.wb, W.y0, W.y1, W.half); deck(0, W.wb, 0, W.wc, W.y1, W.y1, W.half);
    deck(0, W.wc, 0, W.wd, W.y1, W.y1, W.stage);
    deck(-E, W.wd + W.deep / 2, E, W.wd + W.deep / 2, W.step, W.step, W.deep / 2); for (const s of [-1, 1]) deck(s * (W.stage + W.deep / 2), W.wc + 0.6, s * (W.stage + W.deep / 2), W.wd, W.step, W.step, W.deep / 2);
    deck(ARM.u0 - 0.05, ARM.w, ARM.u1, ARM.w, W.y0, W.y0, ARM.half);
    deck(H.u, H.w - H.hz, H.u, H.w + H.hz, FLOOR, FLOOR, H.hx, 1.4);
    deck(H.u, H.w + H.hz + 0.02, H.u, H.w + H.hz + 0.38, H.ground + 0.19, H.ground + 0.19, 1.1);
    // a gap in the palms: the view from the hut and from the end of the path to the sea
    for (let u = -8; u <= 15; u += 2.5) for (let w = -4; w <= 8; w += 2.5) world.keepClear(...out(u, w), 2.6);
    for (const x of BENCH.x) { const [sx, sz] = out(H.u + x, H.w + BENCH.z); sites.rests.push({ x: sx, y: FLOOR + BENCH.y, z: sz, yaw: YAW, pose: 'chair', text: '在桌边坐下', r: 0.7 }); }
    for (const u of [-0.55, 0.55]) { const [sx, sz] = out(u, VIEW.w); sites.rests.push({ x: sx, y: VIEW.y, z: sz, yaw: YAW, pose: 'chair', text: '坐下来看海', r: 0.8 }); }
  }

  build(dressing: Dressing): void {
    const { landmarks } = this, H = HUT, C = CLOCK;
    const at = (name: string, u: number, w: number, y: number, far: number, yaw = YAW) => { const [x, z] = out(u, w); dressing.place(name, x, z, yaw, { y, solid: 'mesh', far }); };
    at('mirrorWalk', 0, 0, 0, 420); at('clamHut', H.u, H.w, H.ground, 420);
    const clock = this.sand(C.u, C.w);
    at('tideClock', C.u, C.w, clock, 260); at('oldPier', PIER.u, PIER.w, LEVEL.sand, 420);
    const [sx, sz] = out(SWING.u, SWING.w);
    dressing.place('swingFrame', sx, sz, YAW, { y: this.sand(SWING.u, SWING.w) - 0.02, solid: 'mesh', far: 420 });
    landmarks.spots.swings.push({ x: sx, z: sz, yaw: YAW });

    const label = (text: string, u: number, w: number, y: number, turn: number, wide: number, high: number, o: Parameters<Dressing['label']>[7] = {}) => { const [x, z] = out(u, w); dressing.label(text, x, y, z, YAW + turn, wide, high, { color: '#fff6e0', ...o }); };
    for (const s of [-1, 1]) {
      label('镜海滩', 0, WALK.w0 + 0.47 + s * 0.026, 3.36, s < 0 ? Math.PI : 0, 1.34, 0.36);
      label('潮汐钟', C.u, C.w + s * 0.118, clock + 1.36, s < 0 ? Math.PI : 0, 0.86, 0.26, { sub: '指针走到沙子上，就退潮了' });
      for (const [text, y] of [['满潮', 0.17], ['退潮', -0.2]] as const) label(text, C.u, C.w + s * (C.face + 0.004), clock + C.y + y, s < 0 ? Math.PI : 0, 0.3, 0.12, { color: y > 0 ? '#f2f8f8' : '#6a4a22' });
    }
    label('盐', H.u + RACK.x, H.w - 0.75 + 0.147, FLOOR + 0.17, 0, 0.09, 0.07, { color: '#5a3a22' });

    for (const s of [-1, 1]) { const [x, z] = out(s * (WALK.stage - 0.6), WALK.wc + 0.16); landmarks.lamps.push({ x, y: WALK.y1 + 1.66, z, r: 5.2, color: LAMP, floor: WALK.y1, halo: 0.85 }); }
    const [lx, lz] = out(H.u + STOVE.x, H.w + STOVE.z + 0.4); landmarks.lamps.push({ x: lx, y: FLOOR + 0.2, z: lz, r: 1.9, color: [1, 0.42, 0.16], floor: FLOOR, halo: 0.3 });
    const [gx, gz] = out(H.u, H.w + 0.62); landmarks.lamps.push({ x: gx, y: FLOOR + 2.3, z: gz, r: 5, color: LAMP, floor: FLOOR, halo: 0.6 });
  }

  private sand(u: number, w: number): number { return this.world.terrainAt(...out(u, w)); }
}
