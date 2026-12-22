/** What the islanders have written into the guest book on the summit. `ink`: colour of the pen; `art`: the little drawing beside it. */
export interface Note { by: string; when: string; text: string; ink?: string; art?: Art; /** only written once this is known (see npc/facts.ts) */ once?: string }
export type Art = 'sun' | 'wave' | 'bird' | 'flower' | 'shell' | 'boat' | 'fish' | 'cloud' | 'star' | 'note';

const BLUE = '#2b4d7c', BLACK = '#33343d', GREEN = '#2f6148', RED = '#9c3b30', PENCIL = '#6a665f', VIOLET = '#5d4680';

export const NOTES: Note[] = [
  { by: '石头', when: '开春第一天', text: '木板是我一块一块背上来的，一共二百一十六块。谁要是数出来不一样，下山告诉我，我请喝椰子。', ink: BLACK },
  { by: '老钟', when: '二月 清早', text: '在底下敲了四十年钟，头一回站在上面听。原来钟声走到这儿，要三口气的工夫。', ink: BLUE, art: 'cloud' },
  { by: '豆豆', when: '星期天', text: '我自己爬上来的！！没有让奶奶背！！（最后一段背了一点点）', ink: RED, art: 'sun' },
  { by: '海婶', when: '同一天', text: '他说的一点点，是整条天梯。带了三个芒果，吃完把核带下山了，大家也别乱丢啊。', ink: BLUE },
  { by: '林奶奶', when: '三月 微风', text: '石缝里那丛蓝色的小花叫海石竹，别踩它。它比我们谁都来得早。', ink: GREEN, art: 'flower' },
  { by: '阿浪', when: '涨潮前', text: '从这里看，长浪滩的浪是一排一排梳过来的。数到第七排最大，信我。', ink: BLUE, art: 'wave' },
  { by: '米朵', when: '傍晚五点四十', text: '今天的晚霞用掉我一整管橘色。不够。明天多带一管，再加一点玫瑰红。', ink: VIOLET, art: 'sun' },
  { by: '陈伯', when: '北风天', text: '年轻时在海上望这座山，望了三十年。今天在山上望海，才晓得船那么小。', ink: BLACK, art: 'boat' },
  { by: '小鱼儿', when: '放假了', text: '我看见鲸鱼了！大人都说是礁石，可是礁石不会喷水呀。', ink: RED, art: 'fish' },
  { by: '大刘', when: '巡完滩', text: '提醒：看日落很好，下山记得等路灯亮。腿软的坐凉棚里歇够了再走。', ink: BLACK },
  { by: '阿音', when: '月亮很圆', text: '把琴背上来弹了一首。没有听众，经幡一直在鼓掌。', ink: VIOLET, art: 'note' },
  { by: '老乔', when: '热气球歇班', text: '我从空中路过这里几百回，每回都朝亭子挥手。今天自己坐在亭子里，等我自己路过。', ink: BLUE, art: 'cloud' },
  { by: '小林', when: '第三次上来', text: '为了等一张日出，凌晨三点出发。云太厚，什么也没拍到。可是云海从脚底下流过去的时候，我忘了按快门。', ink: PENCIL },
  { by: '小雅', when: '来海岛第五天', text: '本来想在这里大喊一声，把工作的事都喊掉。站了一会儿，发现已经想不起来要喊什么了。', ink: BLUE, art: 'bird' },
  { by: '阿贵', when: '收摊以后', text: '带了一条烤鱼上来当晚饭，被海鸥叼走一半。算是给它的过路费。', ink: BLACK, art: 'fish' },
  { by: '小棠', when: '大晴天', text: '试验结果：椰风冰饮背到山顶，冰还剩三分之一。结论：要爬快一点！', ink: GREEN },
  { by: '福叔', when: '餐厅休息日', text: '山上的风是咸的，带一点松脂香。回去试一道菜，就叫「二百零一米」。', ink: BLACK },
  { by: '守灯人', when: '搬上来的第三晚', text: '楼上风大，正好睡。我那座灯塔从这儿看，只有火柴头那么大，可是看得真真的。铜灯也背上来了。那边要是拉三声长的，我一定看见。', ink: BLUE, art: 'star' },
  { by: '石头', when: '起雾的清早', text: '太阳在背后，云海在脚下。栏杆外面的云上站着一个人，头上戴着光圈。我挥手，他也挥手。下山没跟人说，说了也没人信。', ink: BLACK },
  { by: '阿岚', when: '下雨转晴', text: '彩虹的一头落在灯塔上，另一头落在我们餐厅的屋顶。记下来，免得以后有人不信。', ink: VIOLET, art: 'star' },
  { by: '小鱼儿', when: '今天！！', text: '有人和我一起看见了！不是礁石！！它的尾巴比我们家的门还大！', ink: RED, art: 'fish', once: 'whaleTold' },
  { by: '大刘', when: '补一句', text: '更正：那不是礁石。望远镜已经擦了三遍，傍晚要看海的可以来借。', ink: BLACK, once: 'whaleTold' },
];

/** The little drawings, as strokes in a 40 × 28 box. */
export const ARTS: Record<Art, string> = {
  sun: 'M13 18a7 7 0 0 1 14 0M4 18h32M20 4v4M8 8l3 3M32 8l-3 3M9 23h22M14 26h12',
  wave: 'M2 20c4 0 5-9 11-9 5 0 6 6 2 7M14 20c4 0 5-9 11-9 5 0 6 6 2 7M27 20c3 0 6-2 10-2M4 25h30',
  bird: 'M3 14c4-6 8-6 11 0 3-6 7-6 11 0M23 7c2.5-3.5 5-3.5 7 0 2-3.5 4.5-3.5 7 0M12 23c2-3 4-3 6 0 2-3 4-3 6 0',
  flower: 'M20 13a3 3 0 1 0 .1 0M20 10c-4-8 5-8 .5 0M23 12c8-4 8 5 0 1.5M22 16c5 7-3 9-2.5 1M17 15c-6 6-10-1-1-2M17 11c-7-4-1-10 2-1M20 19v8M20 25c3 0 5-1 6-3',
  shell: 'M20 25C8 23 6 12 11 7c4-4 14-4 18 0 5 5 3 16-9 18ZM20 25V5M20 25 12 7M20 25 28 7M16 25h8',
  boat: 'M5 19h29l-5 7H11ZM19 19V3M19 4l11 12H19M17 8 8 16h9M2 27c3-2 5-2 8 0M30 27c3-2 5-2 8 0',
  fish: 'M4 14c6-8 17-8 23 0-6 8-17 8-23 0ZM27 14l8-6v12ZM10 13h.1M16 9c2 3 2 7 0 10',
  cloud: 'M9 21a5 5 0 0 1 1-10 8 8 0 0 1 15-2 6 6 0 0 1 6 12ZM6 26h9M20 26h12',
  star: 'M4 24C8 6 32 6 36 24M9 24c4-12 18-12 22 0M14 24c3-6 9-6 12 0M33 4v5M30.5 6.5h5',
  note: 'M14 22a3.5 3 0 1 1-.1-1V7l13-3v14M27 19a3.5 3 0 1 1-.1-1M14 11l13-3',
};
