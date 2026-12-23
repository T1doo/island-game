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
}

export const COAST: Record<string, CoastWay> = {
  coastWest: {
    start: 2.1,
    line: [[-541.5, -217], [-542.6, -210], [-541.2, -202], [-541.6, -192], [-543, -180], [-543.8, -168], [-543, -156], [-541, -144], [-538.5, -131], [-534.5, -118], [-531, -106], [-525.5, -95.5], [-517, -84.5], [-507.5, -73], [-498.5, -61.5], [-488.5, -50],
      [-478.5, -39], [-469.5, -28], [-461.5, -15], [-455, -2], [-447.5, 11], [-441.5, 25], [-436.5, 39], [-431.5, 52], [-427, 65], [-423, 78], [-417, 91], [-409, 104], [-400, 116], [-391, 128.5], [-382, 141], [-372, 153], [-361, 164], [-350, 174.5], [-339, 185.5], [-328, 196.5], [-318, 207.5], [-311.5, 217.5], [-308, 226]],
    boards: [[[-455, -2], [-427, 65]]],
    least: [],
  },
  coastNorth: {
    start: 1.55,
    line: [[-528, -277.5], [-521.5, -283], [-513, -288], [-503, -293.5], [-492.5, -301], [-482, -308], [-472, -314], [-460, -319.5], [-448, -325.5], [-436, -331.5], [-424, -336.5], [-412, -342.5], [-400, -347.5], [-388, -352], [-375, -356], [-361, -358], [-347, -357.5], [-333, -358.5], [-320, -358], [-306, -355.5], [-292, -352.5], [-278, -350.5], [-264, -350.5],
      [-252, -350.4], [-241, -348.6], [-230, -346.6], [-218, -343], [-206, -341], [-195, -342.8], [-185, -345.2], [-176, -347.5], [-168, -350.8], [-157, -356.8], [-148, -361], [-140, -364], [-131, -364.2], [-122, -365], [-113, -368], [-104, -368], [-90, -367.8], [-76, -367.8], [-62, -367.8], [-52, -368.8], [-44, -371], [-36, -374], [-27, -377]],
    boards: [[[-164, -353], [-33, -375]]],
    least: [[-157, -356.8, 2.7], [-140, -364, 3], [-52, -368.8, 3], [-40, -372.5, 2.4]],
  },
};

/** Puts the two paths with the others of the map. Before `applyWays`. */
export function applyCoast(assets: GameAssets): void {
  const at = groundOf(assets);
  for (const [id, way] of Object.entries(COAST)) assets.meta.paths.push({ ...assets.meta.paths[0], id, pts: way.line.map(([x, z]) => [x, at(x, z), z]) as (typeof assets.meta.paths)[0]['pts'] });
}
