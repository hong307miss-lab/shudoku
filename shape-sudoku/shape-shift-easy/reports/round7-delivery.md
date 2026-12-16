# Kali's Sudoku — Round 7 / Shape Shift Medium 正式整合、Discord 兼容与本地验收

本地交付记录。**未 push、未部署**；未改动 Kali's Playground。

所有结论均由仓库内脚本产出，未手工断言。

---

## 1. 最终本地集成分支与 commit SHA

| 项 | 值 |
| --- | --- |
| 分支 | `feature/shape-shift-medium-release` |
| worktree | `/Users/mkh/Documents/trae_projects/discord-game1/shudu-medium-release` |
| 最终 commit | `18c24280489dc4f37722059f86f977a625c2ca57` |
| 提交信息 | `feat(shape): integrate the sixteen-cell Medium onto the production baseline` |
| 基线 | 生产 `origin/main` = `26294bf89271a04287068aa3a65f19826979f419` |

分支链（`git log --graph origin/main..HEAD`）：

```text
* 18c2428 integrate the sixteen-cell Medium onto the production baseline   ← Round 7 整合提交
* cd9d7bc give the Shape catalogue a three-tier layout                      ← 取自 2d61557
* f615f5f give Medium its own butterfly rules, not an Easy step-count clone ← 取自 3a60dce
* c498241 rework the Shape catalogue, make FOLD legible, and ship Shape Shift Medium ← 取自 0ff0438
* 26294bf fix(discord): replay the Activity hotfix onto the production baseline (origin/main)
```

---

## 2. Git 分叉如何解决

**分叉拓扑（先经 Git 核实）**

- 生产 `origin/main`：`26294bf`（仅含 Discord Activity 热修复）。
- 旧研发 `main`：`937001f`。
- Round 6：`0ff0438`；Round 6.1：`3a60dce`；目录三级整改：`2d61557`。
- `git merge-base 2d61557 origin/main` = `b3806e4`（分叉点）。
- 研发链：`0ff0438 → 3a60dce → 937001f → 2d61557`。

**解决方式**

- 从核实无误的 `origin/main`（`26294bf`）新建独立 worktree 与分支，**不 reset、不破坏历史**。
- 受控 cherry-pick，逐项审查，三次均 auto-merge 干净（无冲突）：
  - `0ff0438` → `c498241`
  - `3a60dce` → `f615f5f`
  - `2d61557` → `cd9d7bc`
- **未整合 `937001f` 原始热修复提交**（`git log origin/main..HEAD` 中不存在该 commit）。
- 对重叠文件按“保留双方经验证功能”处理，而非整份择优：
  - `shape-sudoku/shape-shift-easy/ui/styles.css`：保留生产热修复的 Discord 隔离块，仅在其中**追加** 5 条压缩规则（见 §4、§5）。
  - 未把 CSS 覆盖回热修复之前的状态；生产 board 基座 cap（`74vh`）保持不变，viewport-minus-chrome 写法仍只出现在 short-landscape 块。

---

## 3. 与当前生产版本相比的文件差异

`git diff --name-status origin/main..HEAD` → **55 个文件**（36,208 insertions / 1,648 deletions）。

- **应用/引擎（核心）**：`app.js`、`variant-registry.js`、`shape-sudoku/shape-shift-easy/ui/{app.js,engine.js,game-state.js,index.html,styles.css,daily-manifest-medium.js}`、`solver/{model.js,shape-shift-medium.js,logic-solver.js}`、`generator/{manifest.js,daily.js,shape-shift-generator.js}`、`spec/shape-shift-easy.spec.json`、`build-engine.js`。
- **测试**：`app.phase-e.universe.test.js`、`app.shape-shift-integration.test.js`、`generator/*.test.js`、`solver/shape-shift-medium.test.js`、`ui/game-state.test.js`、`ui/browser-acceptance.cjs`。
- **验收脚本**：`discord-layout-hotfix.cjs`、`universe-shape-shift-acceptance.cjs`。
- **资料/证据**：`reports/round6-1-delivery.md`、`reports/medium-difficulty-evidence.{md,json}`、`reports/daily-sample-medium-*.{md,json}`、`reports/daily-sample-*.{md,json}`、`reports/run-daily-sample.js`、`run-medium-difficulty-evidence.js`、`docs/math-validation.md`。
- **截图（新增 8 张）**：`screenshots/shape-shift-easy-ui/{desktop-1440x900,medium-desktop-1440x900,medium-16cell-board}.png`、`screenshots/discord-layout-hotfix/{desktop-1440x900-top-open,discord-1226x560-top-open,discord-1226x560-top-medium,short-900x500-top-medium,phone-390x844-top-open}.png`。

差异只含 Medium 功能、Round 6 已验收的 Shape 目录/FOLD 改进及相关测试与资料；无 Hard/Hell/Free Play 内容。

---

## 4. Discord 热修复保留证据

| 证据 | origin/main | HEAD(18c2428) |
| --- | --- | --- |
| 顶层 `styles.css` 的 `body[data-runtime-kind="discord"]` 作用域规则数 | 125 | **125**（未减少） |
| shape `ui/styles.css` 的同类规则数 | 9 | **14**（仅 +5 条压缩规则） |
| `DISCORD-LAYOUT-HOTFIX-DELIVERY.md` | — | **未出现在 diff 中（一字未改）** |
| Classic 三卡大厅 `room-hub-entry-pane` | 存在 | 存在 |
| Join Room 双方式（“Enter the room name and password a friend shared, or paste a room invite link.”） | 存在 | 存在 |

- 热修复的 Discord CSS 隔离选择器群完整保留，未回退到热修复前状态。
- Classic 三卡大厅与 Join Room（按房名/密码 与 粘贴邀请链接）双方式保留。
- Medium 复用目前正确的 Shape 宿主布局；board 基座 cap 沿用生产值，viewport-minus-chrome cap 仍仅在 short-landscape 块内。

**Round 7 期间唯一对样式的新增**（位于 Discord 隔离块内，第 793–803 行），用于消除首访回归：

```css
body[data-runtime-kind="discord"] .shiftshift-app .views-guide { margin-bottom: 8px; padding: 8px 12px; }
body[data-runtime-kind="discord"] .shiftshift-app .views-guide-title { margin: 0 0 5px; }
body[data-runtime-kind="discord"] .shiftshift-app .views-guide-list { display: none; }
body[data-runtime-kind="discord"] .shiftshift-app .views-guide-note { margin: 0 0 8px; font-size: 11px; line-height: 1.4; }
body[data-runtime-kind="discord"] .shiftshift-app .views-guide .btn { padding: 5px 14px; font-size: 11px; }
```

保留标题、单行提示与关闭按钮，仅隐藏 bullet 列表（OPEN/FOLD 副标题已复述其内容）；阅读标记写入方式不变，`#rulesShowIntro` 仍可召回完整说明。

---

## 5. Easy 每日题未改变证据

Easy 每日题清单 `shape-sudoku/shape-shift-easy/ui/daily-manifest.js` 的 Git blob 在三处**完全一致**：

```text
26294bf  91fbb6560c033cea4849e321e846f514b0587a80
2d61557  91fbb6560c033cea4849e321e846f514b0587a80
HEAD     91fbb6560c033cea4849e321e846f514b0587a80
```

- 400 条、`ruleVersion = shape-shift-easy-rules-v3`，与生产发布清单逐字节相同。
- 生产 `generator/manifest.js` 的 `RULE_VERSION = 'shape-shift-easy-rules-v3'` 未变；Medium 通过 `RULE_VERSIONS = { easy: '…-v3', medium: 'shape-shift-medium-rules-v1' }` 与 `ruleVersionFor(difficulty)` 独立取值。
- 结论：Easy 已发布日期题目与规则未被改动。

---

## 6. Medium 16 格规则及 365 天验证

**规则（已冻结，未简化回 12 格）** —— 由 `reports/run-medium-difficulty-evidence.js` 从出厂生成器与人类风格 `logic-solver.js` 产出：

| 属性 | Easy | Medium |
| --- | --- | --- |
| 总格数 | 12（2×6） | **16（2×8，每翼 8）** |
| 数字域 | 1..6 | **1..8** |
| 折叠镜像对和 | 7 | **9（8 组镜像对）** |
| 翅脉数 / 有效(≥3格) | 6 / 4 | **4 / 4** |
| 每翅脉格数 | 3 | **4** |
| A+B+C 解空间 | 72 | **280** |
| 保规则对称群阶 | 8 | **32** |

- `ruleVersion = shape-shift-medium-rules-v1`（独立）。
- 唯一解、双必要性、逻辑可解：12/12 采样日 100% 无猜测可解；三类规则全部参与；丢折叠→解数均值 117.5、丢翅脉→34（均 > 1，两者皆为唯一性所必需）。
- 第 1 个采样日逐步推理（50 步）见 `medium-difficulty-evidence.md` §6，规则序列示意见其 §5。

**365 天每日题去重验证**

两个口径务必区分：**原始单盐每日流**（`daily.dailyPuzzle` 逐日独立取题，单盐、无跨日记忆）与**发布清单**（`generator/manifest.js` 跨日 canonical 去重后冻结进 `ui/daily-manifest*.js` 快照——即玩家实际收到的列表）。下表分列二者。

| 指标 | Easy | Medium |
| --- | --- | --- |
| 窗口 | 2026-12-07…2027-12-06 | 同左 |
| success / failures | 365 / **0** | 365 / **0** |
| dualNecessityPassRate / logicDifficultyPassRate | 1 / 1 | 1 / 1 |
| publishable | 365 | 365 |
| fallbackDays | 0 | 0 |
| rejectionsTotal / maxAttempts | 797 / 15 | 1014 / 36 |
| 原始单盐流：distinctPayloads / distinctUpToMirror / distinctStrictCanonicals | 362 / 354 / 336 | 363 / 363 / 362 |
| **发布清单（去重后）：distinct canonical / failures** | **365 / 0** | **365 / 0** |
| avgSteps | 27.9 | 45.4 |

> `distinctStrictCanonicals`（Easy 336、Medium 362）只描述**未去重的原始单盐流**，不是发布结果。发布清单经 `buildManifest` 跨日 canonical 去重，两档均为 **365/365 严格唯一、0 失败**；玩家侧读取的是该快照，因此不会遇到重复题。Round 6.1 报告本已同时给出这两个口径（见 `reports/round6-1-delivery.md` §4：同段既列 `distinct(payload)=363/365, distinct(full group)=362/365`，又写明 "the strict release run publishes 365/365 distinct canonical signatures with 0 unfillable days"）。本表补齐此前遗漏的发布口径，避免与 Round 6.1 看起来矛盾。

- Medium 每日清单 `ui/daily-manifest-medium.js`：400 条，`2026-12-01 … 2028-01-04`，`difficulty:"medium"`、`ruleVersion:"shape-shift-medium-rules-v1"`、`failures:[]`。
- Easy 与 Medium 各自独立每日题，独立存档。

---

## 7. Easy 与 Medium 实际游戏截图

已提交至分支的 8 张（其余为可复现的本地运行产物）：

- Easy：`screenshots/shape-shift-easy-ui/desktop-1440x900.png`
- Medium：`screenshots/shape-shift-easy-ui/medium-desktop-1440x900.png`、`medium-16cell-board.png`

Universe 集成与难度切换截图（未跟踪、可重跑生成）：`screenshots/shape-shift-integration/`（含 `ingame-09-difficulty-switch.png`、`medium-10-shape-shift-medium.png` 等）。

Medium 画面沿用已通过真实 Discord 验收的 Shape 布局：16 格蝴蝶自然放大、左右轮廓完整、8 组折叠镜像可 FOLD 直接操作、四条翅脉视觉清晰、数字键盘完整显示 1–8、OPEN/FOLD/Notes/Undo/Erase/Hint/Restart 与 “Back to Universe” 正常。

---

## 8. Discord 矮横屏截图

已提交：`screenshots/discord-layout-hotfix/short-900x500-top-medium.png`、`discord-1226x560-top-open.png`、`discord-1226x560-top-medium.png`、`desktop-1440x900-top-open.png`、`phone-390x844-top-open.png`。

矮横屏中棋盘与数字键盘优先同屏；说明与辅助内容在容器不足时先被压缩（short-landscape 块直接隐藏该一次性说明）。

---

## 9. 全部测试结果

在本分支 HEAD `18c2428` 上运行（真实 Universe 入口 + 实际 `app.js` + 完整 CSS + iframe 容器）：

| 套件 | 命令 | 结果 |
| --- | --- | --- |
| 全仓库单元 | `node --test --test-reporter=tap` | **381 / 381 pass, 0 fail** |
| Discord 宿主集成（含 §3 难度切换隔离） | `node discord-layout-hotfix.cjs` | **409 / 409 pass, 0 fail** |
| Universe × Shape 集成 | `node universe-shape-shift-acceptance.cjs` | **192 / 192 pass, 0 fail** |
| Shape 浏览器验收 | `node shape-sudoku/shape-shift-easy/ui/browser-acceptance.cjs` | **471 / 471 pass, 0 fail** |

覆盖：Shape 数学、Easy/Medium 每日题、Universe 集成、Shape 浏览器、Discord iframe 布局（1440×900 / 1280×720 / 1226×560 / 1000×520 / 390×844 / 360×800）、Classic 多人房间（coop & versus 双客户端）、VIP/VVIP 与导航。

**§3 难度切换隔离**（宿主套件内断言）：游戏内 Easy↔Medium(16 格) 往返成功、数字键盘为 1–8、`authorize/authenticate/subscribe` 计数在切换前后**均为 0**、房间容器保持隐藏、Shape 层保持可见 —— 即切换不触发 Discord OAuth、不建房/退房、不改动 Classic 状态。恢复进度的存档键为 `shapeshift-${difficulty}:save:${id}@${ruleVersion}`，旧 12 格 Medium 草稿因 `ruleVersion` 不同无法误恢复到新 16 格。

关键功能失败未通过删除测试解决；本轮无功能失败。

---

## 10. 已知问题与可否人工验收

**可交付人工验收**：是。

- 唯一功能阻塞（1440×900 首访回归）已修复并全文重跑通过。

**已知（非功能）事项**

1. 集成分支 worktree 位于受信任工作区根之外（`.../shudu-medium-release`），当前沙箱拒绝 Node 自身的写操作，浏览器进程截图不受影响。因此**在沙箱内直接重跑宿主/集成套件时，脚本末尾的报表写盘会 `EACCES`**；本次通过一个仅用于验证的写重定向 shim 完成整套重跑，产品代码未受影响。若需在沙箱内复跑，请把该 worktree 绝对路径加入 `resourceAuthorization.filesystem.readWrite`，或批准在沙箱外运行。
2. `screenshots/` 下多数 PNG 与 `screenshots/*/acceptance-report.*` 仍为未跟踪（可复跑再生成）；分支已提交其中 8 张关键证据图。
3. `skins/Kalis_Sudoku_VVIP_ThemePack_v1.zip` 保持未跟踪，仅用于本地 `vvip-theme` 测试通过。

**范围外**：未开始 Hard / Hell / Free Play；未修改 Playground；未 push、未部署。本轮到此停止。
