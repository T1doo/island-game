import type { MusicSpot } from './Music';

/** The deck of 浪花吧, the beach bar at 长浪滩. */
const BAR = 3.05;

/** Where instruments stand on the island. */
export const MUSIC_SPOTS: MusicSpot[] = [
  // by the camp fire, beside the log one sits down on with it (阿音 has the stool on the other side)
  { kind: 'guitar', x: -61.1, z: 177.35, y: 2.6, yaw: -2.78, front: -2.75, seat: { x: -62.81, z: 177.19, y: 3.055, yaw: 2.787 } },
  // on the sand of the starting bay, behind the driftwood
  { kind: 'ukulele', x: -25.4, z: 209.9, yaw: 0, front: 2.3 },
  // on the deck of the bar, to both sides of its steps, looking out over the breakers
  { kind: 'marimba', x: 517.55, z: 60.7, y: BAR, yaw: Math.PI / 2 },
  { kind: 'pan', x: 517.5, z: 53.7, y: BAR, yaw: Math.PI / 2 },
];
