# Kali's Sudoku — Round 7.2 Shape Shift Game Feel · 交付报告

- 项目：`/Users/mkh/Documents/trae_projects/discord-game1/shudu-medium-release`
- 分支：`feature/shape-shift-medium-release`
- 起点提交：`ad1e5c9`（`fix(shape): verify the shipped Medium daily snapshot and label the dedup calibers`）
- 功能提交：`4ae37c0`（代码 + 验收 + 证据截图）
- 范围：只改 Shape Shift **Easy / Medium 玩家体验**（每日提醒、音效、完成特效、操作微反馈）。
- 约束遵守：**未 push、未部署**；未触碰棋盘几何、数学规则、判题 / Hint / Undo / Notes 逻辑；未开发 Hard/Hell；未接入 Free Play；Classic Lobby / Room Hub / Co-op / Versus / VIP/VVIP 均未改动。

---

## 1. 修改文件清单

| 文件 | 变更 | 内容 |
| --- | --- | --- |
| `shape-sudoku/shape-shift-easy/ui/app.js` | `+560` | 音效系统（`createSound`）、常驻每日提醒与 Sound 按钮模板、完成弹窗（`#completeModal`）、Butterfly Awakening & Flight 完成动画（`playCompletionFlight` / `buildFlightLayer` / `awakenBoard` / `runParticles` / `stopFlight`）、一次性完成守卫（`maybeFinish` / `completionAnnounced`）、按状态迁移派发的音效（`announceAction` / `pairSatisfied` / `act`）、OPEN/FOLD 切换音效、切难度 / Escape / 页面隐藏时的清理（`switchDifficulty` / `onHidePersist` / `destroy`）、`window.__shapeShift` 暴露 `sound` / `completeModalVisible` / `flightActive`。 |
| `shape-sudoku/shape-shift-easy/ui/styles.css` | `+204` | `.daily-reminder`、`.shift-sound-button(.muted)`、`.shift-complete-*` 弹窗卡片与入场动画、`.shift-flight-*` 飞行层 / 汇光 / 粒子 / SVG 翅膀、`.board.is-awakening` 翅脉点亮与最后一格高亮、选中 / 配对的柔和微反馈，并扩展 `@media (prefers-reduced-motion: reduce)`。 |
| `shape-sudoku/shape-shift-easy/ui/browser-acceptance.cjs` | `+201` | 新增 4 个验收 suite（`game-feel/sound`、`game-feel/completion`、`game-feel/responsive`、`game-feel/reduced-motion`），`CONTROLS` 增加 `#soundBtn`，新增 `solveBoard` / `readCard` / `mountedFlight` / `dayHistory` 辅助。 |
| `shape-sudoku/shape-shift-easy/reports/browser-acceptance.json` / `.md` | 重新生成 | 结果 **498/498 passed**。 |
| `screenshots/shape-shift-easy-ui/discord-1226x560-flight.png` | 新增 | Discord 1226×560 飞行中截图。 |
| `screenshots/shape-shift-easy-ui/discord-1226x560-complete.png` | 新增 | Discord 1226×560 完成弹窗截图。 |
| `screenshots/shape-shift-easy-ui/phone-390x844-complete.png` | 新增 | 手机 390×844 完成弹窗截图。 |
| `screenshots/shape-shift-easy-ui/desktop-1440x900.png` / `medium-16cell-board.png` / `medium-desktop-1440x900.png` | 重新生成 | 既有已跟踪截图随本轮验收刷新。 |

> 未改动：`ui/engine.js`、`solver/*`、`generator/*`、`ui/daily-manifest*.js`、`ui/game-state.js`，以及 Classic / 大厅 / Multiplayer / Playground 的任何文件。

---

## 2. 完成弹窗（截图）

- Discord 1226×560：`screenshots/shape-shift-easy-ui/discord-1226x560-complete.png`
- 手机 390×844：`screenshots/shape-shift-easy-ui/phone-390x844-complete.png`

弹窗为居中卡片（`width: min(460px, 100%)`，`max-height: 92vh; overflow:auto`），**只陈述四件事**，不做技术信息面板：

| 行 | 文案（验收实测） |
| --- | --- |
| 标题 | `Butterfly Complete!` |
| 难度 / 用时 | `Easy`（或 `Medium`）· `Time 00:00` |
| 完成语 | `You solved today's challenge!` |
| 每日更新 | `A new puzzle arrives every day.` |
| 下次刷新 | `Next challenge at 00:00 Japan Time.` |
| 返回 | `Back to Shape Sudoku` |

> 实测 JSON（`game-feel/completion`）：`{"visible":true,"difficulty":"Easy","time":"Time 00:00","solved":"You solved today's challenge!","next":"A new puzzle arrives every day.","eta":"Next challenge at 00:00 Japan Time.","back":"Back to Shape Sudoku"}`。

---

## 3. 成功动画（Butterfly Awakening & Flight · 截图）

- Discord 1226×560 飞行中：`screenshots/shape-shift-easy-ui/discord-1226x560-flight.png`

四阶段 Web Animations API 单时间线，总时长 **≈2.9s**（`FLIGHT = { awaken:620, unfold:560, flight:1180, dissolve:520 }` → `FLIGHT_TOTAL = 2880ms`）：

1. **Awakening** — 最后一格短暂成功高亮（`.cell.flight-last`），棋盘翅脉依次点亮（`i * 70ms` 延迟），柔和光线向中央汇聚（`.shift-flight-converge`）。
2. **Unfolding** — 中央形成与刚完成棋盘同形同色的完整蝴蝶（SVG 分层翅膀 + 身体），翅膀开始扇动。
3. **Flight** — 蝴蝶脱离棋盘，通过透视（`perspective:1000px` + `translate3d(...z)`）、缩放、轻微 `rotateY/rotateZ` 与**非直线**曲线（先上扬外出再回落内收）向玩家飞来；翅膀全程扇动，伴随 ≤18 粒柔和光粒。
4. **Dissolve** — 蝴蝶优雅转身放光消散，随即平滑过渡到完成弹窗。

要点：**翅膀真实扇动**，用 `transform-box: fill-box` + 左右 `transform-origin` 绕体轴做 `scaleX` 扇动（左 440ms、右 470ms 错相位），不是整图晃动；最大 `scale` 收敛到 1.9 以免放大出界；`prefers-reduced-motion` 时退化为 650ms 单向柔和光晕并直接显示成绩卡。测试实机在 Easy 与 Medium 上各通关一次均可完整播放。

---

## 4. 音效种类及实现方式

- 实现：**Web Audio API**（`AudioContext` + `OscillatorNode` + `GainNode`），纯合成，无外部音频文件，**零新增依赖、无版权素材**。
- 结构：闭包 `createSound(store)`，`master` 增益 0.5 → `destination`；`voice(freq, dur, {type, gain, at, glide})` 生成振荡器与指数包络；`unlock()` 在用户手势内 resume；`stopAll()` 停止所有在响的振荡器并挂起上下文。

| 种类 | 触发 | 合成（实测） |
| --- | --- | --- |
| 数字输入 `digit` | 有效数字落格（非配对、非冲突）与 Notes 标记 | 523.25Hz 正弦 85ms，柔和 |
| OPEN/FOLD `fold` | 视图真正切换时（点当前视图不发声） | 392Hz 三角波 160ms 上滑至 587.33Hz，轻展开/折叠感 |
| 有效镜像配对 `pair` | 落格后该格与镜像满足 `a + b === FOLD_SUM` | 659.25Hz + 987.77Hz（+55ms）双音，明亮短暂 |
| 错误提示 `error` | 落格后落入当前冲突集合 | 155.56Hz→130.81Hz 下滑 200ms，柔和低音 |
| 游戏完成 `win` | 真实首次完成 | C5→E5→G5→C6 四音短琶音（0 / 110 / 220 / 360ms），有层次 |

约束落实：

- **单次操作单次音效**：同一 `kind` 有 45ms 下限（`win` 除外），长按不叠加；`act()` 用 `lastAction` **对象身份变化**判定“本操作是否真的改变了状态”，无效操作（拒绝的线索格、越界数字、Notes 切换）不发声。
- **不误报成功**：`announceAction` 先判冲突 → `error`，再判 `pairSatisfied` → `pair`，否则 `digit`，三者互斥；`finishedNow` 为真时由 `celebrate()` 独占 `win`，避免双响。
- **判定与音效解耦**：`pair` 只依据模型 `mirrorOf` + `FOLD_SUM`，不改变判题；不会把“局部关系”误判为整局完成——整局完成仍由引擎 `game.completed` 决定。
- **手势限制**：`unlock()` 一律在点击手势内创建/resume 上下文；音频不可用时静默降级。
- **Sound On/Off**：`#soundBtn` 文案 + `aria-pressed` + `.muted` 可见切换。
- **本地记忆**：写入 `localStorage['shapeshift:sound']`（**player-wide，非 per-level**），刷新、切难度均保留；开启瞬间解锁并回一声 `digit`。
- **失焦/退出静音**：`visibilitychange` 与卸载时 `sound.stopAll()`；`destroy()` 关闭音频上下文。
- **静音仍有完整视觉**：`sound.play` 在 `enabled=false` 时直接返回，动画不受影响。

---

## 5. 每日提醒展示效果

- 常驻提示位于难度切换栏内（`.difficulty-bar`）：`Daily Challenge · New puzzle every day`，带渐变小圆点；不占棋盘空间，窄屏（`max-width:999px`）与矮横屏单独收紧内边距/字号。
- 已完成状态：当天再次进入同难度时，顶部横幅改为 `Completed Today`，副行 `Next puzzle <Mon D> at 00:00 Japan Time.`（如 `Next puzzle Dec 17 at 00:00 Japan Time.`）；仅查看已完成棋盘，**不重新生成当天题目、不重复记成绩、不重复播放胜利动画**。未完成题目保留当前进度。
- 日期以既有 Asia/Tokyo 每日日期机制为准（`dateKey` / `nextDailyLabel` 用 `Date.UTC` 次日推算），不依赖改本地时钟。

---

## 6. Easy / Medium 完成测试

| 测试项 | 结果 |
| --- | --- |
| 单元测试 `node --test` | ✅ **384 / 384 通过** |
| 浏览器验收（WebKit，6 viewport） | ✅ **498 / 498 通过** |
| Easy 实机通关并播放动画 → 成绩卡 | ✅ `game-feel/completion` |
| Medium 实机通关，卡片写 `Medium` | ✅ `{"difficulty":"Medium"}` |
| Medium 独立记录一天 | ✅ `2026-12-16\|medium` |
| 完成事件只触发一次（当天只记一次） | ✅ `2026-12-16\|easy` |
| 刷新已完成日：不重播动画、不重记成绩 | ✅ `{"modal":false,"flying":false,"banner":true,"bannerTitle":"Completed Today"}` |
| 已完成态显示 `Completed Today` + 下次刷新 | ✅ `Completed Today / Next puzzle Dec 17 at 00:00 Japan Time.` |
| 一行未完成时飞行退场、卡片到达才出现 | ✅ `{"active":false,"layer":false}` |
| Sound On 起始、Off 记忆、刷新保留、跨难度保留 | ✅ `game-feel/sound` 6/6 |
| reduced-motion 直接出卡且无残留飞行层 | ✅ `{"active":false,"layer":false}` |

---

## 7. 浏览器与 Discord 布局测试结果

- 引擎：WebKit；viewport：`1440×900`、`1280×720`、`1226×560`、`1000×520`、`390×844`、`360×800`。

| 场景 | 结果 |
| --- | --- |
| Discord 1226×560：无横向溢出、内容可达 | ✅ `fits=true scrolledTo=0` |
| Discord 1226×560：全部控件（含 `#soundBtn`）可点击 | ✅ |
| Discord 1226×560：完成弹窗不裁切、不遮挡操作 | ✅ `discord-1226x560-complete.png` |
| 手机 390×844：卡片不横向溢出、返回按钮不被裁 | ✅ `{"w":342,"h":329,"vw":390,"vh":844,"backBottom":577,"overflowX":false}` |
| 桌面 1440×900 / 1280×720 / 1000×520：布局与既有验收不变 | ✅ |
| 数字输入与棋盘无裁切（各尺寸） | ✅ |
| 飞行层挂载于 `.board-wrap`（`overflow:hidden`），不溢出到侧栏/面板 | ✅ |
| reduced-motion：过渡与动画被抑制 | ✅ `transition-duration≈0s` |

---

## 8. 本地 commit

- 功能提交 `4ae37c0`（11 files changed, 1185 insertions(+), 31 deletions(-)）；本报告随其后的本地提交入库。
- 相对 `origin/main`：本轮起点 `ad1e5c9`（ahead 6）之上新增本地提交。
- **未 push、未部署。**

完成，停止。
