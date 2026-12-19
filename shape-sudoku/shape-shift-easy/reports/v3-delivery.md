# Kali's Sudoku — Shape Shift 最终难度重构 V3 · 交付

分支 `feature/shape-shift-regrade`，工作树
`/Users/mkh/Documents/trae_projects/discord-game1/shudu-regrade`，基于生产基准 `2f3398b`（= `origin/main`）。
**仅本地：未 push、未部署。** 下列每个数字都由本工作树里的程序产出，无一项是手写断言。

V3 只做两件事，并把它们严格分开：

- **重排难度显示层**：`Beginner | Easy | Medium | Hard | Hell`。
- **新增两条真正更强的棋盘**：`hard-ef`（24 格 + E/F）与 `hell-efg`（28 格 + D/E/F/G）。

分离本身即安全故事：**stream key**（`easy/medium/hard/hell/hell-expert/hard-ef/hell-efg`）是每道已发布题目、存档、成绩与规则版本所绑定的永久 id；**tier**（`beginner/easy/medium/hard/hell`）只是玩家看到的按钮名，以及该按钮打开哪个 stream key。重排只改 `tier → streamKey` 映射。

---

## 1. 难度映射与历史数据保护（§1 / §8）

映射由一个纯函数、零依赖模块 `solver/difficulty-regrade.js` 独占，并由一个**显式日期**驱动：`REGRADE_SEASON_START = '2026-12-19'`（Asia/Tokyo 日历日，由 `reports/stamp-season.js` 在切版时写入真实部署日）。

| tier（赛季） | stream key | 棋盘 | rule version | 计排名 |
| --- | --- | --- | --- | --- |
| Beginner | `easy` | 12 格 | `shape-shift-easy-rules-v3` | 否（可达的教学入口） |
| Easy | `medium` | 16 格 | `shape-shift-medium-rules-v1` | 是 |
| Medium | `hard` 或 `hell`（按日双版型） | 20 格 / 24 格 | `shape-shift-hard-rules-v1` / `shape-shift-hell-rules-v1` | 是 |
| Hard | `hard-ef` | 24 格 + E/F | `shape-shift-hard-ef-rules-v1` | 是 |
| Hell | `hell-efg` | 28 格 + D/E/F/G | `shape-shift-hell-efg-rules-v1` | 是 |

- **Medium 双版型是日期映射，不是随机器**：`MEDIUM_VARIANTS = ['hard','hell']`，锚定 `MEDIUM_VARIANT_EPOCH = '2026-01-01'`，`mediumVariantForDate` 取 `dayNumber(日期)` 相对纪元对 2 取模。同一个东京日历日永远解析到同一版型，全体玩家当天打开同一道题；两版型各自留在自己的 stream（各自的规则与 id），从不混合。
- **无需迁移**：四个已发布 stream key 的几何、规则版本、Daily 流与全部存储键（`shapeshift-<key>:save`/`:history`/`:freeplay:*`）**逐字节不变**，旧存档可恢复、旧 Daily 可同题重生成；两条新棋盘是**全新** key，自带规则版本与 Daily 流，不可能撞车或覆盖。历史成绩永远用 `legacyLabelForStreamKey` 渲染，赛季前 `hell` 记的"Hell（24 格）"在赛季后仍读 Hell，绝不被改写成新的 Medium。
- **生产不能靠 URL 改赛季/归属（§8）**：`ui/index.html` 里 `?date=`、`?regrade=` 仅在同时存在 `?debug=1` 时才传入挂载点；`ui/app.js` 里 `options.regrade` 也仅在 `DEBUG` 下生效。赛季边界只来自这一个编译期常量，任何构造链接都无法移动它或把正式成绩重新归属。

证据：
- `solver/difficulty-regrade.test.js` — 赛季边界、legacy/season 两套映射、Beginner 可达但无排名、`{forced}` 双向钉死、数据保护报告、历史标签冻结、每个 tier 解析到已注册模型。
- 浏览器套件 `regrade` — 对每个已发布 key，**legacy** tier 打开的题目与 **season** 中绑定同一 key 的 tier 打开的题目，其 id / 规则版本 / 线索完全一致（截图级证据）。

## 2. 新增规则族 E / F / G（§2 / §3）

`ui/engine.js`（bundled）与源 `solver/extra-rules.js` 的 `wrapModel(base, config)` 把冻结的基模型包成一个**新**模型（不改 base），加入三类新约束：

| 规则 | 含义 | 锚点（Hard `hard-ef`） | 锚点（Hell `hell-efg`） |
| --- | --- | --- | --- |
| E — Balance | 两条非镜像跨翼桥数字和相等 `a+b=c+d` | `[['L4','R12'],['L3','R6']]` | `[['L3','R12'],['L9','R8']]` |
| F — Triad | 三格等差 `a+c=2×b` | `['R11','R6','R12']` | `['R2','L9','L10']` |
| G — Equal Gap | 两组非镜像数字对绝对差相等且非零 `\|a−b\|=\|c−d\|≠0` | — | `[['L9','R1'],['R9','R2']]` |

- **非镜像、且非 fold 的等价式**：每条锚点都机器验证过——在模型自身的规则解空间里，单独抽掉 E/F/G 任一条，解空间都**严格变大**（见 §2 证据），因此没有一条是另一条的改写，也没有把原镜像等价式当新约束。
- **共享节点**：Hard 的 E/F 共用 `R6`、`R12`；Hell 的 E/F/G 共用 `L9`（E∩F∩G）与 `R2`（F∩G），推理链连续；八个命名格从 `L3/R12` 一直铺到 `R1/R2`，**不堆在中央**。
- **对称群只用镜像重建**：因为 E/F/G 不被翼半转保持，`wrapModel` 只从反射重建对称群（群阶 2），避免把不等价的题目合并，canonical 去重保持精确。

非冗余（空线索集，抽掉一条后解空间计数）——越大即该条承重：

| level | 全规则 | 抽掉 E | 抽掉 F | 抽掉 G |
| --- | --- | --- | --- | --- |
| `hard-ef` | 606 | 1342 ↑ | 2274 ↑ | — |
| `hell-efg` | 84 | 436 ↑ | 262 ↑ | 100 ↑ |

证据：`solver/extra-rules.test.js`（17 项）；`reports/v3-difficulty-evidence.md` §5。

## 3. Hard / Hell 的实际难度（§4）

Runner `reports/run-v3-evidence.js`；结果 `reports/v3-difficulty-evidence.{md,json}`。对 400 天窗口内的 12 个代表日，用**同一把尺子**（`solver/logic-solver.js`）度量，按规则族拆分，并逐族单独抽掉复解。

统一标准（全部 12/12 通过）：

| 标准 | Medium 20 格 | Medium 24 格 | Hard `hard-ef` | Hell `hell-efg` |
| --- | --- | --- | --- | --- |
| 唯一解 | 100% | 100% | 100% | 100% |
| 镜像必要 | 100% | 100% | 100% | 100% |
| 无猜测可解 | 100% | 100% | 100% | 100% |
| **BASIC(A/B/C) 可解完** | 100% | 100% | **0%** | **0%** |
| BASIC 未定格（均值） | 0 | 0 | 8.7 | 10 |
| 需 ≥3 个高级族的天数 | 0/12 | 0/12 | 0/12 | 12/12 |

决定性一行是「BASIC 可解完」：两个 Medium 版型 100%，Hard/Hell 0%——这正是 V3 要的台阶。

逐族承重（把某族单独抽掉后还能否纯逻辑解开）：

| 族 | Hard：用到 | Hard：不可替代 | Hell：用到 | Hell：不可替代 |
| --- | --- | --- | --- | --- |
| D（跨翼翅脉） | — | — | 12/12 | 0 |
| E（Balance） | 12/12 | 2 | 12/12 | 8 |
| F（Triad） | 12/12 | 8 | 12/12 | 3 |
| G（Equal Gap） | — | — | 12/12 | 0 |

Hard 每天 E、F 联合使用（共享 `R6`/`R12`），且 A/B/C 永远不够；Hell 每天四族同用，且任一族单独抽掉都仍有其它高级族可倚赖——正是"须联合 ≥3 类且彼此独立"。

与 Hard 分布重叠：stepCount 0% ≤ Hard 中位、alternations 0%、longestCrossWingRun 0%、advancedFamilyCount 0%（均 ≤ Hard 中位的比例）；链深均值 9.1/10.2（Hard/Hell），最长 14/15。

代表逐步推理（原文见 §7/§8）：

- Hard `shape-shift-hard-ef-2027-11-17`：7 线索、109 步，链 `A:R5 → B:L5 → B:R5 → C:R4 → C:R5 → C:R6 → E:R12 → F:R6 → F:R12 → A:R4 → …`（E、F 在关键节点出现）。
- Hell `shape-shift-hell-efg-2027-02-24`：11 线索、140 步，链 `A:R5 → B:L5 → B:R5 → C:R1 → C:R5 → C:R8 → C:R9 → D:L8 → D:L9 → D:R9 → D:R8 → E:L9 → G:R9 → A:R14 → B:L14`（含 D、E、G 的深链）。

## 4. 400 天 Daily 题库（§5）

`ui/daily-manifest-hard-ef.js`、`ui/daily-manifest-hell-efg.js`（由 `reports/build-manifest-snapshot.js` 生成）：

| 指标 | Hard `hard-ef` | Hell `hell-efg` |
| --- | --- | --- |
| 窗口 | 2026-12-19 → 2028-01-22 | 2026-12-19 → 2028-01-22 |
| entries / 生成天数 | 400 / 400 | 400 / 400 |
| 生成失败 | 0 | 0 |
| 不同 canonical | 400 | 400 |
| 不同日期 | 400 | 400 |
| **BASIC 求解器能解出的条目** | **0** | **0** |
| 复检问题 | 无 | 无 |

每条都复检了 id 形态、日期唯一、规则版本、canonical 去重、唯一解、双必要性与逻辑可解性。关键一列是 BASIC 求解器计数为 0——没有任何一道已发布 Hard/Hell 题目能不靠高级规则解完。

## 5. Free Play：排除与有界（§5）

| 指标 | Hard `hard-ef` | Hell `hell-efg` |
| --- | --- | --- |
| 产出 / 目标 | 40 / 40 | 40 / 40 |
| 排除的保留题 | 400 | 400 |
| 不同产出 | 40 | 40 |
| 相对全部保留题是新的 | 40 | 40 |
| **与保留题原始碰撞（去重前）** | **0** | **0** |
| 平均 / 最大尝试 | 5.2 / 20 | 51.1 / 341 |
| 平均 / 最大 / 合计 ms | 3.9 / 8 / 316 | 21.8 / 135 / 1720 |

保留题的 canonical 作为 `avoid` 集合交给生成器，因此 Free Play 绝不可能等于（或与保留题对称等价）一道正式题；近期的抽取也应一并纳入去重。抽取由生成器 profile 自身**有界**（每个答案键的有限尝试预算、有上限的穷举扫描、有限答案键集合），所以一次请求永远不会在 Discord 主线程上转圈。Free Play 的成绩与存档与 Daily 隔离（键 `shapeshift-<key>:freeplay:*`）。

证据：`reports/v3-daily-freeplay.{md,json}`。

## 6. 四档数据隔离（§9）

- 每个 stream key 的存档键前缀化（`shapeshift-<streamKey>:save` / `:history` / `:freeplay:*`），四个档位互不覆盖、无法跨档恢复。
- 浏览器套件 `regrade` 断言：五档切换往返不泄漏；`hard-ef` 24 格、`hell-efg` 28 格、数字键盘 = 格数/2，切换档位不会把输入带过棋盘。
- 节点套件 `shape-sudoku/shape-shift-easy/ui/game-state.test.js`：各档 save 分槽、不能跨档；存档键含规则版本，重新部署不会恢复过期棋盘。

## 7. 通关成功 / 失败反馈（§7）

`ui/game-state.js` 的 `conflicts()` 是模型 `isValidSolution` 的**超集**，涵盖 A/B/C/D 与 E/F/G；`completed` 只在**填满且 `isValidSolution` 为真**时为真。因此：

- **填满但违规** → 不出完成横幅，而是显示 `stuckBanner`（"Not solved yet"，"N 个格子违反规则，点 Check Board 查看"）并提供 Check Board；Check Board 重绘冲突格并脉冲高亮。
- **合法完成** → 正常播放蝴蝶飞行 + 完成弹窗 + 完成横幅。

显式 V3 断言（浏览器套件 `extra-rules`，season 面、`hell-efg`）：
- 「填满一个只违反 E/F/G 的 28 格盘 → 判为未完成」：用基模型算出**满足 A/B/C/D 但违反新规则**的真实完成盘（基模型每个线索集有多解、包裹模型仅一解），断言 `full=28/28`、`completed=false`、`conflicts>0`、`stuckBanner` 显示、`stuckTitle='Not solved yet'`、Check Board 可见，且**不**触发飞行/弹窗/完成横幅。
- 「Check Board 指向违规格」：断言脉冲与高亮格数一致（当日为 5：`L9,L10,R1,R2,R9`，即 F 与 G 的格）。
- 「合法 `hell-efg` 盘播放胜利」：断言飞行启动 → 弹窗到达 → 飞行退场、完成横幅显示、无 stuck 横幅。

这直接兑现了"关键限制不能只存在于求解器而玩家完全看不到"。

## 8. Discord / 手机布局（§6）

复用已发布 Shape Shift UI，未新增页面。视口：`1440×900`、`1280×720`、**`1226×560`（Discord）**、`1000×520`、`390×844`、`360×800` 全部无裁切（`layout-hell-expert/*`、`fold-hell-expert/*` 等套件逐视口断言操作区、键盘与按钮）。新约束在盘面用线条绘制，`rule-focus` 高亮涉及格、其余 dim；Rules 面板逐条给出可读范例（`extra-rules` 套件断言 `hard-ef` 只列 E/F、`hell-efg` 列 D/E/F/G，且每条有正文范例）。

截图（`screenshots/shape-shift-easy-ui/`）：`hell-efg-extra-rules.png`、`hell-expert-discord-1226x560.png`、`hell-expert-phone-390x844.png`、`hell-expert-phone-360x800.png`、`discord-1226x560-flight.png`、`discord-1226x560-complete.png`（+ desktop/laptop/mini 变体）。

## 9. Classic / 多人不回归（§9 E2E）

- 浏览器套件含全部既有 Easy/Medium/Hard/Hell/Hell-Expert 布局、折叠、几何、交互、玩家、难度套件，以及 Classic / Co-op / Versus / VIP 回归，**1224/1224 通过、0 失败**（`reports/browser-acceptance.{md,json}`）。
- 节点根套件 `app.shape-shift-integration.test.js`、`app.phase-e.universe.test.js`、`api.daily-date.test.js`：**36/36 通过**——含"蝴蝶进入/离开不选模式、不重置回合""Classic 键盘处理在蝴蝶置顶时让位""跨系列点击先确认再释放 Classic 座位"。
- 其余根套件（rooms / policy / vvip）：218 项，217 通过；唯一失败项 `vvip-theme.test.js`「the source pack should still be present locally」因本工作树不含 `skins/Kalis_Sudoku_VVIP_ThemePack_v1.zip`（未纳入版本控制）而失败，与 Shape Shift V3 无关，属既有环境项。

## 10. 本地提交（§9 收尾）

本轮变更（难度注册 + E/F/G 规则族 + 两套新题库 + UI/规则展示 + 通关反馈 + 证据脚本与报告 + 截图）在 `feature/shape-shift-regrade` 上本地提交，**未 push、未部署**。提交 SHA 见本仓库该分支 HEAD（`git log -1`）。

本地试玩入口（season 面，Medium 按日双版型、Hard=`hard-ef`、Hell=`hell-efg`）：

```
http://127.0.0.1:<port>/index.html
```

legacy 面（赛季前的四档，`?debug=1&regrade=legacy` 仅调试可用）。
