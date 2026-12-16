# Kali's Sudoku — Round 7.1 Medium 每日题去重修复 · 交付报告

- 项目：`/Users/mkh/Documents/trae_projects/discord-game1/shudu-medium-release`
- 分支：`feature/shape-shift-medium-release`
- 起点提交：`74bd9b5`
- 结论：**不是题目重复，是统计口径混用**。发布清单（玩家实际收到的列表）本来就是 365/365 严格不重复；被误读的 `363 / 362` 只是**未去重的原始单盐每日流**指标。

---

## 1. 重复日期及根因

### 1.1 三处碰撞（仅存在于"原始单盐每日流"）

窗口 `2026-12-07 … 2027-12-06`（365 天），`ruleVersion = shape-shift-medium-rules-v1`。
`daily.dailyPuzzle(date)` 逐日独立取题、**单盐、无跨日记忆**，因此不同日的 seed 可能落到同一 canonical 类：

| # | 日期 | 题 ID / seed | 与之碰撞的更早日期 | 更早题 ID / seed | 碰撞类型 | canonical（全群） |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 2027-09-21 | `shape-shift-medium-2027-09-21` / `3966425015` | 2027-02-24 | `…-2027-02-24` / `1610761283` | `identity`（完全相同） | `L1=2,L2=4,L5=7,R3=4` |
| 2 | 2027-11-02 | `…-2027-11-02` / `1832547687` | 2027-06-04 | `…-2027-06-04` / `605497901` | `identity`（完全相同） | `L1=4,L2=6,L3=7,L6=3` |
| 3 | 2027-05-21 | `…-2027-05-21` / `609316435` | 2027-03-25 | `…-2027-03-25` / `583912441` | `mirror+revA+revB+complement`（对称等价，payload 文本不同） | `L1=1,L4=5,L5=8,R2=7,R8=5` |

- 等价判据为 Medium 模型自身的 `SM.canonicalSignature` / `SM.equivalenceKind`（几何对称 × 值重标，群阶 32），与 Easy 的 canonical 不是同一套——不存在"canonical 定义不同"的问题。
- 对应 manifest 版本：`shape-shift-medium-rules-v1`（唯一一版，Round 6.1 起沿用，未再 bump）。

### 1.2 为何原始流会出现碰撞（数学根因）

Medium 的 A+B+C 完备解空间只有 **280**，且每天只钉 **4–5** 个提示格。不同东京日期的 seed 落在同一 `(解, 提示格集)` 或它的对称像上，是低概率但必然的生日型碰撞。单盐原始流没有任何跨日记忆，所以原样暴露；这**不是生成算法发生变化**。

### 1.3 发布清单没有重复（这才是玩家看到的）

发布层 `generator/manifest.js::buildManifest` 用 `seen`（canonical 集合）做跨日严格去重，撞车时以 `MAX_SALTS = 64` 加盐重抽，且**从不放松**唯一解 / 双必要性 / 无猜测闸门；抽不出就报失败而绝不重复：

- 重建 Medium 365 天清单：`entryCount=365, uniqueCanonicals=365, failures=0`，`isCollisionFree=true`，`verifyManifest().ok=true`。
- 已提交快照 `ui/daily-manifest-medium.js`（400 条，`2026-12-01 … 2028-01-04`）：**400/400 严格 canonical 唯一**，`illegal=0 / notUnique=0 / gateFail=0 / needsGuess=0`，`failures=[]`。
- 上述三个碰撞日在其快照条目间 `equivalenceKind = null`（已被替换去重）。

服务端/前端取题路径 `ui/app.js::puzzleFor` 优先读该快照，故**玩家侧不会遇到重复题**。

---

## 2. Round 6.1 与 Round 7 去重结果为何看起来不一致

**结论：不是算法改变、不是清单版本不一致、不是 canonical 定义不同、也不是真实重复；是一处统计口径混用（naive 流 vs 发布清单）。**

- Round 6.1 的报告**本就同时给出两个口径**：`reports/round6-1-delivery.md` §4 既列 `distinct(payload)=363/365`、`distinct(full group)=362/365`，同段又写明 *"the strict release run publishes 365/365 distinct canonical signatures with 0 unfillable days"*；`docs/math-validation.md` §10.4（第 440 行）同样标注该 363/362 属于"stream（原始流）"指标，§10.5（第 450 行）给出发布口径 *365 published / 365 distinct / 0 failures*。
- Round 7 的交付表 `reports/round7-delivery.md` §6 **只搬了原始流指标 `363 / 363 / 362` 那一行，漏掉了发布口径**，于是单看该表就像"去重退化到 362"。
- 复现确认：原始流指标在 Round 6.1 与 Round 7 完全一致（同为 363 / 362），发布口径也一致（同为 365/365）。**两轮之间没有任何数字发生变化**，只是 Round 7 的表格少了一列口径。

---

## 3. 365 天重新验证结果

重建 Medium 365 天发布清单（`2026-12-07` 起）+ 复检已提交快照，独立证据如下：

| 校验项 | 结果 |
| --- | --- |
| 365/365 生成成功 | ✅ `entryCount=365, failures=0` |
| 365/365 唯一解 | ✅ 逐条 `unique=true`（`notUnique=0`） |
| 365/365 双必要性（fold 必需 ∧ veins 必需） | ✅ 逐条 `gate.pass=true`（`gateFail=0`） |
| 365/365 无猜测逻辑可解 | ✅ 逐条 `logic.solved=true`（`needsGuess=0`） |
| 365/365 严格 canonical 不重复 | ✅ `uniqueCanonicals=365`，`collisionFree=true` |
| 已提交快照严格唯一且全部过闸 | ✅ 400/400 严格唯一；`illegal/notUnique/gateFail/needsGuess = 0/0/0/0` |
| 快照内 365 天窗口 | ✅ `2026-12-07…2027-12-06` 共 365 天，`distinct=365` |
| 不存在运行时随机换题 | ✅ `resolveEntry` 同日两次取题 `givens` 完全一致；`dailyPuzzle` 同日稳定 |
| Easy manifest blob 完全不变 | ✅ `ui/daily-manifest.js` blob `91fbb6560c033cea4849e321e846f514b0587a80`（与 `HEAD` 一致） |
| Medium manifest blob 不变 | ✅ `ui/daily-manifest-medium.js` blob `10c8c677ee7eda09fee6fbe18df7b83a2b7cdc86`（与 `HEAD` 一致） |

### 针对性回归（原"失败"日期 + 更新后的清单）

- 三个原始流碰撞日 `2027-02-24 / 2027-03-25 / 2027-05-21 / 2027-06-04 / 2027-09-21 / 2027-11-02` 在快照中均存在，且三对之间 `equivalenceKind = null`（已去重）。
- 新增测试 `generator/manifest.test.js` 固化此回归（见 §4）。
- 全量测试：`node --test` **384 / 384 通过**（原 381 + 新增 3）。

> 口径说明：`distinctUpToMirror`（363）与 `distinctStrictCanonicals`（362）描述的是**未去重的原始单盐流**，它们是生成器诊断量，**不是**发布结果；发布结果是 `strictRun.uniqueCanonicals = 365/365`。本次没有为凑 365 而放宽任何等价判据。

---

## 4. 修改文件

仅 3 个跟踪文件被改动（未触碰任何 UI / 棋盘 / Discord CSS / 大厅 / Multiplayer / Playground）：

1. `shape-sudoku/shape-shift-easy/generator/manifest.test.js`
   新增 3 个测试，**独立校验已提交快照本身**（此前无任何测试校验该快照）：
   - 逐条从 givens 重算：合法、唯一解、双必要性、无猜测、canonical 唯一；
   - 快照 365 天窗口 = 365 天且 365 个严格 canonical；
   - 三个原始流碰撞日在快照中已不再等价。
2. `shape-sudoku/shape-shift-easy/reports/run-daily-sample.js`
   澄清输出口径：把 naive 指标小节标注为"raw single-salt day stream, before cross-day dedup（生成器诊断量）"，把 "Strict release run" 标注为"the published, de-duplicated calendar（玩家实际收到的列表）"。**未改任何判据或字段名**。
3. `shape-sudoku/shape-shift-easy/reports/round7-delivery.md`
   §6 表格补齐被漏掉的**发布口径**行（Easy/Medium 均 `365 / 0`），并把 `363/363/362` 明确标注为"原始单盐流"指标，附一句根因说明，消除与 Round 6.1 的表面矛盾。

**未改动（按保护要求）**：新 Shape Catalog 三级排版、Medium 棋盘与 UI、Discord Host CSS、Classic 三卡大厅、Multiplayer/OAuth、Playground、16 格数学模型、唯一解/双必要性/无猜测闸门、`ui/daily-manifest.js` 与 `ui/daily-manifest-medium.js` 两个快照（逐日期题目保持固定，blob 不变）。

---

## 5. 本地最终 commit

- 分支 `feature/shape-shift-medium-release`，在 `74bd9b5` 之上新增 1 个本地提交（commit 见下方 `git log`）。
- **未 push、未部署。** Easy 每日题未受任何影响；Medium 既有快照逐日期题目保持固定。

完成，停止。
