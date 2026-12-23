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
  /** what they carry on the way there, and from place to place while they are at it */
  carry?: ThingId[];
  /** behind a counter or at a stove: they stay facing it */
  counter?: boolean;
  /** gone inside: not to be seen or spoken to */
  inside?: boolean;
  /** asleep: can be seen but only murmurs */
  asleep?: boolean;
  /** makes music (heard round about) */
  music?: boolean;
}

const STAND = { listen: 'idle', talk: ['n_talkA', 'n_talkB'] };
const COUNTER = { counter: true, listen: 'n_listen', talk: ['n_talkA', 'n_talkB'] };
const SEAT = { sit: true, listen: 'n_sitRest', talk: ['n_sitTalk'] };

export const ACTS = {
  stand: { ...STAND, steps: [{ a: 'n_listen', t: 9 }, { a: 'n_akimbo', t: 9 }, { a: 'idle', t: 6 }] },
  behind: { ...STAND, steps: [{ a: 'n_behind', t: 14 }, { a: 'idle', t: 4 }] },
  shop: { ...COUNTER, steps: [{ a: 'n_counter', t: 12 }, { a: 'n_arrange', t: 8.2 }, { a: 'n_mop', t: 7.68, hold: ['glassCloth'] }, { a: 'n_counter', t: 9 }, { a: 'n_wipe', t: 3.9 }, { a: 'n_listen', t: 7 }, { a: 'n_arrange', t: 4.2 }, { a: 'n_yawn', t: 4.2 }] },
  /** 小棠: tries out drinks and dances behind her stall when nobody looks */
  mix: { ...COUNTER, steps: [{ a: 'n_shake', t: 6.7, hold: ['shaker'] }, { a: 'n_groove', t: 11.52 }, { a: 'n_arrange', t: 8.2 }, { a: 'n_counter', t: 9 }, { a: 'n_mop', t: 7.68, hold: ['glassCloth'] }, { a: 'n_groove', t: 7.68 }] },
  grill: { ...COUNTER, steps: [{ a: 'n_grill', t: 16.8, hold: ['tongs', 'palmFanL'] }, { a: 'n_wipe', t: 3.9 }, { a: 'n_grill', t: 11.2, hold: ['tongs', 'palmFanL'] }, { a: 'n_counter', t: 5 }] },
  sweep: { listen: 'n_staff', talk: ['n_staff'], keep: ['broomUp'], carry: ['broomUp'], steps: [{ a: 'n_sweep', t: 14, hold: ['broom'] }, { a: 'n_staff', t: 5, hold: ['broomUp'] }, { a: 'n_sweep', t: 10, hold: ['broom'] }, { a: 'n_back', t: 6.2 }] },
  mend: { ...SEAT, keep: ['netLap'], steps: [{ a: 'n_mend', t: 22, hold: ['netLap', 'netNeedle'] }, { a: 'n_sitRest', t: 6, hold: ['netLap'] }] },
  fish: { listen: 'n_staff', talk: ['n_staff'], keep: ['rodUp'], carry: ['rodUp'], steps: [{ a: 'n_fish', t: 33, hold: ['rod'] }, { a: 'n_staff', t: 6, hold: ['rodUp'] }] },
  fan: { ...SEAT, steps: [{ a: 'n_fanSit', t: 15, hold: ['palmFan'] }, { a: 'n_sitRest', t: 9 }] },
  read: { ...SEAT, steps: [{ a: 'n_read', t: 25, hold: ['book'] }, { a: 'n_sitRest', t: 5 }] },
  sit: { ...SEAT, steps: [{ a: 'n_sitRest', t: 17 }, { a: 'chair', t: 8 }] },
  /** at a board, by themselves or with somebody (boards.ts moves the pieces) */
  board: { sit: true, listen: 'chairTable', talk: ['n_sitTalk'], steps: [{ a: 'n_ponder', t: 12.8 }, { a: 'chairTable', t: 7 }] },
  /** 青禾 among her tables: a cup polished, an eye on the boards, a look at the weather over the lawn */
  tea: { ...STAND, steps: [{ a: 'n_polish', t: 13.2, hold: ['cup', 'glassCloth'] }, { a: 'n_behind', t: 9 }, { a: 'n_think', t: 4.6 }, { a: 'n_listen', t: 8 }, { a: 'n_lookUp', t: 8.6 }, { a: 'n_polish', t: 9.9, hold: ['cup', 'glassCloth'] }, { a: 'n_stretch', t: 8.2 }] },
  /** 云婆婆 between her rows, the basket at her hip; and at the bamboo trays, turning what she has picked */
  pick: { ...STAND, keep: ['teaBasket'], carry: ['teaBasket'], steps: [{ a: 'n_pick', t: 24, hold: ['teaBasket'] }, { a: 'n_wipe', t: 3.9, hold: ['teaBasket'] }, { a: 'n_pick', t: 16, hold: ['teaBasket'] }, { a: 'n_scan', t: 6.8, hold: ['teaBasket'] }, { a: 'n_pick', t: 20, hold: ['teaBasket'] }, { a: 'n_back', t: 6.2, hold: ['teaBasket'] }] },
  wither: { ...COUNTER, steps: [{ a: 'n_arrange', t: 12.3 }, { a: 'n_smell', t: 7.6 }, { a: 'n_arrange', t: 8.2 }, { a: 'n_akimbo', t: 5 }, { a: 'n_arrange', t: 12.3 }, { a: 'n_think', t: 4.6 }] },
  teaShop: { ...COUNTER, steps: [{ a: 'n_counter', t: 9 }, { a: 'n_polish', t: 13.2, hold: ['cup', 'glassCloth'] }, { a: 'n_arrange', t: 8.2 }, { a: 'n_listen', t: 7 }, { a: 'n_mop', t: 7.68, hold: ['glassCloth'] }] },
  doze: { ...SEAT, asleep: true, steps: [{ a: 'chair', t: 30 }] },
  paint: { listen: 'n_listen', talk: ['n_talkA', 'n_talkB'], steps: [{ a: 'n_paint', t: 24.9, hold: ['brush', 'palette'] }, { a: 'n_measure', t: 6.6, hold: ['brush', 'palette'] }, { a: 'n_paint', t: 16.6, hold: ['brush', 'palette'] }, { a: 'n_think', t: 5 }] },
  strum: { listen: 'idle', talk: ['n_talkA', 'n_heart'], music: true, steps: [{ a: 'n_strum', t: 40 }, { a: 'idle', t: 4 }] },
  strumSit: { ...SEAT, music: true, steps: [{ a: 'n_strumSit', t: 60 }, { a: 'n_sitRest', t: 4 }] },
  taichi: { ...STAND, steps: [{ a: 'n_taichi', t: 33.4 }] },
  scan: { ...STAND, steps: [{ a: 'n_akimbo', t: 8 }, { a: 'n_scan', t: 7 }, { a: 'n_binoculars', t: 12, hold: ['binoculars'] }, { a: 'n_swing', t: 4.8 }, { a: 'idle', t: 5 }] },
  look: { ...STAND, steps: [{ a: 'n_akimbo', t: 8 }, { a: 'n_scan', t: 7 }, { a: 'idle', t: 6 }] },
  /** by the rail of the bathing deck at the plunge pool */
  watchPool: { ...STAND, steps: [{ a: 'n_listen', t: 8 }, { a: 'n_akimbo', t: 6 }, { a: 'n_talkA', t: 5.2 }, { a: 'n_laugh', t: 1.8 }, { a: 'idle', t: 5 }] },
  guide: { listen: 'n_staff', talk: ['n_staff'], keep: ['staff'], carry: ['staff'], steps: [{ a: 'n_staff', t: 22, hold: ['staff'] }] },
  water: { ...STAND, carry: ['wateringCan'], steps: [{ a: 'water', t: 9, hold: ['wateringCan'] }, { a: 'n_smell', t: 7.6 }, { a: 'water', t: 7, hold: ['wateringCan'] }, { a: 'n_back', t: 6.2 }] },
  dig: { ...STAND, steps: [{ a: 'n_squat', t: 17 }, { a: 'cheer', t: 1.6 }, { a: 'n_squat', t: 13.6 }, { a: 'n_dust', t: 2.3 }, { a: 'n_akimbo', t: 3 }] },
  photo: { ...STAND, steps: [{ a: 'n_photo', t: 10.8, hold: ['camera', 'cameraStrapUp'] }, { a: 'n_think', t: 4 }, { a: 'n_photo', t: 5.4, hold: ['camera', 'cameraStrapUp'] }] },
  pose: { ...STAND, steps: [{ a: 'n_vee', t: 9.6 }, { a: 'n_akimbo', t: 5 }, { a: 'n_heart', t: 5.2 }, { a: 'n_vee', t: 6.4 }] },
  dance: { ...STAND, steps: [{ a: 'dance', t: 15 }, { a: 'dance', t: 13 }, { a: 'n_laugh', t: 1.8 }, { a: 'dance', t: 15 }, { a: 'idle', t: 3 }] },
  chat: { ...STAND, steps: [{ a: 'n_talkA', t: 5.2 }, { a: 'n_listen', t: 7 }, { a: 'n_talkB', t: 5.6 }, { a: 'n_laugh', t: 1.8 }, { a: 'n_listen', t: 6 }] },
  chatSit: { ...SEAT, steps: [{ a: 'n_sitTalk', t: 4.8 }, { a: 'n_sitRest', t: 8 }, { a: 'n_sitTalk', t: 7.2 }, { a: 'n_sitRest', t: 5 }] },
  host: { ...STAND, steps: [{ a: 'n_listen', t: 14 }, { a: 'n_behind', t: 9 }, { a: 'n_listen', t: 7 }] },
  bar: { ...COUNTER, steps: [{ a: 'n_polish', t: 19.8, hold: ['stemGlass', 'glassCloth'] }, { a: 'n_counter', t: 8 }, { a: 'n_shake', t: 6.7, hold: ['shaker'] }, { a: 'n_arrange', t: 4.1 }, { a: 'n_mop', t: 7.68, hold: ['glassCloth'] }] },
  cook: { ...COUNTER, steps: [{ a: 'n_wok', t: 21, hold: ['turner'] }, { a: 'n_wipe', t: 3.9 }, { a: 'n_arrange', t: 8.2 }] },
  brew: { ...COUNTER, steps: [{ a: 'n_counter', t: 9 }, { a: 'n_latte', t: 9.6, hold: ['cup', 'milkJug', 'milkStream'] }, { a: 'n_polish', t: 9.9, hold: ['cup', 'glassCloth'] }, { a: 'n_arrange', t: 8.2 }, { a: 'n_listen', t: 6 }] },
  latte: { ...COUNTER, steps: [{ a: 'n_latte', t: 9.6, hold: ['cup', 'milkJug', 'milkStream'] }, { a: 'n_arrange', t: 8.2 }, { a: 'n_think', t: 3.4 }, { a: 'n_latte', t: 9.6, hold: ['cup', 'milkJug', 'milkStream'] }, { a: 'n_counter', t: 6 }] },
  bake: { ...COUNTER, keep: ['dough'], steps: [{ a: 'n_knead', t: 16.8, hold: ['dough'] }, { a: 'n_arrange', t: 8.2, hold: ['dough'] }, { a: 'n_knead', t: 11.2, hold: ['dough'] }, { a: 'n_counter', t: 6, hold: ['dough'] }] },
  /** the balloon: is the sky any good, and the envelope still in one piece? */
  check: { ...STAND, steps: [{ a: 'n_lookUp', t: 8.6 }, { a: 'n_akimbo', t: 8 }, { a: 'n_wipe', t: 3.9 }, { a: 'n_scan', t: 6.8 }, { a: 'n_back', t: 6.2 }] },
  /** 秦姐 at the regulator of the little train (rail/Train.ts moves her and lays her hands on it) */
  engine: { ...COUNTER, steps: [{ a: 'footplate', t: 30 }] },
  /** loosening up in the morning */
  warm: { ...STAND, steps: [{ a: 'n_stretch', t: 8.2 }, { a: 'n_swing', t: 8 }, { a: 'n_squats', t: 10 }, { a: 'n_akimbo', t: 4 }, { a: 'n_swing', t: 4.8 }] },
  wake: { ...STAND, steps: [{ a: 'n_yawn', t: 4.2 }, { a: 'n_stretch', t: 8.2 }, { a: 'idle', t: 4 }] },
  hammer: { ...STAND, carry: ['hammer'], steps: [{ a: 'n_hammer', t: 11.6, hold: ['hammer'] }, { a: 'n_wipe', t: 3.9 }, { a: 'n_hammer', t: 5.8, hold: ['hammer'] }, { a: 'n_think', t: 4.6 }] },
  /** 小林, when 小雅 is out of sight */
  propose: { ...STAND, steps: [{ a: 'n_propose', t: 11.2, hold: ['ringBox'] }, { a: 'n_think', t: 4.6 }, { a: 'n_propose', t: 11.2, hold: ['ringBox'] }, { a: 'n_scan', t: 6.8 }] },
  treat: { listen: 'n_treat', talk: ['n_treat'], keep: ['fruitBasket'], carry: ['fruitBasket'], steps: [{ a: 'n_treat', t: 13.6, hold: ['fruitBasket'] }] },
  shells: { ...STAND, steps: [{ a: 'n_squat', t: 10.2 }, { a: 'n_dust', t: 2.3 }, { a: 'n_behind', t: 7.4 }, { a: 'n_squat', t: 6.8 }, { a: 'n_akimbo', t: 5 }] },
  /** on the run (Stop.path): what they do when they stop for breath */
  tag: { ...STAND, steps: [{ a: 'n_laugh', t: 1.8 }, { a: 'cheer', t: 1.6 }] },
  jog: { ...STAND, steps: [{ a: 'n_swing', t: 3.2 }, { a: 'n_wipe', t: 3.9 }] },
  /** the bell: Islanders has the log swing along (see `rings`) */
  ring: { ...STAND, steps: [{ a: 'bellPullR', t: 3.3 }, { a: 'n_behind', t: 7 }] },
  /** New Year's nights: eyes on the sky over the bay; the bell keeper waits for midnight */
  gaze: { ...STAND, steps: [{ a: 'n_lookUp', t: 8.6 }, { a: 'n_behind', t: 5 }, { a: 'n_lookUp', t: 8.6 }, { a: 'n_akimbo', t: 4 }] },
  vigil: { ...STAND, steps: [{ a: 'n_behind', t: 12 }, { a: 'n_lookUp', t: 8.6 }] },
  /** 小棠 by the fire, once 阿音 has said it (stories/Song.ts) */
  jam: { ...STAND, steps: [{ a: 'n_shake', t: 13.4, hold: ['shaker'] }, { a: 'n_groove', t: 11.52 }, { a: 'n_laugh', t: 1.8 }] },
  /** 陈伯, with something to give away (stories/Glow.ts) */
  lamp: { listen: 'n_staff', talk: ['n_staff'], keep: ['mastLamp'], steps: [{ a: 'n_staff', t: 20, hold: ['mastLamp'] }] },
  desk: { ...COUNTER, steps: [{ a: 'n_listen', t: 13.6 }, { a: 'n_arrange', t: 8.2 }, { a: 'n_counter', t: 10.4 }, { a: 'n_stretch', t: 8.2 }, { a: 'n_listen', t: 6.8 }] },
  /** the bar on the roof, under the sky */
  stars: { ...COUNTER, steps: [{ a: 'n_polish', t: 13.2, hold: ['stemGlass', 'glassCloth'] }, { a: 'n_lookUp', t: 8.6 }, { a: 'n_shake', t: 6.7, hold: ['shaker'] }, { a: 'n_groove', t: 7.68 }, { a: 'n_mop', t: 7.68, hold: ['glassCloth'] }, { a: 'n_yawn', t: 4.2 }] },
  /** 小潮 at her counter: wax rubbed on in small circles, a board looked at along its length */
  wax: { ...COUNTER, steps: [{ a: 'n_mop', t: 11.52, hold: ['glassCloth'] }, { a: 'n_arrange', t: 8.2 }, { a: 'n_counter', t: 9 }, { a: 'n_groove', t: 7.68 }, { a: 'n_listen', t: 7 }, { a: 'n_stretch', t: 8.2 }] },
  /** 椰叔: in no hurry at all */
  beachBar: { ...COUNTER, steps: [{ a: 'n_bar', t: 11 }, { a: 'n_shake', t: 6.7, hold: ['shaker'] }, { a: 'n_polish', t: 13.2, hold: ['cup', 'glassCloth'] }, { a: 'n_yawn', t: 4.2 }, { a: 'n_barArrange', t: 8.2 }, { a: 'n_groove', t: 7.68 }, { a: 'n_back', t: 6.2 }] },
  /** on a round with the tray (Npc.round) */
  serve: { listen: 'n_serve', talk: ['n_serve'], keep: ['tray'], steps: [{ a: 'n_serve', t: 20, hold: ['tray'] }] },
  /** under a roof while it rains */
  shelter: { ...STAND, steps: [{ a: 'n_dust', t: 2.3 }, { a: 'n_lookUp', t: 8.6 }, { a: 'n_behind', t: 9 }, { a: 'n_listen', t: 7 }, { a: 'n_akimbo', t: 6 }, { a: 'n_lookUp', t: 5 }] },
  /** 七日滩 (weekDays.ts): behind the cloth of the shadow theatre, at its drum, at the long table, among the paper lanterns */
  puppet: { ...STAND, steps: [{ a: 'n_arrange', t: 12.3 }, { a: 'n_groove', t: 7.68 }, { a: 'n_arrange', t: 8.2 }] },
  drum: { listen: 'idle', talk: ['n_talkA'], steps: [{ a: 'drumming', t: 14 }, { a: 'n_listen', t: 4 }] },
  feast: { sit: true, listen: 'chairTable', talk: ['n_sitTalk'], steps: [{ a: 'chairEat', t: 2.3, hold: ['chopsticks'] }, { a: 'chairTable', t: 2.5 }, { a: 'chairEat', t: 2.3, hold: ['chopsticks'] }, { a: 'n_sitTalk', t: 4.8 }, { a: 'chairTable', t: 3.4 }, { a: 'chairSip', t: 2.9, hold: ['feastCup'] }, { a: 'chairTable', t: 4.2 }] },
  lanternDesk: { ...STAND, steps: [{ a: 'n_arrange', t: 8.2 }, { a: 'n_listen', t: 8 }, { a: 'n_lookUp', t: 8.6 }] },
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
  /** too far to walk: they stay where they are until nobody looks, and are there the next time somebody does */
  far?: boolean;
  /** the same, but whoever is standing there sees them come: they appear at one of these places that is out of sight, and walk from there */
  ways?: readonly [number, number][];
  /** they do not stay put but go round these places one after the other, in straight lines, stopping for `halt` seconds at each to do what they do; `pace` in metres a second. With `rest`, only every so many places. */
  path?: [number, number][]; pace?: number; halt?: number; rest?: number;
}

export interface Person {
  id: string;
  /** size of a child (whose look says `child`); grown-ups are 1 */
  size?: number;
  look: Partial<Look>;
  /** always worn */
  wear?: { id: ThingId; tint?: number }[];
  /** what they hold only in one of the stories (stories/) */
  has?: ThingId[];
  day: Stop[];
  /** hurries instead of strolling */
  runs?: boolean;
  /** what they dance (DANCES in player/character/poses.ts), one after the other */
  dances?: string[];
  /** works in a building and never leaves it: which one, and as what (the building's own data say where that is) */
  post?: { building: string; role: string; /** which of several with the same job, from 0 */ n?: number; /** this much closer to the counter than the building says (metres), and to their left */ up?: number; side?: number };
}

const plain = { topPattern: 'none', bottomPattern: 'none', glasses: false, flower: false, beard: false, moustache: false, over: 'none', hat: 'none' } as const;

/** where 豆豆 and 小鱼儿 chase each other */
const TAG: [number, number][] = [[-25, 212], [-20, 215], [-24, 218], [-31, 218.5], [-35, 215], [-32, 212.5]];

export const PEOPLE: Person[] = [
  {
    id: 'haishen',
    look: { ...plain, body: 'female', skin: 3, eyes: 'dark', hair: 'Hair_Buns', hairColor: '#3a2a22', covered: true, top: 'Top_Tee', topColor: '#d9653f', topAccent: '#f6e2b8', topPattern: 'floral', bottom: 'Bottom_Pants', bottomColor: '#5b4a3c', bottomAccent: '#3f3228', swimColor: '#5b4a3c', over: 'Over_Apron', overColor: '#f6e2b8', shoes: 'Shoes_Sandals', shoesColor: '#8a5a3a' },
    wear: [{ id: 'headscarf', tint: 0xf2c84b }],
    day: [{ h: 6.2, at: 'stall:fruit', do: 'shop' }, { h: 10.2, at: 'sand:treat', do: 'treat' }, { h: 11.3, at: 'stall:fruit', do: 'shop' }, { h: 18.2, at: 'market:benchA', do: 'chatSit' }, { h: 21.2, at: 'home:hai', do: 'inside', far: true }],
  },
  {
    id: 'agui',
    look: { ...plain, body: 'male', skin: 2, eyes: 'brown', hair: 'Hair_Buzzed', hairColor: '#1d1512', beard: true, top: 'Top_Tank', topColor: '#f6f1e7', topAccent: '#c94f3d', bottom: 'Bottom_Pants', bottomColor: '#3d4a57', bottomAccent: '#2c3640', swimColor: '#22242b', over: 'Over_Apron', overColor: '#3c4650', shoes: 'Shoes_Sandals', shoesColor: '#4a4a52' },
    wear: [{ id: 'neckTowel', tint: 0x8fc6d8 }],
    day: [{ h: 8.2, at: 'visit:fish', do: 'chat' }, { h: 9.2, at: 'stall:grill', do: 'grill' }, { h: 20.2, at: 'fire:1', do: 'chatSit' }, { h: 23, at: 'home:gui', do: 'inside', far: true }],
  },
  {
    id: 'tang',
    dances: ['dance_hula', 'dance', 'dance_seaweed', 'dance_disco', 'dance_shuffle'],
    look: { ...plain, body: 'female', skin: 1, eyes: 'hazel', hair: 'Hair_Pony', hairColor: '#8c4a2b', top: 'Top_Crop', topColor: '#7fd0c4', topAccent: '#f6f1e7', topPattern: 'dots', bottom: 'Bottom_Skirt', bottomColor: '#f6f1e7', bottomAccent: '#e8799a', swimColor: '#e8799a', shoes: 'Shoes_Sandals', shoesColor: '#f2c84b', flower: true, flowerColor: '#e8799a' },
    has: ['sheet'],
    day: [{ h: 7.6, at: 'stall:drinks', do: 'mix' }, { h: 18.6, at: 'fire:dance', do: 'dance' }, { h: 22.6, at: 'home:tang', do: 'inside', far: true }],
  },
  {
    id: 'dapeng',
    look: { ...plain, body: 'male', skin: 4, eyes: 'dark', hair: 'Hair_SimpleParted', hairColor: '#1d1512', top: 'Top_Tee', topColor: '#2f5f8f', topAccent: '#f6f1e7', topPattern: 'stripes', bottom: 'Bottom_Shorts', bottomColor: '#7a6a50', bottomAccent: '#5a4a38', swimColor: '#22242b', over: 'Over_Apron', overColor: '#2f6f7e', shoes: 'none' },
    wear: [{ id: 'hatBamboo' }],
    day: [{ h: 4.9, at: 'pier:end2', do: 'fish', far: true }, { h: 6.5, at: 'stall:fish', do: 'shop', far: true }, { h: 13.7, at: 'visit:grill', do: 'chat' }, { h: 14.7, at: 'stall:fish', do: 'shop' }, { h: 16.4, at: [30, 221], yaw: 0, do: 'fish' }, { h: 19.6, at: 'village:tree2', do: 'sit', far: true }, { h: 21.8, at: 'home:peng', do: 'inside', far: true }],
  },
  {
    id: 'chenbo',
    look: { ...plain, body: 'male', skin: 4, eyes: 'grey', hair: 'Hair_Buzzed', hairColor: '#cfccc6', top: 'Top_Long', topColor: '#6f8391', topAccent: '#4d5f6b', bottom: 'Bottom_Pants', bottomColor: '#8a7a5c', bottomAccent: '#6a5c44', swimColor: '#4a4a52', shoes: 'Shoes_Sandals', shoesColor: '#5a4030', beard: true },
    wear: [{ id: 'hatBamboo' }], has: ['mastLamp'],
    day: [{ h: 4.8, at: 'pier:end', do: 'fish' }, { h: 9.4, at: 'pier:log', do: 'mend' }, { h: 13, at: 'pier:bench', do: 'fan' }, { h: 16, at: 'pier:end', do: 'fish' }, { h: 19.4, at: 'pier:bench', do: 'sit' }, { h: 21.4, at: 'home:shed', do: 'inside' }],
  },
  {
    id: 'qiuyi',
    look: { ...plain, body: 'female', skin: 3, eyes: 'brown', hair: 'Hair_SimpleParted', hairColor: '#2a1d17', covered: true, top: 'Top_Tee', topColor: '#7a94a8', topAccent: '#e8d9bd', topPattern: 'check', bottom: 'Bottom_Pants', bottomColor: '#3c5566', bottomAccent: '#2c404d', swimColor: '#2f5f8f', shoes: 'Shoes_Sandals', shoesColor: '#3f3228' },
    wear: [{ id: 'headscarf', tint: 0xd96a5a }],
    day: [{ h: 5.8, at: 'pier:stall', do: 'shop' }, { h: 12, at: [252.4, 288.6], yaw: 0.3, do: 'sweep' }, { h: 13, at: 'pier:bench2', do: 'chatSit' }, { h: 14.2, at: 'pier:stall', do: 'shop' }, { h: 17.4, at: [255.6, 285.2], yaw: -0.6, do: 'sweep' }, { h: 19.6, at: 'pier:bench2', do: 'chatSit' }, { h: 21, at: 'home:shed', do: 'inside' }],
  },
  {
    id: 'doudou', size: 0.7, runs: true,
    dances: ['dance_floss', 'dance_seaweed', 'dance_robot', 'dance_kemu'],
    look: { ...plain, body: 'male', child: true, skin: 3, eyes: 'dark', hair: 'Hair_SimpleParted', hairColor: '#1d1512', top: 'Top_Tee', topColor: '#f2c84b', topAccent: '#e2574c', topPattern: 'stripes', bottom: 'Bottom_Shorts', bottomColor: '#4f86d9', bottomAccent: '#f6f1e7', swimColor: '#4f86d9', shoes: 'none' },
    day: [{ h: 7.4, at: 'sand:a', do: 'dig' }, { h: 11.6, at: [4.6, 194.6], yaw: 2.9, do: 'chat' }, { h: 13.4, at: 'pool:a', do: 'watchPool', far: true }, { h: 15.6, at: 'sand:a', do: 'tag', path: TAG, pace: 2.7, halt: 3.4, rest: 12, far: true }, { h: 17, at: 'sand:a', do: 'dig' }, { h: 18.4, at: [-59.5, 178.4], yaw: 3.6, do: 'dance' }, { h: 20.4, at: 'home:hai', do: 'inside', far: true }],
  },
  {
    id: 'yuer', size: 0.73, runs: true,
    look: { ...plain, body: 'male', child: true, skin: 2, eyes: 'brown', hair: 'Hair_Buns', hairColor: '#2a1d17', top: 'Top_Tee', topColor: '#39a6a3', topAccent: '#f6f1e7', topPattern: 'waves', bottom: 'Bottom_Shorts', bottomColor: '#f2a65a', bottomAccent: '#f6f1e7', swimColor: '#39a6a3', shoes: 'none', flower: true, flowerColor: '#f2c84b' },
    day: [{ h: 7, at: 'sand:b', do: 'dig' }, { h: 11.4, at: [6.0, 194.8], yaw: 3.4, do: 'chat' }, { h: 13.2, at: 'pool:b', do: 'watchPool', far: true }, { h: 15.6, at: 'sand:b', do: 'tag', path: [...TAG.slice(2), ...TAG.slice(0, 2)], pace: 2.7, halt: 3.4, rest: 12, far: true }, { h: 17, at: 'sand:b', do: 'dig' }, { h: 18.2, at: [-58.2, 177.2], yaw: 4, do: 'chat' }, { h: 20.2, at: 'home:liu', do: 'inside', far: true }],
  },
  {
    id: 'linnainai',
    look: { ...plain, body: 'female', skin: 1, eyes: 'brown', hair: 'Hair_Bun', hairColor: '#a8a6a2', top: 'Top_Tee', topColor: '#b9a7d6', topAccent: '#f6f1e7', topPattern: 'floral', bottom: 'Bottom_Pants', bottomColor: '#6d6a86', bottomAccent: '#4f4c66', swimColor: '#6d6a86', shoes: 'Shoes_Sandals', shoesColor: '#5a4a5c' },
    wear: [{ id: 'glassesRound' }],
    day: [{ h: 6.6, at: 'clearing:flowers', do: 'water' }, { h: 8.8, at: 'visit:fruit', do: 'chat' }, { h: 10.4, at: 'clearing:bench', do: 'read' }, { h: 11.7, at: 'grove:boardA', do: 'board' }, { h: 13.1, at: 'pool:c', do: 'watchPool', far: true }, { h: 15.7, at: 'clearing:well', do: 'water', far: true }, { h: 17.2, at: 'clearing:bench', do: 'fan' }, { h: 18.2, at: 'grove:boardA', do: 'board' }, { h: 20, at: 'home:mill', do: 'inside' }],
  },
  {
    id: 'laozhong',
    look: { ...plain, body: 'male', skin: 1, eyes: 'dark', hair: 'none', hairColor: '#e8e6e0', top: 'Top_Long', topColor: '#e9e4d6', topAccent: '#b9b09a', bottom: 'Bottom_Pants', bottomColor: '#5c6a66', bottomAccent: '#46524e', swimColor: '#4a4a52', shoes: 'Shoes_Sandals', shoesColor: '#3a3028' },
    wear: [{ id: 'beardLong' }],
    day: [{ h: 5, at: 'bell:front', do: 'taichi' }, { h: 7.2, at: 'bell:rope', do: 'ring' }, { h: 7.9, at: 'bell:side', do: 'sweep' }, { h: 12, at: 'pavilion:0', do: 'read' }, { h: 14.4, at: 'bell:front', do: 'sweep' }, { h: 16, at: 'bell:front', do: 'taichi' }, { h: 17.2, at: 'bell:rope', do: 'ring' }, { h: 18, at: 'pavilion:0', do: 'sit' }, { h: 19.5, at: 'home:zhong', do: 'inside', far: true }, { h: 21.7, at: 'pavilion:0', do: 'doze', far: true }],
  },
  {
    id: 'laoqiao',
    look: { ...plain, body: 'male', skin: 2, eyes: 'blue', hair: 'Hair_SimpleParted', hairColor: '#c9c6c0', moustache: true, top: 'Top_Shirt', topColor: '#c9764a', topAccent: '#7a4a2e', topPattern: 'check', bottom: 'Bottom_Pants', bottomColor: '#4a4238', bottomAccent: '#332c25', swimColor: '#4a4a52', over: 'Over_Vest', overColor: '#6b4a30', shoes: 'Shoes_Sandals', shoesColor: '#4a3426', hat: 'Hat_Bucket', hatColor: '#7a5a3c' },
    wear: [{ id: 'neckTowel', tint: 0xd9534a }],
    day: [{ h: 6.4, at: 'balloon:a', do: 'check' }, { h: 9.4, at: 'balloon:b', do: 'check' }, { h: 11.8, at: 'grove:boardB', do: 'board' }, { h: 13.8, at: 'balloon:b', do: 'scan' }, { h: 18.3, at: 'grove:boardB', do: 'board' }, { h: 20.1, at: 'home:mill', do: 'inside' }],
  },
  {
    id: 'alang',
    look: { ...plain, body: 'male', skin: 5, eyes: 'hazel', hair: 'Hair_Long', hairColor: '#b8823f', covered: true, top: 'none', bottom: 'Bottom_Shorts', bottomColor: '#2f8fa3', bottomAccent: '#f6f1e7', bottomPattern: 'floral', swimColor: '#22242b', shoes: 'none' },
    wear: [{ id: 'visor', tint: 0xf6f1e7 }],
    day: [{ h: 5.8, at: [532, 72.5], yaw: Math.PI / 2, do: 'warm' }, { h: 7.4, at: [532, 72.5], yaw: Math.PI / 2, do: 'look' }, { h: 9.6, at: [512.5, 88.6], yaw: 1.5, do: 'stand' }, { h: 11.8, at: 'visit:drinks', do: 'chat', far: true }, { h: 12.7, at: 'visit:grill', do: 'chat' }, { h: 13.6, at: 'surf:bench', do: 'sit', far: true }, { h: 15, at: [531, 79], yaw: 1.4, do: 'look' }, { h: 19, at: 'surf:bench', do: 'sit' }, { h: 22.4, at: 'home:surf', do: 'inside' }],
  },
  {
    id: 'miduo',
    look: { ...plain, body: 'female', skin: 0, eyes: 'grey', hair: 'Hair_Long', hairColor: '#4a2f22', top: 'Top_Shirt', topColor: '#f6f1e7', topAccent: '#4f86d9', topPattern: 'none', bottom: 'Bottom_Pants', bottomColor: '#5f7fa3', bottomAccent: '#45607d', swimColor: '#4f86d9', over: 'Over_Apron', overColor: '#8fb0c9', shoes: 'Shoes_Sandals', shoesColor: '#c9a27a', hat: 'Hat_Straw', hatColor: '#4f86d9' },
    day: [{ h: 6.4, at: 'lagoon:easel', do: 'paint' }, { h: 12, at: 'lagoon:bench', do: 'sit' }, { h: 13.6, at: 'lagoon:easel', do: 'paint' }, { h: 18.8, at: 'lagoon:shore', do: 'behind' }, { h: 19.6, at: 'fire:b', do: 'chat', far: true }, { h: 21.8, at: 'home:mi', do: 'inside', far: true }],
  },
  {
    id: 'daliu',
    look: { ...plain, body: 'male', skin: 4, eyes: 'brown', hair: 'Hair_Buzzed', hairColor: '#1d1512', top: 'Top_Tank', topColor: '#e2453c', topAccent: '#f6f1e7', bottom: 'Bottom_Shorts', bottomColor: '#e2453c', bottomAccent: '#f6f1e7', swimColor: '#e2453c', shoes: 'none' },
    wear: [{ id: 'whistle' }, { id: 'visor', tint: 0xf6f1e7 }],
    day: [{ h: 5.6, at: [-55.4, 216], yaw: 1.57, do: 'jog', path: [[-55.4, 216], [-36, 217.5], [-16, 217.5], [-36, 217.5]], pace: 2.7, halt: 7.1, rest: 4 }, { h: 6.8, at: [-55.4, 216], yaw: 0.05, do: 'warm' }, { h: 7.8, at: [-55.4, 216], yaw: 0.05, do: 'scan' }, { h: 10, at: [-30.2, 206.8], yaw: 0.9, do: 'stand' }, { h: 11, at: [-40, 219], yaw: 0, do: 'scan' }, { h: 14.4, at: [14.5, 210.5], yaw: 0.6, do: 'scan' }, { h: 15.7, at: [-55.4, 216], yaw: 0.05, do: 'scan' }, { h: 19.2, at: 'fire:0', do: 'chatSit' }, { h: 22, at: 'home:liu', do: 'inside', far: true }],
  },
  {
    id: 'ayin',
    look: { ...plain, body: 'male', skin: 1, eyes: 'hazel', hair: 'Hair_Long', hairColor: '#6b4423', top: 'Top_Long', topColor: '#8fae9a', topAccent: '#f6f1e7', topPattern: 'none', bottom: 'Bottom_Shorts', bottomColor: '#e8d9bd', bottomAccent: '#8a5a3a', swimColor: '#8a5a3a', shoes: 'Shoes_Sandals', shoesColor: '#6b4a30' },
    wear: [{ id: 'ukulele' }],
    day: [{ h: 9, at: 'bay:bench', do: 'strumSit' }, { h: 13, at: [17.4, 196.4], yaw: 0.5, do: 'strum' }, { h: 15.2, at: 'village:tree', do: 'strumSit', far: true }, { h: 17.6, at: 'fire:stool', do: 'strumSit', far: true }, { h: 23.4, at: 'home:gui', do: 'inside', far: true }],
  },
  {
    id: 'shitou',
    look: { ...plain, body: 'male', skin: 3, eyes: 'dark', hair: 'Hair_SimpleParted', hairColor: '#2a1d17', top: 'Top_Tee', topColor: '#6a7a4a', topAccent: '#4a5634', bottom: 'Bottom_Pants', bottomColor: '#8a7a5c', bottomAccent: '#5a4a38', swimColor: '#4a4a52', over: 'Over_Vest', overColor: '#d9743a', shoes: 'Shoes_Sandals', shoesColor: '#5a4030', hat: 'Hat_Bucket', hatColor: '#6a7a4a' },
    wear: [{ id: 'rucksack', tint: 0xd9743a }],
    day: [{ h: 5.4, at: 'village:block', do: 'wake', far: true }, { h: 5.9, at: 'trail:head', do: 'guide', far: true }, { h: 8.4, at: 'trail:sign', do: 'hammer' }, { h: 10.3, at: 'trail:head', do: 'guide' }, { h: 11.6, at: 'trail:fork', do: 'guide' }, { h: 14.6, at: 'trail:head', do: 'guide' }, { h: 17.8, at: 'pavilion:1', do: 'chatSit', far: true }, { h: 19.8, at: 'fire:a', do: 'chat', far: true }, { h: 22, at: 'home:shi', do: 'inside', far: true }],
  },
  {
    id: 'xiaolin',
    look: { ...plain, body: 'male', skin: 0, eyes: 'brown', hair: 'Hair_SimpleParted', hairColor: '#2a1d17', top: 'Top_Shirt', topColor: '#3fa88f', topAccent: '#f6e2b8', topPattern: 'palms', bottom: 'Bottom_Shorts', bottomColor: '#e8d9bd', bottomAccent: '#8a5a3a', swimColor: '#4f86d9', shoes: 'Shoes_Sandals', shoesColor: '#4a4a52' },
    wear: [{ id: 'cameraStrap' }, { id: 'cameraHung' }, { id: 'ringPlain' }],
    day: [{ h: 8.2, at: [-6.6, 213], yaw: 0.35, do: 'photo' }, { h: 11.8, at: 'bay:picnicA', do: 'chatSit' }, { h: 14, at: [20.6, 202.8], yaw: 0.2, do: 'photo' }, { h: 16.8, at: [-84, 212.6], yaw: -0.25, do: 'photo' }, { h: 18.6, at: [-84, 212.6], yaw: -0.25, do: 'propose' }, { h: 20.4, at: 'home:villa', do: 'inside' }],
  },
  {
    id: 'xiaoya',
    look: { ...plain, body: 'female', skin: 1, eyes: 'brown', hair: 'Hair_Long', hairColor: '#2a1d17', top: 'Top_Tank', topColor: '#e8799a', topAccent: '#f6f1e7', bottom: 'Bottom_Skirt', bottomColor: '#f6f1e7', bottomAccent: '#e8799a', bottomPattern: 'floral', swimColor: '#e8799a', shoes: 'Shoes_Sandals', shoesColor: '#e8d9bd', hat: 'Hat_Straw', hatColor: '#e8799a' },
    wear: [{ id: 'ringStone' }],
    day: [{ h: 8.2, at: [-5.4, 216.4], yaw: 3.5, do: 'pose' }, { h: 11.8, at: 'bay:picnicB', do: 'chatSit' }, { h: 14, at: [21.4, 206.4], yaw: 3.36, do: 'pose' }, { h: 16.8, at: [-84.9, 216], yaw: 2.9, do: 'pose' }, { h: 18.2, at: [-64, 217.5], yaw: 0.6, do: 'shells' }, { h: 20.3, at: 'home:villa', do: 'inside' }],
  },
  // ---- the restaurant, open day and night
  {
    id: 'alan', post: { building: 'rest', role: 'host' },
    look: { ...plain, body: 'female', skin: 2, eyes: 'brown', hair: 'Hair_Bun', hairColor: '#1d1512', top: 'Top_Shirt', topColor: '#f6f1e7', topAccent: '#2f6f7e', bottom: 'Bottom_Pants', bottomColor: '#24505c', bottomAccent: '#d9b45a', swimColor: '#24505c', over: 'Over_Vest', overColor: '#24505c', shoes: 'Shoes_Sandals', shoesColor: '#22242b', flower: true, flowerColor: '#f6f1e7' },
    wear: [{ id: 'bowTie', tint: 0x2f6f7e }],
    day: [{ h: 0, at: 'rest:host', do: 'host' }],
  },
  {
    id: 'aji', post: { building: 'rest', role: 'bartender' },
    look: { ...plain, body: 'male', skin: 1, eyes: 'green', hair: 'Hair_SimpleParted', hairColor: '#3a2a22', beard: true, top: 'Top_Shirt', topColor: '#f6f1e7', topAccent: '#22242b', bottom: 'Bottom_Pants', bottomColor: '#22242b', bottomAccent: '#3a3d46', swimColor: '#22242b', over: 'Over_Vest', overColor: '#2a2c33', shoes: 'Shoes_Sandals', shoesColor: '#22242b' },
    wear: [{ id: 'bowTie', tint: 0x8f2f38 }],
    day: [{ h: 0, at: 'rest:bartender', do: 'bar' }],
  },
  {
    id: 'fushu', post: { building: 'rest', role: 'cook' },
    look: { ...plain, body: 'male', skin: 2, eyes: 'dark', hair: 'Hair_Buzzed', hairColor: '#8a8680', covered: true, moustache: true, top: 'Top_Shirt', topColor: '#fbfaf6', topAccent: '#c94f3d', bottom: 'Bottom_Pants', bottomColor: '#4a4a52', bottomAccent: '#33343a', swimColor: '#4a4a52', over: 'Over_Apron', overColor: '#f6f1e7', shoes: 'Shoes_Sandals', shoesColor: '#22242b' },
    wear: [{ id: 'toque' }, { id: 'neckTowel', tint: 0xd9534a }],
    day: [{ h: 0, at: 'rest:cook', do: 'cook' }],
  },
  {
    id: 'ache', post: { building: 'rest', role: 'waiter' },
    look: { ...plain, body: 'male', skin: 3, eyes: 'brown', hair: 'Hair_SimpleParted', hairColor: '#1d1512', top: 'Top_Shirt', topColor: '#f6f1e7', topAccent: '#2f6f7e', bottom: 'Bottom_Pants', bottomColor: '#24505c', bottomAccent: '#1b3d47', swimColor: '#24505c', over: 'Over_Apron', overColor: '#24505c', shoes: 'Shoes_Sandals', shoesColor: '#22242b' },
    wear: [{ id: 'bowTie', tint: 0x2f6f7e }],
    day: [{ h: 0, at: 'rest:waiter', do: 'serve' }],
  },
  // ---- the café on the hillside
  {
    id: 'sumo', post: { building: 'cafe', role: 'barista', up: 0.42 },
    look: { ...plain, body: 'female', skin: 1, eyes: 'brown', hair: 'Hair_Bun', hairColor: '#5a3524', top: 'Top_Shirt', topColor: '#f3ebdc', topAccent: '#b8433f', bottom: 'Bottom_Pants', bottomColor: '#6a4a3a', bottomAccent: '#4a3328', swimColor: '#b8433f', over: 'Over_Apron', overColor: '#8f3a3c', shoes: 'Shoes_Sandals', shoesColor: '#4a3328', flower: true, flowerColor: '#d9434f' },
    day: [{ h: 0, at: 'cafe:barista', do: 'brew' }],
  },
  {
    id: 'azhe', post: { building: 'cafe', role: 'barista', n: 1, up: 0.42 },
    look: { ...plain, body: 'male', skin: 2, eyes: 'dark', hair: 'Hair_SimpleParted', hairColor: '#2a1d17', top: 'Top_Tee', topColor: '#f3ebdc', topAccent: '#6a4a3a', bottom: 'Bottom_Pants', bottomColor: '#3d4a57', bottomAccent: '#2c3640', swimColor: '#3d4a57', over: 'Over_Apron', overColor: '#5a3d2e', shoes: 'Shoes_Sandals', shoesColor: '#22242b' },
    wear: [{ id: 'glassesRound' }],
    day: [{ h: 0, at: 'cafe:barista1', do: 'latte' }],
  },
  {
    id: 'maishu', post: { building: 'cafe', role: 'baker', up: 0.52, side: 0.47 },
    look: { ...plain, body: 'male', skin: 1, eyes: 'hazel', hair: 'Hair_Buzzed', hairColor: '#7a5a40', covered: true, moustache: true, beard: true, top: 'Top_Shirt', topColor: '#fbfaf6', topAccent: '#c98a4a', bottom: 'Bottom_Pants', bottomColor: '#8a7a5c', bottomAccent: '#6a5c44', swimColor: '#8a7a5c', over: 'Over_Apron', overColor: '#e0b070', shoes: 'Shoes_Sandals', shoesColor: '#5a4030' },
    wear: [{ id: 'toque' }],
    day: [{ h: 0, at: 'cafe:baker', do: 'bake' }],
  },
  {
    id: 'xiaoman', post: { building: 'cafe', role: 'waiter' },
    look: { ...plain, body: 'female', skin: 2, eyes: 'brown', hair: 'Hair_Pony', hairColor: '#1d1512', top: 'Top_Shirt', topColor: '#f3ebdc', topAccent: '#b8433f', topPattern: 'none', bottom: 'Bottom_Pants', bottomColor: '#3f5a48', bottomAccent: '#2c4034', swimColor: '#3f5a48', over: 'Over_Apron', overColor: '#3f5a48', shoes: 'Shoes_Sandals', shoesColor: '#5a3d2e' },
    wear: [{ id: 'bowTie', tint: 0xb8433f }],
    day: [{ h: 0, at: 'cafe:waiter', do: 'serve' }],
  },
  // ---- the hotel at 长浪滩
  {
    id: 'muqing', post: { building: 'hotel', role: 'receptionist' },
    look: { ...plain, body: 'female', skin: 1, eyes: 'brown', hair: 'Hair_Bun', hairColor: '#2a1d17', top: 'Top_Shirt', topColor: '#fbfaf6', topAccent: '#c9a45a', bottom: 'Bottom_Pants', bottomColor: '#2c4a63', bottomAccent: '#c9a45a', swimColor: '#2c4a63', over: 'Over_Vest', overColor: '#2c4a63', shoes: 'Shoes_Sandals', shoesColor: '#22242b', flower: true, flowerColor: '#f6e2b8' },
    wear: [{ id: 'bowTie', tint: 0xc9a45a }],
    day: [{ h: 0, at: 'hotel:receptionist', do: 'desk' }],
  },
  {
    id: 'ahe', post: { building: 'hotel', role: 'bartender' },
    look: { ...plain, body: 'male', skin: 4, eyes: 'grey', hair: 'Hair_SimpleParted', hairColor: '#5a5650', beard: true, top: 'Top_Shirt', topColor: '#dfe8ea', topAccent: '#2c4a63', topPattern: 'stripes', bottom: 'Bottom_Pants', bottomColor: '#2a2c33', bottomAccent: '#3a3d46', swimColor: '#22242b', over: 'Over_Apron', overColor: '#2c4a63', shoes: 'Shoes_Sandals', shoesColor: '#22242b' },
    day: [{ h: 0, at: 'hotel:bartender', do: 'bar' }],
  },
  {
    id: 'xiaye', post: { building: 'hotel', role: 'bartender', n: 1 },
    look: { ...plain, body: 'female', skin: 2, eyes: 'dark', hair: 'Hair_Long', hairColor: '#2c2a4a', top: 'Top_Tee', topColor: '#2f3166', topAccent: '#e8d48a', topPattern: 'dots', bottom: 'Bottom_Pants', bottomColor: '#22242b', bottomAccent: '#e8d48a', swimColor: '#2f3166', over: 'none', shoes: 'Shoes_Sandals', shoesColor: '#e8d48a' },
    day: [{ h: 0, at: 'hotel:bartender1', do: 'stars' }],
  },
  {
    id: 'fengma', post: { building: 'hotel', role: 'cook' },
    look: { ...plain, body: 'female', skin: 3, eyes: 'dark', hair: 'Hair_Buns', hairColor: '#4a4642', covered: true, top: 'Top_Shirt', topColor: '#fbfaf6', topAccent: '#e0a040', bottom: 'Bottom_Pants', bottomColor: '#5b4a3c', bottomAccent: '#3f3228', swimColor: '#5b4a3c', over: 'Over_Apron', overColor: '#f2c15a', shoes: 'Shoes_Sandals', shoesColor: '#4a3426' },
    wear: [{ id: 'toque' }],
    day: [{ h: 0, at: 'hotel:cook', do: 'cook' }],
  },
  {
    id: 'guoguo', post: { building: 'hotel', role: 'shopkeeper' },
    look: { ...plain, body: 'female', skin: 2, eyes: 'hazel', hair: 'Hair_Pony', hairColor: '#7a3f2a', top: 'Top_Tee', topColor: '#ffd9c2', topAccent: '#e8799a', topPattern: 'waves', bottom: 'Bottom_Skirt', bottomColor: '#7fd0c4', bottomAccent: '#f6f1e7', swimColor: '#e8799a', shoes: 'Shoes_Sandals', shoesColor: '#f6f1e7', flower: true, flowerColor: '#ff9a6a' },
    day: [{ h: 0, at: 'hotel:shopkeeper', do: 'shop' }],
  },
  {
    id: 'lele', post: { building: 'hotel', role: 'waiter' },
    look: { ...plain, body: 'male', skin: 4, eyes: 'brown', hair: 'Hair_SimpleParted', hairColor: '#a8763f', top: 'Top_Shirt', topColor: '#fbfaf6', topAccent: '#2f8fa3', topPattern: 'none', bottom: 'Bottom_Shorts', bottomColor: '#2c4a63', bottomAccent: '#c9a45a', swimColor: '#2f8fa3', over: 'Over_Apron', overColor: '#2f8fa3', shoes: 'Shoes_Sandals', shoesColor: '#22242b' },
    wear: [{ id: 'bowTie', tint: 0x2f8fa3 }],
    day: [{ h: 0, at: 'hotel:waiter', do: 'serve' }],
  },
  // ---- the surf house and its bar at 长浪滩
  {
    id: 'xiaochao', post: { building: 'surf', role: 'shopkeeper' },
    look: { ...plain, body: 'female', skin: 4, eyes: 'dark', hair: 'Hair_Pony', hairColor: '#1d1512', top: 'Top_Crop', topColor: '#ff8a5c', topAccent: '#fbfaf6', topPattern: 'stripes', bottom: 'Bottom_Shorts', bottomColor: '#3f6f8f', bottomAccent: '#f6f1e7', swimColor: '#ff8a5c', over: 'none', shoes: 'none' },
    wear: [{ id: 'visor', tint: 0x2f8fa3 }],
    day: [{ h: 0, at: 'surf:shopkeeper', do: 'wax' }],
  },
  {
    id: 'yeshu', post: { building: 'surf', role: 'bartender' },
    look: { ...plain, body: 'male', skin: 5, eyes: 'brown', hair: 'Hair_Buzzed', hairColor: '#6a6660', covered: true, beard: true, moustache: true, top: 'Top_Shirt', topColor: '#2f8f7a', topAccent: '#f6e2b8', topPattern: 'palms', bottom: 'Bottom_Shorts', bottomColor: '#e8d9bd', bottomAccent: '#8a5a3a', swimColor: '#2f8f7a', shoes: 'Shoes_Sandals', shoesColor: '#5a3a22' },
    wear: [{ id: 'hatBamboo' }],
    day: [{ h: 0, at: 'surf:bartender', do: 'beachBar' }],
  },
  // ---- the tea hill: picks in the cool of the day, dries and sells at noon, sits in the court when the lanterns are lit
  {
    id: 'yunpopo',
    look: { ...plain, body: 'female', skin: 3, eyes: 'dark', hair: 'Hair_Bun', hairColor: '#c9c5be', covered: true, top: 'Top_Shirt', topColor: '#3d5a80', topAccent: '#e8dcc0', topPattern: 'none', bottom: 'Bottom_Pants', bottomColor: '#38404a', bottomAccent: '#2a2f36', swimColor: '#3d5a80', shoes: 'Shoes_Sandals', shoesColor: '#4a3a2c' },
    wear: [{ id: 'headscarf', tint: 0xb8453a }],
    day: [{ h: 5.6, at: 'tea:morning', do: 'pick' }, { h: 9.6, at: 'teahill:rack', do: 'wither' }, { h: 11.2, at: 'teahill:master', do: 'teaShop' }, { h: 12.2, at: 'grove:guest', do: 'chat', far: true }, { h: 13.8, at: 'teahill:master', do: 'teaShop', far: true }, { h: 15.4, at: 'tea:afternoon', do: 'pick' }, { h: 17.6, at: 'teahill:master', do: 'teaShop' }, { h: 19.4, at: 'teahill:rest', do: 'fan' }, { h: 22, at: 'teahill:master', do: 'inside' }],
  },
  // ---- the pavilion in the clearing: she comes over to whichever board the player sits down at
  {
    id: 'qinghe', post: { building: 'grove', role: 'tea' },
    look: { ...plain, body: 'female', skin: 0, eyes: 'dark', hair: 'Hair_Bun', hairColor: '#1d1512', top: 'Top_Long', topColor: '#9cc3a8', topAccent: '#f6f1e7', topPattern: 'none', bottom: 'Bottom_Pants', bottomColor: '#e6dcc6', bottomAccent: '#7a9a84', swimColor: '#9cc3a8', shoes: 'Shoes_Sandals', shoesColor: '#8a6a4a', flower: true, flowerColor: '#fbfaf6' },
    day: [{ h: 0, at: 'grove:tea', do: 'tea' }],
  },
  {
    // the merchant: on the island only while his boat lies in Crescent Bay (see trade/Trader.ts, which also says where his stall is)
    id: 'huolang', post: { building: 'boat', role: 'trader' },
    look: { ...plain, body: 'male', skin: 4, eyes: 'brown', hair: 'Hair_SimpleParted', hairColor: '#a8a6a2', beard: true, moustache: true, top: 'Top_Shirt', topColor: '#2f4f7f', topAccent: '#e8d9bd', topPattern: 'none', bottom: 'Bottom_Pants', bottomColor: '#6b5236', bottomAccent: '#c9a45a', swimColor: '#2f4f7f', shoes: 'Shoes_Sandals', shoesColor: '#5a3a22' },
    wear: [{ id: 'hatBamboo' }],
    day: [{ h: 0, at: 'boat:trader', do: 'shop' }],
  },
  {
    // the driver of the little steam train: wherever the engine is, so is she (see rail/Train.ts)
    id: 'qinjie', post: { building: 'train', role: 'driver' },
    look: { ...plain, body: 'female', skin: 3, eyes: 'dark', hair: 'Hair_Bun', hairColor: '#2a1d17', top: 'Top_Shirt', topColor: '#e9e2d0', topAccent: '#2c4a63', topPattern: 'none', bottom: 'Bottom_Pants', bottomColor: '#2c4a63', bottomAccent: '#c9a45a', swimColor: '#2c4a63', over: 'Over_Vest', overColor: '#2f4660', hat: 'Hat_Cap', hatColor: '#22344a', shoes: 'Shoes_Sandals', shoesColor: '#22242b' },
    wear: [{ id: 'neckTowel', tint: 0xc2352b }],
    day: [{ h: 0, at: 'train:driver', do: 'engine' }],
  },
];

