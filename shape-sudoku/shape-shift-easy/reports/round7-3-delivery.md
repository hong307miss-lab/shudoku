# Kali's Sudoku — Round 7.3 Medium 每日题最终校验与发布准备 · 交付报告

- 项目：`/Users/mkh/Documents/trae_projects/discord-game1/shudu-medium-release`
- 分支：`feature/shape-shift-medium-release`
- 核实 HEAD：`21497c8`（任务书给定一致）
- 生产基准：`26294bf`
- 结论：**Medium 题库无需任何生成/去重改动即可发布**。历史 `363 / 362` 仍是**未去重的原始单盐每日流**诊断量，发布清单在 365 天与 400 天窗口下均严格 canonical 唯一、0 失败、0 不合格。Easy 已上线题库与版本完全未变。

---

## 1. Git 状态核实（执行前）

| 项目 | 值 |
| --- | --- |
| 分支 | `feature/shape-shift-medium-release` |
| HEAD | `21497c8` |
| 与 `26294bf` 关系 | `0 落后 / 8 领先` |
| 跟踪区 | 干净（无暂存、无未提交的跟踪改动） |

`26294bf..HEAD` 提交序列：

```
21497c8 docs(shape): record the round 7.2 game feel delivery
4ae37c0 feat(shape): give Shape Shift a daily reminder, sound and a completion flight
ad1e5c9 fix(shape): verify the shipped Medium daily snapshot and label the dedup calibers
74bd9b5 docs(shape): record the round 7 Medium integration delivery
18c2428 feat(shape): integrate the sixteen-cell Medium onto the production baseline
cd9d7bc feat(shape): give the Shape catalogue a three-tier layout
f615f5f feat(shape): give Medium its own butterfly rules, not an Easy step-count clone
c498241 feat(shape): rework the Shape catalogue, make FOLD legible, and ship Shape Shift Medium
```

---

## 2. Medium 题库去重异常：最终结论

### 2.1 历史结果在最新代码中是否仍存在 —— 是，且完全一致

在 `21497c8` 上，对窗口 `2026-12-07 … 2027-12-06`（365 天）、`ruleVersion = shape-shift-medium-rules-v1` 重新复算：

| 指标 | 值 | 口径 |
| --- | --- | --- |
| 生成成功 | 365/365 | 原始单盐每日流 |
| 唯一解 / 双必要性 / 逻辑可解 | 365/365 | 原始单盐每日流 |
| `distinctPayloads` | **363** | 原始单盐每日流的题面文本去重 |
| `distinctUpToMirror` | **363** | 原始单盐每日流的镜像去重 |
| `distinctStrictCanonicals` | **362** | 原始单盐每日流的严格 canonical 去重 |

数字与历史一致：`363 / 363 / 362` 依然存在，**未因代码演进发生变化**。

### 2.2 重复日期及对应题目

三处碰撞，全部仅存在于**原始单盐每日流**（`daily.dailyPuzzle` 逐日独立取题、单盐、无跨日记忆）：

| # | 日期 | 题 ID | 与之碰撞的更早日期 | 更早题 ID | 碰撞类型 |
| --- | --- | --- | --- | --- | --- |
| 1 | 2027-09-21 | `shape-shift-medium-2027-09-21` | 2027-02-24 | `shape-shift-medium-2027-02-24` | `identity`（完全相同） |
| 2 | 2027-11-02 | `shape-shift-medium-2027-11-02` | 2027-06-04 | `shape-shift-medium-2027-06-04` | `identity`（完全相同） |
| 3 | 2027-05-21 | `shape-shift-medium-2027-05-21` | 2027-03-25 | `shape-shift-medium-2027-03-25` | `mirror+revA+revB+complement`（对称等价） |

### 2.3 生成器 / manifest / canonical 算法 / 规则版本比较

| 维度 | 原始单盐每日流（naive） | 发布清单（manifest） |
| --- | --- | --- |
| 取题 | `daily.dailyPuzzle(date)` 单盐、无跨日记忆 | `manifest.buildManifest()` + `resolveEntry(date, difficulty, avoid)` |
| 去重 | 无 | `seen` canonical 集合跨日严格去重 |
| 撞车处理 | 原样暴露 | `MAX_SALTS = 64` 加盐重抽；抽不出即报失败 |
| 闸门 | 唯一解 / 双必要性 / 无猜测 | **同一套闸门，从不放松** |
| canonical | —— | Medium 模型自带 `SM.canonicalSignature`（几何对称 × 值重标，群阶 32） |
| 规则版本 | `shape-shift-medium-rules-v1` | 同一 `shape-shift-medium-rules-v1`（未再 bump） |

**结论：生成器、manifest、canonical 算法、规则版本全部一致，唯一区别是"是否做跨日去重"。**

### 2.4 根因：真实重复 vs 统计口径

**是统计口径问题，不是真实题目重复。**

- `363 / 363 / 362` 描述的是**未去重的原始单盐每日流**，属生成器诊断量，不是发布结果。
- 玩家实际收到的**发布清单** 365 天窗口为 `uniqueCanonicals = 365 / 365`、`failures = 0`、`verifyManifest().ok = true`，仅 `1` 天发生替换（`revA+swapAB+complement`，即碰撞日被加盐重抽换掉）。
- 数学根因：Medium 的 A+B+C 完备解空间只有 **280**，每天只钉 4–5 个提示格；不同东京日期的 seed 落到同一 `(解, 提示格集)` 或其对称像上，是低概率但必然的生日型碰撞。单盐流无跨日记忆故原样暴露；manifest 层已去重。

### 2.5 修复

**无需修复任何生成或去重逻辑。** Medium 题库在最新代码上经 365 天与 400 天两窗口复核后，发布清单本身已满足全部发布闸门。本轮**未放宽任何等价判据、未忽略碰撞、未修改任何测试断言**。

---

## 3. 完整题库验证（365 天 与 400 天）

正式清单 `ui/daily-manifest-medium.js` 覆盖 `2026-12-01 … 2028-01-04`，`generatedDays = 400`、`entryCount = 400`，故对全部 400 天执行完整验证。

| 校验项 | 365 天窗口 | 400 天窗口（正式清单全量） |
| --- | --- | --- |
| 发布成功 | ✅ 365/365，`failures=0` | ✅ 400/400，`failures=0` |
| 唯一解 | ✅ `notUnique=0` | ✅ `notUnique=0` |
| 双必要性（fold 必需 ∧ veins 必需） | ✅ `gateFail=0` | ✅ `gateFail=0` |
| 无猜测逻辑可解 | ✅ `needsGuess=0` | ✅ `needsGuess=0` |
| 严格 canonical 独特 | ✅ `uniqueCanonicals=365` | ✅ `uniqueCanonicals=400` |
| 结构校验 `verifyManifest().ok` | ✅ `true` | ✅ `true` |
| 不合格题目 | ✅ 0 | ✅ 0 |
| 日本时间每日固定出题 | ✅ `TIME_ZONE = Asia/Tokyo`（`2026-12-16` 两次取题 `identical=true`） | ✅ 同 |
| 不提前泄露未来题目 | ✅ 客户端仅解析当日 `dateKey` | ✅ 同 |

**已提交快照逐条重算**（独立于生成器，直接从 `daily-manifest-medium.js` 的 givens 重建）：

- `problems = 0`，`distinctCanonicals = 400`。
- 以同一窗口重建并比对快照：`driftVsSnapshot = 0`，`missingVsSnapshot = 0`（快照即确定性产物，可完全重建）。
- 同一日期确定性：`shape-shift-medium-2026-12-16` 两次取题 `identical = true`，`tz = Asia/Tokyo`。

### 3.1 日期映射与"不提前泄露"

- 客户端取题入口 [app.js](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu-medium-release/shape-sudoku/shape-shift-easy/ui/app.js#L575)：`dateKey = TEST_DATE || DAILY_DATE || GS.todayKey('Asia/Tokyo')`。**生产路径只解析东京当日**；`TEST_DATE` / `DAILY_DATE` 仅供测试与本地调试。
- `puzzleFor(dayKey, difficulty)` 优先读难度对应快照（`window.ShapeShiftDailyManifestMedium` / `window.ShapeShiftDailyManifest`），仅当 `snap.ruleVersion === Model.ruleVersionFor(difficulty)` 才信任，否则回退 `Manifest.resolveEntry`。
- 快照内含未来日期的 givens，但只按各自 `dateKey` 寻址；UI 不会在当日之前surface 任何未来题目（与已上线的 Easy 设计一致）。

---

## 4. 已验收功能冻结 + 生产热修复核对（§三）

本轮**未调整**以下任何一项：Shape 三级目录布局、Easy 12 格 / Medium 16 格棋盘、OPEN / FOLD、数字键盘 / Notes / Undo / Hint、蝴蝶起飞通关动画、游戏音效、每日更新提醒与完成弹窗、Discord 已修复布局、Classic 多人房间。未开发 Hard / Hell / Free Play。蝴蝶动画细节留待未来。

生产 Discord 热修复保留证据：

| 项 | 证据 |
| --- | --- |
| 热修复脚本仍在 | `discord-layout-hotfix.cjs`（63999 bytes） |
| 相对 `26294bf` 无删除 | `git diff 26294bf..HEAD -- discord-layout-hotfix.cjs` 实删行 **0**，新增行 51（仅扩展） |
| 热修复触及的文件 | `26294bf` 改动的 7 个文件（`app.js` `discord-layout-hotfix.cjs` `index.html` `lobby-b.html` `player-b.html` `shape-sudoku/…/styles.css` `styles.css`） |
| Discord 相关 CSS 未回退 | `26294bf..HEAD` 中 `styles.css` 的 discord 计数 `144 == 144` |

> `26294bf..HEAD` 中 `styles.css` / `app.js` 存在删除行（如 `SHAPE_SHIFT_PLAYABLE_DIFFICULTY`、`.universe-mode-card`），经核对属**此前轮次已验收的产品改动**（三级目录重排、Medium 集成），**非热修复回归**；热修复脚本本身 0 删除。

---

## 5. 发布前最终检查（§四）

### 5.1 Medium 与 Easy 独立存档与日期映射

| 项 | 证据 |
| --- | --- |
| 存档键含难度 + 规则版本 | [game-state.js](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu-medium-release/shape-sudoku/shape-shift-easy/ui/game-state.js#L330)：`shapeshift-${difficulty}:save:${id}@${ruleVersion}` |
| Easy / Medium 不串档 | 测试断言两者 `storageKey` 不相等，Medium 形如 `shapeshift-medium:save:shape-shift-medium-2026-12-07@shape-shift-medium-rules-v1` |
| 应用层存档键 | [app.js](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu-medium-release/shape-sudoku/shape-shift-easy/ui/app.js#L55)：`shapeshift-${difficulty}:save` |
| 日期映射 | `GS.todayKey('Asia/Tokyo')`；测试确认按挑战日历而非 UTC（`2026-12-07` vs `2026-12-06`） |
| 旧档拒绝 | 12 格 Medium 旧档被 16 格模型拒绝（测试覆盖） |

### 5.2 数学测试与 Shape 集成测试

| 测试集 | 结果 |
| --- | --- |
| `solver/shape-shift.test.js` + `solver/shape-shift-medium.test.js` + `solver/logic-solver.test.js` + `ui/game-state.test.js` | **90 / 90 通过** |
| `generator/shape-shift-generator.test.js` + `app.shape-shift-integration.test.js` | **27 / 27 通过** |
| `generator/manifest.test.js`（含 365 天 / 400 天深扫、快照逐条重算） | **22 / 22 通过** |

关键断言：`no published day is equivalent to any earlier day under any symmetry`、`the raw (un-deduplicated) year really did contain equivalences the manifest replaced`、`the committed Medium snapshot is strictly canonical-unique and every entry passes the gate`、`deep into the production span the Medium list stays collision free, not only its first year`、`the days the raw single-salt stream repeated are de-duplicated in the shipped snapshot`。

### 5.3 全仓库回归 + 浏览器验收

| 项 | 结果 |
| --- | --- |
| 全仓 `node --test` | **384 / 384 通过**（与基线一致） |
| 浏览器验收 `ui/browser-acceptance.cjs`（webkit，6 viewport） | **498 / 498 通过，0 失败** |

浏览器验收结果与已提交的 `reports/browser-acceptance.json`（`total:498 / passed:498 / failed:0`）一致；重跑仅引入端口号与亚像素噪声，未产生语义差异，故不重复提交。

### 5.4 生产 HTML / CSS / JS 无回归

- 生产热修复脚本 0 删除；Discord CSS 计数持平（见 §4）。
- 全仓 384/384、浏览器 498/498 全绿，覆盖 vvip 主题、多人、Discord 布局等生产面。

### 5.5 Git 提交卫生

- 跟踪区干净（本轮仅新增本报告）。
- 未跟踪项（`screenshots/discord-layout-hotfix/`、`screenshots/shape-shift-integration/`、`screenshots/shape-shift-easy-ui/` 新增图、`skins/Kalis_Sudoku_VVIP_ThemePack_v1.zip`）均为测试/素材产物，**不纳入提交**。
- 本轮不修改 Easy 每日题及其版本；不改动任何已冻结功能。

---

## 6. Easy 题库未变证据

| 证据 | 值 |
| --- | --- |
| Easy 快照 blob（`HEAD` 与 `26294bf`） | `91fbb6560c033cea4849e321e846f514b0587a80`（**完全相同**） |
| Easy 快照 400 条重建漂移 | `rebuildDrift = 0` |
| Easy 冻结日断言 | `2026-12-07` 保持 `{ R2: 5, L1: 1, R6: 3 }` |
| Easy 规则版本 | `shape-shift-easy-rules-v3`（未变） |

---

## 7. 最终本地 commit 与生产差异

- 本轮交付新增 1 个本地提交（仅含本报告），SHA 见文末。
- **未 push、未部署。**
- 相对生产基准 `26294bf`：`61 files changed, 37893 insertions(+), 1664 deletions(-)`（含此前 7 轮已验收的 Shape 目录重构、Medium 集成、7.2 游戏体验）。
- 关键快照 blob：
  - Easy `ui/daily-manifest.js` = `91fbb6560c033cea4849e321e846f514b0587a80`
  - Medium `ui/daily-manifest-medium.js` = `10c8c677ee7eda09fee6fbe18df7b83a2b7cdc86`

---

## 8. 是否满足 Medium 正式发布条件

**满足。** 理由：

1. 365/400 天发布清单全部严格 canonical 唯一、0 失败、0 不合格题目，唯一解 / 双必要性 / 逻辑可解全数通过。
2. 去重异常确认为统计口径问题（naive 流 vs 发布清单），非真实题目重复；**未放宽任何标准**。
3. Easy 已上线题库与版本字节级未变（blob 相同、`rebuildDrift = 0`）。
4. 生产 Discord 热修复保留（脚本 0 删除、CSS 计数持平）。
5. 全仓 384/384、浏览器 498/498 回归全绿。

**建议发布动作**：直接发布 `21497c8` 序列（含 Medium 快照 `10c8c677…`）；发布前无需改动题库。**等待正式发布指令。**

完成，停止。
