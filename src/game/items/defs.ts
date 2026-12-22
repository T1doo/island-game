/** Everything that can come out of a treasure chest. */
export type ItemId =
  | 'ropegun' | 'piton' | 'glider' | 'jetpack' | 'gloves' | 'map' | 'coin'
  | 'hatPirate' | 'crown' | 'lei' | 'necklace' | 'parrot' | 'shades' | 'flower';

/** Where a decoration is worn. One decoration per place. */
export type WearSlot = 'head' | 'face' | 'ear' | 'neck' | 'shoulder';

export interface ItemDef {
  id: ItemId;
  name: string;
  /** One line shown on the card when the item is found and in the bag. */
  blurb: string;
  /** How to use it, shown under the blurb. */
  how?: string;
  /** The same for on-screen controls on a phone. */
  howTouch?: string;
  kind: 'tool' | 'gear' | 'passive' | 'wear' | 'coin';
  wear?: WearSlot;
  /** Key shown on the hotbar slot. */
  key?: string;
  /** Inner SVG of a 48 x 48 icon, for an item whose model has no rendered picture in public/icons/items. */
  icon?: string;
}

const S = 'stroke-linecap="round" stroke-linejoin="round"';

export const ITEMS: Record<ItemId, ItemDef> = {
  ropegun: {
    id: 'ropegun', name: '绳索枪', kind: 'tool', key: '3',
    blurb: '把带钩的绳子射到远处的岩壁、石头或树上，再把自己拉过去。',
    how: '按 3 拿在手里，准星变绿时按 F 或鼠标左键发射。飞行途中按空格可以松手。',
    howTouch: '点「绳枪」拿在手里，把屏幕中间的准星对准目标，变绿时点「使用」发射。途中点「松手」可以放开。',
  },
  piton: {
    id: 'piton', name: '岩钉', kind: 'tool', key: '4',
    blurb: '钉进岩壁的铁钉。挂在上面可以松开双手歇一歇，绳索枪也能从很远的地方勾住它。',
    how: '攀爬时按 4 选中，再按 F 或鼠标左键钉入岩壁。靠近岩钉按 E 挂上去休息。',
    howTouch: '攀爬时点「岩钉」选中，再点「使用」钉入岩壁。靠近岩钉点互动键挂上去休息。',
  },
  glider: {
    id: 'glider', name: '滑翔伞', kind: 'gear', key: 'G',
    blurb: '从高处跳下后打开，可以乘着风滑出很远，慢慢飘回地面。',
    how: '在空中按 G 打开或收起。W 俯冲加速，S 拉起减速，A D 转向。',
    howTouch: '跳到空中后点「滑翔」打开。摇杆前推俯冲加速，后拉减速，左右转向。',
  },
  jetpack: {
    id: 'jetpack', name: '喷气背包', kind: 'gear', key: 'J',
    blurb: '背上它就能飞。整座海岛，想去哪儿就去哪儿。',
    how: '按 J 起飞或降落。W A S D 飞行，空格上升，C 下降，Shift 加速。',
    howTouch: '点「飞行」起飞，再点一次收起。摇杆控制方向，按住「上升」「下降」改变高度。',
  },
  gloves: {
    id: 'gloves', name: '登山手套', kind: 'passive',
    blurb: '掌心带防滑纹的手套。戴上以后，爬岩壁和爬树都更快。',
    how: '拿到就自动戴上，不用操作。',
  },
  map: {
    id: 'map', name: '藏宝图', kind: 'passive',
    blurb: '一张发黄的旧地图，上面画着岛上每一个宝箱的位置。',
    how: '按 M 打开大地图，红色的叉就是还没打开的宝箱。',
    howTouch: '点右上角的小地图放大，红色的叉就是还没打开的宝箱。',
  },
  coin: {
    id: 'coin', name: '金币', kind: 'coin',
    blurb: '沉甸甸的旧金币，不知道是谁留在岛上的。',
  },
  hatPirate: {
    id: 'hatPirate', name: '船长帽', kind: 'wear', wear: 'head',
    blurb: '一顶旧三角帽，帽檐卷着金边。戴上它，这片海就归你管。',
  },
  crown: {
    id: 'crown', name: '黄金王冠', kind: 'wear', wear: 'head',
    blurb: '镶着红宝石的王冠，藏在最难到的地方。只有真正的登山家才戴得上。',
  },
  lei: {
    id: 'lei', name: '鲜花花环', kind: 'wear', wear: 'neck',
    blurb: '用扶桑花和鸡蛋花串成的花环，岛上欢迎客人的礼物。',
  },
  necklace: {
    id: 'necklace', name: '贝壳项链', kind: 'wear', wear: 'neck',
    blurb: '细绳串起的小贝壳，中间坠着一枚海螺。',
  },
  parrot: {
    id: 'parrot', name: '金刚鹦鹉', kind: 'wear', wear: 'shoulder',
    blurb: '一只爱站在肩膀上的红色鹦鹉。它好像知道宝藏在哪儿，就是不肯说。',
    icon: `<path d="M17 40c-3-10-2-22 6-28 8-5 17 1 15 10-1 6-6 9-8 14l-4 6z" fill="#e2574c"/><path d="M22 26c4 2 8 7 7 14l-6 3c-3-5-4-11-1-17z" fill="#4f86d9"/><path d="M23 30c3 2 5 5 5 9" fill="none" stroke="#f2c84b" stroke-width="2.4" ${S}/><path d="M33 13c5 0 8 3 7 8-2-2-5-3-8-2z" fill="#f6f1e7"/><path d="M38 17c2 1 3 4 1 7-1-2-3-3-5-3z" fill="#22242b"/><circle cx="31" cy="15" r="1.8" fill="#22242b"/>`,
  },
  shades: {
    id: 'shades', name: '飞行员墨镜', kind: 'wear', wear: 'face',
    blurb: '金色细框的墨镜。海上的太阳再晃眼，也挡不住你耍帅。',
  },
  flower: {
    id: 'flower', name: '扶桑花', kind: 'wear', wear: 'ear',
    blurb: '一朵火红的扶桑花，别在耳边，整个人都有了海岛的味道。',
  },
};

/** Order of the hotbar slots. */
export const HOTBAR: ItemId[] = ['ropegun', 'piton', 'glider', 'jetpack'];
export const WEARABLES: ItemId[] = ['hatPirate', 'crown', 'shades', 'flower', 'lei', 'necklace', 'parrot'];

/** The picture of an item: a render of its own model (tools/held/build.py icons), or a drawing where there is none. */
export const icon = (id: ItemId, size = 48): string => ITEMS[id].icon
  ? `<svg viewBox="0 0 48 48" width="${size}" height="${size}" aria-hidden="true">${ITEMS[id].icon}</svg>`
  : `<img src="${import.meta.env.BASE_URL}icons/items/${id}.webp" width="${size}" height="${size}" alt="" draggable="false">`;
