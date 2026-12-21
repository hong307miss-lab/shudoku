# Shape Echo — Round 2 交付报告

- 分支：`feature/shape-echo`（基线 `0640dcc`）
- 目录：`shape-sudoku/shape-echo/`
- 范围：**仅本地开发 / 测试 / 提交**。不 push、不部署；未改动 Shape Shift、Classic、Playground；未制作 Y8 发行包。
- 本地试玩：`http://127.0.0.1:8765/ui/index.html`（在 `shape-sudoku/shape-echo/` 下 `python3 -m http.server 8765`）

本轮在 Round 1 原型上继续，不重建项目。核心动作：**证明 Echo 真正参与解题**、**把 Hard/Hell 的难度做成可解释的分层推理**、**把 Echo 视觉做成“一次只讲一条关系”**、**修掉中/Hell 的六边形点击区重叠**，并**整理正式游戏接口**。

---

## 交付 1 · Echo 必要性与冗余检测

方法（`reports/run-verification.js`，逐题）：
1. **去掉全部 Echo** 再数解：正式 Echo 题必须 **≥2 解**（否则 Echo 只是 A/B 的重复表达）。
2. **逐条去掉单个关系** 再数解：若仍唯一解，则该箭头冗余，标记删除（生成器已提前剪枝至不动点）。

结果（`reports/math-validation.md` §3）：

| 难度 | 题数 | 保留关系 | 冗余关系 | 无 Echo 解数(均/最大) | Echo 必要性 | 无冗余箭头 |
|---|---:|---:|---:|---:|:--:|:--:|
| Beginner | 10 | 0 | 0 | 1 / 1 | N/A（本档无 Echo） | ✓ |
| Easy | 10 | 18 | 0 | 2 / 2 | ✓ | ✓ |
| Medium | 10 | 27 | 0 | 2 / 2 | ✓ | ✓ |
| Hard | 20 | 77 | 0 | 2 / 2 | ✓ | ✓ |
| Hell | 20 | 92 | 0 | 2 / 2 | ✓ | ✓ |

结论：**每题在移除 Echo 后都有多个合法解，加入 Echo 后唯一解**；**冗余箭头 0**，每条箭头都承重。Echo 参与了“唯一解”的成立，不是标记装饰。

---

## 交付 2 · Hard/Hell 的真实逻辑难度证据

分层求解器（`solver/logic-solver.js`）：**基础层** = 单格唯一候选 / 对应层 A / 同瓣 B / 单关系 Echo 精确弧一致；**高级层** = 跨分枝 Echo 联动 + 候选反证（失败文字量传播）。难度门控要求低档“基础层可解”，Hard/Hell“基础层必须停滞且必须出现反证”。每步保留推理依据，**暴力回溯不计入人类逻辑解法**。

结果（`reports/math-validation.md` §4–§5）：

| 难度 | 要求层次 | 基础层可解 | 需高级层 | 平均反证 | 每格推理密度 | 最长共享节点链 | 跨瓣跨度 |
|---|---|---:|---:|---:|---:|---:|---:|
| Beginner | basic | 10/10 | 0/10 | 0 | 1.50 | 0 | 0 |
| Easy | basic | 10/10 | 0/10 | 0 | 3.03 | 1.4 | 2.4 |
| Medium | basic | 10/10 | 0/10 | 0 | 3.42 | 2.5 | 3.1 |
| Hard | advanced | 0/20 | 20/20 | 22.25 | 4.28 | 3.7 | 4.2 |
| Hell | advanced | 0/20 | 20/20 | 19.65 | 4.41 | 4.5 | 4.85 |

- 每格推理密度随难度**单调不减**（1.50 ≤ 3.03 ≤ 3.42 ≤ 4.28 ≤ 4.41）。
- 最长共享节点链、跨瓣跨度**均单调不减**。
- Hard/Hell **基础层 0/20 可解、必须进入候选反证**，难度来自“共享节点 + 跨瓣联合推理”，不是靠减少线索硬凑（线索区间受 profile 约束）。

---

## 交付 3 · 可逐步解释的跨分枝推理链

来源：**Hard, seed = 1309**；反证链长 29 步，其中**跨分枝 Echo 联动 21 次**（真实穿过多组 Echo）。完整逐步链见 `reports/math-validation.md` §7，摘录：

```
假设 P0S1 = 1
  [A] P1S1/P3S1/P4S1/P5S1 排除 {1}      （对应层已用 1）
  [B] P0S0/P0S3/P0S4 排除 {1}           （同瓣已用 1）
  [E] P1S0/P1S1/P1S2 排除 {…} — E1(reverse) 无完成解  （跨分枝联动: E2,E3,E4）
  [E] P3S2/P3S3 …               — E2(same)   无完成解  （跨分枝联动: E1,E3）
  [E] P3S1/P3S2 …               — E3(same)   无完成解  （跨分枝联动: E1,E2）
  …（共 29 步）
⇒ 候选集为空（矛盾），故 P0S1 ≠ 1
```

---

## 交付 4 · 五档完整数字终盘与题面

- 每档 ≥10 道可复现合法题：`reports/math-validation.md` §8 给出各档完整终盘与 Echo 关系读数（同向 `∥` / 反向 `⇄`）。
- 运行题库：`ui/puzzles.json` / `ui/puzzles.js`（五档唯一解、Echo 必要、可解释逻辑解）。
- Hard/Hell 各 **20 道难度评价样题**已通过判据（见交付 1–2 的 20/20）。

---

## 交付 5 · Hell 关联线与节点截图

`reports/screenshots/`：
- `discord-1226x560-hell-echo.png`：Hell + 聚焦一条关系——**两条分枝各两个端点环（金/紫）、两条分枝方向箭头、方向标签、无关格淡化**，箭头/辅助线在数字下层且 `pointer-events:none`。
- `mobile-360x800-hell-echo.png`：手机端同样效果。
- `{discord-1226x560, landscape-800x450, mobile-390x844, mobile-360x800}-hell.png`：四视口 Hell 全景。
- `solution-{beginner,easy,medium,hard,hell}.png`：五档完整终盘。

---

## 交付 6 · Discord 与手机实际点击区测试

方法：用 `getScreenCTM()` 把每个 `polygon.pedestal` 映射到**屏幕坐标**，两两做**凸多边形相交（SAT）**精确判定“点击区是否互相遮挡”（不再用中心距近似）。测量脚本 `tests/browser-smoke.js`，结果 `reports/screenshots/click-areas.json`。

| 视口 | 六边形(宽×高) | 最近格心距 | 接触阈值 | 数字字号 | 重叠对数 |
|---|---|---:|---:|---:|---:|
| Discord 1226×560 | 41.2×47.6 px | 50.1 px | 41.2 px | 30.3 px | **0** |
| 矮横屏 800×450 | 32.3×37.2 px | 39.2 px | 32.3 px | 23.7 px | **0** |
| 手机 390×844 | 29.2×33.7 px | 35.5 px | 29.2 px | 21.5 px | **0** |
| 手机 360×800 | 27.3×31.5 px | 33.1 px | 27.3 px | 20.0 px | **0** |

**本轮修掉的几何缺陷**：Round 1 的 Medium 与 Hell 各存在 12 对六边形**真实重叠**（分枝末端扎进相邻瓣的 spine 格）。修正（`solver/geometry.js`）：
- Medium 分枝角 ±46°→±40°（半径不变）；Hell 内层分枝 ±48°→±40°、半径 1.98→2.00，外层分枝 ±22°→±20°（半径不变）。
- 结果（flake 单位，非重叠阈值 √3·R≈0.572）：

| 难度 | 修正前最近格心距 | 修正后 | 重叠对数 |
|---|---:|---:|---:|
| Medium | 0.551 | 0.712 | 12 → **0** |
| Hell | 0.452 | 0.695 | 12 → **0** |

（Beginner/Easy/Hard 本就无重叠。）

---

## 交付 7 · 修正后数学与浏览器测试

- 数学：`node reports/run-verification.js` → 五档判据全绿，`red=0`，Hard/Hell `adv=20/20`，密度/共享链/跨瓣跨度阶梯**均非递减**。
- 浏览器：`node tests/browser-smoke.js` → **39/39 PASS**，覆盖：无报错、五档格数、选格高亮对应位置、键盘/擦除/Notes、Echo 聚焦（两条分枝/四端点/两方向标签/说明文字/淡化/不抢点击）、总览淡线、完整模式、合法完成庆祝与**错误完成不庆祝**、**五档数据隔离**、四视口 Hell 点击区与可读性。
- 仅运行了与本轮相关的测试，未做全仓回归。

---

## 交付 8 · 本地试玩地址

```
cd shape-sudoku/shape-echo
python3 -m http.server 8765 --bind 127.0.0.1
# 打开 http://127.0.0.1:8765/ui/index.html
```

---

## 交付 9 · 最终提交 SHA

本轮交付 commit：**`7eeb776`**（`feat(shape-echo): verify echo necessity, harden hard/hell logic and fix snowflake hit areas`），33 文件变更，基线 `0640dcc`。

- 分支：`feature/shape-echo`
- 状态：**仅本地提交，未 push / 未部署**
- 本报告 `§9` 中 SHA 的补记提交为该交付提交之后的 docs 小提交（tip），内容提交仍以 `7eeb776` 为准。

---

## 接口层（正式游戏准备）— `solver/index.js`

统一门面，8 个稳定入口（命名可按正式项目调整）：

| 接口 | 作用 |
|---|---|
| `generateSolution(tier, seed)` | 由种子画一份合法终盘（6×6 拉丁方按宽度裁剪） |
| `generatePuzzle(tier, seed, opts)` | 生成受门控的题（线索+关系+终盘：唯一解 / Echo 必要 / 逻辑可解 / 分层达标） |
| `countSolutions(tier, givens, rels, opts)` | 数解（`useEcho` 开关；`limit:2` 即可判唯一） |
| `solveWithTrace(tier, givens, rels, opts)` | 分层人类式求解，保留完整推理轨迹 |
| `validateMove(tier, board, cell, value, rels)` | 单步是否合法（A/B + Echo），返回 `{ok, reasons}` |
| `validateCompletion(tier, values, solution, rels)` | 终盘是否合法且命中唯一解，返回 `{ok, wrong, …}` |
| `getEchoRelations(tier, rels)` | 关系集 + 图论事实（共享链/跨瓣跨度/同反向计数） |
| `getDifficultyMetrics(tier, puzzle, opts)` | 完整难度向量 |

**离线预生成与性能预算**（关键约束：**Hell 绝不在浏览器主线程做唯一解计数**）：
- 生成流程：离线（构建/CI，Node）调用 `pregenerate({ perTier, baseSeed })` → 写入静态题库（即当前 `ui/puzzles.js` 形态）→ 运行时只读静态包。生成是种子的纯函数，可复现、可缓存、可提交。
- 实测（本机 Node v24）：单题 Hell 端到端（画+挖+剪+门控）约 **0.5s**；`pregenerate({perTier:2})` 全五档约 **1.4s**；运行时单次 `validateMove` / 真实线索集 `countSolutions(limit:2)` 为**亚毫秒~数毫秒**。
- 运行时全部为 `O(棋盘)` 局部规则检查；`solveWithTrace` 仅用于单题提示/报告。

---

## 交付 10 · 是否具备完整正式版开发条件

**具备（Block 级能力已就绪）**：唯一解 + Echo 必要性 + 冗余检测的生成闭环、分层可解释求解器、稳定接口与离线预生成方式、五档几何与四视口点击区均达标、Echo 聚焦可理解性与完成/错误反馈。

**下一阶段仍需完成（本轮按范围未做）**：
1. 400 天 Daily 题库的离线批量生成与索引；
2. 最终冰晶动画与完成特效（现仅触发 `ShapeEchoHooks` 事件）；
3. 生产接入（构建产物、静态资源路径、与正式站点的路由/皮肤整合）。

---

## 本轮改动清单

- `solver/geometry.js`：修 Medium/Hell 分枝角/半径，消除六边形点击区重叠。
- `solver/logic-solver.js`、`solver/difficulty.js`、`solver/generator.js`：分层门控（低档基础层可解、高档必须反证）。
- `solver/metrics.js`、`solver/index.js`：难度度量与正式接口层。
- `ui/snowflake.js`：Echo 聚焦渲染（端点环 / 分枝箭头 / 方向标签 / 无关格淡化 / 总览淡线），箭头不改数字、不抢点击。
- `ui/app.js`、`ui/index.html`、`ui/style.css`：Echo 说明文字与 chip、默认不常驻连线、响应式。
- `tests/browser-smoke.js`：四视口 + SAT 点击区测量 + Echo 聚焦/完成反馈/数据隔离断言 + 截图。
- `reports/run-verification.js`、`reports/math-validation.{json,md}`、`ui/puzzles.{js,json}`：Round 2 验证与题库。
