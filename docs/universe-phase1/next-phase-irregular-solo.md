# 下一阶段开发计划 — Irregular Regions（Solo）

本文件是 Phase 1 交付的**下一阶段开发计划**。目标：把 Shape Sudoku 的第一个玩法 `irregular-regions` 从 `planned` 推进到 `available`，且**只做 Solo 模式**。本阶段（Phase 1）不实现任何内容，本文件只定义计划与门禁。

---

## 0. 范围

- **做**：`shape / irregular-regions`，仅 `single`（Solo）模式。
- **不做**：Ranked / Co-op / Versus 的 Irregular 支持（须在 Solo 稳定后单独评估）；其余 Shape 玩法（butterfly/snowflake/diamond/star/maze/honeycomb）；Dimension 系列。

## 1. 玩法定义

- 仍是 9×9 网格与 1–9 值域，但**宫不再是 3×3 正方形**，而是 9 个**连通的 jigsaw 区域**，每区域恰好 9 格。
- 行、列、宫三重全不同约束保持不变。
- 该玩法复用现有 9×9 值域与行列约束，只替换「宫分组」的定义——这是它能作为第一个 Shape 玩法落地的原因。

## 2. 按四层契约分解（对应 `variant-core-spec.md`）

| 层 | 本玩法需要产出 |
| --- | --- |
| Topology | 逻辑格 = 9×9；坐标 = `(row, col)`；分组 = 9 行 + 9 列 + 9 个 jigsaw 区域（显式声明，不靠坐标推断） |
| Constraint | 值域 = 1–9；对行/列/宫分别施加 all-different；提供部分填写违规判定与完整填写合法性判定 |
| Presentation | 在既有 9×9 渲染基础上，把 jigsaw 区域边界画成可见边界（保持现有三栏布局不被破坏） |
| Interaction | 复用现有选格/输入/擦除/笔记/撤销路径，只把「宫高亮」改为 jigsaw 区域高亮 |

> 关键：**不改动现有 Classic 的运行时**。Irregular 走自己的拓扑/约束实例，Classic 的 9×9 实现保持原样。

## 3. 阶段划分

### 阶段 A — 规则与生成（数学）
1. 用四层契约写出 Irregular 拓扑（jigsaw 分组生成）与约束定义。
2. 实现 jigsaw 区域生成（随机连通、每区 9 格、9 区无缝覆盖）。
3. 实现**独立求解器**（校验用）。
4. 生成器：从完整解出发挖空，配合独立求解器保证**唯一解**。

**出口条件**：批量生成的题面通过唯一解校验；生成器与求解器相互独立。

### 阶段 B — 表现与交互
5. 在既有棋盘渲染上叠加 jigsaw 边界（新 CSS 作用域隔离，**不破坏 Classic 三栏布局**）。
6. 复用现有单人格子交互；宫高亮改为 jigsaw 区域。
7. Solo 存档使用独立命名空间（见 `phase1-delivery-report.md` 第 8 节命名空间设计）。

**出口条件**：Solo 完整可玩；输入/擦除/笔记/撤销正确；刷新可恢复；不影响 Classic 存档。

### 阶段 C — 难度与验收
8. 难度指标（推理步数/技巧层级），据此产出 easy/medium/hard。
9. 浏览器 + 移动端（360/390px）+ Discord 横向容器实测，无横向溢出、可清晰操作。

**出口条件**：桌面、手机、Discord 容器三处截图与人工走查通过。

## 4. 上线门禁（对应 `variant-core-spec.md` 第 3 节）

Irregular Solo 只有**全部**满足以下条件，才允许把注册表中该玩法从 `planned` 改为 `available`、并把 `availableModes` 从 `[]` 改为 `["single"]`：

- [ ] 数学规则定义完整
- [ ] 有效题生成器（可重复产出）
- [ ] 独立解答验证器
- [ ] 唯一解检查通过
- [ ] 难度分析（量化）
- [ ] 操作完整性测试通过
- [ ] 多模式兼容评估完成（本阶段结论应为「仅 Solo 达标」）
- [ ] 浏览器与移动端验证通过

## 5. 与现有系统的接线点（未来实施时）

- 注册表：`variant-registry.js` 中 `irregular-regions` 的 `ruleVersion` 由 `0.0.0-draft` 升为正式版本，`implementationStatus` → `available`，`availableModes` → `["single"]`。
- 大厅：`renderUniverseCardsGrid()` 目前只对 `classic` 直接展开模式；Shape 系列当前走目录。上线后需让 `irregular-regions` 的详情页“进入”按钮根据 `availableModes` 启用（当前恒为 disabled）。
- 入口：`handleUniverseHomeClick` 的 `choose-mode` 目前只由 Classic 卡片触发；需新增一条从玩法详情进入 Solo 的路径，且仍调用既有 `applyGameModeSelection`。

> 这些接线点**在本阶段一律不实施**，仅登记为下一阶段的改动面。
