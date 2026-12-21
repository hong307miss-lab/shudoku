# Shape Echo — 六区域玩法数学模型与验证结果

生成时间: 2026-12-21T22:25:48.822Z

## 1. 六瓣雪花几何与六个区域

| 难度 | 每瓣数字格 | 总格数 | 旋转对称 | 同层辅助线不误连 | 区域数 | 每区格数 | 区域归属次数 | 共用格 | 未覆盖格 |
|---|---:|---:|:--:|:--:|---:|---|---:|---:|---:|
| beginner | 2 | 12 | ✓ | ✓ | 2 | 6/6 | 12 | 0 | 0 |
| easy | 3 | 18 | ✓ | ✓ | 3 | 6/6/6 | 18 | 0 | 0 |
| medium | 4 | 24 | ✓ | ✓ | 6 | 6/6/6/6/6/6 | 36 | 12 | 0 |
| hard | 5 | 30 | ✓ | ✓ | 6 | 6/6/6/6/6/6 | 36 | 12 | 6 |
| hell | 6 | 36 | ✓ | ✓ | 6 | 6/6/6/6/6/6 | 36 | 6 | 6 |

> 六瓣由同一份花瓣定义旋转 0°/60°/…/300° 得到，slot ID 在六瓣中一致；辅助线只连接同一 slot 的六格。
> 区域建立在稳定的 cell ID（`P<petal>S<slot>`）之上，不依赖屏幕手绘坐标。区域归属次数 = 六个区域各自六格之和，Medium 为 36 次归属 / 24 个实际格子。

## 2. 规则 A/B/C/D

- **规则 A（对应位置不重复）**：相同 slot ID 的六格恰为 1–6。
- **规则 B（同瓣不重复）**：同一瓣所有可填格数字互不相同。
- **规则 C（直径不重复）**：三条主枝直径的 spine 格数字互不相同。
- **规则 D（六区域）**：六个重叠雪花区域，每区恰好六格，填 1–6 各一次；共用格同时受其所属全部区域约束。
- 旧 Same / Reverse Echo 数学限制已删除，不再参与求解或通关判定。

### Medium 六个区域的 cell ID

```
  R1 (6 格): P0S0, P0S1, P0S2, P0S3, P5S3, P1S2   [共用: P0S2, P0S3, P5S3, P1S2]
  R2 (6 格): P1S0, P1S1, P1S2, P1S3, P0S3, P2S2   [共用: P1S2, P1S3, P0S3, P2S2]
  R3 (6 格): P2S0, P2S1, P2S2, P2S3, P1S3, P3S2   [共用: P2S2, P2S3, P1S3, P3S2]
  R4 (6 格): P3S0, P3S1, P3S2, P3S3, P2S3, P4S2   [共用: P3S2, P3S3, P2S3, P4S2]
  R5 (6 格): P4S0, P4S1, P4S2, P4S3, P3S3, P5S2   [共用: P4S2, P4S3, P3S3, P5S2]
  R6 (6 格): P5S0, P5S1, P5S2, P5S3, P4S3, P0S2   [共用: P5S2, P5S3, P4S3, P0S2]
```

### Medium 每格所属区域

| cell | 所属区域 |
|---|---|
| P0S0 | R1 |
| P0S1 | R1 |
| P0S2 | R1 + R6 |
| P0S3 | R1 + R2 |
| P1S0 | R2 |
| P1S1 | R2 |
| P1S2 | R1 + R2 |
| P1S3 | R2 + R3 |
| P2S0 | R3 |
| P2S1 | R3 |
| P2S2 | R2 + R3 |
| P2S3 | R3 + R4 |
| P3S0 | R4 |
| P3S1 | R4 |
| P3S2 | R3 + R4 |
| P3S3 | R4 + R5 |
| P4S0 | R5 |
| P4S1 | R5 |
| P4S2 | R4 + R5 |
| P4S3 | R5 + R6 |
| P5S0 | R6 |
| P5S1 | R6 |
| P5S2 | R5 + R6 |
| P5S3 | R1 + R6 |

## 3. 区域必要性 + 冗余检测（逐题）

判定方式：对每道题**去掉全部区域（Rule D）重数解**，必须 ≥2（证明六区域是承重的、不是 A/B/C 的重复表达）。

| 难度 | 题数 | 无 D 解数(均/最大) | 区域必要性 |
|---|---:|---:|:--:|
| Beginner | 10 | 2 / 2 | ✓ |
| Easy | 10 | 2 / 2 | ✓ |
| Medium | 10 | 2 / 2 | ✓ |
| Hard | 20 | 2 / 2 | ✓ |
| Hell | 20 | 2 / 2 | ✓ |

## 4. 分层逻辑求解器与实际难度

分层求解器：**基础层**（单格唯一、A/B/C/D 的裸露单数与隐藏单数）与**高级层**（裸露/隐藏子集、锁定候选、候选反证）。Hard/Hell 必须让基础层停滞、必须真正用到高级层，低档必须基础层可解。

| 难度 | 要求层次 | 基础层可解 | 需高级层 | 平均高级步 | 平均反证数 | 平均推理步 | 每格推理密度 |
|---|---|---:|---:|---:|---:|---:|---:|
| Beginner | basic | 10/10 | 0/10 | 0 | 0 | 24 | 2 |
| Easy | basic | 10/10 | 0/10 | 0 | 0 | 64.1 | 3.56 |
| Medium | basic | 10/10 | 0/10 | 0 | 0 | 103.1 | 4.3 |
| Hard | advanced | 0/20 | 20/20 | 24.2 | 3.3 | 134.4 | 4.48 |
| Hell | advanced | 0/20 | 20/20 | 48.25 | 40.65 | 162.85 | 4.52 |

## 5. 规则参与度（每档用到各规则的题目数）

| 难度 | A | B | C | D |
|---|---:|---:|---:|---:|
| Beginner | 10/10 | 5/10 | 8/10 | 10/10 |
| Easy | 10/10 | 10/10 | 10/10 | 10/10 |
| Medium | 10/10 | 10/10 | 10/10 | 10/10 |
| Hard | 20/20 | 20/20 | 20/20 | 20/20 |
| Hell | 20/20 | 20/20 | 18/20 | 20/20 |

## 6. 验收标准

| 标准 | Beginner | Easy | Medium | Hard | Hell |
|---|---|---|---|---|---|
| 1 有且仅有一个解 | ✓ | ✓ | ✓ | ✓ | ✓ |
| 2 每区恰好六格 | ✓ | ✓ | ✓ | ✓ | ✓ |
| 3 六区域非 A/B/C 重复表达 | ✓ | ✓ | ✓ | ✓ | ✓ |
| 4 可由逻辑推理完成 | ✓ | ✓ | ✓ | ✓ | ✓ |
| 5 推理自洽(推理板=合法终盘) | ✓ | ✓ | ✓ | ✓ | ✓ |
| 6 规则 D 确实参与解题 | ✓ | ✓ | ✓ | ✓ | ✓ |
| 7 层次诚实(低档基础可解/高档需高级层) | ✓ | ✓ | ✓ | ✓ | ✓ |
| 8 难度来自组合推理 | ✓ | ✓ | ✓ | ✓ | ✓ |
| 9 难度阶梯不回退 | ✓ | ✓ | ✓ | ✓ | ✓ |

## 7. 可逐步解释的高级推理链

来源：hell 档 seed=1392；该反证链长 60 步，其中区域（Rule D）联动 23 次。

```
假设 P0S1 = 4
  [single] P0S1  — P0S1 is down to a single candidate 4
  [A] P2S1 排除 {4}  — P0S1=4 is already used in its slot
  [A] P4S1 排除 {4}  — P0S1=4 is already used in its slot
  [B] P0S4 排除 {4}  — P0S1=4 is already used in its petal
  [B] P0S0 排除 {3}  — P0S4=3 is already used in its petal
  [B] P0S3 排除 {3}  — P0S4=3 is already used in its petal
  [B] P2S0 排除 {3,5,6}  — 4 fits this cell only in its petal
  [C] P3S0 排除 {4}  — P0S1=4 is already used in its diameter
  [D] P1S3 排除 {2}  — P0S3=2 is already used in its region
  [D] P1S3 排除 {3}  — P0S4=3 is already used in its region
  [D] P1S1 排除 {6}  — P1S3=6 is already used in its region
  [D] P1S5 排除 {6}  — P1S3=6 is already used in its region
  [D] P2S3 排除 {6}  — P1S3=6 is already used in its region
  [D] P3S3 排除 {3,5,6}  — 4 fits this cell only in its region
  [D] P4S3 排除 {4}  — P3S3=4 is already used in its region
  [D] P3S2 排除 {2,3,5}  — 6 fits this cell only in its region
  [D] P4S4 排除 {1,3,5}  — 4 fits this cell only in its region
  [D] P5S1 排除 {2}  — P0S3=2 is already used in its region
  [D] P5S2 排除 {2}  — P0S3=2 is already used in its region
  [D] P5S3 排除 {2}  — P0S3=2 is already used in its region
  [single] P0S0  — P0S0 is down to a single candidate 6
  [single] P0S3  — P0S3 is down to a single candidate 2
  [single] P0S4  — P0S4 is down to a single candidate 3
  [single] P1S3  — P1S3 is down to a single candidate 6
  [single] P2S0  — P2S0 is down to a single candidate 4
  [single] P3S2  — P3S2 is down to a single candidate 6
  [single] P3S3  — P3S3 is down to a single candidate 4
  [single] P4S4  — P4S4 is down to a single candidate 4
  [A] P1S0 排除 {6}  — P0S0=6 is already used in its slot
  [A] P2S2 排除 {6}  — P3S2=6 is already used in its slot
  [A] P4S2 排除 {6}  — P3S2=6 is already used in its slot
  [A] P4S2 排除 {3,5}  — 2 fits this cell only in its slot
  [A] P4S3 排除 {2}  — P0S3=2 is already used in its slot
  [A] P1S4 排除 {3}  — P0S4=3 is already used in its slot
  [A] P3S4 排除 {3}  — P0S4=3 is already used in its slot
  [A] P1S4 排除 {5}  — P3S4=5 is already used in its slot
  [B] P1S0 排除 {1}  — P1S4=1 is already used in its petal
  [B] P3S0 排除 {5}  — P3S4=5 is already used in its petal
  [B] P3S1 排除 {5}  — P3S4=5 is already used in its petal
  [B] P4S0 排除 {2}  — P4S2=2 is already used in its petal
  [B] P4S1 排除 {2}  — P4S2=2 is already used in its petal
  [B] P4S5 排除 {2}  — P4S2=2 is already used in its petal
  [B] P4S0 排除 {3,5}  — 1 fits this cell only in its petal
  [B] P5S0 排除 {3}  — 2 fits this cell only in its petal
  [D] P2S3 排除 {1}  — P1S4=1 is already used in its region
  [D] P2S1 排除 {3,5,6}  — 1 fits this cell only in its region
  [D] P2S5 排除 {3}  — 6 fits this cell only in its region
  [D] P4S3 排除 {5}  — P3S4=5 is already used in its region
  [D] P3S1 排除 {3}  — P4S3=3 is already used in its region
  [D] P4S1 排除 {3}  — P4S3=3 is already used in its region
  [D] P4S5 排除 {3}  — P4S3=3 is already used in its region
  [D] P5S3 排除 {3}  — P4S3=3 is already used in its region
  [D] P4S1 排除 {6}  — P4S5=6 is already used in its region
  [D] P5S3 排除 {5}  — 1 fits this cell only in its region
  [D] P5S1 排除 {1}  — P5S3=1 is already used in its region
  [single] P1S4  — P1S4 is down to a single candidate 1
  [single] P2S1  — P2S1 is down to a single candidate 1
  [single] P2S5  — P2S5 is down to a single candidate 6
  [single] P3S1  — P3S1 is down to a single candidate 2
  [single] P3S4  — P3S4 is down to a single candidate 5
⇒ 该假设导致候选集为空（矛盾），故 P0S1 ≠ 4
```

## 8. 每档完整填数示例

### Beginner (12 格, 2 区, 共用格 0)

```
    S0 S1
P0   2  6
P1   5  1
P2   3  4
P3   4  5
P4   6  3
P5   1  2
```

六个区域及其 cell ID（`[共用]` 标出同时属于多个区域的格子）：
```
  R1 (6 格): P0S0, P0S1, P1S0, P1S1, P2S0, P2S1
  R2 (6 格): P3S0, P3S1, P4S0, P4S1, P5S0, P5S1
```

### Easy (18 格, 3 区, 共用格 0)

```
    S0 S1 S2
P0   4  5  2
P1   1  3  6
P2   2  4  5
P3   3  6  1
P4   5  2  4
P5   6  1  3
```

六个区域及其 cell ID（`[共用]` 标出同时属于多个区域的格子）：
```
  R1 (6 格): P0S0, P0S1, P0S2, P1S0, P1S1, P1S2
  R2 (6 格): P2S0, P2S1, P2S2, P3S0, P3S1, P3S2
  R3 (6 格): P4S0, P4S1, P4S2, P5S0, P5S1, P5S2
```

### Medium (24 格, 6 区, 共用格 12)

```
    S0 S1 S2 S3
P0   3  4  5  1
P1   6  3  2  5
P2   2  6  4  3
P3   5  2  1  4
P4   1  5  6  2
P5   4  1  3  6
```

六个区域及其 cell ID（`[共用]` 标出同时属于多个区域的格子）：
```
  R1 (6 格): P0S0, P0S1, P0S2, P0S3, P5S3, P1S2   [共用: P0S2, P0S3, P5S3, P1S2]
  R2 (6 格): P1S0, P1S1, P1S2, P1S3, P0S3, P2S2   [共用: P1S2, P1S3, P0S3, P2S2]
  R3 (6 格): P2S0, P2S1, P2S2, P2S3, P1S3, P3S2   [共用: P2S2, P2S3, P1S3, P3S2]
  R4 (6 格): P3S0, P3S1, P3S2, P3S3, P2S3, P4S2   [共用: P3S2, P3S3, P2S3, P4S2]
  R5 (6 格): P4S0, P4S1, P4S2, P4S3, P3S3, P5S2   [共用: P4S2, P4S3, P3S3, P5S2]
  R6 (6 格): P5S0, P5S1, P5S2, P5S3, P4S3, P0S2   [共用: P5S2, P5S3, P4S3, P0S2]
```

### Hard (30 格, 6 区, 共用格 12)

```
    S0 S1 S2 S3 S4
P0   3  2  5  6  4
P1   2  5  3  1  6
P2   6  3  4  2  1
P3   1  4  6  5  2
P4   4  6  1  3  5
P5   5  1  2  4  3
```

六个区域及其 cell ID（`[共用]` 标出同时属于多个区域的格子）：
```
  R1 (6 格): P0S1, P0S2, P0S3, P0S4, P1S3, P5S4   [共用: P0S3, P0S4, P1S3, P5S4]
  R2 (6 格): P1S1, P1S2, P1S3, P1S4, P2S3, P0S4   [共用: P1S3, P1S4, P2S3, P0S4]
  R3 (6 格): P2S1, P2S2, P2S3, P2S4, P3S3, P1S4   [共用: P2S3, P2S4, P3S3, P1S4]
  R4 (6 格): P3S1, P3S2, P3S3, P3S4, P4S3, P2S4   [共用: P3S3, P3S4, P4S3, P2S4]
  R5 (6 格): P4S1, P4S2, P4S3, P4S4, P5S3, P3S4   [共用: P4S3, P4S4, P5S3, P3S4]
  R6 (6 格): P5S1, P5S2, P5S3, P5S4, P0S3, P4S4   [共用: P5S3, P5S4, P0S3, P4S4]
```

### Hell (36 格, 6 区, 共用格 6)

```
    S0 S1 S2 S3 S4 S5
P0   3  2  5  6  1  4
P1   4  6  1  3  2  5
P2   2  1  3  4  5  6
P3   5  4  6  2  3  1
P4   1  3  4  5  6  2
P5   6  5  2  1  4  3
```

六个区域及其 cell ID（`[共用]` 标出同时属于多个区域的格子）：
```
  R1 (6 格): P0S1, P0S2, P0S3, P0S4, P0S5, P1S3   [共用: P0S3, P1S3]
  R2 (6 格): P1S1, P1S2, P1S3, P1S4, P1S5, P2S3   [共用: P1S3, P2S3]
  R3 (6 格): P2S1, P2S2, P2S3, P2S4, P2S5, P3S3   [共用: P2S3, P3S3]
  R4 (6 格): P3S1, P3S2, P3S3, P3S4, P3S5, P4S3   [共用: P3S3, P4S3]
  R5 (6 格): P4S1, P4S2, P4S3, P4S4, P4S5, P5S3   [共用: P4S3, P5S3]
  R6 (6 格): P5S1, P5S2, P5S3, P5S4, P5S5, P0S3   [共用: P5S3, P0S3]
```

## 9. 五档难度对比

| 难度 | 格数 | 区域 | 共用格 | 层次 | 平均线索 | 每格推理密度 | 推理特征 |
|---|---:|---:|---:|---|---:|---:|---|
| Beginner | 12 | 2x6 | 0 | basic | 8 | 2 | A/B/C 基础教学 + 两个六格区域（无重叠） |
| Easy | 18 | 3x6 | 0 | basic | 7 | 3.56 | A/B/C + 三个六格区域（无重叠） |
| Medium | 24 | 6x6 | 12 | basic | 6 | 4.3 | 六个重叠区域，基础层可解 |
| Hard | 30 | 6x6 | 12 | advanced | 6.05 | 4.48 | 六个重叠区域（30 格），基础层停滞，需高级层 |
| Hell | 36 | 6x6 | 6 | advanced | 7.7 | 4.52 | 六个重叠区域（36 格），高级层步数最多 |

每格推理密度随难度单调不减：Beginner=2 ≤ Easy=3.56 ≤ Medium=4.3 ≤ Hard=4.48 ≤ Hell=4.52。
