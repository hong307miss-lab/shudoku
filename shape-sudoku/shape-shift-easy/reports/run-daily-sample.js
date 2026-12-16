'use strict';

/**
 * Shape Shift - Easy : daily challenge sample verification.
 *
 * Runs the gated generator across a continuous span of Asia/Tokyo calendar days and reports:
 *   - per-day success, legality, uniqueness,
 *   - the DUAL-NECESSITY gate result (fold needed AND veins needed),
 *   - human-logic difficulty (solvable without guessing) and the rule families used,
 *   - how many candidate clue sets were rejected, and the per-day attempt count,
 *   - generation time,
 *   - duplication: identical puzzles, mirror-equivalent puzzles, and equivalence under the FULL
 *     rule-preserving symmetry group (mirror, digit relabelling, vein reversal and combinations),
 *     with a breakdown of which transform caused each collision,
 *   - a strict release run: the canonical-deduped manifest, reporting failures explicitly.
 *
 * Usage:
 *   node shape-sudoku/shape-shift-easy/reports/run-daily-sample.js [days] [startDate] [difficulty]
 *
 * Defaults: 30 days starting 2026-12-07 on `easy`. Writes reports/daily-sample-<days>d.{json,md}
 * for Easy, and reports/daily-sample-<difficulty>-<days>d.{json,md} for any other level, so a Medium
 * run never overwrites the Easy baseline.
 */

const fs = require('node:fs');
const path = require('node:path');

const { modelFor } = require('../solver/model.js');
const daily = require('../generator/daily.js');
const manifest = require('../generator/manifest.js');
const G = require('../generator/shape-shift-generator.js');

const EASY_MODEL = modelFor('easy');

const DAYS = Number(process.argv[2] || 30);
const START = process.argv[3] || '2026-12-07';
const DIFFICULTY = process.argv[4] || 'easy';
const REPORT_DIR = __dirname;

/**
 * Round-2 metric, kept for continuity: collapse only the mirror + complement transform, which is
 * the equivalence the original study measured.
 */
function mirrorComplementSignature(givens, model = EASY_MODEL) {
  const entries = Object.entries(givens).sort();
  const original = entries.map(([id, v]) => `${id}=${v}`).join(',');
  const mirrored = entries
    .map(([id, v]) => `${id[0] === 'L' ? 'R' : 'L'}${id.slice(1)}=${model.FOLD_SUM - v}`)
    .sort()
    .join(',');
  return original < mirrored ? original : mirrored;
}

/** Sequential scan: which earlier day (if any) each day is equivalent to, and via which transform. */
function equivalenceScan(rows, model = EASY_MODEL) {
  const kinds = {};
  const collisions = [];
  for (let i = 0; i < rows.length; i += 1) {
    for (let j = 0; j < i; j += 1) {
      const kind = model.equivalenceKind(rows[i].givens, rows[j].givens);
      if (kind !== null) {
        kinds[kind] = (kinds[kind] || 0) + 1;
        collisions.push({ date: rows[i].date, earlier: rows[j].date, kind });
        break;
      }
    }
  }
  return { kinds, collisions };
}

function runSpan(days, startDate, difficulty = 'easy') {
  const rows = [];
  let dateKey = startDate;
  const wallStart = Date.now();
  // The level's own generation parameters: the sample re-checks the difficulty floor (Medium's
  // minimum recorded deduction count) rather than trusting the generator to have applied it.
  const profile = G.profileFor(difficulty);
  const minSteps = profile.minSteps || 0;
  // The level's own rule model: clue serialisation, symmetry equivalence and the fold constant all
  // differ between Easy (12 cells, fold 7) and Medium (16 cells, fold 9).
  const model = modelFor(difficulty);

  for (let i = 0; i < days; i += 1) {
    const first = daily.dailyPuzzle(dateKey, { difficulty });
    // Regenerate to prove the day is stable ("refresh cannot yield a second puzzle").
    const second = daily.dailyPuzzle(dateKey, { difficulty });
    const stable = JSON.stringify(first.puzzle && first.puzzle.givens) === JSON.stringify(second.puzzle && second.puzzle.givens);

    const p = first.puzzle;
    const meetsFloor = Boolean(p && p.logic.solved && p.logic.stepCount >= minSteps);
    const ok = Boolean(first.ok && p && p.legal && p.unique && p.gate.pass && p.logic.solved && meetsFloor && stable);

    let reason = null;
    if (!first.ok) reason = first.reason;
    else if (!stable) reason = 'unstable-same-day';
    else if (!p.legal) reason = 'illegal-clues';
    else if (!p.unique) reason = `not-unique(${p.solutions})`;
    else if (!p.gate.pass) reason = `gate-failed(noFolds=${p.gate.noFolds},noVeins=${p.gate.noVeins})`;
    else if (!p.logic.solved) reason = 'needs-guessing';
    else if (p.logic.stepCount < minSteps) reason = `below-difficulty-floor(${p.logic.stepCount}<${minSteps})`;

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
      signature: p ? model.serializeGivens(p.givens) : null,
      canonical: p ? mirrorComplementSignature(p.givens, model) : null,
      canonicalStrict: p ? model.canonicalSignature(p.givens) : null,
      givens: p ? p.givens : null,
      reason,
    });

    dateKey = daily.nextDateKey(dateKey);
  }

  const wallMs = Date.now() - wallStart;
  const failures = rows.filter((r) => !r.ok);
  const signatures = rows.map((r) => r.signature);
  const canonicals = rows.map((r) => r.canonical);
  const strictCanonicals = rows.map((r) => r.canonicalStrict);
  const distinctSignatures = new Set(signatures);
  const distinctCanonicals = new Set(canonicals);
  const distinctStrictCanonicals = new Set(strictCanonicals);

  const sum = (fn) => rows.reduce((a, r) => a + fn(r), 0);
  const max = (fn) => rows.reduce((a, r) => Math.max(a, fn(r)), 0);

  const scan = equivalenceScan(rows.filter((r) => r.givens), model);
  const strictRun = manifest.buildManifest({ startDate, days, difficulty });

  return {
    days,
    startDate,
    difficulty,
    difficultyFloor: minSteps,
    endDate: rows[rows.length - 1].date,
    timezone: daily.TIME_ZONE,
    ruleVersion: manifest.ruleVersionFor(difficulty),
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
    // strict (full rule-preserving symmetry group) diagnostics
    distinctStrictCanonicals: distinctStrictCanonicals.size,
    strictEquivalentDays: rows.length - distinctStrictCanonicals.size,
    equivalenceKinds: scan.kinds,
    equivalenceCollisions: scan.collisions.slice(0, 20),
    // strict release run: canonical dedup with an explicit failure report
    strictRun: {
      entryCount: strictRun.entryCount,
      uniqueCanonicals: strictRun.uniqueCanonicals,
      failures: strictRun.failures.length,
      failureList: strictRun.failures.slice(0, 10),
      equivalence: strictRun.equivalence,
    },
    failureReasons: failures.map((r) => ({ date: r.date, reason: r.reason })),
    rows,
  };
}

function toMarkdown(report) {
  const pct = (x) => `${(x * 100).toFixed(2)}%`;
  const lines = [];
  lines.push(`# Shape Shift \u2013 ${report.difficulty} : daily challenge sample verification`);
  lines.push('');
  lines.push(`- Time zone: \`${report.timezone}\``);
  lines.push(`- Difficulty: \`${report.difficulty}\``);
  lines.push(`- ID template: \`shape-shift-${report.difficulty}-YYYY-MM-DD\``);
  lines.push(`- Rule version: \`${report.ruleVersion}\``);
  lines.push(`- Difficulty floor (min recorded deductions): ${report.difficultyFloor}`);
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
  lines.push('');
  lines.push('## Duplication (raw single-salt day stream, before cross-day dedup)');
  lines.push('');
  lines.push('These counts describe `daily.dailyPuzzle` taken **one day at a time, in isolation** (a single');
  lines.push('salt, no memory of earlier days). They are diagnostics for the generator, not the published');
  lines.push('calendar: the list a player actually receives is de-duplicated (see the strict release run');
  lines.push('below), which is the figure that has to clear the "no repeat" bar.');
  lines.push('');
  lines.push('| metric | value |');
  lines.push('| --- | --- |');
  lines.push(`| distinct payloads | ${report.distinctPayloads} / ${report.days} |`);
  lines.push(`| duplicate payload days | ${report.duplicatePayloadDays} |`);
  lines.push(`| distinct up to mirror symmetry (round-2 metric) | ${report.distinctUpToMirror} / ${report.days} |`);
  lines.push(`| mirror-equivalent days (round-2 metric) | ${report.mirrorEquivalentDays} |`);
  lines.push(`| distinct up to the FULL symmetry group | ${report.distinctStrictCanonicals} / ${report.days} |`);
  lines.push(`| days equivalent to an earlier day (full group) | ${report.strictEquivalentDays} |`);
  lines.push('');
  lines.push('Equivalence kinds (a day equivalent to an earlier day, by transform):');
  lines.push('');
  const kinds = Object.entries(report.equivalenceKinds);
  if (kinds.length === 0) lines.push('- none');
  else for (const [kind, count] of kinds) lines.push(`- \`${kind}\`: ${count}`);
  lines.push('');
  lines.push('## Strict release run (the published, de-duplicated calendar)');
  lines.push('');
  lines.push('This is the caliber the UI serves, through the frozen `ui/daily-manifest*.js` snapshot. The same');
  lines.push('canonical-deduped list, one entry per day, no repeat; a day that cannot be filled without');
  lines.push('repeating is reported, never silently duplicated.');
  lines.push('');
  lines.push('| metric | value |');
  lines.push('| --- | --- |');
  lines.push(`| published entries | ${report.strictRun.entryCount} / ${report.days} |`);
  lines.push(`| distinct canonical signatures | ${report.strictRun.uniqueCanonicals} |`);
  lines.push(`| unfillable days (reported, never repeated) | ${report.strictRun.failures} |`);
  lines.push('');
  const replaced = Object.entries(report.strictRun.equivalence);
  if (replaced.length > 0) {
    lines.push('Naive stream collisions the strict dedup replaced:');
    lines.push('');
    for (const [kind, count] of replaced) lines.push(`- \`${kind}\`: ${count}`);
    lines.push('');
  }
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
  // Easy keeps its historical filename; other levels are prefixed so a Medium run never clobbers it.
  const stamp = report.difficulty === 'easy' ? `${report.days}d` : `${report.difficulty}-${report.days}d`;
  const jsonPath = path.join(REPORT_DIR, `daily-sample-${stamp}.json`);
  const mdPath = path.join(REPORT_DIR, `daily-sample-${stamp}.md`);
  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2));
  fs.writeFileSync(mdPath, toMarkdown(report));
  return { jsonPath, mdPath };
}

if (require.main === module) {
  const report = runSpan(DAYS, START, DIFFICULTY);
  const { jsonPath, mdPath } = write(report);
  console.log(
    `difficulty=${report.difficulty} days=${report.days} publishable=${report.publishable} failures=${report.failures} ` +
      `dualNecessity=${(report.dualNecessityPassRate * 100).toFixed(1)}% logic=${(report.logicDifficultyPassRate * 100).toFixed(1)}% ` +
      `rejections=${report.rejectionsTotal} maxAttempts=${report.maxAttempts} fallbackDays=${report.fallbackDays} ` +
      `distinct=${report.distinctPayloads} distinctMirror=${report.distinctUpToMirror} distinctStrict=${report.distinctStrictCanonicals} ` +
      `avgSteps=${report.avgSteps} givens=${report.givenCountMin}-${report.givenCountMax} ` +
      `strictFailures=${report.strictRun.failures} elapsed=${report.elapsedTotalMs}ms`,
  );
  console.log(`written: ${path.relative(process.cwd(), mdPath)} and ${path.relative(process.cwd(), jsonPath)}`);
}

module.exports = { mirrorComplementSignature, equivalenceScan, runSpan, toMarkdown, write };
