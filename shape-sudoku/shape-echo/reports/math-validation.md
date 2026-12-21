# Shape Echo — 数学模型与验证结果 (Round 2)

生成时间: 2026-12-21T08:16:21.749Z

## 1. 六瓣雪花几何

| 难度 | 每瓣数字格 | 总格数 | 旋转对称 | 同层辅助线不误连 | 分枝 |
|---|---:|---:|:--:|:--:|---|
| beginner | 2 | 12 | ✓ | ✓ | spine |
| easy | 3 | 18 | ✓ | ✓ | spine |
| medium | 4 | 24 | ✓ | ✓ | spine, left, right |
| hard | 5 | 30 | ✓ | ✓ | spine, left, right |
| hell | 6 | 36 | ✓ | ✓ | spine, left, right, leftOuter, rightOuter |

> 六瓣由同一份花瓣定义旋转 0°/60°/…/300° 得到，slot ID 在六瓣中一致；辅助线只连接同一 slot 的六格。

## 2. 基础规则与 Echo 规则

- **规则 A（对应位置不重复）**：相同 slot ID 的六格恰为 1–6。
- **规则 B（同瓣不重复）**：同一瓣所有可填格数字互不相同。
- **Echo（同向/反向）**：两条分枝的数字升降签名相同（同向）或相反（反向）。禁止差值 1、等和桥、能量回路等算术扩展。
- Hell 的 36 格由 A+B 等价于 6×6 拉丁结构（花瓣=行，slot=列）。

## 3. Echo 必要性 + 冗余检测（逐题）

判定方式：对每道题**去掉全部 Echo 重数解**（必须 ≥2，证明 Echo 不是 A/B 的重复表达）；再**逐条去掉每个 Echo 关系重数解**（必须不再唯一，证明每条箭头都是承重的、没有被多余箭头拖累）。

| 难度 | 题数 | 保留关系总数 | 冗余关系数 | 无 Echo 解数(均/最大) | Echo 必要性 | 无冗余箭头 |
|---|---:|---:|---:|---:|:--:|:--:|
| Beginner | 10 | 0 | 0 | 1 / 1 | N/A | ✓ |
| Easy | 10 | 18 | 0 | 2 / 2 | ✓ | ✓ |
| Medium | 10 | 27 | 0 | 2 / 2 | ✓ | ✓ |
| Hard | 20 | 77 | 0 | 2 / 2 | ✓ | ✓ |
| Hell | 20 | 92 | 0 | 2 / 2 | ✓ | ✓ |

## 4. 分层逻辑求解器与实际难度

分层求解器：**基础层**（单格唯一、A/B 对应排除、单关系 Echo 精确弧一致）与**高级层**（跨分枝 Echo 联动 + 候选反证失败文字量传播）。Hard/Hell 必须让基础层停滞、必须出现候选反证，低档必须基础层可解。

| 难度 | 要求层次 | 基础层可解 | 需高级层 | 平均反证数 | 平均推理步 | 每格推理密度 | 平均跨分枝 Echo 步 |
|---|---|---:|---:|---:|---:|---:|---:|
| Beginner | basic | 10/10 | 0/10 | 0 | 18 | 1.5 | 0 |
| Easy | basic | 10/10 | 0/10 | 0 | 54.5 | 3.03 | 1.7 |
| Medium | basic | 10/10 | 0/10 | 0 | 82.1 | 3.42 | 3.8 |
| Hard | advanced | 0/20 | 20/20 | 22.25 | 128.45 | 4.28 | 4.4 |
| Hell | advanced | 0/20 | 20/20 | 19.65 | 158.75 | 4.41 | 3.3 |

## 5. 结构信号阶梯（共享节点链 / 跨瓣跨度）

| 难度 | 平均 Echo 数 | 平均反向数 | 最长共享节点链 | 跨瓣跨度 |
|---|---:|---:|---:|---:|
| Beginner | 0 | 0 | 0 | 0 |
| Easy | 1.8 | 0 | 1.4 | 2.4 |
| Medium | 2.7 | 0 | 2.5 | 3.1 |
| Hard | 3.85 | 1.5 | 3.7 | 4.2 |
| Hell | 4.6 | 2.35 | 4.5 | 4.85 |

最长链非递减：✓；跨瓣跨度非递减：✓；每格推理密度非递减：✓。

## 6. 验收标准

| 标准 | Beginner | Easy | Medium | Hard | Hell |
|---|---|---|---|---|---|
| 1 有且仅有一个解 | ✓ | ✓ | ✓ | ✓ | ✓ |
| 2 Echo 非 A/B 重复表达 | N/A | ✓ | ✓ | ✓ | ✓ |
| 2b 无冗余箭头 | ✓ | ✓ | ✓ | ✓ | ✓ |
| 3 可由逻辑推理完成 | ✓ | ✓ | ✓ | ✓ | ✓ |
| 3b 推理自洽(推理板=合法解) | ✓ | ✓ | ✓ | ✓ | ✓ |
| 4 Echo 确实参与解题 | N/A | ✓ | ✓ | ✓ | ✓ |
| 4b 层次诚实(低档基础可解/高档必须反证) | ✓ | ✓ | ✓ | ✓ | ✓ |
| 5 难度来自组合推理 | ✓ | ✓ | ✓ | ✓ | ✓ |
| 6 高档不因约束反变简单 | ✓ | ✓ | ✓ | ✓ | ✓ |

## 7. 可逐步解释的跨分枝推理链

来源：hard 档 seed=1309；该反证链长 29 步，其中跨分枝 Echo 联动 21 次（确实穿过多组 Echo）。

```
假设 P0S1 = 1
  [single] P0S1  — P0S1 is down to a single candidate 1
  [A] P1S1 排除 {1}  — P0S1=1 is already used in its slot
  [A] P3S1 排除 {1}  — P0S1=1 is already used in its slot
  [A] P4S1 排除 {1}  — P0S1=1 is already used in its slot
  [A] P5S1 排除 {1}  — P0S1=1 is already used in its slot
  [B] P0S0 排除 {1}  — P0S1=1 is already used in its petal
  [B] P0S3 排除 {1}  — P0S1=1 is already used in its petal
  [B] P0S4 排除 {1}  — P0S1=1 is already used in its petal
  [E] P1S0 排除 {6}  — echo E1 (reverse) has no completion with this value  (跨分枝联动: 关系 E2,E3,E4)
  [E] P1S1 排除 {2}  — echo E1 (reverse) has no completion with this value  (跨分枝联动: 关系 E2,E3,E4)
  [E] P1S2 排除 {6}  — echo E1 (reverse) has no completion with this value  (跨分枝联动: 关系 E2,E3,E4)
  [E] P3S2 排除 {6}  — echo E2 (same) has no completion with this value  (跨分枝联动: 关系 E1,E3)
  [E] P3S3 排除 {1,2}  — echo E2 (same) has no completion with this value  (跨分枝联动: 关系 E1,E3)
  [E] P3S1 排除 {4,6}  — echo E3 (same) has no completion with this value  (跨分枝联动: 关系 E1,E2)
  [E] P3S2 排除 {2}  — echo E3 (same) has no completion with this value  (跨分枝联动: 关系 E1,E2)
  [E] P4S1 排除 {6}  — echo E4 (same) has no completion with this value  (跨分枝联动: 关系 E1)
  [E] P4S2 排除 {2}  — echo E4 (same) has no completion with this value  (跨分枝联动: 关系 E1)
  [E] P1S1 排除 {6}  — echo E2 (same) has no completion with this value  (跨分枝联动: 关系 E1,E3)
  [E] P1S2 排除 {2}  — echo E2 (same) has no completion with this value  (跨分枝联动: 关系 E1,E3)
  [E] P1S0 排除 {4}  — echo E1 (reverse) has no completion with this value  (跨分枝联动: 关系 E2,E3,E4)
  [E] P1S1 排除 {3}  — echo E1 (reverse) has no completion with this value  (跨分枝联动: 关系 E2,E3,E4)
  [E] P1S2 排除 {4}  — echo E1 (reverse) has no completion with this value  (跨分枝联动: 关系 E2,E3,E4)
  [E] P1S1 排除 {4}  — echo E2 (same) has no completion with this value  (跨分枝联动: 关系 E1,E3)
  [E] P3S1 排除 {2,3}  — echo E2 (same) has no completion with this value  (跨分枝联动: 关系 E1,E3)
  [E] P1S2 排除 {3}  — echo E2 (same) has no completion with this value  (跨分枝联动: 关系 E1,E3)
  [E] P3S2 排除 {3,4}  — echo E2 (same) has no completion with this value  (跨分枝联动: 关系 E1,E3)
  [E] P1S3 排除 {5}  — echo E2 (same) has no completion with this value  (跨分枝联动: 关系 E1,E3)
  [E] P3S3 排除 {4,6}  — echo E2 (same) has no completion with this value  (跨分枝联动: 关系 E1,E3)
  [E] P3S0 排除 {1,2,4,6}  — echo E3 (same) has no completion with this value  (跨分枝联动: 关系 E1,E2)
⇒ 该假设导致候选集为空（矛盾），故 P0S1 ≠ 1
```

## 8. 每档完整填数示例

### Beginner (12 格)

```
    S0 S1
P0   2  6
P1   4  2
P2   6  1
P3   3  4
P4   5  3
P5   1  5
```

Echo 关系（答案上的具体数字，∥=同向 ⇄=反向）：
```
  (本档没有 Echo 关系)
```

### Easy (18 格)

```
    S0 S1 S2
P0   2  4  1
P1   6  3  4
P2   4  2  5
P3   3  6  2
P4   5  1  3
P5   1  5  6
```

Echo 关系（答案上的具体数字，∥=同向 ⇄=反向）：
```
  E1 same    P0S0,P0S1,P0S2 [2→4→1] ↑↓  ∥  P3S0,P3S1,P3S2 [3→6→2] ↑↓
  E2 same    P1S0,P1S1,P1S2 [6→3→4] ↓↑  ∥  P4S0,P4S1,P4S2 [5→1→3] ↓↑
```

### Medium (24 格)

```
    S0 S1 S2 S3
P0   4  6  3  5
P1   3  4  5  6
P2   5  1  2  3
P3   2  5  1  4
P4   6  2  4  1
P5   1  3  6  2
```

Echo 关系（答案上的具体数字，∥=同向 ⇄=反向）：
```
  E1 same    P3S1,P3S2 [5→1] ↓  ∥  P4S1,P4S3 [2→1] ↓
  E2 same    P3S1,P3S2 [5→1] ↓  ∥  P5S1,P5S3 [3→2] ↓
  E3 same    P3S0,P3S1 [2→5] ↑  ∥  P5S0,P5S1 [1→3] ↑
```

### Hard (30 格)

```
    S0 S1 S2 S3 S4
P0   3  4  5  6  1
P1   4  5  1  2  3
P2   2  1  6  5  4
P3   1  2  4  3  6
P4   5  6  3  4  2
P5   6  3  2  1  5
```

Echo 关系（答案上的具体数字，∥=同向 ⇄=反向）：
```
  E1 reverse P0S1,P0S2,P0S3 [4→5→6] ↑↑  ⇄  P4S1,P4S2,P4S4 [6→3→2] ↓↓
  E2 reverse P0S1,P0S2,P0S4 [4→5→1] ↑↓  ⇄  P2S0,P2S1,P2S2 [2→1→6] ↓↑
  E3 same    P3S1,P3S2,P3S3 [2→4→3] ↑↓  ∥  P4S0,P4S1,P4S2 [5→6→3] ↑↓
  E4 same    P5S1,P5S2,P5S3 [3→2→1] ↓↓  ∥  P4S1,P4S2,P4S4 [6→3→2] ↓↓
```

### Hell (36 格)

```
    S0 S1 S2 S3 S4 S5
P0   4  1  3  6  2  5
P1   5  4  2  3  6  1
P2   2  5  6  4  1  3
P3   6  3  4  1  5  2
P4   3  2  1  5  4  6
P5   1  6  5  2  3  4
```

Echo 关系（答案上的具体数字，∥=同向 ⇄=反向）：
```
  E1 reverse P5S1,P5S2 [6→5] ↓  ⇄  P4S1,P4S3 [2→5] ↑
  E2 reverse P4S1,P4S2 [2→1] ↓  ⇄  P4S1,P4S3 [2→5] ↑
  E3 same    P2S0,P2S1 [2→5] ↑  ∥  P5S0,P5S1 [1→6] ↑
  E4 same    P3S1,P3S4 [3→5] ↑  ∥  P4S1,P4S4 [2→4] ↑
```

## 9. 五档难度对比

| 难度 | 格数 | Echo 关系 | 层次 | 平均线索 | 每格推理密度 | 推理特征 |
|---|---:|---|---|---:|---:|---|
| Beginner | 12 | 0 | basic | 9 | 1.5 | A/B 基础教学，无 Echo |
| Easy | 18 | 1.8 | basic | 8.6 | 3.03 | 少量简单同向 Echo |
| Medium | 24 | 2.7 | basic | 9.8 | 3.42 | 多组共享节点的同向 Echo |
| Hard | 30 | 3.85 | advanced | 8.1 | 4.28 | 同向+反向 Echo，共享节点，基础层停滞需候选反证 |
| Hell | 36 | 4.6 | advanced | 8.6 | 4.41 | 多层分枝、跨瓣连续 Echo，深度反证链 |

每格推理密度随难度单调不减：Beginner=1.5 ≤ Easy=3.03 ≤ Medium=3.42 ≤ Hard=4.28 ≤ Hell=4.41。
最长共享节点链随难度单调不减：Beginner=0 ≤ Easy=1.4 ≤ Medium=2.5 ≤ Hard=3.7 ≤ Hell=4.5。
