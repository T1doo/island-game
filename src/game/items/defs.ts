/** Everything that can come out of a treasure chest. */
export type ItemId =
  | 'ropegun' | 'piton' | 'glider' | 'jetpack' | 'lantern' | 'umbrella' | 'gloves' | 'map' | 'coin'
  | 'relicCompass' | 'relicPlate' | 'relicJade' | 'relicCup' | 'relicBottle' | 'seaPearl'
  | 'keepWatch' | 'keepSpyglass' | 'keepLog' | 'keepBell' | 'keepWhistle' | 'keepLadle' | 'keepBottle' | 'keepCrystal' | 'keepLantern'
  | 'hatPirate' | 'crown' | 'lei' | 'necklace' | 'parrot' | 'shades' | 'eyepatch' | 'flower'
  | 'hatExplorer' | 'featherBand' | 'goggles' | 'toothNecklace' | 'fins'
  | 'hatDouli' | 'scarfIndigo' | 'glassesRound' | 'pinCamellia';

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
  /** A hat with a closed crown: the hair lies flat under it. */
  closed?: boolean;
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
  lantern: {
    id: 'lantern', name: '提灯', kind: 'gear', key: 'L',
    blurb: '墨绿搪瓷配黄铜的老式提灯。天黑以后提着它走，脚下和身边都亮堂堂的，进山洞也一样。',
    how: '按 L 点亮，再按一次收起来。要用两只手的时候它会自己挂到腰上，坐下时就放在身边。',
    howTouch: '天黑或者进洞以后点「提灯」点亮，再点一次收起来。要用两只手的时候它会自己挂到腰上，坐下时就放在身边。',
  },
  umbrella: {
    id: 'umbrella', name: '油纸伞', kind: 'gear', key: 'U',
    blurb: '竹骨油纸，伞面画着红梅和一对燕子。撑开能挡雨也能遮阳，雨点打在上面嗒嗒地响。',
    how: '按 U 撑开，再按一次收起来。骑自行车时也能单手撑着，从高处跳下来会飘得慢一些。要用两只手的时候它会自己收好挂在腰上。',
    howTouch: '点「撑伞」撑开，点「收伞」收起来。骑自行车时也能单手撑着，从高处跳下来会飘得慢一些。要用两只手的时候它会自己收好挂在腰上。',
  },
  gloves: {
    id: 'gloves', name: '登山手套', kind: 'passive',
    blurb: '掌心带防滑纹的手套。戴上以后，爬岩壁和爬树都更快。',
    how: '拿到就自动戴上，不用操作。',
  },
  fins: {
    id: 'fins', name: '脚蹼', kind: 'passive',
    blurb: '一双橙色的长脚蹼。有了它，游泳和潜水都快上一大截。',
    how: '拿到就能用，下水自动生效。',
  },
  map: {
    id: 'map', name: '藏宝图', kind: 'passive',
    blurb: '一张发黄的旧地图，上面画着岛上每一个宝箱的位置。',
    how: '按 M 打开大地图，红色的叉就是还没打开的宝箱。',
    howTouch: '点右上角的小地图放大，红色的叉就是还没打开的宝箱。',
  },
  coin: {
    id: 'coin', name: '老钱币', kind: 'coin',
    blurb: '从沉船里散出来的旧金币。岛上没人收钱，不过货郎船的罗伯爱收集它。',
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
  keepWatch: { id: 'keepWatch', name: '金怀表', kind: 'relic', blurb: '灯塔看守人留下的怀表，停在七点半。那是他每天点灯的时间。' },
  keepSpyglass: { id: 'keepSpyglass', name: '黄铜单筒镜', kind: 'relic', blurb: '拉开有三节的老望远镜，筒身包着皮。据说第一个看见这座岛的人，用的就是它。' },
  keepLog: { id: 'keepLog', name: '航海日志', kind: 'relic', blurb: '沉船湾那艘老商船的日志。最后一页写着：“船是开不走了。不过说真的，这里也挺好。”' },
  keepBell: { id: 'keepBell', name: '磨坊铜铃', kind: 'relic', blurb: '磨坊主开饭时摇的铜铃。声音一响，半座岛的鸡都会跑过来。' },
  keepWhistle: { id: 'keepWhistle', name: '金哨子', kind: 'relic', blurb: '海风足球馆第一场决赛用的哨子。那场比赛踢到天黑，最后谁也没记住比分。' },
  keepLadle: { id: 'keepLadle', name: '金汤勺', kind: 'relic', blurb: '望潮餐厅的传家宝。主厨说，汤好不好喝，勺子占一半。' },
  keepBottle: { id: 'keepBottle', name: '瓶中船', kind: 'relic', blurb: '玻璃瓶里的三桅小船，帆和缆绳一根不少。没人想得通它是怎么放进去的。' },
  keepCrystal: { id: 'keepCrystal', name: '紫水晶簇', kind: 'relic', blurb: '从晶洞最深处带出来的一簇紫水晶，靠近火光时，里面像有星星。' },
  keepLantern: { id: 'keepLantern', name: '老矿灯', kind: 'relic', blurb: '搁在回声洞口的矿灯，火苗一直没有灭，像是在等下一个进洞的人。' },
  hatPirate: {
    id: 'hatPirate', name: '船长帽', kind: 'wear', wear: 'head', closed: true,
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
    blurb: '一只爱站在肩膀上的红色鹦鹉，从上岛第一天就跟着你。它好像知道宝藏在哪儿，就是不肯说。',
  },
  shades: {
    id: 'shades', name: '飞行员墨镜', kind: 'wear', wear: 'face',
    blurb: '金色细框的墨镜。海上的太阳再晃眼，也挡不住你耍帅。',
  },
  eyepatch: {
    id: 'eyepatch', name: '海盗眼罩', kind: 'wear', wear: 'face',
    blurb: '黑皮缝的眼罩，中间钉着一枚小铜骷髅。老炮手瞄准的时候，就靠它少睁一只眼。',
  },
  hatExplorer: {
    id: 'hatExplorer', name: '探险帽', kind: 'wear', wear: 'head', closed: true,
    blurb: '缠着白纱带的探险帽，铜徽上刻着罗盘。洞底、雨林、山顶，它都去过。',
  },
  featherBand: {
    id: 'featherBand', name: '羽毛头冠', kind: 'wear', wear: 'head',
    blurb: '用鹦鹉换下来的羽毛插成的头冠，红的、黄的、蓝的，走起路来像带着一片雨林。',
  },
  goggles: {
    id: 'goggles', name: '飞行护目镜', kind: 'wear', wear: 'face',
    blurb: '黄铜圈的老式护目镜，皮带扣在脑后。背上喷气背包的时候，它最配。',
  },
  toothNecklace: {
    id: 'toothNecklace', name: '鲨鱼牙项链', kind: 'wear', wear: 'neck',
    blurb: '五颗在沙滩上捡到的鲨鱼牙，配着骨珠和绿松石。鲨鱼自己掉的，它还会再长。',
  },
  flower: {
    id: 'flower', name: '扶桑花', kind: 'wear', wear: 'ear',
    blurb: '一朵火红的扶桑花，别在耳边，整个人都有了海岛的味道。',
  },
  // ---- from the merchant's boat (src/game/trade)
  hatDouli: {
    id: 'hatDouli', name: '竹编斗笠', kind: 'wear', wear: 'head', closed: true,
    blurb: '细竹篾编的斗笠，刷过三遍桐油，太阳下能看见一圈一圈的光。罗伯说，戴上它就算半个跑船人。',
  },
  scarfIndigo: {
    id: 'scarfIndigo', name: '蓝印花布巾', kind: 'wear', wear: 'neck',
    blurb: '蓝靛染的花布，白花是用糯米浆一点一点印出来的。系在脖子上，擦汗、挡风都行。',
  },
  glassesRound: {
    id: 'glassesRound', name: '小圆墨镜', kind: 'wear', wear: 'face',
    blurb: '细银框的小圆墨镜，像老电影里的账房先生。戴上它，说什么都像很有道理。',
  },
  pinCamellia: {
    id: 'pinCamellia', name: '山茶花簪', kind: 'wear', wear: 'ear',
    blurb: '绒线绕成的一朵红山茶，配两片墨绿的叶子。海风再大，它也不谢。',
  },
};

/** Order of the hotbar slots. */
export const HOTBAR: ItemId[] = ['ropegun', 'piton', 'glider', 'jetpack', 'lantern', 'umbrella'];
/** Finds from the bottom of the sea, in the order of their shelf. */
export const RELICS: ItemId[] = ['relicCompass', 'relicPlate', 'relicJade', 'relicCup', 'relicBottle', 'seaPearl'];
/** Keepsakes from the chests on land, in the order of their shelf. */
export const KEEPSAKES: ItemId[] = ['keepWatch', 'keepSpyglass', 'keepLog', 'keepBell', 'keepWhistle', 'keepLadle', 'keepBottle', 'keepCrystal', 'keepLantern'];
/** Decorations from the chests, in the order of their shelf. The parrot is not one of them: it is there from the start, with the other companions. */
export const WEARABLES: ItemId[] = ['hatPirate', 'hatExplorer', 'crown', 'featherBand', 'shades', 'goggles', 'eyepatch', 'flower', 'lei', 'necklace', 'toothNecklace', 'hatDouli', 'scarfIndigo', 'glassesRound', 'pinCamellia'];
/** Not in any chest: the merchant's boat has them. */
export const TRADED: ItemId[] = ['hatDouli', 'scarfIndigo', 'glassesRound', 'pinCamellia'];

/** The picture of an item: a render of its own model (tools/held/build.py icons), or a drawing where there is none. */
export const icon = (id: ItemId, size = 48): string => ITEMS[id].icon
  ? `<svg viewBox="0 0 48 48" width="${size}" height="${size}" aria-hidden="true">${ITEMS[id].icon}</svg>`
  : `<img src="${import.meta.env.BASE_URL}icons/items/${id}.webp" width="${size}" height="${size}" alt="" draggable="false">`;
