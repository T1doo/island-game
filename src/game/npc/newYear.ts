/**
 * New Year's nights on the beach of 月牙湾 (31 December to 3 January): who comes, where they stand, and what they say.
 * Plain data without any game code, like cast.ts, because the voices are recorded from it. When it happens and what goes
 * up into the sky is in play/NewYear.ts.
 */
import type { Exchange } from './chatter';
import type { ActId, Stop } from './people';

/** from when to when they are on the beach: hours of the day, past midnight */
export const FROM = 20.2, TO = 1.6;

/** Where the raft with the countdown is moored: everybody looks at it. */
export const RAFT = { x: -2, z: 257 };

/** their place on the sand, and what they do there until midnight */
export const PLACES: Record<string, [x: number, z: number, before: ActId]> = {
  haishen: [9.2, 218.6, 'behind'], doudou: [10.6, 219.6, 'dance'], yuer: [11.7, 219.9, 'pose'], linnainai: [7.7, 218.2, 'host'],
  agui: [14.4, 217.6, 'chat'], dapeng: [15.8, 218.1, 'stand'], tang: [18.6, 217.9, 'dance'], ayin: [20.1, 217.2, 'strum'],
  chenbo: [5.2, 217.9, 'behind'], qiuyi: [3.8, 217.4, 'stand'], laoqiao: [12.9, 216.6, 'check'], alang: [22.2, 218.6, 'look'],
  miduo: [16.9, 219.6, 'behind'], daliu: [12.6, 220.9, 'look'], shitou: [23.6, 217.7, 'stand'], xiaolin: [8.3, 215.4, 'photo'], xiaoya: [9.9, 215.8, 'pose'],
};
/** too far to walk: they are there the next time somebody looks */
const FAR = new Set(['chenbo', 'qiuyi', 'alang', 'miduo', 'shitou', 'linnainai', 'laoqiao', 'xiaolin', 'xiaoya']);

/** A day whose evening is spent on the beach, made from their ordinary one. */
export function festiveDay(id: string, day: readonly Stop[]): Stop[] | null {
  if (id === 'laozhong') return [{ h: 0.2, at: 'pavilion:0', do: 'doze' }, ...day.filter((s) => s.h < 22 && s.h > 0.2), { h: 23.2, at: 'bell:rope', do: 'vigil' }, { h: 23.97, at: 'bell:rope', do: 'ring' }];
  const p = PLACES[id];
  if (!p) return null;
  const [x, z, before] = p, yaw = Math.atan2(RAFT.x - x, RAFT.z - z), far = FAR.has(id), home = day[day.length - 1];
  const there: Stop = { h: FROM, at: [x, z], yaw, do: before, far };
  // the last hour before midnight and the first after it everybody watches the sky; then home
  return [{ h: 0, at: [x, z], yaw, do: 'gaze' }, { ...home, h: TO, far: home.far ?? far }, ...day.filter((s) => s.h > TO && s.h < FROM), there, { h: 23.4, at: [x, z], yaw, do: 'gaze' }];
}

/** What they call out one after the other while the last ten seconds run down, by 大刘, and what everybody shouts then. */
export const COUNT = { who: 'daliu', lines: ['十！', '九！', '八！', '七！', '六！', '五！', '四！', '三！', '二！', '一！'] } as const;
export const HAPPY = '新年快乐！';
/** a minute or so before */
export const SOON: Record<string, string> = { daliu: '[挥]大家往海边站，快到点儿啦！', haishen: '[挥]豆豆，快过来，要开始了！', agui: '[指]看筏子，看筏子！' };

/** What they say to the player on these nights, before midnight and after it. */
export const WISHES: Record<string, { before: string; after: string }> = {
  haishen: { before: '[笑]来得正好！站婶儿旁边，这儿看得最清楚。', after: '[心]新年好！新的一年，果子管够！' },
  agui: { before: '[点]今晚炉子休息，我也休息，看烟花！', after: '[笑]新年快乐！明天来，头一条鱼算我的。' },
  tang: { before: '[心]我把愿望都想好了，一共十二个！', after: '[心]新年快乐！愿你天天都是全糖的！' },
  dapeng: { before: '[点]嗯，我也来看看。鱼都睡了。', after: '[笑]新年好。年年……有鱼。' },
  chenbo: { before: '[指]看了七十多回了，回回都好看。', after: '[点]又长一岁喽。小友，新年好。' },
  qiuyi: { before: '[笑]摊子早早收了，就等这一晚呢。', after: '[心]新年好呀，愿你出门都是顺风。' },
  doudou: { before: '[笑]我今天可以不睡觉！奶奶答应的！', after: '[心]新年快乐！我又长高了，刚刚长的！' },
  yuer: { before: '[想]烟花掉进海里，会不会变成珊瑚呀？', after: '[心]新年快乐！我给每颗烟花都起了名字！' },
  linnainai: { before: '[笑]孩子，夜里风凉，站近些暖和。', after: '[心]新年好，孩子。愿你心里常有花开。' },
  laoqiao: { before: '[指]今晚我不飞，把天让给烟花。', after: '[笑]新年快乐！改天带你去摘颗星星。' },
  alang: { before: '[点]等烟花和等浪一样，急不得。', after: '[笑]新年快乐，新的浪也要来了。' },
  miduo: { before: '[想]这么多颜色，我的颜料可不够用了。', after: '[心]新年快乐！今晚的天，我要画下来。' },
  daliu: { before: '[点]别往水里走啊，站沙子上看，安全。', after: '[笑]新年快乐！平平安安，比什么都强。' },
  ayin: { before: '[笑]我写了首新年的歌，还差最后一句。', after: '[心]新年快乐！最后一句，我刚刚想好了。' },
  shitou: { before: '[指]山上看也好，可还是人多的地方热闹。', after: '[笑]新年快乐！新的一年，一步一步往上走。' },
  xiaolin: { before: '[想]拍烟花要手稳，我已经练了一晚上了。', after: '[笑]新年快乐！刚才那张，拍到了！' },
  xiaoya: { before: '[心]第一次在海岛上跨年，像做梦一样。', after: '[心]新年快乐！许愿了没有？我许啦。' },
};

const e = (who: string, from: number, to: number, ...lines: string[]): Exchange => ({ who: who.split(' '), from, to, lines: lines.map((l) => ({ by: +l[0] - 1, text: l.slice(1) })) });
/** What they say to each other on the beach. */
export const FESTIVE: Exchange[] = [
  e('doudou haishen', 20, 23.8, '1[想]奶奶，为什么要倒着数呀？', '2[笑]正着数，就数不到头喽。', '1[点]那我从一百开始倒！'),
  e('yuer doudou', 20, 23.8, '1[心]烟花是从花里长出来的吗？', '2[摇]不对，是从火里长出来的！', '1那就叫火花嘛。', '2[想]……好像是哦。'),
  e('agui dapeng', 20, 23.8, '1新的一年，你有什么打算？', '2[想]钓到另外那只鞋。', '1[笑]有志气！'),
  e('tang ayin', 20, 23.8, '1[心]阿音，你许的什么愿？', '2[想]说出来……就不灵了吧？', '1[笑]那你唱出来嘛！'),
  e('chenbo qiuyi', 20, 23.8, '2[笑]陈伯，今天舍得不守着鱼竿啦？', '1[点]鱼也要过年嘛。'),
  e('laoqiao linnainai', 20, 23.8, '1[想]林老师，咱们一块儿看了多少回了？', '2[笑]你数云，我数花，谁记得呀。'),
  e('xiaolin xiaoya', 20, 23.8, '2[笑]别光顾着拍，用眼睛看呀。', '1[点]好，就拍最后一张。', '2你刚才也是这么说的。'),
  e('haishen doudou', 0, 1.6, '1[笑]豆豆，新年好，来，压岁果！', '2[谢]谢谢奶奶！……怎么是苹果呀？', '1平平安安嘛。'),
  e('agui dapeng', 0, 1.6, '1[心]新年快乐，老伙计！', '2[点]嗯。你也快乐。', '1[笑]就这么两句？', '2……很快乐。'),
  e('daliu shitou', 0, 1.6, '2[笑]大刘哥，数得真准！', '1[点]练了三天呢，做梦都在数。'),
];
