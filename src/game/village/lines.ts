/**
 * What people say when somebody knocks at their door in 半山村 (VillageLife.ts), and who lives behind which. The lines are
 * plain sentences, one page each; they are recorded like everything else the islanders say.
 */
export interface Home { who: string[]; /** the door as it is called in a message */ door: string }
export const HOMES: Record<string, Home> = {
  hai: { who: ['haishen', 'doudou'], door: '海婶家' }, liu: { who: ['daliu', 'yuer'], door: '大刘家' }, mi: { who: ['miduo'], door: '米朵家' }, tang: { who: ['tang'], door: '小棠家' },
  gui: { who: ['agui', 'ayin'], door: '阿贵家' }, peng: { who: ['dapeng'], door: '大鹏家' }, shi: { who: ['shitou'], door: '石头家' }, zhong: { who: ['laozhong'], door: '老钟的钟表屋' },
};

export const DOORSTEP: Record<string, string[]> = {
  haishen: ['来啦来啦！快进来坐，锅里还有热汤呢。', '是你呀！门没锁，以后推门进来就是了。'],
  doudou: ['你是来找我玩的吗？我刚把风筝修好！', '嘘，我在数饼干，别告诉奶奶。'],
  daliu: ['有人溺水了吗？没有？那就好，进来坐。', '稀客呀！门口的鞋别踩着，刚刷的。'],
  yuer: ['爸爸，有客人！你要不要看我画的鲸鱼？', '你敲了三下，我数着呢。'],
  miduo: ['小心脚下，颜料还没干。来，看看这张画。', '你来得正好，帮我看看这片海够不够蓝。'],
  tang: ['我正在试新口味，第四号，你敢不敢尝？', '进来吧，不过先说好，厨房现在有点乱。'],
  agui: ['闻着香味来的吧？烤架刚熄火，明天早点来。', '进来进来，别站在门口喂蚊子。'],
  ayin: ['我刚写了半首歌，门一响，剩下半首就有了。', '楼上那间是我的，窗外正好能看见星星。'],
  dapeng: ['这么晚还敲门，是想跟我去赶早潮？', '进来烤烤火，鱼竿别碰，刚上好油。'],
  shitou: ['明天要上山吗？记得带水，我五点就出门。', '进来看看地图，我又添了一条小路。'],
  laozhong: ['来得准，正好七下钟。进来听听它们走路的声音。', '慢点关门，墙上那只老钟怕震。'],
};

/** Where they are when nobody opens, by the name of the place in their day. */
export const OUT: [string, string][] = [
  ['stall:fish', '这会儿在鱼摊上'], ['stall:grill', '这会儿在集市烤串'], ['stall:drinks', '这会儿在饮料摊调果汁'], ['stall:', '这会儿在集市看摊'], ['visit:', '去集市了'], ['market:', '去集市了'], ['sand:', '在月牙湾沙滩上玩'], ['bay:', '在月牙湾晒太阳'], ['pool:', '去瀑布水潭那边了'],
  ['pier:', '在栈桥钓鱼'], ['lagoon:', '在泻湖边画画'], ['fire:', '在营地的篝火边'], ['trail:', '在登山步道上'], ['pavilion:', '在林间的亭子里'], ['bell:', '在钟楼那边'], ['village:', '就在村里，四处看看'], ['', '到海边去了'],
];
