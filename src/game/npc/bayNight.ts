/**
 * An ordinary evening on the beach of 月牙湾: at nine the fireworks go up from the raft, and a few residents come to watch,
 * others every night, so that everybody keeps their usual evenings too. When rain is on its way there is no show and they
 * all stay where they are. On New Year's nights newYear.ts takes over.
 * Plain data without any game code, like cast.ts, because the voices are recorded from it. The show is in play/NightShow.ts.
 */
import type { Exchange } from './chatter';
import { PLACES, RAFT } from './newYear';
import type { Stop } from './people';

/** hours: the fireworks, the first who set out for the beach, and when they go home again */
export const SHOW = 21, GATHER = 19.6, HOME = 22.15;

/** who comes together; `lead` counts down aloud */
const GROUPS: { lead: string; who: string[] }[] = [
  { lead: 'daliu', who: ['haishen', 'doudou', 'yuer', 'xiaolin', 'xiaoya'] },
  { lead: 'laoqiao', who: ['linnainai', 'chenbo', 'qiuyi', 'doudou', 'shitou'] },
  { lead: 'xiaolin', who: ['xiaoya', 'haishen', 'yuer', 'dapeng', 'miduo'] },
  { lead: 'agui', who: ['tang', 'linnainai', 'doudou', 'yuer', 'dapeng'] },
  { lead: 'haishen', who: ['doudou', 'chenbo', 'qiuyi', 'laoqiao', 'alang'] },
];
/** The ways onto the beach: whoever lives too far away to walk all of it comes into sight here, and leaves by it. */
export const WAYS: [number, number][] = [[-34, 209], [3, 186], [52, 211]];

export interface Night { on: boolean; lead: string; who: ReadonlySet<string> }
/** `wet`: it is going to rain this evening. */
export function nightOf(day: number, wet: boolean): Night {
  const g = GROUPS[((day - 1) % GROUPS.length + GROUPS.length) % GROUPS.length];
  return { on: !wet, lead: g.lead, who: new Set(wet ? [] : [g.lead, ...g.who]) };
}

/** Their ordinary day with the evening on the beach put into it. */
export function bayDay(id: string, day: readonly Stop[], night: Night): readonly Stop[] {
  const p = PLACES[id];
  if (!p || !night.who.has(id)) return day;
  const [x, z, before] = p, yaw = Math.atan2(RAFT.x - x, RAFT.z - z), rank = [...night.who].indexOf(id), way = WAYS[rank % WAYS.length];
  const after = [...day].reverse().find((s) => s.h <= HOME + 0.7) ?? day[day.length - 1];
  return [
    ...day.filter((s) => s.h < GATHER),
    { h: GATHER + rank * 0.07, at: [x, z], yaw, do: before, ways: WAYS },
    { h: SHOW - 0.15, at: [x, z], yaw, do: 'gaze' },
    { h: HOME + rank * 0.06, at: way, yaw: yaw + Math.PI, do: 'stand' },
    { ...after, h: HOME + 0.7, far: true },
    ...day.filter((s) => s.h > HOME + 0.7),
  ];
}

/** a minute before, by whoever counts; and what everybody calls out when the first one goes up */
export const CALL = '[挥]快九点啦，都往海边站！', HOORAY = '放烟花喽！';
export const LEADS = GROUPS.map((g) => g.lead);

/** What they say to the player on the beach, before the fireworks and after them. */
export const TONIGHT: Record<string, { before: string; after: string }> = {
  haishen: { before: '[笑]吃饱了出来吹吹风，顺便看烟花。', after: '[点]看完啦，回去把明天的果子洗了。' },
  doudou: { before: '[笑]看完这个我就去睡，说好的！', after: '[想]我还不困……就再待一小会儿。' },
  yuer: { before: '[想]今天天上会画什么呢？我猜是小鱼。', after: '[心]今天那幅画，我记在心里了！' },
  linnainai: { before: '[笑]来，孩子，这边沙子软，站着不累。', after: '[点]热闹过后听听海，也很好。' },
  laoqiao: { before: '[指]风往海上吹，今晚的烟散得快。', after: '[点]放得漂亮。明早我接着飞。' },
  xiaolin: { before: '[想]今天我想试试慢一点的快门。', after: '[笑]拍糊了三张，糊得还挺好看。' },
  xiaoya: { before: '[心]每天晚上都有烟花，我都不想回家了。', after: '[笑]今天的比昨天的还好看，对吧？' },
  chenbo: { before: '[点]钓完鱼，看两眼烟花，一天就圆满了。', after: '[笑]响是响了点，鱼都习惯喽。' },
  qiuyi: { before: '[笑]收了摊就过来，一步都没歇。', after: '[心]看完心里亮堂，回去睡得香。' },
  dapeng: { before: '[点]嗯。看一会儿。', after: '[笑]……挺好。' },
  daliu: { before: '[点]别下水啊，站沙子上看，我盯着呢。', after: '[笑]好了，回去路上看着点脚下。' },
  miduo: { before: '[想]我在找一种只亮一秒钟的蓝。', after: '[心]找到了，趁没忘，回去就调。' },
  shitou: { before: '[指]从山上下来，正好赶上。', after: '[点]看完了，明早还得上山呢。' },
  agui: { before: '[笑]炉子先压着火，看完再回去烤。', after: '[点]走，回去吃串儿！' },
  tang: { before: '[心]今天的颜色，我猜有草莓味的！', after: '[笑]我数了，粉色的最多！' },
  alang: { before: '[点]今晚浪小，正好上岸看烟花。', after: '[笑]一波接一波，跟好浪一样。' },
};

const e = (who: string, from: number, to: number, ...lines: string[]): Exchange => ({ who: who.split(' '), from, to, lines: lines.map((l) => ({ by: +l[0] - 1, text: l.slice(1) })) });
/** What they say to each other while they wait, and afterwards. */
export const NIGHTLY: Exchange[] = [
  e('doudou yuer', 20, 21, '1[想]今天天上画的是乌龟，我猜的！', '2[摇]是月亮，昨天就没有月亮。', '1[笑]输的人明天挖沙坑！'),
  e('haishen doudou', 20, 21, '1[指]豆豆，别踩水，鞋又要湿了。', '2我没踩，是水来踩我的！'),
  e('xiaolin xiaoya', 20, 21, '2[想]今天你拍我，还是拍烟花？', '1[笑]都拍，你站中间一点。'),
  e('chenbo qiuyi', 20, 21, '2[笑]陈伯，您又占了最好的位子。', '1[点]来得早嘛，跟钓鱼一个道理。'),
  e('laoqiao linnainai', 20, 21, '2[想]你在天上，看过烟花没有？', '1[笑]看过一回。从上头看，像地上开了花。'),
  e('agui tang', 20, 21, '1[笑]小棠，你炉子关了没有？', '2[点]关啦！……我那是榨汁机，没有炉子。'),
  e('dapeng yuer', 20, 21, '2[想]大鹏叔，鱼看得见烟花吗？', '1[点]看得见。会以为天亮了。'),
  e('doudou haishen', 21.9, 22.2, '1[心]奶奶，明天还有吗？', '2[笑]有，天天有，下雨才歇一天。'),
  e('xiaolin xiaoya', 21.9, 22.2, '1[点]好了，今天的一百张拍完了。', '2[笑]明天还有一百张呢，走吧。'),
];
