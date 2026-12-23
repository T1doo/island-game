import type { Stall } from '../../game/horse/Horses';

/** 云坡牧场, the ranch in the saddle between the hills above 长浪滩. All its numbers. Heading 0 looks along +Z (south). */
export const STALLS: Stall[] = [
  { id: 'chestnut', name: '栗子', coat: 0, x: 352, z: -48, yaw: 1.4 },
  { id: 'grey', name: '海盐', coat: 1, x: 362, z: -52, yaw: 0.3 },
  { id: 'black', name: '墨团', coat: 2, x: 372, z: -44, yaw: -1.8 },
  { id: 'pinto', name: '云朵', coat: 3, x: 358, z: -38, yaw: 2.6 },
];
