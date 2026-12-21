'use strict';

/**
 * Shape Echo - Round 3 difficulty evidence.
 *
 * Generates a fixed sample of the advanced tiers (Hard, Hell by default) with the same layered
 * logic solver the game gates on, and reports the reasoning vector the ladder is judged by:
 *
 *   - chainedEchoSteps : Echo exclusions whose relation shares a node with another relation
 *                        (a cross-branch deduction, not a single-relation exclusion);
 *   - maxComponent     : the longest chain of Echo relations linked by shared nodes;
 *   - chainPetalSpan   : how many petals that chain reaches across;
 *   - probeCount       : how many candidate refutations the advanced layer needed;
 *   - basicSolves      : how often the BASIC layer alone finishes it (lower is harder);
 *   - deductionsPerCell: recorded reasoning density (scale-free);
 *   - complexity       : a composite that weights the cross-branch signals above raw step count.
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

function aggregate(list) {
  const n = list.length || 1;
  const avg = (key) => round(list.reduce((s, r) => s + (r[key] || 0), 0) / n);
  const max = (key) => list.reduce((m, r) => Math.max(m, r[key] || 0), 0);
  const complexity = (r) =>
    (r.chainedEchoSteps || 0) * 2 + (r.probeCount || 0) * 3 + (r.maxComponent || 0) * 4
    + (r.chainPetalSpan || 0) * 4 + (r.deductionsPerCell || 0) * 10;
  return {
    samples: list.length,
    avgChainedEchoSteps: avg('chainedEchoSteps'),
    maxChainedEchoSteps: max('chainedEchoSteps'),
    avgMaxComponent: avg('maxComponent'),
    maxMaxComponent: max('maxComponent'),
    avgChainPetalSpan: avg('chainPetalSpan'),
    maxChainPetalSpan: max('chainPetalSpan'),
    avgProbeCount: avg('probeCount'),
    maxProbeCount: max('probeCount'),
    avgDeductionsPerCell: avg('deductionsPerCell'),
    avgSteps: avg('steps'),
    basicSolvesRatio: round(list.filter((r) => r.basicSolves).length / n, 3),
    advancedRequiredRatio: round(list.filter((r) => r.advancedRequired).length / n, 3),
    avgComplexity: round(list.reduce((s, r) => s + complexity(r), 0) / n),
    maxComplexity: max('complexity') && round(Math.max(...list.map(complexity))),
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

  const lines = ['# Shape Echo - Round 3 difficulty evidence', '', `samples/tier: ${COUNT}, baseSeed: ${BASE_SEED}`, ''];
  lines.push('| tier | chained echoes | max chain | petal span | probes | ded/cell | basic solves | complexity |');
  lines.push('|---|---:|---:|---:|---:|---:|---:|---:|');
  for (const tier of TIERS) {
    const a = report.tiers[tier].aggregate;
    lines.push(`| ${tier} | ${a.avgChainedEchoSteps} (max ${a.maxChainedEchoSteps}) | ${a.avgMaxComponent} | ${a.avgChainPetalSpan} | ${a.avgProbeCount} | ${a.avgDeductionsPerCell} | ${a.basicSolvesRatio} | ${a.avgComplexity} |`);
  }
  lines.push('');
  if (report.tiers.hard && report.tiers.hell) {
    const h = report.tiers.hard.aggregate;
    const hell = report.tiers.hell.aggregate;
    const sep = {
      complexity: round(hell.avgComplexity / (h.avgComplexity || 1), 2),
      chainedEchoes: round(hell.avgChainedEchoSteps / (h.avgChainedEchoSteps || 1), 2),
      chain: round(hell.avgMaxComponent / (h.avgMaxComponent || 1), 2),
    };
    lines.push(`Hell/Hard ratios: complexity ${sep.complexity}x, chained echoes ${sep.chainedEchoes}x, chain ${sep.chain}x`);
    fs.writeFileSync(path.join(outDir, 'round3-difficulty-separation.json'), JSON.stringify(sep, null, 2));
  }
  fs.writeFileSync(path.join(outDir, 'round3-difficulty.md'), lines.join('\n') + '\n');
  console.log(lines.join('\n'));
}

main();
