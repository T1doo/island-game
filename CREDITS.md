# 素材来源与许可

## 美术素材

游戏里的画面由两部分组成：本仓库脚本生成的原创内容，以及下面逐项登记的第三方免费素材。
第三方素材大多是 **CC0（公共领域）** 许可，可以自由使用、修改和再分发，不要求署名，这里仍然列出作者表示感谢。例外是“动物”一节的模型和别墅电视里的短片，它们是 CC BY 许可，使用时必须保留署名。

### 本仓库原创（程序化生成）

| 内容 | 来源 |
| --- | --- |
| 海岛地形、地表混合图、区域图、植被分布、小地图 | `tools/terrain/bake.mjs` 程序化生成 |
| 椰树、阔叶树、香蕉树、灌木丛的造型，茅草屋、观景亭、沙滩吧台、码头小屋，栈桥、小船、山洞口、篝火、躺椅、遮阳伞、冲浪板、路牌等 | `tools/blender/build_all.py`、`tools/blender/buildings.py` 用 Blender Python 脚本生成（表面材质用下面的实拍贴图） |
| 水面法线、泡沫、噪声、焦散等贴图 | `tools/textures/make_textures.py` 用 numpy 程序化生成 |
| 越野车、直升机、快艇 | `tools/blender/build_vehicles.py` 用 Blender Python 脚本生成，外形原创；引擎声和汽车喇叭是 CC0 录音（见下面的音频素材），`src/game/vehicles/sound.ts` 让它们随油门变调 |
| 金刚鹦鹉（红色、蓝黄两种） | `tools/fauna/macaw.py` 用 Blender Python 脚本逐片羽毛生成 |
| 食物、钓具、16 种鱼、岩钉、绳索枪、滑翔伞、喷气背包、饰品、金币、小柴和小猫的项圈、迷你喷气背包和游泳圈，以及它们的贴图和背包图标 | `tools/held/` 用 Blender Python 脚本建模、绘制并烘焙 |
| 吉他、尤克里里、木琴、钢鼓、竹笛、口琴、二胡、琵琶、编钟、琴架和琴槌 | `tools/held/strings.py`、`tools/held/tuned.py`、`tools/held/court.py` 用 Blender Python 脚本建模和烘焙；音色是录音（编钟是合成的），见下面的音频素材 |
| 角色的衣服、帽子、墨镜、花饰、凉拖 | `tools/characters/build_characters.py` 用 Blender Python 脚本从身体表面裁剪、建模 |
| 布料印花、草帽编织、眼睛配色等角色贴图 | `tools/characters/make_textures.py` 生成 |
| 爬树、攀岩、坐下、躺下、挥手、欢呼等动作 | `src/player/character/poses.ts` 用代码编写 |

### Poly Haven 模型（[polyhaven.com](https://polyhaven.com/)，CC0）

由 `tools/assets/build_models.mjs` 下载、减面、压缩后打包为 `public/models/flora.glb`、`props2.glb`。

| 素材 | 作者 | 用途 | 许可 |
| --- | --- | --- | --- |
| [Fern 02](https://polyhaven.com/a/fern_02) | Rob Tuytel, Rico Cilliers | 蕨类 | CC0 |
| [Calathea Orbifolia 01](https://polyhaven.com/a/calathea_orbifolia_01) | Rob Tuytel, Rico Cilliers | 热带阔叶植物 | CC0 |
| [Anthurium Botany 01](https://polyhaven.com/a/anthurium_botany_01) | Rob Tuytel, Rico Cilliers | 热带阔叶植物 | CC0 |
| [Shrub 02](https://polyhaven.com/a/shrub_02) | Rico Cilliers | 灌木 | CC0 |
| [Pachira Aquatica 01](https://polyhaven.com/a/pachira_aquatica_01) | Rob Tuytel, Rico Cilliers | 小树 | CC0 |
| [Flower Gazania](https://polyhaven.com/a/flower_gazania) | James Ray Cock, Jenelle van Heerden | 野花 | CC0 |
| [Dandelion 01](https://polyhaven.com/a/dandelion_01) | Rob Tuytel, Rico Cilliers | 野花 | CC0 |
| [Weed Plant 02](https://polyhaven.com/a/weed_plant_02) | Rob Tuytel, Rico Cilliers | 杂草 | CC0 |
| [Tree Stump 01](https://polyhaven.com/a/tree_stump_01) | Rob Tuytel | 树桩 | CC0 |
| [Dead Tree Trunk 02](https://polyhaven.com/a/dead_tree_trunk_02) | Jenelle van Heerden, Rico Cilliers | 倒木 | CC0 |
| [Dry Branches Medium 01](https://polyhaven.com/a/dry_branches_medium_01) | Rico Cilliers | 枯枝 | CC0 |
| [Lambis Shell](https://polyhaven.com/a/lambis_shell) | Kuutti Siitonen | 海螺 | CC0 |
| [Wooden Barrels 01](https://polyhaven.com/a/wooden_barrels_01) | James Ray Cock | 木桶 | CC0 |
| [Wooden Crate 02](https://polyhaven.com/a/wooden_crate_02) | James Ray Cock, Jurita Burger | 木箱 | CC0 |
| [Treasure Chest](https://polyhaven.com/a/treasure_chest) | Rico Cilliers | 宝箱 | CC0 |
| [Wooden Bucket 01](https://polyhaven.com/a/wooden_bucket_01) | James Ray Cock | 水桶 | CC0 |
| [Wooden Lantern 01](https://polyhaven.com/a/wooden_lantern_01) | James Ray Cock | 灯笼 | CC0 |
| [Stone Fire Pit](https://polyhaven.com/a/stone_fire_pit) | Sebastian Platen | 石头火塘 | CC0 |
| [Cannon 01](https://polyhaven.com/a/cannon_01) | Yann Kervran, James Ray Cock | 火炮 | CC0 |

### Poly Haven 模型：场景布置（CC0）

由 `node tools/assets/build_models.mjs dressing` 打包为 `public/models/dressing.glb`。

| 素材 | 作者 | 用途 | 许可 |
| --- | --- | --- | --- |
| [Rock 07](https://polyhaven.com/a/rock_07) | Jenelle van Heerden | 山上的岩石景观 | CC0 |
| [Rock 09](https://polyhaven.com/a/rock_09) | Jenelle van Heerden | 山上的岩石景观 | CC0 |
| [Stone 01](https://polyhaven.com/a/stone_01) | Dario Barresi, Rico Cilliers | 山上的岩石景观 | CC0 |
| [Namaqualand Boulder 02](https://polyhaven.com/a/namaqualand_boulder_02) | Greg Zaal, Rico Cilliers | 巨石 | CC0 |
| [Namaqualand Boulder 05](https://polyhaven.com/a/namaqualand_boulder_05) | Jenelle van Heerden, Dario Barresi | 石板 | CC0 |
| [Namaqualand Cliff 02](https://polyhaven.com/a/namaqualand_cliff_02) | Dario Barresi, Rico Cilliers | 崖壁岩块 | CC0 |
| [Dutch Ship Medium](https://polyhaven.com/a/dutch_ship_medium) | James Ray Cock, Rico Cilliers, Nicolò Zubbini | 海湾里的老帆船 | CC0 |
| [Ocean Buoy](https://polyhaven.com/a/ocean_buoy) | Mateusz Sadek | 浮标 | CC0 |
| [Lateral Sea Marker](https://polyhaven.com/a/lateral_sea_marker) | James Ray Cock, Kuutti Siitonen | 航标 | CC0 |
| [Lifebuoy](https://polyhaven.com/a/lifebuoy) | Hank Kaamura | 救生圈 | CC0 |
| [Wooden Picnic Table](https://polyhaven.com/a/wooden_picnic_table) | Ulan Cabanilla | 野餐桌 | CC0 |
| [Wicker Basket 01](https://polyhaven.com/a/wicker_basket_01) | Kuutti Siitonen | 藤篮 | CC0 |
| [Bananas](https://polyhaven.com/a/bananas) | Alexander Shulha | 水果摊上的香蕉 | CC0 |
| [Shrub 03](https://polyhaven.com/a/shrub_03) | Rico Cilliers | 山地灌木 | CC0 |
| [Shrub 04](https://polyhaven.com/a/shrub_04) | Rico Cilliers | 山地灌木 | CC0 |
| [Wild Rooibos Bush](https://polyhaven.com/a/wild_rooibos_bush) | James Ray Cock, Jenelle van Heerden | 山地灌木 | CC0 |
| [Shrub Sorrel 01](https://polyhaven.com/a/shrub_sorrel_01) | Rico Cilliers | 山地小草本 | CC0 |
| [Periwinkle Plant](https://polyhaven.com/a/periwinkle_plant) | Amal Kumar | 山地开花小草 | CC0 |
| [Quiver Tree 01](https://polyhaven.com/a/quiver_tree_01) | James Ray Cock, Dario Barresi, Rico Cilliers | 山脊上的箭袋树 | CC0 |

### Poly Haven 贴图（CC0）

由 `tools/assets/pack_terrain.mjs`、`tools/assets/pack_textures.mjs` 处理到 `public/textures/`。

| 素材 | 作者 | 用途 | 许可 |
| --- | --- | --- | --- |
| [Brown Mud Leaves 01](https://polyhaven.com/a/brown_mud_leaves_01) | Rob Tuytel | 地表：林下落叶 | CC0 |
| [Forest Ground 04](https://polyhaven.com/a/forest_ground_04) | Rob Tuytel, Rico Cilliers | 地表：土路 | CC0 |
| [Rock Face 03](https://polyhaven.com/a/rock_face_03) | Dario Barresi, Rico Cilliers | 地表：岩壁 | CC0 |
| [Marble Cliff 05](https://polyhaven.com/a/marble_cliff_05) | Amal Kumar | 地表：山顶岩石 | CC0 |
| [Marble Cliff 03](https://polyhaven.com/a/marble_cliff_03) | Amal Kumar | 地表：整面山崖的岩层和裂缝 | CC0 |
| [Mossy Rock](https://polyhaven.com/a/mossy_rock) | Rob Tuytel | 地表：苔藓岩 | CC0 |
| [River Small Rocks](https://polyhaven.com/a/river_small_rocks) | Rob Tuytel, Rico Cilliers | 地表：卵石 | CC0 |
| [Bark Brown 02](https://polyhaven.com/a/bark_brown_02) | Rob Tuytel | 阔叶树树皮 | CC0 |
| [Palm Tree Bark](https://polyhaven.com/a/palm_tree_bark) | Dimitrios Savva, Rico Cilliers | 椰树树皮 | CC0 |
| [Thatch Roof Angled](https://polyhaven.com/a/thatch_roof_angled) | Rob Tuytel, Dimitrios Savva | 茅草屋顶 | CC0 |
| [Bamboo Wall](https://polyhaven.com/a/bamboo_wall) | Amal Kumar | 竹墙 | CC0 |
| [Weathered Planks](https://polyhaven.com/a/weathered_planks) | Dario Barresi, Dimitrios Savva | 木板 | CC0 |
| [Rough Wood](https://polyhaven.com/a/rough_wood) | Rob Tuytel | 木料（栈道、桥、风车、树屋等） | CC0 |
| [Rock Surface](https://polyhaven.com/a/rock_surface) | Amal Kumar | 登山步道的石板、台阶、牌坊（`stone_c`/`stone_n`，去色） | CC0 |
| [White Plaster 02](https://polyhaven.com/a/white_plaster_02) | Rob Tuytel | 灰泥墙的凹凸 | CC0 |

### ambientCG 贴图（[ambientcg.com](https://ambientcg.com/)，CC0）

地表贴图由 `tools/assets/pack_terrain.mjs` 处理；树叶由 `tools/textures/make_leaf_atlas.py` 把单片实拍叶子拼成枝叶图集 `public/textures/leaves2.webp`。

| 素材 | 作者 | 用途 | 许可 |
| --- | --- | --- | --- |
| [Ground054](https://ambientcg.com/view?id=Ground054) | Lennart Demes（ambientCG） | 地表：干沙 | CC0 |
| [Ground033](https://ambientcg.com/view?id=Ground033) | Lennart Demes（ambientCG） | 地表：湿沙波纹 | CC0 |
| [Grass004](https://ambientcg.com/view?id=Grass004) | Lennart Demes（ambientCG） | 地表：草地 | CC0 |
| [Gravel035](https://ambientcg.com/view?id=Gravel035) | Lennart Demes（ambientCG） | 小火车的碎石路基 | CC0 |
| [LeafSet022](https://ambientcg.com/view?id=LeafSet022) | Lennart Demes（ambientCG） | 树叶图集：亮面雨林叶 | CC0 |
| [LeafSet018](https://ambientcg.com/view?id=LeafSet018) | Lennart Demes（ambientCG） | 树叶图集：阔叶 | CC0 |
| [LeafSet004](https://ambientcg.com/view?id=LeafSet004) | Lennart Demes（ambientCG） | 树叶图集：深色小叶 | CC0 |
| [LeafSet023](https://ambientcg.com/view?id=LeafSet023) | Lennart Demes（ambientCG） | 树叶图集：开花枝 | CC0 |

### 别墅

墙面、地板、石材、木材、布料、皮革等材质来自 [ambientCG](https://ambientcg.com/)（作者 Lennart Demes，[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)），由 `tools/villa/pack_materials.py` 缩小、调色后打包：[Bricks083](https://ambientcg.com/a/Bricks083)、[Carpet008](https://ambientcg.com/a/Carpet008)、[Carpet014](https://ambientcg.com/a/Carpet014)、[Concrete034](https://ambientcg.com/a/Concrete034)、[Fabric030](https://ambientcg.com/a/Fabric030)、[Fabric045](https://ambientcg.com/a/Fabric045)、[Fabric062](https://ambientcg.com/a/Fabric062)、[Fabric075](https://ambientcg.com/a/Fabric075)、[Leather025](https://ambientcg.com/a/Leather025)、[Leather027](https://ambientcg.com/a/Leather027)、[Leather038](https://ambientcg.com/a/Leather038)、[Marble012](https://ambientcg.com/a/Marble012)、[Marble016](https://ambientcg.com/a/Marble016)、[Marble020](https://ambientcg.com/a/Marble020)、[Planks032](https://ambientcg.com/a/Planks032)、[Planks035A](https://ambientcg.com/a/Planks035A)、[Plaster001](https://ambientcg.com/a/Plaster001)、[RoofingTiles013A](https://ambientcg.com/a/RoofingTiles013A)、[Terrazzo002](https://ambientcg.com/a/Terrazzo002)、[Tiles132A](https://ambientcg.com/a/Tiles132A)、[Tiles133A](https://ambientcg.com/a/Tiles133A)、[Tiles139](https://ambientcg.com/a/Tiles139)、[Travertine009](https://ambientcg.com/a/Travertine009)、[Wicker010A](https://ambientcg.com/a/Wicker010A)、[Wood026](https://ambientcg.com/a/Wood026)、[Wood049](https://ambientcg.com/a/Wood049)、[Wood067](https://ambientcg.com/a/Wood067)、[WoodFloor052](https://ambientcg.com/a/WoodFloor052)。

海风足球馆另外用到 [Grass005](https://ambientcg.com/a/Grass005)（草皮）和 [Rubber004](https://ambientcg.com/a/Rubber004)（运动地胶），同样来自 ambientCG（CC0 1.0）；馆内的海报、广告牌、球衣图案、足球和球网贴图由 `tools/villa/make_foot_art.py` 绘制。

别墅的建筑和全部家具模型由 `tools/villa/` 下的脚本生成；墙上的挂画和书脊由 `tools/villa/make_art.py` 绘制，没有使用外部图片。

电视的“海岛台”播放的是 Blender 开放电影的片段（缩小并截取了几十秒）。这三部影片采用署名许可，不是 CC0，按许可要求在这里和游戏里（电视打开时屏幕下方的提示）署名：

| 频道 | 影片 | 版权与许可 |
| --- | --- | --- |
| 1 | [Big Buck Bunny](https://peach.blender.org/) 预告片 | © Blender Foundation，peach.blender.org，[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| 2 | [Caminandes 2: Gran Dillama](https://www.caminandes.com/) | © Blender Foundation，caminandes.com，[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| 3 | [Sintel](https://durian.blender.org/) 预告片 | © Blender Foundation，durian.blender.org，[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |

电视的直播台不在游戏文件里：选了台之后，由 YouTube 或哔哩哔哩自己的嵌入播放器播放各电视台官方频道的直播，节目版权归各电视台所有。

### 角色素材（[Quaternius](https://quaternius.com)，CC0）

| 内容 | 素材包 | 作者 | 许可 |
| --- | --- | --- | --- |
| 角色身体、脸、眼睛、头发、胡子（模型与贴图，经过重新拟合、压缩和调色） | [Universal Base Characters](https://quaternius.com/packs/universalbasecharacters.html)（Standard 版） | [Quaternius](https://quaternius.com) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 行走、奔跑、跳跃、游泳、跳舞等动作（重新打包为 `anims.bin`） | [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) 与 [Universal Animation Library 2](https://quaternius.com/packs/universalanimationlibrary2.html)（Standard 版） | [Quaternius](https://quaternius.com) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

原始素材不放进仓库，用 `python tools/characters/fetch_sources.py` 下载到 `tools/characters/.cache`。

以后引入新的外部素材，优先使用 CC0，其次是 CC BY 这样允许修改和再分发的许可，并在这里逐项登记名称、作者、链接和许可。

### 动物（CC BY 4.0，需要署名）

下面的模型来自 Sketchfab，经 Objaverse 数据集下载，许可都是 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。用在游戏里之前做过改动：减面、调整大小和朝向、调色、重新绑定骨骼；动作由 `src/fauna/` 的代码生成，没有使用原来的动画。金刚鹦鹉是 `tools/fauna/macaw.py` 生成的原创模型。

| 游戏里 | 原模型 | 作者 | 许可 |
| --- | --- | --- | --- |
| 云坡牧场的四匹小马 | [HORSE \[DRAFT HORSE\]](https://sketchfab.com/3d-models/horse-draft-horse-725065392aad4b04b7a172f8cd965497) | BlueMesh | CC BY 4.0 |
| 山羊 | [Goat](https://sketchfab.com/3d-models/goat-2624ac2ce2364930ba2d5f70eb7aa1ea) | hendrikReyneke | CC BY 4.0 |
| 小猪 | [Pig](https://sketchfab.com/3d-models/pig-83358848ab0b4b7c8cbbe9d6b0860468) | 模型和贴图 Amelia Mika，骨骼 Nicole Harris | CC BY 4.0 |
| 猪宝宝 | [Piglet](https://sketchfab.com/3d-models/piglet-8343f141936f4c799ed980a3c7c3ae27) | grs | CC BY 4.0 |
| 小猫 | [3d modelling my cat: Fripouille](https://sketchfab.com/3d-models/3d-modelling-my-cat-fripouille-0ab14bf98e754f8d90fe1bf1c84ca66c) | guillaume bolis | CC BY 4.0 |
| 小柴 | [Animated Dog, Shiba Inu](https://sketchfab.com/3d-models/animated-dog-shiba-inu-9abfce885a834399b2c3ccaed51cd474) | quander | CC BY 4.0 |
| 兔子 | [Rabbit Rigged](https://sketchfab.com/3d-models/rabbit-rigged-e7213589744d436b9d96e2dbb31198a5) | FourthGreen | CC BY 4.0 |
| 小鸡 | [Animated Chick](https://sketchfab.com/3d-models/animated-chick-8fffaef7902c4823834dd783a99c4316) | FourthGreen | CC BY 4.0 |
| 楔齿蜥 | [Lizard](https://sketchfab.com/3d-models/lizard-2405fa5c4338474ebb646a21aaf81f2d) | Froggreen | CC BY 4.0 |
| 陆龟 | [Benjamin Dawe's SCNC 2022 Tortoise](https://sketchfab.com/3d-models/benjamin-dawes-scnc-2022-tortoise-eb9f74b41ddb49f9bb9977a3d72f68c9) | shelby1casey2 | CC BY 4.0 |
| 火烈鸟 | [Flamingo](https://sketchfab.com/3d-models/flamingo-b363f8f4f7394ddb9d5b3a337f2f7fc7) | muppe5 | CC BY 4.0 |
| 大公鸡 | [2017 Year of the Rooster](https://sketchfab.com/3d-models/2017-year-of-the-rooster-b811f79494b048cbb91b17a7387b0dce) | Sarath K | CC BY 4.0 |
| 母鸡 | [chicken](https://sketchfab.com/3d-models/chicken-fef7c1969ee2420ea0e1481c3b4e6ec0) | polyplant3d | CC BY 4.0 |

## 地图数据

地球仪上的海岸线来自 [Natural Earth](https://www.naturalearthdata.com/)（1:110m 陆地），公共领域。

## 字体

大地图上的字，用 `tools/map/build_fonts.py` 裁成子集后放在 `public/fonts/`。餐厅的招牌和菜单板（`tools/villa/make_signs.py` 画成贴图）用的也是这两种字体。

| 字体 | 用途 | 作者 | 许可 |
| --- | --- | --- | --- |
| [霞鹜文楷 TC（LXGW WenKai TC）Bold](https://github.com/lxgw/LxgwWenKaiTC) | 地名、图例、介绍 | LXGW | SIL Open Font License 1.1 |
| [霞鹜文楷（LXGW WenKai）Medium](https://github.com/lxgw/LxgwWenKai) | 启动画面的文字（`tools/splash/build.py` 裁成子集） | LXGW | SIL Open Font License 1.1 |
| [马善政毛笔楷书（Ma Shan Zheng）](https://fonts.google.com/specimen/Ma+Shan+Zheng) | 区域名、标题；牌坊、匾额、对联和里程碑上的字 | 马善政 | SIL Open Font License 1.1 |
| [霞鹜文楷 TC（LXGW WenKai TC）](https://fonts.google.com/specimen/LXGW+WenKai+TC) | 瞭望塔门楼上的字 | LXGW | SIL Open Font License 1.1 |
| [芝麻行书（Zhi Mang Xing）](https://fonts.google.com/specimen/Zhi+Mang+Xing) | 登山步道和峰顶石头上的题字（只画进贴图，不随游戏分发字体文件）；书屋里的小字（只有几个字的轮廓） | Wei Zhimang | SIL Open Font License 1.1 |
| [站酷小薇体（ZCOOL XiaoWei）](https://fonts.google.com/specimen/ZCOOL+XiaoWei) | 足球馆海报和广告牌上的小字（只画进贴图，不随游戏分发字体文件） | 站酷 | SIL Open Font License 1.1 |

## 音频素材

音效和环境音都是 CC0（公共领域）素材，来自 [Freesound](https://freesound.org/) 和 [OpenGameArt](https://opengameart.org/)。CC0 不要求署名，这里列出是为了感谢各位作者。

背景音乐是 Kevin MacLeod（[incompetech.com](https://incompetech.com/music/royalty-free/music.html)）的十一首曲子，以 [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/) 许可使用，这个许可要求署名：游戏里正在播放的曲名旁边会写上作者，完整署名在 [docs/AUDIO_CREDITS.md](docs/AUDIO_CREDITS.md)。曲目做过统一响度、淡入淡出，过长的剪短到四分钟。

岛民说的话全部是 AI 合成的语音，由开源模型 [VoxCPM2](https://huggingface.co/openbmb/VoxCPM2)（OpenBMB，Apache 2.0）用凭空设计的声音录成，没有真人录音，也不模仿任何真实的人；制作工具在 `tools/voices/`。

音效、环境音和音乐由 `tools/audio/build_audio.py` 下载并处理。逐条的名称、作者和链接见 [docs/AUDIO_CREDITS.md](docs/AUDIO_CREDITS.md)。

## 开源软件

| 软件 | 用途 | 许可 |
| --- | --- | --- |
| [three.js](https://threejs.org/) | 3D 渲染 | MIT |
| [Vite](https://vite.dev/) | 开发与构建 | MIT |
| [TypeScript](https://www.typescriptlang.org/) | 语言 | Apache-2.0 |
| [Blender](https://www.blender.org/)（bpy） | 离线生成模型 | GPL（仅作为离线工具使用，不随游戏分发） |
| [glTF Transform](https://gltf-transform.dev/)、[meshoptimizer](https://meshoptimizer.org/) | 离线减面、压缩模型 | MIT |
| [sharp](https://sharp.pixelplumbing.com/) | 离线处理贴图 | Apache-2.0 |
| [pngjs](https://github.com/pngjs/pngjs) | 烘焙时写 PNG | MIT |
| [Puppeteer](https://pptr.dev/) | 截图检查工具 | Apache-2.0 |
| NumPy、Pillow、SciPy | 生成贴图 | BSD、HPND |
| [FFmpeg](https://ffmpeg.org/)、py7zr | 离线处理音频 | LGPL/GPL、LGPL（仅作为离线工具使用，不随游戏分发） |
