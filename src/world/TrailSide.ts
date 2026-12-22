import type { PlaceOptions } from './Dressing';
import { Carving, type CarvedText } from './Carving';
import type { RoutePlan, Station } from './routePlan';
import type { World } from './World';
import type { LampSpot } from './LampGlow';

/** A place to stand something beside the path: level with the path, on a stone footing where the ground falls away. */
export interface Stand { x: number; y: number; z: number; /** facing the path */ yaw: number }
/** A squared footing of stone from the ground up to `y`. */
export interface Pier { x: number; z: number; y: number; low: number; yaw: number; half: number }
interface Item { asset: string; x: number; z: number; yaw: number; o: PlaceOptions }

/** What is written on the boulders: from where to where along the way (metres), and the shape that fits the words. */
const WORDS: [number, number, 'A' | 'B', CarvedText][] = [
  [62, 112, 'A', '听涛'], [165, 225, 'B', '幽径'], [270, 306, 'A', '登高望远'], [345, 392, 'B', '慢行'], [460, 508, 'A', '拾级而上'],
  [596, 650, 'B', '观海'], [745, 830, 'A', '云深处'], [880, 940, 'A', '天高海阔'],
];
/** The gate: half the distance between its pillars, and how high and how far out its writing goes (see `gate` in scenery_trail.py). */
const GATE = { pillar: 1.76, plaque: [3.36, 0.13], couplet: [1.98, 0.207] } as const;

/**
 * Everything that stands along the stone path: the gate at the trailhead, distance stones, benches, boulders with a
 * few carved words. Worked out from the terrain before the plants, so that they keep off; handed to Dressing in `build`.
 */
export class TrailSide {
  readonly items: Item[] = [];
  readonly piers: Pier[] = [];
  readonly seats: { x: number; y: number; z: number; yaw: number }[] = [];
  readonly lamps: LampSpot[] = [];
  readonly carving = new Carving();
  private used: { x: number; z: number; r: number }[] = [];

  constructor(private world: World, private plan: RoutePlan) {
    this.gate();
    this.words();
    this.miles();
    this.benches();
    this.promises();
  }

  private put(asset: string, x: number, z: number, yaw: number, o: PlaceOptions, clear: number): void {
    this.items.push({ asset, x, z, yaw, o });
    this.used.push({ x, z, r: clear });
    this.world.keepClear(x, z, clear);
  }

  /** Is nothing of the trail's own within `r` metres? */
  free(x: number, z: number, r: number): boolean { return this.used.every((u) => Math.hypot(u.x - x, u.z - z) > r + u.r); }
  /** Keep this spot from everything that asks later. */
  take(x: number, z: number, r: number): void { this.used.push({ x, z, r }); }

  /**
   * A spot beside station `i` on side `sd` (1 = right), `off` metres beyond the kerb, for something that needs `r`
   * metres of ground around it. Null where the slope leaves no room or something stands there. `pier`: a stone footing
   * may carry it where the ground lies lower than the path. `S`: another path than the trail.
   */
  stand(i: number, sd: number, off: number, r: number, pier = true, S = this.plan.stations): Stand | null {
    const s = S[i], w = this.world;
    if (!s?.half) return null;
    const l = (s.half + off) * sd, x = s.x - s.dz * l, z = s.z + s.dx * l;
    let hi = -Infinity, lo = Infinity;
    for (const [a, b] of [[0, 0], [r, r], [-r, r], [r, -r], [-r, -r]]) { const h = w.terrainAt(x + a, z + b); hi = Math.max(hi, h); lo = Math.min(lo, h); }
    if (hi > s.y + 0.5 || lo < s.y - (pier ? 2.2 : 0.4) || !this.free(x, z, r)) return null;
    for (let k = 0; k < S.length; k++) if (Math.abs(k - i) > 3 && S[k].half && Math.hypot(S[k].x - x, S[k].z - z) < S[k].half + r + 0.1) return null;      // the way comes back past here
    const yaw = Math.atan2(s.x - x, s.z - z), low = pier && lo < s.y - 0.12;
    const y = low ? s.y + 0.03 : pier ? hi - 0.02 : (hi + lo) / 2;
    if (low) this.piers.push({ x, z, y, low: lo - 0.6, yaw, half: r + 0.02 });
    return { x, y, z, yaw };
  }

  // ------------------------------------------------------------------ the gate at the trailhead
  private gate(): void {
    const s = this.plan.stations[this.plan.gate], yaw = Math.atan2(s.dx, s.dz), rx = -s.dz, rz = s.dx;
    this.put('trailGate', s.x, s.z, yaw, { y: s.y - 0.02, solid: 'mesh', far: 460 }, 3);
    // two lanterns on the edge of the forecourt, and the light they throw up at the name
    const f = this.plan.stations[this.plan.gate - 3];
    for (const k of [-1, 1]) {
      const l = (f.half - 0.48) * k, x = f.x - f.dz * l, z = f.z + f.dx * l;
      this.lantern(x, f.y, z, yaw);
    }
    for (const k of [-1, 1]) this.lamps.push({ x: s.x + s.dx * k * 1.5, y: s.y + 2.6, z: s.z + s.dz * k * 1.5, r: 3.6, color: [0.8, 0.56, 0.36], halo: 0, floor: s.y });
    const c = this.carving, [py, pz] = GATE.plaque, [cy, cz] = GATE.couplet;
    // both faces: from below the name of the peak, from above a word for the way home
    for (const [k, name, right, left] of [[-1, '匾 望海峰', '一径石阶通碧落', '四围海色入青山'], [1, '匾 月牙湾', '归路松风随步远', '满湾渔火照人还']] as const) {
      const face = yaw + (k < 0 ? Math.PI : 0), at = (side: number, out: number) => ({ x: s.x + rx * side + s.dx * k * out, z: s.z + rz * side + s.dz * k * out });
      c.add({ text: name, ...at(0, pz), y: s.y - 0.02 + py, yaw: face });
      // the first line belongs on the right of whoever reads it
      for (const [text, side] of [[right, -k * GATE.pillar], [left, k * GATE.pillar]] as const) c.add({ text, ...at(side, cz), y: s.y - 0.02 + cy, yaw: face });
    }
  }

  // ------------------------------------------------------------------ boulders with carved words
  private words(): void { for (const [from, to, shape, text] of WORDS) this.boulder(this.plan.stations, from, to, shape, text); }

  /** A boulder with `text` carved in it, at the best place beside the path `S` between `from` and `to` metres. */
  boulder(S: Station[], from: number, to: number, shape: 'A' | 'B', text: CarvedText): void {
    const w = this.world, wide = shape === 'A' ? 1.15 : 0.75;
    let best: { x: number; y: number; z: number; yaw: number } | null = null, cost = Infinity;
    for (let i = 0; i < S.length; i++) {
      const s = S[i];
      if (s.dist < from || s.dist > to || !s.half) continue;
      for (const sd of [1, -1]) for (const off of [wide + 0.35, wide + 1]) {
        const l = (s.half + off) * sd, x = s.x - s.dz * l, z = s.z + s.dx * l;
        if (!this.free(x, z, wide)) continue;
        let hi = -Infinity, lo = Infinity;
        for (let a = 0; a < 8; a++) { const h = w.terrainAt(x + Math.cos(a * 0.785) * wide * 0.8, z + Math.sin(a * 0.785) * wide * 0.8); hi = Math.max(hi, h); lo = Math.min(lo, h); }
        if (S.some((o, k) => Math.abs(k - i) > 4 && Math.hypot(o.x - x, o.z - z) < (o.half || 0.9) + wide)) continue;
        // turned to the path, and a little towards whoever comes up
        const tx = s.dz * sd * 0.8 - s.dx * 0.5, tz = -s.dx * sd * 0.8 - s.dz * 0.5;
        const c = (hi - lo) + Math.max(0, s.y - 0.9 - lo) * 3 + Math.max(0, lo - s.y - 0.7) * 2 + off * 0.1;
        if (c < cost) { cost = c; best = { x, z, y: lo * 0.6 + hi * 0.4 - 0.14, yaw: Math.atan2(tx, tz) }; }
      }
    }
    if (!best || cost > 1.6) { if (import.meta.env.DEV) console.info('[trail] no place for', text, cost.toFixed(2)); return; }
    this.rock(shape, text, best.x, best.y, best.z, best.yaw);
  }

  /** The boulder itself, standing at `y`, its writing towards `yaw`. */
  rock(shape: 'A' | 'B', text: CarvedText, x: number, y: number, z: number, yaw: number): void {
    const wide = shape === 'A' ? 1.15 : 0.75;
    this.put(shape === 'A' ? 'wordRockA' : 'wordRockB', x, z, yaw, { y, solid: 'low', far: 260 }, wide + 0.2);
    this.carving.add({ text, on: shape === 'A' ? 'wordRockA' : 'wordRockB', x, y, z, yaw, side: shape === 'A' ? 0.08 : 0.02, up: shape === 'A' ? 0.76 : 1.02 });
    // the ground before the writing stays open
    this.world.keepClear(x + Math.sin(yaw) * 1.4, z + Math.cos(yaw) * 1.4, 1.2);
  }

  // ------------------------------------------------------------------ distance stones, one every hundred metres
  private miles(): void {
    const S = this.plan.stations, L = this.plan.length;
    for (let left = Math.floor((L - 60) / 100) * 100; left >= 100; left -= 100) {
      let i = 0;
      while (i < S.length - 1 && L - S[i].dist > left) i++;
      let at: Stand | null = null;
      for (let k = 0; k < 30 && !at; k++) {
        const j = i + (k >> 1) * (k & 1 ? 1 : -1);
        if (j < 8 || j >= S.length - 2 || Math.abs(j - this.plan.gate) < 6) continue;
        at = this.stand(j, 1, 0.36, 0.33) ?? this.stand(j, -1, 0.36, 0.33);
        if (at) i = j;
      }
      if (!at) continue;
      // turned towards whoever comes up the path
      const s = S[i], tx = Math.sin(at.yaw) * 0.55 - s.dx * 0.85, tz = Math.cos(at.yaw) * 0.55 - s.dz * 0.85, yaw = Math.atan2(tx, tz);
      this.put('mileStone', at.x, at.z, yaw, { y: at.y, solid: 'low', far: 150 }, 0.45);
      this.carving.add({ text: `里程 ${left}` as CarvedText, x: at.x + Math.sin(yaw) * 0.068, y: at.y + 0.55, z: at.z + Math.cos(yaw) * 0.068, yaw });
    }
  }

  // ------------------------------------------------------------------ three small stones that keep one's spirits up
  private promises(): void {
    const S = this.plan.stations, L = this.plan.length, size = 0.44;
    for (const [text, dist, reach, back] of [['快到了', 232, 30, null], ['真的快到了', 712, 40, null], ['这次没骗你', L - 5, 34, '辛苦啦']] as const) {
      let at: Stand | null = null, i = 0;
      // the nearest free place, one side after the other
      for (const k of S.map((_, n) => n).slice(4, -1).filter((n) => Math.abs(S[n].dist - dist) < reach).sort((p, q) => Math.abs(S[p].dist - dist) - Math.abs(S[q].dist - dist))) {
        at = this.stand(k, 1, 0.5, 0.42) ?? this.stand(k, -1, 0.5, 0.42);
        if (at) { i = k; break; }
      }
      if (!at) { if (import.meta.env.DEV) console.info('[trail] no place for', text); continue; }
      const { x, z, yaw: side } = at, y = at.y - 0.05, d = S[i];
      const yaw = Math.atan2(Math.sin(side) * 0.6 - d.dx * 0.8, Math.cos(side) * 0.6 - d.dz * 0.8), where = { on: 'wordRockA', x, y, z, scale: size };
      this.put('wordRockA', x, z, yaw, { y, solid: 'low', far: 130, scale: size }, 0.6);
      this.carving.add({ text, ...where, yaw, side: -0.035, up: 0.34 });
      if (back) this.carving.add({ text: back, ...where, yaw: yaw + Math.PI, back: true, up: 0.38 });
    }
  }

  // ------------------------------------------------------------------ benches on level stretches
  private benches(): void {
    const S = this.plan.stations, w = this.world;
    let last = 60;
    for (let i = 20; i < S.length - 30; i++) {
      const s = S[i];
      if (!s.half || s.dist - last < 85 || Math.abs(S[i + 1].y - S[i - 1].y) > 0.24 || Math.abs(i - this.plan.gate) < 11) continue;
      let best: Stand | null = null, view = -Infinity;
      for (const sd of [1, -1]) {
        const at = this.stand(i, sd, 0.62, 0.42, false);
        if (!at) continue;
        const e = [-0.8, 0.8].map((k) => w.terrainAt(at.x + s.dx * k, at.z + s.dz * k));
        if (Math.abs(e[0] - at.y) > 0.14 || Math.abs(e[1] - at.y) > 0.14 || ![-1, 1].every((k) => this.free(at.x + s.dx * k * 0.7, at.z + s.dz * k * 0.7, 0.4))) continue;
        // the open side is where one looks: the bench stands with its back to the hill
        const v = w.terrainAt(at.x, at.z) - w.terrainAt(s.x + s.dz * 8 * sd, s.z - s.dx * 8 * sd);
        if (v > view) { view = v; best = at; }
      }
      if (!best) continue;
      const y = Math.max(best.y, w.terrainAt(best.x, best.z)) - 0.02;
      this.bench(best.x, y, best.z, best.yaw);
      last = s.dist;
    }
  }

  /** A stone bench for two at the height `y`, looking along `yaw`. */
  bench(x: number, y: number, z: number, yaw: number): void {
    this.put('stoneBench', x, z, yaw, { y, solid: 'low', far: 170 }, 1);
    for (const k of [-0.4, 0.4]) this.seats.push({ x: x + Math.cos(yaw) * k, y: y + 0.46, z: z - Math.sin(yaw) * k, yaw });
  }

  /** A stone lantern standing at `y`, lit at night. */
  lantern(x: number, y: number, z: number, yaw: number): void {
    this.put('stoneLantern', x, z, yaw, { y, solid: 'tall', far: 240 }, 0.4);
    this.lamps.push({ x, y: y + 1.0, z, r: 5.5, color: [0.85, 0.5, 0.28], halo: 0.6, floor: y });
  }
}
