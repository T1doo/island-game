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
  // on the end of the old pier, between two benches: one sits down on the bench beside it, with the evening sea across the water
  { kind: 'harmonica', x: 254.72, z: 348.17, y: 1.55, yaw: -Math.PI / 2, seat: { x: 254.69, z: 347.2, y: 2.0, yaw: -Math.PI / 2 } },
  // on the veranda of 云汤山居, by the wall; the player looks out over the garden and the steaming pool
  { kind: 'dizi', x: -41.25, z: -306.95, y: 84.95, yaw: -Math.PI / 2, front: -Math.PI / 2 },
  // in the hall of 云岫茶舍, for the guests at their tables
  { kind: 'erhu', x: 389.35, z: 116, y: 20.4, yaw: 0, seat: { x: 388.55, z: 115.95, y: 20.836, yaw: -0.3, stool: true } },
  // 栖云小筑: at the foot of the couch, over the clouds
  { kind: 'pipa', x: 100.1, z: -142.73, y: 149.9, yaw: -Math.PI / 2, seat: { x: 99.7, z: -143.63, y: 150.37, yaw: -Math.PI / 2 } },
  // on the summit, between 望海阁 and the railing: whoever strikes them has the sea to the north before them
  { kind: 'bells', x: 54.9, z: -208.3, y: 200.3, yaw: Math.PI },
];
