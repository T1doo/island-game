/** Everything that can come out of a treasure chest. */
export type ItemId =
  | 'ropegun' | 'piton' | 'glider' | 'jetpack' | 'gloves' | 'map' | 'coin'
  | 'relicCompass' | 'relicPlate' | 'relicJade' | 'relicCup' | 'relicBottle' | 'seaPearl'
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
  kind: 'tool' | 'gear' | 'passive' | 'wear' | 'coin' | 'relic';
  wear?: WearSlot;
  /** Key shown on the hotbar slot. */
  key?: string;
  /** Inner SVG of a 48 x 48 icon. */
  icon: string;
}

const S = 'stroke-linecap="round" stroke-linejoin="round"';

export const ITEMS: Record<ItemId, ItemDef> = {
  ropegun: {
    id: 'ropegun', name: '绳索枪', kind: 'tool', key: '3',
    blurb: '把带钩的绳子射到远处的岩壁、石头或树上，再把自己拉过去。',
    how: '按 3 拿在手里，准星变绿时按 F 或鼠标左键发射。飞行途中按空格可以松手。',
    howTouch: '点「绳枪」拿在手里，把屏幕中间的准星对准目标，变绿时点「使用」发射。途中点「松手」可以放开。',
    icon: `<path d="M7 31l15-15 6 6-9 9-4-1-3 4z" fill="#5b6b78"/><path d="M22 16l5-5 8 8-5 5z" fill="#8fa0ad"/><path d="M12 30l-3 9h7l2-6" fill="#8a5a3a"/><path d="M33 13l6-6M39 7v6M39 7h-6" fill="none" stroke="#f2c84b" stroke-width="3.2" ${S}/><path d="M36 10c4 4 5 9 2 14" fill="none" stroke="#e8d9bd" stroke-width="2" stroke-dasharray="1 3.4" ${S}/>`,
  },
  piton: {
    id: 'piton', name: '岩钉', kind: 'tool', key: '4',
    blurb: '钉进岩壁的铁钉。挂在上面可以松开双手歇一歇，绳索枪也能从很远的地方勾住它。',
    how: '攀爬时按 4 选中，再按 F 或鼠标左键钉入岩壁。靠近岩钉按 E 挂上去休息。',
    howTouch: '攀爬时点「岩钉」选中，再点「使用」钉入岩壁。靠近岩钉点互动键挂上去休息。',
    icon: `<path d="M9 14l24 7-2 6-24-7z" fill="#aeb9c2"/><path d="M7 20l2-6 5 1.5-2 6z" fill="#76828c"/><circle cx="36" cy="27" r="6.5" fill="none" stroke="#f08a4b" stroke-width="3.4"/><path d="M36 33.5v8" stroke="#e8d9bd" stroke-width="3" ${S}/>`,
  },
  glider: {
    id: 'glider', name: '滑翔伞', kind: 'gear', key: 'G',
    blurb: '从高处跳下后打开，可以乘着风滑出很远，慢慢飘回地面。',
    how: '在空中按 G 打开或收起。W 俯冲加速，S 拉起减速，A D 转向。',
    howTouch: '跳到空中后点「滑翔」打开。摇杆前推俯冲加速，后拉减速，左右转向。',
    icon: `<path d="M4 22C8 8 40 8 44 22c-4-3-8-3-10 0-3-3-7-3-10 0-3-3-7-3-10 0-2-3-6-3-10 0z" fill="#f0705a"/><path d="M14 22c2-8 6-12 10-13M34 22c-2-8-6-12-10-13" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.6"/><path d="M6 22l17 16M42 22L25 38M24 22v14" fill="none" stroke="#5b6b78" stroke-width="1.4"/><circle cx="24" cy="40" r="3.4" fill="#17323d"/>`,
  },
  jetpack: {
    id: 'jetpack', name: '喷气背包', kind: 'gear', key: 'J',
    blurb: '背上它就能飞。整座海岛，想去哪儿就去哪儿。',
    how: '按 J 起飞或降落。W A S D 飞行，空格上升，C 下降，Shift 加速。',
    howTouch: '点「飞行」起飞，再点一次收起。摇杆控制方向，按住「上升」「下降」改变高度。',
    icon: `<rect x="10" y="8" width="11" height="24" rx="5.5" fill="#e2574c"/><rect x="27" y="8" width="11" height="24" rx="5.5" fill="#e2574c"/><rect x="19" y="13" width="10" height="13" rx="2" fill="#5b6b78"/><path d="M12 12h7M29 12h7" stroke="#fff" stroke-opacity=".5" stroke-width="2" ${S}/><path d="M12 33h7l-3.5 10zM29 33h7l-3.5 10z" fill="#f2c84b"/><path d="M14 33h3l-1.5 5zM31 33h3l-1.5 5z" fill="#fff"/>`,
  },
  gloves: {
    id: 'gloves', name: '登山手套', kind: 'passive',
    blurb: '掌心带防滑纹的手套。戴上以后，爬岩壁和爬树都更快。',
    how: '拿到就自动戴上，不用操作。',
    icon: `<path d="M14 42V26l-4-7c-1-3 3-5 5-2l3 5V10c0-3.6 5-3.6 5 0v10-13c0-3.6 5-3.6 5 0v13-10c0-3.6 5-3.6 5 0v12-6c0-3.4 5-3.4 5 0v15c0 5-2 8-4 11z" fill="#f08a4b"/><path d="M14 37h20" stroke="#8a5a3a" stroke-width="3"/><path d="M19 27h14M19 31h14" stroke="#fff" stroke-opacity=".5" stroke-width="1.6" ${S}/>`,
  },
  map: {
    id: 'map', name: '藏宝图', kind: 'passive',
    blurb: '一张发黄的旧地图，上面画着岛上每一个宝箱的位置。',
    how: '按 M 打开大地图，红色的叉就是还没打开的宝箱。',
    howTouch: '点右上角的小地图放大，红色的叉就是还没打开的宝箱。',
    icon: `<path d="M6 10l11 4 14-4 11 4v26l-11-4-14 4-11-4z" fill="#e8d9bd"/><path d="M17 14v26M31 10v26" stroke="#b79b6c" stroke-width="1.6"/><path d="M11 20c5 2 6 8 11 8s4-7 9-7" fill="none" stroke="#8a5a3a" stroke-width="1.8" stroke-dasharray="2.5 3" ${S}/><path d="M33 23l6 6M39 23l-6 6" stroke="#e2574c" stroke-width="3" ${S}/>`,
  },
  coin: {
    id: 'coin', name: '金币', kind: 'coin',
    blurb: '沉甸甸的旧金币，不知道是谁留在岛上的。',
    icon: `<ellipse cx="24" cy="33" rx="15" ry="6" fill="#b9822a"/><ellipse cx="24" cy="29" rx="15" ry="6" fill="#f2c84b"/><ellipse cx="24" cy="24" rx="15" ry="6" fill="#b9822a"/><ellipse cx="24" cy="20" rx="15" ry="6" fill="#f7d86a"/><ellipse cx="24" cy="20" rx="9" ry="3.2" fill="none" stroke="#b9822a" stroke-width="1.6"/>`,
  },
  relicCompass: {
    id: 'relicCompass', name: '青铜罗盘', kind: 'relic',
    blurb: '壳上长满铜绿的航海罗盘，指针还会慢慢地转，总是指向海沟的方向。',
    icon: `<circle cx="24" cy="26" r="17" fill="#8a6a34"/><circle cx="24" cy="26" r="17" fill="none" stroke="#4f8f7c" stroke-width="3" stroke-dasharray="14 9 5 11"/><circle cx="24" cy="26" r="12.5" fill="#efe4c8"/><path d="M24 15v3M24 34v3M13 26h3M32 26h3" stroke="#8a5a3a" stroke-width="2" ${S}/><path d="M30 18l-3.6 10.4L18 34l3.600-10.400z" fill="#e2574c"/><path d="M18 34l3.600-10.400 4.800 4.800z" fill="#3a4a55"/><path d="M20 8h8" stroke="#8a6a34" stroke-width="4" ${S}/>`,
  },
  relicPlate: {
    id: 'relicPlate', name: '青花瓷盘', kind: 'relic',
    blurb: '沉船里的青花盘子，画着两条追着浪花的鱼。泡了几百年，颜色还是蓝的。',
    icon: `<circle cx="24" cy="24" r="19" fill="#f4f8fb"/><circle cx="24" cy="24" r="19" fill="none" stroke="#2f5fb0" stroke-width="1.800"/><circle cx="24" cy="24" r="14.500" fill="none" stroke="#2f5fb0" stroke-width="3" stroke-dasharray="2.500 3.200"/><circle cx="24" cy="24" r="11" fill="none" stroke="#2f5fb0" stroke-width="1.200"/><path d="M16 21c4-4 9-3 12 0l3-2v5l-3-1.500c-3 2.500-8 2.500-12-1.500zM32 28c-4 4-9 3-12 0l-3 2v-5l3 1.500c3-2.500 8-2.500 12 1.500z" fill="#2f5fb0"/>`,
  },
  relicJade: {
    id: 'relicJade', name: '龙纹玉璧', kind: 'relic',
    blurb: '温润的青白玉环，摸上去比海水还凉。对着光看，里面像有云在动。',
    icon: `<path fill-rule="evenodd" d="M24 5a19 19 0 1 0 0 38 19 19 0 0 0 0-38zm0 12.500a6.500 6.500 0 1 1 0 13 6.500 6.500 0 0 1 0-13z" fill="#a9cfae"/><path d="M11 24c0-8 6-13 13-13s8 3 11 6M37 24c0 8-6 13-13 13s-8-3-11-6" fill="none" stroke="#5f9a78" stroke-width="2.400" ${S}/><path d="M35 17l1-4M35 17l-4 .5M13 31l-1 4M13 31l4-.5" stroke="#5f9a78" stroke-width="2" ${S}/><path d="M13 14c3-4 7-5.500 11-5.500" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="2.200" ${S}/>`,
  },
  relicCup: {
    id: 'relicCup', name: '鎏金酒杯', kind: 'relic',
    blurb: '船长用过的金杯，杯口缺了一小块。大概是庆祝得太用力了。',
    icon: `<path d="M12 7h24c0 13-4 20-10 21v7h-4v-7C16 27 12 20 12 7z" fill="#f2c84b"/><path d="M12 7h24l-.4 4H12.400z" fill="#b9822a"/><path d="M14 41c0-4 5-6 10-6s10 2 10 6z" fill="#b9822a"/><circle cx="24" cy="17" r="3" fill="#e2574c"/><circle cx="17.500" cy="16" r="1.800" fill="#4fa6c9"/><circle cx="30.500" cy="16" r="1.800" fill="#4fa6c9"/><path d="M16 11c.4 5 1.600 9 4 12" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2" ${S}/>`,
  },
  relicBottle: {
    id: 'relicBottle', name: '漂流瓶', kind: 'relic',
    blurb: '封着蜡的玻璃瓶，里面的信写着：“如果你捡到它，说明海已经把你当朋友了。”',
    icon: `<path d="M19 6h10v8l5 7v18a3 3 0 0 1-3 3H17a3 3 0 0 1-3-3V21l5-7z" fill="#8fd0c4" fill-opacity=".75"/><path d="M19 4h10v6H19z" fill="#8a5a3a"/><rect x="18" y="23" width="12" height="15" rx="2" fill="#f3e6c6" transform="rotate(-9 24 30)"/><path d="M20.500 28l6-1M21 31.500l6-1M21.500 35l4-.7" stroke="#8a5a3a" stroke-width="1.400" ${S}/><path d="M17.500 22v14" stroke="#fff" stroke-opacity=".8" stroke-width="1.800" ${S}/>`,
  },
  seaPearl: {
    id: 'seaPearl', name: '海神之珠', kind: 'relic',
    blurb: '海神殿石莲花里守着的大珍珠，捧在手里，能听见很远的潮声。',
    icon: `<path d="M6 32c4 8 11 11 18 11s14-3 18-11c-6 3-12 4-18 4s-12-1-18-4z" fill="#8fa6a8"/><circle cx="24" cy="21" r="14.500" fill="#e9f4f6"/><path d="M11 25a14.500 14.500 0 0 0 26 1c-7 5-18 5-26-1z" fill="#b8c9ec" fill-opacity=".8"/><path d="M34 12a14.500 14.500 0 0 1 2 17c-1-7-2-12-7-17z" fill="#f4cfe0" fill-opacity=".85"/><ellipse cx="18.500" cy="14.500" rx="4.200" ry="2.900" fill="#fff" transform="rotate(-32 18.500 14.500)"/>`,
  },
  hatPirate: {
    id: 'hatPirate', name: '船长帽', kind: 'wear', wear: 'head',
    blurb: '一顶旧三角帽，帽檐卷着金边。戴上它，这片海就归你管。',
    icon: `<path d="M4 31c6-4 8-18 20-18s14 14 20 18c-6 4-34 4-40 0z" fill="#22242b"/><path d="M4 31c7 3 33 3 40 0" fill="none" stroke="#f2c84b" stroke-width="2.6" ${S}/><circle cx="24" cy="23" r="4" fill="#f6f1e7"/><path d="M20 28l8-10M28 28l-8-10" stroke="#f6f1e7" stroke-width="1.6" ${S}/>`,
  },
  crown: {
    id: 'crown', name: '黄金王冠', kind: 'wear', wear: 'head',
    blurb: '镶着红宝石的王冠，藏在最难到的地方。只有真正的登山家才戴得上。',
    icon: `<path d="M7 36l-3-20 10 8 10-14 10 14 10-8-3 20z" fill="#f2c84b"/><path d="M7 36h34v5H7z" fill="#b9822a"/><circle cx="24" cy="29" r="3.2" fill="#e2574c"/><circle cx="13" cy="31" r="2" fill="#39a6a3"/><circle cx="35" cy="31" r="2" fill="#39a6a3"/>`,
  },
  lei: {
    id: 'lei', name: '鲜花花环', kind: 'wear', wear: 'neck',
    blurb: '用扶桑花和鸡蛋花串成的花环，岛上欢迎客人的礼物。',
    icon: `<g fill="#e8799a"><circle cx="24" cy="9" r="5"/><circle cx="36" cy="15" r="5"/><circle cx="40" cy="27" r="5"/><circle cx="33" cy="37" r="5"/><circle cx="15" cy="37" r="5"/><circle cx="8" cy="27" r="5"/><circle cx="12" cy="15" r="5"/></g><g fill="#f6f1e7"><circle cx="30" cy="11" r="3.6"/><circle cx="39" cy="21" r="3.6"/><circle cx="37" cy="33" r="3.6"/><circle cx="24" cy="40" r="4.4"/><circle cx="11" cy="33" r="3.6"/><circle cx="9" cy="21" r="3.6"/><circle cx="18" cy="11" r="3.6"/></g><g fill="#f2c84b"><circle cx="24" cy="40" r="1.6"/><circle cx="30" cy="11" r="1.3"/><circle cx="18" cy="11" r="1.3"/><circle cx="39" cy="21" r="1.3"/><circle cx="9" cy="21" r="1.3"/></g>`,
  },
  necklace: {
    id: 'necklace', name: '贝壳项链', kind: 'wear', wear: 'neck',
    blurb: '细绳串起的小贝壳，中间坠着一枚海螺。',
    icon: `<path d="M8 8c0 18 8 28 16 28s16-10 16-28" fill="none" stroke="#8a5a3a" stroke-width="1.8"/><g fill="#f6f1e7" stroke="#d9b98a" stroke-width="1"><circle cx="10" cy="19" r="3"/><circle cx="14" cy="28" r="3"/><circle cx="34" cy="28" r="3"/><circle cx="38" cy="19" r="3"/></g><path d="M24 30c-6 0-8 5-6 9s10 4 12 0-0-9-6-9z" fill="#f4b9a2" stroke="#c98468" stroke-width="1.2"/><path d="M24 31v10M20 33l2 8M28 33l-2 8" stroke="#c98468" stroke-width="1"/>`,
  },
  parrot: {
    id: 'parrot', name: '金刚鹦鹉', kind: 'wear', wear: 'shoulder',
    blurb: '一只爱站在肩膀上的红色鹦鹉。它好像知道宝藏在哪儿，就是不肯说。',
    icon: `<path d="M17 40c-3-10-2-22 6-28 8-5 17 1 15 10-1 6-6 9-8 14l-4 6z" fill="#e2574c"/><path d="M22 26c4 2 8 7 7 14l-6 3c-3-5-4-11-1-17z" fill="#4f86d9"/><path d="M23 30c3 2 5 5 5 9" fill="none" stroke="#f2c84b" stroke-width="2.4" ${S}/><path d="M33 13c5 0 8 3 7 8-2-2-5-3-8-2z" fill="#f6f1e7"/><path d="M38 17c2 1 3 4 1 7-1-2-3-3-5-3z" fill="#22242b"/><circle cx="31" cy="15" r="1.8" fill="#22242b"/>`,
  },
  shades: {
    id: 'shades', name: '飞行员墨镜', kind: 'wear', wear: 'face',
    blurb: '金色细框的墨镜。海上的太阳再晃眼，也挡不住你耍帅。',
    icon: `<path d="M5 19c4-3 13-3 17 0M26 19c4-3 13-3 17 0" fill="none" stroke="#f2c84b" stroke-width="2" ${S}/><path d="M5 20c0 10 4 14 9 14s8-5 8-14c-4-2-13-2-17 0zM26 20c0 9 3 14 8 14s9-4 9-14c-4-2-13-2-17 0z" fill="#22303b" stroke="#f2c84b" stroke-width="2" ${S}/><path d="M22 21c1-2 3-2 4 0" fill="none" stroke="#f2c84b" stroke-width="2" ${S}/><path d="M9 23c1-1 3-2 5-2M30 23c1-1 3-2 5-2" stroke="#6f8ea3" stroke-width="2" ${S}/>`,
  },
  flower: {
    id: 'flower', name: '扶桑花', kind: 'wear', wear: 'ear',
    blurb: '一朵火红的扶桑花，别在耳边，整个人都有了海岛的味道。',
    icon: `<path d="M8 40c6-2 10-6 13-11" fill="none" stroke="#4caf7a" stroke-width="3" ${S}/><path d="M9 34c-4-1-6 2-5 6 4 1 6-2 5-6z" fill="#4caf7a"/><g fill="#e8485f"><ellipse cx="28" cy="10" rx="7" ry="8"/><ellipse cx="39" cy="18" rx="7" ry="8" transform="rotate(72 39 18)"/><ellipse cx="35" cy="31" rx="7" ry="8" transform="rotate(144 35 31)"/><ellipse cx="21" cy="31" rx="7" ry="8" transform="rotate(216 21 31)"/><ellipse cx="17" cy="18" rx="7" ry="8" transform="rotate(288 17 18)"/></g><circle cx="28" cy="21" r="4.5" fill="#b3243c"/><path d="M28 21l8-8" stroke="#f2c84b" stroke-width="2.4" ${S}/><circle cx="37" cy="12" r="2.6" fill="#f2c84b"/>`,
  },
};

/** Order of the hotbar slots. */
export const HOTBAR: ItemId[] = ['ropegun', 'piton', 'glider', 'jetpack'];
/** Finds from the bottom of the sea, in the order of their shelf. */
export const RELICS: ItemId[] = ['relicCompass', 'relicPlate', 'relicJade', 'relicCup', 'relicBottle', 'seaPearl'];
export const WEARABLES: ItemId[] = ['hatPirate', 'crown', 'shades', 'flower', 'lei', 'necklace', 'parrot'];

export const icon = (id: ItemId, size = 48): string => `<svg viewBox="0 0 48 48" width="${size}" height="${size}" aria-hidden="true">${ITEMS[id].icon}</svg>`;
