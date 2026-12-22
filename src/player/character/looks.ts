/** What a character looks like: body, face, hair and outfit. Plain data, saved in localStorage. */
export type BodyKind = 'male' | 'female';

export interface Look {
  body: BodyKind;
  skin: number;            // index into SKIN_TONES
  eyes: string;            // key of EYE_COLORS
  hair: string;            // mesh name or 'none'
  hairColor: string;       // '#rrggbb'
  beard: boolean;          // male body only
  moustache: boolean;      // male body only
  top: string;             // garment mesh name or 'none'
  topColor: string; topAccent: string; topPattern: string;
  over: string; overColor: string;      // worn over the top: a vest, an apron
  bottom: string;
  bottomColor: string; bottomAccent: string; bottomPattern: string;
  swimColor: string;       // the swimwear worn under everything
  shoes: string; shoesColor: string;
  hat: string; hatColor: string;
  glasses: boolean;
  flower: boolean; flowerColor: string;
  /** something else is worn on the head (a scarf, a rain hat): the hair is the flat cut that goes under a hat */
  covered?: boolean;
  /** Under a deep hat with a brim all round: a bun or a tail is pinned up inside it. */
  pinned?: boolean;
  /** a child's body (islanders only) */
  child?: boolean;
}

export interface Option { id: string; label: string; bodies?: BodyKind[] }

export const SKIN_TONES: { label: string; color: [number, number, number] }[] = [
  { label: '瓷白', color: [236, 196, 170] },
  { label: '自然', color: [222, 172, 138] },
  { label: '小麦', color: [198, 142, 104] },
  { label: '蜜糖', color: [167, 112, 78] },
  { label: '古铜', color: [146, 98, 70] },
  { label: '深棕', color: [118, 78, 58] },
];

export const EYE_COLORS: Option[] = [
  { id: 'brown', label: '棕' }, { id: 'dark', label: '黑' }, { id: 'hazel', label: '琥珀' },
  { id: 'green', label: '绿' }, { id: 'blue', label: '蓝' }, { id: 'grey', label: '灰' },
];

export const HAIR_STYLES: Option[] = [
  { id: 'Hair_SimpleParted', label: '清爽短发' }, { id: 'Hair_Long', label: '及肩长发' }, { id: 'Hair_Buns', label: '双丸子头' },
  { id: 'Hair_Pony', label: '马尾' }, { id: 'Hair_Bun', label: '低盘发' }, { id: 'Hair_Buzzed', label: '寸头' }, { id: 'none', label: '光头' },
];
export const HAIR_COLORS = ['#2a1d17', '#4a2f22', '#6b4423', '#8c5a2b', '#b8823f', '#d9b36a', '#e8d9b0', '#a8a6a2', '#b5432f', '#d9648c', '#3f7fbf', '#3fa88f'];

export const TOPS: Option[] = [
  { id: 'none', label: '不穿' }, { id: 'Top_Tee', label: 'T恤' }, { id: 'Top_Shirt', label: '海岛衬衫' }, { id: 'Top_Tank', label: '背心' },
  { id: 'Top_Long', label: '长袖衫', bodies: ['male'] }, { id: 'Top_Crop', label: '露脐背心', bodies: ['female'] },
  { id: 'Top_Dress', label: '连衣裙', bodies: ['female'] }, { id: 'Suit_Swim', label: '连体泳衣', bodies: ['female'] },
];
export const OVERS: Option[] = [{ id: 'none', label: '不穿' }, { id: 'Over_Vest', label: '钓鱼马甲' }, { id: 'Over_Apron', label: '围裙' }];
export const BOTTOMS: Option[] = [
  { id: 'none', label: '泳裤' }, { id: 'Bottom_Shorts', label: '短裤' }, { id: 'Bottom_Pants', label: '七分裤' },
  { id: 'Bottom_Skirt', label: '短裙', bodies: ['female'] },
];
export const SHOES: Option[] = [{ id: 'none', label: '赤脚' }, { id: 'Shoes_Sandals', label: '凉拖' }];
export const HATS: Option[] = [{ id: 'none', label: '不戴' }, { id: 'Hat_Straw', label: '草帽' }, { id: 'Hat_Bucket', label: '渔夫帽' }, { id: 'Hat_Cap', label: '棒球帽' }];
export const PATTERNS: Option[] = [
  { id: 'none', label: '纯色' }, { id: 'floral', label: '扶桑花' }, { id: 'palms', label: '棕榈叶' }, { id: 'stripes', label: '条纹' },
  { id: 'dots', label: '波点' }, { id: 'waves', label: '海浪' }, { id: 'check', label: '格子' },
];
export const CLOTH_COLORS = ['#f6f1e7', '#e8d9bd', '#f2c84b', '#f08a4b', '#e2574c', '#e8799a', '#b879d6', '#4f86d9', '#2f5f8f', '#39a6a3', '#4caf7a', '#7a8f3c', '#8a5a3a', '#4a4a52', '#22242b'];

export interface Preset { id: string; name: string; blurb: string; look: Look }

const base: Look = {
  body: 'male', skin: 2, eyes: 'brown', hair: 'Hair_SimpleParted', hairColor: '#2a1d17', beard: false, moustache: false,
  over: 'none', overColor: '#7a8f3c',
  top: 'Top_Tee', topColor: '#f6f1e7', topAccent: '#2f5f8f', topPattern: 'none',
  bottom: 'Bottom_Shorts', bottomColor: '#2f5f8f', bottomAccent: '#f6f1e7', bottomPattern: 'none',
  swimColor: '#2f5f8f', shoes: 'Shoes_Sandals', shoesColor: '#8a5a3a', hat: 'none', hatColor: '#e2574c',
  glasses: false, flower: false, flowerColor: '#e2574c',
};

/** The ready-made islanders on the character select screen. */
export const PRESETS: Preset[] = [
  { id: 'kai', name: '阿海', blurb: '爱赶海的冲浪少年', look: { ...base, hat: 'Hat_Straw', hatColor: '#e2574c', topColor: '#f6f1e7', topAccent: '#39a6a3', bottomColor: '#39a6a3', bottomPattern: 'floral', bottomAccent: '#f6f1e7', swimColor: '#39a6a3' } },
  { id: 'xia', name: '小夏', blurb: '逢人就笑的向导', look: { ...base, body: 'female', skin: 1, eyes: 'hazel', hair: 'Hair_Long', hairColor: '#6b4423', top: 'Top_Crop', topColor: '#f2c84b', topAccent: '#f6f1e7', bottom: 'Bottom_Skirt', bottomColor: '#f6f1e7', bottomAccent: '#f2c84b', bottomPattern: 'none', swimColor: '#f2c84b', flower: true, flowerColor: '#e2574c', shoesColor: '#e8d9bd' } },
  { id: 'yan', name: '阿岩', blurb: '沉稳的老渔夫之子', look: { ...base, skin: 4, eyes: 'dark', hair: 'Hair_Buzzed', hairColor: '#2a1d17', beard: true, top: 'Top_Tank', topColor: '#e2574c', topAccent: '#f6f1e7', bottom: 'Bottom_Pants', bottomColor: '#e8d9bd', bottomAccent: '#8a5a3a', swimColor: '#22242b', shoes: 'none' } },
  { id: 'shan', name: '珊珊', blurb: '潜水找珊瑚的姑娘', look: { ...base, body: 'female', skin: 3, eyes: 'green', hair: 'Hair_Buns', hairColor: '#2a1d17', top: 'Suit_Swim', topColor: '#f08a4b', topAccent: '#f6f1e7', topPattern: 'waves', bottom: 'none', swimColor: '#f08a4b', glasses: true, shoesColor: '#f08a4b' } },
  { id: 'zhou', name: '老周', blurb: '退休来钓鱼的画家', look: { ...base, skin: 1, eyes: 'grey', hair: 'Hair_Long', hairColor: '#a8a6a2', beard: true, top: 'Top_Long', topColor: '#e8d9bd', topAccent: '#8a5a3a', bottom: 'Bottom_Shorts', bottomColor: '#7a8f3c', bottomAccent: '#e8d9bd', swimColor: '#7a8f3c', hat: 'Hat_Bucket', hatColor: '#e8d9bd' } },
  { id: 'man', name: '小满', blurb: '到处摘果子的冒险家', look: { ...base, body: 'female', skin: 5, eyes: 'brown', hair: 'Hair_SimpleParted', hairColor: '#b5432f', top: 'Top_Tee', topColor: '#f6f1e7', topAccent: '#4f86d9', topPattern: 'stripes', bottom: 'Bottom_Shorts', bottomColor: '#4f86d9', bottomAccent: '#f6f1e7', swimColor: '#4f86d9', hat: 'Hat_Straw', hatColor: '#4f86d9' } },
];

export const DEFAULT_LOOK: Look = PRESETS[0].look;

const KEY = 'island.look.v1';

const allowed = (list: Option[], id: string, body: BodyKind): boolean => list.some((o) => o.id === id && (!o.bodies || o.bodies.includes(body)));

/** Wears a skirt or a dress: no apron or vest goes over it. */
export const skirted = (l: Pick<Look, 'top' | 'bottom'>): boolean => l.top === 'Top_Dress' || l.bottom === 'Bottom_Skirt';

/** Fill in missing fields and drop choices the body cannot wear. */
export function normalizeLook(l: Partial<Look> | null | undefined): Look {
  const out: Look = { ...DEFAULT_LOOK, ...(l ?? {}) };
  if (out.body !== 'male' && out.body !== 'female') out.body = 'male';
  out.skin = Math.min(SKIN_TONES.length - 1, Math.max(0, Math.round(Number(out.skin) || 0)));
  if (!EYE_COLORS.some((e) => e.id === out.eyes)) out.eyes = 'brown';
  if (!allowed(HAIR_STYLES, out.hair, out.body)) out.hair = 'Hair_SimpleParted';
  if (!allowed(TOPS, out.top, out.body)) out.top = 'Top_Tee';
  if (!allowed(BOTTOMS, out.bottom, out.body)) out.bottom = 'Bottom_Shorts';
  if (!allowed(SHOES, out.shoes, out.body)) out.shoes = 'none';
  if (!allowed(HATS, out.hat, out.body)) out.hat = 'none';
  if (!allowed(OVERS, out.over, out.body)) out.over = 'none';
  if (skirted(out)) out.over = 'none';
  if (!PATTERNS.some((p) => p.id === out.topPattern)) out.topPattern = 'none';
  if (!PATTERNS.some((p) => p.id === out.bottomPattern)) out.bottomPattern = 'none';
  if (out.body === 'female') out.beard = out.moustache = false;
  return out;
}

export function loadLook(): Look {
  try { return normalizeLook(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { return normalizeLook(null); }
}

export function saveLook(look: Look): void {
  try { localStorage.setItem(KEY, JSON.stringify(look)); } catch { /* storage unavailable: the look lasts for this visit only */ }
}

export function hasSavedLook(): boolean {
  try { return localStorage.getItem(KEY) !== null; } catch { return false; }
}
