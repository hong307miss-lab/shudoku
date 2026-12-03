# Kali's Sudoku Universe — 产品结构与导航规则（Phase 1）

本文件是 Phase 1 的**产品结构及导航规则文档**。它描述三系列大厅的产品结构、统一导航状态模型，以及新首页相对旧 Classic 入口所必须保持的行为契约。所有条目都以本仓库当前代码为准，不含尚未实现的设想。

---

## 1. 产品结构

首页（Universe Lobby）只显示**三个系列**：

| 系列 id | 名称 | 定位 | 当前实装 |
| --- | --- | --- | --- |
| `classic` | Classic Sudoku | 传统 9×9 网格 | 1 个玩法 `classic-9x9`，四模式全部可用 |
| `shape` | Shape Sudoku | 二维不规则区域（形状变体） | 0 个可玩，全部为目录条目 |
| `dimension` | Dimension Sudoku | 空间 / 多层逻辑 | 0 个可玩；`voxel` 为第一研究重点（research），其余 planned |

### 1.1 层级

```
系列 (series)
  └─ 玩法 (variant)
       └─ 模式 (mode)
```

- **Classic**：系列卡片直接展开该系列唯一玩法的**四个模式**（Solo / Ranked / Co-op / Versus）。因为该玩法已实装且四模式均已上线，中间不插目录层。
- **Shape / Dimension**：系列卡片展开**玩法目录**（catalogue），每个条目可以查看说明，但不能进入对局。

### 1.2 Classic 四个模式（沿用现有实现）

| 模式 id | 玩家可见名 | 运行时 `state.gameMode` | 说明 |
| --- | --- | --- | --- |
| `single` | Solo | `single` | 现有单人模式 |
| `ranked` | Ranked | `ranked` | 现有计时排行榜模式 |
| `coop` | Co-op | `coop` | 现有协作房间 |
| `versus` | Versus | `versus` | 现有对抗房间 |

模式 id 与 `app.js` 既有运行时 id **完全一致**，大厅只是把同一个值交给既有的模式选择入口，未引入第二套模式词汇。

### 1.3 预留玩法（Shape / Dimension）

- Shape：`irregular-regions`、`butterfly`、`snowflake`、`diamond`、`star`、`maze`、`honeycomb`（7 个）。
- Dimension：`voxel`（research）、`projection`、`hollow`、`cube`、`hyper`、`quantum`。

以上玩法的唯一数据源是 `variant-registry.js`。它们全部 `implementationStatus !== "available"`、`availableModes: []`，因此**不可进入对局**。

---

## 2. 统一导航状态

产品规范要求整理一组导航概念。本项目**不新建第二套权威状态**，而是把这组概念逐一映射到既有结构或映射到**非权威**的大厅局部状态：

| 规范概念 | 本项目落点 | 权威性 |
| --- | --- | --- |
| `currentView` | 官方权威视图仍是既有页面/覆盖层：`#universe-home`（大厅覆盖层）、`#mode-select-modal`（旧弹窗，现为兜底）、棋盘、`switchPageView()` 的 `lobby`/`vip`/`vvip` 三视图 | 权威 |
| `selectedSeries` | `universeNav.seriesId` | 非权威（UI 导航） |
| `selectedVariant` | `universeNav.variantId` | 非权威（UI 导航） |
| `selectedMode` | **就是 `state.gameMode`**，未复制 | 权威 |
| `currentRound` | **就是 `state.sessions`**（既有对局存储），未复制 | 权威 |
| `visualTheme` | `state.vipTheme` + `VIP_THEME_STORAGE_KEY` | 权威 |
| `multiplayerSession` | 既有房间域（`state.roomId` / `ROOM_CONTEXT_KEY` / `ROOM_JOINED_AT_KEY` 等） | 权威 |
| `pendingAction` | `ROOM_ACTION_INTENT_KEY`（授权前记录的进房意图，含 TTL） | 权威 |
| `activitySession` | `ACTIVITY_SESSION_STORAGE_KEY`（一次 Discord Activity 启动的浏览上下文标记） | 权威 |

**关键约束**：`universeNav` 刻意放在 `state` **之外**，且只保存 `view` / `seriesId` / `variantId` 三个字段。它从不写入 `state.gameMode`，也从不写入 `state.sessions`。因此大厅的导航不可能与游戏模式、对局存储互相竞争。

`universeNav.view` 只取三个值：

- `series`：三系列根视图；
- `cards`：某系列的玩法目录（Classic 下即四模式卡片）；
- `variant`：某个目录条目的说明详情。

---

## 3. 导航行为契约

以下为大厅在既有产品路径上必须保持的行为。每条都对应本仓库可验证的实现。

1. **新 Activity 启动 → 新大厅。**
   无续场、无 pending 房间动作时，`startApp()` 走 `shouldPromptModeSelectionOnLaunch()` 分支，调用 `openUniverseHome()` 打开大厅（而非旧的强制模式选择弹窗）。同时清空存储的模式，使下次启动也以大厅为起点。

2. **Classic Solo → Home → Ranked 不串局。**
   在 Solo 棋盘上打开 Home，再选 Ranked，最终走 `applyGameModeSelection("ranked")`；它与旧弹窗的模式按钮走**同一个入口**，因此权威模式切换、排行榜流程、房间状态重置与旧行为完全一致。

3. **游戏中进 Theme Rooms 再返回，回到原模式。**
   主题房间（VIP/VVIP）走既有 `switchPageView()` 与主题入口，不经过大厅的模式选择入口，因此不会改动 `state.gameMode`。

4. **图鉴往返不改 Classic 对局。**
   打开 Shape/Dimension 目录、进出玩法详情（`open-variant` / `back`），只在 `universeNav` 内改 `view`/`seriesId`/`variantId`，从不触达 `state.gameMode` 或 `state.sessions`。图鉴详情页的进入按钮恒为 `disabled`。

5. **多人退出按服务端确认释放座位。**
   既有 Exit 语义未改：`handleExitToModeSelectClick()` / `resetRoomStateForModeSelection()` 仍按服务端确认释放座位；大厅只是把「退出后落点」从旧弹窗换成大厅（`openUniverseHome()`），房间释放逻辑不变。

6. **切主题不离房。**
   主题切换走 `handleThemeClick()`，不调用 `openModeSelectModal(`，也不调用大厅入口，房间上下文（`ROOM_CONTEXT_KEY`）不受影响。

7. **授权后 `pendingAction` 不被首页初始化覆盖。**
   进房意图保存在 `ROOM_ACTION_INTENT_KEY`（带 TTL），且 `startApp()` 在判定续场时把 `hasPendingRoomAction` 计入 `resumableMode`，因此授权回跳后不会被首页初始化覆盖。

8. **刷新 / 旧链接可合法恢复，且不无限重定向。**
   显式房间参数、跨页 room context、`?view=` 深链、`isVvipRoomsDeepLink()` 等路径仍在 `startApp()` 的原有分支中优先处理；大厅只在「无续场」分支出现。

9. **首页卡片切换不整页重载。**
   三系列、玩法目录、玩法详情、模式选择全部通过 `#universe-home` 上的**事件委托**（`handleUniverseHomeClick`）就地完成，不触发任何页面导航，因此在 Discord Activity 内可保持同一文档与 SDK 上下文。

10. **未实装模式不触发旧 Classic 模式。**
    目录条目的进入按钮 `disabled`，`handleUniverseHomeClick` 中只有 `choose-mode` 会调用 `applyGameModeSelection`，而该动作只由 Classic 四个已实装模式卡片产生（`availableModes`）。

11. **Home / Back / Exit 语义一致。**
    - Home 芯片：任意时刻打开大厅（覆盖层），层叠在棋盘之上；棋盘已在进行时额外提供 “Back to board”。
    - Back：目录/详情内逐级上移（`variant → cards → series`），根视图不显示 Back。
    - Exit：既有 Exit 语义与服务端座位释放保持不变，落点改为大厅。

---

## 4. 旧入口的兼容位置

- 旧模式弹窗 `#mode-select-modal` **不再作为首页强制入口**，但保留为内部兜底：当文档无法渲染大厅（缺少 `#universe-home` 或注册表未加载）时，`openUniverseHome()` 调用 `openModeSelectModal()`，避免玩家被困在无法前进的棋面上。
- 三份入口文档（`index.html` / `lobby-b.html` / `player-b.html`）都带 Home 芯片与 `#universe-home`，脚本清单与元素 id 集合保持既有测试要求的一致性。
- 深链、主题入口、Discord 授权回跳路径均未被大厅改动。
