import type { FruitTree } from '../../world/garden/plan';

export type CropId = 'Tomato' | 'Carrot' | 'Corn' | 'Eggplant' | 'Chili' | 'Pumpkin' | 'Cabbage' | 'Strawberry';
export type FruitId = 'Orange' | 'Mango' | 'Lychee';
export type Produce = CropId | FruitId;

export interface Crop {
  id: CropId; name: string;
  /** what one is counted in */
  one: string;
  /** where the plants stand in a bed: along it, across it */
  plants: readonly (readonly [number, number])[];
  /** pulled out whole: the bed is empty afterwards; the others bear again */
  whole?: true;
  /** where the hand goes, above the soil */
  grip: number;
  /** what it gives the soup */
  soup: number;
  /** said over the soup it is in */
  taste: string;
}

const rows = (xs: readonly number[], zs: readonly number[], shift = 0): [number, number][] => zs.flatMap((z, k) => xs.map((x): [number, number] => [x + (k % 2 ? shift : 0), z]));

/** The eight kinds, in the order of the bags on the shelf. */
export const CROPS: readonly Crop[] = [
  { id: 'Tomato', name: '番茄', one: '个', plants: rows([-1.6, -0.8, 0, 0.8, 1.6], [0]), grip: 0.4, soup: 0xd8502a, taste: '酸酸甜甜' },
  { id: 'Carrot', name: '胡萝卜', one: '根', plants: rows([-1.5, -0.75, 0, 0.75, 1.5], [-0.25, 0.25], 0.1), whole: true, grip: 0.07, soup: 0xe89a3c, taste: '带着一点清甜' },
  { id: 'Corn', name: '玉米', one: '根', plants: rows([-1.5, -0.5, 0.5, 1.5], [-0.26, 0.26], 0.2), grip: 0.98, soup: 0xeccb62, taste: '玉米粒又糯又香' },
  { id: 'Eggplant', name: '茄子', one: '个', plants: rows([-1.6, -0.8, 0, 0.8, 1.6], [0]), grip: 0.36, soup: 0x9a7a6a, taste: '茄子煮得入口就化' },
  { id: 'Chili', name: '辣椒', one: '把', plants: rows([-1.5, -0.5, 0.5, 1.5], [-0.2, 0.2], 0.35), grip: 0.34, soup: 0xc93a1e, taste: '辣得鼻尖冒汗' },
  { id: 'Pumpkin', name: '南瓜', one: '个', plants: rows([-1.3, 0, 1.3], [0]), grip: 0.16, soup: 0xe8932c, taste: '又浓又甜' },
  { id: 'Cabbage', name: '卷心菜', one: '棵', plants: rows([-1.5, -0.5, 0.5, 1.5], [-0.3, 0.3], 0.3), whole: true, grip: 0.14, soup: 0xb9c77a, taste: '清清爽爽' },
  { id: 'Strawberry', name: '草莓', one: '捧', plants: rows([-1.55, -0.78, 0, 0.78, 1.55], [-0.26, 0.26], 0.12), grip: 0.07, soup: 0xd9465a, taste: '草莓放进汤里……居然还不错' },
];
export const cropOf = (id: CropId): Crop => CROPS.find((c) => c.id === id)!;

export const FRUITS: Record<FruitTree, { id: FruitId; name: string; one: string; say: readonly string[] }> = {
  orange: { id: 'Orange', name: '橙子', one: '个', say: ['汁水一下子流到手上，真甜', '晒足了太阳的橙子就是香'] },
  mango: { id: 'Mango', name: '芒果', one: '个', say: ['熟透的芒果，一口就化了', '满嘴都是夏天的味道'] },
  lychee: { id: 'Lychee', name: '荔枝', one: '串', say: ['剥开红壳，里面又白又嫩', '一颗接一颗，根本停不下来'] },
};
/** Eaten just as they come from the plant. */
export const RAW: Partial<Record<Produce, readonly string[]>> = {
  Tomato: ['咬一口，汁水溅到了鼻尖上', '自己种的番茄，酸甜刚刚好'], Carrot: ['咔嚓一声，又脆又甜', '擦擦泥就能吃，脆得很'], Strawberry: ['一捧草莓，三口就没了', '最红的那颗最甜'],
  Orange: FRUITS.orange.say, Mango: FRUITS.mango.say, Lychee: FRUITS.lychee.say,
};

/** Hours after watering until they look half grown, and until they are ready; bearing again takes as long as the last part. */
export const HALF = 6, RIPE = 20, AGAIN = 18;
