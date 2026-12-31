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

## 后续 · 本机求解器同步新洞窟

- 当前打包的 `solver-worker.js` 来自攻略站数据快照，仅包含旧版 6 个地下洞窟（水淹 / 火山 / 水晶 / 幽暗 / 远古 / 坑道）；新主题（繁茂 / 工业 / 冰封 / 骸骨 / 巢穴 / 陨石）在页面与弹窗的本机计算中会被跳过并提示。
- 等攻略站更新 `docs/.vitepress/data/win-targets.json`（12 个地下主题及对应野生 / 守卫数据）与求解器后，同步攻略站仓库、执行 `node build-solver.mjs` 重新生成 `solver-worker.js`，并把页面 / 弹窗 / README 中「仅旧版 6 个洞窟」的提示与限制一并更新。
