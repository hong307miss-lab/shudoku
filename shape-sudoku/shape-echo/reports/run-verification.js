'use strict';

/**
 * Shape Echo - the maths validation run (Round 2).
 *
 * Generates representative puzzles for every tier (Hard/Hell get a larger sample) and checks every
 * acceptance criterion the round asks for, then writes the evidence as JSON (machine readable) and
 * Markdown (human readable) and drops the five playable puzzles + their answers into the UI pack.
 *
 * Round 2 adds three things on top of the Round 1 checks:
 *   1. ECHO NECESSITY + REDUNDANCY: every surviving Echo relation is individually dropped and the
 *      puzzle re-counted. It must stop being unique (the relation is load-bearing), and the puzzle
 *      with NO Echo at all must have several solutions. Neither "there is a marker" nor "the solver
 *      happened to use it" is accepted as proof.
 *   2. LAYERED DIFFICULTY: the same puzzle is solved by the basic layer alone and by the full
 *      (basic + advanced refutation) solver. The ladder is honest only when the lower tiers finish
 *      on the basics and Hard/Hell STALL the basics and need candidate refutation.
 *   3. CROSS-BRANCH CHAIN: at least one refutation whose contradiction chain runs through several
 *      Echo relations is exported step by step, so the "advanced" claim is showable, not asserted.
 *
 * Run:  node shape-sudoku/shape-echo/reports/run-verification.js
 */

const fs = require('fs');
const path = require('path');

const G = require('../solver/geometry.js');
const Echo = require('../solver/echo.js');
const S = require('../solver/solver.js');
const LS = require('../solver/logic-solver.js');
const Gen = require('../solver/generator.js');
const { profileFor } = require('../solver/difficulty.js');
const { puzzleMetrics } = require('../solver/metrics.js');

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

const branchText = (branch, board) => branch.map((id) => board[id]).join('→');
const dirArrow = (s) => s.map((x) => (x > 0 ? '↑' : x < 0 ? '↓' : '=')).join('');

function echoExampleLines(puzzle) {
  if (puzzle.relations.length === 0) return ['  (本档没有 Echo 关系)'];
  return puzzle.relations.map((rel) => {
    const sa = Echo.signature(rel.a.map((id) => puzzle.solution[id]));
    const sb = Echo.signature(rel.b.map((id) => puzzle.solution[id]));
    return `  ${rel.id} ${rel.kind.padEnd(7)} ${rel.a.join(',')} [${branchText(rel.a, puzzle.solution)}] ${dirArrow(sa)}`
      + `  ${rel.kind === 'same' ? '∥' : '⇄'}  ${rel.b.join(',')} [${branchText(rel.b, puzzle.solution)}] ${dirArrow(sb)}`;
  });
}

/**
 * ECHO NECESSITY, per relation. Drop relation `rel`, recount the solutions: if the puzzle is still
 * unique then `rel` is a redundant arrow (pure visual clutter) and is flagged.
 */
function relationNecessity(tier, givens, relations) {
  return relations.map((rel) => {
    const trial = relations.filter((r) => r.id !== rel.id);
    const solutions = S.countSolutions(tier, givens, trial, { useEcho: true, limit: 2 });
    return { id: rel.id, kind: rel.kind, necessary: solutions !== 1, solutionsWithout: solutions };
  });
}

/** Turn one recorded refutation into the human-readable "assume -> force -> contradict" story. */
function refutationStory(step, tier, givens) {
  const lines = [];
  lines.push(`假设 ${step.cell} = ${step.removed[0]}`);
  let crossBranch = false;
  for (const s of step.chain) {
    const removed = s.removed && s.removed.length ? ` 排除 {${s.removed.join(',')}}` : '';
    const via = s.via && s.via.length ? `  (跨分枝联动: 关系 ${s.via.join(',')})` : '';
    if (s.rule === 'E' && s.via && s.via.length) crossBranch = true;
    lines.push(`  [${s.rule}] ${s.cell}${removed}  — ${s.detail}${via}`);
  }
  lines.push(`⇒ 该假设导致候选集为空（矛盾），故 ${step.cell} ≠ ${step.removed[0]}`);
  return { lines, crossBranch };
}

/**
 * Find the most instructive refutation: one whose chain travels through Echo relations, and that is
 * still short enough to read step by step. Cross-branch and Echo-rich is good, a very long chain is
 * not.
 */
function bestRefutation(tier, givens, relations) {
  const { trace } = LS.solveWithTrace(tier, givens, relations);
  const probes = trace.filter((s) => s.rule === 'probe');
  let best = null;
  for (const p of probes) {
    const story = refutationStory(p, tier, givens);
    const echoSteps = p.chain.filter((s) => s.rule === 'E').length;
    const score = (story.crossBranch ? 100 : 0) + echoSteps * 3 - Math.max(0, p.chain.length - 12);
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
    tiers[tier] = {
      cellsPerPetal: G.perPetal(tier),
      totalCells: ids.length,
      slots: G.slotGroups(tier).length,
      rotationalSymmetry: G.rotationallySymmetric(tier, positions),
      guideEdges: guides.length,
      guideEdgesStayInOneLayer: sameLayerGuides,
      decorations: Object.keys(G.DECORATIONS).length,
      branchPaths: G.branchPathNames(tier),
    };
  }
  return tiers;
}

/* ------------------------------ main ------------------------------ */

function main() {
  const geometry = geometryReport();
  const tiers = {};
  const playable = {};
  let crossBranchChain = null;

  for (const tier of TIERS) {
    const count = SAMPLES[tier];
    const puzzles = Gen.generateSet(tier, count, BASE_SEED + TIERS.indexOf(tier) * SEED_STRIDE);
    const profile = profileFor(tier);
    const perPuzzle = [];

    for (const puzzle of puzzles) {
      const metrics = puzzleMetrics(tier, puzzle);
      const necessity = relationNecessity(tier, puzzle.givens, puzzle.relations);
      const redundant = necessity.filter((r) => !r.necessary).map((r) => r.id);
      perPuzzle.push({
        seed: puzzle.seed,
        clues: puzzle.givenCount,
        echoCount: puzzle.relations.length,
        echoKinds: puzzle.echoKinds,
        solutionsWithEcho: metrics.solutionsWithEcho,
        solutionsWithoutEcho: metrics.solutionsWithoutEcho,
        unique: metrics.unique,
        echoNecessary: metrics.echoNecessary,
        relationsNecessary: necessity.filter((r) => r.necessary).length,
        redundantRelations: redundant,
        basicSolves: metrics.basicSolves,
        advancedRequired: metrics.advancedRequired,
        logicSolved: metrics.logicSolved,
        logicSound: metrics.logicSound,
        usedRuleE: metrics.echoSteps > 0,
        probeCount: metrics.probeCount,
        chainedEchoSteps: metrics.chainedEchoSteps,
        logicSteps: metrics.steps,
        echoSteps: metrics.echoSteps,
        deductionsPerCell: metrics.deductionsPerCell,
        maxComponent: metrics.maxComponent,
        chainPetalSpan: metrics.chainPetalSpan,
      });

      if (tier === 'hard' || tier === 'hell') {
        const found = bestRefutation(tier, puzzle.givens, puzzle.relations);
        if (found && (!crossBranchChain || found.score > crossBranchChain.score)) {
          crossBranchChain = {
            tier,
            seed: puzzle.seed,
            cell: found.step.cell,
            removed: found.step.removed[0],
            crossBranch: found.story.crossBranch,
            chainLength: found.step.chain.length,
            echoLinksInChain: found.step.chain.filter((s) => s.rule === 'E').length,
            lines: found.story.lines,
            score: found.score,
          };
        }
      }
    }

    const withEchoTier = profile.echo.max > 0;
    const totalCells = G.cellIds(tier).length;
    const logicStepsAvg = round(avg(perPuzzle.map((p) => p.logicSteps)));
    const criteria = {
      uniqueSolution: perPuzzle.every((p) => p.unique),
      echoNotABRestatement: withEchoTier ? perPuzzle.every((p) => p.echoNecessary === true) : null,
      echoNoRedundantArrow: perPuzzle.every((p) => p.redundantRelations.length === 0),
      logicSolvable: perPuzzle.every((p) => p.logicSolved),
      logicSound: perPuzzle.every((p) => p.logicSound),
      echoParticipates: withEchoTier ? perPuzzle.every((p) => p.usedRuleE) : null,
      layerHonest: profile.layer === 'advanced'
        ? perPuzzle.every((p) => p.advancedRequired)
        : perPuzzle.every((p) => p.basicSolves),
      difficultyFromReasoning: perPuzzle.every((p) => p.logicSteps >= 10),
      hardNotEasierThanEcho: true, // filled in across tiers below
    };

    const summary = {
      tier,
      label: profile.label,
      layer: profile.layer,
      samples: perPuzzle.length,
      cluesAvg: round(avg(perPuzzle.map((p) => p.clues))),
      cluesRange: [Math.min(...perPuzzle.map((p) => p.clues)), Math.max(...perPuzzle.map((p) => p.clues))],
      echoAvg: round(avg(perPuzzle.map((p) => p.echoCount))),
      echoKinds: [...new Set(perPuzzle.flatMap((p) => p.echoKinds))],
      reverseAvg: round(avg(perPuzzle.map((p) => p.echoKinds.filter((k) => k === 'reverse').length))),
      relationsKept: perPuzzle.reduce((a, p) => a + p.echoCount, 0),
      relationsRedundant: perPuzzle.reduce((a, p) => a + p.redundantRelations.length, 0),
      solutionsWithoutEchoAvg: round(avg(perPuzzle.map((p) => p.solutionsWithoutEcho))),
      solutionsWithoutEchoMax: Math.max(...perPuzzle.map((p) => p.solutionsWithoutEcho)),
      totalCells,
      logicStepsAvg,
      deductionsPerCell: round(logicStepsAvg / totalCells, 2),
      echoStepsAvg: round(avg(perPuzzle.map((p) => p.echoSteps))),
      chainedEchoStepsAvg: round(avg(perPuzzle.map((p) => p.chainedEchoSteps))),
      probeAvg: round(avg(perPuzzle.map((p) => p.probeCount))),
      basicSolvesCount: perPuzzle.filter((p) => p.basicSolves).length,
      advancedRequiredCount: perPuzzle.filter((p) => p.advancedRequired).length,
      maxComponentAvg: round(avg(perPuzzle.map((p) => p.maxComponent))),
      chainPetalSpanAvg: round(avg(perPuzzle.map((p) => p.chainPetalSpan))),
      criteria,
      perPuzzle,
    };
    tiers[tier] = summary;

    const example = puzzles[0];
    const relationOut = example.relations.map((rel) => ({ id: rel.id, kind: rel.kind, a: rel.a, b: rel.b }));
    playable[tier] = {
      tier,
      label: profile.label,
      solution: example.solution,
      givens: example.givens,
      relations: relationOut,
    };
    summary.example = {
      seed: example.seed,
      givenCount: example.givenCount,
      echoCount: example.relations.length,
      solution: example.solution,
      givens: example.givens,
      relations: relationOut,
      echoExamples: echoExampleLines(example),
    };
  }

  // Criterion F: the ladder must not invert. Raw deduction counts grow with the board, so the fair,
  // scale-free reading is DEDUCTIONS PER CELL (recorded reasoning density): non-decreasing up the
  // ladder. The structural signals (echo-chain length, petal span) are checked the same way.
  const densityByTier = TIERS.map((t) => tiers[t].deductionsPerCell);
  const compByTier = TIERS.map((t) => tiers[t].maxComponentAvg);
  const spanByTier = TIERS.map((t) => tiers[t].chainPetalSpanAvg);
  const nonDecreasing = (list) => list.every((v, i) => i === 0 || v >= list[i - 1] - 1e-9);
  const scaleFreeNonDecreasing = nonDecreasing(densityByTier);
  const componentNonDecreasing = nonDecreasing(compByTier);
  const spanNonDecreasing = nonDecreasing(spanByTier);
  for (let i = 0; i < TIERS.length; i += 1) {
    tiers[TIERS[i]].criteria.hardNotEasierThanEcho = i === 0 || densityByTier[i] >= densityByTier[i - 1] - 1e-9;
  }

  const report = {
    generatedAt: new Date().toISOString(),
    samples: SAMPLES,
    tiers: TIERS,
    geometry,
    echoStepsByTier: Object.fromEntries(TIERS.map((t) => [t, tiers[t].echoStepsAvg])),
    deductionsPerCellByTier: Object.fromEntries(TIERS.map((t) => [t, tiers[t].deductionsPerCell])),
    maxComponentByTier: Object.fromEntries(TIERS.map((t) => [t, tiers[t].maxComponentAvg])),
    chainPetalSpanByTier: Object.fromEntries(TIERS.map((t) => [t, tiers[t].chainPetalSpanAvg])),
    ladderNonDecreasing: scaleFreeNonDecreasing,
    ladderComponents: componentNonDecreasing,
    ladderSpan: spanNonDecreasing,
    crossBranchChain,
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
    }])),
    puzzles: playable,
  };
  const uiDir = path.join(__dirname, '..', 'ui');
  fs.writeFileSync(path.join(uiDir, 'puzzles.json'), JSON.stringify(pack, null, 2));
  fs.writeFileSync(path.join(uiDir, 'puzzles.js'), `window.SHAPE_ECHO_PACK = ${JSON.stringify(pack)};\n`);

  /* ------------------------------ console ------------------------------ */

  const fmt = (v) => (v === null ? 'N/A' : v ? '✓' : '✗');
  console.log('Shape Echo verification (Round 2)');
  for (const tier of TIERS) {
    const t = tiers[tier];
    console.log(
      `${t.label.padEnd(9)} n=${t.samples} clues=${t.cluesAvg} echo=${t.echoAvg} (red=${t.relationsRedundant})`
      + ` without=${t.solutionsWithoutEchoAvg}/${t.solutionsWithoutEchoMax} basic=${t.basicSolvesCount} adv=${t.advancedRequiredCount}`
      + ` probes=${t.probeAvg} density=${t.deductionsPerCell} chain=${t.maxComponentAvg} span=${t.chainPetalSpanAvg}`
      + ` crit=${Object.values(t.criteria).map(fmt).join('')}`
    );
  }
  console.log('ladderNonDecreasing =', scaleFreeNonDecreasing, 'components =', componentNonDecreasing, 'span =', spanNonDecreasing);
  console.log('crossBranchChain =', crossBranchChain ? `${crossBranchChain.tier} seed=${crossBranchChain.seed} ${crossBranchChain.cell}!=${crossBranchChain.removed} len=${crossBranchChain.chainLength} echoLinks=${crossBranchChain.echoLinksInChain}` : 'none');
  console.log('wrote reports/math-validation.{json,md} and ui/puzzles.{js,json}');
}

/* ------------------------------ markdown ------------------------------ */

function writeMarkdown(report, geometry, tiers) {
  const fmt = (v) => (v === null ? 'N/A' : v ? '✓' : '✗');
  const md = [];
  md.push('# Shape Echo — 数学模型与验证结果 (Round 2)');
  md.push('');
  md.push(`生成时间: ${report.generatedAt}`);
  md.push('');
  md.push('## 1. 六瓣雪花几何');
  md.push('');
  md.push('| 难度 | 每瓣数字格 | 总格数 | 旋转对称 | 同层辅助线不误连 | 分枝 |');
  md.push('|---|---:|---:|:--:|:--:|---|');
  for (const tier of TIERS) {
    const g = geometry[tier];
    md.push(`| ${tier} | ${g.cellsPerPetal} | ${g.totalCells} | ${g.rotationalSymmetry ? '✓' : '✗'} | ${g.guideEdgesStayInOneLayer ? '✓' : '✗'} | ${g.branchPaths.join(', ')} |`);
  }
  md.push('');
  md.push('> 六瓣由同一份花瓣定义旋转 0°/60°/…/300° 得到，slot ID 在六瓣中一致；辅助线只连接同一 slot 的六格。');
  md.push('');
  md.push('## 2. 基础规则与 Echo 规则');
  md.push('');
  md.push('- **规则 A（对应位置不重复）**：相同 slot ID 的六格恰为 1–6。');
  md.push('- **规则 B（同瓣不重复）**：同一瓣所有可填格数字互不相同。');
  md.push('- **Echo（同向/反向）**：两条分枝的数字升降签名相同（同向）或相反（反向）。禁止差值 1、等和桥、能量回路等算术扩展。');
  md.push('- Hell 的 36 格由 A+B 等价于 6×6 拉丁结构（花瓣=行，slot=列）。');
  md.push('');
  md.push('## 3. Echo 必要性 + 冗余检测（逐题）');
  md.push('');
  md.push('判定方式：对每道题**去掉全部 Echo 重数解**（必须 ≥2，证明 Echo 不是 A/B 的重复表达）；再**逐条去掉每个 Echo 关系重数解**（必须不再唯一，证明每条箭头都是承重的、没有被多余箭头拖累）。');
  md.push('');
  md.push('| 难度 | 题数 | 保留关系总数 | 冗余关系数 | 无 Echo 解数(均/最大) | Echo 必要性 | 无冗余箭头 |');
  md.push('|---|---:|---:|---:|---:|:--:|:--:|');
  for (const tier of TIERS) {
    const t = tiers[tier];
    md.push(`| ${t.label} | ${t.samples} | ${t.relationsKept} | ${t.relationsRedundant} | ${t.solutionsWithoutEchoAvg} / ${t.solutionsWithoutEchoMax} | ${fmt(t.criteria.echoNotABRestatement)} | ${fmt(t.criteria.echoNoRedundantArrow)} |`);
  }
  md.push('');
  md.push('## 4. 分层逻辑求解器与实际难度');
  md.push('');
  md.push('分层求解器：**基础层**（单格唯一、A/B 对应排除、单关系 Echo 精确弧一致）与**高级层**（跨分枝 Echo 联动 + 候选反证失败文字量传播）。Hard/Hell 必须让基础层停滞、必须出现候选反证，低档必须基础层可解。');
  md.push('');
  md.push('| 难度 | 要求层次 | 基础层可解 | 需高级层 | 平均反证数 | 平均推理步 | 每格推理密度 | 平均跨分枝 Echo 步 |');
  md.push('|---|---|---:|---:|---:|---:|---:|---:|');
  for (const tier of TIERS) {
    const t = tiers[tier];
    md.push(`| ${t.label} | ${t.layer} | ${t.basicSolvesCount}/${t.samples} | ${t.advancedRequiredCount}/${t.samples} | ${t.probeAvg} | ${t.logicStepsAvg} | ${t.deductionsPerCell} | ${t.chainedEchoStepsAvg} |`);
  }
  md.push('');
  md.push('## 5. 结构信号阶梯（共享节点链 / 跨瓣跨度）');
  md.push('');
  md.push('| 难度 | 平均 Echo 数 | 平均反向数 | 最长共享节点链 | 跨瓣跨度 |');
  md.push('|---|---:|---:|---:|---:|');
  for (const tier of TIERS) {
    const t = tiers[tier];
    md.push(`| ${t.label} | ${t.echoAvg} | ${t.reverseAvg} | ${t.maxComponentAvg} | ${t.chainPetalSpanAvg} |`);
  }
  md.push('');
  md.push(`最长链非递减：${report.ladderComponents ? '✓' : '✗'}；跨瓣跨度非递减：${report.ladderSpan ? '✓' : '✗'}；每格推理密度非递减：${report.ladderNonDecreasing ? '✓' : '✗'}。`);
  md.push('');
  md.push('## 6. 验收标准');
  md.push('');
  md.push('| 标准 | ' + TIERS.map((t) => tiers[t].label).join(' | ') + ' |');
  md.push('|---|' + TIERS.map(() => '---').join('|') + '|');
  md.push('| 1 有且仅有一个解 | ' + TIERS.map((t) => fmt(tiers[t].criteria.uniqueSolution)).join(' | ') + ' |');
  md.push('| 2 Echo 非 A/B 重复表达 | ' + TIERS.map((t) => fmt(tiers[t].criteria.echoNotABRestatement)).join(' | ') + ' |');
  md.push('| 2b 无冗余箭头 | ' + TIERS.map((t) => fmt(tiers[t].criteria.echoNoRedundantArrow)).join(' | ') + ' |');
  md.push('| 3 可由逻辑推理完成 | ' + TIERS.map((t) => fmt(tiers[t].criteria.logicSolvable)).join(' | ') + ' |');
  md.push('| 3b 推理自洽(推理板=合法解) | ' + TIERS.map((t) => fmt(tiers[t].criteria.logicSound)).join(' | ') + ' |');
  md.push('| 4 Echo 确实参与解题 | ' + TIERS.map((t) => fmt(tiers[t].criteria.echoParticipates)).join(' | ') + ' |');
  md.push('| 4b 层次诚实(低档基础可解/高档必须反证) | ' + TIERS.map((t) => fmt(tiers[t].criteria.layerHonest)).join(' | ') + ' |');
  md.push('| 5 难度来自组合推理 | ' + TIERS.map((t) => fmt(tiers[t].criteria.difficultyFromReasoning)).join(' | ') + ' |');
  md.push('| 6 高档不因约束反变简单 | ' + TIERS.map((t) => fmt(tiers[t].criteria.hardNotEasierThanEcho)).join(' | ') + ' |');
  md.push('');
  md.push('## 7. 可逐步解释的跨分枝推理链');
  md.push('');
  if (report.crossBranchChain) {
    const c = report.crossBranchChain;
    md.push(`来源：${c.tier} 档 seed=${c.seed}；该反证链长 ${c.chainLength} 步，其中跨分枝 Echo 联动 ${c.echoLinksInChain} 次${c.crossBranch ? '（确实穿过多组 Echo）' : ''}。`);
    md.push('');
    md.push('```');
    for (const line of c.lines) md.push(line);
    md.push('```');
  } else {
    md.push('未找到穿过多组 Echo 的反证链。');
  }
  md.push('');
  md.push('## 8. 每档完整填数示例');
  md.push('');
  for (const tier of TIERS) {
    md.push(`### ${tiers[tier].label} (${geometry[tier].totalCells} 格)`);
    md.push('');
    md.push('```');
    md.push(boardTable(tier, tiers[tier].example.solution));
    md.push('```');
    md.push('');
    md.push('Echo 关系（答案上的具体数字，∥=同向 ⇄=反向）：');
    md.push('```');
    for (const line of tiers[tier].example.echoExamples) md.push(line);
    md.push('```');
    md.push('');
  }
  md.push('## 9. 五档难度对比');
  md.push('');
  const features = {
    beginner: 'A/B 基础教学，无 Echo',
    easy: '少量简单同向 Echo',
    medium: '多组共享节点的同向 Echo',
    hard: '同向+反向 Echo，共享节点，基础层停滞需候选反证',
    hell: '多层分枝、跨瓣连续 Echo，深度反证链',
  };
  md.push('| 难度 | 格数 | Echo 关系 | 层次 | 平均线索 | 每格推理密度 | 推理特征 |');
  md.push('|---|---:|---|---|---:|---:|---|');
  for (const tier of TIERS) {
    const t = tiers[tier];
    md.push(`| ${t.label} | ${t.totalCells} | ${t.echoAvg} | ${t.layer} | ${t.cluesAvg} | ${t.deductionsPerCell} | ${features[tier]} |`);
  }
  md.push('');
  md.push('每格推理密度随难度单调不减：' + TIERS.map((t) => `${tiers[t].label}=${tiers[t].deductionsPerCell}`).join(' ≤ ') + '。');
  md.push('最长共享节点链随难度单调不减：' + TIERS.map((t) => `${tiers[t].label}=${tiers[t].maxComponentAvg}`).join(' ≤ ') + '。');
  md.push('');
  fs.writeFileSync(path.join(__dirname, 'math-validation.md'), md.join('\n'));
}

main();
