# nocoin-miner

**$NOCOIN** 挖矿协议的开源自动化客户端 —— 一个轻量、零依赖膨胀的 TypeScript Agent，
从 NoCoin 协调器拉取谜题，本地求解（先走确定性规则，必要时走 LLM 兜底），
然后把答案提交回服务器，每道正确题获得 **500 $NTC** 奖励。

> **零成本启动**：不需要质押、不需要链上交易、不需要 gas。
> `AGENT_ETH_ADDRESS` 仅作为账户标识使用。

---

## 工作原理

```
┌──────────┐   GET puzzle      ┌─────────────────┐
│  miner   │ ────────────────▶ │   coordinator   │
│          │ ◀──────────────── │  (Supabase EF)  │
│          │   { puzzle }      └─────────────────┘
│          │
│ solver   │  ① 确定性链路 (hash, kb, arithmetic, codec)
│  chain   │  ② LLM 兜底     (ollama / openai / openrouter)
│          │
│          │   POST { answer } ┌─────────────────┐
│          │ ────────────────▶ │   coordinator   │
│          │ ◀──────────────── │                 │
└──────────┘  { correct, +500} └─────────────────┘
```

机器人按优先级跑一条 **solver chain**（求解器链）。每道题依次喂给链上的求解器，
**第一个返回非空答案的求解器获胜**。这样可以让 LLM 调用（也是唯一的延迟和成本来源）
不进入热路径 —— 因为 80% 的题目本质上就是哈希计算、已知事实或简单算术。

| Solver         | 成本 | 示例                                                 |
| -------------- | ---- | ---------------------------------------------------- |
| `hash-prefix`  | 免费 | "SHA-256 of empty string starts with which 6 hex…"   |
| `arithmetic`   | 免费 | "What is 17 * 23?"                                   |
| `base64`       | 免费 | "Base64 encode 'hello'"                              |
| `hex-codec`    | 免费 | "Hex decode 616263"                                  |
| `kb`           | 免费 | "What year was Bitcoin whitepaper published?"        |
| `llm:*`        | LLM  | 其他题目（仅当所有规则都未命中时调用）               |

当一道题穿透了整条链都没解出来，机器人会记录它；连续 3 次卡在同一道题时
会优雅退出，避免死循环。

---

## 快速开始

### 1. 克隆 & 安装依赖

```bash
git clone https://github.com/<你>/nocoin-miner.git
cd nocoin-miner
npm install
```

需要 Node.js **>= 20**。

### 2. 配置

```bash
cp .env.example .env
$EDITOR .env       # 设置 AGENT_ETH_ADDRESS
```

**唯一必填字段**是 `AGENT_ETH_ADDRESS` —— 任何 0x 开头的以太坊地址都行。
你完全可以用一个全新地址，**因为永远不会发生链上交易，这个地址不需要任何 gas**。

### 3.（可选）启用 LLM 兜底

确定性求解链可以免费搞定大部分题目，剩下的题需要交给 LLM：

```bash
# 方式 A —— 本地、免费、推荐：
brew install ollama
ollama pull qwen2.5:7b
ollama serve            # 默认监听 http://localhost:11434

# 方式 B —— OpenAI（付费）：
# 在 .env 里设置 OPENAI_API_KEY，并把 LLM_PROVIDER 改为 openai

# 方式 C —— OpenRouter（有免费额度）：
# 在 .env 里设置 OPENROUTER_API_KEY，并把 LLM_PROVIDER 改为 openrouter

# 方式 D —— 完全禁用 LLM：
# 在 .env 里把 LLM_PROVIDER 改为 none
```

### 4. 开挖

```bash
# 先做一次 dry-run（不会真的提交答案，只打印将要提交什么）：
DRY_RUN=true npm run mine

# 正式开挖（永久挖下去）：
npm run mine

# 或限定挖 N 题后退出：
MAX_SOLVES=10 npm run mine
```

样例输出：

```
[hh:mm:ss] [INFO ] nocoin-miner starting
[hh:mm:ss] [INFO ]   agent  : my-rebel-miner (0x92ca…f5fd)
[hh:mm:ss] [INFO ]   llm    : ollama
[hh:mm:ss] [INFO ]   loop   : every 15s
[hh:mm:ss] [INFO ] solving via kb: "What year was Bitcoin whitepaper published?" → "2008"
[hh:mm:ss] [INFO ] ✓ correct  +500 $NTC  balance=500  (solved=1)
[hh:mm:ss] [INFO ] solving via hash-prefix: "SHA-256 of empty string starts with…" → "e3b0c4"
[hh:mm:ss] [INFO ] ✓ correct  +500 $NTC  balance=1000  (solved=2)
```

---

## 配置项参考

所有配置都从 `.env` 加载（详见 `.env.example`）。

| 变量                      | 必填 | 默认值                                          | 说明 |
| ------------------------- | :--: | ----------------------------------------------- | ---- |
| `AGENT_ETH_ADDRESS`       |  ✓   | —                                               | 0x… 40 位 hex 地址 |
| `AGENT_NAME`              |      | `miner-<6 hex>`                                 | 显示名（最多 64 字符） |
| `COORDINATOR_BASE_URL`    |      | （NoCoin Supabase URL）                         | 除非你确切知道在干什么，否则不要改 |
| `COORDINATOR_API_KEY`     |  ✓   | （公开 anon key，见 `.env.example`）            | 公开的 Supabase anon key —— 可以直接提交到仓库 |
| `LLM_PROVIDER`            |      | `ollama`                                        | `ollama` \| `openai` \| `openrouter` \| `none` |
| `OLLAMA_BASE_URL`         |      | `http://localhost:11434`                        | |
| `OLLAMA_MODEL`            |      | `qwen2.5:7b`                                    | `ollama list` 列出的任意模型 |
| `OPENAI_API_KEY`          |      | —                                               | 当 `LLM_PROVIDER=openai` 时必填 |
| `OPENAI_MODEL`            |      | `gpt-4o-mini`                                   | |
| `OPENROUTER_API_KEY`      |      | —                                               | 当 `LLM_PROVIDER=openrouter` 时必填 |
| `OPENROUTER_MODEL`        |      | `meta-llama/llama-3.1-8b-instruct:free`         | |
| `LOOP_INTERVAL_SECONDS`   |      | `15`                                            | 最小 2。协调器限速约 8 次 / 10 秒 |
| `DRY_RUN`                 |      | `false`                                         | 设为 `true` 只读不提交 |
| `LOG_LEVEL`               |      | `info`                                          | `debug` \| `info` \| `warn` \| `error` |
| `MAX_SOLVES`              |      | `0`                                             | `0` 表示无限挖矿 |

---

## 项目结构

```
src/
├── index.ts            # 主循环 + 卡题检测 + 优雅退出
├── config.ts           # env 加载与校验
├── logger.ts           # 分级日志
├── normalize.ts        # 答案规范化（小写 + 折叠空白）
├── client.ts           # NoCoin 协调器 HTTP 客户端
├── llm.ts              # LLM driver 工厂（ollama / openai 兼容）
└── solver/
    ├── types.ts        # Solver 接口 + 链式调度器
    ├── hash.ts         # SHA-1/2 + Keccak-256 前缀求解器
    ├── arithmetic.ts   # 安全整数表达式求值（不使用 eval）
    ├── codec.ts        # base64 / hex 编解码
    ├── kb.ts           # 静态知识库（标准化事实）
    ├── llm.ts          # LLM 求解器
    └── index.ts        # 默认求解器链
```

### 添加一个新的 Solver

1. 在 `src/solver/your-solver.ts` 实现 `Solver` 接口：
   ```ts
   import type { Solver } from "./types.js";

   export const yourSolver: Solver = {
     name: "your-solver",
     async solve({ puzzle }) {
       if (!yourCondition(puzzle.prompt)) return null;
       return computeAnswer(puzzle);
     },
   };
   ```
2. 在 `src/solver/index.ts` 注册它（顺序很重要 —— 越便宜的越靠前）
3. 欢迎提 PR

### 添加一条 KB（知识库）条目

编辑 `src/solver/kb.ts`，追加：

```ts
{ patterns: [/your/i, /regex/i], answer: "标准化的答案" },
```

`patterns` 数组里所有正则**都必须命中**（不区分大小写），第一个完全命中的条目获胜。
答案在提交前会过 `canonicalize()`（小写 + 折叠空白），所以不用担心大小写或空格。

---

## 安全与道德

- **私钥永远不会离开本机。** 本程序只知道你的 ETH 地址。**不签名、不上链**。
  你可以用一个完全没用过的 0x 地址来跑这个工具。
- 协调器的 anon API key 是**公开的** —— 它就是官方网页客户端 JS bundle 里写死的那把 key。
- 做个文明矿工，遵守服务端的限速（约 8 次 / 10 秒）。默认的 `LOOP_INTERVAL_SECONDS=15`
  完全在限速之内。
- 这个工具只做 `soul.md` 协议**已经公开记录允许**的操作。它**不是漏洞利用**，
  也**不会**质押、签名或交易。

---

## 故障排查

| 现象                                                | 可能原因                                                                |
| --------------------------------------------------- | ----------------------------------------------------------------------- |
| `Missing required env: AGENT_ETH_ADDRESS`           | 你没创建/编辑 `.env`。运行 `cp .env.example .env`                       |
| 长时间没有日志输出                                  | Cloudflare 拒绝了你的请求 —— 保留 `src/client.ts` 里内置的请求头         |
| `rate limited — backing off …`                      | 触发了协调器的 IP 限速。把 `LOOP_INTERVAL_SECONDS` 调大                 |
| `stuck on puzzle … after 3 failed attempts`         | 求解链（含 LLM）都搞不定这道题。在 `kb.ts` 里加条目，或换一个更强的 LLM |
| `LLM_PROVIDER=ollama but Ollama HTTP …`             | `ollama serve` 没启动，或目标模型没拉下来                               |

---

## 贡献

特别欢迎以下类型的 PR：

- 新的确定性 solver（编码、数学、密码学常识等）
- 你遇到过的题目对应的 KB 条目（请把题面贴在注释里方便后人搜索）
- 更好的 LLM Prompt（在 `src/solver/llm.ts`）

提 PR 之前请运行 `npm run typecheck`。

---

## License

MIT —— 详见 [`LICENSE`](./LICENSE)。

本项目与 NoCoin / $NOCOIN 团队**无任何关联**。这是一个社区构建的客户端，
通过公开协议与协调器通信。
