/** Who lives on the island, what they are like and where they live. */
export interface KindInfo {
  /** how the player knows it */
  name: string;
  /** how many of this kind there can be in view at once */
  cap: number;
  /** m/s */
  walk: number; run: number;
  /** room it takes up on the ground, and how far away it is still drawn */
  r: number; view: number;
  /** runs from somebody running within this many metres, steps aside from somebody walking within `calm` */
  shy: number; calm: number;
  /** comes for bananas and coconuts */
  greedy?: boolean;
  /** eats fish and nothing else */
  fish?: boolean;
  /** likes company: the first dog and the first cat are the player's own (Pals.ts) */
  loyal?: boolean;
  /** can be stroked: what the prompt says */
  pet?: string;
  /** lives in shallow water: depth it stands in */
  wades?: [number, number];
  /** how it spends its time: standing, walking, feeding, sitting, lying */
  day: { stand: number; walk: number; eat: number; sit?: number; lie?: number; oneLeg?: number };
  /** sleeps at night (everyone but cats and rabbits), and mind the heat at noon */
  night?: 'awake';
  /** sound it makes (src/audio), how loud, and roughly how many seconds apart */
  voice?: [string, number, number];
  /** sizes: smallest and largest */
  size: [number, number];
  /** coats: colours the picture is multiplied with */
  coats: number[];
  turn?: number;
}

export const KINDS: Record<string, KindInfo> = {
  dog: { name: '小柴', cap: 2, walk: 1.1, run: 6.2, r: 0.28, view: 90, shy: 0, calm: 0, loyal: true, greedy: true, pet: '摸摸小柴', day: { stand: 3, walk: 3, eat: 1, sit: 4, lie: 2 }, voice: ['dog', 0.5, 26], size: [1, 1], coats: [0xffffff] },
  cat: { name: '小猫', cap: 6, walk: 0.7, run: 4.5, r: 0.16, view: 60, shy: 3.5, calm: 0, loyal: true, greedy: true, fish: true, pet: '摸摸小猫', night: 'awake', day: { stand: 2, walk: 3, eat: 0, sit: 5, lie: 3 }, voice: ['cat', 0.35, 30], size: [0.92, 1.06], coats: [0xffffff, 0x9a9a9e, 0xf0d2a8] },
  goat: { name: '山羊', cap: 14, walk: 0.9, run: 5.5, r: 0.36, view: 150, shy: 6, calm: 1.3, greedy: true, pet: '摸摸山羊', day: { stand: 3, walk: 3, eat: 6, lie: 1 }, voice: ['goat', 0.5, 16], size: [0.72, 1.05], coats: [0xffffff, 0xd8cfc4, 0x9c8a7c, 0xfff0dc] },
  pig: { name: '小猪', cap: 5, walk: 0.7, run: 3.8, r: 0.36, view: 110, shy: 3, calm: 0.9, greedy: true, pet: '挠挠猪背', day: { stand: 2, walk: 3, eat: 5, lie: 3 }, voice: ['pig', 0.5, 13], size: [0.85, 1.0], coats: [0xffffff, 0xf2d6c8] },
  piglet: { name: '猪宝宝', cap: 12, walk: 0.6, run: 2.8, r: 0.12, view: 55, shy: 3.5, calm: 0.7, greedy: true, pet: '摸摸猪宝宝', day: { stand: 2, walk: 5, eat: 4, lie: 1 }, voice: ['piglet', 0.4, 12], size: [0.95, 1.2], coats: [0xffffff, 0xf6dfd2] },
  rabbit: { name: '兔子', cap: 14, walk: 1.0, run: 5.0, r: 0.13, view: 55, shy: 7, calm: 1.8, greedy: true, pet: '摸摸兔子', night: 'awake', day: { stand: 4, walk: 3, eat: 5, lie: 1 }, size: [0.9, 1.1], coats: [0xffffff, 0xdadada, 0xb09a88], turn: 6 },
  lizard: { name: '楔齿蜥', cap: 10, walk: 0.25, run: 1.6, r: 0.14, view: 40, shy: 4, calm: 1.0, day: { stand: 7, walk: 2, eat: 0, lie: 2 }, size: [0.75, 1.05], coats: [0xffffff, 0xd8e0b0] },
  tortoise: { name: '陆龟', cap: 6, walk: 0.13, run: 0.16, r: 0.42, view: 100, shy: 0, calm: 0, greedy: true, pet: '摸摸龟壳', day: { stand: 3, walk: 5, eat: 4, lie: 2 }, size: [0.8, 1.1], coats: [0xffffff, 0xe6dcc8], turn: 0.25 },
  hen: { name: '母鸡', cap: 12, walk: 0.35, run: 2.4, r: 0.14, view: 60, shy: 3, calm: 0.8, greedy: true, pet: '摸摸母鸡', day: { stand: 2, walk: 4, eat: 7, sit: 1 }, voice: ['hen', 0.35, 11], size: [0.92, 1.05], coats: [0xffffff, 0xe8d8c8] },
  rooster: { name: '大公鸡', cap: 3, walk: 0.4, run: 2.6, r: 0.16, view: 70, shy: 2, calm: 0.7, greedy: true, day: { stand: 4, walk: 4, eat: 3 }, voice: ['rooster', 0.5, 70], size: [1, 1], coats: [0xffffff] },
  chick: { name: '小鸡', cap: 14, walk: 0.3, run: 1.5, r: 0.06, view: 32, shy: 2, calm: 0.5, greedy: true, pet: '摸摸小鸡', day: { stand: 1, walk: 5, eat: 5, sit: 1 }, voice: ['chick', 0.3, 6], size: [1.35, 1.6], coats: [0xffffff], turn: 6 },
  flamingo: { name: '火烈鸟', cap: 16, walk: 0.45, run: 2.0, r: 0.25, view: 230, shy: 11, calm: 4, wades: [0.05, 0.5], day: { stand: 3, walk: 3, eat: 6, oneLeg: 4 }, voice: ['flamingo', 0.4, 14], size: [0.9, 1.08], coats: [0xffffff, 0xffe2dc, 0xffd0c4], turn: 1.2 },
};

export interface Home { kind: string; n: number; x: number; z: number; /** how far they roam */ r: number; /** no worn ground here */ wild?: boolean }

export const HOMES: Home[] = [
  // the beach where the game starts: a dog that wants to come along, a cat by the market
  { kind: 'dog', n: 1, x: -14, z: 196, r: 9 },
  { kind: 'cat', n: 1, x: 24, z: 192, r: 10 }, { kind: 'cat', n: 1, x: -66, z: 168, r: 9 }, { kind: 'cat', n: 2, x: 243, z: 284, r: 12 },
  // hens in front of the windmill, where the trees stand back, and in the fishing hamlet
  { kind: 'hen', n: 4, x: -140.5, z: 80.5, r: 5.5 }, { kind: 'rooster', n: 1, x: -140, z: 80, r: 6 }, { kind: 'chick', n: 5, x: -139.5, z: 80, r: 3.5 },
  { kind: 'hen', n: 3, x: 262, z: 276, r: 8 }, { kind: 'rooster', n: 1, x: 262, z: 276, r: 8 }, { kind: 'chick', n: 4, x: 260, z: 278, r: 4 },
  // pigs with their young in the clearing and in the rain forest
  { kind: 'pig', n: 1, x: -108, z: 94, r: 9 }, { kind: 'piglet', n: 4, x: -107, z: 95, r: 6 },
  { kind: 'pig', n: 2, x: 122, z: 28, r: 12 }, { kind: 'piglet', n: 3, x: 121, z: 30, r: 7 },
  // goats where it is steep and windy
  { kind: 'goat', n: 5, x: -350, z: -172, r: 20 }, { kind: 'goat', n: 3, x: -30, z: -300, r: 14 }, { kind: 'goat', n: 3, x: -96, z: -100, r: 13 }, { kind: 'goat', n: 3, x: 140, z: -210, r: 12 },
  { kind: 'rabbit', n: 4, x: -62, z: 112, r: 12 }, { kind: 'rabbit', n: 4, x: -128, z: 74, r: 7 }, { kind: 'rabbit', n: 4, x: -330, z: -150, r: 14 },
  { kind: 'lizard', n: 2, x: -52, z: -50, r: 7 }, { kind: 'lizard', n: 2, x: -80, z: -232, r: 6 }, { kind: 'lizard', n: 2, x: -386, z: -206, r: 8 }, { kind: 'lizard', n: 2, x: 30, z: -40, r: 7 },
  { kind: 'tortoise', n: 2, x: -322, z: 236, r: 14 }, { kind: 'tortoise', n: 1, x: -428, z: 250, r: 9 }, { kind: 'tortoise', n: 1, x: 40, z: 182, r: 10 },
  { kind: 'flamingo', n: 8, x: -382, z: 358, r: 17 }, { kind: 'flamingo', n: 6, x: -300, z: 262, r: 15 },
];

/** Where macaws gather: on the roofs, rocks and palm crowns round these places, and on the ground between them. */
/** the two kinds of macaw */
export const PARROTS: Record<string, string> = { macaw: '红金刚鹦鹉', macaw_blue: '蓝黄金刚鹦鹉' };
export const ROOSTS: { x: number; z: number; n: number; kind: 'macaw' | 'macaw_blue' }[] = [
  { x: -34, z: 180, n: 4, kind: 'macaw' }, { x: -96, z: 100, n: 4, kind: 'macaw_blue' }, { x: 20, z: -30, n: 4, kind: 'macaw' }, { x: 110, z: 40, n: 3, kind: 'macaw_blue' }, { x: -340, z: 226, n: 3, kind: 'macaw' }, { x: 240, z: 268, n: 3, kind: 'macaw_blue' },
];
