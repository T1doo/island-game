/**
 * Lines that anybody on the island may say. Every one of them is recorded in everybody's voice (tools/voices), so whatever
 * changes from time to time (a name, a direction, a dish) stands in （brackets）: that part is shown but not spoken.
 * Plain text without any game code, like cast.ts.
 */
export const COMMON = {
  thanks: ['[笑]客气什么！', '[谢]不谢不谢，应该的。', '[点]小事儿，别放心上。'],
  weather: ['[指]你看这天，云走得慢，准是个好天。', '[点]岛上啊，十天有九天是晴的。', '[想]海风稳稳的，下不了雨，放心去玩。'],
  praise: ['[笑]哎呀，说得我都不好意思了。', '[心]你嘴可真甜。', '[笑]哪里哪里，你也不赖！'],
  real: ['[笑]我呀，是住在这个游戏里的人。|不过陪你说说话，还是可以的。'],
  hours: ['[想]看这日头，是半夜了吧。', '[想]看这日头，是早上呢。', '[想]看这日头，该是中午了。', '[想]看这日头，是下午了。', '[想]看这日头，是晚上了。'],
  places: ['[想]好去处可不少，你想去哪儿？', '[指]这附近能逛的地方多着呢，挑一个？'],
  way: ['[指]喏，往那边走。'],
  worth: ['[点]那儿值得去看看。'],
  arrived: ['[笑]你已经到啦，就是这儿。'],
  marked: ['[点]标好了，跟着小地图上的箭头走就行。'],
  me: ['[笑]我不就在你眼前嘛！'],
  beside: ['[指]就在旁边呀，你看。'],
  there: ['[指]这会儿在那边呢。'],
  asleep: ['[想]这会儿应该回去歇着了。|明天天亮再去找吧。'],
  gift: ['[谢]给我的？太谢谢你了！|[笑]一看就很新鲜。', '[心]哎呀，还惦记着我呢！我最喜欢这个了。', '[谢]正好有点饿了，谢谢你！'],
  // what they call to a player who does something in front of them (see react.ts)
  bravo: ['好厉害！', '漂亮！再来一个！', '哇，这也行！'],
  worry: ['哎，没事吧？', '别难过呀，吃点甜的就好了。'],
} as const;

/** Who they are, when asked. */
export const intro = (p: { name: string; role: string }): string => `[点]我是${p.name}，${p.role}。`;

/** What the staff of a restaurant call out: `%` is the dish, and each one is recorded with every dish they may be asked for. */
export const ORDERS: Record<string, { kind: 'food' | 'drink'; lines: readonly string[] }> = {
  cook: { kind: 'food', lines: ['好嘞，%一份！', '%，马上下锅！'] },
  baker: { kind: 'food', lines: ['%，刚出炉的！', '%一份，马上装盘。'] },
  bartender: { kind: 'drink', lines: ['%，这就来。', '一杯%，稍等。'] },
  barista: { kind: 'drink', lines: ['一杯%，稍等。', '%，这就做！'] },
};
export const SERVED: Record<string, readonly string[]> = {
  cafe: ['您点的来啦，请慢用！', '久等了，小心烫！', '齐啦，趁热喝！'],
  other: ['菜齐啦，请慢用！', '久等了，趁热吃！', '您的菜来了，小心烫！'],
};
