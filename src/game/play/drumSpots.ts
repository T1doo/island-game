import { VILLAS, floorY, toWorld } from '../../villa/sites';
import type { DrumSpot } from './Instruments';

/**
 * Where hand drums stand besides the market, the camp and the surf beach (those three are set in Landmarks). `yaw` is
 * the way the drummer looks; they stand half a metre behind the drums, so leave a metre free there.
 */
export const DRUMS_OUTDOORS: DrumSpot[] = [
  { x: -87.5, z: 86, yaw: -0.54 },          // the clearing with the balloon
  { x: -341.5, z: 50, yaw: 0 },             // flower meadow (levelled by an entry of PADS in West.ts)
  { x: -293.5, z: 76, yaw: 0.05 },          // under the wishing banyan
  { x: -205.5, z: -105.5, yaw: 0.84 },      // above the forest lake (levelled as well)
  { x: 54.6, z: -196.5, yaw: 0, y: 200.3 },  // terrace of the summit, looking over the bay
  { x: -375.5, z: -191.5, yaw: 2.48 },      // lookout over the north-west cliffs
  { x: -3, z: -311.5, yaw: 3.0 },        // beside the stone heads of the north shoulder (levelled as well)
  { x: -395, z: 368, yaw: 0.6 },            // beach below the lighthouse
  { x: -326, z: 223, yaw: 2.21 },           // lagoon
  { x: 241.5, z: 268, yaw: 3.51 },          // fishing village
  { x: 335, z: 30, yaw: 0.79 },             // tree house
  { x: 97, z: 229.2, yaw: 1.81 },           // 七日滩, played for the dance round the fire (days/Bonfire.ts)
];

/** In and on buildings: metres from the building's centre, height above its ground floor, quarter turns. */
const INDOORS: { site: string; at: [number, number]; up?: number; q: number }[] = [
  { site: 'a', at: [-13.5, 11.6], q: 1 },             // pool terrace
  { site: 'b', at: [-11.6, 10.5], q: 1 },             // pool terrace over the sea
  { site: 'c', at: [4.5, 7.4], q: 3 },                // dining corner
  { site: 'd', at: [-9.5, 17.15], up: -3.6, q: 1 },      // garden with the pool
  { site: 'e', at: [-1.2, 3.75], up: 7.2, q: 0 },      // sky deck of the lagoon house, looking out to sea
  { site: 'rest', at: [-14.7, 3.6], up: 8, q: 1 },    // roof terrace of the restaurant
  { site: 'cafe', at: [-2.7, 0.2], up: 7.7, q: 2 },   // top floor of the café
  { site: 'hotel', at: [-7.5, 6.9], up: 14.9, q: 3 }, // roof of the hotel
];

export const DRUMS_INDOORS: DrumSpot[] = INDOORS.flatMap((d) => {
  const s = VILLAS.find((v) => v.id === d.site);
  if (!s) return [];
  const [x, z] = toWorld(s, ...d.at);
  return [{ x, z, y: floorY(s) + (d.up ?? 0), yaw: (d.q + s.rot) * Math.PI / 2 }];
}).concat({ x: -130, z: 180, y: 6.3, yaw: Math.PI / 2 });      // lounge above the football pitch

/** In the great hall of the cave. */
export const DRUMS_CAVE: DrumSpot[] = [{ x: -35.5, z: -235, y: 72.84, yaw: 0.4 }];
