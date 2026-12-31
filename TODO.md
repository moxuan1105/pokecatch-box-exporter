# 待做

当前已实现：

- 方案 1（纯本机 + 自动触发）：插件把 `pc-box-1` 写入攻略站同源 `localStorage`、打开地下通道页并自动点击「生成推荐」，求解在攻略站浏览器 Web Worker 中完成。
- 方案 3（插件内自算）：`solver-worker.js` 打包攻略站生产地下求解器，在 offscreen document 的 Web Worker 中直接出每趟编队与可导入队伍文本，不打开攻略站。规则更新时执行 `node build-solver.mjs` 重新打包。

## 方案 2 · 地下阵容服务端接口

状态：**已完成并上线**。独立 Node 项目 `nodeProject/underground-solver-api` 已部署在 `test.yaohaiqing.top`（systemd 单元 `underground-solver-api` 监听 `127.0.0.1:3003`，nginx 经 HTTPS 反代 `https://test.yaohaiqing.top/api/underground/`），插件弹窗已默认接入服务端计算，并扩展到神兽挑战 / 精英、宝可方块首领、糖果工厂、世界首领等可单独配队的挑战。

### 服务端

- GitHub Pages 只能托管静态文件，不能运行 Node 服务；攻略站继续留在 GitHub Pages，API 独立部署在同一台服务器。
- 复用攻略站现成的生产求解器，不重写算法：项目 `solver/` 目录保留 `docs/.vitepress/theme/utils/` 与 `docs/.vitepress/data/` 的相对路径传递闭包，`src/solver.js` 用 `node:worker_threads` 桥接 `compute.worker.mjs`（与 `scripts/box-underground-example.mjs:8` 的 `nodeSolver()` 同款）。游戏更新后替换 `solver/data/*.json` 并重启服务即可同步规则版本。
- Express 服务（`app.js` / `src/server.js` / `src/jobs.js`），接口：

  ```http
  POST /api/underground/plan
  Authorization: Bearer <API_TOKEN>
  {
    "box": { "format": "pc-box-1", "mons": [...], "underground": {...} },
    "target": { "themes": ["flooded", "volcanic", ...], "starts": [1, 25, 50] },
    "quality": "quick",
    "windowMinutes": 900,
    "gameVersion": "0.6.342",
    "build": "89eb0ac82c"
  }
  ```

  - `mode` 支持 `underground`（地下通道）、`elite`（神兽挑战 / 精英 / 捕获 / 联盟）、`bloc`（宝可方块首领）、`candy`（糖果工厂）、`world`（世界首领护盾 / 捕获），统一由 `createRecommendationSolver` / `solveWorld` 调用攻略站生产求解器；`GET /api/underground/catalog` 返回带中文名的可选目标清单。
  - 缓存命中直接 `200` 返回 `report`；否则 `202` 返回 `jobId` + `pollUrl`，由 `GET /api/underground/jobs/:id` 轮询进度与结果，`DELETE` 可取消任务。同时兼容插件本机求解器的顶层 `themes` 请求形状。
  - 返回求解报告（每趟编队、成员下标、楼层与主题、预计收益、`rules` 指纹）；插件接入时把 `mons` 下标映射回 `uid`，复用 `team-core.js` 的 `planImport()` / `performTeamImport()` 导入，继续沿用「闪光缺失用普通代替」与忙碌个体避让。
- 令牌保存在服务器 `/etc/systemd/underground-solver-api.env`（600 权限）及 `serviceConfig/secrets/underground-solver-api.env`；部署配置见项目 `deploy/`。

### 约束与验收

- 隐私：已落地 —— 仅监听回环地址、nginx 终止 HTTPS、Bearer 令牌鉴权，Box 不落盘，日志只记录状态码/耗时/任务号/错误码，短 TTL 内存缓存（默认 10 分钟）。
- 版本一致：已落地 —— 请求 `gameVersion` / `build` 与服务端不一致返回 `409 VERSION_MISMATCH`；输出前校验 `report.rules`，规则指纹包含 `win-rules.json` 的 sha256/version/build 与求解算法版本（当前 `under-12-dynamic-3`，已同步游戏 v0.6.35 的 12 个地下主题与新的挖掘耗时 / 动态规划算法）。
- 性能：已落地 —— 异步任务 + 轮询，默认并发 2 个求解任务、排队上限 20，缓存键含 Box 哈希 + `rules` + target + quality。
- CORS：已落地 —— nginx 支持 HTTPS，服务端允许 `chrome-extension://*` 与配置来源跨域，插件 `manifest.json` 的 `host_permissions` 已放行 `https://test.yaohaiqing.top/*`。
- 验收：已通过 —— `pnpm test` 中的同输入一致性测试与攻略站生产求解器报告逐项一致（编队顺序、成员下标、楼层与主题）。
- 插件接入：弹窗「计算推荐阵容（服务端 / 本机）」默认服务端计算，带令牌调用 `POST /api/underground/plan` 并轮询任务；挑战目标来自 `/catalog`，结果映射回 Box 下标后生成队伍文本，复用游戏「导入队伍」流程。地下通道页面另注入「服务端计算」按钮，由弹窗开关控制显隐，按游戏内实际开启的 1–4 个探险位置、洞窟与起层计算并在页面浮层展示可复制队伍文本；神兽挑战队伍界面同样按弹窗开关注入「服务端计算」按钮，自动识别当前首领与难度（普通捕获 / 精英 I–V / 异色 / 超级团体战），计算完成后自动导入首选队伍安排上阵，并保留复制备选方案。

## 已同步 · 本机求解器 12 洞窟

- `solver-worker.js` 已同步游戏 `0.6.401` 的 12 个地下洞窟主题与新版波次分支报告（`branches.byWave` / `branches.nodes`）。
- 页面「本机计算」与弹窗本机计算均已支持 12 个洞窟，并从波次分支报告中按已开启坑位提取行程。
- 后续攻略站再次更新规则时，同步攻略站仓库后执行 `node build-solver.mjs` 重新生成 `solver-worker.js` 与 `compute-worker.js` 即可。

## 已同步 · 本机求解器多线程

- `build-solver.mjs` 同时产出 `solver-worker.js`（ESM，求解调度）与 `compute-worker.js`（IIFE，单个并行计算槽），求解器通过嵌套 Worker 真正并行计算，创建失败时回退到线程内模拟槽位。
- 弹窗底部新增「本机计算线程数」设置（`chrome.storage.local` 键 `solveThreads`），可选自动（逻辑核心数一半）或 1 / 2 / 4 / 8 …（不超过当前电脑逻辑核心数，且求解器最多 8 线程）；弹窗与游戏页「本机计算」按钮均按该设置请求 `threads`。
- 修复游戏页「本机计算」一直停在计算中：offscreen 文档只能使用 `chrome.runtime`，且 `chrome.runtime.sendMessage` 不会送达 content script；现由 `solver-host.js` 附带来源标签页信息，`background.js` 用 `chrome.tabs.sendMessage` 把进度与结果转发到对应标签页。

## 已同步 · 方案偏好与今日剩余次数

- 攻略站报告同时返回 `income`（总收益优先）与 `easy`（省操作优先）两套方案；弹窗计算区新增「方案偏好」（`chrome.storage.local` 键 `ugPlan`），弹窗与页面结果面板均可即时切换两套方案，无需重新计算。
- `box.js` 新增 `undergroundStatus(save)`：按存档 `under.day`（Europe/Paris 日切）、`under.sent`（缺失时回退 `under.used` 人数 ÷ 3）与坑位数对应的每日上限 8/9/10/10 计算今日剩余趟数；弹窗摘要、本机计算提示与页面结果面板都会显示，剩余不足时结果只截取前 N 趟。
- 游戏页本机计算浮层内置「方案偏好 / 计算档位」设置行（与弹窗共用 `ugPlan` / `ugQuality` 存储键，弹窗的档位现也已持久化）；改方案即时切换结果，改档位下次计算生效。
- 「自动」线程默认降为最多 4（手动仍可选至 8）：每个计算 Worker 都会加载一份约 2MB 的求解器包，线程过多加上大 Box 可能挤爆 offscreen 进程内存导致扩展崩溃。

- 游戏页「队伍·宝可方块首领」与「队伍·糖果工厂」队伍界面标题栏注入「本机计算」按钮：点击后弹出目标面板（首领 16 选 + 口味，或今日属性 18 选；尝试从标题后缀 / 方块或糖果界面可见首领头像、属性图标自动识别并预选），确认后本机计算；结果面板可复制并可一键「导入首选队伍」（走队伍导入对话框，方块 10 格自动识别）。首领清单与攻略站 `data.bloc.bosses` 一致。

## 已同步 · 神兽挑战本机计算，服务端计算隐藏

- 新增 `recommend-entry.js` → `recommend-worker.js`：打包攻略站 `createRecommendationSolver`（elite / bloc / candy / world），由 `solver-host.js` 按 `request.mode` 路由（非 underground 走 recommend Worker），复用同一套嵌套 `compute-worker.js` 并行槽与线程数设置。
- 神兽挑战页按钮改为「本机计算」：直接从页面识别 `{id, tier, encounter}` 构建目标（普通捕获先按洞窟目标尝试，`INVALID_TARGET` 时自动换游走目标重算一次），请求携带 `simulation` 上下文与游戏昼夜（20:00–08:00 为夜）；结果浮层支持复制与自动安排上阵。
- 弹窗隐藏「计算方式」与服务端配置卡片；弹窗「计算内容」本机计算支持地下通道与宝可方块首领 / 糖果工厂 / 世界首领（神兽精英在游戏页计算，弹窗选项停用）。挑战目标清单由 `recommend-worker.js` 内置数据直接生成（`pcie-catalog` 消息，弹窗加载前先确保 offscreen 进程存在，加载中 / 失败在下拉框内提示并可重试），方块口味 = 辣/酸/涩/苦/甜（atk/def/spa/spd/spe），糖果工厂按巴黎今日日期与所选属性模拟，世界首领提供护盾（3 队分配）与捕获两个目标；服务端计算入口全部下线（相关代码保留，便于日后恢复）。
