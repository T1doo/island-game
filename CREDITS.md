# 素材来源与许可

## 美术素材

海岛场景全部由本项目的脚本程序化生成；角色使用了下面登记的 CC0 素材。

### 自制内容

| 内容 | 来源 |
| --- | --- |
| 海岛地形、地表混合图、区域图、植被分布、小地图 | `tools/terrain/bake.mjs` 程序化生成 |
| 全部 3D 模型（椰树、阔叶树、香蕉树、蕨类、灌木、岩石、栈桥、小船、山洞口、篝火、躺椅、遮阳伞、冲浪板、路牌等） | `tools/blender/build_all.py` 用 Blender Python 脚本生成 |
| 全部贴图（沙、草、土、岩石、水面法线、泡沫、噪声、焦散、树叶图集） | `tools/textures/make_textures.py` 用 numpy 程序化生成 |
| 角色的衣服、帽子、墨镜、花饰、凉拖 | `tools/characters/build_characters.py` 用 Blender Python 脚本从身体表面裁剪、建模 |
| 布料印花、草帽编织、眼睛配色等角色贴图 | `tools/characters/make_textures.py` 生成 |
| 爬树、攀岩、坐下、躺下、挥手、欢呼等动作 | `src/player/character/poses.ts` 用代码编写 |

### 第三方素材

| 内容 | 素材包 | 作者 | 许可 |
| --- | --- | --- | --- |
| 角色身体、脸、眼睛、头发、胡子（模型与贴图，经过重新拟合、压缩和调色） | [Universal Base Characters](https://quaternius.com/packs/universalbasecharacters.html)（Standard 版） | [Quaternius](https://quaternius.com) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 行走、奔跑、跳跃、游泳、跳舞等动作（重新打包为 `anims.bin`） | [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) 与 [Universal Animation Library 2](https://quaternius.com/packs/universalanimationlibrary2.html)（Standard 版） | [Quaternius](https://quaternius.com) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

原始素材不放进仓库，用 `python tools/characters/fetch_sources.py` 下载到 `tools/characters/.cache`。

以后如果再引入外部素材，只使用 CC0 或同等宽松许可的素材，并在这里逐项登记名称、作者、链接和许可。

## 音频素材

全部音效、环境音和音乐都是 CC0（公共领域）素材，来自 [Freesound](https://freesound.org/) 和 [OpenGameArt](https://opengameart.org/)，由 `tools/audio/build_audio.py` 剪辑处理。逐条的名称、作者和链接见 [docs/AUDIO_CREDITS.md](docs/AUDIO_CREDITS.md)。CC0 不要求署名，这里列出是为了感谢各位作者。

## 开源软件

| 软件 | 用途 | 许可 |
| --- | --- | --- |
| [three.js](https://threejs.org/) | 3D 渲染 | MIT |
| [Vite](https://vite.dev/) | 开发与构建 | MIT |
| [TypeScript](https://www.typescriptlang.org/) | 语言 | Apache-2.0 |
| [Blender](https://www.blender.org/)（bpy） | 离线生成模型 | GPL（仅作为离线工具使用，不随游戏分发） |
| [pngjs](https://github.com/pngjs/pngjs) | 烘焙时写 PNG | MIT |
| [Puppeteer](https://pptr.dev/) | 截图检查工具 | Apache-2.0 |
| NumPy、Pillow | 生成贴图 | BSD、HPND |
| [FFmpeg](https://ffmpeg.org/)、py7zr | 离线处理音频 | LGPL/GPL、LGPL（仅作为离线工具使用，不随游戏分发） |
