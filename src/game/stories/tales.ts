/**
 * 居民的心愿: what six residents have on their minds, and everything that is said about it. Plain data without any game
 * code, like npc/cast.ts, because the voices are recorded from it (tools/voices/lines.ts): `|` parts pages, one [mark] in
 * front, at most 50 characters a page, whatever varies at run time in full-width brackets. What happens is in Stories.ts
 * and the files beside it.
 */
import { holds } from '../npc/facts';

export type TaleId = 'ring' | 'lagoon' | 'glow' | 'tunnel' | 'latte' | 'song';
export const TALES: TaleId[] = ['ring', 'lagoon', 'glow', 'tunnel', 'latte', 'song'];

export interface Tale {
  /** whose wish it is, and what the journal calls it */
  who: string; title: string;
  /** what the player notices, what they then hear, and the two ways to answer */
  ask: string; heart: string;
  yes: string; thanks: string;
  no: string; never: string;
  /** laid aside for now, by the player */
  later: string;
}

export const TALE: Record<TaleId, Tale> = {
  ring: {
    who: 'xiaolin', title: '小林的戒指',
    ask: '你好像有话想说？',
    heart: '[想]……被你看出来了。小雅没听见吧？|[想]我想求婚，戒指都带来了，就是不知道在哪儿开口。|[点]有三个地方，我偷偷看好了。你陪我去走走，帮我挑一个，行不行？',
    yes: '好，我陪你去看看。', thanks: '[耶]太好了！风之崖、望海峰，还有泻湖边，我在那边等你。|[笑]先去哪个都行。小雅要是问起来，就说……去拍风景。',
    no: '你自己拿主意更好。', never: '[笑]也对，那我再想想。|[挥]你就当没听见啊！',
    later: '[点]不急不急，戒指又不会跑。|[笑]等你有空，咱们再去看。',
  },
  lagoon: {
    who: 'miduo', title: '米朵的湖',
    ask: '今天画得不顺吗？',
    heart: '[想]画到四十几张，忽然画不下去了。|[摊]我天亮才来，天一黑就走，看见的总是同一种光。|[想]下雨的湖，夜里的湖，起雾的湖……我一次都没好好看过。|[点]你到处跑。要是碰见了，替我拍一张，好吗？',
    yes: '好，我替你去看。', thanks: '[谢]谢谢。三种就够了，三种不一样的光。|[笑]拍好了拿给我看。不急，湖又不会走。',
    no: '我不太会拍照。', never: '[笑]没关系。那我再等等光。',
    later: '[点]嗯。光会等你的。',
  },
  glow: {
    who: 'chenbo', title: '陈伯的海',
    ask: '您在等什么？',
    heart: '[想]等海亮。|十九岁那年，船走到半夜，整片海忽然亮了，蓝的。浪翻一下，亮一下。|[心]后来我又看了五十多年的海，再也没碰见过。|[摇]人老喽，眼睛不好使。要是哪天夜里它亮了，你来叫我一声。',
    yes: '海一亮，我就来叫您。', thanks: '[点]好。天黑以后，我就坐在桥头那张长椅上，不走远。|[想]这两天潮气重，月亮也瘦。说不定，就快了。',
    no: '这么久了，还在等？', never: '[笑]等惯了。跟钓鱼一样，不急。',
    later: '[点]不打紧。五十年都等了。',
  },
  tunnel: {
    who: 'doudou', title: '豆豆的隧道',
    ask: '隧道还差什么？',
    heart: '[想]差一张图！总工程师都得有图！|[指]奶奶讲过，岛上有一张超级老的隧道地图，画着怎么走到海那边！|[跳]你帮我找到它，好不好？找到了，隧道就通了！',
    yes: '好，包在我身上。', thanks: '[耶]太棒了，手下！我继续挖，你去找图！|[想]小鱼儿看的书多，你去问问她，她肯定知道！',
    no: '先歇会儿吧。', never: '[摊]好吧。总工程师批准你休息。',
    later: '[点]那我先挖着。你要快点来上班哦！',
  },
  latte: {
    who: 'azhe', title: '阿哲的天鹅',
    ask: '拉花还是不像？',
    heart: '[摊]看久了，怎么看都像，又怎么看都不像。|[想]苏茉姐只会笑，客人只会说好喝。|[点]你帮我喝三杯行不行？第一眼看着像什么，就说什么。不许客气！',
    yes: '行，先来第一杯。', thanks: '[耶]好！找张桌子坐下，点一杯拿铁，我这就开始！',
    no: '我怕说了你难过。', never: '[想]……那我再练练。等我有把握了，再叫你。',
    later: '[点]行，奶我先温着。',
  },
  song: {
    who: 'ayin', title: '阿音的歌',
    ask: '那首慢的歌，写完了吗？',
    heart: '[点]写完了。就是……还没给该听的人听过。|[想]在火边弹，大家都在。单独弹给她听，我又说不出口。|[想]你常去小棠的摊子，帮我把谱子带给她，好吗？就说，随便看看。',
    yes: '交给我吧。', thanks: '[谢]谢谢你。……别说是写给谁的。|[想]她要是问，你就说，是风捎过去的。',
    no: '你自己弹给她听更好。', never: '[想]你说得对。……等我再攒一点胆子。',
    later: '[点]好。歌写完了，就不怕等。',
  },
};

// ---------------------------------------------------------------- 小林
export type ViewId = 'cliffs' | 'summit' | 'lagoon';
/** The three places: what 小林 says there, and what the player asks him. */
export const VIEWS: Record<ViewId, { name: string; line: string }> = {
  cliffs: { name: '风之崖', line: '[指]你看这片海，太阳正好从那边落下去。|[摊]就是风大。我刚才练了一遍，自己都没听见自己说了什么。|[笑]不过……她头发被风吹起来的样子，一定很好看。' },
  summit: { name: '望海峰', line: '[指]整座岛都在脚底下，她一定会“哇”一声。|[摊]可我爬上来腿都软了，跪下去，怕是就站不起来了。|[笑]也好，省得她看见我发抖。' },
  lagoon: { name: '泻湖边', line: '[心]太阳下山的时候，整片水都是粉的，像有人把晚霞倒了进来。|[想]我刚才蹲下试了试，一只螃蟹从我脚边走过去。|[笑]它看了我一眼，好像在说，加油。' },
};
export const RING = {
  here: '这里怎么样？', more: '[点]这儿我记下了。走，咱们再看看别处。',
  pick: '三个地方都看过了吧？', which: '[想]都看过了，哪个都好，我更挑不出来了。|[点]听你的。你说，选哪儿？',
  chosen: '[点]好，就这儿。心里一下子踏实了。|[想]还有一件事……你能不能请小雅傍晚过去？我一开口，准露馅。',
  invite: '傍晚一起去看日落吗？', coming: '[笑]看日落？……是小林让你来的吧。|[想]他这两天，走路都在背台词。|[心]好，我去。你放心，我什么都不知道。',
  scene: [
    ['xiaoya', '哇……这里好美啊。'], ['xiaolin', '小雅，我……我有话想跟你说。'], ['xiaoya', '嗯，我听着呢。'], ['xiaolin', '我背了好多天，现在全忘了。'],
    ['xiaolin', '嫁给我，好不好？'], ['xiaoya', '好。我愿意。'], ['xiaoya', '第一天收拾行李的时候，我就愿意了。'], ['xiaolin', '啊？你早就看见啦？'],
  ] as [string, string][],
};

// ---------------------------------------------------------------- 米朵
/** The kinds of light on the lagoon. `day` is the one she has already. */
export type Light = 'dawn' | 'dusk' | 'night' | 'rain' | 'mist' | 'rainbow' | 'glow' | 'cloudy' | 'day';
export const LIGHTS: Record<Light, { name: string; line: string }> = {
  dawn: { name: '清晨', line: '[心]天刚亮的水……是还没睡醒的颜色。|[点]我每天都来晚了一步，原来差的就是这个。' },
  dusk: { name: '黄昏', line: '[心]橘色掉进水里，沉到底，就变成紫的了。|[想]我画过九次黄昏，九次都没有你这张胆子大。' },
  night: { name: '夜里', line: '[想]夜里的湖，原来不是黑的。|[心]是很深很深的蓝，里面还藏着一点光。' },
  rain: { name: '雨里', line: '[心]雨点落下去，湖面上全是小圆圈。|[笑]像好多人一起说话，谁也不吵着谁。' },
  mist: { name: '雾里', line: '[想]……对岸不见了。|[心]没有边的湖。我一直想画，又不知道怎么画“没有”。' },
  rainbow: { name: '彩虹下', line: '[跳]彩虹！它的脚踩在水里！|[想]七种颜色一起来，我的调色盘要不够用了。' },
  glow: { name: '发光的夜里', line: '[心]水自己亮起来了……|[想]这种蓝，颜料铺里可买不到。' },
  cloudy: { name: '阴天', line: '[点]阴天好。没有影子抢话，水自己慢慢说。' },
  day: { name: '大白天', line: '[笑]这一张是大白天。这种光，我每天都陪着它。|[点]不一样的，再碰碰运气吧。' },
};
export const LAGOON = {
  show: '给你看我拍的泻湖', again: '[想]这种光，你已经给我看过了。|[笑]不过，再看一遍也好。',
  full: '[心]三种光，都齐了。|[想]你等等我。今天晚上，我大概不睡了。',
  ready: '画好了吗？', done: '[谢]画好了。三种光，都在里面了。|[心]这一张我不留着。是你看见的，就该是你的。|[笑]挂在你家里吧。哪天想看湖了，抬头就是。',
};

// ---------------------------------------------------------------- 陈伯
export const GLOW = {
  call: '陈伯，海亮了！', up: '[想]……你说什么？|[点]扶我一把。我这腿，今天不许它疼。|[指]走，去桥头。这回，我要走到最前面去看。',
  see: '看看陈伯手里的灯', ask: '您是不是有话要说？', gift: '[点]伙计，来。这盏灯，跟了我五十多年，挂在桅杆上的。|[笑]夜里靠它找路。如今我不用找了，你拿着。|[点]天黑了点上，海上的人看见，就知道那儿有家。', take: '谢谢您，我会点亮它的。', thanks: '[笑]好，好。|[点]我再站一会儿。五十多年没见了，得多看两眼。',
  scene: [
    ['chenbo', '……是它。就是这个蓝。'], ['chenbo', '那年夜里，跟我一起看的，还有一个人，叫阿海。'], ['chenbo', '他说，等靠了岸，咱俩一人买条小船，回家打鱼去。'],
    ['chenbo', '船到了港，他往北走，我往南。'], ['chenbo', '说好了写信。那时候的人啊，搬一次家，就找不着了。'], ['chenbo', '我就想，海要是再亮一回，他在那头，准也在看。'],
    ['chenbo', '……看着呢，阿海。'], ['chenbo', '好了。我的故事，就剩这一个没讲过。今天讲完了。'],
  ] as [string, string][],
};

// ---------------------------------------------------------------- 豆豆 and 小鱼儿
export const TUNNEL = {
  ask: '你知道隧道地图吗？', secret: '[想]……你过来一点，别让豆豆听见。|[摇]从沙滩往下挖，是挖不到海那边的。|[点]可是山里有个洞，从大洞口走进去，一直往下，走到底，真的能看见海。|[笑]所以图是有的。我画的。|[指]我把它装进瓶子，埋在沙滩上了。上面摆了一圈贝壳，你就说，是你挖到的。',
  show: '你看，我挖到了什么？', yes: '[跳]哇！是真的！真的隧道地图！|[想]这里是山，这里是洞，这里……是海！跟我想的一模一样！|[指]工程队，出发！大洞口集合！',
  meet: '手下！这边，这边！', start: '图带好了，出发吧！', go: '工程队，进洞！我断后！',
  /** on the way, by places of the cave */
  way: [
    ['hall', 'doudou', '哇，好大！这一定是隧道的大厅！'], ['hall', 'yuer', '图上往左边走，跟着“一线天”的牌子。'], ['rift', 'doudou', '好高啊！谁挖的？比我厉害！'],
    ['rift', 'yuer', '是水挖的，挖了好多好多年。'], ['thousand', 'doudou', '一圈，两圈……我头晕了。'], ['thousand', 'yuer', '快到了。你闻，有海的味道。'], ['tide', 'yuer', '听，是海浪的声音。'],
  ] as [string, string, string][],
  scene: [
    ['doudou', '亮了！前面亮了！'], ['doudou', '是海……真的是海！隧道通了！'], ['yuer', '嗯。豆豆，你挖通了。'], ['doudou', '我宣布，隧道工程，大成功！'],
    ['doudou', '手下，从今天起，你就是总工程师！'], ['yuer', '那你呢？'], ['doudou', '我是……总总工程师！'],
  ] as [string, string][],
};

// ---------------------------------------------------------------- 阿哲
export type Motif = 'wave' | 'bay' | 'fish';
/** What each of the three cups may look like, and what he says to it. */
export const CUPS: { title: string; options: { id: string; name: string; line: string }[] }[] = [
  { title: '第一杯，像什么？', options: [
    { id: 'duck', name: '一只鸭子', line: '鸭子……行吧，鸭子也会游泳！' }, { id: 'boot', name: '一只靴子', line: '靴子？……脖子那儿，是有一点。' }, { id: 'swan', name: '一只天鹅', line: '天鹅？你是不是在安慰我？' }] },
  { title: '第二杯，像什么？', options: [
    { id: 'potato', name: '一颗土豆', line: '土豆！我就知道，苏茉姐也这么说！' }, { id: 'stone', name: '一块石头', line: '石头……也对，岛上石头多。' }, { id: 'bear', name: '一只小熊', line: '小熊？真的？你再看一眼耳朵！' }] },
  { title: '第三杯，像什么？', options: [
    { id: 'wave', name: '一道海浪', line: '海浪？等等，你再说一遍，海浪？' }, { id: 'bay', name: '月牙湾', line: '月牙湾？对啊，这不就是咱们这片湾！' }, { id: 'fish', name: '一条小鱼', line: '小鱼？哎，它还真的在游！' }] },
];
export const LATTES = {
  say: '告诉阿哲像什么', got: '我懂了！我总在画没见过的天鹅，岛上的东西，我天天看着呢！',
  name: '新的拉花练成了吗？', ask: '[跳]成了！你说的那个，我练了整整一晚上！|[想]苏茉姐说，可以写进菜单里。名字嘛，得你来取。', named: '[心]好名字！|[谢]我这就写到菜单上去。谢谢你，第一个肯说真话的客人。',
};
/** names to choose from; anything else may be typed */
export const NAMES: Record<Motif, string[]> = { wave: ['浪来了', '第三杯海浪', '白浪拿铁'], bay: ['月牙湾', '一湾月亮', '回湾拿铁'], fish: ['小鱼过桥', '摸鱼拿铁', '第三条鱼'] };

// ---------------------------------------------------------------- 阿音 and 小棠
export const SONG = {
  give: '有人托我带一张谱子', read: '[想]嗯？是阿音的字。……他让你拿来的？|[点]我看看啊。嗒、嗒嗒、嗒……|[想]咦，这个拍子，怎么跟我摇杯子一模一样？|[心]……他天天坐得那么近，原来是在听这个呀。',
  then: '那，回他点什么？', drink: '[点]你等一下！菠萝加薄荷，还没取名字的那杯，我给他调一杯。|[指]你帮我端过去，慢点走，别洒了！',
  serve: '小棠请你喝的', sip: '[想]给我的？……是菠萝，还有薄荷。|[心]先是甜的，后面凉凉的。这不就是我那段副歌嘛。|[点]这杯就叫“三天”吧。本来只想停三天的，那个三天。|[想]你别替我说了。今晚在火边，我自己跟她说。',
  open: [['ayin', '这首歌，今天有两个人弹。'], ['tang', '我哪会弹呀，我只会摇。'], ['ayin', '那就摇。跟平时一样。']] as [string, string][],
  close: [['tang', '……这首歌，叫什么名字？'], ['ayin', '叫“三天”。'], ['tang', '三天早就过完啦。'], ['ayin', '嗯。所以，不走了。']] as [string, string][],
};

/** How they speak to the player from then on, once their wish has come true; and somebody else it touches. */
const FOND: { who: string; when: string; lines: string[] }[] = [
  { who: 'xiaolin', when: 'tale.ring', lines: ['[挥]大媒人！来，给你也拍一张！', '[笑]大媒人，今天光线好，心情也好。'] },
  { who: 'xiaoya', when: 'tale.ring', lines: ['[笑]大媒人来啦！喜糖，先欠着你。', '[心]你来啦，大媒人。'] },
  { who: 'miduo', when: 'tale.lagoon', lines: ['[笑]你来啦，我的另一双眼睛。', '[点]今天又替我看见什么了？'] },
  { who: 'chenbo', when: 'tale.glow', lines: ['[点]伙计，来了。坐。', '[笑]伙计，今天的海，也不赖。'] },
  { who: 'doudou', when: 'tale.tunnel', lines: ['[挥]总工程师好！报告，今天没有塌方！', '[跳]总工程师！你来视察啦！'] },
  { who: 'yuer', when: 'tale.tunnel', lines: ['[点]总工程师好。今天要开会吗？'] },
  { who: 'azhe', when: 'tale.latte', lines: ['[笑]取名字的人来啦！你那杯，今天又卖光了！', '[挥]嘿！今天的第一杯，像得不得了！'] },
  { who: 'ayin', when: 'tale.song', lines: ['[笑]嘿，是那阵风。'] },
  { who: 'tang', when: 'tale.song', lines: ['[挥]小信使！来一杯“三天”？', '[笑]小信使，今天有没有人托你带东西呀？'] },
];
export const FOND_LINES: { who: string; line: string }[] = FOND.flatMap((f) => f.lines.map((line) => ({ who: f.who, line })));
/** A greeting for a friend, now and then instead of the ordinary ones; null for everybody else. */
export function fondly(id: string, often = 0.6): string | null {
  const f = FOND.find((x) => x.who === id && holds(x.when));
  return f && Math.random() < often ? f.lines[Math.floor(Math.random() * f.lines.length)] : null;
}

/** All that is said in the stories, for the recordings. */
export function* spokenHere(): Generator<[who: string, line: string]> {
  for (const t of Object.values(TALE)) for (const l of [t.heart, t.thanks, t.never, t.later]) yield [t.who, l];
  for (const v of Object.values(VIEWS)) yield ['xiaolin', v.line];
  for (const l of [RING.more, RING.which, RING.chosen]) yield ['xiaolin', l];
  yield ['xiaoya', RING.coming];
  for (const l of [...Object.values(LIGHTS).map((x) => x.line), LAGOON.again, LAGOON.full, LAGOON.done]) yield ['miduo', l];
  for (const l of [GLOW.up, GLOW.gift, GLOW.thanks]) yield ['chenbo', l];
  yield ['yuer', TUNNEL.secret];
  for (const l of [TUNNEL.yes, TUNNEL.meet, TUNNEL.go]) yield ['doudou', l];
  for (const [, who, l] of TUNNEL.way) yield [who, l];
  for (const l of [...CUPS.flatMap((c) => c.options.map((o) => o.line)), LATTES.got, LATTES.ask, LATTES.named]) yield ['azhe', l];
  for (const l of [SONG.read, SONG.drink]) yield ['tang', l];
  yield ['ayin', SONG.sip];
  for (const scene of [RING.scene, GLOW.scene, TUNNEL.scene, SONG.open, SONG.close]) yield* scene;
  for (const f of FOND_LINES) yield [f.who, f.line];
}
