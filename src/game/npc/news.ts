/**
 * What somebody says once, at the next talk, after something has happened to the player (see Talk.greeting).
 * `after` is a name in the play store that has to be 1 or more. `|` parts pages, one [mark] in front;
 * changing one means recording it again (tools/voices).
 */
export interface News { who: string; after: string; line: string }

export const NEWS: News[] = [
  { who: 'yuer', after: 'hat.walks', line: '[笑]你也看见了对不对？草帽自己会走路！|[摇]大人们还说是风吹的，我就知道不是！' },
  { who: 'daliu', after: 'hat.walks', line: '[想]那天我在塔上，看见你跟着一顶草帽走了老远。|[笑]放心，我谁也没告诉。' },
  { who: 'tang', after: 'tune.back', line: '[心]阿音昨晚弹了一首新的，说是从钢琴那边听来的。|[想]……是你吧？' },
  { who: 'ayin', after: 'tune.back', line: '[笑]你那段曲子，我夜里哼了好久。|[点]第二段，等你来写。' },
  { who: 'miduo', after: 'portrait.hung', line: '[笑]有你的那一张，苏茉要走了。|[点]挂在她的咖啡馆里，光很好。' },
  { who: 'sumo', after: 'portrait.hung', line: '[点]墙上那幅画，每天都有客人问，那个小小的人是谁。|[笑]我说，是熟客。' },
  { who: 'xiaoman', after: 'portrait.hung', line: '[笑]那张新画，我一眼就认出来了！|[指]站在水边的那个，是你！' },
  { who: 'shitou', after: 'cave.answered', line: '[想]那天我在洞口歇脚，听见里头有拍子，一问一答。|[笑]我喊了它好几年，它可从没这么理过我。' },
];
