# Kali's Sudoku — Round 9.1 · Shape Shift Hard 正式游戏接入 · 交付报告

- 项目（研发 worktree）：`/Users/mkh/Documents/trae_projects/discord-game1/shudu-hard`
- 分支：`feature/shape-shift-hard`
- 本轮起点 HEAD：`403b390`（`feat(shape): research the round 9 Shape Shift Hard twenty-cell maths`）
- 生产基准 `origin/main`：`d20704a`
- 本轮性质：**仅本地开发、测试、提交；未 push、未部署；未改动 Kali's Playground；未开发 Hell；未扩大到其他 Shape 玩法。**
- 结论：Round 9 已验证的 20 格蝴蝶（Hard）已接入为**第三个可玩难度**，同时支持 **Daily Challenge** 与 **Free Play ∞**。难度栏现状为「Easy 可玩 12 格 / Medium 可玩 16 格 / Hard 可玩 20 格 / Hell Coming Soon」。全部门槛（唯一解 + 折叠必要 + 翅脉必要 + 无猜测）在 Hard Daily 400 天与 Hard Free Play 上全部通过；三难度存档、成绩、历史互相隔离、零污染。
- 自动化证据：Shape 单元/数学 **170/170**、根集成 **32/32**、浏览器验收 **762/762**（其中 Hard 相关：六档 `layout-hard` 各 27、三档 `fold-hard` 各 9、`geometry/hard` 8、`free-play` 内 Hard 7）、Hard Daily 400 天 **400/400，0 失败**。

---

## 1. Git 状态与本地提交

| 项 | 值 |
| --- | --- |
| 分支 | `feature/shape-shift-hard` |
| 本轮起点 HEAD | `403b390` |
| `origin/main` | `d20704a`（本轮未变，未 push） |
| 本轮新增本地提交 | 2 个（见下） |

```
<docs>   docs(shape): record the round 9.1 hard delivery            ← 承载本报告（本轮最终 HEAD）
4c985d4  feat(shape): ship the round 9.1 Shape Shift Hard twenty-cell level
403b390  feat(shape): research the round 9 Shape Shift Hard twenty-cell maths   （起点）
```

| 提交 | SHA | 内容 |
| --- | --- | --- |
| 功能 + 测试 + 素材 | `4c985d4` | 引擎注册、生成器/清单/每日、UI、样式、脚本、截图、验收报告、Hard 400 天报告 |
| 文档 | 本次提交（HEAD，`<docs>`） | `reports/round9-1-delivery.md`（本报告） |

> **本地最终 commit SHA 即本分支 HEAD（承载本报告的提交）**，在完成提交后由交付消息给出。Easy / Medium 的历史题库与存档沿用原口径，**未被改写**。

---

## 2. 修改文件清单

### 2.1 新增（本轮首次纳入提交）

| 文件 | 说明 |
| --- | --- |
| `ui/daily-manifest-hard.js` | Hard 400 天冻结 Daily 快照（`window.ShapeShiftDailyManifestHard`，rule `shape-shift-hard-rules-v1`） |
| `reports/daily-sample-hard-400d.{json,md}` | Hard 400 天生成可行性 + 唯一性 + 门槛逐日明细 |
| `reports/round9-1-delivery.md` | 本报告 |
| `screenshots/shape-shift-easy-ui/hard-*.png` 等 | 本轮新增截图（Hard 六档布局、Hard OPEN/FOLD、几何、三难度切换等，共 32 张新增） |

### 2.2 修改（均为增量；Easy / Medium 规则与输出未变）

| 文件 | 改动 |
| --- | --- |
| [solver/model.js](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu-hard/shape-sudoku/shape-shift-easy/solver/model.js) | 注释口径更新：Hard 由「研究注册」转为「正式上线」；`MODELS`/`modelFor`/`MODEL_DIFFICULTIES` 注册不变 |
| [generator/manifest.js](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu-hard/shape-sudoku/shape-shift-easy/generator/manifest.js) | `RULE_VERSIONS` 新增 `hard: 'shape-shift-hard-rules-v1'` |
| [generator/daily.js](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu-hard/shape-sudoku/shape-shift-easy/generator/daily.js) | `IMPLEMENTED_DIFFICULTIES=['easy','medium','hard']`，`PLANNED_DIFFICULTIES=['hell']` |
| [generator/shape-shift-generator.js](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu-hard/shape-sudoku/shape-shift-easy/generator/shape-shift-generator.js) | Hard 生成档（`HARD_SIZES=[5,6]`、`HARD_MIN_STEPS=30`、`HARD_MAX_ATTEMPTS=600`），档位自带 `maxAttempts` |
| [ui/app.js](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu-hard/shape-sudoku/shape-shift-easy/ui/app.js) | Hard 难度 `playable:true`；Hard 后翅轮廓 `HARD_HINDWING` 与 `hindPathFor(model)`（棋盘与飞行共用）；`dailySnapshotFor()` 支持 Hard；十格笔记网格（4 列）；数字键盘 `pad-10`；`0`→10 键位映射；含 10 项的折叠卡网格 `pairs-10`；规则文案按模型自适应 |
| [ui/styles.css](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu-hard/shape-sudoku/shape-shift-easy/ui/styles.css) | `.pairs-10`、`.pad-10`、`.ten-value` 及桌面 / 矮横屏 / 手机三档响应式 |
| [ui/index.html](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu-hard/shape-sudoku/shape-shift-easy/ui/index.html) | 加载 `daily-manifest-hard.js` |
| [ui/engine.js](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu-hard/shape-sudoku/shape-shift-easy/ui/engine.js) | 重新打包，内嵌 `solver/shape-shift-hard.js`（`window.ShapeShiftHard`） |
| [build-engine.js](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu-hard/shape-sudoku/shape-shift-easy/build-engine.js) | `ENTRIES` / `GLOBAL_EXPORTS` 加入 `shape-shift-hard.js` |
| [reports/build-manifest-snapshot.js](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu-hard/shape-sudoku/shape-shift-easy/reports/build-manifest-snapshot.js) | `TARGETS.hard` → `daily-manifest-hard.js` / `ShapeShiftDailyManifestHard` |
| [ui/browser-acceptance.cjs](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu-hard/shape-sudoku/shape-shift-easy/ui/browser-acceptance.cjs) | 接线 `geometry/hard`；新增 Hard Free Play 段；Hard 布局 / 折叠 / 几何套件（沿用并接线） |
| [app.js](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu-hard/app.js)（根） | `SHAPE_SHIFT_PLAYABLE_DIFFICULTIES` 加 `hard`；`SHAPE_SHIFT_SCRIPTS` 加 `daily-manifest-hard.js`；`ASSET_VERSION` 更新 |
| [variant-registry.js](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu-hard/variant-registry.js) | Hard `status: 'planned' → 'available'` |
| 测试：`ui/game-state.test.js`、`generator/shape-shift-generator.test.js`、`generator/manifest.test.js`、`app.shape-shift-integration.test.js`、`app.phase-e.universe.test.js` | 新增 Hard 用例（详见 §10） |
| `reports/browser-acceptance.{md,json}` | 重新生成（762/762） |
| `screenshots/shape-shift-easy-ui/*`（11 张已跟踪刷新） | 三难度共用视图刷新 |

**未改动，按要求**：Easy / Medium 的模型与规则、Easy 的 400 天题库、玩家既有存档、Shape Sudoku 目录结构、既有 Daily / Free Play 逻辑、音频、蝴蝶动画机制本体、Discord CSS 隔离、Classic Lobby / Room Hub / 多人、VIP/VVIP、以及 **Kali's Playground**。**Hell 未开发，继续 Coming Soon。**

---

## 3. Hard 20 格 OPEN / FOLD 截图

路径：`screenshots/shape-shift-easy-ui/`

| 用途 | 文件 |
| --- | --- |
| Hard 20 格 OPEN 全貌（基线几何） | `hard-20cell-board.png` |
| Hard 桌面 1440×900 OPEN / FOLD | `hard-desktop-1440x900.png`、`hard-desktop-1440x900-fold.png` |
| Hard 笔记本 1280×720 | `hard-laptop-1280x720.png` |
| Hard Discord 矮横屏 1226×560 OPEN / FOLD | `hard-discord-1226x560.png`、`hard-discord-1226x560-fold.png` |
| Hard 迷你矮屏 1000×520 | `hard-mini-1000x520.png` |
| Hard 手机 390×844 / 360×800 | `hard-phone-390x844.png`、`hard-phone-360x800.png` |
| 三难度切换（同屏重绘） | `difficulty-switch.png` |
| Medium 对照（16 格） | `medium-16cell-board.png`、`medium-desktop-1440x900-fold.png` |

OPEN 视图：左翼列 1–4、右翼列 6–9、中央身体列 5 承载 5 个装饰；上翼 = 行 1–2，下翼 = 行 4–5，行 3 为收束，共 **20 个可填格（L1–L10 / R1–R10）**。
FOLD 视图：沿身体对折，`c → 10−c`，得到 **10 对**镜像格，每对**和恒为 11**；折叠卡网格为五列两行的 `pairs-10` 布局。

---

## 4. 数字键盘 1–10 操作结果

- **键盘为单一控件**：Hard 的 `#numpad` 渲染 10 个按键，`data-digit="1"…"10"`。「10」是一个**完整输入值**，点按一次即录入 `10`，**不会**被解析成 `1` 与 `0` 两次输入（`buildNumpad` 以 `d` 单值建键，标签为 `10`）。
- **物理键盘**：`/^[0-9]$/` 命中；按下 `0` 映射为**值 10**（`digit = event.key === '0' ? WING_VALUES.length : Number(event.key)`），从而无需为「十」单设一个字母键；在无 10 的难度（Easy/Medium）上按 `0` 不做任何事。
- **布局**：`pad-10` 五列，1–10 排成两行五列，Erase 独占下一行整行；数字键盘 `font-size:21px` 保证两位「10」在矮横屏也舒适。
- **笔记网格**：十值域切换为 4 列小格，1–10 排成整齐的 4×3，两位「10」不挤压字号。
- **自动化证据**：
  - `layout-hard/*` 六档均断言 `#numpad button[data-digit="1"…"10"]` 全部可点击（如 `desktop-1440x900` 的 27/27 含 1–10 全部命中）。
  - `geometry/hard`：`a Hard-only cell can be clicked and filled` —— 点击 L10 并由 `pad` 录入值 `1`。
  - `ui/game-state.test.js`：`ten is one legal value on the Hard board: input, notes, undo and erase`、`a Hard restart returns to the clues and clears the ten`、`a save that carries a ten round-trips through the Hard board`（数字 10 的输入 / 笔记 / 撤销 / 擦除 / 重启 / 存档全链路）。

---

## 5. Hard Daily 400 天验证

来源：[daily-sample-hard-400d.md](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu-hard/shape-sudoku/shape-shift-easy/reports/daily-sample-hard-400d.md)（`node reports/run-daily-sample.js 400 2026-12-01 hard`）。

| 指标 | 值 |
| --- | --- |
| 跨度 | 2026-12-01 → 2028-01-04（400 天，Asia/Tokyo） |
| 可发布 | **400 / 400** |
| 失败 | **0**（失败率 0.00%） |
| 双必要性通过率 | **100.00%** |
| 人类逻辑（无猜测）通过率 | **100.00%** |
| 同日稳定率 | **100.00%** |
| 严格去重发布日历 | **400 / 400**，canonical 唯一，无法填日 **0** |
| 平均逻辑步数 | 68.3 |
| 线索数区间 | 5–6 |
| 生成耗时（总 / 平均 / 最大） | 2146 ms / 2.9 ms / 350 ms |

每一天均为合法、唯一、过双必要性门槛、且无需猜测的谜题；`givens` 落在 Hard 生成档 `[5,6]` 内。

---

## 6. Hard Free Play 出题及连续 3 局测试

来源：浏览器验收 `free-play` 段（Hard 子块 7/7），与本轮新增的 Hard Free Play 断言。

| 断言 | 结果 | 证据 |
| --- | --- | --- |
| Hard Free Play 过硬闸（20 格 / 1–10 / 折叠 11） | ✅ | `{"id":"shape-shift-hard-free-…","givenCount":6,"domain":10,"unique":true,"foldsNecessary":true,"veinsNecessary":true,"legal":true,"logicSolved":true,"collision":false}` |
| 与 Daily 清单（Hard 快照）零 canonical 碰撞 | ✅ | `L10=1,L1=8,L4=3,L8=9,R10=10,R3=5`（未与任何保留日重复） |
| 抽到的是全新且不同的题 | ✅ | `shape-shift-hard-free-2284739463` |
| 完成卡命名为 Hard | ✅ | `difficulty:"Hard"`、`solved:"Free Play Completed"` |
| **连续完成 3 局，每局只记一次** | ✅ | `{"completed":3,"bestMs":0,"lastMs":0}` |
| Free Play 从不写 Daily 成绩/历史 | ✅ | `daily keys=(none)` |
| 全流程无页面错误 | ✅ | — |

出题复用与 Daily **同一条** `generatePuzzle` + `dualNecessity` + `logicSolve` 管线，`difficulty='hard'` 走 `shape-shift-hard-rules-v1`；排除集为 Hard 400 天快照的 canonical 签名 + 玩家最近 ≤40 次 canonical；**有界**（最多 8 个盐），8 个盐全被拒时**提示而不降级返回不合格题**。

（模型层出题能力另见 Round 9 研究证据 `round9-freeplay.json`：200/200 全新合法题、与保留日历零原始碰撞。）

---

## 7. 三难度存档隔离结果

存储键按难度分档，互不可读：

| 用途 | 键 |
| --- | --- |
| Daily 存档 / 历史 | `shapeshift-<difficulty>:save` / `shapeshift-<difficulty>:history` |
| Free Play 存档 / 成绩 / 近期 | `shapeshift-<difficulty>:freeplay:save` / `:freeplay:stats` / `:freeplay:recent` |

- **键内自校验**：`readFreePlaySave` 强制 `mode==='freeplay'`、`difficulty` 相符、`ruleVersion` 相符，任一不符即降级重抽；Daily/Free Play 存档键均含难度名。
- **自动化证据**：
  - `ui/game-state.test.js`：`Easy, Medium and Hard saves live in separate slots and cannot cross levels`；`the save key includes the Hard rule version so a redeploy cannot resume a stale board`。
  - 浏览器 `difficulty` 段：`each level keeps its own board and its own storage` → `shapeshift-easy:save, shapeshift-hard:save, shapeshift-medium:save`。
  - 浏览器 `free-play` 段：`each level owns its own Free Play save, keyed and labelled apart`（easy/medium 各持其档）。
- Free Play 成绩**不写入** Daily 成绩、不参与任何排行榜、不触发多人房间逻辑。

---

## 8. Discord 桌面 / 矮横屏 / 手机截图

路径：`screenshots/shape-shift-easy-ui/`

| 视口 | Hard 截图 | 验收结论 |
| --- | --- | --- |
| 桌面 1440×900 | `hard-desktop-1440x900.png`（+ `-fold`、`hard-20cell-board.png`） | `layout-hard/desktop-1440x900` 27/27，无横向溢出 |
| 笔记本 1280×720 | `hard-laptop-1280x720.png` | `layout-hard/laptop-1280x720` 27/27 |
| Discord 矮横屏 1226×560 | `hard-discord-1226x560.png`（+ `-fold`） | `layout-hard/discord-1226x560` 27/27、`fold-hard/discord-1226x560` 9/9，棋盘完整在框内 |
| 迷你矮屏 1000×520 | `hard-mini-1000x520.png` | `layout-hard/mini-1000x520` 27/27 |
| 手机 390×844 | `hard-phone-390x844.png` | `layout-hard/phone-390x844` 27/27 |
| 手机 360×800 | `hard-phone-360x800.png` | `layout-hard/phone-360x800` 27/27 |

矮横屏 FOLD 断言（`fold-hard/discord-1226x560`）：渲染 **10 张对卡、20 个真实格槽**，网格为最宽档（5 列），FOLD 文案明确写出「每对相加为 11」，逐对读数均为 `? + ? = 11`，折叠无横向溢出，全部槽位可点击，且在 FOLD 工作区输入的值会落到棋盘（`R3 = 7`）。

---

## 9. 蝴蝶完成动画适配

- 后翅叶随翅型生长：新增 `HARD_HINDWING` 与 `hindPathFor(model)`（`n>=10` 用 Hard 叶，`n>6` 用 Medium 叶，否则用 Easy 叶）。**棋盘与飞行标记 `flightButterflyMarkup()` 共用同一函数**，所以 Hard 通关时飞走的蝴蝶与它在棋盘上的形状、配色一致。
- Hard 通关走**同一套** `fold → 苏醒 → 飞行 → 完成弹窗` 动画，未新建动画分支。
- 自动化证据：`free-play` 段 `a finished Free Play board flies the butterfly`（Hard 完成即触发飞行层）；`reduced-motion` 3/3（折叠仍生效、过渡被抑制、对卡不播放动画）在 Hard 上同样通过；`game-feel/reduced-motion` 通过。
- 同一局的重复完成不重播、不重记（Easy 段已断言 `reloading a finished Free Play board replays nothing and re-records nothing`；Hard 复用同一 `completionAnnounced` 机制）。

---

## 10. 测试结果 / 已知问题 / 人工验收入口

### 10.1 测试执行结果（仅列实际执行）

| 测试 | 结果 |
| --- | --- |
| Shape 单元 / 数学（solver + generator + ui） | **170 / 170** |
| 根集成（`app.phase-e.universe.test.js` + `app.shape-shift-integration.test.js`） | **32 / 32** |
| 浏览器验收（WebKit，6 视口） | **762 / 762，0 失败** |
| — 其中 `layout-hard/*` | 6 档 × 27 = 162 |
| — 其中 `fold-hard/*` | 3 档 × 9 = 27 |
| — 其中 `geometry/hard` | 8 |
| — 其中 `free-play` | 66（含 Hard 7） |
| — 其中 `difficulty` | 10 |
| Hard Daily 400 天 | 400/400，0 失败 |

命令（供复现）：

```
node --test shape-sudoku/shape-shift-easy/solver/*.test.js \
              shape-sudoku/shape-shift-easy/generator/*.test.js \
              shape-sudoku/shape-shift-easy/ui/*.test.js      # 170/170
node --test app.phase-e.universe.test.js app.shape-shift-integration.test.js   # 32/32
node shape-sudoku/shape-shift-easy/reports/run-daily-sample.js 400 2026-12-01 hard
NODE_PATH=<...>/kalis-game-distribution/node_modules \
  node shape-sudoku/shape-shift-easy/ui/browser-acceptance.cjs  # 762/762
```

### 10.2 已知问题

- **本轮验收中发现并已修复 1 个真实缺陷**：`ui/app.js` 中「折叠卡网格」的新增变量 `const pairs`（对数）与既存 `const pairs = GS.foldPairs(game)` 在同一函数作用域内**重名**，触发 `SyntaxError: Cannot declare a const variable twice: 'pairs'`，使整个 `ui/app.js` 无法执行、`window.ShapeShiftUI` 缺失。已改名为 `pairCount` 修复；修复后 `node --check` 全绿、页面探针 `ERRORS:[]`、验收 762/762。
- 其余为**限制而非缺陷**：Hard 解空间有限（含规则 2940、折叠前 canonical 数有限），足以支撑 400 天 Daily 与长程 Free Play，但**不宣称永久绝不重复**；Free Play 成绩仅本地 `localStorage`，**不含账户与跨设备同步**。

### 10.3 人工验收入口

- 页面：`shape-sudoku/shape-shift-easy/ui/index.html`（本地起静态服务后打开）。
- 建议手验：难度栏切 **Hard** → 确认 20 格蝴蝶、OPEN/FOLD 两视图、数字键盘出现 **1–10**（含「10」单键与物理键盘 `0`→10）→ 切 `Daily Challenge ↔ Free Play ∞` → 完成一局看蝴蝶飞行与完成卡 → 刷新恢复 → Discord 1226×560 矮横屏布局。
- 也可由根入口经 Shape Shift 目录进入（`SHAPE_SHIFT_SCRIPTS` 已加载 Hard 快照）。

---

## 11. 声明

- **本轮仅本地开发、测试、提交；未 push、未部署。**
- **未修改 Kali's Playground。**
- **未开发 Hell，未扩大到其他 Shape 玩法。** Hell 继续 Coming Soon。
- 不提前开发 Hell，不修改 Playground，不扩大到其他 Shape 玩法。

完成，停止。
