/**
 * What the residents do on 七日滩: every day of the week another few of them come (game/days has the place itself), some to
 * mind a stall, some to play, some to look on. In the evening whoever watches the fireworks of 月牙湾 that day stays with
 * those (bayNight.ts). Nobody has to be met on a certain day: the calendar in the journal brings any day back.
 * Plain data without any game code, like cast.ts, because the voices are recorded from it.
 */
import type { DayKind } from '../days/almanac';
import { GATHER, type Night } from './bayNight';
import type { Exchange } from './chatter';
import type { ActId, Stop } from './people';

interface Role { /** who does it, the first who is free */ who: string; at: string; do: ActId; from?: number; to?: number }
const r = (who: string, at: string, act: ActId, from?: number, to?: number): Role => ({ who, at: `seven:${at}`, do: act, from, to });

const HOURS: Record<DayKind, [number, number]> = { fair: [9.1, 18.9], kites: [9.1, 18.4], boats: [9.1, 18.4], fire: [18.55, 20.6], shadow: [18.5, 20.65], table: [17.7, 20.6], lanterns: [18.5, 20.6] };
/** Everybody has one place in a list; a second one with the same name of a place is for days when the first cannot come. */
const ROLES: Record<DayKind, Role[]> = {
  fair: [r('chenbo', 'stall0', 'shop'), r('miduo', 'stall1', 'shop'), r('linnainai', 'stall2', 'shop'), r('shitou', 'stall3', 'shop'), r('doudou', 'buyer0', 'chat', 10, 16.8), r('yuer', 'buyer2', 'chat', 10, 16.8), r('xiaoya', 'buyer3', 'chat', 11, 17.6), r('xiaolin', 'middle', 'photo', 11, 17.6), r('ayin', 'music', 'strum', 13)],
  kites: [r('laoqiao', 'kiteStand', 'check'), r('xiaoya', 'stake1', 'gaze', 10), r('doudou', 'stake0', 'gaze', 9.6, 17), r('alang', 'stake2', 'look', 10), r('yuer', 'kiteLook0', 'dance', 9.6, 17), r('linnainai', 'kiteLook1', 'gaze', 13.5), r('miduo', 'kiteLook2', 'gaze', 12), r('xiaolin', 'kiteLook3', 'photo', 10)],
  boats: [r('chenbo', 'rack', 'behind'), r('doudou', 'shore0', 'dance', 9.6, 17), r('yuer', 'shore3', 'dance', 9.6, 17), r('alang', 'shore1', 'look', 10), r('xiaolin', 'shore2', 'photo', 11), r('linnainai', 'rack2', 'chat', 13.5)],
  fire: [r('laoqiao', 'drums', 'behind'), r('daliu', 'drums', 'behind'), r('tang', 'round0', 'dance'), r('alang', 'round1', 'dance'), r('xiaoya', 'round2', 'dance'), r('xiaolin', 'round3', 'dance'), r('miduo', 'round4', 'dance'), r('shitou', 'round5', 'dance'), r('dapeng', 'round6', 'stand'), r('doudou', 'round7', 'dance'), r('ayin', 'log0', 'strumSit'), r('linnainai', 'log2', 'chatSit'), r('chenbo', 'log3', 'sit'), r('haishen', 'log1', 'chatSit'), r('agui', 'log4', 'chatSit')],
  shadow: [r('laozhong', 'puppets', 'puppet'), r('laoqiao', 'stageDrum', 'drum'), r('shitou', 'stageDrum', 'drum'), r('doudou', 'row1', 'sit'), r('yuer', 'row2', 'chatSit'), r('linnainai', 'row4', 'sit'), r('chenbo', 'row7', 'sit'), r('haishen', 'row5', 'chatSit'), r('miduo', 'row8', 'sit'), r('xiaoya', 'row10', 'chatSit'), r('xiaolin', 'row11', 'chatSit'), r('agui', 'row9', 'sit'), r('tang', 'row6', 'chatSit')],
  table: [r('agui', 'table1', 'feast', 18), r('haishen', 'table2', 'feast', 18.1), r('doudou', 'table3', 'feast'), r('yuer', 'table12', 'feast'), r('linnainai', 'table11', 'feast'), r('chenbo', 'table10', 'feast'), r('dapeng', 'table6', 'feast'), r('tang', 'table15', 'feast', 18.5), r('xiaolin', 'table7', 'feast'), r('xiaoya', 'table16', 'feast'), r('laoqiao', 'table9', 'feast'), r('qiuyi', 'table0', 'feast', 18), r('shitou', 'table14', 'feast'), r('miduo', 'table17', 'feast'), r('alang', 'table8', 'feast'), r('daliu', 'table5', 'feast', 18.6)],
  lanterns: [r('linnainai', 'desk0', 'lanternDesk'), r('laozhong', 'desk1', 'lanternDesk'), r('doudou', 'lamp1', 'gaze'), r('yuer', 'lamp2', 'gaze'), r('xiaoya', 'lamp5', 'gaze'), r('xiaolin', 'lamp6', 'photo'), r('miduo', 'lamp0', 'gaze'), r('chenbo', 'lamp3', 'gaze'), r('haishen', 'lamp4', 'gaze'), r('tang', 'lamp7', 'gaze'), r('laoqiao', 'lamp3', 'gaze'), r('shitou', 'lamp0', 'gaze')],
};
/** the ways onto the sand here */
const WAYS: [number, number][] = [[92, 199], [116, 201], [66, 216]];

/** Who has which place on this day. */
export function weekParts(kind: DayKind, night: Night): Map<string, Role> {
  const out = new Map<string, Role>(), gone = new Set<string>(), [from, to] = HOURS[kind];
  for (const p of ROLES[kind]) {
    if (gone.has(p.at) || out.has(p.who) || ((p.to ?? to) > GATHER - 0.1 && night.who.has(p.who))) continue;
    out.set(p.who, { ...p, from: p.from ?? from, to: p.to ?? to }); gone.add(p.at);
  }
  return out;
}

/** Their ordinary day with the hours on 七日滩 put into it. */
export function weekDay(day: readonly Stop[], part: Role | undefined, rank: number): readonly Stop[] {
  if (!part) return day;
  const from = part.from! + rank * 0.05, to = part.to! + rank * 0.04, way = WAYS[rank % WAYS.length];
  const after = [...day].reverse().find((s) => s.h <= to + 0.4) ?? day[day.length - 1];
  return [...day.filter((s) => s.h < from), { h: from, at: part.at, do: part.do, ways: WAYS }, { h: to, at: way, yaw: Math.PI, do: 'stand' }, { ...after, h: to + 0.4, far: true }, ...day.filter((s) => s.h > to + 0.4)];
}

/** What they say to the player who comes by on such a day. */
export const WEEK_LINES: Record<DayKind, Record<string, string>> = {
  fair: {
    chenbo: '[笑]来，自己画！糖要趁热，手别抖。', miduo: '[心]风车我一只只上的色，挑只喜欢的。', linnainai: '[笑]孩子，来串糖葫芦，山楂是新串的。', shitou: '[点]面具随便试，老虎那个最像我。',
    doudou: '[跳]陈伯给我画了条大龙，我舍不得吃！', yuer: '[想]我想把糖画留到明天，可是它在变软……', xiaoya: '[耶]风车配我的裙子，好看吧？', xiaolin: '[笑]别动别动，糖画举高一点，咔嚓！', ayin: '[点]赶集就得有琴声，你说是不是？',
  },
  kites: {
    laoqiao: '[指]今天这风，稳当！挑只大的放。', xiaoya: '[指]看见没，最高的那只蝴蝶是我的！', doudou: '[跳]我的锦鲤快碰到云啦！', yuer: '[想]风筝在上面，能看见我们吗？', alang: '[点]看风筝跟看浪一样，得等那一口气。',
    linnainai: '[笑]线放长些，心也跟着宽了。', miduo: '[心]蓝天是最大的一张画布。', xiaolin: '[想]要是龙能从太阳前面飞过去就好了。',
  },
  boats: {
    chenbo: '[点]这些小船都是我削的，船头要轻。', doudou: '[跳]快扇风快扇风！红的那只是我的！', yuer: '[心]我的小船叫小月亮，你的叫什么？', alang: '[指]顺着水线走，别让它打横。', xiaolin: '[笑]小船逆着光，跟真的一样大。', linnainai: '[笑]不比输赢，看它们摇摇晃晃就高兴。',
  },
  fire: {
    laoqiao: '[点]鼓我来打，你们只管跳！', tang: '[跳]来来来，手给我，一起转圈！', alang: '[挥]就差你一个了，快进来！', xiaoya: '[笑]跟着旁边的人跳，跳错了也没关系。', xiaolin: '[笑]相机先放下，今晚我也要跳。', miduo: '[心]往火里撒把蓝铃花，你会喜欢的。',
    shitou: '[点]山上可没有这么大的火堆。', dapeng: '[想]嗯……我跳得慢，你别笑。', doudou: '[跳]我要跳到火都困了！', ayin: '[笑]这首曲子，专门给篝火写的。', linnainai: '[笑]年轻的时候，我能跳到天亮。', chenbo: '[点]坐近点，烤烤火，海风凉。', haishen: '[指]慢点跑，离火远一点！', agui: '[笑]这火，烤鱼可惜，看着正好。', daliu: '[点]火边我看着，你们放心跳。',
  },
  shadow: {
    laozhong: '[点]影子是老东西，手一动就活了。', laoqiao: '[点]鼓点一响，好戏就来了。', shitou: '[笑]我只会打鼓，唱可不行。', doudou: '[指]嘘，大鱼马上就要出来了！', yuer: '[心]渔夫把大鱼放走了，他真好。', linnainai: '[笑]这出戏我看过几十遍，还是爱看。', chenbo: '[想]那个老渔夫，怎么越看越像我？',
    haishen: '[笑]来，挤一挤，这儿还有位子。', miduo: '[心]光从背后来，颜色就醒了。', xiaoya: '[想]幕布后面真的只有一个人吗？', xiaolin: '[点]拍影子，得把呼吸放轻。', agui: '[笑]看完再走，后头还有一段呢。', tang: '[心]大鱼会发光，我也想养一条！',
  },
  table: {
    agui: '[笑]鱼刚出炉，趁热坐下吃！', haishen: '[挥]来来来，这儿给你留了位子！', doudou: '[想]螃蟹归我，青菜归你，行不行？', yuer: '[心]菠萝里面有饭！是真的饭！', linnainai: '[笑]慢慢吃，孩子，菜多着呢。', chenbo: '[点]一个人吃饭，哪有这么香。', dapeng: '[笑]鱼是我早上打的。多吃点。', tang: '[跳]饮料我包了，干杯干杯！',
    xiaolin: '[想]先拍照还是先吃？……先吃吧。', xiaoya: '[笑]我本来说只吃一碗的。', laoqiao: '[点]天上飞一天，就等这一顿。', qiuyi: '[笑]尝尝我的酸汤，加了青木瓜。', shitou: '[点]爬山的人，饭量都大。', miduo: '[心]这一桌的颜色，我要画下来。', alang: '[笑]冲完浪，能吃下一头牛。', daliu: '[点]吃饱了别马上下水啊。',
  },
  lanterns: {
    linnainai: '[笑]写一句心里的话，灯会替你带去。', laozhong: '[点]点灯要稳，松手要轻。', doudou: '[跳]我写了：明天也要玩！', yuer: '[想]灯飞到最后，是不是就变成星星？', xiaoya: '[心]今晚的海，像接住了一片星空。', xiaolin: '[想]我许的愿不能说，说了怕她听见。', miduo: '[心]暖的光，冷的海，刚刚好。', chenbo: '[指]看，那盏飞得最远，像回家的船。', haishen: '[笑]我每年就写两个字：平安。', tang: '[跳]我的灯上画了一杯西瓜汁！', laoqiao: '[点]风向不错，它们会一路往海上去。', shitou: '[指]在望海峰上看，灯是从脚下升起来的。',
  },
};

const e = (who: string, from: number, to: number, ...lines: string[]): Exchange => ({ who: who.split(' '), from, to, lines: lines.map((l) => ({ by: +l[0] - 1, text: l.slice(1) })) });
/** What they say to each other there. */
export const WEEK_TALK: Record<DayKind, Exchange[]> = {
  fair: [
    e('doudou chenbo', 10, 17, '1[想]陈伯，能画一条鲨鱼吗？', '2[笑]能，牙给你多画两颗。'), e('xiaoya xiaolin', 11, 17.6, '1[指]你戴那个狐狸的，我戴兔子的。', '2[想]狐狸和兔子……能合影吗？', '1[笑]今天能！'),
    e('yuer linnainai', 10, 17, '1[想]林奶奶，山楂为什么要穿糖衣呀？', '2[笑]因为它酸，想让你先尝到甜。'),
  ],
  kites: [
    e('doudou yuer', 9.7, 17, '1[指]我的比你的高！', '2[摇]你的是歪着高的。'), e('laoqiao linnainai', 13.6, 18.3, '1[指]线再放五尺，就进顺风层了。', '2[笑]听你的，你是天上来的人。'),
    e('xiaoya xiaolin', 10, 18, '1[想]要是人也能这样飞就好了。', '2[点]找老乔呀，他天天这样飞。'),
  ],
  boats: [
    e('doudou yuer', 9.7, 17, '1[跳]我的船赢了！', '2[想]那是因为你偷偷吹气了。', '1[笑]吹气也是风呀！'), e('chenbo linnainai', 13.6, 18.3, '2[心]这小船削得真细，费不少眼神吧？', '1[点]手记得路，眼睛歇着就行。'),
    e('alang xiaolin', 11, 18.3, '1[指]看那只黄的，吃到阵风了。', '2[点]等它过旗子，我就按快门。'),
  ],
  fire: [
    e('tang alang', 18.7, 20.6, '1[跳]左边左边！你又踩错拍子了！', '2[笑]浪可没有拍子，我习惯了。'), e('linnainai chenbo', 18.7, 20.6, '1[笑]年轻人转得我眼都花了。', '2[点]咱们看着，也暖和。'),
    e('xiaoya xiaolin', 18.7, 20.6, '1[心]你居然会跳舞！', '2[想]不会，是你拉着我，我才会的。'), e('miduo shitou', 18.7, 20.6, '1[想]这火是橙色的，边上却有一点蓝。', '2[点]嗯，山里的雪也是这样蓝。'),
  ],
  shadow: [
    e('doudou yuer', 18.6, 20.6, '1[想]要是我钓到大鱼，放不放呢？', '2[点]放。它家里有人等它。', '1[点]……那好吧，放。'), e('haishen linnainai', 18.6, 20.6, '1[笑]小时候看这个，我总往幕布后头钻。', '2[笑]我也是，被我爸拎出来好几回。'),
    e('xiaoya xiaolin', 18.6, 20.6, '1[想]没有颜色反而更好看，是为什么？', '2[点]因为剩下的，都是我们自己想的。'),
  ],
  table: [
    e('haishen agui', 18.2, 20.5, '1[点]阿贵，这鱼火候正好。', '2[笑]婶儿都说好，那就是真好！'), e('doudou yuer', 17.9, 20.5, '1[想]一只螃蟹有几条腿？', '2[笑]你吃剩几条，就是几条。'),
    e('chenbo dapeng', 17.9, 20.5, '1[笑]大鹏，今天话不少啊。', '2[想]……我就说了一句。'), e('xiaoya tang', 18.7, 20.5, '1[心]这杯叫什么呀？真好喝。', '2[跳]刚起的名字，叫晚霞！'),
  ],
  lanterns: [
    e('doudou yuer', 18.7, 20.5, '1[想]你写了什么？给我看看嘛。', '2[摇]看了就不灵了。', '1[想]那我的你也别看……我写的是冰棍。'), e('xiaoya xiaolin', 18.7, 20.5, '1[指]你的灯跟我的灯，靠在一起了。', '2[心]嗯，是我特意往那边松的手。'),
    e('linnainai laozhong', 18.7, 20.5, '1[笑]老钟，你写的什么？', '2[点]写了“准时”。', '1[笑]……真像你。'),
  ],
};
