/**
 * What is said about the player's fish. Plain text without any game code, like cast.ts: tools/voices records it. The name and
 * size of a fish stand in （brackets）, shown but not spoken, except in lines written for one kind only.
 */

/** 阿贵 puts it on his grill: a line for every kind (ids from play/fishes.ts), in two parts, before and after the fire. */
export const GRILL: Record<string, string> = {
  croaker: '[点]小黄鱼好啊，刺软肉嫩，烤到尾巴翘起来就成。|[笑]你看，翘了！拿好。',
  bream: '[笑]红鲷！这颜色，上炉子都舍不得。|[点]只放一撮盐，多了就是欺负它。好了，趁热。',
  mackerel: '[想]鲭鱼油多，火得压着点，不然能窜到棚顶上去。|[笑]听这滋啦声！来，外焦里嫩。',
  grouper: '[指]哟，石斑！我师父见了准说要清蒸。|[摇]别听他的，烤的才香。给，尝尝就知道了。',
  barracuda: '[想]梭鱼牙尖嘴利的，火上一躺也就老实了。|[点]肉紧实，得多烤一会儿。行了，慢慢啃。',
  tuna: '[谢]金枪鱼？！你一个人拽上来的？|[点]这么大的，外头烤一圈，里头留点粉。拿稳，沉着呢！',
  clown: '[想]小丑鱼啊……还没我的签子长。|[摊]烤好了，一口的事。下回碰见它，放它回家吧。',
  tang: '[指]蓝得跟你画的似的。上了火，蓝色可就没了。|[点]味道倒是清清爽爽。来，拿着。',
  butterfly: '[想]蝴蝶鱼薄得像张纸，数三下就得翻。|[笑]一，二，三，好！脆得能当饼干吃。',
  parrot: '[笑]鹦嘴鱼，天天啃珊瑚，牙口比我都好。|[点]皮厚，烤起来不怕破。好了，剥开皮吃。',
  needle: '[指]颌针鱼！你等着看，它骨头是绿的。|[笑]没骗你吧？放心，能吃，香着呢。',
  minnow: '[笑]溪鱼小归小，烤酥了连骨头都不用吐。|[点]撒点辣椒面，下酒一绝。给你。',
  tilapia: '[点]罗非鱼老实，怎么烤都不出错。|[笑]我当学徒那会儿，头一条烤的就是它。来，趁热。',
  carp: '[想]鲤鱼有点土味，得多抹两片柠檬。|[指]这话你可别告诉我师父，他听了要跳脚。给，好了。',
  eel: '[谢]花鳗！滑溜溜的，差点没按住。|[笑]刷三遍酱，烤三遍火。你闻闻，隔壁大鹏都探头了。',
  koi: '[摊]金色锦鲤你也舍得？人家是拿来许愿的。|[笑]行吧，烤好了，先许个愿再下嘴。',
};
/** Someone asks him with nothing raw in the basket. */
export const GRILL_NONE = '[摊]生鱼呢？钓一条来，我给你烤，不收东西。';

/** Those who care for one fish above all others, and what they say when it is brought to them raw or roasted. */
export const FAVOURITES: Record<string, { fish: string[]; lines: Record<string, string>; roasted: string }> = {
  chenbo: {
    fish: ['eel', 'croaker'],
    lines: {
      eel: '[谢]花鳗……溪里的老家伙，躲了我好些年。|[心]让你给碰上了。今晚炖汤，你可得来喝一碗。',
      croaker: '[笑]小黄鱼。我阿妈以前拿它煎了下粥。|[心]好些年没人给我送这个了。坐，陪我待会儿。',
    },
    roasted: '[心]是我爱吃的那种，还烤好了，连刺都省得我挑。|[笑]你这孩子，有心。',
  },
  dapeng: {
    fish: ['grouper', 'tuna'],
    lines: {
      grouper: '[点]石斑。眼睛亮，鳃也红。|[笑]好鱼。你这手艺，够格来我摊上站一天了。',
      tuna: '[谢]金……金枪鱼？你钓的？真的？|[笑]我在这儿摆了十年摊，头一回有人给我送这个。我得抱着它拍张照。',
    },
    roasted: '[点]我最爱吃的就是这个。|[笑]嗯，火候不输阿贵。这话你去告诉他。',
  },
  fushu: {
    fish: ['bream', 'carp'],
    lines: {
      bream: '[笑]红鲷！你看这身红，多精神！|[点]放着，晚上我拿它给客人露一手，就说是你钓的！',
      carp: '[心]鲤鱼！这岛上的人都嫌它有土味，那是不会做！|[点]糖醋一浇，谁吃谁知道。谢了啊！',
    },
    roasted: '[想]嗯，我挑的就是这种鱼，你还给烤好了。|[笑]火候差一点点，心意是满分！',
  },
};

/** What anybody says to a fish; recorded in everybody's voice, like common.ts. */
export const FISH_GIFT = {
  raw: ['[谢]给我的鱼？还活蹦乱跳的，太好了！', '[笑]哎呀，今晚有鱼吃啦！谢谢你。', '[心]自己钓的还舍得送人，你可真好。'],
  big: ['[谢]这么大一条！|[笑]我得喊邻居一块儿来吃。'],
  roasted: ['[笑]好香啊！我不客气啦。', '[谢]烤得真好，外皮都是脆的。'],
  burnt: ['[想]嗯……这个颜色，挺特别的。|[笑]没事，刮一刮，里头还是香的。'],
} as const;
