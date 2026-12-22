/** Everything that bites on the island. Plain data: the rods, the basket, the residents and the journal all read it. */
export type Water = 'sea' | 'lagoon' | 'fresh';
/** `weight` is how common it is; sizes are centimetres. The id names the model (`fish_<id>`) and the picture. */
export interface FishKind { id: string; name: string; min: number; max: number; weight: number }

export const FISH: Record<Water, FishKind[]> = {
  sea: [
    { id: 'croaker', name: '小黄鱼', min: 14, max: 28, weight: 30 },
    { id: 'bream', name: '红鲷鱼', min: 22, max: 46, weight: 26 },
    { id: 'mackerel', name: '鲭鱼', min: 25, max: 45, weight: 22 },
    { id: 'grouper', name: '石斑鱼', min: 35, max: 78, weight: 12 },
    { id: 'barracuda', name: '梭鱼', min: 55, max: 110, weight: 7 },
    { id: 'tuna', name: '金枪鱼', min: 80, max: 160, weight: 3 },
  ],
  lagoon: [
    { id: 'clown', name: '小丑鱼', min: 6, max: 12, weight: 30 },
    { id: 'tang', name: '蓝倒吊', min: 14, max: 28, weight: 26 },
    { id: 'butterfly', name: '蝴蝶鱼', min: 10, max: 20, weight: 24 },
    { id: 'parrot', name: '鹦嘴鱼', min: 25, max: 55, weight: 14 },
    { id: 'needle', name: '颌针鱼', min: 40, max: 80, weight: 6 },
  ],
  fresh: [
    { id: 'minnow', name: '溪鱼', min: 6, max: 14, weight: 34 },
    { id: 'tilapia', name: '罗非鱼', min: 16, max: 34, weight: 30 },
    { id: 'carp', name: '鲤鱼', min: 28, max: 62, weight: 22 },
    { id: 'eel', name: '花鳗', min: 45, max: 95, weight: 9 },
    { id: 'koi', name: '金色锦鲤', min: 30, max: 70, weight: 5 },
  ],
};

const KINDS = new Map(Object.values(FISH).flat().map((k) => [k.id, k]));
export const FISH_IDS: readonly string[] = [...KINDS.keys()];
export const fishName = (id: string): string => KINDS.get(id)?.name ?? '鱼';
export const isFish = (id: string): boolean => KINDS.has(id);
/** Longer than this, a fish does not fit over the campfire: 阿贵 has the bigger grill. */
export const FIRE_MAX = 60;
