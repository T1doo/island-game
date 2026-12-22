import type { Dressing, PlaceOptions } from './Dressing';
import type { LampSpot } from './LampGlow';
import type { World } from './World';

/** Somewhere to sit or lie. (x, y, z): the middle of the seat's surface, or where a lying body's middle goes. */
export interface RestSpot { x: number; y: number; z: number; yaw: number; pose: 'chair' | 'lie' | 'lounge' | 'sit'; text: string; r: number }
export interface Spot { x: number; y: number; z: number; yaw: number }
export interface ParasolSpot extends Spot { tint: number; open: boolean }
export interface CastleSpot extends Spot { pitch: number }
export interface SlackSpot { ax: number; az: number; bx: number; bz: number; y: number }
export interface TowerSpot extends Spot { deck: number }

/** Where the playthings of src/game/beach stand. */
export interface BeachSpots {
  rests: RestSpot[]; parasols: ParasolSpot[]; coolers: (Spot & { tint: number })[]; showers: Spot[]; trampolines: Spot[]; slacklines: SlackSpot[];
  rings: Spot[]; castles: CastleSpot[]; digs: Spot[]; kites: Spot[]; radios: Spot[]; floats: (Spot & { kind: string; tint: number })[]; tower: TowerSpot;
}

interface Queued { asset: string; x: number; z: number; yaw: number; o: PlaceOptions }

const CORAL = 0xe2604a, SKY = 0x4fa9bd, SUN = 0xf0bd45, LEAF = 0x6fa562, PINK = 0xef8fa0;
const LAMP: [number, number, number] = [1, 0.66, 0.34];

/**
 * Everything that is laid out on the sand of the beaches: loungers under parasols, daybeds, bean bags round a radio,
 * towels, picnic blankets, boats, the lifeguard tower, the surf hut and the playthings (whose moving parts are
 * drawn by src/game/beach). Built before the plants, so that these keep off it.
 */
export class Beaches {
  readonly spots: BeachSpots;
  readonly lamps: LampSpot[] = [];
  private items: Queued[] = [];
  private labels: { text: string; x: number; y: number; z: number; yaw: number; w: number; h: number; o: { color?: string; tilt?: number; sub?: string } }[] = [];

  constructor(private world: World) {
    this.spots = { rests: [], parasols: [], coolers: [], showers: [], trampolines: [], slacklines: [], rings: [], castles: [], digs: [], kites: [], radios: [], floats: [], tower: { x: -60, y: 0, z: 209, yaw: 0, deck: 0 } };
    this.crescentBay();
    this.surfBeach();
    this.quietShores();
    this.outerIsles();
  }

  // ------------------------------------------------------------------ building blocks
  private put(asset: string, x: number, z: number, yaw = 0, o: PlaceOptions = {}, clear = 1): void {
    this.items.push({ asset, x, z, yaw, o });
    if (clear > 0) this.world.keepClear(x, z, clear);
  }

  /** How far the ground tips forward along `yaw`, so that long low things lie on the slope of the beach. */
  private lean(x: number, z: number, yaw: number, d = 0.8): number {
    const w = this.world, sx = Math.sin(yaw) * d, sz = Math.cos(yaw) * d;
    return Math.atan2(w.terrainAt(x - sx, z - sz) - w.terrainAt(x + sx, z + sz), 2 * d);
  }

  /** A point given in the model's own axes: `lx` to its left hand, `lz` in front of it. */
  private at(x: number, z: number, yaw: number, lx: number, lz: number): [number, number] {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    return [x + c * lx + s * lz, z - s * lx + c * lz];
  }

  private rest(x: number, z: number, up: number, yaw: number, pose: RestSpot['pose'], text: string, r = 1.3): void {
    this.spots.rests.push({ x, y: this.world.terrainAt(x, z) + up, z, yaw, pose, text, r });
  }

  private parasol(x: number, z: number, tint: number, open = true): void {
    this.put('parasolPole', x, z, 0, { solid: 'post', far: 260 }, 1.6);
    this.spots.parasols.push({ x, y: this.world.terrainAt(x, z), z, yaw: 0.2, tint, open });
  }

  private lounger(x: number, z: number, yaw: number, tint: number): void {
    const pitch = this.lean(x, z, yaw);
    this.put('lounger', x, z, yaw, { pitch, tint, solid: 'low', far: 200 }, 1.4);
    this.rest(x, z, 0.02, yaw, 'lounge', '躺到躺椅上');
  }

  /** Two loungers with a parasol between their heads and a table between them. */
  private pair(x: number, z: number, yaw: number, tint: number, cooler = false): void {
    for (const s of [-1, 1]) { const [px, pz] = this.at(x, z, yaw, s * 1.02, 0); this.lounger(px, pz, yaw + s * 0.05, tint); }
    const [ux, uz] = this.at(x, z, yaw, 0, -0.75), [tx, tz] = this.at(x, z, yaw, 0, 0.3);
    this.parasol(ux, uz, tint);
    this.put('sideTable', tx, tz, yaw + 0.4, { solid: 'low', far: 90 }, 0);
    if (cooler) { const [cx, cz] = this.at(x, z, yaw, 1.95, -0.7); this.cooler(cx, cz, yaw - 0.25, tint === SKY ? CORAL : 0x3d8fd1); }
  }

  private cooler(x: number, z: number, yaw: number, tint: number): void {
    this.put('cooler', x, z, yaw, { solid: 'low', tint, far: 110 }, 0.7);
    this.spots.coolers.push({ x, y: this.world.terrainAt(x, z), z, yaw, tint });
  }

  private daybed(x: number, z: number, yaw: number, tint: number): void {
    this.put('daybed', x, z, yaw, { solid: 'low', kinds: ['solid', 'tri-wood'], tint, far: 320 }, 2.4);
    for (const s of [-0.5, 0.5]) { const [px, pz] = this.at(x, z, yaw, s, 0.12); this.rest(px, pz, 0.57 + this.world.terrainAt(x, z) - this.world.terrainAt(px, pz), yaw, 'lie', '躺到四柱床上', 2); }
  }

  private beanBag(x: number, z: number, yaw: number, tint: number): void {
    this.put('beanBag', x, z, yaw, { solid: 'low', tint, far: 130 }, 0.9);
    const [px, pz] = this.at(x, z, yaw, 0, -0.12);
    this.rest(px, pz, 0.33, yaw, 'chair', '窝进懒人沙发');
  }

  private towel(x: number, z: number, yaw: number, tint: number, kind = 'towel'): void {
    this.put(kind, x, z, yaw, { pitch: this.lean(x, z, yaw), tint, far: 120 }, 1.2);
    this.rest(x, z, 0.03, yaw, 'lie', '躺到沙滩巾上', 1.1);
  }

  private blanket(x: number, z: number, yaw: number, tint: number): void {
    this.put('picnicBlanket', x, z, yaw, { pitch: this.lean(x, z, yaw), tint, far: 150 }, 1.6);
    for (const [lx, lz, a] of [[0.75, -0.55, -0.9], [-0.8, 0.5, 2.1]]) { const [px, pz] = this.at(x, z, yaw, lx, lz); this.rest(px, pz, 0.13, yaw + a, 'sit', '坐下野餐', 1.1); }
  }

  private hammock(x: number, z: number, yaw: number, tint: number): void {
    this.put('hammock', x, z, yaw, { solid: 'mesh', tint, far: 220 }, 2.6);
    this.rest(x, z, 0.66, yaw + Math.PI / 2, 'lie', '躺到吊床上', 1.6);
  }

  private tiki(x: number, z: number, yaw: number): void {
    this.put('tikiParasol', x, z, yaw, { solid: 'mesh', far: 320 }, 2.6);
    for (let k = 0; k < 3; k++) {
      const a = k * Math.PI * 2 / 3 + 0.5, [px, pz] = this.at(x, z, yaw, Math.cos(a) * 1.08, Math.sin(a) * 1.08);
      this.rest(px, pz, 0.47 + this.world.terrainAt(x, z) - this.world.terrainAt(px, pz), Math.atan2(x - px, z - pz), 'chair', '在草伞下坐坐', 0.9);
    }
  }

  private log(x: number, z: number, yaw: number): void {
    this.put('driftLog', x, z, yaw, { solid: 'low', far: 200 }, 1.8);
    for (const s of [-0.6, 0.5]) { const [px, pz] = this.at(x, z, yaw, s, 0); this.rest(px, pz, 0.45 + this.world.terrainAt(x, z) - this.world.terrainAt(px, pz), yaw, 'chair', '坐在漂流木上', 1.1); }
  }

  private torch(x: number, z: number): void {
    this.put('tikiTorch', x, z, x * 1.7, { solid: 'post', far: 200 }, 0.6);
    this.lamps.push({ x, y: this.world.terrainAt(x, z) + 1.95, z, r: 4.5, color: LAMP, halo: 0.7 });
  }

  private shower(x: number, z: number, yaw: number): void {
    this.put('beachShower', x, z, yaw, { solid: 'low', far: 220 }, 1.6);
    this.spots.showers.push({ x, y: this.world.terrainAt(x, z), z, yaw });
  }

  private dig(x: number, z: number): void {
    this.spots.digs.push({ x, y: this.world.terrainAt(x, z), z, yaw: (x * 1.3 + z) % 6 });
    this.world.keepClear(x, z, 1.2);
  }

  private slackline(ax: number, az: number, bx: number, bz: number): void {
    const w = this.world, yaw = Math.atan2(-(bz - az), bx - ax), y = Math.max(w.terrainAt(ax, az), w.terrainAt(bx, bz));
    this.put('slackPost', ax, az, yaw, { y, solid: 'low', far: 160 }, 1.2);
    this.put('slackPost', bx, bz, yaw + Math.PI, { y, solid: 'low', far: 160 }, 1.2);
    for (let t = 0.2; t < 1; t += 0.2) w.keepClear(ax + (bx - ax) * t, az + (bz - az) * t, 1.4);
    this.spots.slacklines.push({ ax, az, bx, bz, y: y + 0.62 });
  }

  private kiteRack(x: number, z: number, yaw: number): void {
    this.put('kiteRack', x, z, yaw, { solid: 'post', tint: SKY, far: 240 }, 2);
    for (const s of [-1.2, 1.2]) { const [px, pz] = this.at(x, z, yaw, s, 0); this.world.addCollider(px, pz, 0.12); }
    this.spots.kites.push({ x, y: this.world.terrainAt(x, z), z, yaw });
  }

  private radio(x: number, z: number, yaw: number): void {
    this.put('crateStack', x, z, yaw, { solid: 'low', far: 160, scale: 0.62 }, 1);
    this.spots.radios.push({ x, y: this.world.terrainAt(x, z), z, yaw });
  }

  // ------------------------------------------------------------------ Crescent Bay
  private crescentBay(): void {
    const w = this.world;
    // the line of loungers on both sides of the starting point, all looking out to sea
    this.pair(-7.5, 207.6, 0.06, CORAL, true);
    this.pair(9, 207.4, -0.1, SKY, true);
    this.pair(-33.5, 207.4, 0.1, SKY, true);
    this.pair(-42, 206.8, 0.16, CORAL);
    this.daybed(-50.5, 204.6, 0.12, SKY);
    this.daybed(20.6, 208.6, -0.12, CORAL);
    // (the flower gate, the leaning palms and the flowers round the starting point are in Bay.ts)
    this.log(-27.2, 211.2, 0.35);
    // bean bags round the radio
    this.radio(26.8, 205.8, 0.3);
    this.beanBag(25.2, 206.8, 1.9, CORAL);
    this.beanBag(28.4, 207.1, -1.6, SKY);
    this.beanBag(26, 208.4, 2.8, SUN);
    this.torch(23.8, 204.6); this.torch(29.8, 204.8);
    this.tiki(32, 194, 0.6); this.tiki(38.5, 197.5, 2.2); this.tiki(31.5, 200.5, 4);
    // the lifeguard tower: stairs to the sea, one can walk in; its flag, pole and whistle belong to src/game/beach/Tower.ts
    {
      const x = -60, z = 209, y = Math.min(w.terrainAt(x + 1.2, z + 5.3) + 0.24, w.terrainAt(x - 1.8, z + 2.1), w.terrainAt(x + 1.8, z + 2.1));      // by its front feet and the foot of the stairs, so that nothing hangs over the sand
      this.put('lifeguard', x, z, 0, { y, solid: 'mesh', far: 420 }, 3.4);
      w.keepClear(x + 1.2, z + 4, 2);
      const deck = y + 2.4;
      this.spots.tower = { x, y, z, yaw: 0, deck };
      this.spots.rests.push(
        { x: x - 0.4, y: deck + 0.65, z: z + 1.7, yaw: 0, pose: 'chair', text: '坐上瞭望椅', r: 0.9 },
        { x: x + 0.3, y: deck + 0.49, z: z - 1.68, yaw: 0, pose: 'chair', text: '在屋里坐会儿', r: 0.9 }, { x: x + 0.95, y: deck + 0.49, z: z - 1.68, yaw: 0, pose: 'chair', text: '在屋里坐会儿', r: 0.9 });
      this.lamps.push({ x, y: deck + 2.1, z: z + 1.13, r: 5, color: LAMP, halo: 0.8 });
      this.cooler(x + 3.4, z - 1.2, -0.3, CORAL);
    }
    // showers by the changing huts and by the sports corner
    this.shower(-35.2, 193.2, 0.35);
    this.shower(72.6, 197.6, -0.5);
    // sports corner: volleyball, trampoline, slackline, ring toss
    this.put('volleyNet', 60, 205, 0, { solid: 'post', far: 320 }, 5.6);
    for (const s of [-1, 1]) { w.addCollider(60 + s * 4.6, 205, 0.15); for (const f of [-1, 1]) { w.keepClear(60 + s * 2.5, 205 + f * 4, 3.4); this.torch(60 + s * 5.6, 205 + f * 6.6); } }
    this.put('umpireChair', 53.2, 205, Math.PI / 2, { solid: 'low', tint: SKY, far: 240 }, 1.2);
    { const [px, pz] = this.at(53.2, 205, Math.PI / 2, 0, 0.02); this.rest(px, pz, 1.47, Math.PI / 2, 'chair', '坐上裁判椅', 1.2); }
    this.cooler(55.2, 198.3, 0.2, 0x3d8fd1);
    this.put('trampoline', 76.5, 206.5, 0, { y: this.level(76.5, 206.5, 1.9), solid: 'low', far: 260 }, 3);
    this.spots.trampolines.push({ x: 76.5, y: this.level(76.5, 206.5, 1.9), z: 206.5, yaw: 0 });
    this.slackline(69.5, 213.2, 79, 213.2);
    this.put('ringBoard', 45.5, 212.4, 0, { pitch: this.lean(45.5, 212.4, 0), solid: 'low', far: 160 }, 1);
    this.put('ringStand', 46.6, 208.4, 0, { solid: 'post', far: 120 }, 1);
    this.spots.rings.push({ x: 45.5, y: w.terrainAt(45.5, 212.4), z: 212.4, yaw: 0 });
    for (const [x, z, r] of [[56, 212, 4], [64, 197.5, 4], [70, 200, 5], [79, 199.5, 5], [84, 203, 4], [66, 211.5, 4], [50, 208.5, 4]]) w.keepClear(x, z, r);
    // kites fly from the open sand at the east end, among the boats
    this.kiteRack(88, 203.4, -0.15);
    this.put('canoe', 85.5, 219, 0.25, { solid: 'low', tint: 0xb8452f, far: 320 }, 3);
    this.put('kayak', 78.5, 218.4, 0.9, { solid: 'low', tint: SUN, far: 260 }, 2);
    this.put('kayak', 80.2, 220, 1.05, { solid: 'low', tint: CORAL, far: 260 }, 2);
    this.put('anchor', 91.5, 213.5, 2.1, { solid: 'low', far: 200 }, 1.4);
    this.put('kayak', -94, 217.2, -0.6, { solid: 'low', tint: 0x2f8fa3, far: 260 }, 2);
    // somewhere to build a castle, one that is finished, and crosses that mark where to dig
    this.castle(-31.5, 213.4);
    this.put('sandcastle', 26.2, 212.6, -0.2, { scale: 0.75, pitch: this.lean(26.2, 212.6, -0.2), far: 150 }, 1.2);
    this.put('sandcastle', -79, 212.2, 0.3, { scale: 0.6, pitch: this.lean(-79, 212.2, 0.3), far: 130 }, 1);
    for (const [x, z] of [[-88, 208.6], [-70.5, 213.6], [42.8, 208.4], [50.2, 215.4], [93, 207.5]]) this.dig(x, z);
    // towels, a picnic, things that float
    this.blanket(-71.5, 205.4, 0.25, CORAL);
    this.parasol(-73, 203.6, SUN);
    this.towel(-79.5, 206.6, 0.1, SKY); this.towel(-82.2, 207.2, 0.18, CORAL, 'towelB');
    this.towel(-46.6, 211.4, 0.2, SUN); this.towel(15.2, 211, -0.15, PINK, 'towelB'); this.towel(-13.2, 211.4, 0, SKY, 'towelB');
    this.towel(65.8, 214.6, -0.2, LEAF);
    this.put('towelBasket', -30.7, 205.4, 0.3, { solid: 'low', tint: CORAL, far: 90 }, 0.6);
    this.put('towelBasket', 13.2, 205.2, 0, { solid: 'low', tint: SKY, far: 90 }, 0.6);
    this.put('swimRing', -10.6, 212.6, 0.4, { pitch: this.lean(-10.6, 212.6, 0), far: 120 }, 0);
    this.put('airBed', -38.2, 211.2, 0.5, { pitch: this.lean(-38.2, 211.2, 0.5), tint: SUN, far: 130 }, 1);
    this.put('beachBall', 6, 212, 0, { far: 120 }, 0);
    this.put('surfboards', -53.6, 199.8, 0.2, { solid: 'post', far: 240 }, 1.4);
    this.torch(-26.6, 203.4); this.torch(-13.4, 203.4);
    // hammocks under the palms, the washing line, boards by the huts
    this.hammock(-78, 190, 0.3, SKY);
    this.hammock(44, 188.5, -0.2, CORAL);
    this.put('boardRack', -57.5, 190, 0.35, { solid: 'mesh', far: 260 }, 2.2);
    this.put('clothesline', -66, 182.5, 1.2, { solid: 'mesh', far: 220 }, 2.8);
    // the flamingo and the doughnut that bob in the shallows can be ridden
    this.spots.floats.push({ kind: 'flamingo', x: -13, y: 0, z: 237, yaw: 0.5, tint: 0xffffff }, { kind: 'flamingo', x: 6, y: 0, z: 237, yaw: -0.8, tint: 0xffffff });
  }

  /** Highest ground under a round thing. */
  private level(x: number, z: number, r: number): number {
    let y = this.world.terrainAt(x, z);
    for (let a = 0; a < 8; a++) y = Math.max(y, this.world.terrainAt(x + Math.cos(a * Math.PI / 4) * r, z + Math.sin(a * Math.PI / 4) * r));
    return y;
  }

  private castle(x: number, z: number): void {
    this.world.keepClear(x, z, 2);
    this.spots.castles.push({ x, y: this.world.terrainAt(x, z), z, yaw: 0.15, pitch: this.lean(x, z, 0.15, 1) });
  }

  // ------------------------------------------------------------------ the surf beach: the sea is to the east
  private surfBeach(): void {
    const E = Math.PI / 2, lm = this.world.meta.landmarks.surf, w = this.world;
    {
      const x = lm.x - 38.5, z = lm.z + 11, yaw = E - 0.1, y = this.level(x, z, 2.6);
      this.put('surfShack', x, z, yaw, { y, solid: 'mesh', far: 380 }, 4.6);
      const [px, pz] = this.at(x, z, yaw, 0, 3.075);
      this.labels.push({ text: '冲浪小屋', x: px, y: y + 2.72, z: pz, yaw, w: 2.1, h: 0.44, o: { color: '#ffe9b8' } });
      for (const [lx, lz, up] of [[0, 2.32, 2.4], [-0.2, 0.2, 2.6]]) { const [ax, az] = this.at(x, z, yaw, lx, lz); this.lamps.push({ x: ax, y: y + up, z: az, r: 5, color: LAMP, halo: 0.8 }); }
      const [sx, sz] = this.at(x, z, yaw, 1.2, 0.55);
      this.spots.rests.push({ x: sx, y: y + 0.32 + 0.54, z: sz, yaw, pose: 'chair', text: '坐在柜台后', r: 0.9 });
    }
    this.put('boardRack', lm.x - 33, lm.z + 18.6, 1.3, { solid: 'mesh', far: 260 }, 2.2);
    this.put('boardRack', lm.x - 34, lm.z + 2.4, 1.7, { solid: 'mesh', far: 260 }, 2.2);
    this.put('surfboards', 529.5, 93.5, E, { solid: 'post', far: 260 }, 1.4);
    this.put('surfboards', 534.5, 55.5, E - 0.3, { solid: 'post', far: 260 }, 1.4);
    this.put('tikiTotemA', lm.x - 30, lm.z + 9, 1.5, { solid: 'post', far: 280 }, 1);
    this.shower(515.5, 93.8, E);
    this.pair(533, 101.5, E + 0.05, SKY, true);
    this.pair(533.5, 109.5, E + 0.1, CORAL);
    this.pair(533.5, 46, E, SUN, true);
    this.pair(533.5, 37, E - 0.05, LEAF);
    this.daybed(525.5, 114.5, E + 0.1, SKY);
    this.daybed(526, 28.5, E - 0.1, CORAL);
    this.tiki(517, 105.5, 0.3); this.tiki(520, 46.5, 2);
    this.radio(520.6, 71.6, 1.4);
    this.beanBag(521.8, 73.2, 1.2, SUN); this.beanBag(522.2, 70.2, 1.9, PINK); this.beanBag(519.4, 73.6, 0.6, LEAF);
    this.log(536.2, 52, E); this.log(534.6, 118.5, E + 0.25);
    this.hammock(lm.x - 41, lm.z + 26, 0.9, SUN);
    this.kiteRack(531, 122.5, E);
    this.slackline(528, 13, 528, 22.5);
    this.castle(541.5, 41.5);
    this.put('sandcastle', 542, 103.5, E, { scale: 0.7, pitch: this.lean(542, 103.5, E), far: 140 }, 1);
    for (const [x, z] of [[537, 97.5], [530.5, 21], [539, 113.5], [524.5, 85.8]]) this.dig(x, z);
    this.towel(538.6, 34, E, CORAL); this.towel(537.6, 106, E, SUN, 'towelB'); this.towel(538.4, 49, E, SKY, 'towelB');
    this.put('swimRing', 540.5, 100, 0, { pitch: 0.04, far: 120 }, 0);
    this.put('airBed', 540.4, 45.8, E, { pitch: this.lean(540.4, 45.8, E), tint: CORAL, far: 130 }, 1);
    this.torch(528.6, 98.6); this.torch(529, 49.5); this.torch(526.5, 105.5); this.torch(529.2, 40.8);
    w.keepClear(533, 105, 6); w.keepClear(533, 41, 6);
    this.spots.floats.push({ kind: 'flamingo', x: 566, y: 0, z: 26, yaw: -1.2, tint: 0xffffff });
  }

  // ------------------------------------------------------------------ the lagoon landing and the sand by the pier
  private quietShores(): void {
    this.daybed(-317.9, 238.4, -0.35, LEAF);
    this.pair(-310.5, 241, -0.4, SKY, true);
    this.hammock(-308.5, 225.4, 0.5, CORAL);
    this.log(-322.8, 238.8, -0.6);
    this.torch(-314, 234.4); this.torch(-320.5, 236.7);
    this.towel(-305.6, 243, -0.3, SUN, 'towelB');
    this.dig(-312.5, 236.2);
    this.put('canoe', -337.6, 231.4, 2.2, { solid: 'low', tint: 0x2f8fa3, far: 320 }, 3);
    this.put('kayak', -326.4, 240.4, 2.3, { solid: 'low', tint: SUN, far: 260 }, 2);
    // east of the pier
    this.pair(277.5, 292.5, 0.05, CORAL, true);
    this.blanket(284.6, 291.6, 0, SKY);
    this.parasol(283, 289.8, SUN);
    this.towel(272, 294.4, 0.1, SUN); this.log(270.4, 298.6, 0.1);
    this.castle(280.4, 299.6);
    this.dig(287, 297.5); this.dig(228.5, 288.4);
    this.torch(273.4, 289.4); this.torch(281, 288.6);
    this.put('kayak', 289.5, 299, 0.7, { solid: 'low', tint: CORAL, far: 260 }, 2);
    this.put('canoe', 238, 292.4, 1.9, { solid: 'low', tint: 0x3f9a6b, far: 320 }, 3);
    this.put('canoe', 266, 297.6, 1.3, { solid: 'low', tint: SUN, far: 320 }, 3);
    this.put('anchor', 268, 290, 0.7, { solid: 'low', far: 200 }, 1.4);
  }

  // ------------------------------------------------------------------ the rocky islands off the bay (see isles/)
  private outerIsles(): void {
    const N = Math.PI;      // facing the bay
    this.hammock(56.5, 541.6, 0.25, CORAL);
    this.log(28.6, 535.4, N + 0.25);
    this.dig(62.5, 537.4); this.dig(20.6, 538.6);
    this.log(-94.6, 521.6, N - 0.3); this.dig(-109, 520.4);
    this.tiki(212.4, 527.4, 0.4); this.dig(219.5, 526.6);
    // on the summit of the big one, beside the telescope (Game.ts)
    this.put('logBench', 55.7, 579.5, N, { solid: 'low', far: 120 }, 1.4);
    for (const s of [-0.4, 0.4]) this.rest(55.7 + s, 579.5, 0.45, N, 'chair', '坐下看海湾', 1.1);
  }

  // ------------------------------------------------------------------
  build(dressing: Dressing): void {
    for (const i of this.items) dressing.place(i.asset, i.x, i.z, i.yaw, i.o);
    for (const l of this.labels) dressing.label(l.text, l.x, l.y, l.z, l.yaw, l.w, l.h, l.o);
  }
}

