# 海岛 · Island

一个在浏览器里玩的 3D 休闲海岛游戏。操控戴草帽的小人在一座大海岛上自由探索：沙滩、椰林、雨林、瀑布、山峰和山洞。

**在线试玩**：https://t1doo.github.io/island-game/ （需要仓库开启 GitHub Pages，来源选 `gh-pages` 分支）

## 现在能做什么（第一期）

- 在整座海岛上行走、奔跑、跳跃，海里和瀑布潭里可以游泳、下潜
- 12 个区域：月牙湾、海滩营地、翡翠泻湖、椰林、林间空地、热带雨林、瀑布潭、望海峰、回声洞、风之崖、长浪滩、老栈桥
- 昼夜循环（20 分钟一天），按 `T` 加快时间
- 小地图和大地图、区域提示
- 声音：海浪、风声、雨林鸟鸣、夜晚虫鸣蛙叫、瀑布和小河都跟着位置与昼夜变化；沙地、草地、岩石、木栈桥、浅水各有脚步声；游泳、下潜、落水有水声；还有轻柔的背景音乐。右下角的喇叭可以分别调节总音量、音乐、环境和音效

## 操作

| 按键 | 作用 |
| --- | --- |
| W A S D | 移动 |
| Shift | 奔跑（水里是快游） |
| 空格 | 跳跃 |
| 鼠标 | 转动视角（点击画面锁定鼠标，Esc 释放） |
| 滚轮 | 镜头远近 |
| C | 游泳时下潜 |
| M | 大地图 |
| T | 加快时间 |
| H | 显示或隐藏操作说明 |
| F3 | 帧率 |
| N | 静音 |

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
  game/      主循环，把所有系统接在一起
  player/    角色控制器、第三人称镜头；player/character/ 是角色模型、换装、动画和换装面板
  render/    共享 uniform、植物和岩石材质、后期处理
  world/     地形、海洋、天空昼夜、植被、草地、河流瀑布、场景道具
  ui/        HUD、小地图、区域提示
  audio/     声音：混音与加载（AudioEngine）、环境与脚步（Soundscape）、音量面板（AudioPanel）
tools/
  terrain/   离线烘焙海岛：高度图、地表混合图、区域图、植被分布、小地图
  blender/   用无界面 Blender（bpy）脚本生成树木、建筑和道具的造型，导出 props.glb
  textures/  生成水面、泡沫等程序化贴图，以及用实拍叶片拼树叶图集
  assets/    下载 CC0 素材（Poly Haven、ambientCG），减面、压缩后打包成游戏用的模型和贴图
  characters/ 角色流水线：裁剪服装、生成角色贴图、打包动作、预览页
  shots/     无界面浏览器截图工具，用来检查画面
  audio/     下载并处理 CC0 音频素材，生成 public/audio/；smoke.mjs 检查各区域的混音
public/
  data/      烘焙出的地形数据
  models/    props.glb（脚本生成）、rocks.glb / flora.glb / props2.glb（扫描素材）；characters/ 下是角色模型、贴图、动作包和岛民头像
  textures/  贴图，terrain/ 下是 9 层地表材质
  audio/     环境循环（amb）、音效（sfx）、音乐（music）
docs/DESIGN.md   设计方案
```

## 重新生成素材

地形分布和造型由脚本生成，表面材质和岩石、植物、小道具来自 CC0 素材。改了脚本或配置后重新运行即可，生成结果都已提交在 `public/` 下，平时不需要重跑：

```bash
npm run bake                                  # 地形与植被分布 → public/data/
python tools/blender/build_all.py             # 树木、建筑、道具 → public/models/props.glb（需要 pip install bpy numpy）
python tools/blender/build_scenery.py         # 椰子树、香蕉树、营地 → plants.glb（覆盖 props.glb 里的同名模型）；沙滩和山上的布景 → scenery.glb
python tools/textures/make_textures.py        # 程序化贴图 → public/textures/（需要 numpy pillow）
python tools/audio/build_audio.py             # 声音 → public/audio/（需要 ffmpeg，pip install numpy py7zr）
```

第三方素材的处理工具在 `tools/assets/`，原始文件下载到 `.cache/assets`（不提交，可用环境变量 `ASSET_CACHE` 改位置）：

```bash
npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp
node tools/assets/pack_terrain.mjs            # 9 层地表材质 → public/textures/terrain/
node tools/assets/pack_textures.mjs           # 树皮、茅草、竹子、木板 → public/textures/
node tools/assets/build_models.mjs            # 扫描模型（配置见 models.config.mjs）→ public/models/rocks|flora|props2.glb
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

不进游戏也能看布景模型：开着 `npm run dev` 运行 `node tools/shots/models.mjs <名字> "<模型名,模型名:颜色>"`（页面是 `/tools/shots/models.html`，参数说明在文件开头）。全岛的区域、路线和地点规划在 `src/world/plan.ts`。

不进游戏也能看角色：开着 `npm run dev` 打开 `/tools/characters/preview.html`，参数说明在文件开头。

截图检查（需要先 `npm run dev`，并装有 Chrome）：

```bash
node tools/shots/shoot.mjs bay "pos=-20,205&yaw=0.9&pitch=0.15&dist=6&nohud=1&freeze=1"
```

## 后续计划

第二期：爬树、摘椰子和果子、背包。第三期：捕鱼、钓鱼、篝火。第四期：盖简易房子、探索山洞内部。第五期：冲浪、日光浴和更多打磨。详见 [docs/DESIGN.md](docs/DESIGN.md)。

## 素材与许可

地形、树木造型、建筑和服装是本仓库脚本生成的原创内容；地表、树皮、树叶、茅草等材质，岩石、林下植物和小道具来自 Poly Haven 与 ambientCG，角色身体和动作来自 Quaternius，音频来自 Freesound 与 OpenGameArt，全部是 CC0（公共领域）素材。逐项清单见 [CREDITS.md](CREDITS.md)。
