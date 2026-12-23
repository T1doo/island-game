/**
 * What the islanders say about the weather and the sky. Plain data, one person per line, written like the lines in
 * cast.ts: a mark at the front picks a gesture, and nothing in a line changes, so that every one can be recorded.
 */
export type Occasion =
  /** the first drops fall */
  | 'rain'
  /** waiting under a roof */
  | 'shelter'
  /** it has stopped */
  | 'after'
  | 'rainbow' | 'thunder' | 'mist'
  /** the day before the shooting stars, and the evening itself */
  | 'meteorsTomorrow' | 'meteorsTonight' | 'meteors'
  | 'glowTonight' | 'glow';

export const SKY_LINES: Record<Occasion, { who: string; text: string }[]> = {
  rain: [
    { who: 'haishen', text: '[指]下雨啦！水果快盖上！' }, { who: 'agui', text: '哎哟，我的炭！' }, { who: 'tang', text: '[笑]下雨啦下雨啦！' },
    { who: 'dapeng', text: '[想]……鱼倒是不怕。' }, { who: 'chenbo', text: '云压下来的时候，我就知道。' }, { who: 'qiuyi', text: '网先别晒了，躲雨！' },
    { who: 'doudou', text: '[笑]下雨啦！快跑！' }, { who: 'yuer', text: '我的沙堡！' }, { who: 'linnainai', text: '[心]花儿们可高兴了。' },
    { who: 'laozhong', text: '雨来了，扫帚也歇歇。' }, { who: 'laoqiao', text: '[摇]这天，飞不了喽。' }, { who: 'alang', text: '[笑]下雨才好，浪要起来了！' },
    { who: 'miduo', text: '哎呀，我的画！' }, { who: 'daliu', text: '[指]大家先到棚子底下躲一躲！' }, { who: 'ayin', text: '琴可不能淋着！' },
    { who: 'shitou', text: '[摇]路滑，先别上山。' }, { who: 'xiaolin', text: '相机！相机先走！' }, { who: 'xiaoya', text: '[笑]快跑快跑，头发要塌了！' },
  ],
  shelter: [
    { who: 'haishen', text: '这雨下不长，两三分钟的事。' }, { who: 'agui', text: '[笑]下雨天，烤鱼更香。' }, { who: 'tang', text: '你听，雨打在棚顶上，像在打鼓！' },
    { who: 'dapeng', text: '[想]雨水落进海里，海会变淡一点吗？' }, { who: 'chenbo', text: '急雨不过晌，等等就好。' }, { who: 'qiuyi', text: '进来躲躲，别淋着。' },
    { who: 'doudou', text: '[想]雨停了去踩水坑！' }, { who: 'yuer', text: '你看，沙子变成巧克力色了。' }, { who: 'linnainai', text: '不急，听听雨也很好。' },
    { who: 'laoqiao', text: '云底下三百米，正往东走呢。' }, { who: 'alang', text: '[指]你看长浪滩那边，浪大起来了。' }, { who: 'daliu', text: '打雷的时候别下水啊。' },
    { who: 'ayin', text: '这雨声，是三拍子的。' }, { who: 'xiaolin', text: '[想]雨停了，说不定有彩虹。' }, { who: 'xiaoya', text: '[笑]在海岛上躲雨，也挺浪漫的。' },
  ],
  after: [
    { who: 'haishen', text: '停啦，干活干活！' }, { who: 'tang', text: '[笑]空气都是甜的！' }, { who: 'chenbo', text: '雨后的鱼，最肯咬钩。' }, { who: 'doudou', text: '水坑！是我的！' },
    { who: 'yuer', text: '沙子湿湿的，正好堆城堡。' }, { who: 'linnainai', text: '[心]今天不用浇花了。' }, { who: 'daliu', text: '[点]好了，可以下水了。' }, { who: 'alang', text: '趁浪还在，走！' },
    { who: 'laoqiao', text: '[指]看，云散了。' }, { who: 'ayin', text: '叶子还在滴水，真好听。' }, { who: 'laozhong', text: '地洗干净了，省我一把力气。' },
  ],
  rainbow: [
    { who: 'xiaoya', text: '[指]彩虹！快看彩虹！' }, { who: 'xiaolin', text: '别动，这张一定要拍到！' }, { who: 'doudou', text: '[指]彩虹！有两条！' }, { who: 'yuer', text: '彩虹那头是不是有宝藏呀？' },
    { who: 'linnainai', text: '[指]太阳在背后，彩虹在前头，记住了吧？' }, { who: 'tang', text: '[想]我要调一杯彩虹味的！' }, { who: 'miduo', text: '[想]这个颜色，我调不出来。' }, { who: 'laoqiao', text: '在天上看，彩虹是一整个圆。' },
  ],
  thunder: [
    { who: 'yuer', text: '呀！' }, { who: 'doudou', text: '我、我才不怕呢！' }, { who: 'agui', text: '[笑]这一声，比我炒锅还响。' }, { who: 'chenbo', text: '雷在海上，离咱们远着呢。' }, { who: 'daliu', text: '[摇]现在谁都别下水。' },
  ],
  mist: [
    { who: 'shitou', text: '[指]起雾了。站到山顶，脚下就是云海。' }, { who: 'linnainai', text: '晨雾一散，准是个好天。' }, { who: 'chenbo', text: '雾里别走远，听着钟声就能回来。' },
    { who: 'laozhong', text: '有雾的早上，钟要多敲一下。' }, { who: 'miduo', text: '[想]雾里的树，像还没画完。' }, { who: 'laoqiao', text: '等雾散了再点火，急不得。' },
  ],
  meteorsTomorrow: [
    { who: 'laoqiao', text: '[指]明天晚上有流星雨，别睡太早。' }, { who: 'linnainai', text: '明晚有流星雨，我教过的，每年都来。' }, { who: 'chenbo', text: '明儿夜里，天上要掉星星喽。' },
    { who: 'xiaolin', text: '明晚流星雨！我电池都充好了。' }, { who: 'tang', text: '[心]明天晚上看流星雨，一起呀！' }, { who: 'doudou', text: '奶奶说，明天晚上可以晚睡，看流星！' },
    { who: 'haishen', text: '明晚有流星雨，豆豆念叨一天了。' }, { who: 'shitou', text: '[想]明晚的流星雨，山顶看最好。' }, { who: 'ayin', text: '明晚有流星雨，我写了首新曲子。' },
  ],
  meteorsTonight: [
    { who: 'laoqiao', text: '[指]就是今晚，天一黑就抬头。' }, { who: 'linnainai', text: '今晚的流星雨，灯少的地方看得清。' }, { who: 'xiaoya', text: '[心]今晚有流星雨，愿望我都想好了。' },
    { who: 'tang', text: '今晚流星雨！沙滩见！' }, { who: 'yuer', text: '今晚我要许三个愿！' }, { who: 'shitou', text: '今晚看流星，往山上走。' }, { who: 'haishen', text: '今晚有流星雨，收了摊就去看。' },
  ],
  meteors: [
    { who: 'tang', text: '[指]那边！又一颗！' }, { who: 'doudou', text: '[指]我看见了！我先看见的！' }, { who: 'yuer', text: '快许愿快许愿！' }, { who: 'agui', text: '[想]我许愿……明天炭便宜点。' },
    { who: 'ayin', text: '嘘，抬头。' }, { who: 'miduo', text: '[心]今晚不画了，只看。' }, { who: 'shitou', text: '这么多流星，我也是头一回见。' }, { who: 'daliu', text: '夜里值班，还有这福气。' },
  ],
  glowTonight: [
    { who: 'dapeng', text: '今晚没月亮，海里要发蓝光。' }, { who: 'alang', text: '[笑]今晚的浪会发光，信不信？' }, { who: 'qiuyi', text: '今晚去海边走走，水是亮的。' }, { who: 'daliu', text: '今晚海里有蓝光，踩水就能看见。' },
  ],
  glow: [
    { who: 'tang', text: '[指]你看，浪在发光！' }, { who: 'yuer', text: '我踩出星星来了！' }, { who: 'miduo', text: '[想]这种蓝，颜料里没有。' }, { who: 'linnainai', text: '是水里的小东西在亮，碰一碰就醒。' },
    { who: 'ayin', text: '海也有自己的灯。' }, { who: 'daliu', text: '往浅水里走走，脚边会亮。' },
  ],
};
