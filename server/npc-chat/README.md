# 居民聊天后台（预留接口）

岛上的居民现在用写好的台词聊天，不需要这个后台。以后想让大模型来扮演他们，就把这个小后台跑起来，再告诉游戏它的地址。
**key 只放在后台的环境变量里，不写进网页、安装包或代码仓库。**

```
游戏（网页 / 安卓）  ──谁、说了什么──▶  这个后台（拿着 key）  ──▶  大模型（Anthropic 格式或 OpenAI 格式）
```

没有后台、断网、超过每天的次数、或者模型太久不回答时，游戏自动改用写好的台词，玩家看不到报错。

## 设置（环境变量）

| 名称 | 说明 |
| --- | --- |
| `NPC_FORMAT` | `anthropic`（Messages 接口）或 `openai`（Chat Completions 接口） |
| `NPC_API_KEY` | 服务商给的 key。只在后台设置 |
| `NPC_MODEL` | 模型名，照服务商文档填写。必填 |
| `NPC_BASE_URL` | 服务地址，带不带 `/v1` 都行。不填就是官方地址；用中转或其他兼容服务时填它们的地址 |
| `NPC_ORIGINS` | 允许调用的来源，用逗号分开，默认是网页版 `https://t1doo.github.io` 和安卓版 `https://localhost` |
| `NPC_DAILY_LIMIT` | 所有人加起来每天最多回答多少次，默认 300 |
| `NPC_VISITOR_LIMIT` | 每个访客每天最多多少次，默认 60 |
| `NPC_MAX_TOKENS` | 每次回答的上限，默认 2048（会思考的模型，思考也算在内） |
| `NPC_EXTRA` | 要附加到请求里的字段，JSON 格式，例如 `{"temperature":0.8}`（新版 Claude 不接受这个字段），或 Claude 的 `{"output_config":{"effort":"low"}}`（回答更快更省） |
| `NPC_API_VERSION` | `anthropic-version` 请求头，一般不用填 |

次数上限只管这个后台。最好在服务商那边也设一个消费上限。

## 跑起来

**Cloudflare Workers**：改好 `wrangler.toml`，然后在这个文件夹里运行

```sh
npx wrangler secret put NPC_API_KEY
npx wrangler deploy
```

不绑定 `NPC_COUNTS` 时，次数记在内存里，Worker 重启后会从零算起，所以正式使用时请绑定。

**自己的服务器（Node 20 以上）**：在仓库根目录运行

```sh
npm run chat:build
NPC_FORMAT=openai NPC_API_KEY=… NPC_MODEL=… node server/npc-chat/dist/node.js    # 端口用 PORT 改，默认 8787
```

次数记在内存里，重启后从零算起。前面有自己的反向代理时加上 `TRUST_PROXY=1`。

用浏览器打开后台地址，看到 `{"ok":true,…}` 就是设置好了。

## 接到游戏上

构建游戏时设置 `VITE_NPC_CHAT_URL=https://后台地址`（GitHub Actions 里放在构建那一步的环境变量）。这个地址不是秘密。

## 代码

- `worker.ts`：检查请求、计数、转发。居民的设定由后台自己写给模型（`src/game/npc/chat/prompt.ts`，内容来自 `cast.ts`），访客改不了。
- `src/game/npc/chat/wire.ts`：两种接口格式。
- `src/game/npc/chat/brains.ts`：游戏这边，模型不在时改用台词。
- `npm run chat:test`：用假的模型服务测试两种格式和各种出错的情况，不花钱。
