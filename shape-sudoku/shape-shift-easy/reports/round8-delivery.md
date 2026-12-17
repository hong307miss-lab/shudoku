# Kali's Sudoku — Round 8 · Shape Shift Free Play 无限自由练习 · 交付报告

- 项目：`/Users/mkh/Documents/trae_projects/discord-game1/shudu-medium-release`
- 分支：`feature/shape-shift-medium-release`
- 本轮起点 HEAD：`fe1bdd6`（`docs(shape): record the round 7.3 production release`）
- 生产基准 `origin/main`：`94e8bab`
- 本轮性质：**仅本地开发、测试、提交；未 push、未部署；未改动 Kali's Playground；未开发 Hard / Hell。**
- 结论：Shape Shift Easy 与 Medium 均已支持 `Daily Challenge | Free Play ∞` 双模式；Free Play 复用既有生成器与验证器，题库硬闸（唯一解 / 折叠必要 / 翅脉必要 / 无猜测）与 Daily 保留题排除全部通过；Daily 存档、成绩、历史零污染。自动化证据：Shape 139/139、全仓 384/384、浏览器验收 557/557（其中 Free Play 59/59）。

---

## 1. Git 状态与本地提交

执行前后均为本地 worktree，跟踪区只含本轮改动。

| 项 | 值 |
| --- | --- |
| 分支 | `feature/shape-shift-medium-release` |
| 本轮起点 HEAD | `fe1bdd6` |
| `origin/main` | `94e8bab`（本轮未变，未 push） |
| 本轮新增本地提交 | 3 个（见下） |

```
4556d36 test(shape): cover Free Play end to end and keep automated audio silent
804d948 feat(shape): add Free Play to Shape Shift Easy and Medium
<docs>  docs(shape): record the round 8 free play delivery   ← 承载本报告
```

| 提交 | SHA | 内容 |
| --- | --- | --- |
| 功能 | `804d948` | `ui/app.js`、`ui/styles.css` |
| 测试 | `4556d36` | `ui/browser-acceptance.cjs`、3 个自动化静音脚本、验收报告、截图 |
| 文档 | 本次提交（本报告） | `reports/round8-delivery.md` |

> 未跟踪素材（`screenshots/discord-layout-hotfix/*`、`screenshots/shape-shift-integration/`、`skins/Kalis_Sudoku_VVIP_ThemePack_v1.zip` 等）沿用 Round 7.3 口径，**不纳入提交**。

---

## 2. 修改文件清单

| 文件 | 改动 |
| --- | --- |
| [app.js](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu-medium-release/shape-sudoku/shape-shift-easy/ui/app.js) | Free Play 全部逻辑：模式常量与存档键、出题器、四会话状态模型、模式切换、New Puzzle 与轻量确认、Play Again、模式感知的完成弹窗与持久化 |
| [styles.css](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu-medium-release/shape-sudoku/shape-shift-easy/ui/styles.css#L906-L1000) | Round 8 段：模式切换、New Puzzle、Free Play 完成卡脚注与 Play Again、确认卡、矮横屏/窄屏响应式 |
| [browser-acceptance.cjs](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu-medium-release/shape-sudoku/shape-shift-easy/ui/browser-acceptance.cjs) | 新增 `runFreePlaySuite`（59 断言）；输出目录支持环境变量重定向；自动化静音注入 |
| [browser-acceptance.md](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu-medium-release/shape-sudoku/shape-shift-easy/reports/browser-acceptance.md) / `.json` | 重新生成的验收报告（557/557） |
| `discord-layout-hotfix.cjs`、`universe-navigation-acceptance.cjs`、`universe-shape-shift-acceptance.cjs` | 自动化静音注入（既有请求，测试专用，不改生产默认音效） |
| `screenshots/shape-shift-easy-ui/*` | 6 张已跟踪截图刷新 + 5 张新增 Free Play 截图 |

---

## 3. Free Play 出题方案与性能

### 3.1 方案：纯客户端复用既有引擎，不新增服务端

Free Play 直接复用生产同一条生成管线，**未新增服务端接口、数据库或付费服务**：

- 生成：[shape-shift-generator.js](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu-medium-release/shape-sudoku/shape-shift-easy/generator/shape-shift-generator.js#L143-L195) 的 `generatePuzzle`，与 Daily 清单**同一函数**。
- 硬闸：`model.dualNecessity`（唯一解 + 折叠必要 + 翅脉必要）+ `logicSolve`（无猜测）。
- 排除集：每档 400 条正式 Daily 快照的 canonical 签名（运行时按 givens 现算、按难度缓存）+ 玩家最近 ≤ 40 次抽取的 canonical。

出题入口 [generateFreePlayPuzzle](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu-medium-release/shape-sudoku/shape-shift-easy/ui/app.js#L701-L721)：

```js
const avoid = new Set([...dailyCanonicals(difficulty), ...readRecentCanonicals(difficulty)]);
for (let salt = 0; salt < FREE_PLAY_MAX_SALTS; salt += 1) {
  freePlayNonce += 1;
  const seed = hashSeed(`freeplay|${difficulty}|${ruleVersion}|${freePlayNonce}|${Date.now()}|${salt}`);
  const puzzle = E.Generator.generatePuzzle(seed, { difficulty, avoid });
  if (puzzle) { rememberCanonical(difficulty, puzzle.canonical); return {...}; }
}
return null;   // 绝不降级返回不合格题
```

- **有界**：外层最多 8 个盐；每次 `generatePuzzle` 内部本身有界（Stage 1 随机 120 次 + Stage 2 确定性穷举）。
- **失败即提示**：8 个盐全被拒时返回 `null`，UI 弹 `Could not build a fresh puzzle just now. Please try again.`，**不输出任何不合格题**。
- **防并发/防重复**：[canDrawNow](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu-medium-release/shape-sudoku/shape-shift-easy/ui/app.js#L1558-L1568) 为纯谓词，`FREE_PLAY_MIN_INTERVAL = 400ms` 间隔仅在**真正出题**时（`startNewPuzzle`）被占用；双击只落一题，而"New Puzzle → 取消 → 立刻重按"仍能正常弹出确认。
- **不预生成数据包**：无大型数据块、无新增依赖。

### 3.2 性能（实测，Node 24.16 / 本机）

| 难度 | 抽题数 | gate 失败 | 与 Daily 碰撞 | 自重复 | 兜底 | 平均 | 中位 | 最差 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Easy（12 格 / 1–6 / 折叠和 7） | 30 | 0 | 0 | 0 | 0 | 5.7 ms | 5 ms | 15 ms |
| Medium（16 格 / 1–8 / 折叠和 9） | 30 | 0 | 0 | 0 | 0 | 2.2 ms | 1 ms | 17 ms |

排除集规模：每档 400 条 Daily 保留题。个位数毫秒级、无兜底命中，**浏览器主线程同步出题完全够用**，无需服务端，不阻塞多人房间或 Discord 服务。

---

## 4. 与 Daily Challenge 的隔离证据

### 4.1 存储键彼此独立

| 用途 | 键 |
| --- | --- |
| Daily 存档 | `shapeshift-<difficulty>:save` |
| Daily 历史 | `shapeshift-<difficulty>:history` |
| **Free Play 存档** | `shapeshift-<difficulty>:freeplay:save` |
| **Free Play 成绩** | `shapeshift-<difficulty>:freeplay:stats` |
| **Free Play 近期** | `shapeshift-<difficulty>:freeplay:recent` |
| 当前模式 | `shapeshift:mode` |

Free Play 存档载荷 ([writeFreePlaySave](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu-medium-release/shape-sudoku/shape-shift-easy/ui/app.js#L744-L754)) 显式携带：

```json
{ "v":1, "mode":"freeplay", "difficulty":"easy", "ruleVersion":"shape-shift-easy-rules-v3",
  "puzzle": { "id":"shape-shift-easy-free-…", "dateKey":"…", "givens": {…} },
  "save":   { …走子… } }
```

[readFreePlaySave](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu-medium-release/shape-sudoku/shape-shift-easy/ui/app.js#L727-L742) 强制校验 `mode === 'freeplay'`、`difficulty` 相符、`ruleVersion` 相符，任一不符即降级为"重新抽题"，**串档不可能发生**。

### 4.2 运行期隔离（浏览器实测）

| 断言 | 结果 | 证据 |
| --- | --- | --- |
| Free Play 生效时 Daily 保持原局 | ✅ | `Daily keeps its own board while Free Play is live` → `shape-shift-easy-2026-12-17` |
| 切回 Daily 恢复未被触碰的原局（含原走子） | ✅ | `returning to Daily restores the untouched original board` → `value:6` |
| 每难度各自独立 Free Play 存档 | ✅ | `{"easy":"shape-shift-easy-free-…","medium":"shape-shift-medium-free-…"}` |
| 完成 4 局 Free Play 后 Daily 历史仍为空 | ✅ | `Free Play never writes the Daily result` / `three completions still leave Daily untouched` → `daily keys=(none)` |

---

## 5. 数学验证与 Daily 保留题排除结果

- 每道 Free Play 题在**浏览器内、用真实引擎**复核：`unique ∧ foldsNecessary ∧ veinsNecessary ∧ legal ∧ logicSolved ∧ 无 Daily 碰撞`。
- Easy：`givenCount ∈ [3,4]`（生成器 `EASY_SIZES=[3,4]`）、`domain=6`；Medium：`givenCount ∈ [4,5]`（`MEDIUM_SIZES=[4,5]`）、`domain=8`。
- 验收实测样本（节选）：

| 难度 | 样本 canonical | 唯一 | 折叠必要 | 翅脉必要 | 无猜测 | Daily 碰撞 |
| --- | --- | --- | --- | --- | --- | --- |
| Easy | `L1=1,L4=6,R3=4,R6=3` | ✅ | ✅ | ✅ | ✅ | 否 |
| Easy（New Puzzle 后） | `L1=3,L3=4,R2=5,R4=1` | ✅ | ✅ | ✅ | ✅ | 否 |
| Medium | `L1=2,L4=6,L6=4,L7=7,R4=3` | ✅ | ✅ | ✅ | ✅ | 否 |

- 隔离脚本（`/tmp/freeplay-verify.js`，Easy/Medium 各抽 30 题，排除集为对应 400 条 Daily 快照）：**`gateFail=0 / collisions=0 / dupes=0 / nulls=0 / fallback=0`，输出 `FREE_PLAY_MATH_OK`**。
- **未放宽任何数学标准**：Free Play 与 Daily 共用同一 `generatePuzzle` 与同一闸门，排除集只做"跳过"，绝不降级返回。

---

## 6. 游戏流程验证（浏览器实测，WebKit）

| 需求 | 结果 | 证据 |
| --- | --- | --- |
| 默认 Daily Challenge | ✅ | `mode=daily`、`active="Daily Challenge"`、New Puzzle 隐藏 |
| 模式与难度独立切换 | ✅ | 同屏切换；`switching level and back resumes the same Medium Free Play board with its move` (`medFilled=6`) |
| Free Play 抽的是全新且不同的题 | ✅ | `shape-shift-easy-free-…` ≠ Daily id |
| **New Puzzle 未完成时弹确认** | ✅ | 点按后 `confirmVisible=true` |
| 取消确认保留原局 | ✅ | `{"modal":false,"id":<原 id>}` |
| 确认后换新题且仍过硬闸 | ✅ | 新 id + `unique/fold/vein/logic` 全绿 |
| **连续完成 3 局，每局只记一次** | ✅ | `{"completed":3,"bestMs":…,"lastMs":…}` |
| **Play Again 立即开新题**（不返目录、不等明天） | ✅ | `{"id":<新 id>,"modal":false,"completed":false}` |
| 快速连点 New Puzzle 只出一题 | ✅ | `{"changed":1,"recentBefore":4,"recentAfter":5}` |
| 刷新恢复同一局 Free Play | ✅ | `a reload comes back to the very same Free Play board` |
| 已完成局刷新不重播动画/不重记 | ✅ | `{"modal":false,"flying":false,"completed":true,"stats":4,"banner":"Completed"}` |
| 东京午夜切日不影响 Free Play | ✅ | 切日后 Free Play 同 id 仍在；同日 Daily 正常给 `shape-shift-easy-2026-12-08` |

---

## 7. 成绩与数据隔离

- **Free Play**：独立计数 `completed`、独立 `bestMs`/`lastMs`（键 `shapeshift-<difficulty>:freeplay:stats`）；显示于完成弹窗 `1 completed · Best 00:01`。**不写入 Daily 成绩、不参与 Ranked / Classic 排行榜、不触发多人房间逻辑。**
- **Daily**：保持原有同日固定题目、每日每档一次记录、原存档与历史不变。
- 持久化仅用 `localStorage`，**未新增账户与跨设备同步**。

---

## 8. 音效与动画

- 沿用 Round 7.2 已验收的 Game Feel：digit / fold / pair / error / win 音效、Sound On/Off、蝴蝶苏醒与飞行、完成弹窗、reduced-motion。
- Free Play 每完成一局正常播放**一次**通关动画；`completionAnnounced` 保证 Play Again / 刷新 / 切换难度**不重复提交同一局**（实测刷新后 `flying=false`、`stats` 不增）。
- **自动化浏览器测试默认静音**：WebKit 无 `--mute-audio`，改为把 `AudioContext.destination` 影子到 `gain=0` 汇点，Web Audio 仍完整构造，`sound.available()`、Sound 开关与持久化照常被验证。**未改动正式玩家默认音效行为**（生产 `soundBtn` 仍默认 On）。

---

## 9. UI 与 Discord 矮横屏

- 保留：Shape Sudoku 三级目录、蝴蝶布局、Discord CSS 隔离修复、Classic 三卡房间大厅（本轮均未改）。
- 模式切换为紧凑胶囊 `Daily Challenge | Free Play ∞`，置于难度条同区，当前模式用**紫/品红强调**（与难度条的青/紫区分），不新增冗长说明或大卡片。
- **1226×560 矮横屏**：无横向溢出（`doc=1226 body=1226 window=1226`），棋盘完整在框内（`top=173 bottom=497 h=324 vh=560`），模式/难度/New Puzzle 均可点击。手机 390×844 同样通过。

---

## 10. 测试执行结果汇总（仅列实际执行）

| 测试 | 结果 |
| --- | --- |
| Shape 单元 / 数学 | `shape-shift.test.js 30/30`、`shape-shift-medium.test.js 30/30`、`logic-solver.test.js 7/7`、`game-state.test.js 23/23`、`shape-shift-generator.test.js 18/18`、`manifest.test.js 22/22` |
| Shape 集成 | `app.shape-shift-integration.test.js 9/9` |
| Shape 小计 | **139 / 139** |
| 全仓库回归 | **384 / 384，0 失败** |
| 浏览器验收（WebKit，6 viewport） | **557 / 557，0 失败**；其中 `free-play` 段 **59 / 59** |
| 出题数学 + Daily 排除 | Easy/Medium 各 30：`gateFail=0 collisions=0 dupes=0`，`FREE_PLAY_MATH_OK` |

§9 清单映射：Daily↔Free Play 往返（1、2）、连续 3 局（3）、Play Again（4）、New Puzzle 确认（5）、数学硬闸（6）、无 canonical 碰撞（7）、刷新恢复（8）、难度隔离（9）、东京切日（10）、连点防抖（11）、动画/音效/统计只触发一次（12）、Discord 布局（13）、Classic / 多人不受影响（14，由全仓 384/384 与既有 Classic/多人验收覆盖）。

---

## 11. 截图

路径：`screenshots/shape-shift-easy-ui/`

| 用途 | 文件 |
| --- | --- |
| Discord 矮横屏（Free Play） | `discord-1226x560-freeplay.png` |
| Discord 矮横屏 飞行 / 完成弹窗 | `discord-1226x560-freeplay-flight.png`、`discord-1226x560-freeplay-complete.png` |
| 桌面（Free Play） | `desktop-1440x900-freeplay.png` |
| 手机（Free Play） | `phone-390x844-freeplay.png` |
| Daily 完成卡 / 飞行（已跟踪，刷新） | `discord-1226x560-complete.png`、`discord-1226x560-flight.png`、`phone-390x844-complete.png`、`desktop-1440x900.png`、`medium-16cell-board.png`、`medium-desktop-1440x900.png` |

---

## 12. 已知问题与可试玩性

**本轮验收过程中发现并已修复 1 个真实缺陷**：`canDrawNow()` 原先在打开 New Puzzle 确认时也会占用 400ms 出题节流窗口，导致"New Puzzle → 取消 → 立即重按"被静默拒绝。已改为纯谓词，节流只在真正出题（`startNewPuzzle`）时占用（提交 `804d948`），并保留"快速连点只出一题"的防抖断言。

**其余已知限制（非缺陷）**：

- 有限数学题目空间内**不宣称永久绝不重复**；产品目标是"无每日局数上限 + 合理规避短期重复（Daily 全量排除 + 最近 40 次规避）"。
- Free Play 成绩仅本地持久化，**不含账户与跨设备同步**。

**结论：可供人工试玩。** 建议在真实 Discord 中验证：Easy/Medium 各切 `Daily Challenge ↔ Free Play`、连续完成并在弹窗内 Play Again、刷新恢复、New Puzzle 确认，以及 1226×560 矮横屏布局。

---

## 13. 声明

- **本轮仅本地开发、测试、提交；未 push、未部署。**
- **未修改 Kali's Playground。**
- **未开发 Hard / Hell 或任何其他新玩法。** Hard / Hell 继续 Coming Soon。

完成，停止。
