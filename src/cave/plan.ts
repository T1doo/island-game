/**
 * 回声洞: the layout of the cave inside 望海峰, as data. Four levels, seven ways in.
 *
 *   level 4  (y 132–160)  天光厅 under the summit, reached by the 盘云梯 spiral; a shaft opens to the sky
 *   level 3  (y  98–132)  溪谷洞口 → 三岔洞 → the high gallery that crosses 一线天 on a rock bridge → the balcony of 回声大厅
 *   level 2  (y  66–83)   大洞口 → 回声大厅 → 一线天 → the long east passage through 晶洞 to 东坡洞口
 *   level 1  (y  38–63)   镜湖, the 暗河 under the great hall, the passages to 水帘洞口 and 亭下洞口
 *   sea      (y   2–17)   潮音洞 on the north shore, at the foot of the 千回梯 spiral
 *
 * Two spirals (盘龙道, 千回梯) and a well join the levels, so most places can be reached two ways round.
 * Coordinates are world metres (x east, z south, y up); a point's y is the floor there.
 * No three.js: tools/cave/*.mjs run this under node.
 */
import type { Room, Solid, Tube } from './field';

export interface Pt { x: number; y: number; z: number; r: number; h: number }
export interface CavePath { id: string; name: string; level: number; pts: Pt[] }
/** A way in from the surface. (x, z) is about where it opens; the bake finds the exact hole. */
export interface Mouth { id: string; name: string; blurb: string; x: number; z: number; y: number; shaft?: boolean }
/** A named part of the cave: shown as the place name while the player is within `r` of it, and on the map. */
export interface CavePlace { id: string; name: string; x: number; y: number; z: number; r: number; blurb?: string }
/**
 * A ladder between two floors. `top` stands on the upper floor; walking from it along `dir` (x, z) comes to the edge.
 * The game finds the edge and the floor below it by itself. With `shaft` the top is the open surface.
 */
export interface LadderDef { id: string; top: [number, number, number]; dir: [number, number]; shaft?: boolean }
/** Standing water. `hidden`: the water is drawn by something else (the pool outside), the cave only needs to know it is there. */
export interface CaveWater { id: string; x: number; z: number; level: number; rx: number; rz: number; yaw: number; hidden?: boolean }
/** Something that gives light and is placed by hand (torches along the passages are placed by the bake). */
/** A signpost where passages meet: each board names what lies along a passage, `way` = +1 on from here, -1 back. */
export interface CaveSign { x: number; z: number; y: number; boards: { text: string; path: string; way: 1 | -1 }[] }
export interface Glow { kind: 'crystal' | 'worms' | 'sky' | 'torch'; x: number; y: number; z: number; r: number; hue?: number }

export interface CavePlan {
  tubes: Tube[]; rooms: Room[]; solids: Solid[];
  paths: CavePath[]; mouths: Mouth[]; places: CavePlace[]; ladders: LadderDef[]; waters: CaveWater[]; glows: Glow[];
  /** stretches of path left without torches, as [path id, from metre, to metre] */
  dark: [string, number, number][];
  signs: CaveSign[];
  /** the fall out of the roof into 镜湖 */
  fall: { x: number; z: number; level: number };
  /** what grows and lies in each passage */
  /** x, y, z of places kept free for something put there by other parts of the game */
  clear: [number, number, number][];
  /** the bays among the rooms */
  bays: Room[];
  dress: Dress[]; geodes: Geode[]; murals: Mural[];
  /** rooms where giant crystals stand, and stretches of path where mushrooms glow */
  crystalRooms: { x: number; z: number; y: number; r: number; beams: number; clusters: number }[];
  fungi: { path: string; from: number; to: number; every: number; hue: number }[];
}

const R0 = 2.5, H0 = 4.3;
const P = (x: number, z: number, y: number, r = R0, h = H0): Pt => ({ x, y, z, r, h });

/** Points round a spiral ramp: angles in degrees (0 = east, 90 = south), y falls or rises evenly over the sweep. */
function helix(cx: number, cz: number, rad: number, from: number, sweep: number, y0: number, y1: number, r = R0, h = H0): Pt[] {
  const out: Pt[] = [], n = Math.ceil(Math.abs(sweep) / 20);
  for (let i = 0; i <= n; i++) {
    const a = ((from + (sweep * i) / n) * Math.PI) / 180;
    out.push(P(cx + Math.cos(a) * rad, cz + Math.sin(a) * rad, y0 + ((y1 - y0) * i) / n, r, h));
  }
  return out;
}

/** A smooth line through the control points (Catmull-Rom), one point about every `step` metres. */
function smooth(ctrl: Pt[], step = 3.2): Pt[] {
  const out: Pt[] = [];
  const at = (i: number) => ctrl[Math.max(0, Math.min(ctrl.length - 1, i))];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const n = Math.max(1, Math.round(Math.hypot(p2.x - p1.x, p2.y - p1.y, p2.z - p1.z) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const cr = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
      out.push({ x: cr(p0.x, p1.x, p2.x, p3.x), z: cr(p0.z, p1.z, p2.z, p3.z), y: p1.y + (p2.y - p1.y) * t, r: p1.r + (p2.r - p1.r) * t, h: p1.h + (p2.h - p1.h) * t });
    }
  }
  out.push(ctrl[ctrl.length - 1]);
  return out;
}

/** How richly a stretch of a passage is dressed: groups of each sort per 10 m. */
export interface Dress { path: string; from: number; to: number; hang: number; mite: number; column: number; straws: number; curtain: number; flow: number; pool: number; rock: number; rubble: number }
export interface Geode { path: string; from: number; every: number; hue: number }
export interface Mural { path: string; at: number; side: 1 | -1; picture: number; w: number }

export function buildCavePlan(): CavePlan {
  const tubes: Tube[] = [], rooms: Room[] = [], solids: Solid[] = [], paths: CavePath[] = [];
  const path = (id: string, name: string, level: number, ctrl: Pt[], raw = false) => {
    const pts = raw ? ctrl : smooth(ctrl);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      tubes.push({ ax: a.x, ay: a.y, az: a.z, bx: b.x, by: b.y, bz: b.z, ra: a.r, rb: b.r, ha: a.h, hb: b.h });
    }
    paths.push({ id, name, level, pts });
  };
  const room = (x: number, z: number, y: number, rx: number, rz: number, h: number, yaw = 0) => { rooms.push({ x, y, z, rx, rz, h, yaw }); };
  const cone = (x: number, z: number, y: number, r: number, h: number) => { solids.push({ kind: 'cone', x, y, z, r, h }); };

  // ---------------------------------------------------------------- level 2: the great hall and the rift
  const HALL = P(-34, -232, 72.8);
  path('main', '大洞口', 2, [P(-81, -241, 75, 3.4, 5.6), P(-77, -240, 75.1, 3.5, 5.8), P(-66, -236.5, 75, 3.4, 5.6), P(-55, -232, 74.2, 3.2, 5.2), P(-45, -231.5, 73.3, 3, 5), HALL]);
  room(-34, -232, 72.8, 15, 12, 15, 0.2);
  room(-26, -223, 72.8, 9, 8, 10);
  room(-44, -240, 73, 8, 7, 9);
  path('eastGallery', '东廊', 2, [HALL, P(-21, -244, 73.6), P(-7, -253, 75.6), P(8, -259, 78), P(19, -262, 80), P(30, -261, 81.4, 3, 6)]);
  // 一线天: a slot 8 m wide and up to 36 m high
  path('rift', '一线天', 2, [P(31, -270, 80.2, 3.6, 24), P(30.5, -260, 81, 4.3, 29), P(30, -248, 81.8, 4.4, 32), P(29.6, -238, 82.6, 4.2, 35), P(29.5, -230, 83, 3.6, 30)]);
  path('eastPassage', '东长廊', 2, [P(33, -262, 81.4, 3, 6), P(46, -268, 80), P(60, -276, 79), P(76, -272, 78), P(92, -262, 77.5), P(108, -266, 77), P(122, -272, 76.5),
    P(138, -266, 76), P(154, -256, 74), P(170, -252, 71), P(186, -256, 68), P(200, -258, 66.8), P(212, -256, 66.4, 2.4, 4), P(218.5, -250, 66.2, 2.3, 3.8), P(220.5, -243, 66.1, 2.2, 3.6), P(221, -236, 66.7, 2.1, 3.4)]);
  room(122, -272, 76.5, 10.5, 9, 10.5, 0.4);                         // 晶洞
  path('nook', '晶洞深处', 2, [P(122, -272, 76.5), P(119, -284, 75.5, 2.1, 3.4), P(114, -294, 75, 2.2, 3.6)]);
  room(114, -294, 75, 6, 5.6, 6.5);

  // ---------------------------------------------------------------- level 1: the lake and what runs into it
  const LAKE = P(-4, -200, 38.6);
  path('dragon', '盘龙道', 1, [HALL, P(-42, -225, 72.4), ...helix(-38, -206, 10, 225, -495, 72, 40), P(-24, -195, 39.6), LAKE]);
  room(-4, -200, 38.6, 17, 13, 12, -0.3);
  room(8, -193, 38.6, 9, 8, 8);
  path('fall', '水帘道', 1, [P(20.2, -67.5, 40.9, 2.1, 3.8), P(20.8, -71, 41.25, 2.1, 3.8), P(21.6, -75.5, 42.1, 2.2, 3.6), P(23.5, -84, 42.8, 2.4, 4), P(22, -96, 43.2), P(15, -108, 43.4), P(17, -122, 43),
    P(10, -136, 42.2), P(2, -150, 41.4), P(0, -166, 40.5), P(-2, -182, 39.6), LAKE]);
  path('river', '暗河', 1, [LAKE, P(-14, -214, 39.3), P(-20, -232, 39.8), P(-14, -250, 40.2), P(-20, -268, 40.6), P(-20, -282, 41), P(-22, -293.5, 41.1)]);
  path('pavilion', '听松道', 1, [P(-127, -127, 50.2, 2, 3.2), P(-122, -126.5, 51.2, 2, 3.3), P(-115, -126.5, 54, 2.2, 3.6), P(-104, -130, 57.5, 2.4, 4), P(-92, -140, 59.5), P(-80, -152, 61.5), P(-70, -166, 63),
    P(-62, -182, 65.5), P(-56, -196, 67.5), P(-48, -206, 69.1)]);
  room(-70, -166, 63, 7, 6, 6.5, 0.5);                         // 滴水厅

  // ---------------------------------------------------------------- down to the sea
  path('thousand', '千回梯', 0, [P(31, -270, 80.2, 3.2, 8), P(22, -281, 77), P(8, -290, 72), P(-6, -294, 66.5), ...helix(-22, -304, 10.5, 60, 840, 62, 17),
    P(-33, -316, 13.5), P(-28, -330, 7.5), P(-21, -342, 3.2), P(-15, -354, 2.6), P(-16, -365, 2.1, 2.4, 4), P(-17, -380, 1.5, 2.3, 3.8)]);
  room(-15, -354, 2.6, 9, 8, 8, 0.3);                          // 潮音洞

  // ---------------------------------------------------------------- level 3 and 4: under the summit
  const FORK = P(80, -210, 132);
  path('gully', '溪谷道', 3, [P(64, -151.5, 113, 2.1, 3.4), P(64.1, -155.5, 115.1, 2.1, 3.4), P(64.3, -159.5, 117, 2.2, 3.6), P(64.7, -164.5, 118.8, 2.3, 3.8), P(66, -174, 121), P(72, -186, 124), P(78, -198, 128), FORK]);
  room(80, -210, 132, 5.5, 5.5, 6);                            // 三岔洞
  path('cloud', '盘云梯', 4, [FORK, P(70, -211, 133.5), P(61, -207, 135), ...helix(50, -204, 9, 0, 630, 135.5, 158.5), P(60, -214, 159.3), P(68, -219, 160)]);
  room(68, -219, 160, 9, 8, 11, 0.2);                          // 天光厅
  tubes.push({ ax: 68, ay: 167, az: -219, bx: 68, by: 192, bz: -219, ra: 2.3, rb: 2.5, ha: 0, hb: 0, round: true });
  path('high', '高廊', 3, [FORK, P(88, -224, 126), P(84, -240, 119.5), P(70, -252, 112), P(54, -254, 105.5), P(42, -249, 100), P(36, -248, 98), P(24, -248, 98),
    P(12, -246, 95.5), P(0, -241, 90), P(-10, -237, 85), P(-21, -234, 80.5)]);
  solids.push({ kind: 'slab', x: 30, y: 98, z: -248, r: 6.8, h: 1.2, w: 1.7, yaw: 0 });           // the rock bridge over the rift
  path('landing', '一线天栈台', 3, [P(22, -247, 98, 2.1, 3.6), P(26.2, -243, 98, 2.2, 3.8)], true);

  // ---------------------------------------------------------------- the well between the east gallery and the dark river
  path('wellHead', '深井口', 2, [P(-9.5, -248.8, 74.9, 2.1, 3.8), P(-13.8, -251.2, 75.2, 2.2, 3.8)], true);
  tubes.push({ ax: -15.2, ay: 78, az: -251.8, bx: -15.2, by: 43.2, bz: -251.8, ra: 1.7, rb: 1.8, ha: 0, hb: 0, round: true });

  // ---------------------------------------------------------------- stalagmites, columns and boulders that shape the halls
  cone(-29, -229, 72.6, 1.5, 5.5); cone(-29, -229, 88.2, 1.6, -7);                  // a column in the great hall
  cone(-41.6, -229.9, 72.7, 1.1, 3.2); cone(-25, -237, 72.6, 0.9, 2.4); cone(-38, -239, 72.8, 1.3, 4);
  cone(-22, -221, 72.6, 1, 2.6); cone(-33, -222, 87.5, 1.2, -5); cone(-40, -234, 87.6, 1, -4);
  cone(6, -204, 38.4, 1.2, 3.4); cone(-12, -193, 38.4, 1, 2.8); cone(-9, -207, 50.2, 1.3, -5.5); cone(1, -196, 50.4, 1.1, -4.5);
  cone(-17, -351, 2.4, 0.9, 2.4); cone(-11, -358, 10.4, 1, -3.6);
  cone(64, -223, 159.8, 1, 2.8); cone(73, -215, 159.8, 0.8, 2.2);
  cone(125, -275, 76.3, 0.9, 2.6); cone(118, -269, 84.3, 0.9, -3);
  cone(-74.5, -162, 62.8, 0.8, 2.2); cone(-66, -169.5, 69.3, 0.8, -2.6);
  solids.push({ kind: 'ball', x: 30.8, y: 81.2, z: -236, r: 1.9, h: 1.5 }, { kind: 'ball', x: 28.6, y: 80.6, z: -265, r: 1.5, h: 1.2 });

  const mouths: Mouth[] = [
    { id: 'main', name: '回声洞·大洞口', blurb: '山腰西北面的大洞口，登顶步道经过这里', x: -77, z: -240, y: 75.3 },
    { id: 'fall', name: '水帘洞口', blurb: '藏在瀑布背后，要从水潭游过去', x: 21.2, z: -73, y: 41.6 },
    { id: 'tide', name: '潮音洞口', blurb: '北岸礁石滩上的海蚀洞', x: -16.6, z: -373, y: 2 },
    { id: 'pine', name: '听松洞口', blurb: '半山亭西边陡坡上的小洞', x: -119.5, z: -126.5, y: 52.2 },
    { id: 'gully', name: '溪谷洞口', blurb: '云索桥下溪谷的尽头', x: 64.4, z: -160.5, y: 117.4 },
    { id: 'east', name: '东坡洞口', blurb: '东坡山肩上的小洞，望得见长浪滩', x: 220.5, z: -244, y: 66.1 },
    { id: 'sky', name: '峰顶天井', blurb: '峰顶东北侧的竖井，有长梯直通洞里', x: 68, z: -219, y: 184, shaft: true },
  ];
  const places: CavePlace[] = [
    { id: 'hall', name: '回声大厅', x: -34, y: 73, z: -232, r: 19, blurb: '洞里最大的石厅，几条路都从这里分出去' },
    { id: 'rift', name: '一线天', x: 30, y: 82, z: -250, r: 22, blurb: '三十多米高的石缝，头顶有一道石桥' },
    { id: 'bridge', name: '飞石桥', x: 30, y: 98, z: -248, r: 9, blurb: '横跨一线天的天然石桥' },
    { id: 'lake', name: '镜湖', x: -2, y: 39, z: -198, r: 22, blurb: '一道水从洞顶落进湖心，满壁萤光映在水里' },
    { id: 'tide', name: '潮音洞', x: -15, y: 3, z: -354, r: 13, blurb: '听得见海浪声的海蚀洞' },
    { id: 'drip', name: '滴水厅', x: -70, y: 63, z: -166, r: 10 },
    { id: 'fork', name: '三岔洞', x: 80, y: 132, z: -210, r: 8 },
    { id: 'skyHall', name: '天光厅', x: 68, y: 160, z: -219, r: 12, blurb: '阳光从头顶的天井照下来' },
    { id: 'crystal', name: '晶洞', x: 121, y: 76.5, z: -274, r: 11, blurb: '长满发光水晶的小洞' },
    { id: 'crystalNook', name: '晶洞深处', x: 114, y: 75, z: -294, r: 8 },
    { id: 'dragon', name: '盘龙道', x: -38, y: 56, z: -206, r: 15 },
    { id: 'thousand', name: '千回梯', x: -22, y: 40, z: -304, r: 16 },
    { id: 'cloud', name: '盘云梯', x: 50, y: 147, z: -204, r: 14 },
    { id: 'well', name: '深井', x: -15.2, y: 60, z: -251.8, r: 5 },
  ];
  const ladders: LadderDef[] = [
    { id: 'balcony', top: [-16.5, 82.2, -235.2], dir: [-0.96, 0.27] },
    { id: 'rift', top: [23.4, 98, -245.7], dir: [0.72, 0.69] },
    { id: 'well', top: [-12.6, 75.2, -250.5], dir: [-0.89, -0.45] },
    { id: 'sky', top: [68, 184, -219], dir: [1, 0], shaft: true },
  ];
  const waters: CaveWater[] = [
    { id: 'lake', x: -2, z: -198.5, level: 39.02, rx: 26, rz: 19, yaw: -0.3 },
    { id: 'tide', x: -15, z: -354, level: 2.98, rx: 12, rz: 11, yaw: 0.3 },
    { id: 'fall', x: 20.6, z: -69.5, level: 41.75, rx: 4.5, rz: 6, yaw: 0, hidden: true },      // the plunge pool reaches in under the fall
  ];
  const glows: Glow[] = [
    // crystals: 晶洞 and its nook, a few by the lake and along the dark river
    { kind: 'crystal', x: 127, y: 77, z: -275, r: 1.1, hue: 0.52 }, { kind: 'crystal', x: 117.5, y: 77, z: -268, r: 0.9, hue: 0.73 }, { kind: 'crystal', x: 124, y: 77, z: -266.5, r: 0.8, hue: 0.5 },
    { kind: 'crystal', x: 119, y: 77, z: -277.5, r: 1, hue: 0.6 }, { kind: 'crystal', x: 112, y: 75.4, z: -297.5, r: 1.3, hue: 0.72 }, { kind: 'crystal', x: 117, y: 75.4, z: -295.5, r: 0.9, hue: 0.52 },
    { kind: 'crystal', x: 110.5, y: 75.4, z: -292, r: 0.8, hue: 0.62 },
    { kind: 'crystal', x: -17, y: 39, z: -203, r: 1, hue: 0.5 }, { kind: 'crystal', x: 12, y: 39, z: -189, r: 1.2, hue: 0.54 }, { kind: 'crystal', x: 4, y: 39, z: -210, r: 0.9, hue: 0.46 },
    { kind: 'crystal', x: -8, y: 39, z: -189.5, r: 0.7, hue: 0.58 },
    { kind: 'crystal', x: -21.5, y: 40.2, z: -233, r: 0.7, hue: 0.5 }, { kind: 'crystal', x: -12.5, y: 40.6, z: -252, r: 0.6, hue: 0.56 }, { kind: 'crystal', x: -21.5, y: 41, z: -270, r: 0.7, hue: 0.48 },
    { kind: 'crystal', x: 16, y: 43.6, z: -112, r: 0.6, hue: 0.5 }, { kind: 'crystal', x: 4, y: 41.8, z: -147, r: 0.6, hue: 0.55 },
    // glow-worms on the ceilings
    { kind: 'worms', x: -2, y: 49, z: -199, r: 13 }, { kind: 'worms', x: -15, y: 9.5, z: -354, r: 7 }, { kind: 'worms', x: -17, y: 43.6, z: -241, r: 5 },
    { kind: 'worms', x: -70, y: 68.6, z: -166, r: 5 }, { kind: 'worms', x: 30, y: 108, z: -256, r: 6 }, { kind: 'worms', x: 30, y: 110, z: -242, r: 7 },
    { kind: 'worms', x: 21, y: 46, z: -99, r: 4.5 }, { kind: 'worms', x: 16.5, y: 46, z: -121, r: 4.5 }, { kind: 'worms', x: 7, y: 45, z: -141, r: 4.5 }, { kind: 'worms', x: -0.5, y: 43.8, z: -163, r: 4.5 }, { kind: 'worms', x: -20, y: 43.8, z: -275, r: 4.5 },
    // daylight down the shaft
    { kind: 'sky', x: 68, y: 176, z: -219, r: 2.3 },
  ];
  // torches the passages do not get by themselves: up the walls of 一线天, by the ladder and the stone bridge
  for (const [x, z, y] of [[30, -264, 90], [30, -257, 101], [29.7, -240, 101], [30, -251, 91.5], [29.5, -233, 92], [30.5, -262, 104]]) glows.push({ kind: 'torch', x, y, z, r: 1 });
  const signs: CaveSign[] = [
    { x: -34, z: -232, y: 72.8, boards: [{ text: '大洞口', path: 'main', way: -1 }, { text: '一线天 · 晶洞', path: 'eastGallery', way: 1 }, { text: '盘龙道 · 镜湖', path: 'dragon', way: 1 }] },
    { x: -48, z: -206, y: 69, boards: [{ text: '听松洞口', path: 'pavilion', way: -1 }, { text: '回声大厅', path: 'dragon', way: -1 }, { text: '镜湖', path: 'dragon', way: 1 }] },
    { x: -21.5, z: -195.3, y: 39.4, boards: [{ text: '回声大厅', path: 'dragon', way: -1 }, { text: '水帘洞 · 暗河', path: 'dragon', way: 1 }] },
    { x: 31, z: -262, y: 81, boards: [{ text: '回声大厅', path: 'eastGallery', way: -1 }, { text: '晶洞 · 东坡', path: 'eastPassage', way: 1 }, { text: '千回梯 · 北岸', path: 'thousand', way: 1 }] },
    { x: 122, z: -272, y: 76.5, boards: [{ text: '一线天', path: 'eastPassage', way: -1 }, { text: '东坡洞口', path: 'eastPassage', way: 1 }, { text: '晶洞深处', path: 'nook', way: 1 }] },
    { x: 80, z: -210, y: 132, boards: [{ text: '溪谷洞口', path: 'gully', way: -1 }, { text: '天光厅 · 峰顶', path: 'cloud', way: 1 }, { text: '飞石桥', path: 'high', way: 1 }] },
    { x: -22, z: -293.5, y: 41.1, boards: [{ text: '镜湖', path: 'river', way: -1 }, { text: '潮音洞 · 北岸', path: 'thousand', way: 1 }, { text: '一线天', path: 'thousand', way: -1 }] },
  ];
  // the lake level is lit by crystals and glow-worms alone
  const dark: [string, number, number][] = [['river', 0, 1e4], ['fall', 55, 1e4], ['nook', 0, 1e4]];
  // ---------------------------------------------------------------- bays in the walls of the passages, where the dripstone has room; on the steep stairs they are raised ledges
  const bays: Room[] = [];
  for (const p of paths) {
    if (['rift', 'landing', 'wellHead', 'nook'].includes(p.id)) continue;
    let s = 0, next = 9, side = 1;
    for (let i = 1; i < p.pts.length - 1; i++) {
      const a = p.pts[i], b = p.pts[i - 1], c = p.pts[i + 1], run = Math.hypot(c.x - b.x, c.z - b.z) || 1, slope = Math.abs(c.y - b.y) / run;
      s += Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      if (s < next || a.r > 3.3 || a.r < 2.35 || a.h > 6 || (p.id === 'cloud' && a.y > 152)) continue;
      for (const k of [side, -side]) {
        const f = (n: number) => { const v = Math.sin(s * 12.9898 + i * 78.233 + n * 37.7) * 43758.5453; return v - Math.floor(v); };       // the same every time
        const rx = 2.1 + f(1) * 1.1, rz = 2 + f(2) * 0.7, h = a.h * (0.95 + f(3) * 0.55), off = a.r + 0.7 + f(4) * 0.7, x = a.x + ((c.z - b.z) / run) * k * off, z = a.z - ((c.x - b.x) / run) * k * off, y = a.y + (slope > 0.2 ? 0.9 : 0.05), R = Math.max(rx, rz);
        // clear of everything that is not this stretch of passage: other levels, halls, ladders, the open hillside
        const apart = (d: number, y0: number, y1: number) => d > R + 2.6 || y - 3.2 > y1 || y + h + 3.2 < y0;
        if (!tubes.every((t) => { const ex = t.bx - t.ax, ez = t.bz - t.az, u = Math.max(0, Math.min(1, ((x - t.ax) * ex + (z - t.az) * ez) / (ex * ex + ez * ez || 1))); return (Math.hypot(t.ax - a.x, t.ay - a.y, t.az - a.z) < 9 && Math.hypot(t.bx - a.x, t.by - a.y, t.bz - a.z) < 9 && !t.round) || apart(Math.hypot(t.ax + ex * u - x, t.az + ez * u - z) - Math.max(t.ra, t.rb), Math.min(t.ay, t.by), Math.max(t.ay + t.ha, t.by + t.hb)); })) continue;
        if (![...rooms, ...bays].every((q) => apart(Math.hypot(q.x - x, q.z - z) - Math.max(q.rx, q.rz) + 1.6, q.y, q.y + q.h))) continue;
        if (mouths.some((m) => Math.hypot(m.x - x, m.z - z) < 30) || ladders.some((l) => Math.hypot(l.top[0] - x, l.top[2] - z) < 9) || solids.some((q) => Math.hypot(q.x - x, q.z - z) < R + q.r + 1 && Math.abs(q.y - y) < 8)) continue;
        bays.push({ x, y, z, rx, rz, h, yaw: Math.atan2(c.z - b.z, c.x - b.x) });
        side = -k; next = s + 7 + f(5) * 7;
        break;
      }
    }
  }
  rooms.push(...bays);
  // what each passage is known for; amounts are per 10 m
  const dress: Dress[] = [
    { path: 'main', from: 0, to: 60, hang: 1.6, mite: 0.8, column: 0.7, straws: 0.3, curtain: 0.5, flow: 0.7, pool: 0, rock: 1.6, rubble: 1.2 },
    { path: 'eastGallery', from: 8, to: 1e4, hang: 1.6, mite: 0.8, column: 0.3, straws: 0.4, curtain: 2.6, flow: 0.7, pool: 0.2, rock: 0.5, rubble: 0.5 },                 // 石幔廊
    { path: 'rift', from: 0, to: 1e4, hang: 3, mite: 0.8, column: 0, straws: 1, curtain: 1, flow: 2, pool: 0.3, rock: 1.2, rubble: 1 },
    { path: 'eastPassage', from: 8, to: 88, hang: 2, mite: 1.6, column: 2.6, straws: 0.4, curtain: 0.4, flow: 0.6, pool: 0.2, rock: 0.5, rubble: 0.6 },               // 石柱林
    { path: 'eastPassage', from: 100, to: 185, hang: 2, mite: 0.8, column: 0.4, straws: 3.4, curtain: 0.3, flow: 0.5, pool: 1.1, rock: 0.4, rubble: 0.4 },             // 细管石和小水池
    { path: 'eastPassage', from: 185, to: 1e4, hang: 1.2, mite: 0.5, column: 0.3, straws: 0.4, curtain: 0.3, flow: 0.6, pool: 0, rock: 1.4, rubble: 1.3 },
    { path: 'nook', from: 0, to: 1e4, hang: 1.2, mite: 0.5, column: 0.3, straws: 0.8, curtain: 0.6, flow: 0.4, pool: 0, rock: 0.4, rubble: 0.4 },
    { path: 'dragon', from: 10, to: 1e4, hang: 2.6, mite: 1, column: 0.5, straws: 0.7, curtain: 0.7, flow: 2, pool: 0, rock: 0.5, rubble: 0.6 },                         // 流石瀑
    { path: 'fall', from: 14, to: 1e4, hang: 2.4, mite: 1, column: 0.4, straws: 1.6, curtain: 0.5, flow: 1, pool: 1.1, rock: 0.7, rubble: 0.6 },
    { path: 'river', from: 0, to: 1e4, hang: 2.6, mite: 1.2, column: 0.6, straws: 2, curtain: 0.7, flow: 0.8, pool: 1.3, rock: 0.5, rubble: 0.4 },
    { path: 'pavilion', from: 8, to: 1e4, hang: 2.2, mite: 1, column: 0.8, straws: 0.9, curtain: 1, flow: 1, pool: 0.5, rock: 0.9, rubble: 0.8 },
    { path: 'thousand', from: 4, to: 1e4, hang: 3.2, mite: 1.4, column: 0.6, straws: 0.7, curtain: 0.9, flow: 0.8, pool: 0.1, rock: 0.6, rubble: 0.7 },
    { path: 'gully', from: 6, to: 1e4, hang: 2.4, mite: 1.1, column: 0.9, straws: 0.4, curtain: 0.5, flow: 0.8, pool: 0, rock: 1.8, rubble: 1.6 },
    { path: 'cloud', from: 4, to: 1e4, hang: 2.2, mite: 1, column: 0.7, straws: 1.4, curtain: 1.6, flow: 0.9, pool: 0, rock: 0.4, rubble: 0.4 },
    { path: 'high', from: 4, to: 1e4, hang: 2.4, mite: 1.2, column: 1.5, straws: 0.8, curtain: 0.8, flow: 1.1, pool: 0.2, rock: 0.6, rubble: 0.6 },
  ];
  // pockets of small crystals in the walls of the long stairs
  const geodes: Geode[] = [{ path: 'thousand', from: 26, every: 24, hue: 0.78 }, { path: 'cloud', from: 12, every: 19, hue: 0.11 }, { path: 'dragon', from: 40, every: 34, hue: 0.47 }, { path: 'high', from: 24, every: 36, hue: 0.92 }];
  // old pictures on the rock: where on a path (metres along it), which wall, which picture
  const murals: Mural[] = [{ path: 'main', at: 23, side: 1, picture: 0, w: 4.4 }, { path: 'pavilion', at: 62, side: -1, picture: 1, w: 3.6 }, { path: 'eastPassage', at: 58, side: 1, picture: 2, w: 4 }, { path: 'gully', at: 26, side: -1, picture: 3, w: 3.4 }];
  // where a chest stands (src/game/items/Chests.ts): the ground there stays free
  const clear: [number, number, number][] = [[-22.5, 39.5, -194.3], [111.6, 74.9, -296.2], [29.6, 98, -249.3], [-16.4, 40.3, -256.2]];
  return { clear, tubes, rooms, solids, paths, mouths, places, ladders, waters, glows, dark, signs, bays, dress, geodes, murals,
    fall: { x: 1, z: -202.5, level: 39.02 },
    crystalRooms: [{ x: 122, z: -272, y: 76.5, r: 12, beams: 17, clusters: 34 }, { x: 114, z: -294, y: 75, r: 7.5, beams: 7, clusters: 16 }],
    fungi: [{ path: 'river', from: 12, to: 96, every: 4.5, hue: 0.46 }, { path: 'fall', from: 58, to: 134, every: 6, hue: 0.56 }, { path: 'pavilion', from: 58, to: 84, every: 3.5, hue: 0.42 }, { path: 'thousand', from: 70, to: 230, every: 17, hue: 0.72 }],
  };
}
