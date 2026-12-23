/**
 * What somebody says once, at the next talk, after something has happened to the player (see Talk.greeting).
 * `after` is a name in the play store that has to be 1 or more. `|` parts pages, one [mark] in front;
 * changing one means recording it again (tools/voices).
 */
export interface News { who: string; after: string; line: string }

export const NEWS: News[] = [
  { who: 'agui', after: 'roast.perfect', line: '[笑]听说你自己烤出了一条两面金黄的？|[点]行啊，往后咱们算半个同行。' },
  { who: 'dapeng', after: 'fish.freed', line: '[点]我看见你把鱼放回去了。|小的放，大的留，海就不会空。你懂行。' },
  { who: 'chenbo', after: 'trade.visits', line: '[想]滩头那条红帆船，你去瞧过了？|[笑]那个老罗，我年轻时在南边的港口就见过他。胡子比现在黑。' },
  { who: 'yuer', after: 'hat.walks', line: '[笑]你也看见了对不对？草帽自己会走路！|[摇]大人们还说是风吹的，我就知道不是！' },
  { who: 'daliu', after: 'hat.walks', line: '[想]那天我在塔上，看见你跟着一顶草帽走了老远。|[笑]放心，我谁也没告诉。' },
  { who: 'tang', after: 'tune.back', line: '[心]阿音昨晚弹了一首新的，说是从钢琴那边听来的。|[想]……是你吧？' },
  { who: 'ayin', after: 'tune.back', line: '[笑]你那段曲子，我夜里哼了好久。|[点]第二段，等你来写。' },
  { who: 'miduo', after: 'portrait.hung', line: '[笑]有你的那一张，苏茉要走了。|[点]挂在她的咖啡馆里，光很好。' },
  { who: 'sumo', after: 'portrait.hung', line: '[点]墙上那幅画，每天都有客人问，那个小小的人是谁。|[笑]我说，是熟客。' },
  { who: 'xiaoman', after: 'portrait.hung', line: '[笑]那张新画，我一眼就认出来了！|[指]站在水边的那个，是你！' },
  { who: 'shitou', after: 'cave.answered', line: '[想]那天我在洞口歇脚，听见里头有拍子，一问一答。|[笑]我喊了它好几年，它可从没这么理过我。' },
  { who: 'yuer', after: 'turtle.met', line: '[笑]是不是有只海龟，在海里认出你来了？|[点]我就说嘛，谁对它好，它都记着！' },
  { who: 'xiaochao', after: 'turtle.met', line: '[想]守龟小屋的黑板上，添了一行新的字。|[笑]他们说，它背上的花纹，跟走的那天一模一样。' },
  { who: 'laoqiao', after: 'glory.seen', line: '[笑]云上那个戴光圈的影子，你也看见啦？|[挥]我头一回看见，朝它挥了半天手，它也朝我挥。' },
  { who: 'shitou', after: 'glory.seen', line: '[想]有雾的早上，太阳在背后……你也看见了，对吧。|[笑]那个人就是你自己，光圈也是你的。' },
  { who: 'sumo', after: 'foam.perfect', line: '[笑]阿哲为了那杯拿铁，练了整整一个星期。|[想]头几天，我还以为他在画土豆。' },
  { who: 'yunpopo', after: 'tea.made.burnt', line: '[笑]昨天谁把我的锅炒出烟来了？是你吧！|[点]没事，再来一锅，手快一点。' },
  { who: 'yunpopo', after: 'tea.made.green', line: '[点]你炒的那锅绿茶，我偷偷尝了一口。|[笑]鲜！这双手，可以留下来给我帮忙了。' },
  { who: 'qinghe', after: 'tea.made.green', line: '[笑]云婆婆说，山上来了个会炒茶的。|[点]她可是很少夸人的。' },
  { who: 'muqing', after: 'towels.met', line: '[笑]听说您床上也来了位客人？|[想]可我问遍了客房部，谁都说不是自己叠的。' },
  { who: 'doudou', after: 'cups.pass', line: '[摇]总部？什么总部？我什么都不知道。|[笑]……口令正确！' },
  { who: 'chenbo', after: 'lamp.answered', line: '[想]那天夜里，雾号响了三声长的。|我推开窗，山顶上有盏灯，也亮了三下。|[点]是老守灯人。他还在看着呢。' },
  { who: 'shitou', after: 'lamp.answered', line: '[想]望海阁楼上那盏铜灯，天天有人擦。|[笑]我从来没碰见过是谁。你碰见过没有？' },
  { who: 'agui', after: 'gull.tax', line: '[笑]听说海鸥跟你收过税了？|[摇]没办法，这片沙滩，它们比我来得早。' },
  { who: 'yuer', after: 'gull.tax', line: '[笑]你看它的时候，它就假装在看海，对不对？|[点]一转头，它就又近了一步！' },
  { who: 'doudou', after: 'dig.tired', line: '[摇]我挖了好多好多天，地球那边还是没有到。|[笑]等我睡一觉，接着挖！' },
  { who: 'doudou', after: 'guest.seen', line: '[想]你的照片里，是不是多了点什么？|[摇]不是我！|[笑]……就算有一次是我吧。' },
  { who: 'shitou', after: 'heads.beat', line: '[想]那排石像，跟着你哼起来了吧？|[笑]最后一尊也冲我眨过一次眼。我没跟人说过。' },
  { who: 'yuer', after: 'door.boots', line: '[想]萤菇谷最高的那朵蘑菇底下，有一扇小门。|[笑]门口还晾着一双靴子，比我的手指头还短！' },
  { who: 'miduo', after: 'flies.drawn', line: '[想]湖上那些萤火虫会画画，你也看见了？|[笑]一笔都不用改，我可画不出来。' },
  { who: 'qinghe', after: 'maze.party', line: '[想]我有一套小茶具，昨天夜里不见了，今早又自己回来了。|[笑]洗得干干净净，壶底还沾着一片竹叶。' },
  { who: 'linnainai', after: 'moon.rabbit', line: '[想]玉兔捣药的故事，我给学生讲了四十年。|[笑]听说你在观星台，看月亮看了很久？|[点]那你也知道了，它干活的时候，最怕有人看。' },
  { who: 'shitou', after: 'egret.heard', line: '[想]听说有只白鹭，飞来听你弹琴了？|[点]红树湾那几只，见人就飞。你这曲子，弹到它心里了。' },
  { who: 'laozhong', after: 'ink.replies', line: '[摇]屏风上的小字？我只管敲钟，不懂写字。|[想]手指上这点黑？……是钟油。|[笑]钟油。' },
  { who: 'daliu', after: 'reef.fizz', line: '[想]椰影礁上的那个 SOS，我划船去救过三回。|[摇]岛上连个人影都没有。|[笑]第三回我带了瓶汽水，第二天再去，就剩个空瓶子了。' },
  { who: 'agui', after: 'tale.ring', line: '[笑]那小两口的事，成啦！我在炉子边上都听见了。|[点]摆喜酒的鱼，我包了。' },
  { who: 'qiuyi', after: 'tale.glow', line: '[想]老头子那盏灯，擦了五十年，谁都不让碰。|[心]他肯给你，是真把你当自己人了。' },
  { who: 'haishen', after: 'tale.tunnel', line: '[笑]豆豆昨天夜里说梦话，都在喊“通了通了”！|[谢]谢谢你陪他们走那一趟，我这双老腿可走不动。' },
  { who: 'daliu', after: 'tale.tunnel', line: '[想]小鱼儿说，你带着他俩走完了整个山洞？|[点]她回来跟我报告，说你一路都走在最前头。谢了。' },
  { who: 'sumo', after: 'tale.latte', line: '[笑]你取名的那一杯，点的人比拿铁还多。|[点]阿哲把小黑板擦了三遍，就为了把名字写端正。' },
];
