/**
 * Island master plan: where the regions, trails, landmarks, villa plots and chest spots are.
 * The single source for the M map and for everything that places things on the island.
 * Coordinates are (x, z) in metres, +x east, +z south; take the height from `world.heightAt(x, z)`.
 * The trails themselves are baked in public/data/world.json (`meta.paths`, ids as in TRAILS).
 */
export interface PlanPoint { id: string; name: string; x: number; z: number }

export type PoiKind = 'spawn' | 'camp' | 'village' | 'building' | 'viewpoint' | 'landmark' | 'water' | 'cave' | 'summit' | 'bridge' | 'boat';

export interface Poi extends PlanPoint {
  kind: PoiKind;
  /** false while the place is only planned and nothing stands there yet */
  built: boolean;
  /** one line for the map */
  blurb?: string;
}

/** Region names, each with the point its label sits on. */
export const ZONES: PlanPoint[] = [
  { id: 'bay', name: '月牙湾', x: 0, z: 218 },
  { id: 'camp', name: '海滩营地', x: -62, z: 175 },
  { id: 'clearing', name: '林间空地', x: -80, z: 95 },
  { id: 'palmsW', name: '椰林', x: -190, z: 150 },
  { id: 'palmsE', name: '椰林', x: 400, z: 170 },
  { id: 'jungleE', name: '热带雨林', x: 190, z: 70 },
  { id: 'jungleW', name: '热带雨林', x: -210, z: -60 },
  { id: 'pool', name: '瀑布潭', x: 15, z: -55 },
  { id: 'peak', name: '望海峰', x: 60, z: -250 },
  { id: 'cave', name: '回声洞', x: -78, z: -240 },
  { id: 'cliffs', name: '风之崖', x: -330, z: -230 },
  { id: 'basalt', name: '石柱海岸', x: -556, z: -236 },
  { id: 'lagoon', name: '翡翠泻湖', x: -440, z: 290 },
  { id: 'surf', name: '长浪滩', x: 540, z: 20 },
  { id: 'pier', name: '老栈桥', x: 252, z: 322 },
];

/** Names of the baked trails (meta.paths ids). Every one can be reached from the spawn point. */
export const TRAILS: Record<string, string> = {
  main: '主路', summit: '登顶步道', pool: '瀑布小径', east: '东岸小路', cliffs: '风之崖小路', lagoon: '泻湖小路', pier: '栈桥小路', forest: '花海环线', lake: '林中湖步道', lakeside: '湖边小路', river: '漂流小径', cliffTop: '崖顶小路', coastWest: '落霞步道', coastNorth: '望帆步道', shore: '石柱小径', springs: '温泉小路', ranch: '牧场小路', bridle: '骑马小道', seaFall: '鲣鸟小路', seaFallTop: '崖瀑小路', teaHill: '茶山石阶', teaNorth: '茶山小路', pottery: '石拱桥小路', railway: '茶山铁路', cableTop: '揽云小路', cableLow: '听涛小路', cable: '缆车线', flowers: '花间小路', turtles: '海龟沙滩小路', turtleUp: '海龟沙滩小路', stationHamlet: '渔村站小路', stationSurf: '长浪滩站小路', mangrove: '听潮小栈道', garden: '半亩园小路', orchard: '果园小路', canopy: '树冠栈道', canopyFoot: '树冠小路', mirror: '镜海小路', park: '游乐园大道', parkWheel: '摩天轮小路', parkArena: '碰碰海小路', parkCoaster: '飞鱼号小路', parkTrack: '过山车轨道',
  village: '半山村小路', villageHai: '半山村小路', villageLiu: '半山村小路', villageMi: '半山村小路', villageTang: '半山村小路', villageGui: '半山村小路', villagePeng: '半山村小路', villageShi: '半山村小路', villageZhong: '半山村小路',
};

/** Landmarks and places worth a visit. */
export const POIS: Poi[] = [
  { id: 'spawn', name: '出发点', kind: 'spawn', x: -20, z: 205, built: true },
  { id: 'camp', name: '营地', kind: 'camp', x: -62, z: 175, built: true },
  { id: 'lodge', name: '篝火木屋', kind: 'building', x: -66, z: 158, built: true, blurb: '营地后面的三角大木屋：壁炉、长桌、阁楼看星星，旁边是带柴火炉的户外厨房' },
  { id: 'market', name: '月牙湾集市', kind: 'village', x: 10, z: 195, built: true, blurb: '小摊、彩灯木栈道、能开门的更衣小屋、秋千和烟花' },
  { id: 'lifeguard', name: '救生塔', kind: 'building', x: -60, z: 209, built: true, blurb: '走楼梯上去，能进屋坐坐、吹哨子、换旗子，再顺着滑杆滑下来' },
  { id: 'beachsports', name: '沙滩运动角', kind: 'landmark', x: 64, z: 207, built: true, blurb: '排球、蹦床、走扁带、套圈、风筝架和独木舟' },
  { id: 'sevenDays', name: '七日滩', kind: 'landmark', x: 110, z: 226, built: true, blurb: '一周七天各不相同：赶集、风筝、小帆船、篝火、皮影、长桌宴和放灯，告示牌上写着今天是哪一天' },
  { id: 'football', name: '海风足球馆', kind: 'building', x: -118, z: 192, built: true, blurb: '面朝大海的室内足球场：带球射门、点球大战、限时打靶，看台和二楼都能上去' },
  { id: 'restaurant', name: '望潮餐厅', kind: 'building', x: 150, z: 246, built: true, blurb: '海边的三层餐厅，坐到桌边按 E 点餐，楼顶有露台酒吧' },
  { id: 'cafe', name: '山茶咖啡馆', kind: 'building', x: 62, z: 130, built: true, blurb: '山坡上开满山茶花的三层咖啡馆，坐下按 E 点咖啡和甜点，二楼是书房' },
  { id: 'hotel', name: '长浪滩酒店', kind: 'building', x: 492, z: 135, built: true, blurb: '冲浪沙滩上的四层酒店：客房、海景套房、早餐厅、泳池和楼顶酒吧，都能进去逛' },
  { id: 'swimPlatform', name: '海上浮台', kind: 'water', x: -20, z: 262, built: true, blurb: '海湾里的浮台，上面有一根鱼竿' },
  { id: 'ship', name: '远航号码头', kind: 'boat', x: 37.5, z: 310, built: true, blurb: '三桅大帆船停在栈桥尽头：上船敲钟环岛，也能亲自掌舵、爬桅杆、开炮；栈桥边有小帆船' },
  { id: 'sailRace', name: '帆船计时赛', kind: 'water', x: -3, z: 299, built: true, blurb: '开小帆船穿过两个橙色浮标就起航，绕四个黄色浮标再回来' },
  { id: 'pier', name: '老栈桥渔村', kind: 'village', x: 250, z: 290, built: true, blurb: '伸进海里的木栈桥：桥上能钓鱼，桥边有小船可以划' },
  { id: 'surf', name: '冲浪小屋', kind: 'building', x: 510, z: 48, built: true, blurb: '长浪滩上的三层茅草顶木屋：楼下卖板、修板，楼上看浪，旁边就是浪花吧' },
  { id: 'stationHamlet', name: '渔村站', kind: 'building', x: 240, z: 260.4, built: true, blurb: '小火车的起点：买票盖章、敲发车铃，给机车加水添煤，坐到茶山和长浪滩去' },
  { id: 'stationTea', name: '茶山站', kind: 'building', x: 393.6, z: 185, built: true, blurb: '半山腰的绿色小站，火车在这里喘口气，下车就能去看茶园' },
  { id: 'stationSurf', name: '长浪滩站', kind: 'building', x: 489.6, z: 80, built: true, blurb: '铁路的尽头正对大海：茅草顶的小站，下车就是冲浪沙滩' },
  { id: 'cableLow', name: '听涛站', kind: 'building', x: 402, z: -104.5, built: true, blurb: '缆车的海边站，藏在长浪滩北边的椰林里：推动手柄，不到一分钟就上山' },
  { id: 'phoenix', name: '凤凰花谷', kind: 'landmark', x: 319.4, z: -109.4, built: true, blurb: '缆车脚下由红到金的一谷花树：坐上老凤凰树的藤秋千，捧起一把落花往天上撒，风大的日子花瓣会铺满小路' },
  { id: 'ranch', name: '云坡牧场', kind: 'landmark', x: 385, z: -53.5, built: true, blurb: '山坡草地上的马场，住着四匹小马：刷毛、喂胡萝卜、自己备鞍，骑上去跳障碍赛，或沿骑马小道一路跑到沙滩' },
  { id: 'seaFall', name: '海崖瀑布', kind: 'water', x: 278.6, z: -299.4, built: true, blurb: '东北岸的山泉分三叠落到海边：从最后一道水帘背后走过去，在岩架上跟蓝脚鲣鸟学跳舞' },
  { id: 'seaFallTop', name: '崖顶绳降台', kind: 'viewpoint', x: 245.1, z: -282.7, built: true, blurb: '瀑布旁边的崖顶：扣上绳子，一步一步倒退着走下崖壁，落到海边的石滩上' },
  { id: 'mangrove', name: '红树湾', kind: 'water', x: 420.8, z: -159.2, built: true, blurb: '海边的红树林水道：划小木舟穿过树根间的绿荫，亲手种下一棵小红树，到望鹭台看白鹭' },
  { id: 'mirrorBeach', name: '镜海滩', kind: 'landmark', x: -457, z: 44, built: true, blurb: '退潮后像镜子一样映出天空的沙滩，日出和日落时最美。撒把盐捉蛏子，耙花蛤，回小棚煮一锅鲜' },
  { id: 'turtleBeach', name: '海龟沙滩', kind: 'landmark', x: 431.4, z: 253.6, built: true, blurb: '夜里有大海龟上岸下蛋的安静沙滩：接住龟蛋、埋进孵化场，傍晚捧着小海龟送它们回大海' },
  { id: 'haulBeach', name: '大网滩', kind: 'landmark', x: 302, z: 294.6, built: true, blurb: '渔村东边的沙滩：吹响海螺，喊大家来拉大网，一起喊号子，大鱼装篓、小鱼放回海里' },
  { id: 'cableTop', name: '揽云站', kind: 'building', x: 167, z: -191.5, built: true, blurb: '缆车的山上站，在瞭望塔脚下：绞盘机带着两节车厢一上一下，半路能停在空中看海' },
  { id: 'park', name: '鲸歌游乐园', kind: 'landmark', x: -241, z: 214, built: true, blurb: '泻湖和湾景别墅之间的海边游乐园：摩天轮、旋转木马、碰碰车，还有一趟冲到海面上的过山车；广场边能买棉花糖和爆米花' },
  { id: 'parkCarousel', name: '海洋旋转木马', kind: 'landmark', x: -244, z: 233, built: true, blurb: '骑上鲸、海马和蝠鲼转圈圈，坐外圈的话，伸手能摘到金色的铜环' },
  { id: 'parkWheel', name: '望海摩天轮', kind: 'landmark', x: -214.5, z: 225, built: true, blurb: '37 米高的摩天轮：在站台上等一等它就停下来接人，傍晚升到顶上看落日最好' },
  { id: 'parkArena', name: '碰碰海', kind: 'landmark', x: -264, z: 257, built: true, blurb: '跟毛绒水手们抢地盘的碰碰车馆，九十秒一局，数数能撞几下' },
  { id: 'parkCoaster', name: '飞鱼号过山车', kind: 'landmark', x: -245, z: 270, built: true, blurb: '723 米长、45 米高的过山车：近乎垂直的俯冲、大回环、空中翻滚和贴着海面的螺旋，坐稳了' },
  { id: 'lagoonDock', name: '泻湖小码头', kind: 'water', x: -334, z: 240, built: true, blurb: '木栈道通到水上的茅草圆亭：坐着喝茶、钓热带鱼、划小船，沿台阶就能下水' },
  { id: 'lighthouse', name: '灯塔', kind: 'landmark', x: -395, z: 352, built: true, blurb: '泻湖沙嘴尽头的红白灯塔，夜里会亮' },
  { id: 'islet', name: '藏宝小岛', kind: 'landmark', x: -428, z: 257, built: true },
  { id: 'clearing', name: '林间空地', kind: 'landmark', x: -80, z: 95, built: true, blurb: '雨林里的野餐草地，有水井和秋千，几条小路在这里交会' },
  { id: 'grove', name: '林风阁', kind: 'building', x: -95, z: 106, built: true, blurb: '林间空地上的两层木阁：楼下是柴火厨房和长桌，楼上能下象棋、国际象棋和五子棋，门前的花架一直通到步道' },
  { id: 'plot', name: '造屋空地', kind: 'landmark', x: -105, z: 66, built: true, blurb: '自己动手盖房子的草地：木屋、门窗、屋顶和家具都能拼' },
  { id: 'meadow', name: '花海草甸', kind: 'landmark', x: -344, z: 38, built: true, blurb: '雨林深处的一大片花海：荡秋千、野餐，站着别动，蝴蝶会停到肩上' },
  { id: 'forestLake', name: '林中湖', kind: 'water', x: -187, z: -89, built: true, blurb: '山崖下的荷花湖：撑竹筏看瀑布，坐水滑道冲进湖里，傍晚放荷花灯' },
  { id: 'banyan', name: '许愿大榕树', kind: 'landmark', x: -293, z: 86, built: true, blurb: '一棵树长成一片林：长绳秋千荡得老高，系条红丝带许个愿' },
  { id: 'archery', name: '林间射箭场', kind: 'landmark', x: -226, z: -211, built: true, blurb: '拉弓射草靶、移动靶和葫芦，十支箭一轮，看看能拿多少分' },
  { id: 'bambooGrove', name: '竹林迷宫', kind: 'landmark', x: -225, z: 89, built: true, blurb: '竹墙围成的迷宫：找到中间的铜锣敲响它，墙角还躲着三只石熊猫' },
  { id: 'mushrooms', name: '萤菇谷', kind: 'landmark', x: -300, z: 5, built: true, blurb: '雨林深处的低谷，天黑后蘑菇会发光；七朵巨型蘑菇踩上去能弹起来' },
  { id: 'balloon', name: '热气球场', kind: 'viewpoint', x: -93.5, z: 89.5, built: true, blurb: '登上吊篮点火升空，可以飞遍全岛，在哪里降落都行' },
  { id: 'fork', name: '三岔口', kind: 'landmark', x: -30, z: -14, built: true, blurb: '去瀑布、东岸和登山口的岔路' },
  { id: 'pool', name: '瀑布潭', kind: 'water', x: 15, z: -55, built: true, blurb: '瀑布下的水潭，可以游泳' },
  { id: 'riverBridge', name: '溪谷廊桥', kind: 'bridge', x: 102, z: 11.8, built: true, blurb: '有顶的木拱桥，坐在长凳上看溪水和上游的水车' },
  { id: 'waterMill', name: '水车磨坊', kind: 'landmark', x: 91.7, z: 7.2, built: true, blurb: '溪水推着的大木轮，扳动闸杆可以让它停下' },
  { id: 'windmill', name: '风车小丘', kind: 'landmark', x: -154, z: 86, built: true, blurb: '白墙草顶的老风车，屋后的刹车能让风帆停转' },
  { id: 'hotSpring', name: '山涧温泉', kind: 'water', x: 351, z: -200, built: true, blurb: '东北山坡上一层层的乳白石池：挑个池子泡一泡，去坡顶的泉眼煮温泉蛋。从长浪滩沿海岸小路走过来' },
  { id: 'raftDock', name: '听竹渡', kind: 'water', x: 176, z: 90, built: true, blurb: '竹筏漂流的起点：撑篙绕过三道弯，摇响竹铃，低头钻过老树，冲下四级急流一直漂到海边' },
  { id: 'raftStage', name: '潮音渡', kind: 'water', x: 323, z: 290, built: true, blurb: '竹筏漂流的终点，河水从这里流过沙滩进海；沿漂流小径能走回上游' },
  { id: 'village', name: '半山村', kind: 'village', x: 142, z: 118, built: true, blurb: '岛民们住的小村子：八座小房子围着水井和大树，敲敲门，主人在家就会出来；帮忙打水、劈柴、收衣服、浇花，傍晚看窗户一扇扇亮起来' },
  { id: 'pottery', name: '溪山窑', kind: 'building', x: 224, z: 100, built: true, blurb: '溪边三孔砖拱的陶艺坊，屋后一条龙窑爬上山坡：自己揉泥、拉坯、上釉、投柴烧窑，开窑后摆上展架' },
  { id: 'kitchenGarden', name: '半亩园', kind: 'landmark', x: 256, z: 26, built: true, blurb: '林子里开出来的菜园和果园：翻土、播种、浇水，摘下来的菜在土灶上煮成热汤' },
  { id: 'canopyWalk', name: '树冠栈道', kind: 'viewpoint', x: 301.5, z: 66, built: true, blurb: '从树屋出发，走三段吊桥到树顶的观景台：在树干上种兰花，躺在绳网上，再拉着绳子坐吊篮上下' },
  { id: 'treeHouse', name: '林中树屋', kind: 'landmark', x: 341, z: 36, built: true, blurb: '爬上梯子，走过索桥，再坐滑索穿过树林' },
  { id: 'teaHouse', name: '云岫茶舍', kind: 'building', x: 384, z: 118, built: true, blurb: '茶山顶上的重檐茶馆：沿梯田采茶、下锅炒茶，再坐下来泡一壶，看茶垄一层层落到海边' },
  { id: 'wreck', name: '沉船湾', kind: 'landmark', x: -292, z: -376, built: true, blurb: '搁浅的老商船，船舱里还留着航海日志' },
  { id: 'trailhead', name: '登山口', kind: 'landmark', x: -55, z: -53, built: true, blurb: '登顶步道从这里开始，沿路标走就能到山顶' },
  { id: 'pavilion', name: '半山亭', kind: 'viewpoint', x: -99, z: -122, built: true, blurb: '半山腰的六角亭，歇脚看海' },
  { id: 'bell', name: '古钟亭', kind: 'landmark', x: -84, z: -141, built: true, blurb: '山路边的铜钟，撞一下，钟声传遍全岛' },
  { id: 'cave', name: '回声洞', kind: 'cave', x: -78, z: -240, built: true, blurb: '山腰西北面的大洞口。洞在山肚子里上下四层、四通八达，另有六个出口' },
  // the other ways into 回声洞 (src/cave/plan.ts; the one behind the waterfall is left for the player to find)
  { id: 'caveTide', name: '潮音洞口', kind: 'cave', x: -16.6, z: -374, built: true, blurb: '北岸沙滩上的海蚀洞，沿千回梯能一路盘上山腰' },
  { id: 'cavePine', name: '听松洞口', kind: 'cave', x: -119.5, z: -126.5, built: true, blurb: '半山亭西边坡上的小洞，通滴水厅' },
  { id: 'caveGully', name: '溪谷洞口', kind: 'cave', x: 64.4, z: -160, built: true, blurb: '云索桥下溪谷尽头的岩壁上，盘云梯通峰顶' },
  { id: 'caveEast', name: '东坡洞口', kind: 'cave', x: 220.5, z: -243, built: true, blurb: '东坡山肩上的小洞，穿过晶洞到一线天' },
  { id: 'caveSky', name: '峰顶天井', kind: 'cave', x: 68, z: -219, built: true, blurb: '峰顶东北侧的竖井，一架长梯直通洞里的天光厅' },
  { id: 'stoneHeads', name: '石人坡', kind: 'landmark', x: -20, z: -306, built: true, blurb: '北坡上一排望向大海的石像' },
  { id: 'climbing', name: '北崖攀岩场', kind: 'landmark', x: 8, z: -375, built: true, blurb: '竹脚手架、栈道和三条岩点路线直上崖顶，坐吊篮上去，乘滑索下来' },
  { id: 'watchtower', name: '瞭望塔', kind: 'viewpoint', x: 151.5, z: -214.4, built: true, blurb: '东北山肩上的木塔，登顶可以敲钟、看海、坐长滑索' },
  { id: 'study', name: '听松书屋', kind: 'building', x: -69, z: -123.5, built: true, blurb: '半山腰的两层书屋：穿过月洞门，提笔写一幅字挂上墙，到水亭里弹一曲古琴，或坐在二楼竹椅上看日落' },
  { id: 'spring', name: '云汤山居', kind: 'building', x: -42.3, z: -312.3, built: true, blurb: '北崖上的温泉小院：换好浴衣，泡进石头间冒着热气的露天池，或悬在山坡上的汤亭里，对着大海' },
  { id: 'star', name: '观星台', kind: 'building', x: 142.5, z: -281, built: true, blurb: '北崖上的观星台：铜绿色圆顶里有一架大望远镜，天黑后来找月亮、土星和银河，院子里的浑天仪可以拨动' },
  { id: 'perch', name: '栖云小筑', kind: 'building', x: 96.9, z: -145, built: true, blurb: '云索桥东头悬在崖壁外的三层小楼：盘腿喝茶，圆窗前静坐，楼下泡木桶浴看海' },
  { id: 'ropeBridge', name: '云索桥', kind: 'bridge', x: 66, z: -151.6, built: true, blurb: '横跨溪谷的吊桥，走上去会晃' },
  { id: 'summit', name: '望海峰顶', kind: 'summit', x: 48, z: -197, built: true, blurb: '全岛最高点，海拔 201 米' },
  { id: 'cliffs', name: '风之崖观景亭', kind: 'viewpoint', x: -426, z: -225, built: true, blurb: '崖顶边上的观景台，屋顶像一对翅膀，正对大海和日落' },
  { id: 'seaTemple', name: '海神殿', kind: 'water', x: -76, z: 386, built: true, blurb: '沉在海底的石殿，水深十来米：点亮四块石碑，石莲花就会打开。潜下去看看' },
  { id: 'seaArch', name: '海底石拱门', kind: 'water', x: -40, z: 437, built: true, blurb: '海底断崖下爬满珊瑚的巨大石拱，常有蝠鲼游过，可以抓着它一起游' },
  { id: 'blueHole', name: '蓝洞', kind: 'water', x: -196, z: 392, built: true, blurb: '海湾里一口深四十多米的蓝洞，洞底藏着宝箱，气泡泉能换气' },
  { id: 'gateIsle', name: '石门岛', kind: 'landmark', x: 42, z: 556, built: true, blurb: '海湾外的岩石岛：在月牙沙滩上岸，沿小路爬到山顶的听潮轩弹琴喝茶，隔着圆窗看整个海湾；海蚀拱门顶上也能走过去，石码头边停着划艇' },
  { id: 'hornIsle', name: '双角岛', kind: 'landmark', x: -103, z: 536, built: true, blurb: '两座尖峰守着一小片沙滩，喜欢攀岩的可以一路爬到尖上' },
  { id: 'palmIsle', name: '椰影礁', kind: 'landmark', x: 212, z: 536, built: true, blurb: '巴掌大的小岛：几棵椰子树、一把草伞，四面都是海' },
  { id: 'basalt', name: '石柱海岸', kind: 'landmark', x: -541, z: -250, built: true, blurb: '风之崖脚下几千根六角石柱：潮池里有海葵、海星和螃蟹可以蹲下来摸，站到喷泉口上会被海水托到半空' },
  { id: 'sunsetDeck', name: '落霞台', kind: 'viewpoint', x: -551, z: -156.6, built: true, blurb: '落霞步道边的看海平台：坐进大木圆环里，等太阳正好落到海平线上' },
  { id: 'shadowDial', name: '影子日晷', kind: 'landmark', x: -467.6, z: -16.8, built: true, blurb: '站到圆台正中间，你的影子就是时针，指着几就是几点' },
  { id: 'flowerGallery', name: '三角梅花廊', kind: 'landmark', x: -352, z: 172.5, built: true, blurb: '步道从十八米长的三角梅花棚底下穿过，晚上花里挂着灯笼' },
  { id: 'sealView', name: '望帆台', kind: 'viewpoint', x: -432, z: -336.5, built: true, blurb: '望帆步道最高处的观景台：两条竖起来的旧木船里可以坐，旁边有望远镜' },
  { id: 'whaleBones', name: '鲸骨长廊', kind: 'landmark', x: -247.7, z: -349.8, built: true, blurb: '一整副大鲸鱼的骨架，步道从肋骨中间穿过去，敲一敲每根都有自己的音。旁边的沙滩上每天会漂来一只瓶子' },
  { id: 'stoneRing', name: '石阵', kind: 'landmark', x: -338, z: -176, built: true, blurb: '风之崖小路边的一圈立石，石头上刻着看不懂的符号，中间的石棚底下可以坐坐' },
  { id: 'trader', name: '罗伯的货摊', kind: 'village', x: 20, z: 221.4, built: true, blurb: '红帆货郎船在这里靠岸，用沉船里的古钱能换衣帽和家具；船不在的时候，敲敲岸边的铜钟把它叫来' },
  { id: 'stoneArch', name: '石拱门', kind: 'landmark', x: -398, z: -222, built: true },
];

/** Plots for villas: about 25 m across and level within 3 m. V6 stands in a metre of water, on stilts. */
export const VILLA_SITES: (PlanPoint & { built?: boolean; blurb?: string })[] = [
  { id: 'V1', name: '湾景别墅', x: -170, z: 197, built: true, blurb: '三层的海景别墅：木梁大坡顶的挑高客厅、泳池和凉亭、观海阁酒吧、屋顶花园热水池，可以进去逛' },
  { id: 'V2', name: '椰林别墅', x: 420, z: 230 },
  { id: 'V3', name: '雨林别墅', x: 250, z: 30 },
  { id: 'V4', name: '西林别墅', x: -200, z: -30 },
  { id: 'V5', name: '崖顶别墅', x: -414, z: -180, built: true, blurb: '三层的崖顶别墅：影音室、空中酒廊、悬崖边的无边泳池，可以进去逛' },
  { id: 'V6', name: '泻湖水上屋', x: -405, z: 205, built: true, blurb: '立在泻湖里的五层茅草屋：海底玻璃房看鱼睡觉，天台有热水池和一路滑进海里的水滑梯，可以进去逛' },
  { id: 'V7', name: '悬崖小屋', x: 47, z: -331, built: true, blurb: '登顶步道边的四层木屋，悬在九十米高的崖壁外：桑拿房、玻璃地板、崖边热水池，可以进去逛' },
  { id: 'V8', name: '半山别墅', x: -54, z: -90, built: true, blurb: '山腰上的四层白墙红瓦大宅：连拱回廊、影音室、酒窖、健身水疗、泳池花园，可以进去逛' },
];

/** Good hiding places for treasure chests. */
export const CHEST_SPOTS: PlanPoint[] = [
  { id: 'islet', name: '藏宝小岛', x: -428, z: 257 },
  { id: 'lighthouse', name: '灯塔脚下', x: -392, z: 349 },
  { id: 'cave', name: '回声洞口', x: -74, z: -239 },
  { id: 'stoneHeads', name: '石人坡', x: -18, z: -309 },
  { id: 'watchtower', name: '瞭望塔', x: 146, z: -220 },
  { id: 'ropeBridge', name: '云索桥西端', x: 45.4, z: -153.2 },
  { id: 'summit', name: '望海峰顶', x: 50, z: -199 },
  { id: 'cliffs', name: '风之崖', x: -418, z: -226 },
  { id: 'pierEnd', name: '栈桥尽头', x: 252, z: 347 },
  { id: 'surfHouse', name: '浪花吧后', x: 504, z: 57.5 },
  { id: 'riverBridge', name: '木桥下', x: 100, z: 16 },
  { id: 'pavilion', name: '望海亭', x: -92, z: -118 },
  { id: 'clearing', name: '林间空地', x: -100, z: 110 },
  { id: 'northCove', name: '北岸小湾', x: -300, z: -350 },
  { id: 'ship', name: '远航号码头', x: 34.7, z: 309.2 },
];
