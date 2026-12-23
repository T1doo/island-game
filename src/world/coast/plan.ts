import type { GameAssets } from '../../core/Assets';
import { groundOf } from '../trailGround';

/**
 * The two footpaths along the empty coast, from the foot of the basalt columns (basalt.ts) both ways: 落霞步道 down the west
 * side, behind the beaches to the lagoon, and 望帆步道 along the north, past the wreck and on boards under the cliffs to the
 * sea cave. They keep to the edge of the palms, so that the beaches in front of them stay as they are. This file says where
 * they run; waysGround.ts grades them and digs their beds with all the other paths, ForestWays.ts builds them, Coast.ts
 * what stands beside them.
 */
type P2 = [number, number];
export interface CoastWay {
  line: P2[];
  /** height at the beginning: the way over the columns comes in there */
  start: number;
  /** stretches of boards, from the station nearest the first point to that nearest the second */
  boards: [P2, P2][];
  /** no lower than this between the points: [x, z, height] */
  least: [number, number, number][];
  /** where another path goes across the boards at that height: [x, z, height] */
  crossed?: [number, number, number][];
}

export const COAST: Record<string, CoastWay> = {
  coastWest: {
    start: 2.1,
    line: [[-541.5, -217], [-542.6, -210], [-541.2, -202], [-541.6, -192], [-543, -180], [-543.8, -168], [-543, -156], [-541, -144], [-538.5, -131], [-534.5, -118], [-531, -106], [-525.5, -95.5], [-517, -84.5], [-507.5, -73], [-498.5, -61.5], [-488.5, -50],
      [-478.5, -39], [-469.5, -28], [-461.5, -15], [-455, -2], [-447.5, 11], [-441.5, 25], [-436.5, 39], [-431.5, 52], [-427, 65], [-423, 78], [-417, 91], [-409, 104], [-400, 116], [-391, 128.5], [-382, 141], [-372, 153], [-361, 164], [-350, 174.5], [-339, 185.5], [-328, 196.5], [-318, 207.5], [-311.5, 217.5], [-308, 226]],
    boards: [[[-455, -2], [-427, 65]]],
    least: [],
    crossed: [[-438.1, 33, 2.03]],                 // the way from 花海环线 to the mirror beach
  },
  coastNorth: {
    start: 1.55,
    line: [[-528, -277.5], [-521.5, -283], [-513, -288], [-503, -293.5], [-492.5, -301], [-482, -308], [-472, -314], [-460, -319.5], [-448, -325.5], [-436, -331.5], [-424, -336.5], [-412, -342.5], [-400, -347.5], [-388, -352], [-375, -356], [-361, -358], [-347, -357.5], [-333, -358.5], [-320, -358], [-306, -355.5], [-292, -352.5], [-278, -350.5], [-264, -350.5],
      [-252, -350.4], [-241, -348.6], [-230, -346.6], [-218, -343], [-206, -341], [-195, -342.8], [-185, -345.2], [-176, -347.5], [-168, -350.8], [-157, -356.8], [-148, -361], [-140, -364], [-131, -364.2], [-122, -365], [-113, -368], [-104, -368], [-90, -367.8], [-76, -367.8], [-62, -367.8], [-52, -368.8], [-44, -371], [-36, -374], [-27, -377]],
    boards: [[[-164, -353], [-33, -375]]],
    least: [[-436.5, -331.3, 5.44], [-425.5, -335.9, 5.44], [-425.4, -335.94, 0], [-157.1, -356.7, 0], [-157, -356.8, 2.7], [-140, -364, 3], [-52, -368.8, 3], [-40, -372.5, 2.4]],
  },
};

/** Puts the two paths with the others of the map. Before `applyWays`. */
export function applyCoast(assets: GameAssets): void {
  const at = groundOf(assets);
  for (const [id, way] of Object.entries(COAST)) assets.meta.paths.push({ ...assets.meta.paths[0], id, pts: way.line.map(([x, z]) => [x, at(x, z), z]) as (typeof assets.meta.paths)[0]['pts'] });
}

/**
 * What stands beside the paths (tools/blender/coast_pieces.py): the middle of each piece, the height of its floor and its
 * turn. All of them look out to sea along their +Z, except the whale, which lies along the path (+X towards the head).
 */
export const DECK = { x: -551.1, z: -156.6, y: 2.42, yaw: -Math.PI / 2 };
export const DIAL = { x: -467.6, z: -16.8, y: 1.46, r: 3.66 };
export const BALCONY = { x: -431.4, z: -334.6, y: 5.46, yaw: Math.atan2(-0.37, -0.93) };
export const WHALE = { x: -247.7, z: -349.8, y: 1.74, yaw: -0.171 };
/** The flower gallery: where its first bay stands along 落霞步道 (metres), and the bays, 3 m each. */
export const GALLERY = { from: 437.4, bays: ['A', 'B', 'A', 'B', 'A', 'C'], x: -352, z: 172.5 } as const;
/** Where the bottle may lie in the morning: on the sand of the bay with the wreck. */
export const BOTTLES: P2[] = [[-312, -364.2], [-304.5, -363.6], [-298, -362.4], [-283.5, -363.8], [-276, -362.2], [-268.5, -361]];

/** No railing along the path here: one steps off it, or between ribs. */
export const PLACES = [{ x: DECK.x + 7.9, z: DECK.z, r: 2 }, { x: DIAL.x, z: DIAL.z, r: 6 }, { x: BALCONY.x, z: BALCONY.z, r: 4.7 }, { x: WHALE.x, z: WHALE.z, r: 7 }];

/** From the model's coordinates to the island's. */
export function local(p: { x: number; z: number; yaw: number }, a: number, b: number): { x: number; z: number } {
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
  return { x: p.x + c * a + s * b, z: p.z - s * a + c * b };
}

/** No lamp post is set up here: these places have light of their own, or stand in the way. */
export function coastTaken(x: number, z: number): boolean {
  const near = (p: { x: number; z: number }, r: number) => Math.hypot(p.x - x, p.z - z) < r;
  return near(DECK, 9.5) || near(DIAL, 5.5) || near(BALCONY, 7) || near(WHALE, 10) || near(GALLERY, 11);
}

/** Which way a shadow falls at an hour of the day, as a yaw. The sun runs as in Sky.update. */
export function shadowAt(hour: number): number {
  const a = ((hour - 6) / 24) * Math.PI * 2;
  return Math.atan2(-Math.cos(a), -(Math.sin(a) * Math.sin(0.5) + 0.12));
}
