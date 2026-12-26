'use strict';

/**
 * Shape Echo - the OFFLINE bank builder.
 *
 * This is the only place in the whole product where the expensive search runs. It builds, once per
 * release, the two frozen data files the game ships:
 *
 *   data/daily-bank.json    one gate-passing puzzle per (tier, Tokyo calendar day) for a whole
 *                           season (400 days by default), strictly deduplicated by canonical form,
 *                           each entry carrying its own rule version so a future generator change
 *                           can never silently re-issue a shipped day;
 *   data/freeplay-pool.json a bounded pool of distinct gate-passing Free Play candidates per tier,
 *                           excluding every reserved daily canonical (and its symmetry images), so
 *                           Free Play can never hand the player a daily's puzzle.
 *
 * Both files are pure data (no answer key is stored: a puzzle's solution is unique, so a complete,
 * rule-holding board IS the answer and the game never needs to see it). Neither is served raw to a
 * browser - the daily bank is read by the min read-only endpoint, which only ever returns a single,
 * already-published day.
 *
 * Deterministic: a release cut with the same start date and seeds always produces byte-identical
 * files, so "the same day's puzzle" is a property of the data, not of storage.
 *
 * Usage:
 *   node reports/build-banks.js [--start=2027-01-01] [--days=400] [--freeplay=60]
 *                               [--out=shape-sudoku/shape-echo/data]
 *                               [--tiers=beginner,easy,medium,hard,hell]
 *                               [--merge] [--freeplay-only]
 *
 * `--merge` re-freezes ONLY the named tiers into an already-shipped release, leaving every other
 * tier's entries byte-for-byte as they were (so re-laying one tier never re-issues another tier's
 * shipped day). Pass the release's own `--start` / `--days` so the named tiers stay aligned.
 *
 * `--freeplay-only` (implies reading the existing release) rebuilds ONLY the Free Play pool of the
 * named tiers and leaves every tier's daily bank untouched - so growing the pool reuses the frozen
 * daily puzzles instead of re-deriving 400 days of them.
 *
 * RESUME. The daily pass checkpoints each tier every 25 days under `reports/.bank-progress/`. If a
 * run dies mid-season, re-run the same command and the tier continues from its checkpoint instead of
 * recomputing the days it had already resolved.
 */

const fs = require('node:fs');
const path = require('node:path');

const G = require('../solver/geometry.js');
const S = require('../solver/solver.js');
const Daily = require('../solver/daily.js');
const Diff = require('../solver/difficulty.js');

/**
 * The release's FAMILY root: the store namespace every tier shares. A tier whose own rule version
 * moved OFF the family release tag (`<tier>-regions-v1`) carries its OWN root instead, so a tier
 * re-laid under fresh rules gets a fresh save namespace and can never collide with - or reinterpret -
 * records written under the family root. Hell was re-laid as V2, so it carries `shape-echo-hell-
 * regions-v2`; every other tier is unchanged and keeps the family root. The file keeps
 * `ruleVersionRoot` as the family root and records the per-tier map in `tierRuleVersionRoot`.
 */
const FAMILY_ROOT = 'shape-echo-regions-v1';
const tierRoot = (tier, ruleVersion) => (ruleVersion === `shape-echo-${tier}-regions-v1` ? FAMILY_ROOT : ruleVersion);

/* ------------------------------ args ------------------------------ */

/**
 * The season's first day is a RELEASE CONFIGURATION, never a stale hardcoded past day: unless the
 * cut passes `--start=`, the season opens on the day the build runs (in the challenge time zone), so
 * the shipped 400-day window always covers live calendar days.
 */
function releaseStartDate(timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const get = (type) => parts.find((p) => p.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function parseArgs(argv) {
  const out = {
    start: releaseStartDate(Daily.TIME_ZONE),
    days: Daily.DEFAULT_DAYS,
    freeplay: 60,
    out: path.join(__dirname, '..', 'data'),
    tiers: G.TIER_ORDER.slice(),
    merge: false,
    freeplayOnly: false,
    leadin: false,
  };
  for (const arg of argv.slice(2)) {
    const m = /^--([a-zA-Z-]+)=?(.*)$/.exec(arg);
    if (!m) continue;
    const [, key, value] = m;
    if (key === 'start') out.start = value;
    else if (key === 'days') out.days = Number(value);
    else if (key === 'freeplay') out.freeplay = Number(value);
    else if (key === 'out') out.out = path.resolve(value);
    else if (key === 'tiers') out.tiers = value.split(',').map((s) => s.trim()).filter(Boolean);
    else if (key === 'merge') out.merge = value === '' || value === 'true' || value === '1';
    else if (key === 'freeplay-only') out.freeplayOnly = value === '' || value === 'true' || value === '1';
    else if (key === 'leadin') out.leadin = value === '' || value === 'true' || value === '1';
  }
  if (out.freeplayOnly) out.merge = true; // reusing the shipped bank is the whole point
  if (out.leadin) out.merge = true; // lead-ins extend the shipped bank, they never rebuild it
  return out;
}

const cfg = parseArgs(process.argv);

/** Keep only what the game and the endpoint need: no generator-only `meta`, no bulky trace. */
function slimLogic(logic) {
  return logic
    ? {
      solved: logic.solved,
      layer: logic.layer,
      stepCount: logic.stepCount,
      regionStepCount: logic.regionStepCount,
      probeCount: logic.probeCount,
      advancedStepCount: logic.advancedStepCount,
      usedRuleD: logic.usedRuleD,
    }
    : null;
}

/**
 * One sub-level of a day. The rung's clue set is NOT stored: it is the base clue set plus `revealed`
 * known cells out of the day's single answer key, so the client reconstructs it exactly.
 */
function slimLevel(level) {
  return {
    difficultyId: level.difficultyId,
    level: level.level,
    id: level.id,
    ruleVersion: level.ruleVersion,
    revealed: level.revealed,
    givenCount: level.givenCount,
    unique: level.unique,
    dNecessary: level.dNecessary,
    logic: slimLogic(level.logic),
  };
}

function slimLevels(levels) {
  if (!levels) return undefined;
  const out = {};
  for (const key of Object.keys(levels)) out[key] = slimLevel(levels[key]);
  return out;
}

function slimEntry(entry) {
  return {
    id: entry.id,
    dateKey: entry.dateKey,
    tier: entry.tier,
    ruleVersion: entry.ruleVersion,
    seed: entry.seed,
    salt: entry.salt,
    canonical: entry.canonical,
    givens: entry.givens,
    givenCount: entry.givenCount,
    unique: entry.unique,
    dNecessary: entry.dNecessary,
    logic: slimLogic(entry.logic),
    levels: slimLevels(entry.levels),
  };
}

function slimPoolEntry(entry) {
  return {
    id: entry.id,
    tier: entry.tier,
    seed: entry.seed,
    canonical: entry.canonical,
    givens: entry.givens,
    givenCount: entry.givenCount,
    unique: entry.unique,
    dNecessary: entry.dNecessary,
    levels: slimLevels(entry.levels),
  };
}

/* ------------------------------ run ------------------------------ */

/**
 * How many pre-season bases a sub-levelled tier keeps. A day's easier rungs (Level 2 / Level 1) draw
 * on an EARLIER day's base, so a season that opens cold has no earlier base for its first one or two
 * days and would have to repeat the day's own answer. Two lead-ins give the head exactly the two it
 * needs, so every SERVED day - the first included - carries three rungs with three distinct answers.
 */
const LEADIN_DAYS = 2;

/**
 * `--leadin` (which implies reading the shipped release) freezes the pre-season lead-in bases of the
 * named sub-levelled tiers into an already-shipped bank, leaving every served day byte-for-byte as it
 * was. A lead-in is an ordinary day RECORD (its own id, canonical, clue set and sub-levels) dated
 * before the season's `startDate`; it is only ever used as a SOURCE for an earlier rung, so it is
 * never advertised as a challenge of its own. Its answer is kept distinct from the season head's, and
 * the lead-ins are kept distinct from one another, so the head days cannot collide.
 */
function runLeadIn(cfg) {
  const bankPath = path.join(cfg.out, 'daily-bank.json');
  const poolPath = path.join(cfg.out, 'freeplay-pool.json');
  if (!fs.existsSync(bankPath) || !fs.existsSync(poolPath)) {
    throw new Error('--leadin needs an existing release (daily-bank.json + freeplay-pool.json) to extend');
  }
  const bank = JSON.parse(fs.readFileSync(bankPath, 'utf8'));
  const pool = JSON.parse(fs.readFileSync(poolPath, 'utf8'));

  let allOk = true;
  for (const tier of cfg.tiers) {
    if (!Diff.hasSublevels(tier)) {
      process.stdout.write(`[${tier}] single rung, no lead-in needed\n`);
      continue;
    }
    const series = bank.tiers[tier];
    if (!series) throw new Error(`--leadin: no existing daily bank for tier ${tier}`);

    const t0 = Date.now();
    process.stdout.write(`[${tier}] lead-in ${LEADIN_DAYS}d before ${bank.startDate} ... `);

    // Never re-use a shipped clue set (daily or Free Play) as a lead-in.
    const avoid = new Set(series.entries.map((e) => e.canonical));
    for (const e of (pool.tiers[tier] && pool.tiers[tier].entries) || []) avoid.add(e.canonical);

    // Forbid the answers the first served days already own, so a head day's rungs stay three boards.
    const avoidSolutions = new Set();
    for (let d = 0; d < Math.min(3, series.entries.length); d += 1) {
      const found = S.solve(tier, series.entries[d].givens, { limit: 1 });
      if (found.length) avoidSolutions.add(Daily.solutionKey(found[0]));
    }

    const startDate = Daily.addDays(bank.startDate, -LEADIN_DAYS);
    const lead = Daily.buildDailySeries({ startDate, days: LEADIN_DAYS, tier, avoid, avoidSolutions });
    const verify = Daily.verifySeries(lead);
    bank.tiers[tier].leadIn = lead.entries.map(slimEntry);
    process.stdout.write(`ok=${verify.ok} (${lead.entryCount}/${LEADIN_DAYS}, ${((Date.now() - t0) / 1000).toFixed(1)}s)\n`);
    if (!verify.ok) {
      allOk = false;
      console.log(verify.problems);
    }
  }

  bank.generatedAt = new Date().toISOString();
  bank.tierRuleVersionRoot = {};
  for (const tier of Object.keys(bank.tiers)) {
    bank.tierRuleVersionRoot[tier] = tierRoot(tier, bank.tiers[tier].ruleVersion);
  }
  fs.writeFileSync(bankPath, JSON.stringify(bank));

  const summary = { leadin: true, start: bank.startDate, days: bank.days, leadInDays: LEADIN_DAYS, tiers: {}, ok: allOk };
  for (const tier of cfg.tiers) {
    if (bank.tiers[tier] && bank.tiers[tier].leadIn) summary.tiers[tier] = bank.tiers[tier].leadIn.length;
  }
  console.log('\n' + JSON.stringify(summary));
  if (!allOk) process.exitCode = 1;
}

function main() {
  if (cfg.leadin) {
    runLeadIn(cfg);
    return;
  }

  fs.mkdirSync(cfg.out, { recursive: true });

  const bankPath = path.join(cfg.out, 'daily-bank.json');
  const poolPath = path.join(cfg.out, 'freeplay-pool.json');

  // `--merge` re-freezes ONLY the named tiers into an already-shipped release: every other tier's
  // entries stay exactly as they were, so re-laying one tier never re-issues another tier's shipped
  // day. A plain run writes the whole file from scratch.
  const existing = cfg.merge && fs.existsSync(bankPath) && fs.existsSync(poolPath)
    ? { bank: JSON.parse(fs.readFileSync(bankPath, 'utf8')), pool: JSON.parse(fs.readFileSync(poolPath, 'utf8')) }
    : null;

  const bank = existing ? existing.bank : {
    ruleVersionRoot: FAMILY_ROOT,
    timeZone: Daily.TIME_ZONE,
    startDate: cfg.start,
    days: cfg.days,
    sublevels: Diff.SUBLEVELS,
    levelTargets: Diff.LEVEL_TARGETS,
    difficultyOrder: Diff.DIFFICULTY_ORDER,
    tiers: {},
  };
  const pool = existing ? existing.pool : {
    timeZone: Daily.TIME_ZONE,
    sublevels: Diff.SUBLEVELS,
    tiers: {},
  };
  bank.generatedAt = new Date().toISOString();
  pool.generatedAt = bank.generatedAt;

  const startedAll = Date.now();
  const progressDir = path.join(__dirname, '.bank-progress');

  // Persist the two files after every tier, so an interrupted multi-tier run keeps the tiers it
  // already finished (re-run with the missing tiers, or `--merge`, to complete the rest).
  const flush = () => {
    bank.tierRuleVersionRoot = {};
    for (const tier of Object.keys(bank.tiers)) {
      bank.tierRuleVersionRoot[tier] = tierRoot(tier, bank.tiers[tier].ruleVersion);
    }
    fs.writeFileSync(bankPath, JSON.stringify(bank));
    fs.writeFileSync(poolPath, JSON.stringify(pool));
  };

  for (const tier of cfg.tiers) {
    const t0 = Date.now();

    // The reserved canonicals are always the tier's OFFICIAL daily canonicals. In `--freeplay-only`
    // mode the daily bank is reused as-is; otherwise the tier's season is (re)built with a resume
    // checkpoint so a crash never forces the days it already resolved to be recomputed.
    let reserved;
    if (cfg.freeplayOnly) {
      if (!bank.tiers[tier]) throw new Error(`--freeplay-only: no existing daily bank for tier ${tier}`);
      reserved = new Set(bank.tiers[tier].entries.map((e) => e.canonical));
      process.stdout.write(`[${tier}] free play ${cfg.freeplay} (reusing ${bank.tiers[tier].entryCount}-day daily bank) ... `);
    } else {
      process.stdout.write(`[${tier}] daily ${cfg.days}d ... `);
      fs.mkdirSync(progressDir, { recursive: true });
      const progressFile = path.join(progressDir, `daily-${tier}.json`);
      let resume = [];
      if (fs.existsSync(progressFile)) {
        try {
          const j = JSON.parse(fs.readFileSync(progressFile, 'utf8'));
          if (j.startDate === cfg.start && j.days === cfg.days) resume = j.entries || [];
        } catch (_) { resume = []; }
      }
      if (resume.length > 0) process.stdout.write(`(resuming from day ${resume.length + 1}) `);
      const progress = {
        resume,
        save: (entries, done) => fs.writeFileSync(progressFile, JSON.stringify({ startDate: cfg.start, days: cfg.days, done, entries })),
      };
      const series = Daily.buildDailySeries({ startDate: cfg.start, days: cfg.days, tier, progress });
      const verify = Daily.verifySeries(series);
      bank.tiers[tier] = {
        ruleVersion: series.ruleVersion,
        entryCount: series.entryCount,
        uniqueCanonicals: series.uniqueCanonicals,
        failures: series.failures,
        verified: verify.ok,
        problems: verify.problems,
        entries: series.entries.map(slimEntry),
      };
      reserved = new Set(series.entries.map((e) => e.canonical));
      process.stdout.write(`ok=${verify.ok} (${series.entryCount}/${cfg.days}, ${((Date.now() - t0) / 1000).toFixed(1)}s) | free play ${cfg.freeplay} ... `);
      if (fs.existsSync(progressFile)) fs.rmSync(progressFile); // season complete: drop the checkpoint
    }

    const t1 = Date.now();
    // Every difficulty RUNG gets its OWN independent pool. A sub-levelled tier carries `rungs`
    // DISJOINT blocks of `freeplay` bases - block L is the pool rung L draws on - so no two rungs of
    // a tier can ever hand the player the same puzzle (Level 1 / 2 / 3 are separate challenges, not
    // one board at three reveal depths). A single-rung tier carries one block. Deterministic: the
    // first `freeplay` bases are the block rung 1 serves, the next the block rung 2 serves, and so on.
    const rungs = Diff.SUBLEVELS[tier] || 1;
    const free = Daily.buildFreePlayPool({
      tier,
      count: cfg.freeplay * rungs,
      baseSeed: 50000 + G.TIER_ORDER.indexOf(tier) * 7919,
      exclude: reserved,
    });
    pool.tiers[tier] = {
      ruleVersion: free.ruleVersion,
      sublevels: rungs,
      perLevel: cfg.freeplay,
      count: free.count,
      entries: free.entries.map(slimPoolEntry),
    };
    process.stdout.write(`${free.count}/${cfg.freeplay * rungs} (${((Date.now() - t1) / 1000).toFixed(1)}s)\n`);
    flush();
  }

  // Every tier present in the file records its own store root (the family root unless its rule
  // version moved off the family release). The file's `ruleVersionRoot` stays the family root.
  bank.tierRuleVersionRoot = {};
  for (const tier of Object.keys(bank.tiers)) {
    bank.tierRuleVersionRoot[tier] = tierRoot(tier, bank.tiers[tier].ruleVersion);
  }

  fs.writeFileSync(bankPath, JSON.stringify(bank));
  fs.writeFileSync(poolPath, JSON.stringify(pool));

  const bankBytes = fs.statSync(bankPath).size;
  const poolBytes = fs.statSync(poolPath).size;

  const summary = {
    merge: Boolean(existing),
    start: bank.startDate,
    days: bank.days,
    freeplayPerTier: cfg.freeplay,
    elapsedSeconds: Number(((Date.now() - startedAll) / 1000).toFixed(1)),
    bankBytes,
    poolBytes,
    tiers: {},
  };
  let allOk = true;
  for (const tier of cfg.tiers) {
    summary.tiers[tier] = {
      dailyEntries: bank.tiers[tier].entryCount,
      dailyVerified: bank.tiers[tier].verified,
      dailyProblems: bank.tiers[tier].problems.length,
      freeplayEntries: pool.tiers[tier].count,
      freeplayPerLevel: pool.tiers[tier].perLevel,
      sublevels: Diff.SUBLEVELS[tier] || 1,
      ruleVersionRoot: bank.tierRuleVersionRoot[tier],
    };
    if (!bank.tiers[tier].verified || bank.tiers[tier].entryCount !== cfg.days) allOk = false;
  }
  summary.ok = allOk;

  fs.writeFileSync(path.join(cfg.out, 'build-summary.json'), JSON.stringify(summary, null, 2));
  console.log('\n' + JSON.stringify(summary, null, 2));
  if (!allOk) process.exitCode = 1;
}

main();
