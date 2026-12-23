/**
 * The week of the island and its festivals: which day it is, what it is called and what there is to do. Plain data and
 * arithmetic without any game code, so that the journal, the board on 七日滩 and the residents all say the same.
 */
export type WeekDay = 'fair' | 'kites' | 'boats' | 'fire' | 'shadow' | 'table' | 'lanterns';
export type DayKind = WeekDay;

export interface DayInfo {
  id: DayKind;
  /** the character on its tablet */
  mark: string;
  name: string;
  /** when to be there, in words, and the hours between which residents come */
  when: string; from: number; to: number;
  /** what there is to do, for the board and the journal */
  blurb: string;
  /** what the board says in a few words */
  short: string;
  color: string;
}

/** The seven days, in their order. The first one is the day a new player arrives on: something to do at any hour. */
export const WEEK: readonly DayInfo[] = [
  { id: 'fair', mark: '集', name: '赶集日', when: '上午到傍晚', from: 9, to: 19.2, color: '#c8402f', short: '画糖画，买风车，吃糖葫芦', blurb: '七日滩上摆出四个小摊：自己动手画一支糖画，挑一只风车跑起来看它转，再吃一串糖葫芦。' },
  { id: 'kites', mark: '鸢', name: '风筝日', when: '上午到傍晚', from: 9, to: 18.6, color: '#2f8f9b', short: '锦鲤、蝴蝶、章鱼和大龙', blurb: '大家把大风筝都带来了。挑一只锦鲤、蝴蝶、章鱼或长长的龙，迎着海风放上天。' },
  { id: 'boats', mark: '帆', name: '小帆船日', when: '上午到傍晚', from: 9, to: 18.6, color: '#3f6fa8', short: '放一只小帆船下水比赛', blurb: '岸边浅水里比赛小帆船：挑一只放下水，跟在后面用蒲扇给它扇风，看谁先穿过格子旗。' },
  { id: 'fire', mark: '火', name: '篝火夜', when: '晚上七点起', from: 18.6, to: 20.75, color: '#d9662b', short: '点起篝火，手拉手跳舞', blurb: '天黑后点起大篝火，手拉手围成一圈跳舞，再往火里撒一把香草，看火焰变颜色。' },
  { id: 'shadow', mark: '影', name: '皮影夜', when: '晚上七点起', from: 18.6, to: 20.75, color: '#7a4fa0', short: '看皮影戏，也能自己上手演', blurb: '小戏台亮起灯，演渔夫和大鱼的故事。坐下来看，或者到幕布后面自己操纵皮影。' },
  { id: 'table', mark: '宴', name: '长桌宴', when: '傍晚六点起', from: 17.6, to: 20.75, color: '#3f7d4a', short: '一张长桌，坐下一起吃', blurb: '沙滩上摆开一张长桌，烤鱼、螃蟹、菠萝饭摆得满满的。找个位子坐下，夹菜，举杯。' },
  { id: 'lanterns', mark: '灯', name: '放灯夜', when: '晚上七点起', from: 18.6, to: 20.75, color: '#c98a1f', short: '写下心愿，放一盏孔明灯', blurb: '在灯上写下一句话，点着灯芯，双手托起来松开，看它跟大家的灯一起飘过海湾。' },
];

/** the night belongs to the day before: a day on 七日滩 lasts from five to five */
export const TURN = 5;
export const INFO = new Map<DayKind, DayInfo>(WEEK.map((d) => [d.id, d]));

/** `day`: the island's own count of days (Weather.day), `hour` 0 to 24. */
export const rhythmDay = (day: number, hour: number): number => (hour < TURN ? day - 1 : day);
export const weekIndex = (rhythm: number): number => (((rhythm - 1) % 7) + 7) % 7;
/** what the calendar says by itself */
export const kindOf = (rhythm: number): DayKind => WEEK[weekIndex(rhythm)].id;
