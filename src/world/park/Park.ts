import type { GameAssets } from '../../core/Assets';
import type { Dressing } from '../Dressing';
import type { Landmarks } from '../Landmarks';
import type { Sites } from '../Sites';
import type { World } from '../World';
import { ARENA, CART, CAROUSEL, GATE, PADS, PLAZA, STALL, STATION, WHEEL, site } from './plan';
import { Structure } from './Structure';

const WARM: [number, number, number] = [0.85, 0.56, 0.3], ROSE: [number, number, number] = [0.8, 0.42, 0.34], COOL: [number, number, number] = [0.42, 0.62, 0.72];
/** The masts round the plaza stand between the ways that leave it. */
const mast = (k: number): number => (k + 0.5) * Math.PI / 4;
/** Benches: angle round the plaza, how far out. */
const BENCHES = [0.33, 1.95, 3.55, 4.08, 5.3].map((a) => ({ a, r: PLAZA.r + 0.35 }));
const POTS = [0.02, 0.62, 1.3, 2.25, 3.0, 3.8, 4.35, 5.05, 5.75], BINS = [1.7, 4.62];

/** What stands still in 鲸歌游乐园; everything that turns, drives or flies is in src/game/park. */
export class Park {
  readonly steel: Structure;

  constructor(private world: World, sites: Sites, landmarks: Landmarks) {
    this.steel = new Structure(world);
    for (const p of PADS) {
      if (p.r) { for (let r = 0; r <= p.r; r += 2.4) for (let k = 0; k < 6 + r * 2; k++) { const a = k / (6 + r * 2) * Math.PI * 2; world.keepClear(p.s.x + Math.cos(a) * r, p.s.z + Math.sin(a) * r, 2); } }
      else for (let x = p.x0!; x <= p.x1! + 0.1; x += 2) for (let z = p.z0!; z <= p.z1! + 0.1; z += 2) world.keepClear(...p.s.at(x, z), 1.8);
    }
    for (let x = -9; x <= 9; x += 3) for (let z = -1; z <= 6; z += 2.3) world.keepClear(...STATION.at(x, z), 2.2);
    for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2; world.keepClear(WHEEL.at(Math.cos(a) * 15, 0)[0], WHEEL.at(Math.cos(a) * 15, 0)[1], 3.4); }      // no crowns where the cabins pass
    for (const b of BENCHES) {
      const s = this.round(b.a, b.r);
      for (const d of [-0.42, 0.42]) { const [x, z] = s.at(d, 0.02); sites.rests.push({ x, y: PLAZA.y + 0.46, z, yaw: s.yaw, pose: 'chair', text: '坐下歇一会儿', r: 0.8 }); }
    }
    const lamp = (x: number, y: number, z: number, r: number, floor: number, color = WARM, halo = 0.7) => landmarks.lamps.push({ x, y, z, r, color, floor, halo });
    for (let k = 0; k < 8; k++) { const a = mast(k); lamp(PLAZA.x + Math.cos(a) * PLAZA.masts, PLAZA.y + 2.6, PLAZA.z + Math.sin(a) * PLAZA.masts, 8.5, PLAZA.y); }
    for (const x of [-2.2, 2.2]) { const [a, b] = GATE.at(x, 0); lamp(a, GATE.y + 4.4, b, 8, GATE.y, ROSE); }
    for (const x of [-5.6, 0, 5.6]) { const [a, b] = ARENA.at(x, 0); lamp(a, ARENA.y + 3.7, b, 8.5, ARENA.y, x ? WARM : COOL, 0.5); }
    for (const x of [-6, 0, 6]) { const [a, b] = STATION.at(x, 2.6); lamp(a, STATION.y + 4, b, 7.5, STATION.y + 0.4, COOL, 0.5); }
    for (const x of [-4.4, 4.4]) { const [a, b] = WHEEL.at(x, 3); lamp(a, WHEEL.y + 3, b, 7.5, WHEEL.y + 0.3); }
    for (let k = 0; k < 4; k++) { const a = (k + 0.5) * Math.PI / 2; lamp(CAROUSEL.x + Math.cos(a) * 4, CAROUSEL.y + 4.2, CAROUSEL.z + Math.sin(a) * 4, 7, CAROUSEL.y, ROSE, 0); }
    lamp(...((): [number, number, number] => { const [a, b] = STALL.at(0, 1.1); return [a, STALL.y + 2.3, b]; })(), 5, STALL.y, ROSE, 0.4);
  }

  /** A place on the edge of the plaza that looks to its middle. */
  private round(a: number, r: number) { return site(PLAZA.x + Math.cos(a) * r, PLAZA.y, PLAZA.z + Math.sin(a) * r, Math.atan2(-Math.cos(a), -Math.sin(a))); }

  build(assets: GameAssets, dressing: Dressing): void {
    const put = (name: string, s: { x: number; y: number; z: number; yaw: number }, far: number, solid: 'mesh' | 'post' | 'tall' | 'low' | undefined = 'mesh', tint?: number) => dressing.place(name, s.x, s.z, s.yaw, { y: s.y, solid, far, tint });
    put('parkGate', GATE, 420); put('parkPlaza', PLAZA, 260, undefined); put('carouselBase', { ...CAROUSEL, yaw: 0 }, 260);
    put('wheelStand', WHEEL, 900); put('arenaHall', ARENA, 520); put('coasterHall', STATION, 520); put('parkStall', STALL, 220); put('parkCart', CART, 160);
    for (let k = 0; k < 8; k++) {
      const s = this.round(mast(k), PLAZA.masts); put('parkMast', s, 260, 'post');
      const a = mast(k), b = mast(k + 1), x = PLAZA.x + (Math.cos(a) + Math.cos(b)) / 2 * PLAZA.masts, z = PLAZA.z + (Math.sin(a) + Math.sin(b)) / 2 * PLAZA.masts;
      put('parkGarland', { x, y: PLAZA.y + 4.3, z, yaw: Math.atan2(Math.cos((a + b) / 2), Math.sin((a + b) / 2)) }, 200, undefined);
    }
    for (const b of BENCHES) put('parkBench', this.round(b.a, b.r + 0.15), 130, 'mesh');
    for (const a of POTS) put('parkPot', this.round(a, PLAZA.r - 0.05), 150, 'tall');
    for (const a of BINS) put('parkBin', this.round(a, PLAZA.r + 0.3), 120, 'tall');
    // a fence where the rails run low over the sand, on the side of the park
    const fence = (pts: [number, number][]) => { for (let i = 0; i + 1 < pts.length; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l / 2)); for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t; dressing.place('parkRail', x, z, Math.atan2(-(bz - az), bx - ax), { y: Math.max(0.1, this.world.terrainAt(x, z)) - 0.02, solid: 'mesh', far: 150, scale: 1 }); } } };
    fence([[-251.4, 268.6], [-258, 270], [-264.5, 275], [-267.4, 281]]); fence([[-231.8, 268.4], [-222, 268], [-211.5, 270], [-206, 276], [-205, 281]]);
    const flags = [0xe2583f, 0x1f9296, 0xffc93c, 0x2f7fa6];
    [GATE.at(-6.4, 1.2), GATE.at(6.4, 1.2), ARENA.at(-11.2, 7.6), ARENA.at(11.2, 7.6), WHEEL.at(-7.4, 7.2), WHEEL.at(7.4, 7.2)].forEach(([x, z], i) => dressing.place('parkPole', x, z, 0.6, { solid: 'post', far: 320, tint: flags[i % 4] }));
    const sign = (text: string, s: typeof GATE, x: number, y: number, z: number, w: number, h: number, turn = 0, sub?: string) => { const [a, b] = s.at(x, z); dressing.label(text, a, s.y + y, b, s.yaw + turn, w, h, { color: '#fff3d6', sub, lit: 0.55 }); };
    for (const k of [1, -1]) sign('鲸歌游乐园', GATE, 0, 5.16, 0.165 * k, 4.2, 0.92, k > 0 ? 0 : Math.PI);
    sign('碰 碰 海', ARENA, 0, 4.93, ARENA.d + 1.22, 2.9, 0.72);
    sign('飞 鱼 号', STATION, 0, 5.32, 0.92 + 1.2 + 0.075, 4.2, 0.95);
    this.steel.build(assets, dressing);
  }
}
