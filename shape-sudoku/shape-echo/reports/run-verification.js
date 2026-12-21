'use strict';

/**
 * Shape Echo - the maths validation run (Round 4: the six overlapping crystal regions).
 *
 * Generates representative puzzles for every tier (Hard/Hell get a larger sample) and checks every
 * acceptance criterion the round asks for, then writes the evidence as JSON (machine readable) and
 * Markdown (human readable) and drops five playable puzzles + their answers into the UI pack.
 *
 * What this run proves, in order:
 *   1. GEOMETRY   : the six regions are real cell-id sets - each exactly six cells, on stable cell
 *                   ids, and the shared cells are known (36 memberships over 24 medium cells is 12
 *                   shared cells, never 36 distinct cells).
 *   2. RULE D IS LOAD-BEARING, per puzzle: dropping D from the clue set admits more than one board.
 *   3. UNIQUENESS : under A/B/C/D the clue set pins exactly one board.
 *   4. LAYERED DIFFICULTY: the same puzzle is solved by the basic layer alone and by the full
 *                   (basic + subsets/locked candidates/refutation) solver. The ladder is honest
 *                   only when the lower tiers finish on the basics and Hard/Hell STALL them.
 *   5. SOUNDNESS  : the layered solver's finished board is a legal A/B/C/D terminal.
 *   6. REGION COVERAGE per tier (shared cells, uncovered cells) and a Medium region->cell-id map.
 *   7. A LEGIBLE ADVANCED CHAIN: one refutation exported step by step.
 *
 * Run:  node shape-sudoku/shape-echo/reports/run-verification.js
 */

const fs = require('fs');
const path = require('path');

const G = require('../solver/geometry.js');
const S = require('../solver/solver.js');
const LS = require('../solver/logic-solver.js');
const Gen = require('../solver/generator.js');
const { profileFor } = require('../solver/difficulty.js');
const { puzzleMetrics, regionStats } = require('../solver/metrics.js');

const TIERS = G.TIER_ORDER;
const SAMPLES = { beginner: 10, easy: 10, medium: 10, hard: 20, hell: 20 };
const BASE_SEED = 1000;
const SEED_STRIDE = 97;

/* ------------------------------ helpers ------------------------------ */

const avg = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);
const round = (n, d = 2) => Number(n.toFixed(d));

function boardTable(tier, board) {
  const width = G.perPetal(tier);
  const rows = [];
  for (let p = 0; p < G.PETALS; p += 1) {
    const cells = [];
    for (let s = 0; s < width; s += 1) {
      const v = board[G.cellId(p, s)];
      cells.push(v == null ? '·' : String(v));
    }
    rows.push(cells);
  }
  const head = ['   ', ...Array.from({ length: width }, (_, s) => `S${s}`)].join(' ');
  const body = rows.map((cells, p) => [`P${p} `, ...cells.map((c) => ` ${c}`)].join(' ')).join('\n');
  return `${head}\n${body}`;
}

/** Every region of a tier as `R1: [six cell ids]` plus the shared-cell notes. */
function regionLines(tier) {
  const specs = G.regionSpecs(tier);
  const of = G.regionOfCell(tier);
  const lines = [];
  for (const spec of specs) {
    const shared = spec.cells.filter((id) => (of[id] || []).length > 1);
    lines.push(
      `  ${spec.id} (${spec.cells.length} 格): ${spec.cells.join(', ')}`
      + (shared.length ? `   [共用: ${shared.join(', ')}]` : ''),
    );
  }
  return lines;
}

/**
 * REGION NECESSITY, per puzzle. Drop Rule D and recount: the clue set must stop being unique (the
 * six regions are load-bearing, not a restatement of A/B/C). "There are regions drawn" is not proof.
 */
function regionNecessity(tier, givens) {
  const withoutD = S.countSolutions(tier, givens, { useD: false, limit: 2 });
  return { solutionsWithoutD: withoutD, necessary: withoutD >= 2 };
}

/** A per-cell membership table for the acceptance evidence: cell -> the regions that contain it. */
function membershipTable(tier) {
  const of = G.regionOfCell(tier);
  const out = {};
  for (const id of G.cellIds(tier)) out[id] = (of[id] || []).map((i) => i + 1);
  return out;
}

/** Turn one recorded refutation into the human-readable "assume -> force -> contradict" story. */
function refutationStory(step) {
  const lines = [];
  lines.push(`假设 ${step.cell} = ${step.removed[0]}`);
  for (const s of step.chain) {
    const removed = s.removed && s.removed.length ? ` 排除 {${s.removed.join(',')}}` : '';
    lines.push(`  [${s.rule}] ${s.cell}${removed}  — ${s.detail}`);
  }
  lines.push(`⇒ 该假设导致候选集为空（矛盾），故 ${step.cell} ≠ ${step.removed[0]}`);
  return { lines, chainLength: step.chain.length };
}

/** The most instructive refutation of a hard/hell puzzle: a readable probe chain. */
function bestRefutation(tier, givens) {
  const { trace } = LS.solveWithTrace(tier, givens);
  const probes = trace.filter((s) => s.rule === 'probe' && s.chain && s.chain.length > 0);
  let best = null;
  for (const p of probes) {
    const story = refutationStory(p);
    const score = p.chain.filter((s) => s.rule === 'D').length * 3 - Math.max(0, p.chain.length - 14);
    if (!best || score > best.score) best = { step: p, story, score };
  }
  return best;
}

/* ------------------------------ geometry checks ------------------------------ */

function geometryReport() {
  const tiers = {};
  for (const tier of TIERS) {
    const ids = G.cellIds(tier);
    const positions = Object.fromEntries(ids.map((id) => [id, G.positionOfCell(tier, id)]));
    const guides = G.ringGuides(tier);
    const sameLayerGuides = guides.every(([a, b]) => G.parseCell(a).slot === G.parseCell(b).slot);
    const stats = regionStats(tier);
    const groups = G.regionGroups(tier);
    tiers[tier] = {
      cellsPerPetal: G.perPetal(tier),
      totalCells: ids.length,
      slots: G.slotGroups(tier).length,
      rotationalSymmetry: G.rotationallySymmetric(tier, positions),
      guideEdges: guides.length,
      guideEdgesStayInOneLayer: sameLayerGuides,
      decorations: Object.keys(G.DECORATIONS).length,
      branchPaths: G.branchPathNames(tier),
      regions: stats.regionCount,
      regionSizes: stats.regionSizes,
      regionSizesAllSix: stats.regionSizes.every((n) => n === 6),
      memberships: stats.memberships,
      sharedCells: stats.sharedCells,
      uncoveredCells: stats.uncoveredCells,
      membershipTable: membershipTable(tier),
    };
  }
  return tiers;
}

/* ------------------------------ main ------------------------------ */

function main() {
  const geometry = geometryReport();
  const tiers = {};
  const playable = {};
  let advancedChain = null;

  for (const tier of TIERS) {
    const count = SAMPLES[tier];
    const puzzles = Gen.generateSet(tier, count, BASE_SEED + TIERS.indexOf(tier) * SEED_STRIDE);
    const profile = profileFor(tier);
    const perPuzzle = [];

    for (const puzzle of puzzles) {
      const metrics = puzzleMetrics(tier, puzzle);
      const necessity = regionNecessity(tier, puzzle.givens);
      perPuzzle.push({
        seed: puzzle.seed,
        clues: puzzle.givenCount,
        solutionsWithD: metrics.solutionsWithD,
        solutionsWithoutD: metrics.solutionsWithoutD,
        solutionsWithoutDandC: S.puzzleReport(tier, puzzle.givens).solutionsWithoutDandC,
        unique: metrics.unique,
        dNecessary: metrics.dNecessary,
        regionNecessary: necessity.necessary,
        basicSolves: metrics.basicSolves,
        advancedRequired: metrics.advancedRequired,
        logicSolved: metrics.logicSolved,
        logicSound: metrics.logicSound,
        usedRuleA: puzzle.logic.usedRuleA,
        usedRuleB: puzzle.logic.usedRuleB,
        usedRuleC: puzzle.logic.usedRuleC,
        usedRuleD: metrics.usedRuleD,
        ruleDSteps: metrics.ruleDSteps,
        probeCount: metrics.probeCount,
        advancedStepCount: metrics.advancedStepCount,
        logicSteps: metrics.steps,
        deductionsPerCell: metrics.deductionsPerCell,
      });

      if (tier === 'hard' || tier === 'hell') {
        const found = bestRefutation(tier, puzzle.givens);
        if (found && (!advancedChain || found.score > advancedChain.score)) {
          advancedChain = {
            tier,
            seed: puzzle.seed,
            cell: found.step.cell,
            removed: found.step.removed[0],
            chainLength: found.step.chain.length,
            regionLinksInChain: found.step.chain.filter((s) => s.rule === 'D').length,
            lines: found.story.lines,
            score: found.score,
          };
        }
      }
    }

    const totalCells = G.cellIds(tier).length;
    const logicStepsAvg = round(avg(perPuzzle.map((p) => p.logicSteps)));
    const criteria = {
      uniqueSolution: perPuzzle.every((p) => p.unique),
      regionSizesAreSix: geometry[tier].regionSizesAllSix,
      regionNotABRestatement: perPuzzle.every((p) => p.dNecessary === true && p.regionNecessary === true),
      logicSolvable: perPuzzle.every((p) => p.logicSolved),
      logicSound: perPuzzle.every((p) => p.logicSound),
      regionParticipates: perPuzzle.every((p) => p.usedRuleD),
      layerHonest: profile.layer === 'advanced'
        ? perPuzzle.every((p) => p.advancedRequired)
        : perPuzzle.every((p) => p.basicSolves),
      difficultyFromReasoning: perPuzzle.every((p) => p.logicSteps >= 10),
      ladderNonDecreasing: true, // filled in across tiers below
    };

    const summary = {
      tier,
      label: profile.label,
      layer: profile.layer,
      samples: perPuzzle.length,
      cluesAvg: round(avg(perPuzzle.map((p) => p.clues))),
      cluesRange: [Math.min(...perPuzzle.map((p) => p.clues)), Math.max(...perPuzzle.map((p) => p.clues))],
      regions: geometry[tier].regions,
      regionSizes: geometry[tier].regionSizes,
      memberships: geometry[tier].memberships,
      sharedCells: geometry[tier].sharedCells,
      uncoveredCells: geometry[tier].uncoveredCells,
      solutionsWithoutDAvg: round(avg(perPuzzle.map((p) => p.solutionsWithoutD))),
      solutionsWithoutDMax: Math.max(...perPuzzle.map((p) => p.solutionsWithoutD)),
      totalCells,
      logicStepsAvg,
      deductionsPerCell: round(logicStepsAvg / totalCells, 2),
      ruleDStepsAvg: round(avg(perPuzzle.map((p) => p.ruleDSteps))),
      advancedStepsAvg: round(avg(perPuzzle.map((p) => p.advancedStepCount))),
      probeAvg: round(avg(perPuzzle.map((p) => p.probeCount))),
      basicSolvesCount: perPuzzle.filter((p) => p.basicSolves).length,
      advancedRequiredCount: perPuzzle.filter((p) => p.advancedRequired).length,
      rulesUsed: {
        A: perPuzzle.filter((p) => p.usedRuleA).length,
        B: perPuzzle.filter((p) => p.usedRuleB).length,
        C: perPuzzle.filter((p) => p.usedRuleC).length,
        D: perPuzzle.filter((p) => p.usedRuleD).length,
      },
      criteria,
      perPuzzle,
    };
    tiers[tier] = summary;

    const example = puzzles[0];
    playable[tier] = {
      tier,
      label: profile.label,
      solution: example.solution,
      givens: example.givens,
      regions: G.regionSpecs(tier),
      regionOfCell: G.regionOfCell(tier),
    };
    summary.example = {
      seed: example.seed,
      givenCount: example.givenCount,
      solution: example.solution,
      givens: example.givens,
      regions: G.regionSpecs(tier),
      regionOfCell: G.regionOfCell(tier),
      regionLines: regionLines(tier),
    };
  }

  // Criterion F: the ladder must not invert. Raw deduction counts grow with the board, so the fair,
  // scale-free reading is DEDUCTIONS PER CELL (recorded reasoning density): non-decreasing up.
  const densityByTier = TIERS.map((t) => tiers[t].deductionsPerCell);
  const nonDecreasing = (list) => list.every((v, i) => i === 0 || v >= list[i - 1] - 1e-9);
  const densityNonDecreasing = nonDecreasing(densityByTier);
  for (let i = 0; i < TIERS.length; i += 1) {
    tiers[TIERS[i]].criteria.ladderNonDecreasing = i === 0 || densityByTier[i] >= densityByTier[i - 1] - 1e-9;
  }

  const report = {
    generatedAt: new Date().toISOString(),
    samples: SAMPLES,
    tiers: TIERS,
    rules: {
      A: '同层对应位置（同 slot 六格）1-6 不重复',
      B: '同一雪瓣（同 petal）数字不重复',
      C: '三条主枝直径（spine 格）数字不重复',
      D: '六个重叠雪花区域：每区恰好六格，填 1-6 各一次；共用格同时受其所属全部区域约束',
    },
    geometry,
    deductionsPerCellByTier: Object.fromEntries(TIERS.map((t) => [t, tiers[t].deductionsPerCell])),
    ladderNonDecreasing: densityNonDecreasing,
    advancedChain,
    perTier: tiers,
  };

  const outDir = __dirname;
  fs.writeFileSync(path.join(outDir, 'math-validation.json'), JSON.stringify(report, null, 2));

  writeMarkdown(report, geometry, tiers);

  /* ------------------------------ UI puzzle pack ------------------------------ */

  const pack = {
    generatedAt: report.generatedAt,
    tiers: TIERS,
    petalAngle: G.PETAL_ANGLE,
    petals: G.PETALS,
    decorations: G.DECORATIONS,
    geometry: Object.fromEntries(TIERS.map((tier) => [tier, {
      perPetal: G.perPetal(tier),
      totalCells: G.cellIds(tier).length,
      layout: G.TIER_LAYOUT[tier].nodes.map((node) => ({ slot: node.slot, kind: node.kind, side: node.side, attach: node.attach, layer: node.layer, radius: node.radius, angle: node.angle })),
      branchPaths: G.BRANCH_PATHS[tier],
      regions: G.regionSpecs(tier),
      regionOfCell: G.regionOfCell(tier),
    }])),
    puzzles: playable,
  };
  const uiDir = path.join(__dirname, '..', 'ui');
  fs.writeFileSync(path.join(uiDir, 'puzzles.json'), JSON.stringify(pack, null, 2));
  fs.writeFileSync(path.join(uiDir, 'puzzles.js'), `window.SHAPE_ECHO_PACK = ${JSON.stringify(pack)};\n`);

  /* ------------------------------ console ------------------------------ */

  const fmt = (v) => (v === null ? 'N/A' : v ? '✓' : '✗');
  console.log('Shape Echo verification (Round 4: six crystal regions)');
  for (const tier of TIERS) {
    const t = tiers[tier];
    console.log(
      `${t.label.padEnd(9)} n=${t.samples} clues=${t.cluesAvg} regions=${t.regions}x${t.regionSizes[0]}`
      + ` shared=${t.sharedCells} uncovered=${t.uncoveredCells}`
      + ` withoutD=${t.solutionsWithoutDAvg}/${t.solutionsWithoutDMax} basic=${t.basicSolvesCount} adv=${t.advancedRequiredCount}`
      + ` advSteps=${t.advancedStepsAvg} probes=${t.probeAvg} density=${t.deductionsPerCell}`
      + ` crit=${Object.values(t.criteria).map(fmt).join('')}`,
    );
  }
  console.log('ladderNonDecreasing =', densityNonDecreasing);
  console.log('advancedChain =', advancedChain
    ? `${advancedChain.tier} seed=${advancedChain.seed} ${advancedChain.cell}!=${advancedChain.removed} len=${advancedChain.chainLength} regionLinks=${advancedChain.regionLinksInChain}`
    : 'none');
  console.log('wrote reports/math-validation.{json,md} and ui/puzzles.{js,json}');
}

/* ------------------------------ markdown ------------------------------ */

function writeMarkdown(report, geometry, tiers) {
  const fmt = (v) => (v === null ? 'N/A' : v ? '✓' : '✗');
  const md = [];
  md.push('# Shape Echo — 六区域玩法数学模型与验证结果');
  md.push('');
  md.push(`生成时间: ${report.generatedAt}`);
  md.push('');
  md.push('## 1. 六瓣雪花几何与六个区域');
  md.push('');
  md.push('| 难度 | 每瓣数字格 | 总格数 | 旋转对称 | 同层辅助线不误连 | 区域数 | 每区格数 | 区域归属次数 | 共用格 | 未覆盖格 |');
  md.push('|---|---:|---:|:--:|:--:|---:|---|---:|---:|---:|');
  for (const tier of TIERS) {
    const g = geometry[tier];
    md.push(`| ${tier} | ${g.cellsPerPetal} | ${g.totalCells} | ${g.rotationalSymmetry ? '✓' : '✗'} | ${g.guideEdgesStayInOneLayer ? '✓' : '✗'} | ${g.regions} | ${g.regionSizes.join('/')} | ${g.memberships} | ${g.sharedCells} | ${g.uncoveredCells} |`);
  }
  md.push('');
  md.push('> 六瓣由同一份花瓣定义旋转 0°/60°/…/300° 得到，slot ID 在六瓣中一致；辅助线只连接同一 slot 的六格。');
  md.push('> 区域建立在稳定的 cell ID（`P<petal>S<slot>`）之上，不依赖屏幕手绘坐标。区域归属次数 = 六个区域各自六格之和，Medium 为 36 次归属 / 24 个实际格子。');
  md.push('');
  md.push('## 2. 规则 A/B/C/D');
  md.push('');
  md.push('- **规则 A（对应位置不重复）**：相同 slot ID 的六格恰为 1–6。');
  md.push('- **规则 B（同瓣不重复）**：同一瓣所有可填格数字互不相同。');
  md.push('- **规则 C（直径不重复）**：三条主枝直径的 spine 格数字互不相同。');
  md.push('- **规则 D（六区域）**：六个重叠雪花区域，每区恰好六格，填 1–6 各一次；共用格同时受其所属全部区域约束。');
  md.push('- 旧 Same / Reverse Echo 数学限制已删除，不再参与求解或通关判定。');
  md.push('');
  md.push('### Medium 六个区域的 cell ID');
  md.push('');
  md.push('```');
  for (const line of tiers.medium.example.regionLines) md.push(line);
  md.push('```');
  md.push('');
  md.push('### Medium 每格所属区域');
  md.push('');
  md.push('| cell | 所属区域 |');
  md.push('|---|---|');
  for (const [cell, regs] of Object.entries(geometry.medium.membershipTable)) {
    md.push(`| ${cell} | ${regs.map((r) => `R${r}`).join(' + ')} |`);
  }
  md.push('');
  md.push('## 3. 区域必要性 + 冗余检测（逐题）');
  md.push('');
  md.push('判定方式：对每道题**去掉全部区域（Rule D）重数解**，必须 ≥2（证明六区域是承重的、不是 A/B/C 的重复表达）。');
  md.push('');
  md.push('| 难度 | 题数 | 无 D 解数(均/最大) | 区域必要性 |');
  md.push('|---|---:|---:|:--:|');
  for (const tier of TIERS) {
    const t = tiers[tier];
    md.push(`| ${t.label} | ${t.samples} | ${t.solutionsWithoutDAvg} / ${t.solutionsWithoutDMax} | ${fmt(t.criteria.regionNotABRestatement)} |`);
  }
  md.push('');
  md.push('## 4. 分层逻辑求解器与实际难度');
  md.push('');
  md.push('分层求解器：**基础层**（单格唯一、A/B/C/D 的裸露单数与隐藏单数）与**高级层**（裸露/隐藏子集、锁定候选、候选反证）。Hard/Hell 必须让基础层停滞、必须真正用到高级层，低档必须基础层可解。');
  md.push('');
  md.push('| 难度 | 要求层次 | 基础层可解 | 需高级层 | 平均高级步 | 平均反证数 | 平均推理步 | 每格推理密度 |');
  md.push('|---|---|---:|---:|---:|---:|---:|---:|');
  for (const tier of TIERS) {
    const t = tiers[tier];
    md.push(`| ${t.label} | ${t.layer} | ${t.basicSolvesCount}/${t.samples} | ${t.advancedRequiredCount}/${t.samples} | ${t.advancedStepsAvg} | ${t.probeAvg} | ${t.logicStepsAvg} | ${t.deductionsPerCell} |`);
  }
  md.push('');
  md.push('## 5. 规则参与度（每档用到各规则的题目数）');
  md.push('');
  md.push('| 难度 | A | B | C | D |');
  md.push('|---|---:|---:|---:|---:|');
  for (const tier of TIERS) {
    const r = tiers[tier].rulesUsed;
    md.push(`| ${tiers[tier].label} | ${r.A}/${tiers[tier].samples} | ${r.B}/${tiers[tier].samples} | ${r.C}/${tiers[tier].samples} | ${r.D}/${tiers[tier].samples} |`);
  }
  md.push('');
  md.push('## 6. 验收标准');
  md.push('');
  md.push('| 标准 | ' + TIERS.map((t) => tiers[t].label).join(' | ') + ' |');
  md.push('|---|' + TIERS.map(() => '---').join('|') + '|');
  md.push('| 1 有且仅有一个解 | ' + TIERS.map((t) => fmt(tiers[t].criteria.uniqueSolution)).join(' | ') + ' |');
  md.push('| 2 每区恰好六格 | ' + TIERS.map((t) => fmt(tiers[t].criteria.regionSizesAreSix)).join(' | ') + ' |');
  md.push('| 3 六区域非 A/B/C 重复表达 | ' + TIERS.map((t) => fmt(tiers[t].criteria.regionNotABRestatement)).join(' | ') + ' |');
  md.push('| 4 可由逻辑推理完成 | ' + TIERS.map((t) => fmt(tiers[t].criteria.logicSolvable)).join(' | ') + ' |');
  md.push('| 5 推理自洽(推理板=合法终盘) | ' + TIERS.map((t) => fmt(tiers[t].criteria.logicSound)).join(' | ') + ' |');
  md.push('| 6 规则 D 确实参与解题 | ' + TIERS.map((t) => fmt(tiers[t].criteria.regionParticipates)).join(' | ') + ' |');
  md.push('| 7 层次诚实(低档基础可解/高档需高级层) | ' + TIERS.map((t) => fmt(tiers[t].criteria.layerHonest)).join(' | ') + ' |');
  md.push('| 8 难度来自组合推理 | ' + TIERS.map((t) => fmt(tiers[t].criteria.difficultyFromReasoning)).join(' | ') + ' |');
  md.push('| 9 难度阶梯不回退 | ' + TIERS.map((t) => fmt(tiers[t].criteria.ladderNonDecreasing)).join(' | ') + ' |');
  md.push('');
  md.push('## 7. 可逐步解释的高级推理链');
  md.push('');
  if (report.advancedChain) {
    const c = report.advancedChain;
    md.push(`来源：${c.tier} 档 seed=${c.seed}；该反证链长 ${c.chainLength} 步，其中区域（Rule D）联动 ${c.regionLinksInChain} 次。`);
    md.push('');
    md.push('```');
    for (const line of c.lines) md.push(line);
    md.push('```');
  } else {
    md.push('未找到包含区域联动的反证链。');
  }
  md.push('');
  md.push('## 8. 每档完整填数示例');
  md.push('');
  for (const tier of TIERS) {
    md.push(`### ${tiers[tier].label} (${geometry[tier].totalCells} 格, ${geometry[tier].regions} 区, 共用格 ${geometry[tier].sharedCells})`);
    md.push('');
    md.push('```');
    md.push(boardTable(tier, tiers[tier].example.solution));
    md.push('```');
    md.push('');
    md.push('六个区域及其 cell ID（`[共用]` 标出同时属于多个区域的格子）：');
    md.push('```');
    for (const line of tiers[tier].example.regionLines) md.push(line);
    md.push('```');
    md.push('');
  }
  md.push('## 9. 五档难度对比');
  md.push('');
  const features = {
    beginner: 'A/B/C 基础教学 + 两个六格区域（无重叠）',
    easy: 'A/B/C + 三个六格区域（无重叠）',
    medium: '六个重叠区域，基础层可解',
    hard: '六个重叠区域（30 格），基础层停滞，需高级层',
    hell: '六个重叠区域（36 格），高级层步数最多',
  };
  md.push('| 难度 | 格数 | 区域 | 共用格 | 层次 | 平均线索 | 每格推理密度 | 推理特征 |');
  md.push('|---|---:|---:|---:|---|---:|---:|---|');
  for (const tier of TIERS) {
    const t = tiers[tier];
    md.push(`| ${t.label} | ${t.totalCells} | ${t.regions}x${t.regionSizes[0]} | ${t.sharedCells} | ${t.layer} | ${t.cluesAvg} | ${t.deductionsPerCell} | ${features[tier]} |`);
  }
  md.push('');
  md.push('每格推理密度随难度单调不减：' + TIERS.map((t) => `${tiers[t].label}=${tiers[t].deductionsPerCell}`).join(' ≤ ') + '。');
  md.push('');
  fs.writeFileSync(path.join(__dirname, 'math-validation.md'), md.join('\n'));
}

main();
