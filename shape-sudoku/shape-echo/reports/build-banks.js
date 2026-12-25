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
 *                               [--merge]
 *
 * `--merge` re-freezes ONLY the named tiers into an already-shipped release, leaving every other
 * tier's entries byte-for-byte as they were (so re-laying one tier never re-issues another tier's
 * shipped day). Pass the release's own `--start` / `--days` so the named tiers stay aligned.
 */

const fs = require('node:fs');
const path = require('node:path');

const G = require('../solver/geometry.js');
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
  }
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

function main() {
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

  for (const tier of cfg.tiers) {
    const t0 = Date.now();
    process.stdout.write(`[${tier}] daily ${cfg.days}d ... `);
    const series = Daily.buildDailySeries({ startDate: cfg.start, days: cfg.days, tier });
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

    const reserved = new Set(series.entries.map((e) => e.canonical));
    process.stdout.write(`ok=${verify.ok} (${series.entryCount}/${cfg.days}, ${((Date.now() - t0) / 1000).toFixed(1)}s) | free play ${cfg.freeplay} ... `);

    const t1 = Date.now();
    const free = Daily.buildFreePlayPool({
      tier,
      count: cfg.freeplay,
      baseSeed: 50000 + G.TIER_ORDER.indexOf(tier) * 7919,
      exclude: reserved,
    });
    pool.tiers[tier] = {
      ruleVersion: free.ruleVersion,
      count: free.count,
      entries: free.entries.map(slimPoolEntry),
    };
    process.stdout.write(`${free.count}/${cfg.freeplay} (${((Date.now() - t1) / 1000).toFixed(1)}s)\n`);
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
