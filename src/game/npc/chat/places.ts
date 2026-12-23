import { POIS, VILLA_SITES, type PlanPoint } from '../../../world/plan';

/** Everywhere an islander can point the way to. */
export const PLACES: (PlanPoint & { blurb?: string })[] = [...POIS.filter((p) => p.built && p.id !== 'spawn'), ...VILLA_SITES.filter((v) => v.built)];

/** Other words people use for them. */
const ALIAS: Record<string, string[]> = {
  restaurant: ['餐厅', '吃饭', '饭店'], market: ['集市', '摊', '市场'], camp: ['营地', '篝火', '火堆'], lifeguard: ['救生'], swimPlatform: ['浮台'], ship: ['帆船'], pier: ['栈桥', '渔村', '码头'], surf: ['冲浪', '长浪滩', '浪花吧'], lodge: ['木屋'],
  park: ['游乐园', '游乐场', '棉花糖', '爆米花'], parkWheel: ['摩天轮'], parkCarousel: ['木马'], parkArena: ['碰碰车'], parkCoaster: ['过山车', '飞鱼号'],
  lagoonDock: ['泻湖', '小码头'], lighthouse: ['灯塔'], islet: ['小岛', '藏宝'], clearing: ['空地', '野餐'], balloon: ['气球'], fork: ['岔口', '岔路'], pool: ['瀑布', '水潭'], riverBridge: ['廊桥'], waterMill: ['水车', '磨坊'],
  windmill: ['风车'], treeHouse: ['树屋'], wreck: ['沉船'], trailhead: ['登山', '爬山', '上山', '山脚'], pavilion: ['亭子', '半山'], bell: ['钟'], cave: ['山洞', '洞'], stoneHeads: ['石人', '石像'], climbing: ['攀岩', '北崖'],
  watchtower: ['瞭望'], ropeBridge: ['索桥', '吊桥', '云索'], summit: ['山顶', '峰顶', '最高'], cliffs: ['风之崖', '观景亭'], basalt: ['石柱', '玄武岩', '潮池', '喷泉'], hotSpring: ['温泉', '泉眼', '温泉蛋', '山涧'], stoneArch: ['拱门'], seaFall: ['海崖', '鲣鸟', '水帘'], seaFallTop: ['绳降'], V1: ['湾景', '别墅'], V5: ['崖顶'],
};

export function placeIn(text: string): (typeof PLACES)[number] | null {
  let best: (typeof PLACES)[number] | null = null, len = 0;
  for (const p of PLACES) for (const w of [p.name, ...(ALIAS[p.id] ?? [])]) if (w.length > len && text.includes(w)) { best = p; len = w.length; }
  return best;
}

const WINDS = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
/** "东北边，大约 140 米" (north is -z). */
export function wayTo(from: { x: number; z: number }, to: { x: number; z: number }): { wind: string; metres: number; text: string } {
  const dx = to.x - from.x, dz = to.z - from.z, d = Math.hypot(dx, dz), metres = d < 100 ? Math.max(5, Math.round(d / 5) * 5) : Math.round(d / 10) * 10;
  const wind = WINDS[Math.round(((Math.atan2(dx, -dz) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8];
  return { wind, metres, text: `${wind}边，大约 ${metres} 米` };
}
