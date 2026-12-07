'use strict';

/**
 * Shape Shift - Easy : daily challenge sample verification (round 2).
 *
 * Runs the gated generator across a continuous span of Asia/Tokyo calendar days and reports:
 *   - per-day success, legality, uniqueness,
 *   - the DUAL-NECESSITY gate result (fold needed AND veins needed),
 *   - human-logic difficulty (solvable without guessing) and the rule families used,
 *   - how many candidate clue sets were rejected, and the per-day attempt count,
 *   - generation time,
 *   - duplication: identical puzzles and puzzles that are mirror-equivalent to another day's,
 *   - how many days are actually publishable.
 *
 * Usage:
 *   node shape-sudoku/shape-shift-easy/reports/run-daily-sample.js [days] [startDate]
 *
 * Defaults: 30 days starting 2026-12-07. Writes reports/daily-sample-<days>d.{json,md}.
 */

const fs = require('node:fs');
const path = require('node:path');

const S = require('../solver/shape-shift.js');
const daily = require('../generator/daily.js');

const DAYS = Number(process.argv[2] || 30);
const START = process.argv[3] || '2026-12-07';
const REPORT_DIR = __dirname;

/**
 * Canonical signature of a clue set, reduced under the board's mirror symmetry.
 * The map L_i <-> R_i with v -> 7 - v preserves rules A, B and C, so a puzzle and its mirror are
 * the same puzzle to a player; collapsing them is how duplicate content is measured.
 */
function canonicalSignature(givens) {
  const entries = Object.entries(givens).sort();
  const original = entries.map(([id, v]) => `${id}=${v}`).join(',');
  const mirrored = entries
    .map(([id, v]) => `${id[0] === 'L' ? 'R' : 'L'}${id.slice(1)}=${S.FOLD_SUM - v}`)
    .sort()
    .join(',');
  return original < mirrored ? original : mirrored;
}

function runSpan(days, startDate) {
  const rows = [];
  let dateKey = startDate;
  const wallStart = Date.now();

  for (let i = 0; i < days; i += 1) {
    const first = daily.dailyPuzzle(dateKey);
    // Regenerate to prove the day is stable ("refresh cannot yield a second puzzle").
    const second = daily.dailyPuzzle(dateKey);
    const stable = JSON.stringify(first.puzzle && first.puzzle.givens) === JSON.stringify(second.puzzle && second.puzzle.givens);

    const p = first.puzzle;
    const ok = Boolean(first.ok && p && p.legal && p.unique && p.gate.pass && p.logic.solved && stable);

    let reason = null;
    if (!first.ok) reason = first.reason;
    else if (!stable) reason = 'unstable-same-day';
    else if (!p.legal) reason = 'illegal-clues';
    else if (!p.unique) reason = `not-unique(${p.solutions})`;
    else if (!p.gate.pass) reason = `gate-failed(noFolds=${p.gate.noFolds},noVeins=${p.gate.noVeins})`;
    else if (!p.logic.solved) reason = 'needs-guessing';

    rows.push({
      date: dateKey,
      id: first.id,
      seed: first.seed,
      ok,
      stable,
      legal: p ? p.legal : false,
      unique: p ? p.unique : false,
      gatePass: p ? p.gate.pass : false,
      noFolds: p ? p.gate.noFolds : 0,
      noVeins: p ? p.gate.noVeins : 0,
      solvedByLogic: p ? p.logic.solved : false,
      usedFold: p ? p.logic.usedRuleB : false,
      usedVeins: p ? p.logic.usedRuleC : false,
      stepCount: p ? p.logic.stepCount : 0,
      givenCount: p ? p.givenCount : 0,
      attempts: p ? p.attempts : 0,
      rejections: p ? p.rejections : 0,
      usedFallback: p ? p.usedFallback : false,
      elapsedMs: first.elapsedMs || 0,
      signature: p ? JSON.stringify(p.givens) : null,
      canonical: p ? canonicalSignature(p.givens) : null,
      reason,
    });

    dateKey = daily.nextDateKey(dateKey);
  }

  const wallMs = Date.now() - wallStart;
  const failures = rows.filter((r) => !r.ok);
  const signatures = rows.map((r) => r.signature);
  const canonicals = rows.map((r) => r.canonical);
  const distinctSignatures = new Set(signatures);
  const distinctCanonicals = new Set(canonicals);

  const sum = (fn) => rows.reduce((a, r) => a + fn(r), 0);
  const max = (fn) => rows.reduce((a, r) => Math.max(a, fn(r)), 0);

  return {
    days,
    startDate,
    endDate: rows[rows.length - 1].date,
    timezone: daily.TIME_ZONE,
    success: rows.length - failures.length,
    failures: failures.length,
    failureRate: rows.length ? failures.length / rows.length : 0,
    // round-2 metrics
    dualNecessityPassRate: rows.length ? rows.filter((r) => r.gatePass).length / rows.length : 0,
    logicDifficultyPassRate: rows.length ? rows.filter((r) => r.solvedByLogic).length / rows.length : 0,
    stableRate: rows.length ? rows.filter((r) => r.stable).length / rows.length : 0,
    publishable: rows.filter((r) => r.ok).length,
    rejectionsTotal: sum((r) => r.rejections),
    maxAttempts: max((r) => r.attempts),
    avgAttempts: rows.length ? +(sum((r) => r.attempts) / rows.length).toFixed(2) : 0,
    fallbackDays: rows.filter((r) => r.usedFallback).length,
    elapsedTotalMs: wallMs,
    elapsedAvgMs: rows.length ? +(sum((r) => r.elapsedMs) / rows.length).toFixed(2) : 0,
    elapsedMaxMs: max((r) => r.elapsedMs),
    avgSteps: rows.length ? +(sum((r) => r.stepCount) / rows.length).toFixed(1) : 0,
    givenCountMin: Math.min(...rows.map((r) => r.givenCount)),
    givenCountMax: Math.max(...rows.map((r) => r.givenCount)),
    distinctPayloads: distinctSignatures.size,
    duplicatePayloadDays: rows.length - distinctSignatures.size,
    distinctUpToMirror: distinctCanonicals.size,
    mirrorEquivalentDays: rows.length - distinctCanonicals.size,
    failureReasons: failures.map((r) => ({ date: r.date, reason: r.reason })),
    rows,
  };
}

function toMarkdown(report) {
  const pct = (x) => `${(x * 100).toFixed(2)}%`;
  const lines = [];
  lines.push(`# Shape Shift \u2013 Easy : daily challenge sample verification (round 2)`);
  lines.push('');
  lines.push(`- Time zone: \`${report.timezone}\``);
  lines.push(`- ID template: \`shape-shift-easy-YYYY-MM-DD\``);
  lines.push(`- Span: ${report.startDate} \u2192 ${report.endDate} (${report.days} days)`);
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push('| metric | value |');
  lines.push('| --- | --- |');
  lines.push(`| days | ${report.days} |`);
  lines.push(`| publishable (all checks passed) | ${report.publishable} |`);
  lines.push(`| failures | ${report.failures} |`);
  lines.push(`| failure rate | ${pct(report.failureRate)} |`);
  lines.push(`| dual-necessity pass rate | ${pct(report.dualNecessityPassRate)} |`);
  lines.push(`| human-logic (no guessing) pass rate | ${pct(report.logicDifficultyPassRate)} |`);
  lines.push(`| same-day stability rate | ${pct(report.stableRate)} |`);
  lines.push(`| total rejected candidates | ${report.rejectionsTotal} |`);
  lines.push(`| max attempts in one day | ${report.maxAttempts} |`);
  lines.push(`| average attempts per day | ${report.avgAttempts} |`);
  lines.push(`| days that needed the deterministic fallback | ${report.fallbackDays} |`);
  lines.push(`| generation time (total / avg / max) | ${report.elapsedTotalMs} ms / ${report.elapsedAvgMs} ms / ${report.elapsedMaxMs} ms |`);
  lines.push(`| average logic steps | ${report.avgSteps} |`);
  lines.push(`| givens range | ${report.givenCountMin}\u2013${report.givenCountMax} |`);
  lines.push(`| distinct payloads | ${report.distinctPayloads} / ${report.days} |`);
  lines.push(`| duplicate payload days | ${report.duplicatePayloadDays} |`);
  lines.push(`| distinct up to mirror symmetry | ${report.distinctUpToMirror} / ${report.days} |`);
  lines.push(`| mirror-equivalent days | ${report.mirrorEquivalentDays} |`);
  lines.push('');
  if (report.failures > 0) {
    lines.push('## Failures');
    lines.push('');
    lines.push('| date | reason |');
    lines.push('| --- | --- |');
    for (const f of report.failureReasons) lines.push(`| ${f.date} | ${f.reason} |`);
    lines.push('');
  } else {
    lines.push('No failures: every day generated a legal, unique, gate-passing, guess-free puzzle.');
    lines.push('');
  }
  lines.push('## Per-day detail');
  lines.push('');
  lines.push('| # | date | puzzle id | givens | noFold | noVein | gate | logic | usedB | usedC | attempts | rej | ms | ok |');
  lines.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  report.rows.forEach((r, i) => {
    lines.push(
      `| ${i + 1} | ${r.date} | ${r.id} | ${r.givenCount} | ${r.noFolds} | ${r.noVeins} | ${r.gatePass} | ${r.solvedByLogic} | ${r.usedFold} | ${r.usedVeins} | ${r.attempts} | ${r.rejections} | ${r.elapsedMs} | ${r.ok ? '\u2705' : '\u274c'} |`,
    );
  });
  lines.push('');
  return lines.join('\n');
}

function write(report) {
  const stamp = `${report.days}d`;
  const jsonPath = path.join(REPORT_DIR, `daily-sample-${stamp}.json`);
  const mdPath = path.join(REPORT_DIR, `daily-sample-${stamp}.md`);
  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2));
  fs.writeFileSync(mdPath, toMarkdown(report));
  return { jsonPath, mdPath };
}

if (require.main === module) {
  const report = runSpan(DAYS, START);
  const { jsonPath, mdPath } = write(report);
  console.log(
    `days=${report.days} publishable=${report.publishable} failures=${report.failures} ` +
      `dualNecessity=${(report.dualNecessityPassRate * 100).toFixed(1)}% logic=${(report.logicDifficultyPassRate * 100).toFixed(1)}% ` +
      `rejections=${report.rejectionsTotal} maxAttempts=${report.maxAttempts} fallbackDays=${report.fallbackDays} ` +
      `distinct=${report.distinctPayloads} distinctMirror=${report.distinctUpToMirror} elapsed=${report.elapsedTotalMs}ms`,
  );
  console.log(`written: ${path.relative(process.cwd(), mdPath)} and ${path.relative(process.cwd(), jsonPath)}`);
}

module.exports = { canonicalSignature, runSpan, toMarkdown, write };
