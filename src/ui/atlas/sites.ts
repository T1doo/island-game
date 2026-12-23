import type { WorldMeta } from '../../core/Assets';
import { LANES } from '../../world/village/plan';
import { POIS, TRAILS, VILLA_SITES, ZONES, type PlanPoint } from '../../world/plan';
import { track as coaster } from '../../world/park/track';
import { beside, LENGTH, ropeAt } from '../../world/cable/line';
import { ENDS, railAt } from '../../world/rail/line';
import { out as mangrove, BRIDGE, HIDE, LANDING, RAMP, WALK as BOARDS } from '../../world/mangrove/plan';
import { out as turtles, WALK as TURTLE_WALK } from '../../world/turtles/plan';
import { ARM, HUT, out as mirror, WALK as MIRROR_WALK } from '../../world/mirror/plan';
import { LAGOON } from '../../world/Harbor';
import { JETTY as LAKE_JETTY } from '../../world/Lake';
import { forestWays, lakeLanding } from '../../world/waysGround';
import { toWorld, VILLAS } from '../../villa/sites';
import { JETTY } from '../../game/sail/Sail';

export type SiteKind =
  | 'spawn' | 'camp' | 'village' | 'building' | 'viewpoint' | 'landmark' | 'water' | 'waterfall' | 'cave' | 'caveMouth' | 'summit'
  | 'bridge' | 'boat' | 'dock' | 'lighthouse' | 'villa' | 'chest' | 'chestOpen' | 'car' | 'heli' | 'speedboat' | 'station' | 'train' | 'cable' | 'bike' | 'write' | 'horse'
  | 'fair' | 'ferris' | 'coaster' | 'carousel' | 'bumper' | 'home';

/** A place drawn on the atlas with an icon. */
export interface AtlasSite {
  id: string;
  name: string;
  kind: SiteKind;
  x: number; z: number;
  blurb?: string;
  /** 0 = always shown large … 3 = only a dot until the map is zoomed in. */
  rank: number;
}

interface KindDef {
  /** Name in the legend. */
  label: string;
  color: string;
  /** SVG path data for a 24×24 box. */
  d: string;
  /** Draw the path as a 2 px line instead of filling it. */
  line?: boolean;
  rank: number;
}

export const KINDS: Record<SiteKind, KindDef> = {
  spawn: { label: '出发点', color: '#d9573f', rank: 0, d: 'M6 3h2v18H6z M9 4.5h9.5l-2.8 3.5 2.8 3.5H9z' },
  summit: { label: '山顶', color: '#7b5a3c', rank: 0, d: 'M1.5 20 9 6.5l3.6 6.2 2.4-3.6L22.5 20z M9 9.6l-1.9 3.5 1.9-1.1 1.9 1.1z' },
  village: { label: '村落集市', color: '#a2552d', rank: 1, d: 'M2 12.2 7.5 7l5.5 5.2V20H2z M5.8 20v-4h3.4v4z M14.5 12.4l3.5-3.6 4 4V20h-7.5z' },
  camp: { label: '营地', color: '#b3622a', rank: 1, d: 'M12 3.5 2.5 20h19z M12 11.5 9 20h6z' },
  viewpoint: { label: '观景点', color: '#7a4f9a', rank: 1, d: 'M12 2.5l.9 2.3c2.2 2.1 5 3.5 8.6 4.2v1.6h-3V19H20v2H4v-2h1.5v-8.4h-3V9c3.600-.7 6.400-2.100 8.600-4.200z M7.800 10.600V19h8.400v-8.400z' },
  waterfall: { label: '瀑布', color: '#2f7fa6', rank: 1, line: true, d: 'M7.5 3v8 M12 3v11 M16.500 3v8 M3.500 18.500c1.900-1.900 3.800-1.900 5.700 0s3.800 1.900 5.700 0 3.700-1.900 5.600 0' },
  cave: { label: '洞穴', color: '#5b5148', rank: 1, d: 'M2.500 20.500v-7a9.500 9.500 0 0 1 19 0v7h-5.300v-6.200a4.200 4.200 0 0 0-8.400 0v6.200z' },
  caveMouth: { label: '其他洞口', color: '#5b5148', rank: 3, d: 'M5 20v-5.500a7 7 0 0 1 14 0V20h-4.200v-5a2.800 2.800 0 0 0-5.600 0v5z' },
  lighthouse: { label: '灯塔', color: '#c2452f', rank: 1, d: 'M9.800 3h4.400v3.200H9.800z M10 7.500h4l1.700 11.500H8.300z M6 20h12v1.800H6z M3 3.800l4 1.200-4 1.200z M21 3.800l-4 1.200 4 1.200z' },
  landmark: { label: '地标', color: '#b8801c', rank: 2, d: 'M12 2.600l2.700 6.100 6.600.700-4.900 4.400 1.400 6.500L12 17l-5.800 3.300 1.400-6.500-4.900-4.400 6.600-.700z' },
  building: { label: '小屋', color: '#8a5a2b', rank: 2, d: 'M2.500 11.800 12 3.800l9.500 8H19V20H5v-8.200z M10 20v-5h4v5z' },
  villa: { label: '别墅', color: '#c9781e', rank: 2, d: 'M2 11 12 3.500 22 11h-2.200v9.500H4.200V11z M7 13h4v3.500H7z M13.500 13h3.500v7.500h-3.500z' },
  water: { label: '戏水点', color: '#2f7fa6', rank: 2, line: true, d: 'M3 8c2-2 4-2 6 0s4 2 6 0 4-2 6 0 M3 13c2-2 4-2 6 0s4 2 6 0 4-2 6 0 M3 18c2-2 4-2 6 0s4 2 6 0 4-2 6 0' },
  bridge: { label: '桥', color: '#8a5a2b', rank: 2, line: true, d: 'M2 7.500c5.500 5 14.500 5 20 0 M2 13c5.500 4 14.500 4 20 0 M7 10.200v5 M12 11.200v5.500 M17 10.200v5' },
  boat: { label: '船', color: '#2f6f8f', rank: 2, d: 'M11 2.800V15H4.500z M12.800 5.500c3 2.400 4.600 5.600 5 9.500h-5z M2.800 16.800h18.400l-2.600 4.400H5.400z' },
  dock: { label: '码头', color: '#2f6f8f', rank: 2, line: true, d: 'M12 7.500V20 M12 20c-4.200 0-7-2.600-7-6 M12 20c4.200 0 7-2.600 7-6 M8.500 11h7 M12 3.200a2.100 2.100 0 1 0 0 4.200 2.100 2.100 0 0 0 0-4.200' },
  car: { label: '越野车', color: '#d9661f', rank: 2, d: 'M2.5 16.200v-3.700l2.300-.600 1.700-4.400h9l2.700 4.400 3.300 1v3.300h-1.300a2.900 2.900 0 0 0-5.800 0H9.800a2.900 2.900 0 0 0-5.800 0z M8.200 9.300 7.100 12h4.100V9.300z M12.800 9.300V12h4.300l-1.600-2.700z M6.900 14.500a1.900 1.900 0 1 0 0 3.800 1.900 1.900 0 0 0 0-3.800z M17.300 14.500a1.900 1.900 0 1 0 0 3.800 1.900 1.900 0 0 0 0-3.800z' },
  bike: { label: '自行车', color: '#2f8f7a', rank: 2, line: true, d: 'M5.8 12.600a3.900 3.900 0 1 0 0 7.800 3.900 3.900 0 0 0 0-7.800 M18.200 12.600a3.900 3.900 0 1 0 0 7.800 3.900 3.900 0 0 0 0-7.800 M5.800 16.500 9 9.500h6.500l-3.700 7H5.800 M9 9.500l2.800 7 M18.200 16.500 14.700 5.800h3 M7 7.200h4' },
  horse: { label: '骑马', color: '#8c5a35', rank: 2, d: 'M13.200 1.800l1.900 2.700c3.700 1.700 5.600 5.200 5.600 9.700V21.500H8.300c0-3.300 1.300-5.200 3.900-7l-.900-.700c-1.500.900-2.700 1.400-4.300 1.600l-1.400 1.500-2.500-1.400.200-2.500 3.700-5.400c1-1.700 2.300-2.800 4.200-3.200z M10.800 7.300a1 1 0 1 0 0 2 1 1 0 0 0 0-2z' },
  write: { label: '沙滩写字', color: '#b07a35', rank: 2, d: 'M17.200 2.600l3.800 3.800-1.900 1.900-3.800-3.800z M14.300 5.500l3.800 3.800L9.400 18l-5 1.200 1.200-5z M11 20.500c2-1.600 3.700-1.600 5.500-.400 1.500 1 2.900.900 4.500-.300v1.900c-1.800 1.100-3.600 1.100-5.400 0-1.500-.900-2.800-.800-4.600.300z' },
  heli: { label: '直升机', color: '#3f6fb5', rank: 2, d: 'M3 5h18v1.600h-8.200v1.900c3.600.300 6.200 2.600 6.700 6.300H13l-5.500-2.800H3.500L2.200 8.200h1.600l1.200 2.200h3.200c.700-1 1.700-1.600 3-1.800V6.600H3z M14.300 10.400v2.800h3.300c-.500-1.500-1.600-2.500-3.300-2.800z M7 18.200h11.500l1.700-1.200.9 1.300-2.100 1.500H7z M10 15.500h1.600v3H10z M15 15.500h1.600v3H15z' },
  station: { label: '火车站', color: '#8c3324', rank: 2, d: 'M6 3.500h12v2.200h-1v9.300a3 3 0 0 1-2 2.800l1.900 3.200h-2.500L12.900 18.200h-1.800l-1.500 2.800H7.100L9 17.800A3 3 0 0 1 7 15V5.700H6z M9 8v4h6V8z M12 13.400a1.300 1.300 0 1 0 0 2.600 1.300 1.300 0 0 0 0-2.600z' },
  cable: { label: '缆车站', color: '#2b7a80', rank: 2, d: 'M1.500 7.200 22.200 3.300l.300 1.500L13 6.600V9h6.500v11.500h-15V9H11V7L1.800 8.700z M6.500 11v4.500h4.700V11z M12.800 11v4.500h4.700V11z' },
  train: { label: '小火车', color: '#c2352b', rank: 2, d: 'M6 3.500h12v2.200h-1v9.300a3 3 0 0 1-2 2.800l1.900 3.200h-2.500L12.900 18.200h-1.800l-1.500 2.800H7.100L9 17.800A3 3 0 0 1 7 15V5.700H6z M9 8v4h6V8z M12 13.400a1.300 1.300 0 1 0 0 2.600 1.300 1.300 0 0 0 0-2.600z' },
  fair: { label: '游乐园', color: '#d2466e', rank: 1, d: 'M11.300 2h4.700l-1.500 1.500L16 5h-3.200v1.400c2.600 2.600 5.400 4 8.700 4.600V13h-19v-2c3.400-.600 6.200-2 8.800-4.600z M4 14.300h4.500L7 21.500H4z M10 14.300h4l1.300 7.200H8.700z M15.500 14.300H20v7.200h-3z' },
  ferris: { label: '摩天轮', color: '#1f8f94', rank: 3, line: true, d: 'M12 2.500a7.300 7.300 0 1 0 0 14.600 7.300 7.300 0 0 0 0-14.600 M4.700 9.800h14.600 M12 2.500v14.600 M6.900 4.700l10.200 10.200 M17.100 4.700 6.900 14.900 M12 9.800 7.500 21.500 M12 9.800l4.500 11.700 M5.500 21.500h13' },
  coaster: { label: '过山车', color: '#c2352b', rank: 3, line: true, d: 'M1.500 18.500C6 18.500 6 4.500 9.500 4.500s2.700 12 6.200 12 3.300-6.500 6.800-6.500 M5.200 21.500v-6 M9.500 21.500V8 M14 21.500V18.500 M19 21.500V14' },
  carousel: { label: '旋转木马', color: '#c9781e', rank: 3, d: 'M12 1.500 2.500 7.800V10h19V7.800z M11.200 10h1.600v9h-1.600z M5.400 11h1.200v7.500H5.400z M17.400 11h1.200v7.500h-1.200z M3.800 13.200h4.600v2.300H3.800z M15.600 14.600h4.600v2.300h-4.600z M3 19.300h18v2.300H3z' },
  bumper: { label: '碰碰车', color: '#2f6fb0', rank: 3, d: 'M17 2.500h1.400V12H17z M3.600 12.300 6.300 7.500h4.400l1.700 4.800h6.800c1.500 0 2.300 1 2.300 2.700h-19c0-1.500.200-2.200 1.100-2.700z M1.500 16h21v4h-21z' },
  speedboat: { label: '快艇', color: '#1c8fa8', rank: 2, d: 'M2 13.500h20l-3.200 5H5.500z M9.500 12.300l2-4.300h4.200l3.300 4.300z M4 11.200h3.500v1.100H4z M2.500 20.300c1.600-1.100 3.100-1.100 4.700 0s3.200 1.100 4.800 0 3.200-1.100 4.800 0 3.100 1.100 4.700 0v1.700c-1.600 1.100-3.100 1.100-4.700 0s-3.200-1.100-4.800 0-3.200 1.100-4.800 0-3.100-1.100-4.700 0z' },
  home: { label: '我的家', color: '#d2574a', rank: 1, d: 'M2 11.6 12 3l10 8.600h-2.800V20.500H4.800V11.600z M12 18.200c-2.600-1.900-4.200-3.300-4.200-5.100a2.200 2.200 0 0 1 4.200-1 2.200 2.200 0 0 1 4.200 1c0 1.800-1.600 3.200-4.200 5.100z' },
  chest: { label: '宝箱', color: '#b5472f', rank: 3, d: '' },
  chestOpen: { label: '已开的宝箱', color: '#8c8068', rank: 3, d: 'M4 10.500a4.500 4.500 0 0 1 4.500-4.500h7a4.500 4.500 0 0 1 4.500 4.500v.800H4z M4 12.800h6.300v2.200h3.400v-2.200H20V19H4z' },
};

/** One line for places the plan leaves without a description. */
const BLURB: Record<string, string> = {
  spawn: '旅程开始的地方，月牙湾的白沙滩',
  camp: '火塘边可以歇歇脚',
  pier: '伸进海里的木栈桥和小渔屋',
  islet: '泻湖中间的小沙洲，沙子里好像埋着什么',
  clearing: '雨林深处的一片草地，几条小路在这里交会',
};
/** Places whose icon says more than the plan's general kind. */
const KIND_BY_ID: Record<string, SiteKind> = { stationHamlet: 'station', stationTea: 'station', stationSurf: 'station', cableTop: 'cable', cableLow: 'cable', ranch: 'horse', park: 'fair', parkCarousel: 'carousel', parkWheel: 'ferris', parkArena: 'bumper', parkCoaster: 'coaster', lighthouse: 'lighthouse', lagoonDock: 'dock', caveTide: 'caveMouth', cavePine: 'caveMouth', caveGully: 'caveMouth', caveEast: 'caveMouth', caveSky: 'caveMouth' };

export interface AtlasTrail { id: string; name: string; color: string; pts: number[][]; length: number }
const TRAIL_COLOR: Record<string, string> = {
  main: '#8a3b24', summit: '#c2452f', pool: '#2f7fa6', east: '#bf7a1c', cliffs: '#7a4f9a', lagoon: '#1f8a7a', pier: '#6b5335', forest: '#c2447e', lake: '#3f7f4a', lakeside: '#2f86a0', river: '#2f7fa6', cliffTop: '#7a4f9a', shore: '#3d6f86', seaFall: '#2f7fa6', seaFallTop: '#7a4f9a', springs: '#2f8fa0', railway: '#5a2a20', cableTop: '#c2452f', cableLow: '#2f8fa0', cable: '#2b7a80', flowers: '#c8452a', mangrove: '#3f7f4a', teaHill: '#4f7a2c', teaNorth: '#4f7a2c', pottery: '#a2552d', turtles: '#b07a2c', turtleUp: '#b07a2c', coastWest: '#c25a3c', coastNorth: '#3d6f86', garden: '#4f7a2f', orchard: '#4f7a2f', canopy: '#2f7d4f', canopyFoot: '#6f8f3a', ranch: '#8c5a35', bridle: '#b07a2c', mirror: '#2f8fa0', park: '#d2466e', parkWheel: '#1f8f94', parkArena: '#2f6fb0', parkCoaster: '#c2352b', parkTrack: '#c2352b',
  ...Object.fromEntries(LANES.map((id) => [id, '#a5562e'])),
};

/** Everything standing on the island that the map should mark, read from the master plan. */
export function collectSites(meta: WorldMeta): AtlasSite[] {
  const out: AtlasSite[] = [];
  for (const p of POIS) {
    if (!p.built) continue;                      // planned but not standing yet: nothing to visit
    const kind = KIND_BY_ID[p.id] ?? (p.kind as SiteKind);
    out.push({ id: p.id, name: p.name, kind, x: p.x, z: p.z, blurb: p.blurb ?? BLURB[p.id], rank: KINDS[kind]?.rank ?? 2 });
  }
  const fall = meta.landmarks.fall;
  out.push({ id: 'fall', name: '瀑布', kind: 'waterfall', x: fall.x, z: fall.z - 6, rank: 1, blurb: `溪水从 ${Math.round(fall.top - fall.bottom)} 米高的山崖落进水潭` });
  for (const v of VILLA_SITES as (PlanPoint & { built?: boolean; blurb?: string })[]) {
    if (v.built) out.push({ id: `villa-${v.id}`, name: v.name, kind: 'villa', x: v.x, z: v.z, blurb: v.blurb ?? '可以进去逛逛的度假别墅', rank: 2 });
  }
  return out;
}

/** The railway on the map: drawn as rails with sleepers across. */
export const RAILWAY = 'railway';
/** The line of the cable car: one thin stroke with a tick at every tower's length. */
export const CABLE = 'cable';
/** The rails of the roller coaster, out over the shallows and back: one unbroken stroke. */
export const LOOP = 'parkTrack';

/** Shorter paths than this (metres) are drawn, but neither lettered nor listed in the legend. */
export const SHORT = 60;

/** The way as it is laid (one point every few metres), where a path of the plan was laid along a finer line than the plan's own. */
function laid(id: string, meta: WorldMeta): number[][] | null {
  const way = forestWays().find((w) => w.id === id);
  if (!way) return null;
  let S = way.stations;
  const on = id === 'cliffs' ? meta.paths.find((p) => p.id === 'cliffTop')?.pts[0] : undefined;         // laid in one piece with the path that goes on from it
  if (on) S = S.slice(0, S.reduce((k, s, i) => (Math.hypot(s.x - on[0], s.z - on[2]) < Math.hypot(S[k].x - on[0], S[k].z - on[2]) ? i : k), 0) + 1);
  return S.filter((_, i) => i % 3 === 0 || i === S.length - 1).map((s) => [s.x, s.y, s.z]);
}

export function collectTrails(meta: WorldMeta): AtlasTrail[] {
  const rails: number[][] = [];
  for (let s = ENDS[0]; s < ENDS[1]; s += 4) { const p = railAt(s); rails.push([p.x, p.y, p.z]); }
  const rope = Array.from({ length: 25 }, (_, i) => { const s = LENGTH * i / 24, [x, z] = beside(s); return [x, ropeAt(s), z]; });
  const n = Math.round(coaster.length / 5), ride = Array.from({ length: n + 1 }, (_, i) => { const { p } = coaster.at(coaster.mod(i * coaster.length / n)); return [p.x, p.y, p.z]; });
  return [...meta.paths, { id: RAILWAY, pts: rails }, { id: CABLE, pts: rope }, { id: LOOP, pts: ride }].map((p) => {
    const pts = laid(p.id, meta) ?? p.pts;
    let length = 0;
    for (let k = 1; k < pts.length; k++) length += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1], pts[k][2] - pts[k - 1][2]);
    return { id: p.id, name: TRAILS[p.id] ?? '小路', color: TRAIL_COLOR[p.id] ?? '#8a3b24', pts, length };
  });
}

/**
 * The small ways that belong to a place rather than to the plan: steps and garden paths to the houses, piers and boardwalks.
 * Drawn thin and without a name. (Those of the islands and the cliff are handed over by the game, see Atlas.addWays.)
 */
export function collectByways(meta: WorldMeta): number[][][] {
  const flat = (pts: readonly (readonly [number, number])[]) => pts.map(([x, z]) => [x, 0, z]);
  const house = (id: string, ...pts: [number, number][]) => { const s = VILLAS.find((v) => v.id === id); return s ? [flat(pts.map(([x, z]) => toWorld(s, x, z)))] : []; };
  const { pier } = meta.landmarks, lake = lakeLanding(), at = (u: number, w: number) => mangrove(u, w), T = TURTLE_WALK;
  return [
    ...house('study', [0, 22.2], [0, 8.5]), ...house('star', [14.7, -2], [8.8, -2]), ...house('spring', [3.4, -10.6], [3.4, -8.4]),
    ...house('cafe', [0, 17.4], [0, 46]), ...house('grove', [0, 20.8], [0, 6.4]), ...house('e', [1, -16], [1, -45]),
    flat([[JETTY.x, JETTY.foot], [JETTY.x, JETTY.level + JETTY.bays * JETTY.bay + JETTY.headLen]]),
    flat([[pier.x, pier.z - 2], [pier.x, pier.z + 52.9]]),
    flat([[LAGOON.x, LAGOON.z + LAGOON.back], [LAGOON.x, LAGOON.z + LAGOON.steps]]),
    flat([[-3.4, 193], [26, 193]]), flat([[510.5, 70.7], [532, 70.7]]),            // the boardwalks of the market and of the surf beach
    flat([[357, -204], [373, -204.2], [390, -205]]),                                  // the stepping stones from the hot springs to the beach
    ...(lake ? [flat([[lake.x, lake.z0], [lake.x, lake.z1], [LAKE_JETTY.x, LAKE_JETTY.end]])] : []),
    flat([at(RAMP.u, RAMP.w1), at(RAMP.u, BOARDS.w), at(BOARDS.u1, BOARDS.w), at(BOARDS.u0, BOARDS.w), at(BRIDGE.u, BRIDGE.w1), at(HIDE.u, HIDE.w)]),
    flat([at(RAMP.u, BOARDS.w), at(RAMP.u, LANDING.w1)]),
    flat([turtles(T.u, T.w0), turtles(T.u, T.w1)]), flat([turtles(T.hut, T.cross), turtles(T.pen, T.cross)]),
    flat([mirror(0, MIRROR_WALK.w0), mirror(0, MIRROR_WALK.wd)]), flat([mirror(0, ARM.w), mirror(HUT.u, ARM.w)]),
  ];
}

/** Region names with their label points. Bays and lagoons are lettered in blue, out on the water, like on a chart. */
const ON_WATER: Record<string, [number, number]> = { bay: [36, 274], lagoon: [-452, 300] };
/** Which names win when two would overlap: the big features first. */
const FIRST = ['peak', 'bay', 'lagoon', 'cliffs', 'surf', 'pier', 'tea', 'jungleE', 'jungleW', 'palmsW', 'palmsE'];
const order = (id: string) => { const k = FIRST.indexOf(id); return k < 0 ? FIRST.length : k; };
/** The tea hill took the place of the palms in the east, and the hamlet at the old pier carries the name of the pier itself. */
const HERE = [...ZONES.filter((z) => z.id !== 'palmsE' && z.id !== 'pier'), { id: 'tea', name: '茶山', x: 412, z: 142 }];
export const REGIONS = HERE
  .map((z) => ({ ...z, x: ON_WATER[z.id]?.[0] ?? z.x, z: ON_WATER[z.id]?.[1] ?? z.z, water: z.id in ON_WATER }))
  .sort((a, b) => order(a.id) - order(b.id));
