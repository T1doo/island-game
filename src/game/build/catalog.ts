/** What can be built with: the structural pieces, the furniture and their finishes. Models: tools/blender/scenery_build.py. */

/** Edge of a cell, height of a storey, and how much a roof slope rises over one cell (metres; same numbers as the models). */
export const U = 3, H = 2.8, RISE = 2.1, PITCH = 0.7;

export type Kind = 'floor' | 'steps' | 'stairs' | 'rail' | 'wall' | 'window' | 'door' | 'slope' | 'gable' | 'hip';
export type ItemKind = 'bed' | 'table' | 'chair' | 'armchair' | 'shelf' | 'dresser' | 'kitchen' | 'rug' | 'lamp' | 'plant' | TradeKind | WallKind | 'mailbox';
/** What hangs on a wall: its place is the middle of its picture, on the face of the wall (tools/blender/home_items.py). */
export type WallKind = 'frame' | 'frameTall' | 'frameBig' | 'photoLine' | GiftKind;
/** Brought along by residents who come to visit (src/game/home). */
export type GiftKind = 'clock' | 'wreath';
export const WALL_KINDS: WallKind[] = ['frame', 'frameTall', 'frameBig', 'photoLine', 'clock', 'wreath'];
/** … and of these, what holds pictures. */
export const FRAME_KINDS: ItemKind[] = ['frame', 'frameTall', 'frameBig', 'photoLine'];
export const GIFT_KINDS: GiftKind[] = ['clock', 'wreath'];
const WALL_SET: ReadonlySet<string> = new Set(WALL_KINDS);
export const hangs = (k: ItemKind): k is WallKind => WALL_SET.has(k);
/** Furniture that has to be traded for first, at the merchant's boat (src/game/trade). */
export type TradeKind = 'vase' | 'shipLamp' | 'globe' | 'teaTable' | 'screen' | 'rocker' | 'shipModel' | 'gramophone';
export const TRADE_KINDS: TradeKind[] = ['vase', 'shipLamp', 'globe', 'teaTable', 'screen', 'rocker', 'shipModel', 'gramophone'];
export const KINDS: Kind[] = ['floor', 'steps', 'stairs', 'rail', 'wall', 'window', 'door', 'slope', 'gable', 'hip'];
/** (saved houses count into this list: only ever add at the end) */
export const ITEM_KINDS: ItemKind[] = ['bed', 'table', 'chair', 'armchair', 'shelf', 'dresser', 'kitchen', 'rug', 'lamp', 'plant', ...TRADE_KINDS, 'frame', 'frameTall', 'frameBig', 'photoLine', 'mailbox', 'clock', 'wreath'];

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
const FRAMES: Look[] = [{ name: '橡木', c: 0xb98450 }, { name: '黑胡桃', c: 0x5a3f30 }, { name: '奶白', c: 0xefe6d2 }, { name: '海蓝', c: 0x5b8fa3 }, { name: '珊瑚', c: 0xd9826a }];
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
export interface ItemDef { kind: ItemKind; label: string; looks: Look[]; model: string; /** how close one has to be to use it */ reach: number; /** height of its anchor for the prompt */ y: number; /** a lamp: how far its light hangs to the side, how high, how far in front, and how strong (1) */ light?: [number, number, number?, number?];
  /** hangs on a wall: how far it reaches to either side, down and up from its origin */ wall?: [number, number, number] }
export const ITEMS: Record<ItemKind, ItemDef> = {
  bed: { kind: 'bed', label: '床', looks: FABRIC, model: 'bBed', reach: 1.2, y: 0.6 },
  table: { kind: 'table', label: '餐桌', looks: PLAIN, model: 'bTable', reach: 0, y: 0.7 },
  chair: { kind: 'chair', label: '木椅', looks: PLAIN, model: 'bChair', reach: 1.0, y: 0.5 },
  armchair: { kind: 'armchair', label: '藤椅', looks: FABRIC, model: 'bArmchair', reach: 1.15, y: 0.5 },
  shelf: { kind: 'shelf', label: '书架', looks: PLAIN, model: 'bShelf', reach: 1.2, y: 1 },
  dresser: { kind: 'dresser', label: '梳妆柜', looks: PAINT, model: 'bDresser', reach: 1.25, y: 1 },
  kitchen: { kind: 'kitchen', label: '厨台', looks: PAINT, model: 'bKitchen', reach: 1.45, y: 1 },
  rug: { kind: 'rug', label: '地毯', looks: FABRIC, model: 'bRug', reach: 0, y: 0.1 },
  lamp: { kind: 'lamp', label: '落地灯', looks: PLAIN, model: 'bLamp', reach: 1.2, y: 1.2, light: [0.27, 1.3] },
  plant: { kind: 'plant', label: '盆栽', looks: PLAIN, model: 'bPlant', reach: 1.0, y: 0.6 },
  vase: { kind: 'vase', label: '青花瓷瓶', looks: PLAIN, model: 'bVase', reach: 1.1, y: 0.8 },
  shipLamp: { kind: 'shipLamp', label: '船灯', looks: PLAIN, model: 'bShipLamp', reach: 1.1, y: 1, light: [0, 1.02] },
  globe: { kind: 'globe', label: '地球仪', looks: PLAIN, model: 'bGlobe', reach: 1.2, y: 0.8 },
  teaTable: { kind: 'teaTable', label: '茶台', looks: PLAIN, model: 'bTeaTable', reach: 1.3, y: 0.5 },
  screen: { kind: 'screen', label: '山水屏风', looks: PLAIN, model: 'bScreen', reach: 0, y: 1 },
  rocker: { kind: 'rocker', label: '摇椅', looks: FABRIC, model: 'bRocker', reach: 1.2, y: 0.5 },
  shipModel: { kind: 'shipModel', label: '帆船模型', looks: PLAIN, model: 'bShipModel', reach: 1.2, y: 0.9 },
  gramophone: { kind: 'gramophone', label: '留声机', looks: PLAIN, model: 'bGramophone', reach: 1.2, y: 0.9 },
  frame: { kind: 'frame', label: '小相框', looks: FRAMES, model: 'bFrame', reach: 1.5, y: 0, wall: [0.321, 0.261, 0.34] },
  frameTall: { kind: 'frameTall', label: '竖相框', looks: FRAMES, model: 'bFrameTall', reach: 1.5, y: 0, wall: [0.261, 0.321, 0.4] },
  frameBig: { kind: 'frameBig', label: '大画框', looks: FRAMES, model: 'bFrameBig', reach: 1.7, y: 0, wall: [0.706, 0.496, 0.6] },
  photoLine: { kind: 'photoLine', label: '照片绳', looks: FABRIC, model: 'bPhotoLine', reach: 1.6, y: 0, wall: [0.8, 0.16, 0.18], light: [0, 0.05, 0.3, 0.42] },
  mailbox: { kind: 'mailbox', label: '信箱', looks: PAINT, model: 'bMailbox', reach: 1.35, y: 1 },
  clock: { kind: 'clock', label: '摆钟', looks: PLAIN, model: 'bClock', reach: 1.3, y: 0, wall: [0.18, 0.6, 0.29] },
  wreath: { kind: 'wreath', label: '贝壳花环', looks: PLAIN, model: 'bWreath', reach: 1.2, y: 0, wall: [0.23, 0.3, 0.24] },
};

export type Pick = { type: 'piece'; kind: Kind } | { type: 'item'; kind: ItemKind } | { type: 'house'; id: string };
export interface Tab { label: string; picks: Pick[] }
const p = (kind: Kind): Pick => ({ type: 'piece', kind }), f = (kind: ItemKind): Pick => ({ type: 'item', kind }), h = (id: string): Pick => ({ type: 'house', id });
export const TABS: Tab[] = [
  { label: '整栋', picks: [h('cabin'), h('cottage'), h('house'), h('pavilion')] },
  { label: '地板', picks: [p('floor'), p('steps'), p('stairs'), p('rail')] },
  { label: '墙', picks: [p('wall'), p('window'), p('door')] },
  { label: '屋顶', picks: [p('slope'), p('gable'), p('hip')] },
  { label: '家具', picks: ITEM_KINDS.filter((k) => !(TRADE_KINDS as string[]).includes(k) && !hangs(k)).map(f) },
  { label: '挂墙', picks: WALL_KINDS.map(f) },
  { label: '摆件', picks: TRADE_KINDS.map(f) },
];
