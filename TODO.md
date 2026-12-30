# 待做

当前已实现：

- 方案 1（纯本机 + 自动触发）：插件把 `pc-box-1` 写入攻略站同源 `localStorage`、打开地下通道页并自动点击「生成推荐」，求解在攻略站浏览器 Web Worker 中完成。
- 方案 3（插件内自算）：`solver-worker.js` 打包攻略站生产地下求解器，在 offscreen document 的 Web Worker 中直接出每趟编队与可导入队伍文本，不打开攻略站。规则更新时执行 `node build-solver.mjs` 重新打包。

## 方案 2 · 地下阵容服务端接口（后续移入服务器）

状态：**待做**。服务端方案作为后续升级，目标是插件内一键出结果、不跳转攻略站、不占用玩家浏览器算力。

### 服务端

- GitHub Pages 只能托管静态文件，不能运行 Node 服务；攻略站继续留在 GitHub Pages，API 独立部署。
- 复用攻略站现成的生产求解器，不重写算法：`docs/.vitepress/theme/utils/undergroundBoxSolver.mjs`、`boxTeam/recommendations.mjs`，以及 `scripts/box-underground-example.mjs:8` 的 `nodeSolver()`（`node:worker_threads` 桥接 `compute.worker.mjs`）。部署需带上 `docs/.vitepress/theme/utils/` 与 `docs/.vitepress/data/`，不需要父级 `sim/core/engine.mjs`（该目录只影响原生引擎对照测试与数据生成脚本）。
- 最小 Node 服务（Express / Fastify），接口：

  ```http
  POST /api/underground/plan
  {
    "box": { "format": "pc-box-1", "mons": [...], "underground": {...} },
    "target": { "themes": ["flooded", "volcanic", ...], "starts": [1, 25, 50] },
    "quality": "quick",
    "windowMinutes": 900,
    "gameVersion": "0.6.342",
    "build": "89eb0ac82c"
  }
  ```

- 返回求解报告（每趟编队、成员下标、楼层与主题、预计收益、`rules` 指纹）；插件把 `mons` 下标映射回 `uid`，复用 `team-core.js` 的 `planImport()` / `performTeamImport()` 导入，继续沿用「闪光缺失用普通代替」与忙碌个体避让。
- 部署选型：Fly.io / Render / Railway / 自有 VPS 最贴合（常驻 Node，可直接跑 `nodeSolver()`，无超时）；Vercel / Netlify Functions 需改造 `node:worker_threads` 且只适合 `quick` 档；Cloudflare Workers CPU 时限过紧，不推荐。

### 约束与验收

- 隐私：Box 属于个人存档，必须 HTTPS + 鉴权，不落盘、日志不打印个体明细；按需设置短 TTL 缓存。
- 版本一致：请求带 `gameVersion` / `build`，服务端校验 `report.rules`，游戏更新后同步规则版本。
- 性能：`quick` 秒级，`standard` / `deep` 可能数十秒，采用异步任务 + 轮询，并做并发与缓存（Box 哈希 + `rules` + target + quality）。
- CORS：插件 `manifest.json` 的 `host_permissions` 放行 API 域名。
- 验收：同一份 Box 与条件下，服务端报告与攻略站浏览器端「我的 Box → 地下通道」结果一致。
