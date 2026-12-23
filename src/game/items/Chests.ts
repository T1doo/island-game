import * as THREE from 'three';
import type { GameAssets, Landmarks } from '../../core/Assets';
import { makeDepthMaterial, makePropMaterial } from '../../render/materials';
import { DIG } from '../../world/BaySigns';
import { SUMMIT_DECK } from '../../world/summitGround';
import type { World } from '../../world/World';
import { spot } from '../../world/basalt';
import { OUT, out } from '../../world/seafall/ground';
import { VILLAS, floorY, toWorld } from '../../villa/sites';
import type { ItemId } from './defs';
import type { Inventory } from './Inventory';
import { glowTexture, makeCoinPile } from './models';

export type Loot = [ItemId, number];

/** Where a chest stands. Without `y` it sits on the terrain and leans with it; with `y` it stands on a floor at that height. `lean`: how far it may lean, as a rise per metre (14 degrees unless said otherwise). */
interface Spot { x: number; z: number; y?: number; yaw: number; lean?: number }
/** The inside of the mountain, as far as a chest needs it (src/cave/field.ts). */
export interface CaveGround {
  floorBelow(x: number, y: number, z: number, maxDrop?: number): number;
  addSolid(s: { kind: 'rod'; x: number; y: number; z: number; r: number; h: number; to: [number, number, number] }): void;
}
interface ChestDef {
  id: string;
  /** Where it is, for the bag page. */
  place: string;
  loot: Loot[];
  /** Inside 回声洞: no beam of light through the mountain, and the cave's own collision. */
  deep?: boolean;
  at(world: World, lm: Landmarks, cave: CaveGround | null): Spot;
}

/** Room a chest needs from the middle of a plant or rock, per vegetation type, at scale 1 (types that are not listed can be stood on). */
const CLEAR: Record<string, number> = {
  palm: 1.1, palmB: 1.1, treeA: 1.4, treeB: 1.4, treeC: 2.4, banana: 1.5, bush: 1.7, flowerBush: 1.6, shrub: 1.3, sapling: 0.9,
  rockS: 0.9, rockM: 2.0, rockL: 4.2, cliff: 4.6, stump: 1.3, log: 1.6, driftwood: 1.4,
};
/** Plants, rocks and streams near the chest spots, so that `settle` can keep clear of them. */
class Obstacles {
  private list: number[] = [];                                    // x, z, radius
  constructor(private world: World, veg: Record<string, number[]>) {
    for (const [type, rows] of Object.entries(veg)) {
      const r = CLEAR[type] ?? CLEAR[type.replace(/\d+$/, '')] ?? CLEAR[type.replace(/[A-Z]$/, '')];
      if (!r) continue;
      for (let k = 0; k < rows.length; k += 6) this.list.push(rows[k], rows[k + 2], r * rows[k + 4]);
    }
    for (const line of [world.meta.river, world.meta.upper]) for (const [x, , z, width] of line ?? []) this.list.push(x, z, width * 0.5 + 1.6);
  }
  /** How far inside something the point is, in metres (0 when it is free). */
  at(x: number, z: number): number {
    let worst = 0;
    const l = this.list;
    for (let k = 0; k < l.length; k += 3) {
      const dx = l[k] - x, dz = l[k + 1] - z, r = l[k + 2];
      if (Math.abs(dx) < r && Math.abs(dz) < r) worst = Math.max(worst, r - Math.hypot(dx, dz));
    }
    const w = this.world, h = w.heightAt(x, z);
    if (w.solidTopAt(x, z) > h + 0.3 || w.blocked(x, z, 0.5, h)) worst = Math.max(worst, 1);
    // paving, steps and decks: nothing built may lie over the ground anywhere under the chest or right in front of it
    for (let k = 0; k < 8 && worst < 1; k++) {
      const px = x + Math.cos(k * Math.PI / 4) * 0.85, pz = z + Math.sin(k * Math.PI / 4) * 0.85;
      if (w.floorAt(px, pz, w.terrainAt(px, pz) + 0.6) > w.terrainAt(px, pz) + 0.03) worst = 1;
    }
    return worst;
  }
}
let obstacles: Obstacles | null = null;

/** The flattest free point within `r` metres, so a chest never hangs over an edge or sits inside a bush or a boulder. */
function settle(world: World, x: number, z: number, r: number): [number, number] {
  const flat = (px: number, pz: number) => Math.min(world.steepAt(px, pz), world.steepAt(px + 0.8, pz), world.steepAt(px - 0.8, pz), world.steepAt(px, pz + 0.8), world.steepAt(px, pz - 0.8));
  let best: [number, number] = [x, z], score = -1e9;
  for (let dx = -r; dx <= r; dx += 0.5) for (let dz = -r; dz <= r; dz += 0.5) {
    if (dx * dx + dz * dz > r * r) continue;
    const s = flat(x + dx, z + dz) - 0.004 * Math.hypot(dx, dz) - (obstacles?.at(x + dx, z + dz) ?? 0);
    if (s > score) { score = s; best = [x + dx, z + dz]; }
  }
  return best;
}

/** The most level spot of the sea floor within `r` of (x, z), the chest turned towards (fx, fz). */
function seabed(w: World, x: number, z: number, r: number, fx: number, fz: number): { x: number; z: number; yaw: number } {
  let best = -1, bx = x, bz = z;
  for (let k = 0; k < 40; k++) {
    const a = k * 2.39996, d = Math.sqrt(k / 40) * r, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
    if (w.blocked(px, pz, 0.8, w.terrainAt(px, pz))) continue;
    const flat = w.terrainSteepAt(px, pz) - d * 0.004;
    if (flat > best) { best = flat; bx = px; bz = pz; }
  }
  return { x: bx, z: bz, yaw: facing(bx, bz, fx, fz) };
}

/** A chest on a floor of something built (deck, storey, roof): the floor nearest to height `near`. */
const onFloor = (w: World, x: number, z: number, near: number, yaw: number): Spot => ({ x, z, y: w.groundAt(x, z, near + 0.45), yaw });
/**
 * A chest in one of the big buildings (src/villa/sites.ts), in the building's own coordinates: metres from its centre,
 * x right, z towards the front, `up` above the entrance floor, `yaw` 0 = facing the front.
 * (Their floors are loaded after the chests are made, so the height comes from the site and not from the world.)
 */
function inBuilding(id: string, lx: number, lz: number, up: number, yaw: number): Spot {
  const site = VILLAS.find((v) => v.id === id)!, [x, z] = toWorld(site, lx, lz);
  return { x, z, y: floorY(site) + up, yaw: yaw + site.rot * Math.PI / 2 };
}
/** A chest on the floor of the cave under (x, y, z). */
function inCave(cave: CaveGround | null, x: number, y: number, z: number, yaw: number): Spot {
  const f = cave ? cave.floorBelow(x, y + 1.2, z, 6) : y;
  return { x, z, y: Number.isFinite(f) ? f : y, yaw };   // no floor found: stand where the map said
}

/** Yaw that turns the front of a chest (+Z) towards a point. */
const facing = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z);
/** Yaw that turns the front of a chest downhill, the way one would walk up to it. */
function downhill(world: World, x: number, z: number): number {
  const n = world.normalAt(x, z, new THREE.Vector3());
  return Math.hypot(n.x, n.z) > 0.02 ? Math.atan2(n.x, n.z) : 0;
}

const HALF_X = 0.5, HALF_Z = 0.31;
/**
 * Turns the chest and lays it on what is under its four corners: it leans with a slope (up to 14 degrees) and is dug in a little
 * for the rest, so that no corner hangs in the air. On a level floor, or where a corner has no floor under it, it stands upright.
 * Returns the height of its middle.
 */
function lie(world: World, s: Spot, root: THREE.Object3D, deep: boolean): number {
  root.rotation.y = s.yaw;
  if (deep) return s.y!;
  const sn = Math.sin(s.yaw), cs = Math.cos(s.yaw), floor = s.y !== undefined;
  const at = (lx: number, lz: number) => { const x = s.x + cs * lx + sn * lz, z = s.z - sn * lx + cs * lz; return floor ? world.groundAt(x, z, s.y! + 0.1) : world.heightAt(x, z); };
  const fl = at(-HALF_X, HALF_Z), fr = at(HALF_X, HALF_Z), bl = at(-HALF_X, -HALF_Z), br = at(HALF_X, -HALF_Z);
  if (floor && Math.max(...[fl, fr, bl, br].map((h) => Math.abs(h - s.y!))) > 0.36) return s.y!;
  // the plane through the corners, as a rise per metre to the right and to the front
  let gx = (fr + br - fl - bl) / (4 * HALF_X), gz = (fl + fr - bl - br) / (4 * HALF_Z);
  const slope = Math.hypot(gx, gz), most = s.lean ?? 0.25;
  if (slope < 0.01) return floor ? s.y! : (fl + fr + bl + br) / 4 - 0.03;
  if (slope > most) { gx *= most / slope; gz *= most / slope; }
  const up = new THREE.Vector3(-gx, 1, -gz).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), s.yaw);
  root.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up));
  // as low as the lowest corner needs it
  const gap = Math.max(...([[-1, 1, fl], [1, 1, fr], [-1, -1, bl], [1, -1, br]] as const).map(([x, z, h]) => gx * x * HALF_X + gz * z * HALF_Z - h));
  return Math.min(-gap + 0.05, (fl + fr + bl + br) / 4) - 0.03;
}

/**
 * The chests. Easy ones sit by the landmarks; the best things take climbing, the rope gun or the glider.
 * Every chest also holds a few coins.
 */
const CHESTS: ChestDef[] = [
  { id: 'start', place: '月牙湾的路牌旁', loot: [['ropegun', 1], ['map', 1], ['coin', 5]],
    // beside the fingerpost at the market end, on the other side than the child's hole (BaySigns.ts)
    at: (_w, lm) => { const x = -9.2 - (DIG.x + 9.2) * 1.4, z = 201.6 - (DIG.z - 201.6) * 1.4; return { x, z, yaw: facing(x, z, lm.spawn.x, lm.spawn.z) }; } },
  { id: 'camp', place: '营地木屋的阁楼上', loot: [['piton', 8], ['coin', 10]],
    at: () => inBuilding('camp', -2.03, -5.27, 6.3, 1.82) },
  { id: 'islet', place: '泻湖中间的小沙洲', loot: [['necklace', 1], ['coin', 15]],
    at: (_w, lm) => ({ x: lm.islet.x + 2.5, z: lm.islet.z + 1.5, yaw: 0.7 }) },
  { id: 'pier', place: '老栈桥的尽头', loot: [['hatPirate', 1], ['coin', 15]],
    at: (_w, lm) => ({ x: lm.pier.x + 0.2, z: lm.pier.z + lm.pier.len + 4.9, y: lm.pier.deck, yaw: Math.PI }) },
  { id: 'clearing', place: '林间空地的边上', loot: [['lei', 1], ['coin', 10]],
    at: (w, lm) => { const [x, z] = settle(w, lm.clearing.x + 18.5, lm.clearing.z - 18.8, 1); return { x, z, yaw: facing(x, z, lm.clearing.x, lm.clearing.z) }; } },
  { id: 'pool', place: '瀑布潭的岸边', loot: [['piton', 8], ['coin', 15]],
    at: (w, lm) => { const [x, z] = settle(w, lm.pool.x - 11, lm.pool.z + 15.5, 1.5); return { x, z, yaw: facing(x, z, lm.pool.x, lm.pool.z) }; } },
  { id: 'fall', place: '瀑布旁高处的山肩上', loot: [['gloves', 1], ['coin', 20]],
    at: () => ({ x: 40, z: -66.7, yaw: 2.61 }) },          // the one place up here between the big leaves that is level enough
  { id: 'cave', place: '回声洞的洞口', loot: [['keepLantern', 1], ['coin', 30]],
    at: (w, lm) => { const c = lm.cave, [x, z] = settle(w, c.x + c.dirX * 4 + c.dirZ * 3.5, c.z + c.dirZ * 4 - c.dirX * 3.5, 1); return { x, z, yaw: Math.atan2(c.dirX, c.dirZ) + 0.5 }; } },
  { id: 'cliffs', place: '风之崖的老炮旁', loot: [['eyepatch', 1], ['coin', 15]],
    at: () => ({ x: -376.3, z: -201.1, yaw: 1.25 }) },
  { id: 'surf', place: '长浪滩的浪花吧后面', loot: [['piton', 6], ['coin', 30]],
    at: (w, lm) => { const [x, z] = settle(w, lm.surf.x - 39.3, lm.surf.z - 17, 0.6); return { x, z, yaw: 0.2 }; } },          // on the grass across the path, facing the club
  { id: 'summit', place: '望海峰石台的角落', loot: [['glider', 1], ['coin', 30]],
    at: (w) => onFloor(w, SUMMIT_DECK.x + 8.85, SUMMIT_DECK.z + 4, SUMMIT_DECK.y, -Math.PI / 2) },
  { id: 'ledge', place: '半山腰的悬崖平台', loot: [['crown', 1], ['coin', 50]],
    at: (w) => { const [x, z] = settle(w, 10, -206, 6); return { x, z, yaw: downhill(w, x, z) }; } },
  // spots from the island plan (src/world/plan.ts): each one sits a few steps to the side of the landmark, clear of what is built there
  { id: 'hex', place: '登山路上的半山亭旁', loot: [['piton', 6], ['coin', 20]],
    at: (w) => { const [x, z] = settle(w, -95.4, -125, 1); return { x, z, yaw: facing(x, z, -92, -118) }; } },
  { id: 'heads', place: '北坡石人坡的石像脚下', loot: [['shades', 1], ['coin', 20]],
    at: (w) => { const [x, z] = settle(w, -14.1, -308.1, 0.6); return { x, z, yaw: Math.PI }; } },
  { id: 'tower', place: '东北山肩的瞭望台下', loot: [['piton', 6], ['coin', 25]],
    at: (w) => { const [x, z] = settle(w, 144, -215.5, 3); return { x, z, yaw: facing(x, z, 146, -220) + Math.PI }; } },
  { id: 'bridge', place: '山沟对面，云索桥的那一头', loot: [['coin', 40]],
    at: (w) => { const [x, z] = settle(w, 43.2, -153.7, 0.4); return { x, z, yaw: 0.67 }; } },
  { id: 'river', place: '东边小河的木桥头', loot: [['flower', 1], ['coin', 10]],
    at: (w) => { const [x, z] = settle(w, 98.6, 16.5, 0.4); return { x, z, yaw: 2.36 }; } },
  { id: 'cove', place: '岛北边没人去的小海湾', loot: [['coin', 35]],
    at: (w) => { const [x, z] = settle(w, -300, -352, 5); return { x, z, yaw: downhill(w, x, z) }; } },
  { id: 'ship', place: '远航号码头的尽头', loot: [['coin', 30]],
    at: () => ({ x: 34.7, z: 309.8, y: 1.5, yaw: 0.2 }) },
  // ---- second batch: what has been built since, and corners of the island that had no reason for a visit yet
  { id: 'lighthouse', place: '灯塔底层守塔人的屋里', loot: [['keepWatch', 1], ['coin', 20]],
    at: (w) => onFloor(w, -396.3, 351.3, 2, 1.08) },
  { id: 'towerTop', place: '瞭望塔的塔顶', loot: [['keepSpyglass', 1], ['coin', 20]],
    at: (w) => onFloor(w, 152.3, -215.45, 128, -0.85) },
  { id: 'treeHouse', place: '林中树屋的小屋里', loot: [['piton', 6], ['coin', 20]],
    at: (w) => onFloor(w, 334.53, 33.85, 23.5, Math.PI / 2) },
  { id: 'wreck', place: '沉船湾老商船的甲板上', loot: [['keepLog', 1], ['coin', 25]],
    at: (w) => ({ ...onFloor(w, -295.6, -383.5, 3, -0.6), lean: 0.6 }) },          // the whole deck lists: it lies flat on the boards, its front downhill
  { id: 'windmill', place: '风车小丘的磨坊脚下', loot: [['keepBell', 1], ['coin', 15]],
    at: (w) => onFloor(w, -153.9, 82.6, 15.4, 0.9) },
  { id: 'raft', place: '海湾里的浮台上', loot: [['fins', 1], ['coin', 10]],
    at: (w) => onFloor(w, -20.3, 261.7, 1, 0.6) },
  { id: 'northLedge', place: '北崖营地上方的岩台', loot: [['goggles', 1], ['coin', 20]],
    at: (w) => onFloor(w, -34.6, -358.25, 40.2, Math.PI) },
  { id: 'northRoute', place: '北崖攀岩路线的终点平台', loot: [['piton', 8], ['coin', 40]],
    at: (w) => onFloor(w, 38.9, -358.3, 34, Math.PI) },
  { id: 'caveLake', place: '回声洞深处的镜湖边', loot: [['coin', 30]], deep: true,
    at: (_w, _lm, cave) => inCave(cave, -22.5, 39.6, -194.3, Math.PI) },
  { id: 'caveCrystal', place: '回声洞的晶洞最深处', loot: [['keepCrystal', 1], ['coin', 30]], deep: true,
    at: (_w, _lm, cave) => inCave(cave, 112.3, 75, -295.7, 0.64) },
  { id: 'caveBridge', place: '回声洞一线天的飞石桥上', loot: [['piton', 6], ['coin', 40]], deep: true,
    at: (_w, _lm, cave) => inCave(cave, 29.6, 98, -248.6, 0) },
  { id: 'caveWell', place: '回声洞的深井井底', loot: [['hatExplorer', 1], ['coin', 40]], deep: true,
    at: (_w, _lm, cave) => inCave(cave, -16.4, 40.4, -256.2, Math.PI / 2) },
  { id: 'restRoof', place: '望潮餐厅的楼顶露台', loot: [['keepLadle', 1], ['coin', 20]],
    at: () => inBuilding('rest', -7.15, -1.4, 11.6, Math.PI / 2) },
  { id: 'football', place: '海风足球馆的二楼', loot: [['keepWhistle', 1], ['coin', 20]],
    at: () => inBuilding('foot', -14.2, -11.6, 3.6, 0) },
  { id: 'villaBay', place: '湾景别墅的屋顶露台', loot: [['coin', 30]],
    at: () => inBuilding('a', 3.5, 8.3, 7.2, Math.PI) },
  { id: 'villaCliff', place: '崖顶别墅的三楼', loot: [['coin', 30]],
    at: () => inBuilding('b', -7.4, -4.6, 7.2, Math.PI / 2) },
  { id: 'villaCabin', place: '悬崖小屋的最下面一层', loot: [['keepBottle', 1], ['coin', 30]],
    at: () => inBuilding('c', -3.5, 18.5, -3.3, Math.PI) },
  { id: 'arch', place: '风之崖石拱门旁的巨石顶上', loot: [['piton', 6], ['coin', 40]],
    at: (w) => onFloor(w, -397.5, -222, 56, 0.5) },
  { id: 'basalt', place: '石柱海岸，喷泉旁的高石柱顶上', loot: [['piton', 6], ['coin', 45]],
    at: (w) => { const p = spot(65.1, 3.6); return onFloor(w, p.x, p.z, 6.6, 0.9); } },
  { id: 'seaFall', place: '海崖瀑布，最后一道水帘的背后', loot: [['piton', 6], ['coin', 45]],
    at: (w) => { const [x, z] = out(-8.1, -2.4); return onFloor(w, x, z, 2.7, Math.atan2(OUT.x, OUT.z) - 0.15); } },
  { id: 'caveEast', place: '东坡洞口外的山肩上', loot: [['piton', 6], ['coin', 25]],
    at: (w) => { const [x, z] = settle(w, 218.4, -236.9, 0.5); return { x, z, yaw: -0.27 }; } },
  { id: 'palms', place: '岛东南角的椰林沙滩', loot: [['toothNecklace', 1], ['coin', 15]],
    at: (w) => { const [x, z] = settle(w, 432, 238, 5); return { x, z, yaw: downhill(w, x, z) }; } },
  { id: 'west', place: '岛最西边的小沙滩', loot: [['coin', 20]],
    at: (w) => { const [x, z] = settle(w, -480, -60, 5); return { x, z, yaw: downhill(w, x, z) }; } },
  { id: 'jungle', place: '东边雨林深处的大树下', loot: [['featherBand', 1], ['coin', 15]],
    at: (w) => { const [x, z] = settle(w, 300, 150, 5); return { x, z, yaw: downhill(w, x, z) }; } },
  { id: 'seaGate', place: '石门岛西峰，从拱门顶上走过去', loot: [['piton', 6], ['coin', 40]],
    at: (w) => onFloor(w, -28.8, 578.9, 28, 1.75) },
  // on the sea floor (see src/sea): each beside something worth the dive
  { id: 'seaTemple', place: '海神殿倒下的石柱旁', loot: [['relicPlate', 1], ['coin', 20]], at: (w) => seabed(w, -62, 393, 3, -76, 386) },
  { id: 'seaHole', place: '蓝洞的洞底', loot: [['relicJade', 1], ['coin', 30]], at: (w) => seabed(w, -199, 388, 6, -196, 392) },
  { id: 'seaArch', place: '海底石拱门下面', loot: [['relicCup', 1], ['coin', 30]], at: (w) => seabed(w, -39, 440, 4, -40, 460) },
  { id: 'seaReef', place: '栈桥外的珊瑚礁里', loot: [['relicBottle', 1], ['coin', 15]], at: (w) => seabed(w, 226, 420, 12, 230, 380) },
  { id: 'seaTrench', place: '最深的海沟里，气泡泉旁边', loot: [['relicCompass', 1], ['coin', 60]], at: (w) => seabed(w, 144, 653, 5, 140, 648) },
];

export interface Chest {
  readonly def: ChestDef;
  readonly x: number; readonly y: number; readonly z: number; readonly yaw: number;
  opened: boolean;
  /** 0 closed … 1 fully open */
  open: number;
  /** seconds since E was pressed, -1 when idle */
  t: number;
  given: boolean;
  root: THREE.Group; lid: THREE.Group; pile: THREE.Group;
  twinkles: THREE.Sprite[]; shaft: THREE.Mesh;
}

const LID_OPEN = -1.85;
const easeOutBack = (x: number) => { const c = 1.6; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };

/** Treasure chests: where they are, how they look, and the little show when one is opened. */
export class Chests {
  readonly group = new THREE.Group();
  readonly list: Chest[] = [];
  /** Gold light that spills out of the chest being opened. One for all chests: every light in the scene costs every lit surface. */
  private light = new THREE.PointLight(0xffc860, 0, 6, 2);
  /** Called when the lid is up and the loot is handed over. */
  onLoot: (chest: Chest) => void = () => {};
  private burst: { sprite: THREE.Sprite; vel: THREE.Vector3; life: number }[] = [];
  private glowMat: THREE.SpriteMaterial;

  constructor(private world: World, assets: GameAssets, private inventory: Inventory, veg: Record<string, number[]> = {}, cave: CaveGround | null = null) {
    obstacles = new Obstacles(world, veg);
    const body = assets.props.get('tchest'), lidParts = assets.props.get('tchestLid');
    this.glowMat = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffd76a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
    const shaftGeo = new THREE.CylinderGeometry(0.22, 0.55, 30, 14, 1, true);
    shaftGeo.translate(0, 15, 0);
    const mats = new Map<string, { mat: THREE.Material; depth: THREE.MeshDepthMaterial }>();
    const build = (parts: typeof body, parent: THREE.Object3D) => {
      for (const p of parts ?? []) {
        let m = mats.get(p.key);
        if (!m) { const o = { kind: 'tex-solid' as const, src: p.src, windAmp: 0 }; m = { mat: makePropMaterial(o), depth: makeDepthMaterial(o) }; mats.set(p.key, m); }
        const mesh = new THREE.Mesh(p.lods[0], m.mat);
        mesh.castShadow = true; mesh.receiveShadow = true; mesh.customDepthMaterial = m.depth;
        parent.add(mesh);
      }
    };
    for (const def of CHESTS) {
      const s = def.at(world, world.meta.landmarks, cave);
      const root = new THREE.Group(), y = lie(world, s, root, !!def.deep);
      root.position.set(s.x, y, s.z); root.scale.setScalar(0.92);
      build(body, root);
      const lid = new THREE.Group();
      lid.position.set(0, 0.4222, -0.2571);
      build(lidParts, lid);
      root.add(lid);
      const pile = makeCoinPile();
      pile.position.set(0, 0.3, 0); pile.visible = false;
      root.add(pile);
      const twinkles: THREE.Sprite[] = [];
      for (let k = 0; k < 5; k++) { const sp = new THREE.Sprite(this.glowMat.clone()); sp.visible = false; root.add(sp); twinkles.push(sp); }
      const shaft = new THREE.Mesh(shaftGeo, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
        uniforms: { uAlpha: { value: 0 } },
        vertexShader: /* glsl */ `varying float vY; varying vec3 vN; varying vec3 vV;
          void main() { vY = position.y / 30.0; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: /* glsl */ `uniform float uAlpha; varying float vY; varying vec3 vN; varying vec3 vV;
          void main() { float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.5); float a = uAlpha * edge * (1.0 - vY) * (1.0 - vY) * smoothstep(0.0, 0.03, vY); gl_FragColor = vec4(vec3(1.0, 0.8, 0.36) * a, a); }`,
      }));
      shaft.visible = false; shaft.frustumCulled = false;
      shaft.quaternion.copy(root.quaternion).invert();                 // the light shaft stays upright
      root.add(shaft);
      this.group.add(root);
      // a chest on the ground is a plain round obstacle; one on a floor needs a height, or it would also stop whoever walks underneath
      if (def.deep) cave?.addSolid({ kind: 'rod', x: s.x, y, z: s.z, r: 0.5, h: 0, to: [s.x, y + 0.55, s.z] });
      else if (s.y === undefined) world.addCollider(s.x, s.z, 0.52);
      else world.addBlock({ minX: s.x - 0.4, maxX: s.x + 0.4, minZ: s.z - 0.4, maxZ: s.z + 0.4, y0: y - 0.1, y1: y + 0.56 });
      const opened = inventory.isOpened(def.id);
      const chest: Chest = { def, x: s.x, y, z: s.z, yaw: s.yaw, opened, open: opened ? 1 : 0, t: -1, given: opened, root, lid, pile, twinkles, shaft };
      this.pose(chest);
      this.list.push(chest);
    }
    obstacles = null;
    this.group.add(this.light);
  }

  get total(): number { return this.list.length; }

  /** The closed chest within reach of a point, or null. */
  nearest(pos: THREE.Vector3, reach = 1.9): Chest | null {
    let best: Chest | null = null, bd = reach;
    for (const c of this.list) {
      if (c.opened || c.t >= 0 || Math.abs(pos.y - c.y) > 2.2) continue;
      const d = Math.hypot(c.x - pos.x, c.z - pos.z);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }

  open(chest: Chest): void {
    if (chest.opened || chest.t >= 0) return;
    chest.t = 0; chest.given = false;
  }

  /** Close every chest again (after the bag was emptied from the menu). */
  reset(): void {
    for (const c of this.list) { c.opened = this.inventory.isOpened(c.def.id); c.open = c.opened ? 1 : 0; c.t = -1; c.given = c.opened; this.pose(c); }
    this.light.intensity = 0;
  }

  private pose(c: Chest): void {
    c.lid.rotation.x = LID_OPEN * c.open;
    c.pile.visible = c.open > 0.05;
  }

  update(dt: number, time: number, cam: THREE.Vector3, showShafts: boolean): void {
    for (const c of this.list) {
      const d = Math.hypot(c.x - cam.x, c.y - cam.y, c.z - cam.z);
      if (c.t >= 0) {
        c.t += dt;
        // the latch clicks, then the lid swings up and gold light spills out
        const u = THREE.MathUtils.clamp((c.t - 0.3) / 0.75, 0, 1);
        c.open = u <= 0 ? 0 : Math.min(1.06, easeOutBack(u));
        this.light.position.set(c.x, c.y + 0.65, c.z);
        this.light.intensity = 9 * Math.sin(Math.min(1, c.t / 2.6) * Math.PI) * (u > 0 ? 1 : 0);
        this.pose(c);
        if (!c.given && c.t > 0.7) {
          c.given = true; c.opened = true;
          this.inventory.markOpened(c.def.id);
          this.spray(c);
          this.onLoot(c);
        }
        if (c.t > 2.6) { c.t = -1; c.open = 1; this.light.intensity = 0; this.pose(c); }
      }
      // closed chests glint so they catch the eye from a little way off
      const glint = !c.opened && c.t < 0 && d < 70;
      c.twinkles.forEach((sp, k) => {
        sp.visible = glint;
        if (!glint) return;
        const ph = time * (0.55 + k * 0.13) + k * 1.9 + Math.abs(c.x), cyc = ph % 1, seed = Math.floor(ph) * 12.9898 + k * 78.233;
        const r1 = Math.abs(Math.sin(seed) * 43758.5453) % 1, r2 = Math.abs(Math.sin(seed * 1.7) * 24634.6345) % 1;
        sp.position.set((r1 - 0.5) * 1.0, 0.25 + r2 * 0.75 + cyc * 0.25, (((r1 * 7.3) % 1) - 0.5) * 0.7);
        const s = Math.sin(cyc * Math.PI);
        sp.scale.setScalar((0.1 + 0.16 * r2) * s * (1 + d * 0.035));
        (sp.material as THREE.SpriteMaterial).opacity = s;
      });
      const shaft = showShafts && !c.def.deep && !c.opened && c.t < 0 && d < 260;
      c.shaft.visible = shaft;
      if (shaft) (c.shaft.material as THREE.ShaderMaterial).uniforms.uAlpha.value = 0.5 * THREE.MathUtils.smoothstep(d, 6, 30) * (1 - THREE.MathUtils.smoothstep(d, 180, 260)) * (0.85 + 0.15 * Math.sin(time * 1.7 + c.x));
    }
    for (let i = this.burst.length - 1; i >= 0; i--) {
      const b = this.burst[i];
      b.life -= dt;
      if (b.life <= 0) { b.sprite.removeFromParent(); b.sprite.material.dispose(); this.burst.splice(i, 1); continue; }
      b.vel.y -= 3.2 * dt;
      b.sprite.position.addScaledVector(b.vel, dt);
      const k = Math.min(1, b.life / 0.6);
      b.sprite.material.opacity = k;
      b.sprite.scale.setScalar(0.07 + 0.16 * k);
    }
  }

  /** Sparks that fly out of the chest as it opens. */
  private spray(c: Chest): void {
    for (let k = 0; k < 26; k++) {
      const sprite = new THREE.Sprite(this.glowMat.clone());
      sprite.position.set(c.x + (Math.random() - 0.5) * 0.6, c.y + 0.45, c.z + (Math.random() - 0.5) * 0.3);
      const a = Math.random() * 6.283, out = 0.4 + Math.random() * 1.3;
      this.group.add(sprite);
      this.burst.push({ sprite, vel: new THREE.Vector3(Math.cos(a) * out, 2.2 + Math.random() * 2.4, Math.sin(a) * out), life: 0.8 + Math.random() * 0.9 });
    }
  }
}
