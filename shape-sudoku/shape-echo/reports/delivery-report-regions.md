# Shape Echo — 六区域玩法正式替换 · 验收报告

**本轮把旧的 Same / Reverse Echo 数学限制替换为「六个重叠雪花区域」规则 D。仅本地开发、测试、提交；未 push、未部署；未改动已上线的 Shape Shift / Classic / Playground。**

| 项 | 值 |
|---|---|
| 工作树 | `shudu-echo`（`git worktree`，主仓库 `shudu`） |
| 分支 | `feature/shape-echo` |
| 本报告依据 HEAD | `83c27e6`（"make Hell's 36-cell board readable"）之上的工作树改动 |
| 玩法目录 | `shape-sudoku/shape-echo/` |
| 规则版本根 | `shape-echo-regions-v1`（各档 `shape-echo-<tier>-regions-v1`） |
| 本地试玩 | `http://127.0.0.1:3230/index.html`（Universe → Shape Sudoku → Shape Echo） |
| 离线门禁 | `node tests/round3-node.js` → **PASSED 763 / FAILED 0** |
| 浏览器门禁 | `node tests/browser-smoke.js` → **80 / 80 passed** |

**保留** A（同层对应位置 1–6 不重复）、B（同瓣不重复）、C（三条主枝直径不重复）。**删除**旧 Same / Reverse Echo 数学限制。新增 **D：六个重叠雪花区域** —— 每区恰好六个可填格，填 1–6 各一次；相邻区域可共用格，**共用格同时受所有所属区域约束**。六区域建立在稳定 cell ID（`P<petal>S<slot>`）之上，不依赖屏幕手绘坐标。

---

## 验收 1 · Medium 六个实际区域及对应 cell ID

数据源 `solver/geometry.js` 的 `regionGroups('medium')` / `regionSpecs`，经 `/api/shape-echo/meta` 只读暴露；浏览器测试 §5 从该 meta 实取：

```
R1 (6 格): P0S0, P0S1, P0S2, P0S3, P5S3, P1S2   [共用: P0S2, P0S3, P5S3, P1S2]
R2 (6 格): P1S0, P1S1, P1S2, P1S3, P0S3, P2S2   [共用: P1S2, P1S3, P0S3, P2S2]
R3 (6 格): P2S0, P2S1, P2S2, P2S3, P1S3, P3S2   [共用: P2S2, P2S3, P1S3, P3S2]
R4 (6 格): P3S0, P3S1, P3S2, P3S3, P2S3, P4S2   [共用: P3S2, P3S3, P2S3, P4S2]
R5 (6 格): P4S0, P4S1, P4S2, P4S3, P3S3, P5S2   [共用: P4S2, P4S3, P3S3, P5S2]
R6 (6 格): P5S0, P5S1, P5S2, P5S3, P4S3, P0S2   [共用: P5S2, P5S3, P4S3, P0S2]
```

- 六区各 **恰好 6 格**、无区内重复（浏览器断言 `every medium region holds exactly six distinct cells`）。
- Medium 24 个实际格子、共 **36 次区域归属**、**12 个共用格**（每格恰好属于 2 区）、**0 个未覆盖格**（`reports/math-validation.md` §1，613 项离线断言之一）。

## 验收 2 · 手绘参考与游戏实际区域对照

手绘参考 = 六个互相重叠的彩色圈，每个圈以「一瓣的主干」为骨架、向左右两瓣各借一格。实现把它固化为 **fan 分组** `keep = [本瓣 S0..S3]` + `borrow = [{d:-1,s:3},{d:+1,s:2}]`，旋转 0°…300° 得六区；因此：

| 手绘圈 | 游戏区域 | cell ID |
|---|---|---|
| 第 1 圈（P0 主干 + 左右借格） | R1 | `P0S0 P0S1 P0S2 P0S3` + `P5S3`(左借) + `P1S2`(右借) |
| 第 2 圈 | R2 | `P1S0..P1S3` + `P0S3` + `P2S2` |
| … | … | （同构旋转，见验收 1） |

- 圈与圈的**重叠处**就是共用格（如 `P0S2`、`P0S3`、`P5S3`、`P1S2`）；把 R1 与 R6 叠起来即手绘第 1、6 圈交叠的形状。
- 曾对手绘的「借格方向」做过 **1 处最小节点分组调整**：借格取 `P5S3 / P1S2`（而非视觉上的 `P5S2 / P1S2`），使每区严格 6 格且 A/B/C/D 同时存在合法终盘；调整前该组会与 R5 形成 7 格区，调整后六区齐整。
- 逐区实拍见验收 7 的 6 张截图，与手绘圈一一对应。

## 验收 3 · 共用格受多个区域限制的证明

- **归属数据**：`regionOfCell` 给出每格所属区域数组；Medium 12 个共用格均为 2 元素数组（如 `P0S2 → [R1, R6]`），见 `reports/math-validation.md` 的「Medium 每格所属区域」表。
- **约束语义**：填入某格时必须对该格所属的**每一个**区域的已填数字去重；`solver/logic-solver.js` 的 `[D]` 步骤即「P<x>=v 已在其区域使用」逐区排除。
- **真实推理链**（hell seed=1392，`reports/math-validation.md` §7）出现连续区域联动，例如：
  ```
  [D] P1S3 排除 {2}  — P0S3=2 is already used in its region
  [D] P3S3 排除 {3,5,6}  — 4 fits this cell only in its region
  ```
- **浏览器证据**：选 R1 时 `P0S2` 被标 `is-region-shared`；改选 R6（`P0S2` 的另一属区）时同一格仍 `is-region` —— 断言 `a shared cell lights for every region it belongs to` 通过。

## 验收 4 · 合法终盘 / 唯一解 / 非冗余

判定方式：每道题**去掉全部区域（Rule D）重数解**，必须 ≥2，证明六区域承重、不是 A/B/C 的重复表达（`reports/math-validation.md` §3）。

| 难度 | 抽样题数 | 无 D 解数(均/最大) | 唯一解 | 每区 6 格 | D 参与解题 | 推理自洽 |
|---|---:|---:|:--:|:--:|:--:|:--:|
| Beginner | 10 | 2 / 2 | ✓ | ✓ | ✓ | ✓ |
| Easy | 10 | 2 / 2 | ✓ | ✓ | ✓ | ✓ |
| Medium | 10 | 2 / 2 | ✓ | ✓ | ✓ | ✓ |
| Hard | 20 | 2 / 2 | ✓ | ✓ | ✓ | ✓ |
| Hell | 20 | 2 / 2 | ✓ | ✓ | ✓ | ✓ |

- 每档均**有且仅有一个解**，且**可由分层逻辑求解器推完**（推理板 = 合法终盘）。
- 规则参与度：五档中 D 的参与率为 **10/10、10/10、10/10、20/20、20/20**（§5）。

## 验收 5 · Hard / Hell 真实难度数据

`reports/round3-difficulty.md` / `round3-difficulty-separation.json`（samples/tier=20, baseSeed=4200）：

| tier | adv steps | probes | rule-D steps | ded/cell | basic solves | complexity |
|---|---:|---:|---:|---:|---:|---:|
| hard | 24.85 (max 57) | 8.05 | 14.55 | 4.46 | 0 | 132.96 |
| hell | 49.3 (max 72) | 39.9 | 11.9 | 4.56 | 0 | 275.77 |

- Hell/Hard 比值：complexity **2.07x**、advanced steps **1.98x**、probes **4.96x**。
- Hard/Hell **基础层 0/20 停滞、需高级层 20/20**，难度来自组合推理（子集 / 锁定候选 / 候选反证），而非仅增加格数。
- 每格推理密度逐档单调不减：2 ≤ 3.56 ≤ 4.3 ≤ 4.48 ≤ 4.52（§9）。

## 验收 6 · 五档 Daily / Free Play 新规则验证

`data/build-summary.json`（`reports/build-banks.js` 离线生成，浏览器运行时不做唯一解计数）：

| 难度 | Daily 天数 | 唯一 canonical 验证 | problems | Free Play 题数 | 规则版本 |
|---|---:|---|:--:|---:|---|
| Beginner | 400 | ✓ | 0 | 60 | `shape-echo-beginner-regions-v1` |
| Easy | 400 | ✓ | 0 | 60 | `shape-echo-easy-regions-v1` |
| Medium | 400 | ✓ | 0 | 60 | `shape-echo-medium-regions-v1` |
| Hard | 400 | ✓ | 0 | 60 | `shape-echo-hard-regions-v1` |
| Hell | 400 | ✓ | 0 | 60 | `shape-echo-hell-regions-v1` |

- **旧 Echo 题库未直接沿用**：规则版本从 `…-rules-v1` 换为 **`…-regions-v1`**（根 `shape-echo-regions-v1`），种子与题库按新版重新离线生成、重新验证（`solver/daily.js` 的 `RULE_VERSIONS`）。
- 时间基准 Asia/Tokyo；`start = 2026-12-22`，400 天；每档 400 题唯一 canonical 全不同、`dailyVerified: true`。
- 静态题库路径 `shape-sudoku/shape-echo/data/` 在服务端被阻断（实测 404），当日题经最小只读接口 `/api/shape-echo/daily` 提供。

## 验收 7 · 点击每个区域后的截图

`reports/screenshots/`（由 `browser-smoke.js` §12 逐区点击实拍，Discord 1226×560）：

- `region-1-medium-discord-1226x560.png` … `region-6-medium-discord-1226x560.png`（六区各一张）
- `accept-hell-region-focus-discord-1226x560.png` / `accept-hell-region-focus-mobile-390x844.png`（Hell 区聚焦）
- `discord-1226x560-hell-region.png` / `mobile-360x800-hell-region.png`

对应断言（browser §5 全通过）：
`picking region 1 lights exactly its six cells` · `the cells shared with a neighbour are ringed as shared` · `every other cell fades` · `the region draws exactly one coloured hull` · `the region hull never steals a click`（hull 与容器 `pointer-events: none`，不遮挡数字或格子点击）。

## 验收 8 · 旧 Same / Reverse 不再参与任何求解或通关判定

- `solver/echo.js` **已删除**；`solver/*` 与 `ui/*` 中**无 `relations` / `useEcho` / `Same` / `Reverse` / `relKind`** 等符号（Grep 仅命中产品名 "Shape Echo" 与历史注释）。
- 规则版本重命名为 `regions-v1`，旧 `-rules-v1`（A/B/C + Echo）标签已退役。
- `ui/app.js` 不再挂载任何关系列表 / 方向按钮 / E1·E2；`ui/snowflake.js` 无关系箭头、无方向描边（注释明示「There are no relation arrows and no direction strokes anywhere」）。
- `validateMove` / `validateCompletion` 已按 A/B/C/D 判定（`solver/index.js`），旧 Echo 门控移除。

## 验收 9 · 中、日、英语言界面验证

`ui/i18n.js` 为唯一语言源（`CATALOG['zh-CN'|'ja'|'en']`，`FALLBACK='en'`，`detect()` = 用户选择 → Discord locale → 浏览器语言 → en，不混合）。
`browser-smoke.js` §13 循环三语，断言「每个可见标签都来自同一目录」（`brand.sub / tool.check / rules.d / mode.free / region.caption / <html lang>` 全部匹配当前目录）：

- `lang-zh-CN-discord-1226x560.png`（`检测` 检查按钮 / 中文规则 D / 中文区域说明 / `html lang=zh-CN`）
- `lang-ja-discord-1226x560.png`（`チェック` / 日文规则 D / `html lang=ja`）
- `lang-en-discord-1226x560.png`（`Check` / 英文规则 D / `html lang=en`）
- 规则说明采用手绘圈选直觉表述：「每个彩色区域都要填入 1、2、3、4、5、6，不能重复。重叠的格子同时属于两个区域。」（三语各自完整），不再用「两条分枝比较大小」。

## 验收 10 · 本地试玩地址与最终 commit SHA

- **试玩地址**：`http://127.0.0.1:3230/index.html`
  1. 进入 Universe → **Shape Sudoku** → **Shape Echo**；
  2. 顶部难度选 **Medium**；
  3. 右侧「区域」按钮点 **区域1…区域6**：只高亮该区六格、共用格加圈、其余淡出、软色边界辅助识别；
  4. 语言按钮循环 **中 ↔ 日 ↔ 英**；左侧「规则说明」可展开 A/B/C/D。
- **最终 commit SHA**：见本次本地提交（`feature/shape-echo`）。**未 push、未部署。**
