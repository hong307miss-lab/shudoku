# Kali's Sudoku — Round 7.3 正式生产发布 · 交付报告

- 项目：`/Users/mkh/Documents/trae_projects/discord-game1/shudu-medium-release`
- 分支：`feature/shape-shift-medium-release`
- 生产基准（发布前 `origin/main`）：`26294bf`
- 发布提交：`49f942e`
- 发布后追加修复：`94e8bab`（唯一异常：Web Audio 未捕获 rejection，见 §9）
- 发布后 `origin/main`：`94e8bab`
- 结论：**已受控正式发布到生产。** 门禁全过、按快进推送、Railway 自动部署成功、线上核心资源与最新提交字节一致、线上验收 23/23、Medium 可玩、Easy 不变、400 天清单全量通过。**未发生回滚。** 全程未 force push，未改 Railway 环境变量 / 数据库 / Discord Portal。

---

## 1. 发布前后远程 SHA

| 时点 | `origin/main` | 说明 |
| --- | --- | --- |
| 发布前 | `26294bf` | 生产基准（gate 确认未被改动） |
| 发布（§4） | `49f942e` | 9 个已验收研发提交的发布链 HEAD，快进推送 |
| 发布后修复（§9） | `94e8bab` | Web Audio 生命周期 rejection 修复，快进推送 |

- 发布链（`26294bf..HEAD`）共 **10 个提交**：

```
94e8bab fix(shape): swallow the Web Audio lifecycle rejections
49f942e docs(shape): record the round 7.3 medium daily release readiness
21497c8 docs(shape): record the round 7.2 game feel delivery
4ae37c0 feat(shape): give Shape Shift a daily reminder, sound and a completion flight
ad1e5c9 fix(shape): verify the shipped Medium daily snapshot and label the dedup calibers
74bd9b5 docs(shape): record the round 7 Medium integration delivery
18c2428 feat(shape): integrate the sixteen-cell Medium onto the production baseline
cd9d7bc feat(shape): give the Shape catalogue a three-tier layout
f615f5f feat(shape): give Medium its own butterfly rules, not an Easy step-count clone
c498241 feat(shape): rework the Shape catalogue, make FOLD legible, and ship Shape Shift Medium
```

- 差异规模：`git diff --stat 26294bf..HEAD` → `62 files changed, 38108 insertions(+), 1664 deletions(-)`。
- 旧热修复 `937001f` **不是** 发布链祖先（`git merge-base --is-ancestor 937001f HEAD` 退出码 `1`）。
- 发布链中**无** Hard / Hell / Free Play / Playground 相关提交。

---

## 2. Railway 部署状态与生产版本证据

- 部署平台：Railway（`server: railway-hikari`，GitHub → Railway 自动部署，未手工改任何环境变量）。
- 响应头：`cache-control: no-store`、`pragma: no-cache`（避免缓存错配）。
- **核心资源字节级比对**（`git hash-object` 本地 blob vs 线上 GET 内容，全部一致）：

| 资源 | 结果 |
| --- | --- |
| `app.js` | ✅ MATCH |
| `styles.css` | ✅ MATCH |
| `index.html` | ✅ MATCH |
| `shape-sudoku/shape-shift-easy/ui/app.js` | ✅ MATCH（修复后 = `107b667`） |
| `shape-sudoku/shape-shift-easy/ui/index.html` | ✅ MATCH |
| `shape-sudoku/shape-shift-easy/ui/styles.css` | ✅ MATCH |
| `shape-sudoku/shape-shift-easy/ui/engine.js` | ✅ MATCH |
| `shape-sudoku/shape-shift-easy/ui/game-state.js` | ✅ MATCH |
| `shape-sudoku/shape-shift-easy/ui/daily-manifest.js` | ✅ MATCH |
| `shape-sudoku/shape-shift-easy/ui/daily-manifest-medium.js` | ✅ MATCH |
| `puzzle-bank/medium.js` | ✅ MATCH |

- Medium 专属文件在基线 `26294bf` 不存在、发布后线上存在且 hash 匹配（证明服务端确已更新，而非仅凭 push 成功断言）。
- 轮询确认：修复推送后，线上 `shape-sudoku/shape-shift-easy/ui/app.js` 由旧 blob `a32f3cd` 切换为新 blob `107b6675fbe92a4a0efcabbb7ca0264a71fe53eb`（94045 → 94379 bytes），即 Railway 已完成重部署。

---

## 3. 前后健康检查

`GET https://sudoku.kalis-sweetsecret.com/api/health`：

```json
{"ok":true,"protocolVersion":3,"rooms":0,"sockets":0,
 "leaderboard":{"boards":0},
 "discordAuth":{"clientId":"1541798952150499349",
                "clientSecretConfigured":true,
                "sessionSecretConfigured":true}}
```

- HTTP 200；`ok=true`；`rooms=0`、`sockets=0`、`leaderboard.boards=0` → 发布前无活跃会话、无待保护状态，可安全部署。
- Discord 认证配置齐备（clientSecret / sessionSecret 均已配置）。
- **未宣称零中断**：本报告只陈述部署成功与功能可用，不对会话中断作绝对保证。

---

## 4. Medium 线上可玩证据

线上验收脚本（加载生产 `index.html`，WebKit 1226×560）**23/23 通过**，关键 Medium 证据：

| 项 | 证据 |
| --- | --- |
| Medium 可进入 | `daily` = `medium`，棋盘 **16 格**，题 ID `shape-shift-medium-2026-12-17` |
| 数字键盘 1..8 | `[1,2,3,4,5,6,7,8]` |
| 唯一解 | ✅ 在完整规则集下唯一 |
| 双必要性 | ✅ fold 与 veins 两条规则均必要 |
| 纯逻辑可解 | ✅ 40 步（≥30） |
| 无答案调试入口 | ✅ 生产无 answer-debug bar |
| 无测试日徽标 | ✅ 无 test-day badge |

---

## 5. Easy 不变证据

| 证据 | 值 |
| --- | --- |
| Easy 快照 blob（`HEAD` 与 `26294bf`） | `91fbb6560c033cea4849e321e846f514b0587a80`（**完全相同**） |
| Easy 规则版本 | `shape-shift-easy-rules-v3`（未变） |
| 线上 Easy 棋盘 | 12 格，键盘 1..6 |
| 线上 Easy 入口 | `easy` 可玩 |

Easy 快照与生产基准字节一致，本轮未改动 Easy 题库。

---

## 6. 400 天清单验证

正式清单 `ui/daily-manifest-medium.js`（blob `10c8c677ee7eda09fee6fbe18df7b83a2b7cdc86`）覆盖 `2026-12-01 … 2028-01-04`，`generatedDays = 400`。

| 校验项 | 结果 |
| --- | --- |
| 发布成功 | ✅ 400/400，`failures=0` |
| 唯一解 | ✅ `notUnique=0` |
| 双必要性（fold ∧ veins 必需） | ✅ `gateFail=0` |
| 无猜测逻辑可解 | ✅ `needsGuess=0` |
| 严格 canonical 独特 | ✅ `uniqueCanonicals=400` |
| 结构校验 `verifyManifest().ok` | ✅ `true` |
| 不合格题目 | ✅ 0 |
| 东京日期固定出题 | ✅ `TIME_ZONE = Asia/Tokyo` |
| 快照 vs 重建漂移 | ✅ `drift=0`、`missing=0` |

> 历史 `363 / 363 / 362` 为**未去重的原始单盐每日流**诊断量，非发布结果；发布清单层已跨日严格去重。详见 `round7-3-delivery.md`。

---

## 7. 目录与 Game Feel 验收

线上 smoke 通过（三档目录与 Game Feel 全在）：

- **三级目录**：featured 卡（Shape Shift，`action=PLAY`）+「Coming Next」层 +「More Shapes」层。
- **难度门禁**：Easy ✅ 可玩、Medium ✅ 可玩、Hard ⛔ 仍锁定、Hell ⛔ 仍锁定。
- **Game Feel**：
  - 每日更新提醒：`"Daily Challenge · New puzzle every day"` ✅
  - Sound 开关并记忆状态：`{label:"Sound On", aria:"true"}` ✅
  - 完成弹窗 + 起飞（flight）面板已接线 ✅
- **无未捕获页面错误**、**无 4xx/5xx 资源**。

---

## 8. Discord / Classic 回归

| 项 | 结果 |
| --- | --- |
| 全仓 `node --test` | **384 / 384 通过** |
| Shape 浏览器验收 `ui/browser-acceptance.cjs`（webkit，6 viewport） | **498 / 498 通过，0 失败** |
| Universe→Shape→Shape Shift 集成验收 `universe-shape-shift-acceptance.cjs` | **192 / 192 通过，0 失败** |
| Discord 布局热修复脚本 | `discord-layout-hotfix.cjs` 保留，相对 `26294bf` 0 删除 |
| Discord 相关 CSS | 计数持平（`144 == 144`），未回退 |
| Classic 三卡大厅 | 保留 |

---

## 9. 是否发生回滚或异常

**未发生回滚。**

发布过程中出现 **1 处异常**，已定位并修复：

- **现象**：集成验收 `universe-shape-shift-acceptance.cjs` 在 `enter → digit → fold → back → exit/re-enter` 序列下报 `Unhandled Promise Rejection: InvalidStateError: Context is closed`，导致 6 项 `no uncaught page error` 断言失败（186/192）。
- **根因**：`createSound(store)` 中 Web Audio 的 `resume()` / `suspend()` / `close()` 返回 Promise，在音频上下文正在关闭或无音频设备时会 reject；未捕获即冒泡为页面错误（与用户可见行为无关）。
- **修复**：为上述三处生命周期 Promise 加 `.catch`（仅吞掉 rejection，不改变可听行为），提交 `94e8bab`，快进推送并确认 Railway 重部署（线上 blob `a32f3cd → 107b667`）。
- **修复后**：`universe-shape-shift-acceptance.cjs` **192/192**、`node --test` **384/384**、`browser-acceptance.cjs` **498/498**，全绿无回归；线上 smoke **23/23**。

全程**未 force push**，未修改 Railway 环境变量 / 数据库 / Discord Portal。

---

## 10. 真实 Discord 待人工验收事项

以下需在真实 Discord 客户端内人工确认（自动化已覆盖桌面/移动 viewport，但 Discord iframe 与真实音频设备需人工）：

1. **Discord 内布局**：在 Discord Activity iframe（1226×560、390×844）中打开，确认三级目录、Shape Shift Easy/Medium 棋盘、OPEN/FOLD 无溢出或裁切。
2. **音频**：在真实设备上点 Sound 开关，确认音效正常播放、状态可记忆；切换难度/退出重入不再出现控制台 `InvalidStateError`。
3. **Medium 每日题**：确认当日（东京日历）Medium 为 16 格 / 1..8，服务端与客户端题 ID 一致。
4. **完成弹窗 + 起飞动画**：完成一局触发完成弹窗与蝴蝶起飞，确认不重复播放。
5. **Classic 多人**：创建/加入房间、Discord 认证、排行榜显示正常。
6. **每日更新提醒**：跨日确认提醒文案与题目刷新。

---

## 附：关键快照 blob

- Easy `ui/daily-manifest.js` = `91fbb6560c033cea4849e321e846f514b0587a80`
- Medium `ui/daily-manifest-medium.js` = `10c8c677ee7eda09fee6fbe18df7b83a2b7cdc86`
- Shape UI `ui/app.js`（修复后）= `107b6675fbe92a4a0efcabbb7ca0264a71fe53eb`

完成发布、验收与报告。停止；不继续开发 Free Play / Hard / Hell，不微调蝴蝶特效，不修改 Kali's Playground。
