/** What can be built with: the structural pieces, the furniture and their finishes. Models: tools/blender/scenery_build.py. */

/** Edge of a cell, height of a storey, and how much a roof slope rises over one cell (metres; same numbers as the models). */
export const U = 3, H = 2.8, RISE = 2.1, PITCH = 0.7;

export type Kind = 'floor' | 'steps' | 'stairs' | 'rail' | 'wall' | 'window' | 'door' | 'slope' | 'gable' | 'hip';
export type ItemKind = 'bed' | 'table' | 'chair' | 'armchair' | 'shelf' | 'dresser' | 'kitchen' | 'rug' | 'lamp' | 'plant';
export const KINDS: Kind[] = ['floor', 'steps', 'stairs', 'rail', 'wall', 'window', 'door', 'slope', 'gable', 'hip'];
export const ITEM_KINDS: ItemKind[] = ['bed', 'table', 'chair', 'armchair', 'shelf', 'dresser', 'kitchen', 'rug', 'lamp', 'plant'];

/** A finish: `f` picks the model (what it is made of), `c` the colour of its painted parts, `d` that of a door in it. */
export interface Look { name: string; f?: string; c: number; d?: number }

export const WALL_LOOKS: Look[] = [
  { name: '原木', f: 'timber', c: 0x4b98a3, d: 0x3f8b97 },
  { name: '白灰泥', f: 'plaster', c: 0x5d9f97, d: 0xb5553c },
  { name: '海蓝木板', f: 'paint', c: 0x8fc3d4, d: 0xf0ece0 },
  { name: '奶白木板', f: 'paint', c: 0xf2e9d6, d: 0x3f8b97 },
  { name: '薄荷木板', f: 'paint', c: 0xa9d0b4, d: 0xe0826a },
  { name: '珊瑚木板', f: 'paint', c: 0xeba08a, d: 0xf2e9d6 },
  { name: '柠黄木板', f: 'paint', c: 0xf0d07e, d: 0x4b98a3 },
];
export const ROOF_LOOKS: Look[] = [
  { name: '茅草顶', f: 'thatch', c: 0xffffff },
  { name: '红陶瓦', f: 'shingle', c: 0xb95f45 },
  { name: '海灰瓦', f: 'shingle', c: 0x6c8b9a },
  { name: '原木瓦', f: 'shingle', c: 0xb38d64 },
  { name: '墨绿瓦', f: 'shingle', c: 0x5f8468 },
];
const PLAIN: Look[] = [{ name: '原木', c: 0xffffff }];
const FABRIC: Look[] = [{ name: '海蓝', c: 0x5b9bb0 }, { name: '珊瑚', c: 0xe0826a }, { name: '薄荷', c: 0x8fc0a0 }, { name: '姜黄', c: 0xe0b04f }, { name: '米白', c: 0xe9dfc8 }];
const PAINT: Look[] = [{ name: '薄荷', c: 0x9cc4ae }, { name: '海蓝', c: 0x86b4c6 }, { name: '奶白', c: 0xefe6d2 }, { name: '珊瑚', c: 0xe59a82 }];

export interface PieceDef { kind: Kind; label: string; looks: Look[]; /** pieces that share a remembered finish */ family: string }
export const PIECES: Record<Kind, PieceDef> = {
  floor: { kind: 'floor', label: '地板', looks: PLAIN, family: 'floor' },
  steps: { kind: 'steps', label: '台阶', looks: PLAIN, family: 'floor' },
  stairs: { kind: 'stairs', label: '楼梯', looks: PLAIN, family: 'floor' },
  rail: { kind: 'rail', label: '栏杆', looks: PLAIN, family: 'floor' },
  wall: { kind: 'wall', label: '墙', looks: WALL_LOOKS, family: 'wall' },
  window: { kind: 'window', label: '窗', looks: WALL_LOOKS, family: 'wall' },
  door: { kind: 'door', label: '门', looks: WALL_LOOKS, family: 'wall' },
  slope: { kind: 'slope', label: '斜屋顶', looks: ROOF_LOOKS, family: 'roof' },
  gable: { kind: 'gable', label: '人字顶', looks: ROOF_LOOKS, family: 'roof' },
  hip: { kind: 'hip', label: '转角顶', looks: ROOF_LOOKS, family: 'roof' },
};
export interface ItemDef { kind: ItemKind; label: string; looks: Look[]; model: string; /** how close one has to be to use it */ reach: number; /** height of its anchor for the prompt */ y: number }
export const ITEMS: Record<ItemKind, ItemDef> = {
  bed: { kind: 'bed', label: '床', looks: FABRIC, model: 'bBed', reach: 1.75, y: 0.6 },
  table: { kind: 'table', label: '餐桌', looks: PLAIN, model: 'bTable', reach: 0, y: 0.7 },
  chair: { kind: 'chair', label: '木椅', looks: PLAIN, model: 'bChair', reach: 1.0, y: 0.5 },
  armchair: { kind: 'armchair', label: '藤椅', looks: FABRIC, model: 'bArmchair', reach: 1.15, y: 0.5 },
  shelf: { kind: 'shelf', label: '书架', looks: PLAIN, model: 'bShelf', reach: 1.2, y: 1 },
  dresser: { kind: 'dresser', label: '梳妆柜', looks: PAINT, model: 'bDresser', reach: 1.25, y: 1 },
  kitchen: { kind: 'kitchen', label: '厨台', looks: PAINT, model: 'bKitchen', reach: 1.45, y: 1 },
  rug: { kind: 'rug', label: '地毯', looks: FABRIC, model: 'bRug', reach: 0, y: 0.1 },
  lamp: { kind: 'lamp', label: '落地灯', looks: PLAIN, model: 'bLamp', reach: 1.2, y: 1.2 },
  plant: { kind: 'plant', label: '盆栽', looks: PLAIN, model: 'bPlant', reach: 1.0, y: 0.6 },
};

export type Pick = { type: 'piece'; kind: Kind } | { type: 'item'; kind: ItemKind } | { type: 'house'; id: string };
export interface Tab { label: string; picks: Pick[] }
const p = (kind: Kind): Pick => ({ type: 'piece', kind }), f = (kind: ItemKind): Pick => ({ type: 'item', kind }), h = (id: string): Pick => ({ type: 'house', id });
export const TABS: Tab[] = [
  { label: '整栋', picks: [h('cabin'), h('cottage'), h('house'), h('pavilion')] },
  { label: '地板', picks: [p('floor'), p('steps'), p('stairs'), p('rail')] },
  { label: '墙', picks: [p('wall'), p('window'), p('door')] },
  { label: '屋顶', picks: [p('slope'), p('gable'), p('hip')] },
  { label: '家具', picks: ITEM_KINDS.map(f) },
];
