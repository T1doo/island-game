import type { Look } from '../../player/character/looks';
import type { ThingId } from './wear';

/**
 * How the islanders look and how their day goes. What they say is in cast.ts.
 */

/** One animation of an occupation: for how long, and what is in the hands meanwhile. */
interface Step { a: string; t: number; hold?: ThingId[] }
export interface Act {
  steps: Step[];
  /** sits on a seat whose top is given by the stop */
  sit?: boolean;
  /** how they stand (or sit) and gesture in a conversation, and what they keep in their hands */
  listen?: string; talk?: string[]; keep?: ThingId[];
  /** gone inside: not to be seen or spoken to */
  inside?: boolean;
  /** asleep: can be seen but only murmurs */
  asleep?: boolean;
  /** makes music (heard round about) */
  music?: boolean;
}

const STAND = { listen: 'idle', talk: ['n_talkA', 'n_talkB'] };
const COUNTER = { listen: 'n_listen', talk: ['n_talkA', 'n_talkB'] };
const SEAT = { sit: true, listen: 'n_sitRest', talk: ['n_sitTalk'] };

export const ACTS = {
  stand: { ...STAND, steps: [{ a: 'n_listen', t: 9 }, { a: 'n_akimbo', t: 9 }, { a: 'idle', t: 6 }] },
  behind: { ...STAND, steps: [{ a: 'n_behind', t: 14 }, { a: 'idle', t: 4 }] },
  shop: { ...COUNTER, steps: [{ a: 'n_counter', t: 12 }, { a: 'n_arrange', t: 8.2 }, { a: 'n_counter', t: 9 }, { a: 'n_listen', t: 7 }, { a: 'n_arrange', t: 4.2 }] },
  grill: { ...COUNTER, steps: [{ a: 'n_grill', t: 16, hold: ['tongs', 'palmFanL'] }, { a: 'n_counter', t: 5 }] },
  sweep: { listen: 'n_staff', talk: ['n_staff'], keep: ['broomUp'], steps: [{ a: 'n_sweep', t: 14, hold: ['broom'] }, { a: 'n_staff', t: 5, hold: ['broomUp'] }] },
  mend: { ...SEAT, keep: ['netLap'], steps: [{ a: 'n_mend', t: 22, hold: ['netLap', 'netNeedle'] }, { a: 'n_sitRest', t: 6, hold: ['netLap'] }] },
  fish: { listen: 'n_staff', talk: ['n_staff'], keep: ['rodUp'], steps: [{ a: 'n_fish', t: 33, hold: ['rod'] }, { a: 'n_staff', t: 6, hold: ['rodUp'] }] },
  fan: { ...SEAT, steps: [{ a: 'n_fanSit', t: 15, hold: ['palmFan'] }, { a: 'n_sitRest', t: 9 }] },
  read: { ...SEAT, steps: [{ a: 'n_read', t: 25, hold: ['book'] }, { a: 'n_sitRest', t: 5 }] },
  sit: { ...SEAT, steps: [{ a: 'n_sitRest', t: 17 }, { a: 'chair', t: 8 }] },
  doze: { ...SEAT, asleep: true, steps: [{ a: 'chair', t: 30 }] },
  paint: { listen: 'n_listen', talk: ['n_talkA', 'n_talkB'], steps: [{ a: 'n_paint', t: 25, hold: ['brush', 'palette'] }, { a: 'n_think', t: 5 }] },
  strum: { listen: 'idle', talk: ['n_talkA', 'n_heart'], music: true, steps: [{ a: 'n_strum', t: 40 }, { a: 'idle', t: 4 }] },
  strumSit: { ...SEAT, music: true, steps: [{ a: 'n_strumSit', t: 60 }, { a: 'n_sitRest', t: 4 }] },
  taichi: { ...STAND, steps: [{ a: 'n_taichi', t: 33.4 }] },
  scan: { ...STAND, steps: [{ a: 'n_akimbo', t: 8 }, { a: 'n_scan', t: 7 }, { a: 'n_binoculars', t: 12, hold: ['binoculars'] }, { a: 'idle', t: 5 }] },
  look: { ...STAND, steps: [{ a: 'n_akimbo', t: 8 }, { a: 'n_scan', t: 7 }, { a: 'idle', t: 6 }] },
  guide: { listen: 'n_staff', talk: ['n_staff'], keep: ['staff'], steps: [{ a: 'n_staff', t: 22, hold: ['staff'] }] },
  water: { ...STAND, steps: [{ a: 'water', t: 9, hold: ['wateringCan'] }, { a: 'n_akimbo', t: 5 }] },
  dig: { ...STAND, steps: [{ a: 'n_squat', t: 17 }, { a: 'cheer', t: 1.6 }, { a: 'n_squat', t: 13.6 }, { a: 'n_akimbo', t: 3 }] },
  photo: { ...STAND, keep: ['cameraHung'], steps: [{ a: 'n_photo', t: 10.8, hold: ['camera'] }, { a: 'n_think', t: 4, hold: ['cameraHung'] }, { a: 'n_photo', t: 5.4, hold: ['camera'] }] },
  pose: { ...STAND, steps: [{ a: 'n_vee', t: 9.6 }, { a: 'n_akimbo', t: 5 }, { a: 'n_heart', t: 5.2 }, { a: 'n_vee', t: 6.4 }] },
  dance: { ...STAND, steps: [{ a: 'dance', t: 20 }, { a: 'n_laugh', t: 1.8 }, { a: 'idle', t: 3 }] },
  chat: { ...STAND, steps: [{ a: 'n_talkA', t: 5.2 }, { a: 'n_listen', t: 7 }, { a: 'n_talkB', t: 5.6 }, { a: 'n_laugh', t: 1.8 }, { a: 'n_listen', t: 6 }] },
  chatSit: { ...SEAT, steps: [{ a: 'n_sitTalk', t: 4.8 }, { a: 'n_sitRest', t: 8 }, { a: 'n_sitTalk', t: 7.2 }, { a: 'n_sitRest', t: 5 }] },
  host: { ...STAND, steps: [{ a: 'n_listen', t: 14 }, { a: 'n_behind', t: 9 }, { a: 'n_listen', t: 7 }] },
  bar: { ...COUNTER, steps: [{ a: 'n_polish', t: 19.8, hold: ['stemGlass', 'glassCloth'] }, { a: 'n_counter', t: 8 }, { a: 'n_shake', t: 6.7, hold: ['shaker'] }, { a: 'n_arrange', t: 4.1 }] },
  cook: { ...COUNTER, steps: [{ a: 'n_wok', t: 21, hold: ['turner'] }, { a: 'n_arrange', t: 8.2 }] },
  /** on a round with the tray (Npc.round) */
  serve: { listen: 'n_serve', talk: ['n_serve'], keep: ['tray'], steps: [{ a: 'n_serve', t: 20, hold: ['tray'] }] },
  inside: { inside: true, steps: [{ a: 'idle', t: 60 }] },
} satisfies Record<string, Act>;
export type ActId = keyof typeof ACTS;

/** A fixed point, or a place that is only known once the island has been laid out (see Islanders.anchors). */
type At = [number, number] | string;
export interface Stop {
  /** hour of the day from which they are here */
  h: number;
  at: At;
  /** the way they face; for anchors, added to the anchor's own */
  yaw?: number;
  do: ActId;
}

export interface Person {
  id: string;
  /** size of a child; grown-ups are 1 */
  size?: number;
  head?: number;
  /** width of a child's chest, shoulders and arms against a grown-up's */
  slight?: number;
  look: Partial<Look>;
  /** always worn */
  wear?: { id: ThingId; tint?: number }[];
  /** the colour of their voice: pitch of the blips while they speak, 1 = middle */
  voice: number;
  day: Stop[];
  /** hurries instead of strolling */
  runs?: boolean;
  /** works in a building and never leaves it: which one, and as what (the building's own data say where that is) */
  post?: { building: string; role: string };
}

const plain = { topPattern: 'none', bottomPattern: 'none', glasses: false, flower: false, beard: false, moustache: false, over: 'none', hat: 'none' } as const;

export const PEOPLE: Person[] = [
  {
    id: 'haishen', voice: 1.12,
    look: { ...plain, body: 'female', skin: 3, eyes: 'dark', hair: 'Hair_Buns', hairColor: '#3a2a22', covered: true, top: 'Top_Tee', topColor: '#d9653f', topAccent: '#f6e2b8', topPattern: 'floral', bottom: 'Bottom_Pants', bottomColor: '#5b4a3c', bottomAccent: '#3f3228', swimColor: '#5b4a3c', over: 'Over_Apron', overColor: '#f6e2b8', shoes: 'Shoes_Sandals', shoesColor: '#8a5a3a' },
    wear: [{ id: 'headscarf', tint: 0xf2c84b }],
    day: [{ h: 6.2, at: 'stall:fruit', do: 'shop' }, { h: 18.2, at: 'market:benchA', do: 'chatSit' }, { h: 21.2, at: 'home:hut', do: 'inside' }],
  },
  {
    id: 'agui', voice: 0.86,
    look: { ...plain, body: 'male', skin: 2, eyes: 'brown', hair: 'Hair_Buzzed', hairColor: '#1d1512', beard: true, top: 'Top_Tank', topColor: '#f6f1e7', topAccent: '#c94f3d', bottom: 'Bottom_Pants', bottomColor: '#3d4a57', bottomAccent: '#2c3640', swimColor: '#22242b', over: 'Over_Apron', overColor: '#3c4650', shoes: 'Shoes_Sandals', shoesColor: '#4a4a52' },
    wear: [{ id: 'neckTowel', tint: 0x8fc6d8 }],
    day: [{ h: 8.3, at: 'stall:grill', do: 'grill' }, { h: 20.2, at: 'fire:1', do: 'chatSit' }, { h: 23, at: 'home:campTent', do: 'inside' }],
  },
  {
    id: 'tang', voice: 1.3,
    look: { ...plain, body: 'female', skin: 1, eyes: 'hazel', hair: 'Hair_Pony', hairColor: '#8c4a2b', top: 'Top_Crop', topColor: '#7fd0c4', topAccent: '#f6f1e7', topPattern: 'dots', bottom: 'Bottom_Skirt', bottomColor: '#f6f1e7', bottomAccent: '#e8799a', swimColor: '#e8799a', shoes: 'Shoes_Sandals', shoesColor: '#f2c84b', flower: true, flowerColor: '#e8799a' },
    day: [{ h: 7.6, at: 'stall:drinks', do: 'shop' }, { h: 18.6, at: 'fire:dance', do: 'dance' }, { h: 22.6, at: 'home:hut', do: 'inside' }],
  },
  {
    id: 'dapeng', voice: 0.76,
    look: { ...plain, body: 'male', skin: 4, eyes: 'dark', hair: 'Hair_SimpleParted', hairColor: '#1d1512', top: 'Top_Tee', topColor: '#2f5f8f', topAccent: '#f6f1e7', topPattern: 'stripes', bottom: 'Bottom_Shorts', bottomColor: '#7a6a50', bottomAccent: '#5a4a38', swimColor: '#22242b', over: 'Over_Apron', overColor: '#2f6f7e', shoes: 'none' },
    wear: [{ id: 'hatBamboo' }],
    day: [{ h: 6.6, at: 'stall:fish', do: 'shop' }, { h: 16.4, at: [30, 221], yaw: 0, do: 'fish' }, { h: 19.6, at: 'market:benchB', do: 'sit' }, { h: 21.8, at: 'home:campTent', do: 'inside' }],
  },
  {
    id: 'chenbo', voice: 0.62,
    look: { ...plain, body: 'male', skin: 4, eyes: 'grey', hair: 'Hair_Buzzed', hairColor: '#cfccc6', top: 'Top_Long', topColor: '#6f8391', topAccent: '#4d5f6b', bottom: 'Bottom_Pants', bottomColor: '#8a7a5c', bottomAccent: '#6a5c44', swimColor: '#4a4a52', shoes: 'Shoes_Sandals', shoesColor: '#5a4030', beard: true },
    wear: [{ id: 'hatBamboo' }],
    day: [{ h: 4.8, at: 'pier:end', do: 'fish' }, { h: 9.4, at: 'pier:log', do: 'mend' }, { h: 13, at: 'pier:bench', do: 'fan' }, { h: 16, at: 'pier:end', do: 'fish' }, { h: 19.4, at: 'pier:bench', do: 'sit' }, { h: 21.4, at: 'home:shed', do: 'inside' }],
  },
  {
    id: 'qiuyi', voice: 1.08,
    look: { ...plain, body: 'female', skin: 3, eyes: 'brown', hair: 'Hair_SimpleParted', hairColor: '#2a1d17', covered: true, top: 'Top_Tee', topColor: '#7a94a8', topAccent: '#e8d9bd', topPattern: 'check', bottom: 'Bottom_Pants', bottomColor: '#3c5566', bottomAccent: '#2c404d', swimColor: '#2f5f8f', shoes: 'Shoes_Sandals', shoesColor: '#3f3228' },
    wear: [{ id: 'headscarf', tint: 0xd96a5a }],
    day: [{ h: 5.8, at: 'pier:stall', do: 'shop' }, { h: 12, at: [252.4, 288.6], yaw: 0.3, do: 'sweep' }, { h: 14.2, at: 'pier:stall', do: 'shop' }, { h: 17.4, at: [258, 283.4], yaw: -0.6, do: 'sweep' }, { h: 19.6, at: 'pier:bench2', do: 'chatSit' }, { h: 21, at: 'home:shed', do: 'inside' }],
  },
  {
    id: 'doudou', voice: 1.75, size: 0.66, head: 1.36, slight: 0.8, runs: true,
    look: { ...plain, body: 'male', skin: 3, eyes: 'dark', hair: 'Hair_SimpleParted', hairColor: '#1d1512', top: 'Top_Tee', topColor: '#f2c84b', topAccent: '#e2574c', topPattern: 'stripes', bottom: 'Bottom_Shorts', bottomColor: '#4f86d9', bottomAccent: '#f6f1e7', swimColor: '#4f86d9', shoes: 'none' },
    day: [{ h: 7.4, at: 'sand:a', do: 'dig' }, { h: 11.6, at: [4.6, 194.6], yaw: 2.9, do: 'chat' }, { h: 13.4, at: 'sand:a', do: 'dig' }, { h: 18.4, at: [-59.5, 178.4], yaw: 3.6, do: 'dance' }, { h: 20.4, at: 'home:hut', do: 'inside' }],
  },
  {
    id: 'yuer', voice: 1.85, size: 0.69, head: 1.34, slight: 0.78, runs: true,
    look: { ...plain, body: 'male', skin: 2, eyes: 'brown', hair: 'Hair_Buns', hairColor: '#2a1d17', top: 'Top_Tee', topColor: '#39a6a3', topAccent: '#f6f1e7', topPattern: 'waves', bottom: 'Bottom_Shorts', bottomColor: '#f2a65a', bottomAccent: '#f6f1e7', swimColor: '#39a6a3', shoes: 'none', flower: true, flowerColor: '#f2c84b' },
    day: [{ h: 7, at: 'sand:b', do: 'dig' }, { h: 11.4, at: [6.0, 194.8], yaw: 3.4, do: 'chat' }, { h: 13.2, at: 'sand:b', do: 'dig' }, { h: 18.2, at: [-58.2, 177.2], yaw: 4, do: 'chat' }, { h: 20.2, at: 'home:hut', do: 'inside' }],
  },
  {
    id: 'linnainai', voice: 1.0,
    look: { ...plain, body: 'female', skin: 1, eyes: 'brown', hair: 'Hair_Bun', hairColor: '#a8a6a2', top: 'Top_Tee', topColor: '#b9a7d6', topAccent: '#f6f1e7', topPattern: 'floral', bottom: 'Bottom_Pants', bottomColor: '#6d6a86', bottomAccent: '#4f4c66', swimColor: '#6d6a86', shoes: 'Shoes_Sandals', shoesColor: '#5a4a5c' },
    wear: [{ id: 'glassesRound' }],
    day: [{ h: 6.6, at: 'clearing:flowers', do: 'water' }, { h: 10.4, at: 'clearing:bench', do: 'read' }, { h: 15, at: 'clearing:well', do: 'water' }, { h: 17.2, at: 'clearing:bench', do: 'fan' }, { h: 20, at: 'home:mill', do: 'inside' }],
  },
  {
    id: 'laozhong', voice: 0.68,
    look: { ...plain, body: 'male', skin: 1, eyes: 'dark', hair: 'none', hairColor: '#e8e6e0', top: 'Top_Long', topColor: '#e9e4d6', topAccent: '#b9b09a', bottom: 'Bottom_Pants', bottomColor: '#5c6a66', bottomAccent: '#46524e', swimColor: '#4a4a52', shoes: 'Shoes_Sandals', shoesColor: '#3a3028' },
    wear: [{ id: 'beardLong' }],
    day: [{ h: 5, at: 'bell:front', do: 'taichi' }, { h: 8, at: 'bell:side', do: 'sweep' }, { h: 12, at: 'pavilion:0', do: 'read' }, { h: 14.4, at: 'bell:front', do: 'sweep' }, { h: 17, at: 'bell:front', do: 'taichi' }, { h: 19.4, at: 'pavilion:0', do: 'sit' }, { h: 22, at: 'pavilion:0', do: 'doze' }],
  },
  {
    id: 'laoqiao', voice: 0.8,
    look: { ...plain, body: 'male', skin: 2, eyes: 'blue', hair: 'Hair_SimpleParted', hairColor: '#c9c6c0', moustache: true, top: 'Top_Shirt', topColor: '#c9764a', topAccent: '#7a4a2e', topPattern: 'check', bottom: 'Bottom_Pants', bottomColor: '#4a4238', bottomAccent: '#332c25', swimColor: '#4a4a52', over: 'Over_Vest', overColor: '#6b4a30', shoes: 'Shoes_Sandals', shoesColor: '#4a3426', hat: 'Hat_Bucket', hatColor: '#7a5a3c' },
    wear: [{ id: 'neckTowel', tint: 0xd9534a }],
    day: [{ h: 6.4, at: 'balloon:a', do: 'look' }, { h: 12, at: 'clearing:picnic', do: 'fan' }, { h: 13.8, at: 'balloon:b', do: 'scan' }, { h: 18.4, at: 'clearing:bench2', do: 'chatSit' }, { h: 20.1, at: 'home:mill', do: 'inside' }],
  },
  {
    id: 'alang', voice: 0.82,
    look: { ...plain, body: 'male', skin: 5, eyes: 'hazel', hair: 'Hair_Long', hairColor: '#b8823f', covered: true, top: 'none', bottom: 'Bottom_Shorts', bottomColor: '#2f8fa3', bottomAccent: '#f6f1e7', bottomPattern: 'floral', swimColor: '#22242b', shoes: 'none' },
    wear: [{ id: 'visor', tint: 0xf6f1e7 }],
    day: [{ h: 5.8, at: [532, 72.5], yaw: Math.PI / 2, do: 'look' }, { h: 9.6, at: [512.5, 88.6], yaw: 1.5, do: 'stand' }, { h: 13, at: 'surf:bench', do: 'sit' }, { h: 15, at: [531, 79], yaw: 1.4, do: 'look' }, { h: 19, at: 'surf:bench', do: 'sit' }, { h: 22.4, at: 'home:surf', do: 'inside' }],
  },
  {
    id: 'miduo', voice: 1.2,
    look: { ...plain, body: 'female', skin: 0, eyes: 'grey', hair: 'Hair_Long', hairColor: '#4a2f22', top: 'Top_Shirt', topColor: '#f6f1e7', topAccent: '#4f86d9', topPattern: 'none', bottom: 'Bottom_Pants', bottomColor: '#5f7fa3', bottomAccent: '#45607d', swimColor: '#4f86d9', over: 'Over_Apron', overColor: '#8fb0c9', shoes: 'Shoes_Sandals', shoesColor: '#c9a27a', hat: 'Hat_Straw', hatColor: '#4f86d9' },
    day: [{ h: 6.4, at: 'lagoon:easel', do: 'paint' }, { h: 12, at: 'lagoon:bench', do: 'sit' }, { h: 13.6, at: 'lagoon:easel', do: 'paint' }, { h: 18.8, at: 'lagoon:shore', do: 'behind' }, { h: 21, at: 'home:lagoonTent', do: 'inside' }],
  },
  {
    id: 'daliu', voice: 0.72,
    look: { ...plain, body: 'male', skin: 4, eyes: 'brown', hair: 'Hair_Buzzed', hairColor: '#1d1512', top: 'Top_Tank', topColor: '#e2453c', topAccent: '#f6f1e7', bottom: 'Bottom_Shorts', bottomColor: '#e2453c', bottomAccent: '#f6f1e7', swimColor: '#e2453c', shoes: 'none' },
    wear: [{ id: 'whistle' }, { id: 'visor', tint: 0xf6f1e7 }],
    day: [{ h: 6.4, at: [-55.4, 216], yaw: 0.05, do: 'scan' }, { h: 11, at: [-40, 219], yaw: 0, do: 'scan' }, { h: 14.6, at: [-55.4, 216], yaw: 0.05, do: 'scan' }, { h: 19.2, at: 'fire:0', do: 'chatSit' }, { h: 22, at: 'home:hut', do: 'inside' }],
  },
  {
    id: 'ayin', voice: 0.96,
    look: { ...plain, body: 'male', skin: 1, eyes: 'hazel', hair: 'Hair_Long', hairColor: '#6b4423', top: 'Top_Long', topColor: '#8fae9a', topAccent: '#f6f1e7', topPattern: 'none', bottom: 'Bottom_Shorts', bottomColor: '#e8d9bd', bottomAccent: '#8a5a3a', swimColor: '#8a5a3a', shoes: 'Shoes_Sandals', shoesColor: '#6b4a30' },
    wear: [{ id: 'ukulele' }],
    day: [{ h: 9, at: 'bay:bench', do: 'strumSit' }, { h: 13, at: [27.4, 197.4], yaw: -1.2, do: 'strum' }, { h: 17.6, at: 'fire:stool', do: 'strumSit' }, { h: 23.4, at: 'home:campTent', do: 'inside' }],
  },
  {
    id: 'shitou', voice: 0.74,
    look: { ...plain, body: 'male', skin: 3, eyes: 'dark', hair: 'Hair_SimpleParted', hairColor: '#2a1d17', top: 'Top_Tee', topColor: '#6a7a4a', topAccent: '#4a5634', bottom: 'Bottom_Pants', bottomColor: '#8a7a5c', bottomAccent: '#5a4a38', swimColor: '#4a4a52', over: 'Over_Vest', overColor: '#d9743a', shoes: 'Shoes_Sandals', shoesColor: '#5a4030', hat: 'Hat_Bucket', hatColor: '#6a7a4a' },
    wear: [{ id: 'rucksack', tint: 0xd9743a }],
    day: [{ h: 5.6, at: 'trail:head', do: 'guide' }, { h: 11.6, at: 'trail:fork', do: 'guide' }, { h: 14.6, at: 'trail:head', do: 'guide' }, { h: 19.6, at: 'home:trailTent', do: 'inside' }],
  },
  {
    id: 'xiaolin', voice: 0.98,
    look: { ...plain, body: 'male', skin: 0, eyes: 'brown', hair: 'Hair_SimpleParted', hairColor: '#2a1d17', top: 'Top_Shirt', topColor: '#3fa88f', topAccent: '#f6e2b8', topPattern: 'palms', bottom: 'Bottom_Shorts', bottomColor: '#e8d9bd', bottomAccent: '#8a5a3a', swimColor: '#4f86d9', shoes: 'Shoes_Sandals', shoesColor: '#4a4a52' },
    wear: [{ id: 'cameraStrap' }],
    day: [{ h: 8.2, at: [-6.6, 213], yaw: 0.35, do: 'photo' }, { h: 11.8, at: 'bay:picnicA', do: 'chatSit' }, { h: 14, at: [20.6, 202.8], yaw: 0.2, do: 'photo' }, { h: 16.8, at: [-84, 212.6], yaw: -0.25, do: 'photo' }, { h: 20.4, at: 'home:villa', do: 'inside' }],
  },
  {
    id: 'xiaoya', voice: 1.26,
    look: { ...plain, body: 'female', skin: 1, eyes: 'brown', hair: 'Hair_Long', hairColor: '#2a1d17', top: 'Top_Tank', topColor: '#e8799a', topAccent: '#f6f1e7', bottom: 'Bottom_Skirt', bottomColor: '#f6f1e7', bottomAccent: '#e8799a', bottomPattern: 'floral', swimColor: '#e8799a', shoes: 'Shoes_Sandals', shoesColor: '#e8d9bd', hat: 'Hat_Straw', hatColor: '#e8799a' },
    day: [{ h: 8.2, at: [-5.4, 216.4], yaw: 3.5, do: 'pose' }, { h: 11.8, at: 'bay:picnicB', do: 'chatSit' }, { h: 14, at: [21.4, 206.4], yaw: 3.36, do: 'pose' }, { h: 16.8, at: [-84.9, 216], yaw: 2.9, do: 'pose' }, { h: 20.3, at: 'home:villa', do: 'inside' }],
  },
  // ---- the restaurant, open day and night
  {
    id: 'alan', voice: 1.16, post: { building: 'rest', role: 'host' },
    look: { ...plain, body: 'female', skin: 2, eyes: 'brown', hair: 'Hair_Bun', hairColor: '#1d1512', top: 'Top_Shirt', topColor: '#f6f1e7', topAccent: '#2f6f7e', bottom: 'Bottom_Pants', bottomColor: '#24505c', bottomAccent: '#d9b45a', swimColor: '#24505c', over: 'Over_Vest', overColor: '#24505c', shoes: 'Shoes_Sandals', shoesColor: '#22242b', flower: true, flowerColor: '#f6f1e7' },
    wear: [{ id: 'bowTie', tint: 0x2f6f7e }],
    day: [{ h: 0, at: 'rest:host', do: 'host' }],
  },
  {
    id: 'aji', voice: 0.79, post: { building: 'rest', role: 'bartender' },
    look: { ...plain, body: 'male', skin: 1, eyes: 'green', hair: 'Hair_SimpleParted', hairColor: '#3a2a22', beard: true, top: 'Top_Shirt', topColor: '#f6f1e7', topAccent: '#22242b', bottom: 'Bottom_Pants', bottomColor: '#22242b', bottomAccent: '#3a3d46', swimColor: '#22242b', over: 'Over_Vest', overColor: '#2a2c33', shoes: 'Shoes_Sandals', shoesColor: '#22242b' },
    wear: [{ id: 'bowTie', tint: 0x8f2f38 }],
    day: [{ h: 0, at: 'rest:bartender', do: 'bar' }],
  },
  {
    id: 'fushu', voice: 0.66, post: { building: 'rest', role: 'cook' },
    look: { ...plain, body: 'male', skin: 2, eyes: 'dark', hair: 'Hair_Buzzed', hairColor: '#8a8680', covered: true, moustache: true, top: 'Top_Shirt', topColor: '#fbfaf6', topAccent: '#c94f3d', bottom: 'Bottom_Pants', bottomColor: '#4a4a52', bottomAccent: '#33343a', swimColor: '#4a4a52', over: 'Over_Apron', overColor: '#f6f1e7', shoes: 'Shoes_Sandals', shoesColor: '#22242b' },
    wear: [{ id: 'toque' }, { id: 'neckTowel', tint: 0xd9534a }],
    day: [{ h: 0, at: 'rest:cook', do: 'cook' }],
  },
  {
    id: 'ache', voice: 0.94, post: { building: 'rest', role: 'waiter' },
    look: { ...plain, body: 'male', skin: 3, eyes: 'brown', hair: 'Hair_SimpleParted', hairColor: '#1d1512', top: 'Top_Shirt', topColor: '#f6f1e7', topAccent: '#2f6f7e', bottom: 'Bottom_Pants', bottomColor: '#24505c', bottomAccent: '#1b3d47', swimColor: '#24505c', over: 'Over_Apron', overColor: '#24505c', shoes: 'Shoes_Sandals', shoesColor: '#22242b' },
    wear: [{ id: 'bowTie', tint: 0x2f6f7e }],
    day: [{ h: 0, at: 'rest:waiter', do: 'serve' }],
  },
];

