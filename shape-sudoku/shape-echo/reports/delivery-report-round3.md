# Shape Echo — Round 3 交付报告

**完整游戏开发 · 400 天 Daily · Free Play · 冰晶通关动画 · Universe 集成 · 基础规则 C**

---

## 0. 范围与边界

| 项 | 值 |
|---|---|
| 工作树 | `shudu-echo`（`git worktree`，主仓库 `shudu`） |
| 分支 | `feature/shape-echo` |
| Round 3 起始 HEAD | `c909f5c` |
| 生产 main 基准 | `7825712`（Shape Shift V3） |
| 玩法目录 | `shape-sudoku/shape-echo/` |
| 规则版本根 | `shape-echo-rules-v1`（各档 `shape-echo-<tier>-rules-v1`） |
| 本地试玩 | `http://127.0.0.1:3000/index.html`（Universe → Shape Sudoku → Shape Echo） |

本轮把 Shape Echo 从 Coming Soon 升级为正式可玩版。**仅本地开发、测试、提交**；**未 push、未部署**。未改动 Shape Shift 的数学模型 / Daily / Free Play / 动画 / 玩家记录；未改动 Classic、多人房间、Playground；未涉及 Y8。

**规则总纲**：规则 A（同 slot 六格 = 1–6 各一次）+ 规则 B（同瓣不重复）+ **规则 C（三条主枝直径数字不重复）** + Echo（分枝同向 / 反向回声）。

---

## 交付 1 · 最终五档规则与难度结果

| 难度 | 每瓣数字格 | 总格数 | 可填主干格 | 可填侧枝格 | 执行规则 |
|---|---:|---:|---:|---:|---|
| Beginner | 2 | 12 | 12 | 0 | A / B / C |
| Easy | 3 | 18 | 18 | 0 | A / B / C |
| Medium | 4 | 24 | 12 | 12 | A / B / C / Echo |
| Hard | 5 | 30 | 18 | 12 | A / B / C / Echo |
| Hell | 6 | 36 | 12 | 24 | A / B / C / Echo |

- 数字域 **1–6**；规则 A / B 与 Echo 同向 / 反向语义与 Round 1/2 完全一致（未改数学模型）。
- 规则 C：**每条直径上任一可填主干数字格互不重复**；侧枝节点**不**纳入直径规则。
- Beginner / Easy **无 Echo**，可随时重玩；Medium 起含 Echo，Echo 对唯一解为**必要**。
- 每条直径的受约束格数：beginner/medium/hell = **4 格**（每瓣 2 主干 × 2 瓣），easy/hard = **6 格**（每瓣 3 主干 × 2 瓣），**均 ≤ 6**（数字域上限）。

几何与直径定义（按**真实主枝节点 ID**，非视觉近似）由 `solver/geometry.js` 的 `spineSlots()` / `diameterSpecs()` / `diameterGroups()` 给出，经 `/api/shape-echo/meta` 对外只读暴露。

---

## 交付 2 · 五档 Daily Challenge 400 天验证

离线批量生成与验证：`reports/build-banks.js`（**浏览器运行时不做任何唯一解计数**）。产物 `data/daily-bank.json`（1,501,759 B ≈ 1.43 MiB）。

| 难度 | 天数 | 唯一 canonical | verified | problems | 规则版本 |
|---|---:|---:|:--:|---:|---|
| Beginner | 400 | 400 | ✓ | 0 | `shape-echo-beginner-rules-v1` |
| Easy | 400 | 400 | ✓ | 0 | `shape-echo-easy-rules-v1` |
| Medium | 400 | 400 | ✓ | 0 | `shape-echo-medium-rules-v1` |
| Hard | 400 | 400 | ✓ | 0 | `shape-echo-hard-rules-v1` |
| Hell | 400 | 400 | ✓ | 0 | `shape-echo-hell-rules-v1` |

- 时间基准 **Asia/Tokyo**；`startDate = 2026-12-21`，共 **400 天**（末日 `2028-01-24`），日期为**发布配置**，未硬编码过期开始日。
- 每道题：**唯一解**、满足 A/B/C + 全部 Echo、**Echo 必要**、过难度门控、**严格 canonical 去重**（六向旋转 + 反射 + Echo 有向关系等价性；每档 400 个 canonical 全不同）。
- **确定性**：同一（东京日期 / 难度 / 规则版本）恒解析为同一题（`round3-node.js` §5 对 `rotate∈0..5 × reflect∈{F,T}` 复算 canonical 恒等）。
- 题目字段：`id / dateKey / tier / ruleVersion / seed / salt / canonical / givens / relations / givenCount / unique / echoNecessary / logic`。
- **前端不暴露完整答案或未来题目清单**：公开静态路径 `shape-sudoku/shape-echo/data/` 在服务端被阻断（实测 **404**）；当日题目经**最小只读接口** `/api/shape-echo/daily` 提供，服务端现算并缓存 `answer`，不新增数据库或付费服务。
- 构建统计（`data/build-summary.json`）：`days=400`、`freeplayPerTier=60`、`elapsedSeconds=2033.9`、`ok=true`。

---

## 交付 3 · Free Play 性能与题库验证

- 预验证候选池 `data/freeplay-pool.json`（180,972 B ≈ 177 KiB），**每档 60 题**。
- 每道池内题均 `unique=true`；含 Echo 的题均 `echoNecessary=true`。
- **保留题排除**：候选池与正式 Daily **canonical 零重叠**（`round3-node.js` §6 `overlap=0`），且池内**无重复**（`repeats=0`）。
- 五档连续游玩；Free Play 成绩**不进入 Daily 记录**（浏览器验收断言 `Free Play never enters the Daily record`）。
- **不在主线程做高成本搜索**：运行时单题由服务端只读接口现取（Daily 取静态库、Free Play 取候选池）。
- 离线生成总耗时 2033.9 s 覆盖 5×400 + 5×60 = **2300 道题**（平均 ≈ 0.88 s/题，全部离线）。
- 通关后提供 Next Puzzle；未完成更换档位需确认（`window.confirm`）。

---

## 交付 4 · Hard / Hell 真实逻辑难度比较

证据脚本 `reports/run-round3-evidence.js`（每档 20 样本，baseSeed 7000）→ `reports/round3-difficulty.{json,md}`。

| 指标（均值） | Hard | Hell | Hell/Hard |
|---|---:|---:|---:|
| 综合推理复杂度 | 166.44 | 231.13 | **1.39×** |
| 多组 Echo 共同参与推理（chained echoes） | 3.55（max 8） | 4.1（max 9） | 1.15× |
| 最长有效推理依赖链 | 3.05 | 7.6 | **2.49×** |
| 跨花瓣传播深度（petal span） | 3.75 | 5.75 | 1.53× |
| 反证排除次数（probes） | 28.75 | 40.4 | 1.41× |
| 每格推理密度 | 4.59 | 4.83 | 1.05× |
| 基础层可解比例 | 0 | 0 | — |
| 需高级层（反证）比例 | 1.0 | 1.0 | — |

- **Hell 在综合推理复杂度上明显超过 Hard（1.39×）**，且依赖链深度、跨瓣深度、反证次数全面提升。
- **未靠挖更多数字 / 加大棋盘 / 隐藏规则伪造难度**：Hard 与 Hell 线索数区间同阶（6–8），Hell 的差距来自更多共享节点的 Echo 联合推理与更长的依赖链。
- Hard / Hell **基础层均 0/20 可解**，必须进入候选反证的高级层；全部样本**可被分层逻辑求解**且推理自洽（`logicSolved=true, logicSound=true`）。
- **加入规则 C 后难度未下降**：`round3-difficulty-separation.json` = `{complexity:1.39, chainedEchoes:1.15, chain:2.49}`，门控要求全部满足（`round3-node.js` §7）。
- 完整可解释轨迹：每步保留推理依据（对应层 / 同瓣 / 直径 C / Echo 关系），供 Hint 使用。

---

## 交付 5 · 完整操作与存档测试

浏览器验收 `tests/browser-smoke.js`（真实 headless Chrome over CDP）：**76/76 PASS**；节点数学验收 `tests/round3-node.js`：**417 PASS / 0 FAIL**。

操作覆盖：

- **输入 1–6**、**Notes 候选**、**Undo**、**Erase**、**Hint**、**Restart**、**声音开关**、**难度切换**、**Daily / Free Play 切换**。
- **三层 Hint**（不直接透露答案）：`第 1/3 层` 指出应观察哪格与哪些关联族（同层 / 同瓣 / 直径）；`第 2/3 层` 解释排除依据；`第 3/3 层` 才收窄到候选列表。断言 `the hint never states the answer outright` ✓。
- **两种查看状态**：**FLAKE**（普通解题，查看同层与同瓣、直径关系）、**ECHO**（聚焦两条关联分枝，显示 Same / Reverse、突出端点与方向箭头，无关格淡化、辅助线与箭头 `pointer-events:none` 不遮数字不抢点击）。
- **正确 / 错误完成反馈**：填满且合法 → 通关；错误 → `发现冲突：N 格违反 A / B / C，M 格违反 Echo。`，且不弹结果卡。
- **刷新恢复**：未完成棋盘经刷新后恢复数字，并**回到上次所在档位**（断言 `restored.tier === 'hard'`）。
- **存档与成绩隔离**：Daily 与 Free Play 分别落 `kali:shape-echo:shape-echo-rules-v1:save:daily:*` 与 `…:save:free:*`，**无共享键**（`shared=0`）；Free Play 不写 Daily 成绩。
- **完成记录只写一次**：通关后重复触发不重复写（`solvedAfter === 1`）。

---

## 交付 6 · 雪花专属通关动画（冰晶生长）

**原创冰晶生长演出，未复用蝴蝶飞行动画**（Shape Shift 动画与记录零改动）。序列（`ui/anim.js`）：

1. 最后数字确认 → **中心雪晶点亮** + 原创清澈冰晶音；
2. **六条主枝沿真实路径逐步发光**（按难度分枝数调整：Beginner/Easy 仅主干，Medium/Hard 含侧枝，Hell 含内外两层）；
3. **两侧小分枝依次生长展开**，形成立体晶体感；
4. **平滑旋转 + 细小冰晶光粒**散开；
5. 显示成绩 / 难度 / 时间 / 下一步。

- 浏览器断言：`六条真实主枝`、`生长层抬起`、`光粒散开`、结果卡显示 `完成 · <难度>` 与下一步 `Free Play / Next Puzzle`。
- **支持静音**与 **`prefers-reduced-motion`**：reduced 时中心雪晶立即点亮、**不撒光粒**（`motes=0, lit=1`）。
- **动画只触发一次，完成记录不重复写入**（见交付 5）。

---

## 交付 7 · Discord / 手机截图与点击区实测

截图目录 `reports/screenshots/`。点击区用 `getScreenCTM()` 把每个六角底座映射到屏幕坐标，两两做凸多边形相交（SAT）+ `elementFromPoint` 命中判定（非中心距近似），结果 `reports/screenshots/click-areas.json`。

Hell（36 格）四视口实测：

| 视口 | 六边形宽 | 最近格心距 | 数字字号 | 点击区重叠 | 不可达格 |
|---|---:|---:|---:|---:|---:|
| Discord 1226×560 | 41.2 px | 50.1 px | 30.3 px | **0** | 0 |
| 矮横屏 800×450 | 29.0 px | 35.2 px | 21.3 px | **0** | 0 |
| 手机 390×844 | 28.6 px | 34.8 px | 21.0 px | **0** | 0 |
| 手机 360×800 | 26.7 px | 32.5 px | 19.6 px | **0** | 0 |

- Hell 36 格中 **12 可填主干 + 24 可填侧枝**与**纯装饰分枝**明确区分（断言 `12 spine nodes distinct from 24 branch nodes`）。
- 无横向溢出 / 裁切 / 不可触达控件；Notes / 输入 / Hint / Restart 均可达；Echo 辅助线不遮数字；完成动画不被 iframe 裁切。

---

## 交付 8 · Sudoku Universe 本地集成结果

入口路径：**Sudoku Universe → Shape Sudoku → Shape Echo**；Shape Shift 入口与位置**保留不变**。

- `variant-registry.js`：Shape Echo 变体 `implementationStatus: "available"`，五档全可玩，`ruleVersion: "shape-echo-rules-v1"`；资产版 `SHAPE_ECHO_ASSET_VERSION="20261221-shape-echo-v1"`。
- 难度卡动作 `data-universe-action="play-shape-echo"`；Shape Shift 仍为 `play-shape-shift`。
- Shape Echo 为**独立 route / 状态 / 规则版本 / 存档 / Daily 题库**，挂载到 `#shape-echo-view > .shape-echo-mount`（层切换，无整页刷新，**未塞进 Shape Shift 难度注册表**）。
- 浏览器验收断言：Shape 目录出现可玩 Shape Echo tile → 五张难度卡均 `play-shape-echo` → Hell 在 Universe 单文档内挂载 36 格 → Back 返回目录（无页面加载）→ Shape Shift 仍 `play-shape-shift`（5/5）。
- **CSS 隔离**：全部 SVG/DOM class 前缀 `se-`，样式限定 `.shape-echo-root` / `.shape-echo-view`，绝不写 `html`/`body`/`:root`/裸元素，与 Classic / Shape Shift 互不干扰。

---

## 交付 9 · 本地试玩 URL

```bash
cd shudu-echo
node server.js          # → http://0.0.0.0:3000
# 打开 http://127.0.0.1:3000/index.html → Shape Sudoku → Shape Echo
```

实测：`GET /index.html` → 200、`GET /shape-sudoku/shape-echo/ui/app.js` → 200、`GET /api/shape-echo/meta` → 200（返回完整几何 + 直径 + 规则版本）、`GET /shape-sudoku/shape-echo/data/daily-bank.json` → **404（私有数据被阻断）**。

---

## 附 · 基础规则 C（直径数字不重复）交付

验证脚本 `reports/run-rule-c-validation.js` → `reports/rule-c-validation.{md,json}`。

**(1) 三条直径正确识别真实主枝节点**（每档 3 条，仅含 spine、互不相交、覆盖全部主干、≤6 格）：

| 难度 | 主干 slot | 三条直径格数 | 仅含主干 | 互不相交 | 覆盖全部主干 | ≤6 格 |
|---|---|---|:--:|:--:|:--:|:--:|
| Beginner | 0,1 | 4/4/4 | ✓ | ✓ | ✓ | ✓ |
| Easy | 0,1,2 | 6/6/6 | ✓ | ✓ | ✓ | ✓ |
| Medium | 0,1 | 4/4/4 | ✓ | ✓ | ✓ | ✓ |
| Hard | 0,1,2 | 6/6/6 | ✓ | ✓ | ✓ | ✓ |
| Hell | 0,1 | 4/4/4 | ✓ | ✓ | ✓ | ✓ |

例：Beginner `P0–P3` = `P0S1, P0S0, P3S0, P3S1`；Easy `P0–P3` = `P0S2, P0S1, P0S0, P3S0, P3S1, P3S2`。

**(2) 终盘存在性**：每档抽样绘制 **400/400** 个合法 C 终盘；普通 A/B 方阵满足 C 的比例 beginner/medium/hell = 175/600、easy/hard = 24/600（C 有筛除作用）。

**(3) 解空间对比**（每档 6 题，上界 4000）：

| 难度 | 去掉 C 后解更多 | Echo 必要 | 逻辑用到 C | 逻辑可解 | 代表题 线索/A-B/A-BC/A-BCE |
|---|---:|---:|:--:|:--:|---|
| Beginner | 3/6 | N/A | 3/6 | 6/6 | 9 / 1 / 1 / 1 |
| Easy | 6/6 | 6/6 | 6/6 | 6/6 | 6 / 608 / 48 / 1 |
| Medium | 6/6 | 6/6 | 6/6 | 6/6 | 9 / 73 / 15 / 1 |
| Hard | 6/6 | 6/6 | 6/6 | 6/6 | 6 / 4000 / 985 / 1 |
| Hell | 3/6 | 6/6 | 6/6 | 6/6 | 6 / 4000 / 4000 / 1 |

- A/B/C 解空间严格小于 A/B（**C 非冗余**）；加回 Echo 后唯一（**Echo 仍必要**）。
- 规则级见证（`round3-node.js` §3）：每档都存在**违反 C 的 A/B 终盘**（C 真的筛掉 A/B 允许的盘），也存在**违反 Echo 的 A/B/C 终盘**（Echo 真的筛掉 A/B/C 允许的盘）。

**(4) 交互与视觉**：选中主干格时可查看同层关联、同瓣关联、**同一直径上的主干格**与 Echo 关联分枝；直径关联用**淡冰蓝轴线**，**仅选中时高亮**；**直径轴线不与 Echo 箭头同时高亮**（浏览器断言 `focus.diamLit === 0`），避免 Hell 36 格拥挤。规则说明含具体数字例子。

**验收对照**：① 三条直径正确识别 ✓ ② 各档直径格数合法 ✓ ③ 同一直径重复数字正确报错 ✓ ④ 满足全部规则正常通关 ✓ ⑤ A/B/C/Echo 联合模型唯一解 ✓ ⑥ C 与 Echo 均具实际数学作用 ✓ ⑦ Hard/Hell 真实难度未因加入 C 下降 ✓ ⑧ Discord/手机直径高亮准确且不影响点击 ✓ ⑨ 正式 Daily/Free Play 采用新规则版本并通过完整验证 ✓。

---

## 交付 10 · 最终 commit SHA 与未解决阻断项

**测试结果**

- 数学 / 题库 / 去重：`node tests/round3-node.js` → **PASSED 417 / FAILED 0**（7 节：几何与直径识别 / 规则 C 强制 / C 与 Echo 各自承重 / 题库结构门控 / 确定性与严格去重 / Free Play 池 / Hard-Hell 分离度）。
- 浏览器验收：`node tests/browser-smoke.js` → **76/76 passed**（模块加载、五档格数、FLAKE/ECHO 两态、三层 Hint、Notes/Undo/Erase、直径高亮与 Echo 不同时点亮、Echo 聚焦两条分枝四端点方向标签、通关动画与只写一次、reduced-motion、错误完成不弹卡、刷新恢复、存档隔离、data 404、四视口 Hell 点击区、Universe 导航与 Shape Shift 回归）。
- 仅运行了与本轮相关的测试，未做无关全仓扫描。

**未解决阻断项**：无硬阻断。遗留说明：

1. Hell 人类可解性依赖分层逻辑求解器（naked/hidden single + 跨分枝 Echo 联动 + 候选反证），未引入人工专家复核或更深解释链标签。
2. 生产运行形态：本轮为本地 `server.js` 只读接口；正式站点的部署 / 路由 / 皮肤整合未做（按范围要求不部署）。

**git 状态**

- 分支：`feature/shape-echo`（Round 3 起始 `c909f5c`）。
- **本轮交付提交：`4f64e2c`** — `feat(shape-echo): ship the full game with rule C, 400-day daily, free play, crystal finish and universe entry`（48 files, +6511/−1560），包含全部代码、题库、测试与报告。
- 本报告文件本身在紧随其后的 `docs(shape-echo)` 提交中加入。
- 按要求**本地提交后停止：未 push、未部署**。
