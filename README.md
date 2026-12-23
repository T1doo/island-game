# 海岛 · Island

一个在浏览器里玩的 3D 休闲海岛游戏。操控戴草帽的小人在一座大海岛上自由探索：沙滩、椰林、雨林、瀑布、山峰和山洞。

**在线试玩**：https://t1doo.github.io/island-game/ （需要仓库开启 GitHub Pages，来源选 `gh-pages` 分支）

## 现在能做什么（第一期）

- 在整座海岛上行走、奔跑、跳跃，海里和瀑布潭里可以游泳、下潜
- 12 个区域：月牙湾、海滩营地、翡翠泻湖、椰林、林间空地、热带雨林、瀑布潭、望海峰、回声洞、风之崖、长浪滩、老栈桥
- 昼夜循环（20 分钟一天），按 `T` 加快时间
- 小地图和大地图、区域提示
- 天气和天象：晴、多云、午后阵雨、雷雨、山间晨雾，雨后出彩虹；夜里有月亮圆缺、流星雨和会发光的海浪（见下面「天气和天象」）
- 声音：海浪、风声、雨林鸟鸣、夜晚虫鸣蛙叫、瀑布和小河都跟着位置与昼夜变化；脚下是什么就是什么声音：干沙、湿沙、草地、落叶、土路、泥地、碎石、鹅卵石、岩石、木板、浅水；穿过灌木、蕨丛和花草会有枝叶摩擦声，踩到枯枝会响；上坡蹬地、陡坡滑落、攀岩抓握、爬树蹭树皮各有声音；游泳、下潜、落水有水声；开宝箱、敲岩钉、张开滑翔伞、开关门和电灯、盖房子敲钉、甩竿收线、上菜、打鼓、放烟花、开炮、划桨、木头吱呀作响都是实录的声音，喷气背包有持续的火焰声，滑翔和高速飞行时耳边有风声；越野车、快艇和直升机用实录的引擎声，随油门变调，直升机的桨声跟着旋翼转速走；还有欢快的海岛背景音乐：白天是尤克里里、钢鼓和马林巴，傍晚以后换成慢悠悠的曲子；有人说话时音乐会自动轻一点。右下角的喇叭可以分别调节总音量、音乐、环境和音效

## 天气和天象

- 大约七成时间是晴天。一场雨现实里下两三分钟，傍晚多数放晴，晚霞不受影响。
- 五种天气：晴、多云、午后阵雨、雷雨、山间晨雾（低处浓，爬上山能看到云雾在脚下）。雨停时太阳还低，对面的天上会出彩虹。
- 夜里：月亮八天圆缺一轮，没有月亮的晚上海浪会发蓝光，有些晚上下流星雨，前一天就有居民说起。
- 下雨时：沙地、木板和屋顶变深，低处有小水洼，雨声随着你在沙滩、树林还是屋檐下而不同，长浪滩的浪更大；居民跑到棚下躲雨，鸟和蝴蝶收起来，动物到树下。屋里、洞里和车里不漏雨。
- 设置页「玩法 → 天气」：岛上的天气选「自动」或「总是晴天」，「换个天气」马上换一种。测试时网址加 `?weather=storm`（clear、cloudy、shower、storm、mist）。
- 代码：`src/world/Weather.ts` 按日子排好每天的天气，是唯一的来源，别处只读 `game.weather`（`rain`、`wet`、`kind`、`tonight`…）。`world/sky/Rain.ts` 是雨丝和水花，`world/sky/Lights.ts` 是彩虹、闪电、流星和海里的光；`render/roofs.ts` 从正上方画一张小小的高度图，凡是盖在头上的东西都挡雨，不用登记屋顶；`render/wet.ts` 让材质变湿；居民躲雨的地方在 `game/npc/shelter.ts`，说的话在 `game/npc/weatherLines.ts`。
- 检查：`tools/perf/weather.session.mjs`（换天气时没有临时编译，每帧多画多少）。

## 宝箱和道具

岛上和海底一共藏着 46 个宝箱，走到跟前按 `E` 打开。第一个就在出生点旁边的路牌下，里面有绳索枪和一张藏宝图（按 `M` 看大地图，红叉是还没开的宝箱）。越好的东西藏得越高、越难到。喷气背包和肩上的鹦鹉不用找，一开局就有。

- **绳索枪**（`3`）：准星对着岩壁、石头、树干或自己钉下的岩钉，变绿时按 `F` 或鼠标左键，把自己拉过去；途中按空格松手
- **岩钉**（`4`）：攀爬时按 `F` 钉进岩壁，靠近按 `E` 挂在上面休息，按 `R` 收回；绳索枪能从更远的地方勾住岩钉
- **滑翔伞**（`G`）：在空中打开，`W` 俯冲、`S` 拉起、`A` `D` 转向
- **喷气背包**（`J`）：起飞和降落，`W A S D` 飞行，空格上升，`C` 下降，`Shift` 加速。一开局就背在身上，不用找
- **提灯**（`L`）：天黑或者进洞时点亮，照亮脚下、草木、动物和人。走路时提在左手，要用两只手的时候挂到腰上，坐下就放在身边，划船时放在船头。也是一开局就有
- **登山手套、脚蹼**：找到就自动生效，一个让攀爬更快，一个让游泳和潜水更快
- **饰品、收藏品、老钱币**：船长帽、探险帽、王冠、羽毛头冠、墨镜、护目镜、海盗眼罩、花环和两条项链可以在“背包”里穿戴；怀表、航海日志、瓶中船等 9 件岛上收藏品摆在背包的架子上。宝箱里后来添的东西，会补发给已经打开过它的人

进度存在浏览器里，“背包”页最下面可以重新开始。手机上这些道具都有对应的屏幕按钮。

## 鱼篓、烤鱼和货郎船

- **鱼篓**：钓上来的鱼可以放生，也可以留下；“背包”里看得到每条鱼的种类和大小
- **烤鱼**：带着鱼走到篝火边，串上去慢慢烤，记得翻面；烤焦了也能吃。阿贵可以帮忙烤，陈伯、大鹏、福叔各有爱吃的鱼，猫什么鱼都爱
- **货郎船**：每隔几天，一条红帆船会停到月牙湾，船主罗伯在沙滩上摆摊；等不及就去敲摊子旁边的铜钟。他只收宝箱里的老钱币，可以换四件穿戴和八件家具，家具直接进“盖房子”（`K`）的“摆件”一栏。天黑以后他才走，过两天再来，没有时间限制

代码在 `src/game/trade/`（货物和价格在 `goods.ts`），货郎船用 `python tools/boats/build_junk.py` 生成 `public/models/junk.glb`，家具在 `tools/blender/trade_items.py`（和 `build.glb` 一起生成），上面的画由 `tools/textures/make_trade_art.py` 画出来。改了家具要重画图标：`node tools/shots/session.mjs tools/shots/build-icons.mjs "fresh&nosound&nowarm&nohud"`。

## 载具

走到旁边按 `E` 开走，停稳（直升机要先落地）再按 `E` 下来。大地图和小地图上有它们的图标，跟着实际位置走。开远了不想走回来取：回到它平时停的地方按 `E`，就能把它叫回来。

- **越野车**：月牙湾沙滩、长浪滩。`W S` 油门和倒车，`A D` 转向，空格手刹（能漂移），`Shift` 加速，`Q` 喇叭，`L` 车灯。能涉浅水，爬不了太陡的坡
- **直升机**：月牙湾停机坪、崖顶别墅旁的停机坪。空格上升，`C` 下降，`W S` 前后，`A D` 转向，`Shift` 加速。飞得低时会自己升到树冠上面，不能降在水面和树林上
- **快艇**：老栈桥、月牙湾。`W S` 油门，`A D` 转向，`Shift` 加速，`Q` 汽笛。水太浅会停住

手机上摇杆控制方向，右下角的大按钮换成手刹、上升或汽笛，旁边是加速、下降、喇叭和车灯。代码在 `src/game/vehicles/`，模型用 `python tools/blender/build_vehicles.py` 生成，再用 `node tools/vehicles/pack.mjs` 压缩；检查：`node tools/shots/session.mjs tools/vehicles/drive.session.mjs "nosound&freeze&t=10&fresh"` 和 `node tools/vehicles/phone.mjs`。

## 第一人称

- 按 P、滚轮一直拉近、手机点右上角的眼睛按钮，或者在手册的“画面”页里换；第一人称视野和走路时的起伏也在那里调。
- 代码在 `src/player/FirstPerson.ts`：镜头放在小人的眼睛上，身体和手里的东西都是真的那一套，只有头不画（影子里还有）。`HANDS` 表把每个动作的手挪到看得见的地方，新动作的手看不见时在这里加一行；`POSE_PITCH`、`LOOK_AT` 是动作开始时眼睛看哪里，`NECK` 是坐着躺着时脖子能转多远。
- 按 `E` 的互动都带一个接触点 `at`（`Offer.at`，把手、铃绳这类细东西加 `knob`），`src/player/Touch.ts` 会让手真的伸到那里，远一点就先走一步过去；不写 `at` 时手碰到提示所在的东西。双手的活用 `character.reach`，眼睛会自己看着手。
- 梯子要把横档画在哪里告诉 `route.setRungs`（或 `Climbable.rungs`），手和脚就会落在横档上。`ctx.face(yaw, pitch, beside)` 里的 `beside` 只在第三人称里把镜头转到侧面。
- 走、跑、跳、下落、落地时双手在哪里、手指怎么弯，还有脚步、落地、转头在画面里的轻重，都在 `src/player/Stride.ts`（`WALK`、`RUN`、`LEAP`、`FALL` 各写手在身后和身前两个位置）；设置里关掉起伏时眼睛不动，手照样摆。`character.fingers(side, curl, weight, loose)`：`curl` 0 是摊平，1 是握着棍子，2 是握紧的拳头，`loose` 让空手的手指自然地一根比一根弯。
- 单独看一个动作：`/tools/characters/stage.html?act=fish&fp=1&times=0.3-12:9&cols=3`。
- 检查：`node tools/shots/session.mjs tools/firstperson/check.session.mjs "fresh&nosound&give&nowarm&t=10"`；所有动作一个个做一遍，看有没有挡住眼睛、手不见了：`node tools/shots/session.mjs tools/firstperson/poses.session.mjs "fresh&nosound&nowarm&nohud&t=10"`；从外面看永远是完整的人（一个个活动里打开手册再关上）：`SIZE=320x180 node tools/shots/session.mjs tools/firstperson/head.session.mjs "fresh&nosound&nowarm&nohud&t=10"`；手机的眼睛按钮在 `tools/shots/touch.mjs` 里。
- 头画不画由 `first.through()` 每帧决定一次，只看镜头是不是在眼睛的位置；新玩法要用自己的镜头时直接移动镜头就行，不用管头。

## 手账和相机

- **相机**：按 O，或者点手机右上角的相机按钮。WASD（手机用摇杆）走动，鼠标（手指）转向，滚轮（双指）变焦，点人就对焦到人。底下（手机在右边）是取景、滤镜、虚化、动作和自拍，按 F 或点大圆钮拍照，可以定时。镜头里的居民和伙伴会看过来。画幅有横、竖、方几种，照片长边 2160 像素（手机 1600）。
- **手账**：手册里的“手账”页。去过的地方、认识的人、动物、鱼、海里和沙里的发现、宝箱、最好成绩各是一章；没见过的只有剪影。照片墙里点开一张可以写一句话、存到设备、做成明信片。山顶木框拍的照片也会贴进来。
- 手账只读各系统自己的存档，从不改写；它自己只记每张邮票第一次出现的日子（`island.journal.v1`）。照片在 IndexedDB（`src/game/photo/Album.ts`），不占 localStorage。安卓应用里由外壳的 `Photos` 插件存进相册（`src/game/photo/save.ts`）。
- 给手账加一章：`game.journal.add({ id, title, icon, say, stamps, marks })`，现有的七章都在 `src/ui/journal/sections.ts`。
- 邮票上的图是从游戏里拍的：开着开发服务器运行 `node tools/journal/shoot.mjs`，再运行 `python3 tools/journal/pack.py`。加了地方就在 `tools/journal/views.mjs` 里给它写一个角度；加了居民、动物、鱼不用写。没有图的邮票会退回图标，不会出错。
- 检查：`node tools/shots/session.mjs tools/journal/check.session.mjs "nosound&t=10&freeze&nowarm"`（旧存档、拍照、重开游戏）；真正按开始按钮进打包好的游戏：`node tools/journal/start.mjs`（加 `phone` 是手机）。
- 重做了一个地方以后，只重拍它的邮票：`node tools/journal/shoot.mjs views <地点 id>`，再运行 `pack.py`，其他图会原样留着。

## 大船和小帆船

出发点往东走几十米，沙滩上伸出一座长木码头「远航号码头」（地图上有标记），尽头停着三桅帆船**远航号**，两边系着七条小帆船。

- **远航号**：从舷梯走上去，甲板、船尾楼、船长室和下面的炮舱都能逛，椅子能坐，吊床和船长的床能躺，船钟能敲，侧支索能爬到桅盘上看海。走到舵轮前按 `E` 掌舵：`W` 升帆，`S` 收帆，`A D` 转舵，空格自动靠岸。松开舵轮船会自己绕岛航行，可以在甲板上随便走
- **开炮**：走到炮后面按 `E`，移动鼠标瞄准，空格开炮，海上有五个靶子
- **小帆船**：走到船边按 `E` 上船。`W` 拉帆，`S` 减速倒退，`A D` 转舵，`Shift` 压舷加速。穿过橙色浮标的起点门就开始绕标计时，最好成绩会记下来

手机上摇杆控制帆和舵，按钮换成「靠岸」「开炮」「压舷」「下船」。代码在 `src/game/sail/`，模型用 `python tools/boats/build.py` 生成 `public/models/sail.glb`，再用 `tools/villa/pack.mjs` 压缩（生成完会打印命令）。

## 茶山小火车

一条 370 米的窄轨铁路，从渔村出发，走木栈桥过河，翻过茶山，到长浪滩，一共三座车站。司机秦姐自己会开，在每站停一会儿再走；站台上摇铜铃，她就开过来。

- **坐车**：从站台或者踩着车边的踏板上去，在车厢里随便走，走到座位边按 `E` 坐下；最后一节是敞开的观景台
- **自己开**：上火车头，站到右边按 `E`。`W` 开大汽门，`S` 关小，空格刹车，`R` 换前进后退，`Q` 汽笛，再按 `E` 交还司机。靠近终点或者有人站在铁轨上，秦姐会帮忙刹车
- **烧火**：站到炉子前按 `E` 铲一锹煤。炉火旺，汽压才足，上坡才有劲；煤和水用完了，回渔村站的煤台和水塔加
- **纪念戳**：每座车站的窗口都能盖戳，领一张当天的车票

手机上用摇杆开汽门，按钮是「刹车」「汽笛」「后退 / 前进」。线路的全部数字在 `src/world/rail/line.ts`（弯道、坡度、车站、桥），路基、轨道和栈桥在同一个文件夹里现场铺；火车的行驶、时刻表和操作在 `src/game/rail/`。车站模型：`python tools/blender/build_rail.py`，再用 `squeeze.mjs` 压缩。火车模型：`python tools/blender/build_train.py`，再用 `node tools/vehicles/pack.mjs <生成的文件> public/models/train.glb` 压缩；单独看：`/tools/vehicles/preview.html?kind=train&car=loco`（`tender`、`coach`、`obs`）。

## 海风足球馆

出生点沿沙滩往西走约 100 米，是一座拱顶的室内足球馆（大门朝东，朝海的一面是玻璃门和木平台）。里面有草皮球场、八排看台、更衣室、前台大厅，看台两边的楼梯通到二楼的两个休息廊。

- **带球**：走近足球就会带着走；**射门**：按住 `F` 或鼠标左键蓄力，松开出脚，力气越大球越高，太满会飞过横梁；轻点一下是传球。手机上是「射门」按钮，按住时滑动手指可以微调方向
- **点球大战**：站到东边罚球点按 `E`，和海鸥队各罚五脚，平了就突然死亡；连胜越多，守门员越厉害
- **限时打靶**：站到西边罚球点按 `E`，60 秒内打球门里的靶子，边角的分数高，连中有加倍
- 墙上的大屏幕实时显示比分、时间和纪录（保存在浏览器里）

代码在 `src/game/football/`，球馆的尺寸写在 `pitch.ts`，要和 `tools/villa/villa_foot.py` 开头的常数一起改。

## 动物

岛上有 14 种动物，白天各忙各的，夜里大多睡觉。走近了按 `E` 互动，手机上点「互动」。第一次真正看清一种动物时会有提示，它会叫一声、冒出小爱心，记在浏览器里。

- **伙伴**：红色金刚鹦鹉、小柴和小猫从一开始就跟着玩家，在手册的“背包 · 伙伴”里可以分别打开或关掉。它们跟着玩家去所有地方：
  - 走路、上楼梯、过木板路、进屋和进山洞：平时在玩家前后左右随意跑；路窄（栈道、吊桥、楼梯）时排成一队跟在身后，不踩出边缘，玩家往回走就在前面带路；直路走不通时踩着玩家的脚印走
  - 停下来时自己找事做：小柴摇尾巴、挠痒、歪头、握手、追尾巴、打滚，小猫洗脸、舔毛、踩奶、扑跳、伸懒腰，两个都会在附近闲逛，久了趴下睡觉；小柴上岸后会抖水
  - 飞行和滑翔：小柴和小猫各背一个迷你喷气背包，在旁边一起飞，鹦鹉自己飞
  - 游泳：小柴刨水，小猫怕水，坐在小黄鸭游泳圈里；玩家潜下去时它们在水面等，鹦鹉在头顶盘旋
  - 开车、直升机、快艇、小木船、小帆船和热气球：跳上来坐在旁边
  - 攀岩、滑索、吊篮和冲浪：跟不了，等玩家到了再从后面跑上来
- **金刚鹦鹉**（红色和蓝黄色）停在屋顶、大石头和椰子树上，成群飞过。喂一根香蕉，再按一次就会停到肩上（自己的鹦鹉在右肩，请来的在左肩）；挥手（`V`，手机在「动作」里）送它回去
- **山羊**在风之崖和山上，**小猪一家**在林间空地和雨林，**鸡**在风车门前的空地和渔村，**火烈鸟**在西边的浅滩，另外还有**兔子、陆龟、楔齿蜥**
- 包里有香蕉或椰子时，山羊、猪、鸡会围过来讨吃的。跑得太快会吓跑胆小的

代码在 `src/fauna/`：`table.ts` 是种类、习性和住处，`motion.ts`、`birds.ts` 用代码算每一步的动作，`Kind.ts` 把同一种动物合成一次绘制，`Parrots.ts` 管鹦鹉，`Pals.ts` 管跟着玩家的小柴和小猫，`acts.ts` 是狗和猫的待机动作（`/tools/fauna/preview.html?cells=dog,act=scratch,t=1.5` 可以单独看），`gear.ts` 是它们的项圈、喷气背包和游泳圈，`yards.ts` 在小动物的家周围踩出短草和泥地（加新的家时自动生效），`seats.ts` 是它们在每种车船上坐的位置（加一种车船时要补一行）。加一种动物要在 `tools/fauna/animals.py`、`species.ts` 和 `table.ts` 里各加一项。

## 别墅

月牙湾西端的椰林里有一座三层的「湾景别墅」（出生点沿沙滩往西走约 150 米，地图左下方）：大坡木瓦屋顶下是挑高的玻璃客厅和木梁天花，一层还有带早餐角、咖啡台和酒墙的开放式厨房、餐厅、书房、客房，二层三间卧室和带浴缸的主卧套间、衣帽间、海景阳台，三层是观海阁（吧台、台球桌、茶室）和屋顶花园（火盆、躺椅、热水池）；屋外是泳池露台和一座木凉亭。

半山腰的登顶步道旁是四层的「半山别墅」（地图上在月牙湾正北的山坡上）：白墙红瓦、连拱回廊和蓝色百叶窗。一层是大厅、带壁炉的大客厅、餐厅、花砖厨房和书房，二层两间套房、家庭起居室和宽露台，三层是主卧套间和屋顶小花园；往下一层是星空影音室、台球厅、酒窖、健身房和水疗室，门外就是泳池花园。

岛西北的风之崖顶上是三层的「崖顶别墅」（沿去风之崖的小路走到观海亭，再往西 40 米）：一层是大客厅、餐厅、厨房、影音室和客房，二层三间卧室加家庭起居室，三层是空中酒廊（吧台、钢琴）和主卧套间；每层都有面海的阳台，屋前的无边泳池直接架在悬崖边上。

西边泻湖里立着「泻湖水上屋」（沿湾景别墅前的沙滩一直往西，上木栈道）：高脚柱撑起的茅草大屋，从海底到天台一共五层。最底下是玻璃拱顶的海底厅，躺在床上看鱼和珊瑚；往上是酒窖、挑高客厅（地上有一块看得见海水的玻璃）、餐厅和厨房，二层是书廊和主卧套间，天台是茅草顶下的酒吧、秋千床、热水池，还有一条水滑梯直接滑进泻湖。旁边的客房楼上是水疗室，甲板上有泳池、吊在水面上的网床和下海的台阶。

五座别墅、望潮餐厅和长浪滩酒店里都有一架三角钢琴：走到琴凳边按 `E` 坐下，再按 `E` 弹一首（茉莉花、致爱丽丝、卡农、小星星、C 大调前奏曲、裸体歌舞第一号，接着按就换下一首）；按 `R` 自己弹，电脑上用字母键（`Z` 到 `M` 是中音区，`Q` 到 `I` 高八度，左右方向键换音区，空格弹完了），手机上直接点屏幕上的琴键，可以几个手指一起按。
能弹的乐器：营地篝火边有吉他，月牙湾的漂流木旁有尤克里里，长浪滩浪花吧的露台上有木琴和钢鼓。走近按 `E` 拿起来，再按 `E` 弹一首（换一首也是 `E`），按 `R` 自己弹：吉他和尤克里里可以用数字键换和弦扫弦，也可以像木琴、钢鼓那样按简谱一个音一个音弹。左手按的弦和品、右手拨的弦、槌子落下的地方都和听到的音一致。吉他和尤克里里弹过一次就归玩家，之后随时按 `I` 拿出来，坐着站着都能弹。代码在 `src/game/music/`，摆放位置在其中的 `spots.ts`。

登顶步道的北坡上挂着「悬崖小屋」：四层的落叶松木屋，后半截坐在岩石上，前半截由钢架斜撑挑出九十米高的崖壁。一层是厨房、餐厅和挑空到屋脊的客厅（壁炉、吊椅、整面山墙的玻璃），二层卧室像看台一样俯瞰客厅，阁楼是天窗下的两张矮床；沿室内楼梯往下，悬在空中的底层有吧台、桑拿房、一块能看到脚下海面的玻璃地板和崖边热水池。源码在 `tools/villa/villa_c.py`、`villa_c_rooms.py`、`cabin.py`。

- 走到门前按 `E` 开门、关门，玻璃推拉门也一样；楼梯可以直接走上二楼。
- 沙发、椅子、吧凳、琴凳可以坐，床、躺椅、浴缸可以躺，都是走近按 `E`。
- 电视：站到电视跟前（1.5 米内、面朝屏幕）按 `E` 打开节目单，用方向键、鼠标或手指选台。坐着时、站在沙发前时 `E` 都不管电视。
  - **海岛台**是游戏自带的三部短片，不用网络，放着就能在屋里走动。
  - **直播台**是真的电视台：排在最前面的是 B 站上的官方直播间：央视（CCTV-13 新闻频道全天都有，其他有节目时才开播）、各地卫视和国家地理的慢直播；后面的中文台、国际台和风景台放的是各台在 YouTube 上的官方直播。选了台才开始下载。镜头会走到电视跟前，直播正好贴在屏幕上。B 站的台点“边走边看”就留在电视上继续放，走远了声音变小，听不见以后自动停；YouTube 的台点“离开”就停（它不许播放器前面有任何东西）。收不到时会说明原因，换成海岛台。
  - 台的名单在 `src/game/tv/stations.ts`，只收电视台自己的频道和直播间，用平台自己的嵌入播放器，不转播、不抓信号。`node tools/tv/check.mjs` 逐台检查现在能不能放（YouTube 的直播编号偶尔会换）；`node tools/shots/session.mjs tools/tv/play.session.mjs "nosound&freeze&t=10&fresh"` 把整个流程走一遍，前面加 `PHONE=1` 测手机版。`room.session.mjs` 测边走边看，`reach.session.mjs` 查每台电视的 `E` 范围，`sets.session.mjs` 查每台电视的画面位置。
  - 边走边看的做法：播放器放在画布下面，按电视的位置变形；电视屏幕在画布上是一个透明的洞（`Post.hole`、`Tv.place`），所以人和家具能挡住画面。画布因此带透明通道，截图时正在直播的屏幕是空的。
- 天黑后灯会自己亮；墙上的开关可以手动开灯、关灯。
- 泳池可以游泳。

## 餐厅

月牙湾东头的沙滩上有一座三层的「望潮餐厅」（出生点沿沙滩往东走约 170 米，去老栈桥的小路南边），木平台伸到海面上：

- 一楼是大堂、吧台、挑高的用餐大厅、卡座、能看见里面的后厨和海上木平台的露天座；二楼是回廊雅座、酒墙、海景阳台和「听涛」「观海」两间包间；三楼是钢琴酒廊和两面露台；屋顶是露台酒吧，有烧烤台、火盆、躺椅和望远镜。
- 在桌边或吧台边坐下（走近椅子按 `E`），再按 `E` 打开菜单：按数字键选一份吃的、一杯喝的，按 `E` 下单。菜上桌后按 `E` 一口一口地吃喝：盘里的菜会一块块变少，杯里的饮料会慢慢见底；吃完过一会儿盘子会被收走，可以再点。
- 餐厅大厅、露天座和包间是餐厅菜单，吧台、高脚桌和屋顶是酒水单。按移动键随时起身。

餐厅西边的山坡上是三层的「山茶咖啡馆」（从去老栈桥的小路拐上花园石阶）：一层是咖啡长吧台和拱窗大厅，二层是围着中庭的书房，三层是茶室，每层都有露台，楼顶是花园和秋千椅。点餐和餐厅一样，菜单是咖啡、茶和甜点。源码在 `tools/villa/villa_cafe.py`、`villa_cafe_rooms.py`，只有它用的家具在 `cafe_items.py`。

东岸的丘陵上是茶山和「云岫茶舍」（从林间石路的岔口往南，或者从海边那头沿石阶往上）：六层石砌梯田种着一垄垄茶树，可以双手采一芽两叶，五把装满茶篓；茶馆西侧的炒茶间把鲜叶下锅翻炒，火候决定炒成绿茶、乌龙、岩茶还是炒焦；坐到茶台前拨茶、注水、等茶色变深、出汤、分杯，每一泡能喝三道；二楼看得见海，窗边的古琴能弹两首曲子。

长浪滩上还有三层茅草顶的「冲浪小屋」，旁边连着圆顶的「浪花吧」：楼下卖板、修板，外面的木平台上能冲脚、晾板，二楼是客厅和看浪的阳台，顶层是阁楼。吧台前坐下按 `E` 点椰子和鸡尾酒，用的是酒吧那份菜单。

海滩营地后面是「篝火木屋」：一座三角大木屋，石砌壁炉从客厅一直通到屋顶，二层是卧室和挑空走廊，三层阁楼的床正对着天窗。东侧是带柴火炉的户外厨房和长桌，门前的石板圈里是营火和半圈木长椅。

登顶步道边的林间空地上是「林风阁」：重檐瓦顶的两层木阁，门前一条开满三角梅的花架通到步道。楼下是柴火厨房和长桌，楼上四张棋桌，能下中国象棋、国际象棋和五子棋。源码在 `tools/villa/villa_grove.py`、`villa_grove_rooms.py`，匾额、对联和石凳在 `shore_items.py`。

冲浪沙滩上是四层的「长浪滩酒店」，大门朝海：一层是挑空大堂、前台、早餐厅和海岛小店，二、三层各有四间带阳台的客房，三层中间是游戏室（台球、桌上足球、飞镖），四层是两间海景套房和观景酒廊，屋顶是酒吧和凉棚，门前是泳池和沙滩躺椅。早餐厅和屋顶酒吧都能点餐。源码在 `tools/villa/villa_hotel.py`、`villa_hotel_rooms.py`、`hotel_items.py`。
- 手机上：点「互动」坐下和打开菜单，直接点菜名，再点「下单」。

### 浴室

别墅、餐厅、咖啡馆、酒店、冲浪俱乐部、篝火木屋和足球馆里的浴室都能用，走近按 `E`（手机上点「互动」）：

- 淋浴间：走进去、开水、冲澡，热气慢慢升起来，玻璃会起雾、挂水珠；再按 `E` 关水，或者按移动键直接出来
- 浴缸：先放热水（边放边起泡沫），然后泡进去，`E` 捏一捏小黄鸭；出来以后水会自己放掉
- 洗手台：洗洗手；马桶：坐一下、冲水
- 衣服一直穿在身上；第一人称里手会真的去拧龙头

代码在 `src/game/bath/`：`fittings.ts` 按家具名（`shower*`、`bathtub`、`vanity*`、`toilet`）在每栋房子里找到它们，水从哪里出、手放哪里都写在 `FORM`，和模型 `tools/villa/bath_items.py` 一一对应，改一边要改另一边；`Baths.ts` 是过程，`water.ts` 是水、雾、泡沫和水珠的着色器，`BathSound.ts` 是声音。新房子只要摆上这些家具就能用；淋浴间的入口在侧面（`shower`、`shower_s` 在 -x 一侧，`shower_w`、`shower_sw` 在 +x 一侧），不要让入口对着墙。

### 台球、桌上足球和飞镖

酒店三层的游戏室里三样都能玩，湾景别墅和半山别墅的球台也是同一张。走近按 `E` 开始，再按 `E` 离开；每次开始都是重新摆好的一局，战绩会留着；对手由电脑来当，赢得越多它越认真。

- 台球（八球）：左右移动鼠标瞄准，白线是白球的去向和目标球的方向；按住左键（或空格）蓄力，松开出杆，`C` 取消；上下移动鼠标从贴着球杆一直看到俯视；`R` 换杆法（跟进、定住、拉回）。摆白球时移动鼠标，点击放好
- 桌上足球：上下移动鼠标（或 W S）推拉杆子，点击踢球，先进 5 球获胜
- 飞镖（301）：移动鼠标瞄准，按住左键稳住手，圈最小的时候松开；从 301 往下扣，正好扣到 0 获胜，扣过头这一轮不算
- 手机上滑动屏幕瞄准或推杆，大按钮蓄力、踢球、出镖，台球多一个杆法按钮

代码在 `src/game/parlour/`：`pool.ts`、`foos.ts`、`board.ts` 是物理和规则（不依赖画面，可以单独跑），`Billiards.ts`、`Foosball.ts`、`Darts.ts` 是画面和操作，`Parlour.ts` 按家具名（`billiard_table`、`table_football`、`dartboard`）给每栋建筑配上游戏，新建筑摆上家具就能玩。会动的零件在 `tools/villa/games_items.py`，用 `build_kit.py --own games` 打包成 `games_kit.glb`。

### 象棋、国际象棋和五子棋

林风阁楼上、长浪滩酒店、山茶咖啡馆的露台和篝火木屋都有棋桌，走到凳子边按 `E` 坐下，每次都从开局摆好的样子开始，你先走，再来一局时换对方先走。

- 移动鼠标（或 `W A S D`）选棋子，点击拿起，亮起的点是能去的地方，再点击放下；点原处放回。`R` 悔棋，空格再下一局，按 `E` 起身
- 手机上直接点棋子、点落点，五子棋点两下落子；另有「悔棋」按钮
- 规则完整：象棋的蹩马腿、塞象眼、将帅不照面、长将判负，国际象棋的王车易位、吃过路兵、升变（自动成后）、逼和、三次重复；被将军时会提醒
- 赢了，下一局对手会想得更深；输了会放松一点。悔过棋的那一局不算连赢

规则和棋手在 `src/game/parlour/chess/`（不依赖画面，对手在 Web Worker 里想，最多两秒），画面和操作在 `BoardGame.ts`。摆上家具 `xiangqi_table`、`xiangqi_stone`（户外石桌）、`chess_table`、`gomoku_table` 就能玩；棋盘尺寸在 `tools/villa/games_items.py` 的 `BOARDS` 和 `BoardGame.ts` 的 `FORM` 里，要一起改。



| 按键 | 作用 |
| --- | --- |
| W A S D | 移动 |
| Shift | 奔跑（水里是快游） |
| 空格 | 跳跃 |
| 鼠标 | 转动视角（点击画面锁定鼠标，Esc 释放） |
| 滚轮 | 镜头远近，一直拉近就进入第一人称 |
| P | 第一人称 / 第三人称（手机上是右上角的眼睛按钮） |
| E | 互动：开宝箱、爬树、摘果子、坐下 |
| 3 / 4 | 拿出或收起绳索枪 / 岩钉 |
| F 或鼠标左键 | 使用手里的道具 |
| G | 空中打开或收起滑翔伞 |
| J | 喷气背包起飞 / 降落 |
| L | 点亮 / 收起提灯；在车船和直升机上是车灯 |
| C | 游泳时下潜；飞行时下降 |
| M | 大地图（再按一次或 Esc 关闭；点右上角的小地图也能打开） |
| T | 加快时间 |
| H | 显示或隐藏操作说明 |
| F3 | 帧率 |
| N | 静音 |

## 回声洞

山体里的洞穴，七个洞口：半山腰的大洞口、北面海滩的潮音洞、东坡、松林、山涧、峰顶的天井，还有一个藏着没在地图上标。洞里有路牌、火把和四架梯子，进洞后有一只萤火虫跟着照路。

- 路线、房间、水面、水晶和路牌都写在 `src/cave/plan.ts`；洞的形状是一个距离场（`field.ts`），烘焙和游戏里的碰撞、镜头用的是同一份。
- 改了路线、形状或灯光后要重新烘焙，约 35 秒，结果写进 `public/data/cave.dat`。需要一个装了 `meshoptimizer` 的目录：
  `ASSET_TOOLS=<目录> node --experimental-strip-types tools/cave/bake.mjs`
- 烘焙后检查通道坡度、净高、洞口有没有破面：`node --experimental-strip-types tools/cave/check.mjs`
- 手机端检查（先开 `npm run dev`）：`node tools/cave/touch.mjs`
- 钟乳石、石柱、石幔、流石、水池、碎石、树根：每条洞道的特色和密度写在 `plan.ts` 的 `dress`，模型在 `forms.ts`，编号和哪些会挡人在 `formtable.ts`，摆放由烘焙决定（会避开走道、梯子、火把、路牌和 `clear` 里的宝箱位置；挡路会报警）。洞道两侧的壁龛是 `bays`，岩画在 `murals.ts`。往洞里放新东西时，把位置加进 `clear` 再烘焙一次。
- 洞里的灯全部是烘焙好的，不用实时光源；会动的东西（瀑布、滴水、火星、微尘）在 `src/cave/fx.ts`，都在着色器里算。

## 岛上的居民

岛上住着三十二个人：集市的海婶、烤鱼的阿贵、栈桥上钓鱼的陈伯、泻湖边画画的米朵、沙滩上挖隧道的豆豆和小鱼儿……每个人有自己的长相、手艺、口头禅和一天的作息，天亮出门，天黑到篝火边坐坐，然后回屋睡觉。走近了他们会打招呼，熟人之间会互相搭话。用动作轮盘做动作，附近的人会回应：挥手会回礼，后空翻有人鼓掌，跳舞有人跟着跳，击掌时最近的人会走过来和你对上手。

走到面前按 E（手机点「互动」）就能聊天：可以选话题，也可以打字；可以问路（“瀑布怎么走”“大鹏在哪里”），问到的地方能直接标到地图上；摘来的椰子香蕉可以送人。

- 人物和台词：`src/game/npc/cast.ts`；长相和作息：`people.ts`；地点：`Spots.ts`；衣帽和道具：`wear.ts`（模型 `tools/blender/scenery_npc.py`，单独重建用 `python tools/blender/build_scenery.py npc.glb`）。
- 餐厅、咖啡馆和长浪滩酒店都有员工：站在哪、服务员走哪条线写在各自 `public/villa/*.json` 的 `staff` 里，人在 `people.ts` 里用 `post` 对上岗位；点餐后服务员会端着托盘送到桌边。
- 居民之间的对话在 `chatter.ts`，所有人都可能说的话在 `common.ts`，对玩家动作的回应在 `react.ts`。
- 配音：`Voices.ts` 播放 `public/audio/voice/` 里事先录好的台词，没有录音的句子只显示文字；录音工具和说明在 `tools/voices/`。
- 走路：`Nav.ts` 在半米的格子上找路，用的是和玩家脚下一样的地面和碰撞，新盖的东西会自动绕开。
- 只有近处的几个人画完整模型，远处和影子用 `farModel.ts` 的简化模型。
- 预览：`npm run dev` 后打开 `/tools/characters/islanders.html`。
- 接大模型：接口已经留好，兼容 Anthropic 和 OpenAI 两种格式，key 只放在后台，见 [server/npc-chat/README.md](server/npc-chat/README.md)。没接的时候用写好的台词。

## 大地图

按 M 铺开一张手绘风格的海岛全图：

- 拖动地图，滚轮（手机上双指）缩放；W A S D 或方向键也能移动，空格回到自己的位置。
- 标出了每条路线（登顶步道按实际走法画，带梯子和云索桥）、各个区域的名字、所有能去的地点，以及宝箱：没打开的是“?”，拿到藏宝图以后才会显示。
- 点一个图标看介绍、海拔和离你多远；“设为目的地”后，小地图下面会出现一个随镜头转动的箭头和距离，走到就自动取消。
- 去过的地点图标会变成实心，左上角记着去过几处、开了几个宝箱。
- 图例里点一条路线，会把整条路线放到画面中间。

地图上的地点、路线名和区域名都来自 `src/world/plan.ts`，`built: true` 的才会画出来；宝箱来自 `game.chests`。往 `plan.ts` 里加东西，地图会自己跟上。底图（水彩海陆、等高线、陡崖笔触、每一棵树）是游戏启动时在后台线程里按烘焙好的地形现画的，重新烘焙地形后不用做任何事。

地名用的两套字体在 `public/fonts/`：楷体收了 3755 个常用字，新地名不用重做；毛笔字只收了区域名和界面用到的字，加了新的区域名后运行一次 `python tools/map/build_fonts.py`。

检查：`node tools/shots/session.mjs tools/shots/atlas.session.mjs "nosound&freeze"`（电脑），`node tools/shots/session.mjs tools/shots/atlas-phone.session.mjs "nosound&freeze"`（手机）。

## 手机上玩

用手机浏览器打开同一个网址，横屏玩。竖着拿手机时会提示转过来；安卓上点提示里的按钮会直接全屏并转成横屏。iPhone 的 Safari 不能从网页里全屏，可以用“分享 → 添加到主屏幕”，从桌面图标进入就是全屏。

| 操作 | 作用 |
| --- | --- |
| 左下角摇杆 | 移动（推一点慢走，推到底正常走；按在左半屏任意位置都行） |
| 在其余屏幕上滑动 | 转动视角 |
| 两指捏合 | 镜头远近 |
| 跳 | 跳跃；攀爬时松手；在水里变成“潜”，按住下潜 |
| 跑 | 点一下开始奔跑，再点一下停 |
| 互动 | 可以互动时出现：爬树、摘果子、坐下 |
| 动作 | 打开动作轮盘，左右换页，点一下就做；右边是喝椰子、吃香蕉、盖房子 |
| 翻滚 | 奔跑时出现，向前翻滚；蹲着走时变成「起身」 |
| 右上角小地图 | 点一下打开大地图，双指缩放，点图标看介绍 |

手机上画质默认从较低的一档起步，帧率够就自动升档，也可以在设置的“画面”里手动选（见下面“流畅度”）。

**给新玩法加手机按钮**：触屏按钮只是替键盘按键，所以先按键盘做好功能，再加一行：

```ts
game.touch.addButton({ id: 'glide', label: '滑翔', code: 'KeyG', mode: 'hold', show: () => hasGlider });
game.touch.addAction('钓鱼', 'KeyF');     // 出现在“动作”列表里
```

`mode` 可以是 `tap`（点一下）、`hold`（按住）、`toggle`（开关）。屏幕下方提示里的按键名会自动换成手机上的说法（规则在 `src/ui/Touch.ts` 的 `REWRITE`）。检查手机版：`node tools/shots/touch.mjs`（模拟手机触屏，跑一遍所有操作并截图）。

## 安卓安装包

安卓手机可以直接装成一个应用：下载 [haidao.apk](https://github.com/T1doo/island-game/releases/download/android/haidao.apk)，点开安装（第一次会问是否允许安装“未知来源”的应用，选允许）。需要 Android 8 或更新的系统。

- 游戏文件都装在手机里，没有网络也能玩；始终横屏、全屏、不熄屏。
- **自己更新**：每次打开时，应用会问一下在线版现在是哪一版。有新的就只下载变了的文件（通常几 MB），校验后直接进入新版本，不用重新安装。网络慢可以点“先玩，稍后再更新”，下载好以后屏幕上方会出现一个“重启生效”的按钮，不点的话下次打开时生效。
- **存档在手机上**：背包、宝箱进度、角色和设置都保存在应用自己的数据里，更新和重新安装（覆盖安装）都不会丢；卸载应用才会清掉。应用里的存档和浏览器里的存档是分开的。
- 返回键先关掉打开的地图或手册；什么都没开时连按两次回到桌面。

怎么做的：`android/` 是一个 [Capacitor](https://capacitorjs.com/) 外壳，里面装着和网页版完全相同的构建结果。`npm run build` 的最后一步（`tools/app/manifest.mjs`）会写一份 `app-manifest.json`，列出每个文件的 SHA-256；安装包里带一份，在线版也有一份。应用启动时比较两份清单（`android/app/src/main/java/.../update/`，网页这边是 `src/app/AppShell.ts`），把没变的文件从手机上已有的那份复制过来，变了的从在线版下载，全部校验通过后才切换。新版本连续三次没能完整加载就自动退回安装包自带的那一版，不会再试那一版。

- 本地构建：装好 JDK 21 和 Android SDK 后，`npm run android && cd android && ./gradlew assembleRelease`（Capacitor 的命令行需要 Node 24）。
- `.github/workflows/android.yml` 在每次推送到 `main` 时构建安装包并更新 `android` 这个 Release，所以下载地址固定不变。
- 安装包用仓库里的 `android/app/sideload.keystore` 签名。它是故意放进仓库的：安卓只允许用同一把钥匙签名的安装包覆盖安装，换了钥匙就得先卸载，存档也就没了。它只用于直接分发的安装包，以后上架应用商店要另用一把不公开的钥匙。
- 网页代码开始依赖外壳里的新东西时（比如加了新的原生功能），把 `android/shell-version` 里的数字加一。旧外壳看到在线版要求的数字比自己大，就不会拿这次更新，而是提示玩家下载新的安装包。
- 应用图标、启动底色和启动画面是同一套傍晚的画面，见下面“启动画面”。底色写在 `android/app/src/main/res/values/ic_launcher_background.xml`、`capacitor.config.json`、`manifest.webmanifest`、`index.html` 和 `island.html`，要改一起改。

## 外层页面和岛

`index.html` 是外层页面，岛（`island.html`）在它里面的一个框（iframe）里运行。这样以后坐船去第二座岛时，可以把整座旧岛拿掉，内存全部还回来，而全屏、声音和安卓应用的连接都留在外层，不会断。

- 岛里的代码要用全屏、横屏锁定、键盘锁定、屏幕键盘占的高度（`visualViewport`）或安卓的 `Capacitor` 时，一律通过 `src/app/host.ts` 的 `host`，不要用 `window`。在 `host` 上加监听时带上 `{ signal: whileHere }`，否则岛拿掉后内存还不回来。
- 样式里避开手机挖孔要写 `var(--inset-left, env(safe-area-inset-left))`（上下左右同理）：框里的页面读不到 `env()`。
- **退路**：岛没有回应、加载出错，或者连续两次没加载完，就自动打开不带外层的 `island.html`，一天之内都这样。要整个关掉外层，把 `index.html` 里的 `SHELL` 改成 `false`。
- 测试脚本：带 `?auto` 或 `?noshell` 时直接打开 `island.html`，和以前一样。像玩家那样启动的脚本用 `tools/app/frame.mjs` 的 `island(page)` 找到岛所在的页面。
- 检查：`GAME_URL=… node tools/app/shell.mjs`，可以只跑 `quick`（退路，不到半分钟）、`play`（真实启动）或 `swap`（换两次岛，看内存）。

## 启动画面

画面是游戏自己拍的：傍晚从海上看海岛，远航号单独抠出来，随着加载进度从太阳前面驶向码头。`island.html` 里已经有主画面、标题和第一行文字，脚本还没到就能看见；`src/ui/splash/Splash.ts` 管进度、轮换的地点介绍和开始按钮；`sea.worker.ts` 在后台线程里让海面起伏、云慢慢飘，所以页面忙着加载时也不卡（没有显卡时自动不开，保持静止画面）。其余动画只用 `transform` 和 `opacity`。

```bash
node tools/splash/shoot.mjs            # 从游戏里拍原图 → shots/splash/（需要先 npm run dev，约 1 分钟）
python3 tools/splash/build.py          # 调色、抠船、遮罩、标题、字体、应用图标（需要 pillow numpy fonttools brotli）
python3 tools/splash/build.py font     # 改了启动画面上的文字后，只重做字体子集
node tools/splash/look.mjs             # 不加载游戏，直接看各种屏幕下的样子 → shots/
```

新增地点后，可以在 `Splash.ts` 的 `LINES` 里加一句。

## 流畅度

画质默认是“自动”：帧率不到 50 就一级一级往下调，够 57 再往回升。顺序按开销排：先降阴影贴图的精度（一帧里最贵的一块，影子略软一点最不容易看出来），再缩短草木画成完整模型的距离，最后才降清晰度。升不上去的档位隔一阵才再试，间隔越来越长，上次稳定的档位会记住。快慢按两秒里中间那一帧算（`src/render/pace.ts`），所以载入时偶尔停一下不会降画质；开场十几秒里只有一直很慢才降，也不往回升。阶梯在 `src/game/Game.ts` 的 `qualityLadder`。

几条要守的规矩：

- **每次合并前都要真的开始一次**：`GAME_URL=… node tools/perf/start.mjs`（手机加 `PHONE=1`，第一次来玩加 `NEW=1`）。它像玩家一样点“开始探索”，让浏览器自己一帧帧跑；别的脚本用 `auto=1&manual=1` 手动走帧，看不到只有真正开始时才会出的错。
- 某个系统出错时，`src/core/guard.ts` 只停下那个系统，在控制台报告一次，其余照常运行；连续出错的会休息 5 秒再试。直接挂在 `Game` 上、每帧调用 `update` 等方法的新系统会自动受到保护。
- 植物（`src/world/Vegetation.ts`）按 16 米见方的地块整块处理，每种模型全岛只有一组实例化网格，每帧只把看得见的地块抄进去。投影子的是另一组（`casters`），只在画阴影贴图时显示，而且只包含影子能落进视野的地块。不要再给植物逐块建网格。
- 草（`src/world/Grass.ts`）切成小块，只画镜头里的。近处和远处各只画一次：草丛的位置存在一张小贴图里，每帧只告诉着色器哪些小块在镜头里；每块的草丛数必须相同，所以总数要是 8 的倍数的平方。
- 船队的小东西（`src/game/sail/materials.ts` 的 `Many`）离镜头 70 米以外时，整件合并成一次绘制；小帆船近看要画 13 次。
- 灯不能在游玩中出现或消失（会让所有着色器重编），不用时把亮度设成 0。
- 载入的最后一步“预热画面”（`src/render/prewarm.ts`）把所有东西分成小份各画一次，份的大小跟着机器的快慢走，页面一直活着。不要在它前后加一口气画完全部的步骤。
- 游玩中才加载的模型，显示前先 `await game.warm(模型)`（后台编译着色器、逐帧上传贴图），否则出现的那一帧会卡住。
- 摆在原地不动的小东西一律交给 `Dressing`：同一种材质的几百件合成一批画（`src/render/StaticBatch.ts`），每件仍按自己的距离和视野单独决定画不画。会动的东西用 `joinShadows(根节点)`（`src/render/joinShadows.ts`），把许多零件的影子并成一次绘制。
- 远处的摆设自动换成更省的模型：`StaticBatch` 在载入时给三百个三角形以上的模型算出 60 米外（误差 5 厘米）和 165 米外（14 厘米）两种粗版（`src/render/melt.ts`），差别不到一个像素；省不下四成的、随风动的、镂空的不做。新摆设不用管它，自动就有。
- 会动、会藏起来的玩具由 `joinMoving(场景, 根节点)`（`src/render/MovingBatch.ts`）按材质合并着画：`play.group`、宝箱、石堆在 `Game.ts` 里已经接好。原来的网格照常移动、上色、改 `visible`、`count`、`castShadow`，画面会跟上；顶点会变的（绳子、布）自动单独画。只有一条：合并之后不要再换它的 `material`。
- 房子（`src/villa/`）分远近画。门窗以外的纯色表面共用四种材质，颜色和光泽写在顶点里（`MaterialLibrary.mix`），所以 `materials.json` 里多一种纯色不多花绘制，多一种带贴图的才多一次。离房子边缘 45 米以外，家具换成合并好的简化版；140 米以外，墙面也合并；发光的、透明的、带图案的始终保留原来的材质，夜里窗户照样亮（`src/villa/farHouse.ts`）。门全关着时合并着画，打开任何一扇才逐扇画。
- 地面（`src/world/Terrain.ts`）只有最近一圈是单独的网格，再远的各级都在一个 `BatchedMesh` 里，一次画完；有洞口的地块例外，它们有自己的材质。
- 影子只画能落进画面的（`src/render/shadowCull.ts`），小到看不清的东西不画（`src/render/passes.ts`）。
- 人物、洞穴这类整棵隐藏的东西用 `restWhenHidden(根节点)`，隐藏时不再逐个更新里面的节点。
- 模型包写好后跑一遍 `node tools/blender/squeeze.mjs public/models/某某.glb`，体积只剩三分之一左右，植物还会顺手得到更省的远处模型。
- 手机上超过 512 的贴图载入时自动减半，房子里墙面、地板、布料的凹凸贴图减到 256（`src/core/phoneTextures.ts`），不用另做一套。
- 手机切到后台时系统可能收走显存。画面自己会恢复；自己写进显存的东西（算出来的贴图、包过一层的 `shadowMap`）要用 `whenRestored(...)`（`src/render/lost.ts`）登记怎么重做。

每个地方的预算（一帧，默认画质，含影子；用 `audit.session.mjs` 量）：绘制调用不超过 750，三角形不超过 700 万，其中新加的一处场景自己占的不超过 60 次调用、40 万三角形。开始前的下载不超过 90 MB（音乐除外；按 GitHub Pages 压缩后算，加 `DIST=dist` 会一起算出来），手机上贴图共 400 MB，单张不超过 1024，全新的一块内容下载不超过 2 MB。

测量工具（开着 `npm run dev`，没有显卡也能用）：

```bash
node tools/shots/session.mjs tools/perf/census.session.mjs "fresh&nosound"     # 六个视角每帧的绘制调用和三角形数
node tools/shots/session.mjs tools/perf/breakdown.session.mjs "fresh&nosound&pos=-60,-40&yaw=1.2&pitch=0.15"   # 三角形花在哪些模型上
node tools/shots/session.mjs tools/perf/parts.session.mjs "fresh&nosound&pos=-60,-40&yaw=1.2&pitch=0.15&dpr=1" # 逐项关掉，看每部分占一帧多少
node tools/shots/session.mjs tools/perf/hitches.session.mjs "fresh&nosound"    # 巡游一圈，找卡顿帧和游玩中的编译、上传
SIZE=480x270 node tools/shots/session.mjs tools/perf/audit.session.mjs "fresh&nosound"   # 二十个热闹地点的调用、三角形、脚本时间；先等附近的房子载入再数；DETAIL=1 看是谁花的，PLACES 选地点，加 &touch 看手机
PART=1/4 SIZE=480x270 node tools/shots/session.mjs tools/perf/sweep.session.mjs "fresh&nosound&nowarm"   # 每个地点朝八个方向各看一眼，报告最费的方向；分四份跑，同时最多两份
PHONE=1 DIST=dist GAME_URL=http://localhost:4174/ node tools/perf/load.mjs      # 载入要多久、下载多少、贴图和模型占多少内存
GAME_URL=http://localhost:4174/ node tools/perf/start.mjs                       # 照真人的步骤开始一次（点“开始”、游戏自己跑），出错或画面停住就算失败；改了开场或主循环之后一定要跑
node tools/shots/session.mjs tools/perf/check.session.mjs "fresh&nosound"      # 植物分批和画质阶梯的功能检查
```

## 本地运行

```bash
npm install
npm run dev      # 开发服务器 http://localhost:5173
npm run build    # 生产构建，输出到 dist/
```

## 项目结构

```
src/
  core/      资源加载、输入
  game/      主循环，把所有系统接在一起；game/items/ 是宝箱、背包和道具（绳索枪、岩钉、滑翔伞、喷气背包、饰品）
  player/    角色控制器、第三人称镜头；player/character/ 是角色模型、换装、动画和换装面板
  render/    共享 uniform、植物和岩石材质、后期处理
  fauna/     岛上的动物：模型合批、动作、习性、鹦鹉
  world/     地形、海洋、天空昼夜、植被、草地、河流瀑布、场景道具
  ui/        HUD、区域提示、设置菜单；Touch.ts 是手机触屏操作和手机界面；ui/atlas/ 是大地图和小地图（Atlas 界面、paint 画底图、wash 后台线程里的水彩和描线、sites 读岛屿规划）
  audio/     声音：混音与加载（AudioEngine）、环境与脚步（Soundscape）、脚下材质与植物（Ground）、音量面板（AudioPanel）
tools/
  terrain/   离线烘焙海岛：高度图、地表混合图、区域图、植被分布、小地图
  blender/   用无界面 Blender（bpy）脚本生成树木、建筑和道具的造型，导出 props.glb
  textures/  生成水面、泡沫等程序化贴图，以及用实拍叶片拼树叶图集
  assets/    下载 CC0 素材（Poly Haven、ambientCG），减面、压缩后打包成游戏用的模型和贴图
  characters/ 角色流水线：裁剪服装、生成角色贴图、打包动作、预览页
  fauna/     动物流水线：金刚鹦鹉建模、第三方模型减面和绑骨骼、压缩、预览页
  shots/     无界面浏览器截图工具，用来检查画面
  map/       生成大地图用的两套字体子集（build_fonts.py）
  audio/     下载并处理音频素材，生成 public/audio/；smoke.mjs 检查各区域的混音，music.mjs 检查音乐（曲目、昼夜、说话时压低、手机面板），sfx.mjs 检查音效（每段录音都能放出来，各处用对了声音，电脑和手机）
public/
  data/      烘焙出的地形数据
  models/    props.glb（脚本生成）、flora.glb / props2.glb（扫描素材）；characters/ 下是角色模型、贴图、动作包和岛民头像
  textures/  贴图，terrain/ 下是 10 层地表材质
  audio/     环境循环（amb）、音效（sfx）、音乐（music）
docs/DESIGN.md   设计方案
```

## 重新生成素材

地形分布和造型由脚本生成，表面材质和植物、小道具来自 CC0 素材。改了脚本或配置后重新运行即可，生成结果都已提交在 `public/` 下，平时不需要重跑：

```bash
npm run bake                                  # 地形与植被分布 → public/data/
python tools/blender/build_all.py             # 树木、建筑、道具 → public/models/props.glb（需要 pip install bpy numpy）
python tools/blender/build_scenery.py         # 椰子树、香蕉树、营地 → plants.glb（覆盖 props.glb 里的同名模型）；沙滩和山上的布景 → scenery.glb
node tools/terrain/isles.mjs                  # 月牙湾外的三座岩石小岛 → public/data/isles.png：0.4 米一格的地形、小路、植物位置和海蚀拱门（加 --look 会在 shots/ 里画出俯视图）；游戏里由 src/world/isles/ 读取，和主岛共用地面材质
python tools/blender/build_trees.py           # 丛林的三种树、灌木、开花灌木（各带远近几档）→ trees.glb；造型在 forest_trees.py，之后要跑一次 squeeze.mjs
node tools/assets/crown_balls.mjs             # 检查所有模型包：树冠、灌木、盆栽里不许垫深色的球（近看就是一个黑球），要用叶子填；squeeze.mjs 和 villa/pack.mjs 打包时也会查，查到就停
python tools/blender/build_bay.py             # 月牙湾出生点：花拱门、歪脖子椰子树、花草贝壳、步道大门、更衣小屋、地图牌、指路牌、木板小路、花坛、小船 → bay.glb（摆放在 src/world/Bay.ts 和 BayGarden.ts，牌子上的字和去向在 BaySigns.ts；全岛其他路口的指路牌在 src/world/Signposts.ts，方向和距离按路网自动算出）
python tools/blender/build_trail.py           # 登山步道旁的石牌坊、栏杆石柱和铁链、里程碑、石凳、刻字景石、石堆 → trail.glb（路面、台阶和挡墙由 src/world/Trail.ts 现场铺；摆放和刻字在 src/world/TrailSide.ts）
python tools/blender/build_summit.py          # 峰顶望海峰的望海阁、石栏杆、峰名石、松树、杜鹃花、同心锁 → summit.glb（石台、铺石、匾额和对联的字由 src/world/Summit.ts 现场做；做完用 squeeze.mjs 压缩）
python tools/blender/build_teahouse.py        # 石门岛山顶的茶轩“听潮轩”、古琴、茶具、浑天仪 → teahouse.glb（石台由 src/world/Terrace.ts 现场砌；做完用 squeeze.mjs 压缩；能玩的在 src/game/play/TeaRoom.ts）
python tools/blender/build_tea.py             # 茶山的茶垄 → tea.glb（梯田的地面和石墙由 src/world/teaGround.ts、TeaHill.ts 现场砌；做完用 squeeze.mjs 压缩；茶馆是 tools/villa/villa_teahill.py）
python tools/blender/build_springs.py         # 东北坡的温泉台地“山涧温泉”：一层层钙华池、池水、暖溪 → springs.glb，并写回 src/world/springs/shape.json（池子的位置在同目录 plan.json；约 90 秒；做完用 squeeze.mjs 压缩）
python tools/blender/build_spa.py             # 温泉边的更衣小亭、煮蛋摊、捞蛋网、接水竹槽、池沿小灯、毛巾和鸡蛋 → spa.glb（摆放在 src/world/springs/HotSprings.ts，能玩的在 src/game/play/HotSpring.ts；做完用 squeeze.mjs 压缩）
python tools/blender/build_harbor.py          # 全岛各处：帐篷（木平台、前廊、篷布）等 → harbor.glb（帐篷的位置和平整地面在 src/world/tents.ts）
python tools/blender/build_stones.py          # 岛上的散石、石像、环石和石棚、石拱、泉边石、跳水石、攀爬石、踏脚石、堆石头的石块 → stones.glb（造型在 stonework.py，石头的断裂、风化和裂缝在 stone.py；表面是山体的岩石，见 materials.ts 的 live；做完用 squeeze.mjs 压缩）
python tools/blender/build_strand.py          # 沙滩上的物件：皮划艇、独木舟、气垫床、画架、柴堆和斧头、晾衣绳、图腾、求救火堆、海鸥、贝壳、潮水线上的漂流物 → strand.glb（摆放在 src/world/Strand.ts，能玩的在 src/game/beach/；做完用 squeeze.mjs 压缩）
python tools/textures/make_textures.py        # 程序化贴图 → public/textures/（需要 numpy pillow）
python tools/textures/make_carvings.py         # 步道和峰顶石头、牌坊、匾额上的字 → carved_*.webp、boards_*.webp、isles_*.webp 和 src/world/carvings.json（需要 numpy scipy pillow；要刻新的字，先加进脚本里的 CARVED、BOARDS 或 ISLES）
python tools/audio/build_audio.py             # 声音 → public/audio/（需要 ffmpeg，pip install numpy py7zr）
python tools/audio/build_music.py             # 吉他、尤克里里、木琴、钢鼓、口琴的单音 → public/audio/notes/ 和 src/game/music/notes.gen.ts（不要同时跑两份）
```

第三方素材的处理工具在 `tools/assets/`，原始文件下载到 `.cache/assets`（不提交，可用环境变量 `ASSET_CACHE` 改位置）：

```bash
npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp
node tools/assets/pack_terrain.mjs            # 10 层地表材质 → public/textures/terrain/
node tools/assets/pack_textures.mjs           # 树皮、茅草、竹子、木板 → public/textures/
node tools/assets/build_models.mjs            # 扫描模型（配置见 models.config.mjs）→ public/models/flora|props2.glb
node tools/assets/build_models.mjs items      # 宝箱（箱体和箱盖分开，箱盖以合页为原点）→ public/models/items.glb
node tools/assets/build_models.mjs dressing   # 场景布置用的扫描模型 → public/models/dressing.glb
for s in LeafSet022 LeafSet018 LeafSet004 LeafSet023; do node tools/assets/fetch.mjs acg $s 2K-JPG; done
python tools/textures/make_leaf_atlas.py      # 树叶图集 → public/textures/leaves2.webp（需要 numpy pillow scipy）
```

角色用的是 CC0 素材（见 CREDITS.md），原始文件不进仓库，重新生成时先下载：

```bash
python tools/characters/fetch_sources.py      # 下载素材到 tools/characters/.cache
python tools/characters/build_characters.py   # 身体、头发、服装、配饰 → public/models/characters/*.glb
python tools/characters/make_textures.py      # 皮肤、头发、布料印花等贴图 → public/models/characters/tex/
python tools/characters/make_anims.py         # 动作包 → public/models/characters/anims.bin
node tools/characters/shoot_presets.mjs       # 岛民头像（需要先 npm run dev）
```

别墅（`tools/villa/`，需要 pip install bpy numpy pillow，以及上面那组 npm 工具）：墙体、楼板、楼梯和泳池写在 `villa_<名字>.py`，家具摆放写在 `villa_<名字>_rooms.py`，家具模型库是 `furniture.py` 和 `decor.py`。位置在 `src/villa/sites.ts`，地面在运行时整平，不需要重新烘焙地形。餐厅等公共建筑用同一套工具：建筑是 `villa_rest.py` 和 `villa_rest_rooms.py`，餐饮家具在 `dining.py`，招牌和菜单板由 `make_signs.py` 画出（`ATLAS_FONT_CACHE` 指向放着两种字体 ttf 的目录），位置在 `src/villa/publicSites.ts`；菜单在 `src/game/dining/menus.ts`（改菜名要同时改 `make_signs.py`），菜品和饮料的模型在 `dishes.py`（每道菜分成一口一口的几块，颜色和接触阴影都画在顶点上，走近餐厅时才加载）。山上的中式房子（栖云小筑 `villa_perch.py`、云汤山居 `villa_spring.py`、听松书屋 `villa_study.py`、观星台 `villa_star.py`）另有一套构件 `cnstyle.py`（翘角瓦顶、花格窗、推拉门、栏杆、可以上下叠放的木楼梯、月洞门），共用的家具在 `mount_items.py`，各家自己的在 `<名字>_items.py`（单独打包成 `<名字>_kit.glb`：`build_kit.py --own mount`），挂轴、屏风和匾额由 `make_mount_art.py` 画出。

```bash
for a in $(python tools/villa/materials.py); do node tools/assets/fetch.mjs acg $a 1K-JPG; done   # 下载材质原图
python tools/villa/pack_materials.py          # 材质 → public/villa/mat/
python tools/villa/make_art.py                # 挂画和书脊 → public/villa/mat/art*.webp
python tools/villa/make_signs.py              # 餐厅招牌和菜单板 → public/villa/mat/art21..28.webp
python tools/villa/build_villa.py a --bake    # 建筑、碰撞和摆放数据、光照贴图、光照探针 → public/villa/a.*（烘焙约 15 分钟；不带 --bake 只更新模型和数据）
python tools/villa/dishes.py                  # 菜品和饮料 → /tmp/villa/dishes.glb（--only curry,fish 只做几道）
node tools/villa/pack.mjs /tmp/villa/dishes.glb public/villa/dishes.glb small
python tools/villa/build_kit.py               # 家具模型库（只含用到的家具）→ /tmp/villa/kit.glb
for f in a a_lod kit; do node tools/villa/pack.mjs /tmp/villa/$f.glb public/villa/$f.glb; done    # 压缩
python tools/villa/far.py a                  # 只重做远景模型 → /tmp/villa/a_lod.glb（build_villa.py 最后会自动做；换了光照贴图、材质或摆设以后单独跑，再用 pack.mjs 压缩）
node tools/villa/shoot.mjs shots living=-3,1.7,7,-12,1.6,2@20L   # 截图检查（页面是 /tools/villa/preview.html，参数说明在文件开头）
VID=e START=-2.4,0,-20 node tools/shots/session.mjs tools/villa/reach.mjs "nohud&freeze&pos=-404,190"   # 哪些座位、开关、门口走不到（需要 npm run dev）
```

远景模型（`<名字>_lod.glb`）由 `far.py` 从做好的房子自动生成，不用手工搭：保留从外面看得见的墙、窗框、栏杆和屋顶，每扇窗画成透过它看到的房间颜色，颜色和烘焙好的灯光存在顶点里，露台上的家具和泳池水面是单独的一块。一座大约 6 千个三角形、120 KB、一次绘制。人离开房子 230 米（`src/villa/Villa.ts` 的 `SHOWN`）以外，或者完整模型还没下载好时显示它。新建筑只要用 `build_villa.py` 生成就会有；屋顶如果不是用 `arch.py` 里的 `barrel_roof` 或 `slope` 做的，可以往 `v.roofs` 里加上屋面的平面，省掉一片片瓦。

动物（`tools/fauna/`，原模型的链接见 CREDITS.md，下载成 GLB 放到 `tools/fauna/.cache/src-<编号前 8 位>.glb`）：

```bash
python tools/fauna/macaw.py                   # 金刚鹦鹉 → tools/fauna/.cache/
python tools/fauna/animals.py                 # 其他动物（可以加名字只做几种）→ tools/fauna/.cache/
node tools/fauna/pack.mjs                     # 压缩 → public/models/fauna/
```

开着 `npm run dev` 打开 `/tools/fauna/preview.html` 可以单独看每种动物的动作，参数说明在文件开头。

手里拿的、吃的、戴的东西（香蕉、椰子、烤串、钓具、16 种鱼、岩钉、绳索枪、滑翔伞和坐袋、喷气背包、饰品、金币）都由 `tools/held/` 的脚本造型并烘焙成 `public/models/held.glb`，背包图标是同一批模型的渲染图。改了脚本后重新运行（需要 bpy、numpy、Pillow，打包需要 sharp 和 gltf-transform，见 `pack.mjs` 开头）：

```
HELD_SPP=8 python tools/held/build.py          # 造型 + 烘焙两张 2048 贴图 → /tmp/held（约 10 分钟；HELD_SIZE=512 HELD_SPP=1 是一分多钟的草稿）
python tools/held/build.py finds                                # 后来的宝箱里的帽子、护目镜和项链 → finds.glb（约 8 分钟）；Blender 读不了压缩过的角色模型时，用 HELD_BODIES 指向未压缩的副本
HELD_SIZE=1024 python tools/held/build.py lamp                  # 提灯 → lamp.glb（约 7 分钟）
node tools/fauna/skins.mjs && python tools/held/build.py pals   # 小柴和小猫的项圈、喷气背包、游泳圈和海盗眼罩 → pals.glb
HELD_MODULES=strings,tuned HELD_SPP=14 HELD_GAP=3 python tools/held/build.py music   # 乐器、琴架、琴槌 → music.glb（约 5 分钟）
python tools/held/build.py icons               # 背包图标
node tools/held/pack.mjs                       # → public/models/held.glb、public/icons/items/*.webp
python tools/held/build.py look banana,piton   # 只渲染几件看看 → shots/held/
```

游戏里用 `src/game/held/` 取模型（`held.make('piton')`、`held.fish('koi', 40)`）。肩上的鹦鹉属于动物（`src/fauna/`）。不进游戏也能看：开着 `npm run dev` 打开 `/tools/items/preview.html`，或用 `node tools/items/shoot.mjs <名字> "<参数>"` 截图，参数说明在页面文件开头。进游戏逐件使用并拍照：`node tools/shots/session.mjs tools/items/check.session.mjs "fresh&nosound&freeze&give&nohud&t=15"`；手机版：`node tools/items/phone.mjs`。
不进游戏也能看布景模型：开着 `npm run dev` 运行 `node tools/shots/models.mjs <名字> "<模型名,模型名:颜色>"`（页面是 `/tools/shots/models.html`，参数说明在文件开头）。全岛的区域、路线和地点规划在 `src/world/plan.ts`。

登顶步道（出生点 → 望海峰顶）由 `src/world/routePlan.ts` 按地形算出来：太陡的地方铺栈道和台阶，更陡的短崖架梯子，溪谷上是一座会晃的吊桥；`src/world/Route.ts` 把它建成模型和可以走的面（`World.addDeck`），并让沿路不长树（`World.keepClear`）。改了地形或路线后运行 `node --experimental-strip-types tools/route/check.mjs` 看结果。场景摆件用 `src/world/Dressing.ts` 的 `place()` 放置；沙滩集市、渔村、冲浪店、灯塔和山上的亭子、瞭望塔、石像、竹林等都写在 `src/world/Sites.ts` 里，位置按地形在运行时找平，不需要重新烘焙地形。

峰顶望海峰：石台、铺石、栏杆、匾额对联和灯在 `src/world/Summit.ts`，可以做的事在 `src/game/play/Peak.ts`（挂同心锁、坐着等日出日落）和 `Lookout.ts`（留言簿、合影）；望海阁里有石桌五子棋，楼上有望远镜。

不进游戏也能看角色：开着 `npm run dev` 打开 `/tools/characters/preview.html`，参数说明在文件开头。

截图检查（需要先 `npm run dev`，并装有 Chrome）：

```bash
node tools/shots/shoot.mjs bay "pos=-20,205&yaw=0.9&pitch=0.15&dist=6&nohud=1&freeze=1"
```

## 后续计划

第二期：爬树、摘椰子和果子、背包。第三期：捕鱼、钓鱼、篝火。第四期：盖简易房子、探索山洞内部。第五期：冲浪、日光浴和更多打磨。详见 [docs/DESIGN.md](docs/DESIGN.md)。

## 素材与许可

地形、树木造型、建筑和服装是本仓库脚本生成的原创内容；地表、树皮、树叶、茅草等材质，岩石、林下植物和小道具来自 Poly Haven 与 ambientCG，角色身体和动作来自 Quaternius，音频来自 Freesound 与 OpenGameArt，都是 CC0（公共领域）素材；动物模型来自 Sketchfab（金刚鹦鹉除外），是需要署名的 CC BY 4.0 素材。逐项清单见 [CREDITS.md](CREDITS.md)。
