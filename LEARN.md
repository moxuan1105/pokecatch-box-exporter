# PokeCatch Box 导出 · 项目学习指南

本文档帮你系统理解这个 Chrome 扩展的架构、每个文件的职责、核心数据流，以及开发过程中踩过的坑。建议按「第 1 章 → 第 3 章 → 第 5 章」的顺序读，再对照源码逐个模块消化。

---

## 1. 项目是什么

一个 Manifest V3 (MV3) Chrome 扩展，服务于网页游戏 PokeCatch（`pokecatch-online.app`）和 Poke'Boom（`pokeboom-online.club`），核心功能：

| 功能 | 入口 | 关键文件 |
| --- | --- | --- |
| 导出 Box JSON / 备份完整存档 | 弹窗 | `box.js`、`popup.js` |
| 按当前 Box 生成地下阵容（打开攻略站自动计算） | 弹窗 | `box.js`、`popup.js` |
| 地下通道「本机计算」（离线求解，支持 12 洞窟、多线程） | 弹窗 + 游戏页按钮 | `solver-*`、`background.js`、`content.js` |
| 服务端计算（地下通道 / 神兽精英 / 方块首领 / 糖果工厂 / 世界首领） | 弹窗 + 游戏页按钮 | `popup.js`、`content.js`、`background.js` |
| 快速导入队伍 / 列表 +1 / 全部 +1 | 游戏页按钮 | `team-core.js`、`content.js`、`boom-box.js` |
| 一键关闭所有章节循环 | 弹窗 + 地图标题栏 | `loops.js`、`content.js` |
| 被遮挡 / 后台时继续推进地图 | 弹窗开关 | `bg-run-hook.js`、`bg-run-bridge.js`、`background.js` |

隐私原则：导出与本机计算完全离线；只有「服务端计算」会把 Box 通过 HTTPS 发到自建接口；所有设置存 `chrome.storage.local`，不改写游戏存档。

---

## 2. Chrome 扩展基础概念（先补这一课）

- **content script（内容脚本）**：注入到游戏网页里运行的 JS（`manifest.json` 的 `content_scripts`），能操作页面 DOM，但与页面 JS 隔离（除非指定 `world: "MAIN"`）。本项目的 UI 按钮（导入队伍、本机计算、+1）都是 content script 注入的。
- **popup（弹窗）**：点扩展图标弹出的页面（`popup.html` / `popup.js`），是主要设置和操作面板。
- **service worker（后台脚本）**：`background.js`。MV3 的 service worker **闲置约 30 秒就会被杀掉**，不能承载长时间计算，只做消息中转、定时器代理和创建 offscreen。
- **offscreen document（离屏文档）**：`chrome.offscreen.createDocument({url:'solver.html', reasons:['WORKERS']})` 创建的隐藏页面，**不会被浏览器杀掉**，专门用来跑长任务（本机求解器）。注意：offscreen 里**只能用 `chrome.runtime` API**，没有 `chrome.tabs`、`chrome.storage`。
- **Web Worker**：后台线程。本项目有三层 Worker：offscreen 里的 `solver-worker.js`（调度），它再嵌套创建多个 `compute-worker.js`（并行计算槽）。
- **消息传递**：
  - content script → 扩展页面：`chrome.runtime.sendMessage`（可收到响应）。
  - 扩展页面 → content script：**必须用 `chrome.tabs.sendMessage(tabId, msg)`**，`chrome.runtime.sendMessage` 是到不了的（这是本项目踩过最大的坑，见第 8 章）。
  - `chrome.runtime.onMessage` 监听器如果收到了带回调的消息，**必须调用 `sendResponse`**（或返回 `true` 表示异步回复），否则发送方报 `The message port closed before a response was received.`
- **`chrome.storage.local`**：扩展设置持久化（开关、服务器地址、线程数等），扩展重载不丢。

---

## 3. 文件清单与职责

```
pokecatch-box-exporter/
├─ manifest.json          扩展清单：权限、content_scripts 注入规则、版本号
├─ background.js          service worker：offscreen 创建、消息中转、定时器代理
├─ popup.html/.css/.js    弹窗：设置面板 + 计算操作台
├─ content.js             游戏页注入主力：所有按钮 / 浮层 / 消息监听
├─ box.js                 存档解析库（挂在 window.PokeCatchBox 上）
├─ dex-data.js            攻略站图鉴数据（910 个编号，用于过滤 / 名字映射）
├─ team-core.js           队伍文本解析与导入（PokeCatchTeamCore）
├─ boom-box.js            Poke'Boom 专用存档解析（IndexedDB）
├─ loops.js               关闭章节循环的页面自动化
├─ bg-run-hook.js         MAIN world 钩子：劫持游戏计时器
├─ bg-run-bridge.js       ISOLATED world 桥：与 background 的定时器通道
├─ solver.html            offscreen 入口页面（空壳，只加载 solver-host.js）
├─ solver-host.js         offscreen 宿主：管理 solver Worker 与任务表
├─ solver-entry.js        求解器 Worker 源码（构建入口之一）
├─ compute-entry.js       计算 Worker 源码（构建入口之二）
├─ solver-worker.js       构建产物：完整求解器（ESM，约 2.2MB，勿手改）
├─ compute-worker.js      构建产物：单个并行计算槽（IIFE，勿手改）
├─ build-solver.mjs       esbuild 打包脚本：guide 仓库 → 上面两个产物
├─ extract.js / raw.js    开发用的存档提取片段（在游戏页控制台执行）
├─ README.md / TODO.md    用户文档与开发记录
└─ icons/                 图标
```

**重要**：`solver-worker.js` 和 `compute-worker.js` 是构建产物。改了 `solver-entry.js` / `compute-entry.js` 后必须跑 `node build-solver.mjs` 重新生成。

---

## 4. 核心数据流

### 4.1 导出 Box / 备份存档

```
popup.js ──chrome.scripting.executeScript──► 游戏页执行 extract.js / raw.js
   ▲                                            │
   └────────── 返回 box JSON / 原始存档 ─────────┘
```

`box.js` 的解析管线（都在 `window.PokeCatchBox` 命名空间下）：

- `pickBox(save, accept?)`：从原始存档 `gachamon-save-v1` 里挑出可导出的个体，可传过滤函数。
- `trimToKnown(box, knownIds)`：按 `dex-data.js` 的图鉴过滤掉攻略站不认识的特殊形态，并**重映射地下派遣等下标**（否则导入会错位）。
- `undergroundBox(save)`：地下通道专用 Box —— 只保留 `source === 'box'` 且可用的个体。
- `undergroundBusy(s)`：排除规则的核心。已不可用的个体包括：
  - `under.slots[].team/mons`：正在洞窟远征中的；
  - `under.used`（仅当 `under.day === parisDayKey()`）：今天已出发的（游戏按 **Europe/Paris 时区**做日切，所以要用巴黎日期判断，不能用本地日期）；
  - `adv.event`（`raid:reg` / `fete15:reg` / 活动 id / `road`）：正在打神兽 / 团战 / 活动的；
  - `adv.zone`（`zone:id` / `zone.team` / `road`）：正在捕捉神兽 / 精英区域的；
  - `candy.run`：糖果工厂占用的。
- `parisDayKey()`：当前 Europe/Paris 日期字符串。

### 4.2 本机计算（重点，三层 Worker + 消息路由）

```
弹窗 popup.js                      游戏页 content.js
   │ pcie-solve {box,themes,           │ pcie-solve（同样消息）
   │  quality,threads}                 │
   ▼                                   ▼
        background.js（service worker）
        · 收 pcie-ensure-offscreen → 创建 offscreen 文档
        · 收带 targetTabId 的进度/结果 → chrome.tabs.sendMessage 转发给标签页
        ▼
        solver.html（offscreen document）
        solver-host.js：任务表 active Map，单例 solver Worker
        ▼
        solver-worker.js（module Worker，由 solver-entry.js 打包）
        · prepare()：freshDay + conditions 生成 target/context
        · threads = resolveThreads(request.threads)   ← 线程数在这里生效
        · createUndergroundSolver({workerFactory})
        ▼
        compute-worker.js × N（嵌套 Worker，由 compute-entry.js 打包）
        真正并行跑 Monte-Carlo 战斗模拟（createBlockComputer）
        ▼
   结果沿原路返回：solver-worker → solver-host ──runtime.sendMessage──►
        popup（runtime 广播直接收到）或 background → tabs.sendMessage → 游戏页
```

**线程数设置的完整链路**（学习「一个设置如何贯穿全链路」的好例子）：

1. `popup.html` 设置卡片 `<select id="solve-threads">`；
2. `popup.js` 按机器核数生成选项（1/2/4/8…，上限 = min(逻辑核心数, 8)，自动 = 核数一半），存 `chrome.storage.local` 的 `solveThreads`；
3. `popup.js` 与 `content.js`（`readUgSettings`）都把 `solveThreads` 放进 `pcie-solve` 请求的 `threads` 字段；
4. `solver-entry.js` 的 `resolveThreads()` 兜底解析（'auto' / 数字 / 非法值），钳制到 1–8；
5. 攻略站 `blockPool.mjs` 的 `poolLimit(limit, device)` 决定真实并发。`solver-entry.js` 给 `workerFactory` 挂了动态 `limit` getter 和一个「设备画像」（`hardwareConcurrency = max(8, threads*2)`、`deviceMemory=16`、非移动端），让 `poolLimit` 返回**恰好等于用户选择的线程数**，而不是攻略站保守的自动默认值；
6. 进度事件里的 `limit` / `peak` 会显示「N 线程」。

**并行兜底**：`workerFactory.fallback = localSlot`（MessageChannel 同线程模拟槽）。如果嵌套 Worker 创建失败（构造函数抛错），pool 自动降级为单线程继续算，不会整个失败。

### 4.3 服务端计算

```
popup.js / content.js ──pcie-server-fetch──► background.js（fetch，host_permissions 放行跨域）
                                                  │
                                                  ▼
                                   https://test.yaohaiqing.top/api/underground/
                                   POST plan → 202 jobId → GET jobs/:id 轮询
                                                  │
结果映射回 Box 下标 ◄─────────────────────────────┘
（team-core.js 生成可粘贴的队伍文本 → 游戏「导入队伍」）
```

要点：content script 受游戏页 CSP/CORS 限制，所以 HTTP 请求一律经 background 代理（`pcie-server-fetch`），由 background 的 `host_permissions` 完成跨域。

### 4.4 游戏页 UI 注入与页面自动化

`content.js`（约 2700 行）用 `setInterval(syncUi, 250)` 轮询当前游戏界面，按需创建/移除按钮：

- `ensureUgServerButton()`：地下通道页标题栏「本机计算」按钮 → `runUgLocalSolve()`（读已开启坑位 `readUgOpenBays()`、过滤 Box、发 `pcie-solve`，结果浮层展示每趟三人队）。
- `ensureEventServerButton()`：神兽挑战页「服务端计算」按钮。
- 队伍 / 电脑界面的「导入队伍」「+1」「全部 +1」（`team-core.js` 解析粘贴文本：名字 / Lv / R 阶 / 闪 → 编号）。
- `loops.js`：切地区 → 展开章节 → 逐个点关闭循环（`waitFor` 轮询等待 DOM）。
- 神兽 / 精英的「闪电鸟找不到」修复：`team-core.js` 解析时把「闪」作为独立 token 判定异色，避免误切「闪电鸟」的物种名。

### 4.5 被遮挡时继续推进（bg-run）

浏览器对**被遮挡标签页**的 `setTimeout/setInterval` 限流到 1 次/秒，游戏推进就变慢。方案：

- `bg-run-hook.js`（`world: "MAIN"`，注入进页面主世界）：劫持 `setTimeout` / `setInterval`，把长定时器交给桥；
- `bg-run-bridge.js`（ISOLATED world）：通过 `chrome.runtime.connect` 长连接把定时任务转发给 `background.js`；
- `background.js` 的 `pcie-bg-run` 端口：service worker 不受标签页可见性限流，替页面「计时」，到点发 `tick` 回去触发回调。

这是一个「MAIN world 钩子 + 双 world 桥 + SW 计时」三层协作的典型 MV3 模式，值得细读。

---

## 5. 消息协议速查

| 消息 type | 方向 | 作用 |
| --- | --- | --- |
| `pcie-ensure-offscreen` | 页面/弹窗 → background | 确保 offscreen 文档存在，回 `{ok}` |
| `pcie-solve` | 页面/弹窗 → background → offscreen | 发起本机求解；`request` 含 `box/themes/quality/threads` |
| `pcie-solve-progress` | offscreen →（background 转发）→ 页面/弹窗 | `{id, progress:{phase,done,total,limit,peak}}` |
| `pcie-solve-result` | offscreen →（background 转发）→ 页面/弹窗 | `{id, result:{status, income...}}` |
| `pcie-solve-cancel` | 页面/弹窗 → offscreen | 终止 Worker，全部回 CANCELLED |
| `pcie-server-fetch` | 页面/弹窗 → background | 代理服务端 HTTP 请求 |
| `pcie-bg-run`（长连接端口） | 页面桥 ↔ background | 定时器代理：schedule / clear / tick |

`id` 是任务标识：弹窗用数字自增，页面用 `'ug-page-' + 序号`；进度/结果靠它匹配到对应 UI。来自页面的任务，offscreen 回信时附带 `targetTabId` / `targetFrameId`（取自 `sender.tab`），由 background 用 `chrome.tabs.sendMessage` 定向投递。

---

## 6. 求解器与攻略站的关系

`solver-entry.js` 打包的是攻略站仓库（`../pokecatch-online-guide-main/docs/.vitepress/theme/utils/`）的生产代码：

- `undergroundBoxSolver.mjs`：`createUndergroundSolver({workerFactory, events})` —— 调度、分支策略（`solveBranches`）、报告；
- `undergroundBoxSamples.mjs`：把任务切成「块（block）」喂给 worker 池，带 LRU 缓存与复用统计；
- `boxTeam/blockPool.mjs`：worker 池本体。`poolLimit(requested, device)` 决定并发上限（攻略站自封顶 8）；页面隐藏时自动降为 1；
- `boxTeam/computeBlock.mjs`：单个块的战斗模拟（`computeBlock(data, cb)`）。

我们的改动只有三处「胶水」：
1. `solver-entry.js`：提供真实嵌套 Worker 工厂 + fallback + 线程数设备画像；
2. `compute-entry.js`：把 `computeBlock` 包成独立 Worker 脚本；
3. `build-solver.mjs`：双入口打包（solver 用 `format:'esm'`，compute 用 `format:'iife'` 的经典 Worker，避免嵌套模块 Worker 的兼容问题）。

**同步攻略站新规则**：`git pull` 攻略站仓库 → `node build-solver.mjs` → 重新加载扩展。本地求解返回的报告兼容两种结构：新版 12 洞窟 `report.income.branches.byWave` / `branches.nodes`，旧版 `income.trips`（`popup.js` 的 `undergroundTrips()` 与 `content.js` 的 `ugReportTrips()` 都做了兼容）。

---

## 7. 开发与发布流程

```bash
# 1. 加载扩展
#    chrome://extensions/ → 开发者模式 → 加载已解压的扩展程序 → 选本目录

# 2. 改了求解器源码后重新打包（需要攻略站仓库在相邻目录）
node build-solver.mjs

# 3. 语法检查
node --check popup.js && node --check content.js && node --check solver-host.js

# 4. 版本号：manifest.json 的 "version"，每次发布 +1（功能 +0.1，修复 +0.0.1）
```

改完代码后：`chrome://extensions/` 点「重新加载」→ **刷新游戏页**。扩展重载后，旧页面里的 content script 上下文已失效（见下），必须 F5。

---

## 8. 踩过的坑（都是真实教训，值得背下来）

1. **`chrome.runtime.sendMessage` 到不了 content script**。
   offscreen 只能用 `chrome.runtime`，而 runtime 广播只发给扩展页面（popup / background / offscreen）。游戏页「本机计算」曾因此永远卡在「正在本机计算」——计算早就完成了，只是结果送不到页面。
   修法：offscreen 回信时带上 `sender.tab.id`（`targetTabId`），由 background 用 `chrome.tabs.sendMessage(tabId, msg)` 定向投递。

2. **`onMessage` 监听器必须调用 `sendResponse`**。
   收到带回调的消息却不回复，发送方会报 `The message port closed before a response was received.`。`solver-host.js` 收到 `pcie-solve` 后先回 `{ok:true}` 再异步计算，就是这个原因。

3. **扩展重载后旧 content script 失效**：报 `Extension context invalidated.`。
   所有 `chrome.*` 调用都会抛错。`content.js` 用 `localSolverErrorText()` 把它翻译成「请刷新游戏页（F5）」。

4. **MV3 service worker 约 30 秒被杀**：长计算绝不能放 background，所以才有 offscreen + Worker 的架构。

5. **游戏按 Europe/Paris 日切**：判断「今天已出发」必须用巴黎日期（`parisDayKey()`），用本地日期会在跨时区时错排已用过的宝可梦。

6. **构建产物不要手改**：`solver-worker.js` / `compute-worker.js` 是 minify 过的 esbuild 产物，改动只会丢；要改就改 `*-entry.js` 再 `node build-solver.mjs`。

7. **嵌套 Worker 用经典（IIFE）而不是模块 Worker**：`compute-entry.js` 打包成 `format:'iife'`，用 `new Worker(new URL('./compute-worker.js', import.meta.url))` 创建，兼容性最稳；并留了 `workerFactory.fallback` 在创建失败时退回单线程。

---

## 9. 建议的阅读顺序

1. `manifest.json` → 看清权限与注入规则（哪个文件注入到哪个站、什么时机）；
2. `popup.html` + `popup.js` 的 `init()` → 理解设置面板与 `chrome.storage` 读写模式；
3. `box.js` 的 `pickBox` / `undergroundBusy` → 存档结构与排除规则；
4. `content.js` 的 `syncUi()` → 按钮注入的轮询模式，然后挑一个功能（如 `runUgLocalSolve`）读完整个链路；
5. `background.js` → 消息中转与 offscreen 创建；
6. `solver-host.js` → `solver-entry.js` → `build-solver.mjs` → 对照攻略站 `blockPool.mjs` 理解并行与线程数；
7. `loops.js` / `bg-run-*.js` → 页面自动化的两种模式（DOM 轮询 vs 定时器劫持）。

## 10. 可以动手的练习

- 给「计算档位」（`ugQuality`）加一个新档位，体会设置从 popup → 请求 → 求解器的链路；
- 在 `undergroundTrips()` 里加一行调试输出，跑一次本机计算，观察进度事件的 `phase / done / total / limit / peak`；
- 仿照 `bg-run-bridge.js`，把某个 content script 的耗时操作挪到 background 计时；
- 给本机计算结果浮层加一个「按收益排序」按钮，练习 content script 的 DOM 操作与状态管理。
