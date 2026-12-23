import type { Dressing } from '../Dressing';
import type { Landmarks } from '../Landmarks';
import type { Station } from '../routePlan';
import type { Sites } from '../Sites';
import type { TrailSide } from '../TrailSide';
import { forestWays, type Way } from '../waysGround';
import type { World } from '../World';
import { BALCONY, DECK, DIAL, GALLERY, local, shadowAt, WHALE } from './plan';

/** Half the opening of the two decks towards the path, the hours that have a stone on the terrace of shadows, metres from bench to bench. */
const HOURS = [7, 17] as const, APART = 72;
/** Where the lanterns of the decks hang, in the coordinates of the models. */
const LANTERNS = { deck: [[-1.2, -3.41], [1.2, -3.41], [-3.9, 2.14], [3.9, 2.14]], balcony: [[-4.1, 0], [4.1, 0], [-4.1, 2.63], [4.1, 2.63]] } as const;
const WARM: [number, number, number] = [0.72, 0.45, 0.23];

/**
 * What stands along the two coast paths: 落霞台 with its great ring, the terrace where one's own shadow tells the time, the
 * flower gallery, the balcony above the northern rocks, the whale whose ribs stand over the path; benches with a view and a
 * few carved words. Where the big pieces stand is in plan.ts; what can be done there in src/game/coast.
 */
export class Coast {
  private west: Way; private north: Way;
  private bays: { asset: string; x: number; y: number; z: number; yaw: number }[] = [];

  /** Right after the paths: benches and carved stones have to be there before Sites and Landmarks look for room. */
  constructor(private world: World, private side: TrailSide) {
    const way = (id: string) => forestWays().find((w) => w.id === id)!;
    this.west = way('coastWest'); this.north = way('coastNorth');
    const S = this.west.stations;
    GALLERY.bays.forEach((kind, i) => {
      const d = GALLERY.from + 3 * i, k = S.findIndex((s) => s.dist >= d), s = S[k];
      this.bays.push({ asset: `flowerVault${kind}`, x: s.x, y: s.y - 0.02, z: s.z, yaw: Math.atan2(s.dx, s.dz) });
    });
    this.clear();
    const T = this.side, w = this.west.stations, n = this.north.stations;
    T.boulder(w, 10, 38, 'A', '落霞步道'); T.boulder(w, 120, 175, 'A', '听浪');
    T.boulder(n, 6, 40, 'A', '望帆步道'); T.boulder(n, 215, 246, 'A', '归帆');
    // a lantern at either end of the ribs: at night the light runs along the bones
    for (const a of [-5.9, 4.9]) { const q = local(WHALE, a, 1.62); T.lantern(q.x, WHALE.y - 0.06, q.z, WHALE.yaw); }
    this.benches(this.west); this.benches(this.north);
  }

  /** Nothing grows where something stands, nor before the view from it. */
  private clear(): void {
    const w = this.world, keep = (p: { x: number; z: number; yaw: number }, spots: readonly (readonly [number, number, number])[]) => {
      for (const [a, b, r] of spots) { const q = local(p, a, b); w.keepClear(q.x, q.z, r); this.side.take(q.x, q.z, r * 0.7); }
    };
    keep(DECK, [[0, 0, 5.2], [0, -5, 1.8], [0, 7, 6]]);
    keep({ ...DIAL, yaw: 0 }, [[0, 0, 4.6], [2, 6, 5], [-3, 7, 5]]);
    keep(BALCONY, [[-2, 2, 3.2], [2, 2, 3.2], [-2, 7, 4.5], [3, 7, 4.5], [0, 13, 6]]);
    keep(WHALE, [[-13, -6.4, 2], [-10, -3.9, 2], [-7, -1.5, 2.6], [-4, 0, 3.2], [-1, 0, 3.2], [2, 0, 3.2], [4.6, 0, 3], [7, -2, 2.6], [9.6, -4, 2.8], [12, -5.8, 1.8]]);
    for (const b of this.bays) { w.keepClear(b.x, b.z, 3); this.side.take(b.x, b.z, 2.4); }
  }

  /** Stone benches where the path runs level, their backs to the land, so that one looks at the sea. */
  private benches(way: Way): void {
    const S = way.stations, w = this.world, on = (i: number) => way.boards.some(([a, b]) => i >= a - 3 && i <= b + 3);
    let last = -APART * 0.35;
    for (let i = 8; i < S.length - 8; i++) {
      const s = S[i];
      if (on(i) || s.dist - last < APART || Math.abs(S[i + 1].y - S[i - 1].y) > 0.24) continue;
      const depth = (sd: number) => [6, 12, 20].reduce((n, l) => n + w.terrainAt(s.x - s.dz * l * sd, s.z + s.dx * l * sd), 0);
      const land = depth(1) > depth(-1) ? 1 : -1, at = this.side.stand(i, land, 0.62, 0.42, false, S as Station[]);
      if (!at) continue;
      const e = [-0.8, 0.8].map((k) => w.terrainAt(at.x + s.dx * k, at.z + s.dz * k));
      if (e.some((h) => Math.abs(h - at.y) > 0.16) || ![-1, 1].every((k) => this.side.free(at.x + s.dx * k * 0.7, at.z + s.dz * k * 0.7, 0.4))) continue;
      this.side.bench(at.x, Math.max(at.y, w.terrainAt(at.x, at.z)) - 0.02, at.z, at.yaw);
      last = s.dist;
    }
  }

  /** The floors, the seats and the light. */
  furnish(sites: Sites, landmarks: Landmarks): void {
    const w = this.world, wooden = (p: typeof DECK, a0: number, b0: number, a1: number, b1: number, y: number, half: number) => {
      const q = local(p, a0, b0), r = local(p, a1, b1);
      w.addDeck(q.x, q.z, p.y + y, r.x, r.z, p.y + y, half, undefined, undefined, 0.02, 0.02).wood = true;
    };
    wooden(DECK, 0, -3.5, 0, 3.6, 0, 3.3); wooden(DECK, 0, -7.1, 0, -3.87, -0.34, 1.05); wooden(DECK, 0, -3.87, 0, -3.5, -0.165, 1.05);
    wooden(BALCONY, 0, 0, 0, 4, 0, 3.6); wooden(BALCONY, 0, 0, 0, 2.7, 0, 4.2);
    const seat = (p: typeof DECK, a: number, b: number, up: number, text: string, r = 0.75) => sites.rests.push({ ...local(p, a, b), y: p.y + up, yaw: p.yaw, pose: 'chair', text, r });
    for (const a of [-0.33, 0.33]) seat(DECK, a, 1.38, 0.455, '坐进圆环里');
    for (const a of [-3.1, -2.4, 2.4, 3.1]) seat(DECK, a, 0.84, 0.455, '坐下看海');
    for (const a of [-3.05, 3.05]) seat(BALCONY, a, 0.93, 0.455, '坐进小船里', 0.95);
    landmarks.spots.peak?.dusk.push(...[-0.33, 0.33, -3.1, -2.4, 2.4, 3.1].map((a) => ({ ...local(DECK, a, Math.abs(a) < 1 ? 1.38 : 0.84), y: DECK.y })));
    const light = (p: typeof DECK, spots: readonly (readonly [number, number])[]) => { for (const [a, b] of spots) landmarks.lamps.push({ ...local(p, a, b), y: p.y + 1.26, r: 4.2, color: WARM, halo: 0.45, floor: p.y }); };
    light(DECK, LANTERNS.deck); light(BALCONY, LANTERNS.balcony);
    for (const b of this.bays) if (b.asset === 'flowerVaultB') landmarks.lamps.push({ x: b.x, y: b.y + 2.42, z: b.z, r: 5.5, color: [0.85, 0.55, 0.4], halo: 0.5, floor: b.y });
    // no grass through the paving
    for (let x = -DIAL.r; x < DIAL.r; x += 0.6) for (let z = -DIAL.r; z < DIAL.r; z += 0.6) {
      if (Math.hypot(x + 0.3, z + 0.3) < DIAL.r + 0.3) sites.floors.push({ minX: DIAL.x + x - 0.05, maxX: DIAL.x + x + 0.65, minZ: DIAL.z + z - 0.05, maxZ: DIAL.z + z + 0.65 });
    }
  }

  build(dressing: Dressing): void {
    const at = (asset: string, p: typeof DECK, far: number) => dressing.place(asset, p.x, p.z, p.yaw, { y: p.y, solid: 'mesh', far });
    at('sunsetDeck', DECK, 500); at('seaBalcony', BALCONY, 500); at('whaleBones', WHALE, 420);
    for (const [a, tint] of [[-3.05, 0x3f7f9f], [3.05, 0xc4583c]]) { const q = local(BALCONY, a, 0.78); dressing.place('boatSeat', q.x, q.z, BALCONY.yaw, { y: BALCONY.y, solid: 'mesh', far: 320, tint }); }
    dressing.place('shadowTerrace', DIAL.x, DIAL.z, 0, { y: DIAL.y, solid: 'mesh', far: 260 });
    for (let h: number = HOURS[0]; h <= HOURS[1]; h++) dressing.place(`dialHour${h}`, DIAL.x, DIAL.z, shadowAt(h), { y: DIAL.y, solid: 'mesh', far: 140 });
    for (const b of this.bays) dressing.place(b.asset, b.x, b.z, b.yaw, { y: b.y, solid: 'mesh', far: 420 });
  }
}
