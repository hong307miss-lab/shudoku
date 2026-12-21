# Kali's Sudoku — Shape Echo Round 1 交付报告

**六瓣雪花完整数学模型与可玩原型**

## 0. 范围与基线

| 项 | 值 |
|---|---|
| 工作树 | `shudu-echo`（`git worktree`，主仓库 `shudu`） |
| 分支 | `feature/shape-echo` |
| 基线 | main `7825712`（Shape Shift V3 生产基准） |
| 新玩法目录 | `shape-sudoku/shape-echo/` |
| 本轮交付提交 | `d5b4423` |
| 本地试玩 | http://127.0.0.1:8765/ui/index.html |

本轮**仅本地研发**：未修改已上线的 Shape Shift / Classic / Discord 多人玩法；未涉及 Y8 / GamePix / Kali's Playground；未新增差值 1、等和桥、能量回路等其它玩法（这些明确列为未来独立雪花游戏的设计储备）；**未 push、未部署**。

六瓣雪花采用的「每瓣 = 同一份花瓣定义旋转 0°/60°/…/300°」结构，让几何与数学共用同一定义：cell id 形如 `P<瓣>S<slot>`，slot ID 跨六瓣一致。

---

## 1. 六瓣雪花几何

| 难度 | 每瓣数字格 | 总格数 | 旋转对称 | 同层辅助线不误连 | 分枝 |
|---|---:|---:|:--:|:--:|---|
| Beginner | 2 | 12 | ✓ | ✓ | spine |
| Easy | 3 | 18 | ✓ | ✓ | spine |
| Medium | 4 | 24 | ✓ | ✓ | spine, left, right |
| Hard | 5 | 30 | ✓ | ✓ | spine, left, right |
| Hell | 6 | 36 | ✓ | ✓ | spine, left, right, leftOuter, rightOuter |

- 严格旋转对称：`geometry.js` 的 `rotationallySymmetric()` 在六瓣上逐格断言位置一致。
- 一致 slot ID：`slotGroups()` 返回每个 slot 的六个对应格，正是规则 A 的作用域。
- 小分枝真正参与玩法：`left/right/leftOuter/rightOuter` 都是可填节点，且是 Echo 分枝的端点来源。
- 辅助线（`ringGuides`）只连接**同一 slot** 的六格，因此不会把不同拓扑层的格子误连（`guideEdgesStayInOneLayer` 全档 ✓）。
- 可填节点用六角底座（SVG `<polygon>`，`HEX_R = 0.33`）；装饰冰晶（中心冰晶 + 12 点星环）用不同样式、`pointer-events:none`、不可点击，与可填节点视觉明确区分。

---

## 2. 两条基础数学规则

- **规则 A · 对应位置不重复**：相同 slot ID 的六格，数字恰好是 **1–6 各一次**。
- **规则 B · 同瓣不重复**：同一瓣内全部可填格数字互不相同。
- 只用数字 **1–6**；Hell 的 36 格由 A+B 等价于一个 **6×6 拉丁结构**（花瓣=行、slot=列）。

---

## 3. Shape Echo 核心规则

Echo 的本质是：**数字不一定相同，但两条分枝上数字的大小关系相同或相反。**

- `signature(branch) = [sign(v₁−v₀), sign(v₂−v₁), …]`
- `same`（同向）：两条分枝签名相同。例：`2→5` 上升，`1→4` 也上升。
- `reverse`（反向）：两条分枝签名相反。例：`2→5` 上升，`6→3` 反而下降。
- 关系存储为 `{ id, kind, a, b }`，`a`/`b` 是**有向**端点数组（长度 ≥ 2）；`relationFeasible()` 用前向/后向可达 pass 做精确弧一致性，把候选值按关系传播。

难度编排：Beginner 只做 A/B 教学（0 条 Echo）；Easy 少量同向 Echo；Medium 多组相互关联的 Echo（共享节点）；Hard 同向+反向 Echo 与共享节点推理；Hell 多层分枝、跨瓣、连续 Echo 依赖链。

---

## 4. 数学验证

命令：

```bash
cd shape-sudoku/shape-echo && node reports/run-verification.js
```

流程：**先生成合法终盘 → 配置有效 Echo 关系 → 挖空并检验唯一解**。每档至少 10 道代表题（`SAMPLES_PER_TIER = 10`），全部判据通过：

| 难度 | 平均线索 | 线索区间 | 平均 Echo 数 | Echo 方向 | 无 Echo 解数(均/最大) | 平均推理步 | 每格推理密度 | 平均 Echo 步 |
|---|---:|---|---:|---|---:|---:|---:|---:|
| Beginner | 9 | 9–9 | 0 | — | 1 / 1 | 15 | 1.25 | 0 |
| Easy | 9.5 | 8–10 | 1.3 | same | 9.2 / 20 | 41 | 2.28 | 2.5 |
| Medium | 9.9 | 9–10 | 3.5 | same | 18.7 / 20 | 67.7 | 2.82 | 4.7 |
| Hard | 8.4 | 7–9 | 4.7 | same/reverse | 20 / 20 | 101.2 | 3.37 | 10.6 |
| Hell | 8.8 | 8–9 | 5.4 | same/reverse | 20 / 20 | 124.6 | 3.46 | 7.4 |

六条验收标准（逐档）：

| 标准 | Beginner | Easy | Medium | Hard | Hell |
|---|---|---|---|---|---|
| 1 有且仅有一个解 | ✓ | ✓ | ✓ | ✓ | ✓ |
| 2 Echo 不是 A/B 的重复表达 | N/A | ✓ | ✓ | ✓ | ✓ |
| 3 可由可解释逻辑推理完成 | ✓ | ✓ | ✓ | ✓ | ✓ |
| 3b 推理自洽（推理板 = 合法解） | ✓ | ✓ | ✓ | ✓ | ✓ |
| 4 Echo 确实参与解题 | N/A | ✓ | ✓ | ✓ | ✓ |
| 5 难度来自组合推理 | ✓ | ✓ | ✓ | ✓ | ✓ |
| 6 高档不因约束变强反而变简单 | ✓ | ✓ | ✓ | ✓ | ✓ |

结论：

- **判据 2**：`withoutEcho ≥ 2`，即去掉 Echo 后不再唯一 → Echo 不是 A/B 的换一种说法。
- **判据 4**：`usedRuleE && !basicCanSolve`，即只用 A/B 无法逻辑解出，只有引入 Echo 才可解。
- **判据 6**：原始推理步数随格数增长，因此改用**每格推理密度 = 平均推理步 / 格数**（scale-free）判定阶梯非递减：`1.25 ≤ 2.28 ≤ 2.82 ≤ 3.37 ≤ 3.46`，`ladderNonDecreasing = true`。Hard / Hell 并未因额外约束而变简单。
- 完整数据：`reports/math-validation.md`（可读）与 `reports/math-validation.json`（机器可读）。生成器对 32 位种子是纯函数，判据种子固定为 `1000 + idx×97`，结果可复现。

---

## 5. Echo 关联关系的具体数字示例（答案上的实际数字）

完整清单见 `reports/math-validation.md` 第 4 节，这里给两条代表：

**Hard（同向 + 反向混用）**

```
E1 same     P0S0,P0S1,P0S2 [4→5→6] ↑↑   vs   P1S0,P1S1,P1S2 [1→2→4] ↑↑
E2 reverse  P4S1,P4S2,P4S3 [6→3→1] ↓↓   vs   P0S0,P0S1,P0S2 [4→5→6] ↑↑
E4 same     P0S1,P0S2,P0S3 [5→6→2] ↑↓   vs   P2S1,P2S2,P2S4 [4→5→1] ↑↓
```

**Hell（跨瓣、连续依赖）**

```
E1 same     P0S1,P0S4 [2→6] ↑   vs   P1S1,P1S3 [3→5] ↑
E3 reverse  P5S1,P5S2 [6→5] ↓   vs   P4S0,P4S1 [4→5] ↑
E5 reverse  P4S1,P4S4 [5→1] ↓   vs   P1S1,P1S5 [3→4] ↑
```

UI 中的 Chip 直接显示这组数字（如 `E2 同向 2→6 vs 5→6`），点击即画出这两条分枝并用箭头标出方向。

---

## 6. 五档难度对比

| 难度 | 格数 | 分枝层 | Echo 关系 | 平均线索 | 每格推理密度 | 推理特征 |
|---|---:|---:|---|---:|---:|---|
| Beginner | 12 | 0 | 0 | 9 | 1.25 | A/B 基础教学，无 Echo |
| Easy | 18 | 0 | 1–2 同向 | 9.5 | 2.28 | 少量简单同向 Echo |
| Medium | 24 | 1 | 3–4 同向 | 9.9 | 2.82 | 多组相互关联 Echo，共享节点 |
| Hard | 30 | 1 | 4–5 同向+反向 | 8.4 | 3.37 | 同向+反向 Echo，共享节点推理 |
| Hell | 36 | 2 | 5–6 同向+反向 | 8.8 | 3.46 | 多层分枝、跨瓣、连续 Echo 依赖链 |

推理步数单调上升：15 < 41 < 67.7 < 101.2 < 124.6；每格推理密度单调不减。

---

## 7. 本地互动原型

`ui/index.html` 为可直接试玩的预览页（纯 JS + SVG，无框架、无构建）：

- 切换五档难度（顶部 tab，标注格数 12/18/24/30/36）。
- 「完整雪花 / 挖空谜题」切换，可查看完整数字雪花。
- 输入 1–6（点击键盘，或直接按数字键）。
- 擦除（含退格/Delete）、Notes 候选（按钮或 N）、撤销、重来。
- 点击格子高亮**其它五瓣同 slot** 的对应位置（整瓣轻微高亮）。
- 点击 Echo chip（或「全部」）查看该关系涉及的两条分枝，箭头标出方向与端点。
- 「检查规则」给出即时判定：冲突数、Echo 冲突数、是否填满、是否与唯一解一致。
- 正确完成后弹出明确成功反馈：`完成！规则 A、B 与 Echo 全部满足 ✨`。
- 规则说明简短直观，配 `2→5 vs 1→4`（同向）与 `2→5 vs 6→3`（反向）的具体数字例子。

本地试玩：

```bash
cd shape-sudoku/shape-echo && python3 -m http.server 8765 --bind 127.0.0.1
# 打开 http://127.0.0.1:8765/ui/index.html
```

布局适配：Discord `1226×560`（短宽，`@media (max-height:620px) and (min-width:760px)`）与手机 `390×844`（`@media (max-width:760px)`，雪花在上、控件堆叠、键盘 6 列）。数字节点用相对字号（约 `0.42` 雪花单位），下屏时随雪花一起放大，未为了外形把数字缩小到难以点击。

---

## 8. 未来正式版预留

`window.ShapeEchoHooks` 已留出空实现钩子，本轮**只触发不实现**：

`onSelect / onCheck / onComplete / onTierChange / onEchoFocus`

其中 `onComplete({ tier, cells, echoes, moves })` 即通关事件入口，供 Daily Challenge、Free Play、成绩、音效与专属通关动画挂载。

专属通关效果方向已记录：中心冰晶点亮 → 六条主枝生长 → 左右小分枝逐层绽放 → 雪花立体旋转 → 冰晶光点散开 → 成绩弹窗。本轮不制作完整动画，也未接入任何生产系统。

---

## 9. 交付物清单

| # | 交付项 | 位置 |
|---|---|---|
| 1 | 五张完整填数雪花图 | `reports/screenshots/solution-{beginner,easy,medium,hard,hell}.png` |
| 2 | 五档实际可玩谜题 | `ui/puzzles.js`（`window.SHAPE_ECHO_PACK`）、`ui/puzzles.json` |
| 3 | 数学规则与验证结果 | `reports/math-validation.md` 第 1–3 节 / `.json` |
| 4 | Echo 关联关系的具体数字示例 | `reports/math-validation.md` 第 4 节 |
| 5 | 五档难度对比 | `reports/math-validation.md` 第 5 节 |
| 6 | Discord / 手机布局截图 | `reports/screenshots/discord-1226x560-*.png`、`mobile-390x844-*.png` |
| 7 | 本地试玩地址 | http://127.0.0.1:8765/ui/index.html |
| 8 | 测试结果与最终 commit SHA | 本报告第 10–11 节 |
| 9 | 待解决问题 | 本报告第 12 节 |

代码结构：

```
shape-sudoku/shape-echo/
├─ solver/    geometry.js  latin.js  rng.js  echo.js  logic-solver.js  solver.js  generator.js  difficulty.js
├─ ui/        index.html  style.css  game-state.js  snowflake.js  app.js  puzzles.js  puzzles.json
├─ tests/     browser-smoke.js
└─ reports/   run-verification.js  math-validation.{md,json}  delivery-report.md  screenshots/
```

数学逻辑与交互完全解耦：`solver/` 不引用任何 DOM；`ui/` 只读状态并绘制。

---

## 10. 测试结果

**数学验证**（`node reports/run-verification.js`）：五档各 10 题，六条判据全绿，阶梯非递减。

**浏览器冒烟 + 截图**（`node tests/browser-smoke.js`，真实 headless Chrome over CDP）：**17/17 通过**

```
PASS  no page errors
PASS  app booted
PASS  five difficulty tabs
PASS  beginner / easy / medium / hard / hell renders 12 / 18 / 24 / 30 / 36 cells
PASS  clicking a node highlights its five same-slot twins
PASS  keypad writes a value
PASS  notes mode records candidates
PASS  erase clears the cell
PASS  echo chips rendered
PASS  echo chip draws two branches
PASS  solution mode fills every cell
PASS  finishing the flake celebrates
PASS  celebration message is clear
```

过程中发现并修复的渲染缺陷（影响 Hell 截图）：Echo 箭头 `<marker>` 使用 `markerUnits="userSpaceOnUse"` 且路径为 6 单位（雪盒仅 7 单位），配上失效的 CSS 选择器 `.echoArrowA path`（类实际挂在 `path` 自身），导致箭头以默认黑色被放大成覆盖雪花的大块黑色多边形。修复：marker 改为 `viewBox="0 0 10 10"` + `markerWidth/Height = 0.36`，并把选择器改为 `path.echoArrowA` / `path.echoArrowB`。修复后 Discord 与手机 Hell 截图均干净。

---

## 11. 最终 commit SHA

- 工作树：`/Users/mkh/Documents/trae_projects/discord-game1/shudu-echo`
- 分支：`feature/shape-echo`（基线 main `7825712`）
- **本轮交付提交：`d5b4423`** — `feat(shape-echo): add the six-petal snowflake maths and playable prototype`（30 files, +5539），包含全部代码、测试、数学验证与截图。
- 本报告文件本身在紧随其后的 `docs(shape-echo)` 提交中加入。

按要求**本地提交后停止：未 push、未部署**。

---

## 12. 进入完整游戏开发前尚需解决的问题

1. **Hell 人类可解性复核**：逻辑求解器只用 A/B/E 上的 naked / hidden single。需要人工专家复核最难 Hell 题目是否真的「无猜测可解」，或引入更深的解释链（并配技巧标签），以保住「可解释推理」的承诺。
2. **Echo 表达力定稿**：Round 1 只有「签名相同 / 相反」两值。是否需要「指定端点对」「长度 2 的定向分枝」等更强/更清晰的表达，需产品确认。
3. **难度度量与题库**：当前用「每格推理密度」作为阶梯代理量。生产题库需要更稳的难度评分（技巧层级、最长依赖链），并建立 400 天 Daily 题库——本轮明确未做。
4. **手机可点性实测**：手机 `390×844` 下 Hell 的 36 格直径偏小。需真机实测触控命中，必要时加放大/聚焦模式（键盘已足够大）。
5. **视觉拥挤**：Hell 的多层分枝 + 辅助线 + Echo 箭头同时出现时较密，需美术确认是否分图层或按需淡出。
6. **Echo 可见性**：目前玩家通过 chip + 箭头理解约束；是否把端点数字直接标注到格子或分枝上，待定。
7. **生产接入形态**：Snowflake 是独立游戏还是 Shape 系列第三模式？`tier ↔ stream key` 映射、universe / variant-registry 接入，以及 Daily / Free Play / 成绩 / 音效 / 动画接口的具体落点均未定。通关动画方向已记录，本轮仅留 `onComplete` 钩子。
8. **生成性能**：Hell 的唯一解计数偶发较慢，生产应离线预生成题库而非实时生成。
