'use strict';

/**
 * Shape Echo - Rule C (Diameter Uniqueness) validation.
 *
 * Rule C is a real, formal rule now, so before any puzzle bank is built this run answers three
 * questions the task asks for:
 *
 *   1. DIAMETERS ARE THE REAL GEOMETRY - each tier's three diameters are read off the SPINE nodes
 *      (on-axis arms) of opposite petals, never off a visual straight line; they must be disjoint,
 *      cover every spine cell, are the only cells they contain, and never exceed the six-cell
 *      value domain.
 *   2. ENOUGH LEGAL TERMINALS EXIST - a large sample of C-satisfying answer keys is drawn, and the
 *      share of PLAIN A/B Latin squares that happen to satisfy C is measured to show C is a real
 *      restriction (not free) yet leaves plenty of completions.
 *   3. C IS NOT REDUNDANT AND ECHO IS STILL NECESSARY - for a representative puzzle of every tier
 *      the solution space is counted under A/B, under A/B/C, and under A/B/C + Echo. A/B/C must be
 *      strictly smaller than A/B (C is load-bearing) and A/B/C + Echo must be exactly one while
 *      A/B/C is not (Echo is load-bearing). The layered logic solver must also actually use Rule C.
 *
 * Run:  node shape-sudoku/shape-echo/reports/run-rule-c-validation.js
 */

const fs = require('node:fs');
const path = require('node:path');

const G = require('../solver/geometry.js');
const L = require('../solver/latin.js');
const S = require('../solver/solver.js');
const LS = require('../solver/logic-solver.js');
const Gen = require('../solver/generator.js');
const { makeRng } = require('../solver/rng.js');

const TIERS = G.TIER_ORDER;
const LIMIT = 4000; // bounded count: "at least this many"
const SQUARE_SAMPLES = 600;
const COUNT_SAMPLES = 400;
const SPACE_SAMPLES = 6; // puzzles drawn per tier for the solution-space comparison

const round = (n, d = 2) => Number(n.toFixed(d));

/** 1. Diameter recognition from the real spine geometry. */
function diameterReport() {
  const out = {};
  for (const tier of TIERS) {
    const specs = G.diameterSpecs(tier);
    const spine = new Set(G.spineSlots(tier).flatMap((s) => [0, 1, 2, 3, 4, 5].map((p) => G.cellId(p, s))));
    const covered = new Set(specs.flatMap((d) => d.cells));
    const onlySpine = specs.every((d) => d.cells.every((id) => spine.has(id)));
    const disjoint = specs.every((d, i) => specs.every((e, j) => {
      if (i === j) return true;
      return d.cells.every((id) => !e.cells.includes(id));
    }));
    const coversSpine = covered.size === spine.size;
    const withinDomain = specs.every((d) => d.cells.length <= L.VALUES.length);
    out[tier] = {
      spineSlots: G.spineSlots(tier),
      diameters: specs.map((d) => ({ petals: d.petals, cells: d.cells })),
      sizes: specs.map((d) => d.cells.length),
      onlySpine,
      disjoint,
      coversSpine,
      withinDomain,
      ok: onlySpine && disjoint && coversSpine && withinDomain,
    };
  }
  return out;
}

/** 2. How many C-satisfying terminals can be drawn, and how rare C is among plain A/B squares. */
function existenceReport() {
  const out = {};
  for (const tier of TIERS) {
    const rng = makeRng(0x5eed);
    const seen = new Set();
    for (let i = 0; i < COUNT_SAMPLES; i += 1) {
      const square = L.randomLatinSquare(rng, G.PETALS, L.tierRuleConstraint(tier));
      if (!square) continue;
      const board = L.boardFromSquare(tier, square);
      if (L.rulesABC(board, tier)) seen.add(JSON.stringify(square));
    }
    // Fraction of PLAIN Latin squares (A/B only) that satisfy Rule C for this tier.
    const rng2 = makeRng(0xabc1);
    let plain = 0;
    let plainWithC = 0;
    for (let i = 0; i < SQUARE_SAMPLES; i += 1) {
      const square = L.randomLatinSquare(rng2, G.PETALS);
      if (!square) continue;
      plain += 1;
      if (L.ruleC(L.boardFromSquare(tier, square), tier)) plainWithC += 1;
    }
    out[tier] = {
      distinctTerminalsDrawn: seen.size,
      drawn: COUNT_SAMPLES,
      plainLatinSatisfyingC: plainWithC,
      plainLatinSampled: plain,
      cShareAmongPlain: round(plainWithC / (plain || 1), 4),
    };
  }
  return out;
}

/** 3. Solution space under the three rule sets, aggregated over several puzzles per tier.
 *
 * A single puzzle is a poor witness: with only a handful of clues the absolute A/B count (and even
 * the A/B/C count) saturates the bound, and one puzzle may simply not need C. So each tier is
 * sampled `SPACE_SAMPLES` times and we report HOW OFTEN dropping C would let more completions
 * through (C load-bearing) and HOW OFTEN the layered logic solver actually reasons with C.
 */
function solutionSpaceReport() {
  const out = {};
  for (let i = 0; i < TIERS.length; i += 1) {
    const tier = TIERS[i];
    const rows = [];
    for (let k = 0; k < SPACE_SAMPLES; k += 1) {
      const puzzle = Gen.generatePuzzle(tier, 9000 + i * 131 + k * 977);
      if (!puzzle) continue;
      const rels = puzzle.relations;
      const ab = S.countSolutions(tier, puzzle.givens, [], { useC: false, useEcho: false, limit: LIMIT });
      const abc = S.countSolutions(tier, puzzle.givens, [], { useC: true, useEcho: false, limit: LIMIT });
      const abce = S.countSolutions(tier, puzzle.givens, rels, { useC: true, useEcho: true, limit: LIMIT });
      const solve = LS.logicSolve(tier, puzzle.givens, rels);
      rows.push({
        seed: puzzle.seed,
        clues: puzzle.givenCount,
        echoCount: rels.length,
        abSolutions: ab,
        abcSolutions: abc,
        abcEchoSolutions: abce,
        cReduces: ab > abc,
        echoNecessary: rels.length === 0 ? null : (abc > 1 && abce === 1),
        logicUsesC: solve.usedRuleC,
        logicSolved: solve.solved,
      });
    }
    out[tier] = {
      samples: rows.length,
      cReducesSamples: rows.filter((r) => r.cReduces).length,
      echoNecessarySamples: rows.filter((r) => r.echoNecessary === true).length,
      echoAtAllSamples: rows.filter((r) => r.echoNecessary !== null).length,
      logicUsesCSamples: rows.filter((r) => r.logicUsesC).length,
      logicSolvedSamples: rows.filter((r) => r.logicSolved).length,
      example: rows[0] || null,
      rows,
    };
  }
  return out;
}

function main() {
  const diameters = diameterReport();
  const existence = existenceReport();
  const spaces = solutionSpaceReport();

  const allDiamOk = TIERS.every((t) => diameters[t].ok);
  const allEnoughTerminals = TIERS.every((t) => existence[t].distinctTerminalsDrawn >= 50);
  // C is not redundant when it excludes a share of plain A/B completions AND is load-bearing on real
  // puzzles (dropping it would admit more completions in at least some samples).
  const allCReduces = TIERS.every(
    (t) => existence[t].cShareAmongPlain < 1 && spaces[t].cReducesSamples > 0,
  );
  // Echo is still necessary wherever a tier carries Echo at all (every sample must rely on it).
  const allEchoNecessary = TIERS.every(
    (t) => spaces[t].echoAtAllSamples === 0 || spaces[t].echoNecessarySamples === spaces[t].echoAtAllSamples,
  );
  const cUsedInLogic = TIERS.every((t) => spaces[t].logicUsesCSamples > 0);
  const allLogicSolved = TIERS.every((t) => spaces[t].logicSolvedSamples === spaces[t].samples);

  const report = {
    generatedAt: new Date().toISOString(),
    limits: { LIMIT, SQUARE_SAMPLES, COUNT_SAMPLES, SPACE_SAMPLES },
    diameters,
    existence,
    solutionSpaces: spaces,
    verdict: { allDiamOk, allEnoughTerminals, allCReduces, allEchoNecessary, cUsedInLogic, allLogicSolved },
  };

  fs.writeFileSync(path.join(__dirname, 'rule-c-validation.json'), JSON.stringify(report, null, 2));

  const md = [];
  md.push('# Shape Echo — Rule C (直径不重复) 验证');
  md.push('');
  md.push(`生成时间: ${report.generatedAt}`);
  md.push('');
  md.push('## 1. 直径识别（按真实主枝节点）');
  md.push('');
  md.push('| 难度 | 主干 slot | 三条直径格数 | 仅含主干 | 互不相交 | 覆盖全部主干 | ≤6 格 | 通过 |');
  md.push('|---|---|---|---|:--:|:--:|:--:|:--:|');
  for (const tier of TIERS) {
    const d = diameters[tier];
    md.push(`| ${tier} | ${d.spineSlots.join(',')} | ${d.sizes.join('/')} | ${d.onlySpine ? '✓' : '✗'} | ${d.disjoint ? '✓' : '✗'} | ${d.coversSpine ? '✓' : '✗'} | ${d.withinDomain ? '✓' : '✗'} | ${d.ok ? '✓' : '✗'} |`);
  }
  md.push('');
  for (const tier of TIERS) {
    const d = diameters[tier];
    for (const dia of d.diameters) {
      md.push(`- ${tier} 直径 P${dia.petals[0]}–P${dia.petals[1]}: ${dia.cells.join(', ')}`);
    }
  }
  md.push('');
  md.push('## 2. 终盘存在性');
  md.push('');
  md.push('| 难度 | 抽样绘制出的合法终盘种类 | 随机 A/B 方阵满足 C 的比例 |');
  md.push('|---|---:|---:|');
  for (const tier of TIERS) {
    const e = existence[tier];
    md.push(`| ${tier} | ${e.distinctTerminalsDrawn}/${e.drawn} | ${e.plainLatinSatisfyingC}/${e.plainLatinSampled} (${(e.cShareAmongPlain * 100).toFixed(1)}%) |`);
  }
  md.push('');
  md.push('## 3. 解空间对比（A/B vs A/B/C vs A/B/C/Echo）');
  md.push('');
  md.push(`每档抽样 ${SPACE_SAMPLES} 题；计数上界 ${LIMIT}（“≥”表示饱和）。`);
  md.push('');
  md.push('| 难度 | 样本 | 去掉 C 后解更多 | Echo 必要 | 逻辑用到 C | 逻辑可解 | 代表题 线索/A-B/A-BC/A-BCE |');
  md.push('|---|---:|---:|:--:|:--:|:--:|---|');
  for (const tier of TIERS) {
    const s = spaces[tier];
    const ex = s.example;
    const exStr = ex
      ? `${ex.clues} / ${ex.abSolutions} / ${ex.abcSolutions} / ${ex.abcEchoSolutions}`
      : '-';
    md.push(
      `| ${tier} | ${s.samples} | ${s.cReducesSamples}/${s.samples}`
      + ` | ${s.echoAtAllSamples === 0 ? 'N/A' : `${s.echoNecessarySamples}/${s.echoAtAllSamples}`}`
      + ` | ${s.logicUsesCSamples}/${s.samples}`
      + ` | ${s.logicSolvedSamples}/${s.samples}`
      + ` | ${exStr} |`,
    );
  }
  md.push('');
  md.push('说明：A/B/C 的解数在上界内小于 A/B 即记为“去掉 C 后解更多”，即 C 在真实题目上起作用；');
  md.push('高线索数（Hard/Hell）题目因 A-B 与 A-BC 都触顶，用第 2 节的“C 在普通 A/B 方阵中的存留率”作为 C 非冗余的补充证据。');
  md.push('');
  md.push('## 结论');
  md.push('');
  md.push(`- 三条直径均正确取自真实主枝节点：${allDiamOk ? '✓' : '✗'}`);
  md.push(`- 每档均能绘制出充足的合法 C 终盘：${allEnoughTerminals ? '✓' : '✗'}`);
  md.push(`- A/B/C 解空间严格小于 A/B（C 非冗余）：${allCReduces ? '✓' : '✗'}`);
  md.push(`- 加回 Echo 后唯一（Echo 仍必要）：${allEchoNecessary ? '✓' : '✗'}`);
  md.push(`- 分层逻辑求解确实用到规则 C：${cUsedInLogic ? '✓' : '✗'}`);
  md.push(`- 全部样本均可被分层逻辑求解：${allLogicSolved ? '✓' : '✗'}`);
  md.push('');
  fs.writeFileSync(path.join(__dirname, 'rule-c-validation.md'), md.join('\n'));

  console.log(md.join('\n'));
}

main();
