import type { Game } from '../../game/Game';
import { FINDS } from '../../game/beach/Sand';
import { ITEMS } from '../../game/items/defs';
import { VISIT } from '../../game/home/visitLines';
import { CAST } from '../../game/npc/cast';
import { FISH } from '../../game/play/fishes';
import { TIDE_LIFE } from '../../game/play/TidePools';
import { KINDS as ANIMALS, PARROTS } from '../../fauna/table';
import { collectSites, KINDS } from '../atlas/sites';
import { WEEK } from '../../game/days/almanac';
import { SEVEN } from '../../world/SevenDays';
import type { Journal, Mark, Stamp } from './Journal';

const site = (kind: keyof typeof KINDS): string => { const k = KINDS[kind]; return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${k.d}" ${k.line ? 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"' : 'fill="currentColor" fill-rule="evenodd"'}/></svg>`; };
const item = (id: string): string => `${import.meta.env.BASE_URL}icons/items/${id}.webp`;
const time = (s: number): string => (s < 60 ? `${s.toFixed(1)} 秒` : `${Math.floor(s / 60)} 分 ${String(Math.round(s % 60)).padStart(2, '0')} 秒`);
const times = (n: number): string => `${n} 次`;
const WATERS = { sea: '在海上钓到的，浮台、栈桥和船上都行。', lagoon: '在翡翠泻湖里钓到的。', fresh: '在瀑布潭或林中湖里钓到的。' } as const;
const WHERE = { sea: '在海里。', lagoon: '在泻湖里。', fresh: '在淡水里。' } as const;
/** what is under water: name, picture, words */
const DEEP: [string, string, string, string][] = [
  ['temple', '海神殿', 'seaTemple', '沉在海底的石殿，四块石碑上的符文会发亮。'], ['arch', '海底石拱门', 'seaArch', '珊瑚爬满了整座石桥，常有蝠鲼游过。'], ['blueHole', '蓝洞', 'blueHole', '一口直通海底深处的竖井。'],
  ['wall', '礁盘断崖', 'seaWall', '礁盘在这里断开，下面是深海。'], ['trench', '海沟', 'seaTrench', '小岛周围最深的地方。'], ['seaPearl', '海神之珠', '', '石莲花打开以后，花心里的那颗珠子。'],
];

/** what counts as having been there on each day of the week: keys in the store of the playthings */
const SEEN = { fair: ['sugarPictures', 'pinwheels', 'candied', 'dayMasks'], kites: ['bigKites'], boats: ['boatRaces'], fire: ['bigFires', 'ringDance', 'fireHerbs'], shadow: ['puppets', 'shadowSeen'], table: ['feastBites', 'toasts'], lanterns: ['skyLanterns'] } as const;

/** The chapters the journal starts with. They only read: each number lives in the save of the system it belongs to. */
export function addSections(journal: Journal, game: Game): void {
  const store = game.play.store, sites = collectSites(game.world.meta).filter((s) => s.id !== 'spawn');

  journal.add({
    id: 'places', title: '去过的地方', icon: '<path d="M12 21s6.6-6.1 6.6-11.2A6.6 6.6 0 0 0 5.4 9.8C5.4 14.9 12 21 12 21z"/><circle cx="12" cy="9.7" r="2.3"/>',
    say: (n) => (n ? `走过 ${n} 处` : '走到哪里，记到哪里'),
    stamps: () => sites.map((s): Stamp => ({ id: s.id, name: s.name, got: game.atlas.visited.has(s.id), art: s.id, icon: site(s.kind), text: s.blurb, open: true, at: { x: s.x, z: s.z } })),
  });

  journal.add({
    id: 'week', title: '岛上的一周', icon: '<rect x="4" y="5.500" width="16" height="14.500" rx="2"/><path d="M4 10h16M8.500 3.500v4M15.500 3.500v4M8.500 14h.01M12 14h.01M15.500 14h.01" />',
    whole: true, say: (n) => (n ? `玩过 ${n} 种日子` : '七日滩上每天不一样'),
    note: () => { const d = game.play.week.today; return `今天是${d.name}，${d.when}。每七天轮一遍，想过哪一天，也可以直接选。`; },
    stamps: () => { const now = game.play.week.today; return WEEK.map((d): Stamp => ({
      id: `week-${d.id}`, name: d.name, open: true, now: d.id === now.id, got: SEEN[d.id].some((k) => store.get(k) > 0), value: d.id === now.id ? '就是今天' : d.when, text: d.blurb, at: { x: SEVEN.x, z: SEVEN.z },
      icon: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M17 3h14v5H17z" fill="#8a5a34"/><rect x="8" y="7" width="32" height="38" rx="4" fill="#f7e8c8" stroke="${d.color}" stroke-width="2.4"/><circle cx="24" cy="26" r="13" fill="${d.color}"/><text x="24" y="32.500" font-size="18" font-weight="700" text-anchor="middle" fill="#fff3d8" font-family="AtlasKai, Kaiti SC, KaiTi, serif">${d.mark}</text></svg>`,
      act: d.id === now.id ? undefined : { text: '今天就过这个', do: () => game.play.week.choose(d.id) },
    })); },
  });

  journal.add({
    id: 'people', title: '认识的人', icon: '<circle cx="9" cy="8.3" r="3.2"/><path d="M3.3 19.5c.5-3.7 2.8-5.6 5.7-5.6s5.2 1.9 5.7 5.6M15.5 5.4a3.2 3.2 0 0 1 0 5.8M17.3 14.3c2 .7 3.2 2.4 3.5 5.2"/>',
    say: (n) => (n ? `聊过天的有 ${n} 位` : '岛上的人都很好聊'),
    stamps: () => CAST.map((p): Stamp => { const n = game.talk.met(p.id), at = game.npcs.byId(p.id)?.pos; return { id: p.id, name: p.name, got: n > 0, art: `who-${p.id}`, value: p.role, text: n > 1 ? `一共聊过 ${n} 次。` : '聊过一次。', hint: '碰见了就停下来说说话。', at: at && { x: at.x, z: at.z } }; }),
  });

  journal.add({
    id: 'home', title: '自己的家', icon: '<path d="M3.500 11.400 12 4l8.500 7.400"/><path d="M5.800 10v9.800h12.400V10"/><path d="M12 17.400c-2-1.400-3.100-2.500-3.100-3.800a1.600 1.600 0 0 1 3.100-.700 1.600 1.600 0 0 1 3.100.700c0 1.300-1.100 2.400-3.100 3.800z"/>',
    say: () => { const n = game.home.guests().length; return n ? `来做过客的有 ${n} 位` : game.home.nights ? '请大家来坐坐吧' : '盖一间房子，请大家来坐坐'; },
    stamps: () => { const seen = game.home.guests(); return CAST.filter((p) => VISIT[p.id]).map((p): Stamp => { const g = seen.find((q) => q.id === p.id); return { id: `guest-${p.id}`, name: p.name, got: !!g, art: `who-${p.id}`, value: g && g.n > 1 ? `来过 ${g.n} 次` : '来做过客', text: '来你家坐过的客人。', hint: '聊天的时候说一声「来我家坐坐吧」，然后回家等着。' }; }); },
    marks: () => {
      const n = game.home.nights, h = game.home.hung;
      return [
        { id: 'nights', name: '在自己家里过夜', value: `${n} 晚`, got: n > 0, none: '在自己盖的房子里放一张床，睡一晚' },
        { id: 'hung', name: '挂在墙上的照片', value: `${h} 张`, got: h > 0, none: '在「挂墙」里选一个相框，把照片放进去' },
      ];
    },
  });

  journal.add({
    id: 'tales', title: '居民的心愿', icon: '<path d="M12 20.3S4 15.400 4 9.700A4.300 4.300 0 0 1 12 7.500a4.300 4.300 0 0 1 8 2.200c0 5.700-8 10.600-8 10.600z"/>',
    say: (n) => (n ? `记下了 ${n} 件` : '聊熟了，他们会说起心里的事'),
    blank: '岛上的人心里都有点事。跟他们多聊几次，也许会听见。',
    notes: () => game.stories.notes().map((o) => ({ id: o.id, name: o.title, art: `who-${o.who}`, text: o.aside ? `${o.text}先放一放，想起来了再去找他们。` : o.text, over: o.over, aside: o.aside, at: o.at })),
  });

  journal.add({
    id: 'animals', title: '遇见的动物', icon: '<ellipse cx="12" cy="15.5" rx="4.3" ry="3.7"/><circle cx="6" cy="10.8" r="1.7"/><circle cx="9.7" cy="7" r="1.7"/><circle cx="14.3" cy="7" r="1.7"/><circle cx="18" cy="10.8" r="1.7"/>',
    say: (n) => (n ? `遇见过 ${n} 种` : '走近一点，慢一点'),
    stamps: () => [...Object.entries(ANIMALS).map(([id, k]) => [id, k.name] as const), ...Object.entries(PARROTS)].map(([id, name]): Stamp => ({
      id, name, got: game.fauna.knows(id), art: `animal-${id}`, hint: '走近一点，慢一点，别吓着它。', text: id === 'dog' || id === 'cat' || id === 'macaw' ? '一直跟着你的小伙伴。' : ANIMALS[id]?.pet ? '蹲下来可以摸摸它。' : '岛上的老住户。',
    })),
  });

  journal.add({
    id: 'tide', title: '潮池里的住客', icon: '<path d="M12 4l2 5.2 5.5.3-4.300 3.500 1.500 5.400L12 15.300l-4.700 3.100 1.500-5.400L4.500 9.500l5.500-.300z"/><path d="M3 21c1.500-1.200 3-1.200 4.500 0s3 1.200 4.500 0 3-1.200 4.500 0 3 1.200 4.500 0"/>',
    say: (n) => (n ? `认识了 ${n} 种` : '风之崖脚下，石柱中间的浅水里'),
    stamps: () => TIDE_LIFE.map((l): Stamp => { const n = store.get(`tide.${l.id}`); return { id: `tide-${l.id}`, name: l.name, got: n > 0, art: `tide-${l.id}`, value: n > 1 ? `摸过 ${n} 次` : '', text: `${l.learn}。`, hint: '到石柱海岸的潮池边蹲下来找找。' }; }),
  });

  journal.add({
    id: 'fish', title: '钓到的鱼', icon: '<path d="M3.5 12c2.8-4 6.2-5.6 9.6-5.6 3 0 5 2.2 6 4.2l2.4-2.3v7.4l-2.4-2.3c-1 2-3 4.2-6 4.2-3.4 0-6.8-1.6-9.6-5.6z"/><path d="M8 11.2h.01" stroke-width="2.6"/>',
    say: (n) => (n ? `钓到过 ${n} 种` : '有水的地方就能下竿'),
    stamps: () => (Object.keys(FISH) as (keyof typeof FISH)[]).flatMap((w) => FISH[w].map((f): Stamp => {
      const n = store.get(`fish.n.${f.id}`), best = store.get(`fish.best.${f.id}`);
      return { id: f.id, name: f.name, got: n > 0 || best > 0, art: `fish-${f.id}`, value: best ? `最大的一条 ${Math.round(best)} 厘米` : '', text: `${WATERS[w]}钓到过 ${n} 条。`, hint: WHERE[w] };
    })),
  });

  journal.add({
    id: 'sea', title: '海里和沙里', icon: '<path d="M4 15.5C4 9 7.6 4.8 12 4.8S20 9 20 15.5c-2.4 2.6-5.2 3.7-8 3.7s-5.6-1.1-8-3.7z"/><path d="M12 19V5M7.2 17.3 9.7 5.4M16.8 17.3 14.3 5.4"/>',
    say: (n) => (n ? `发现了 ${n} 样` : '潜下去看看，沙里也埋着东西'),
    stamps: () => {
      const sea = game.sea.dive.save;
      return [
        ...DEEP.map(([id, name, art, text]): Stamp => ({ id, name, got: sea.found.includes(id), art: art || undefined, icon: id === 'seaPearl' ? ITEMS.seaPearl.icon ? `<svg viewBox="0 0 48 48" aria-hidden="true">${ITEMS.seaPearl.icon}</svg>` : '' : site('water'), text, hint: '在水下。带够一口气，慢慢找。' })),
        ...FINDS.map((f): Stamp => { const n = store.get(`dig.${f.id}`); return { id: `dig-${f.id}`, name: f.name.replace(/^一[只袋]/, ''), got: n > 0, art: `dig-${f.id}`, value: n > 1 ? `挖到过 ${n} 次` : '', text: '从沙子里挖出来的。', hint: '埋在沙滩里，挖一挖试试。' }; }),
      ];
    },
    marks: () => {
      const s = game.sea.dive.save;
      return [
        { id: 'pearls', name: '捡到的珍珠', value: `${s.pearls} 颗`, got: s.pearls > 0 }, { id: 'shells', name: '捡到的贝壳', value: `${s.shells} 个`, got: s.shells > 0 },
        { id: 'deep', name: '潜得最深', value: `${Math.round(s.deepest)} 米`, got: s.deepest > 1 },
      ];
    },
  });

  journal.add({
    id: 'chests', title: '打开的宝箱', icon: '<path d="M4 11V9.5A4.5 4.5 0 0 1 8.5 5h7A4.5 4.5 0 0 1 20 9.5V11M4 11h16v8H4zM10 11v3h4v-3"/>',
    say: (n) => (n ? `打开过 ${n} 个` : '岛上藏着不少'),
    stamps: () => game.chests.list.map((c): Stamp => {
      const best = c.def.loot.find(([id]) => ITEMS[id].kind !== 'coin') ?? c.def.loot[0], it = best && ITEMS[best[0]];
      return {
        id: c.def.id, name: c.def.place, got: c.opened, art: !it || it.icon ? 'chest' : item(best[0]), icon: it?.icon ? `<svg viewBox="0 0 48 48" aria-hidden="true">${it.icon}</svg>` : undefined,
        value: '', text: `里面有${c.def.loot.map(([id, n]) => `${ITEMS[id].name}${n > 1 ? ` × ${n}` : ''}`).join('、')}。`, hint: '藏在岛上的某个角落。', at: { x: c.x, z: c.z },
      };
    }),
  });

  /** what a number in the store of the playthings means; `rare` ones are only listed once they exist */
  const lines: [string, string, (v: number) => string, 'rare'?][] = [
    ['surf.best', '冲浪最高分', (v) => `${Math.round(v)} 分`], ['surf.waves', '冲过的浪', (v) => `${v} 道`], ['race.best', '帆船计时赛', time],
    ['ranch.best', '马术障碍赛', time], ['ranch.clear', '一根横木都没碰掉', times, 'rare'], ['ranch.brushed', '给小马刷毛', times], ['ranch.fed', '喂小马的胡萝卜', (v) => `${v} 根`],
    ...game.north.spots.lines.map((l): [string, string, (v: number) => string] => [`cliff.best.${l.id}`, `攀岩：${l.name}`, time]),
    ['foot.goals', '足球进球', (v) => `${v} 个`], ['foot.fastest', '最快的一脚', (v) => `每小时 ${Math.round(v)} 公里`], ['foot.pk.best', '点球连胜', (v) => `${v} 场`], ['foot.target.best', '限时打靶', (v) => `${v} 分`],
    ['beach.rally', '沙滩排球连颠', times], ['beach.bounce', '蹦床跳得最高', (v) => `${v.toFixed(1)} 米`], ['beach.slack', '走完扁带', time], ['beach.rings', '套圈', (v) => `${v} 分`], ['beach.castles', '堆好的沙堡', (v) => `${v} 座`],
    ['maze.best', '走出竹林迷宫', time], ['maze.pandas', '找到的石熊猫', (v) => `${[0, 1, 2].filter((k) => v & (1 << k)).length} / 3 只`], ['gomoku.win', '五子棋赢了', (v) => `${v} 盘`],
    ['pool.win', '台球赢了', (v) => `${v} 局`], ['foos.win', '桌上足球赢了', (v) => `${v} 局`], ['darts.win', '飞镖赢了', (v) => `${v} 局`],
    ['hits', '船炮打中靶子', times], ['waterSlide', '坐水滑道', times], ['blowhole', '被海水喷泉托起来', times], ['seafall.down', '走下海崖', times], ['seafall.up', '攀绳上崖顶', times], ['seafall.dance', '和鲣鸟跳完的舞', (v) => `${v} 支`], ['seafall.gifts', '舞伴送的小礼物', (v) => `${v} 件`, 'rare'], ['wishes', '在大榕树许愿', times], ['lotusLights', '放过的荷花灯', (v) => `${v} 盏`], ['fireworks', '点过的烟花', (v) => `${v} 支`],
    ['roast.done', '烤好的鱼', (v) => `${v} 条`, 'rare'], ['roast.perfect', '烤得刚刚好', (v) => `${v} 条`, 'rare'], ['fish.given', '送出去的鱼', (v) => `${v} 条`, 'rare'], ['trade.visits', '赶上商船', times, 'rare'],
  ];
  journal.add({
    id: 'best', title: '最好成绩', icon: '<path d="M7.5 4.5h9v5a4.5 4.5 0 0 1-9 0zM7.5 6H4.3c0 3 1.2 4.7 3.5 5M16.5 6h3.2c0 3-1.2 4.7-3.5 5M12 14v3.5M8.5 19.8h7"/>',
    say: (n) => (n ? `留下 ${n} 项成绩` : '玩过的都记在这里'),
    marks: () => lines.map(([k, name, show, rare]): (Mark & { rare?: boolean }) => { const v = store.get(k); return { id: k, name, value: show(v), got: v > 0, rare: !!rare, none: '还没玩过' }; }).filter((m) => m.got || !m.rare),
  });
}
