'use strict';

/**
 * Shape Echo - Hard/Hell difficulty evidence (six crystal regions).
 *
 * Generates a fixed sample of the advanced tiers (Hard, Hell by default) with the same layered
 * logic solver the game gates on, and reports the reasoning vector the ladder is judged by:
 *
 *   - advancedStepCount : advanced-layer deductions (subsets, locked candidates, refutations);
 *   - probeCount        : how many of those were outright candidate refutations;
 *   - ruleDSteps        : recorded deductions that came from a crystal region (Rule D);
 *   - basicSolves       : how often the BASIC layer alone finishes it (must be 0 for these tiers);
 *   - deductionsPerCell : recorded reasoning density (scale-free);
 *   - complexity        : a composite that weights the advanced work above raw step count.
 *
 * Usage:  node reports/run-round3-evidence.js [hard,hell] [count] [baseSeed]
 */

const fs = require('node:fs');
const path = require('node:path');
const Gen = require('../solver/generator.js');
const M = require('../solver/metrics.js');

const TIERS = (process.argv[2] || 'hard,hell').split(',').map((s) => s.trim()).filter(Boolean);
const COUNT = Number(process.argv[3]) || 20;
const BASE_SEED = Number(process.argv[4]) || 4200;

const round = (n, d = 2) => Number(n.toFixed(d));

function sample(tier, count, baseSeed) {
  const out = [];
  let seed = baseSeed;
  let guard = 0;
  while (out.length < count && guard < count * 60) {
    const puzzle = Gen.generatePuzzle(tier, seed);
    seed += 1;
    guard += 1;
    if (!puzzle) continue;
    const metrics = M.puzzleMetrics(tier, puzzle);
    out.push({ seed: puzzle.seed, ...metrics });
  }
  return out;
}

const complexity = (r) =>
  (r.advancedStepCount || 0) * 2 + (r.probeCount || 0) * 3 + (r.ruleDSteps || 0) * 1
  + (r.deductionsPerCell || 0) * 10;

function aggregate(list) {
  const n = list.length || 1;
  const avg = (key) => round(list.reduce((s, r) => s + (r[key] || 0), 0) / n);
  const max = (key) => list.reduce((m, r) => Math.max(m, r[key] || 0), 0);
  return {
    samples: list.length,
    avgAdvancedSteps: avg('advancedStepCount'),
    maxAdvancedSteps: max('advancedStepCount'),
    avgProbeCount: avg('probeCount'),
    maxProbeCount: max('probeCount'),
    avgRuleDSteps: avg('ruleDSteps'),
    avgDeductionsPerCell: avg('deductionsPerCell'),
    avgSteps: avg('steps'),
    basicSolvesRatio: round(list.filter((r) => r.basicSolves).length / n, 3),
    advancedRequiredRatio: round(list.filter((r) => r.advancedRequired).length / n, 3),
    avgComplexity: round(list.reduce((s, r) => s + complexity(r), 0) / n),
    maxComplexity: round(Math.max(...list.map(complexity))),
  };
}

function main() {
  const report = { generatedAt: new Date().toISOString(), count: COUNT, baseSeed: BASE_SEED, tiers: {} };
  for (const tier of TIERS) {
    const list = sample(tier, COUNT, BASE_SEED);
    report.tiers[tier] = { aggregate: aggregate(list), samples: list };
  }

  const outDir = path.join(__dirname);
  fs.writeFileSync(path.join(outDir, 'round3-difficulty.json'), JSON.stringify(report, null, 2));

  const lines = ['# Shape Echo - Hard/Hell difficulty evidence (six crystal regions)', '', `samples/tier: ${COUNT}, baseSeed: ${BASE_SEED}`, ''];
  lines.push('| tier | adv steps | probes | rule-D steps | ded/cell | basic solves | complexity |');
  lines.push('|---|---:|---:|---:|---:|---:|---:|');
  for (const tier of TIERS) {
    const a = report.tiers[tier].aggregate;
    lines.push(`| ${tier} | ${a.avgAdvancedSteps} (max ${a.maxAdvancedSteps}) | ${a.avgProbeCount} | ${a.avgRuleDSteps} | ${a.avgDeductionsPerCell} | ${a.basicSolvesRatio} | ${a.avgComplexity} |`);
  }
  lines.push('');
  if (report.tiers.hard && report.tiers.hell) {
    const h = report.tiers.hard.aggregate;
    const hell = report.tiers.hell.aggregate;
    const sep = {
      complexity: round(hell.avgComplexity / (h.avgComplexity || 1), 2),
      advancedSteps: round(hell.avgAdvancedSteps / (h.avgAdvancedSteps || 1), 2),
      probes: round(hell.avgProbeCount / (h.avgProbeCount || 1), 2),
    };
    lines.push(`Hell/Hard ratios: complexity ${sep.complexity}x, advanced steps ${sep.advancedSteps}x, probes ${sep.probes}x`);
    fs.writeFileSync(path.join(outDir, 'round3-difficulty-separation.json'), JSON.stringify(sep, null, 2));
  }
  fs.writeFileSync(path.join(outDir, 'round3-difficulty.md'), lines.join('\n') + '\n');
  console.log(lines.join('\n'));
}

main();
