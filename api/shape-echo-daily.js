// Shape Echo — the minimal, read-only daily/free-play endpoint.
//
// The frozen banks (data/daily-bank.json, data/freeplay-pool.json) are SERVER-SIDE data: they are
// never served as static files (server.js refuses that prefix), and this module is the only reader.
// It hands the browser exactly ONE already-published puzzle at a time, so the public front end
// never receives a full answer key or a list of future puzzles.
//
// Two things are deliberately NOT stored in the bank:
//   * the answer, and
//   * anything derived from a later generator run.
// A puzzle's identity is (date, tier, rule version); the bank is a frozen snapshot keyed by that
// identity, so a future generator change can never silently re-issue a shipped day. The unique
// answer is recovered here, on demand, with the same exact search the offline builder used — the
// browser never runs that search.
//
// SUB-LEVELS. A day stores ONE base clue set (the lean Level-3 board) plus, for Medium / Hard / Hell,
// the extra KNOWN cells that each easier rung reveals out of the SAME answer key. The endpoint
// reconstructs the requested rung as `base + revealed` and hands back that one board; the sub-level
// is never a second, independently-published puzzle.
//
// ONE CHALLENGE PER RUNG PER DAY. Every rung of a tier is a separate daily challenge, so no two
// rungs of a day may ever share an answer. Deriving all three rungs from a day's own single base
// would break that (an easier rung would show the harder one's key). So a day's rungs draw from
// DIFFERENT days' bases (see SUBLEVEL_SHIFT below): the day's own base for Level 3, the previous
// day's base for Level 2, the day-before's base for Level 1 — three bases, three answers.
const fs = require("node:fs");
const path = require("node:path");
const G = require("../shape-sudoku/shape-echo/solver/geometry.js");
const S = require("../shape-sudoku/shape-echo/solver/solver.js");
const Daily = require("../shape-sudoku/shape-echo/solver/daily.js");
const Diff = require("../shape-sudoku/shape-echo/solver/difficulty.js");

const DATA_DIR = path.join(__dirname, "..", "shape-sudoku", "shape-echo", "data");
const BANK_FILE = path.join(DATA_DIR, "daily-bank.json");
const POOL_FILE = path.join(DATA_DIR, "freeplay-pool.json");

let store = null;

/** Lazily load the frozen banks and index them by (tier, day). Never throws to the caller. */
function load() {
  if (store) {
    return store;
  }

  const bank = JSON.parse(fs.readFileSync(BANK_FILE, "utf8"));
  const pool = JSON.parse(fs.readFileSync(POOL_FILE, "utf8"));
  const dailyIndex = {};
  const freeIndex = {};

  for (const tier of Object.keys(bank.tiers)) {
    dailyIndex[tier] = new Map();
    for (const entry of bank.tiers[tier].entries) {
      dailyIndex[tier].set(entry.dateKey, entry);
    }
  }

  for (const tier of Object.keys(pool.tiers)) {
    freeIndex[tier] = pool.tiers[tier].entries;
  }

  store = { bank, pool, dailyIndex, freeIndex, answers: new Map() };
  return store;
}

const todayKey = () => Daily.dateKeyInTimeZone(new Date(), Daily.TIME_ZONE);

/**
 * A frozen puzzle records the rule version it was built under. When a tier is re-laid under a NEW
 * rule set (as Shape Echo Hell is), a puzzle frozen under the old version stops admitting a
 * solution, so `answerFor` comes back empty. The lean base (Level 3) and every single-rung tier are
 * served straight from their stored givens and never need the answer; the easier rungs reveal cells
 * OUT of the answer key, so a stale puzzle genuinely cannot be served at those rungs. The callers
 * below use the empty answer to answer with a clean, explicit status instead of dereferencing null.
 */
const staleReason = (tier, entry) => `The ${tier} bank predates the current rules (${entry.ruleVersion}); re-freeze pending.`;

/** The unique answer of a frozen puzzle, solved once and cached for the process lifetime. */
function answerFor(tier, entry) {
  const data = load();
  const key = `${tier}:${entry.id}`;

  if (data.answers.has(key)) {
    return data.answers.get(key);
  }

  const found = S.solve(tier, entry.givens, { limit: 1 });
  const solution = found.length > 0 ? found[0] : null;
  data.answers.set(key, solution);
  return solution;
}

/**
 * How many days BACK of base a Daily rung draws on. Level 3 is the day's own lean base (so a shipped
 * Level-3 day is byte-for-byte unchanged); Level 2 and Level 1 shift one and two days earlier, so the
 * three rungs of one day are three different base puzzles with three different answers. Each rung is
 * still the honest `base + revealed` derivation of the base it actually draws from.
 *
 * A season's first one or two days have no earlier base to shift onto; there the rung falls back to
 * the day's own base (a documented, season-head-only edge that never affects a mid-season day).
 */
const SUBLEVEL_SHIFT = { 3: 0, 2: 1, 1: 2 };

/**
 * The requested rung of an entry. Level 3 (and every single-rung tier) is the base itself; Level 2 /
 * Level 1 are the base plus the rung's `revealed` known cells. Returns null for a rung the day does
 * not carry. `solution` is used only to give the revealed cells their values.
 */
function levelView(tier, entry, requestedLevel, solution) {
  const sublevels = Diff.hasSublevels(tier);
  if (!sublevels) {
    return { level: null, difficultyId: tier, ruleVersion: entry.ruleVersion, givens: entry.givens, givenCount: entry.givenCount };
  }
  const level = requestedLevel == null ? 3 : Number(requestedLevel);
  if (!(level >= 1 && level <= 3)) return null;
  const rung = entry.levels && entry.levels[String(level)];
  if (level === 3) {
    // Level 3 IS the base board, so it is servable even from an older bank that predates sub-levels.
    return {
      level: 3,
      difficultyId: (rung && rung.difficultyId) || tier,
      ruleVersion: (rung && rung.ruleVersion) || entry.ruleVersion,
      givens: entry.givens,
      givenCount: (rung && rung.givenCount) || entry.givenCount,
    };
  }
  if (!rung) return null;
  const givens = { ...entry.givens };
  for (const id of rung.revealed || []) givens[id] = solution[id];
  return { level, difficultyId: rung.difficultyId, ruleVersion: rung.ruleVersion, givens, givenCount: rung.givenCount };
}

/** The one puzzle the client needs: clues, the six crystal regions and the recovered answer. */
function publicEntry(tier, entry, view, solution) {
  return {
    id: entry.id,
    tier,
    difficultyId: view.difficultyId,
    level: view.level,
    dateKey: entry.dateKey || null,
    ruleVersion: view.ruleVersion || entry.ruleVersion || Daily.ruleVersionFor(tier),
    givens: view.givens,
    regions: G.regionSpecs(tier),
    regionOfCell: G.regionOfCell(tier),
    givenCount: view.givenCount,
    sublevels: Diff.SUBLEVELS[tier] || 1,
    solution,
  };
}

/* ------------------------------ payloads ------------------------------ */

/** The difficulty ladder, as data: which tiers split, into how many rungs, and their labels. */
function ladder() {
  const info = {};
  for (const id of Diff.DIFFICULTY_ORDER) {
    const d = Diff.difficultyInfo(id);
    info[id] = {
      id: d.id,
      tier: d.tier,
      level: d.level,
      label: d.label,
      shortLabel: d.shortLabel,
      layer: d.layer,
      targetClues: d.targetClues,
      ruleVersion: Daily.ruleVersionFor(id),
    };
  }
  return info;
}

/** Geometry + rule metadata only — no puzzle, no answer. */
function meta() {
  const data = load();
  const geometry = {};

  for (const tier of G.TIER_ORDER) {
    const branchPaths = {};
    for (const name of G.branchPathNames(tier)) {
      branchPaths[name] = G.BRANCH_PATHS[tier][name];
    }
    geometry[tier] = {
      perPetal: G.perPetal(tier),
      totalCells: G.cellCount(tier),
      layout: G.tierLayout(tier).nodes,
      branchPaths,
      spineSlots: G.spineSlots(tier),
      diameters: G.diameterSpecs(tier),
      regions: G.regionSpecs(tier),
      regionOfCell: G.regionOfCell(tier),
    };
  }

  return {
    ok: true,
    petals: G.PETALS,
    petalAngle: G.PETAL_ANGLE,
    decorations: G.DECORATIONS,
    tiers: G.TIER_ORDER,
    geometry,
    ruleVersions: Daily.RULE_VERSIONS,
    // The FAMILY store root (every tier shares it) plus the per-tier map: a tier re-laid under fresh
    // rules (Hell V2) carries its OWN root, so its saves/records land in a fresh namespace and never
    // collide with - or reinterpret - records written under the family root.
    ruleVersionRoot: data.bank.ruleVersionRoot,
    tierRuleVersionRoot: data.bank.tierRuleVersionRoot || {},
    sublevels: Diff.SUBLEVELS,
    levelTargets: Diff.LEVEL_TARGETS,
    difficulties: Diff.DIFFICULTY_ORDER,
    difficultyInfo: ladder(),
    timeZone: Daily.TIME_ZONE,
    startDate: data.bank.startDate,
    days: data.bank.days,
    today: todayKey(),
  };
}

/** The served day / rung. A day in the future is refused: no future puzzle ever leaves the server. */
function daily(tier, dateKey, level) {
  const data = load();

  if (!G.tierExists(tier)) {
    return { status: 400, body: { ok: false, error: `Unknown tier: ${tier}` } };
  }

  const day = dateKey || todayKey();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    return { status: 400, body: { ok: false, error: `Invalid date: ${day}` } };
  }

  if (day > todayKey()) {
    return { status: 403, body: { ok: false, error: "That day's challenge has not opened yet." } };
  }

  const entry = data.dailyIndex[tier].get(day);

  if (!entry) {
    return { status: 404, body: { ok: false, error: `No challenge for ${day}.` } };
  }

  const sublevels = Diff.hasSublevels(tier);
  let requestedLevel = null;
  let sourceEntry = entry;

  if (sublevels) {
    requestedLevel = level == null ? 3 : Number(level);
    if (!(requestedLevel >= 1 && requestedLevel <= 3)) {
      return { status: 400, body: { ok: false, error: `Unknown level for ${tier}: ${level}` } };
    }
    // Draw the rung's board from an EARLIER day's base so the three rungs of one day hold three
    // different answers (see SUBLEVEL_SHIFT). The season head has no earlier day: fall back to the
    // day's own base there rather than 404.
    const shift = SUBLEVEL_SHIFT[requestedLevel] || 0;
    if (shift > 0) {
      const earlier = data.dailyIndex[tier].get(Daily.addDays(day, -shift));
      if (earlier) sourceEntry = earlier;
    }
  }

  const solution = answerFor(tier, sourceEntry);
  // A stale frozen puzzle (built under an older rule set) has no answer under the current rules. The
  // lean base serves its stored givens directly, but an easier rung reveals cells out of the answer
  // key and so cannot be served at all - answer that cleanly rather than dereferencing a null answer.
  if (solution == null && requestedLevel != null && requestedLevel !== 3) {
    return { status: 409, body: { ok: false, error: staleReason(tier, sourceEntry) } };
  }

  const view = levelView(tier, sourceEntry, requestedLevel, solution);
  if (!view) {
    return { status: 400, body: { ok: false, error: `Unknown level for ${tier}: ${level}` } };
  }

  const body = publicEntry(tier, sourceEntry, view, solution);
  // The player is playing DAY `day`; the clue set may come from an earlier base. Keep the served
  // day honest to the request and expose the base day it drew from, so the identity is transparent.
  body.dateKey = day;
  body.sourceDateKey = sourceEntry.dateKey || null;
  return { status: 200, body: { ok: true, ...body } };
}

/** One Free Play candidate by pool index. `count` lets the client pick a bounded random index. */
function freeplay(tier, index, level) {
  const data = load();

  if (!G.tierExists(tier)) {
    return { status: 400, body: { ok: false, error: `Unknown tier: ${tier}` } };
  }

  const entries = data.freeIndex[tier] || [];
  const i = Number.isInteger(index) ? index : 0;

  if (i < 0 || i >= entries.length) {
    return { status: 404, body: { ok: false, error: "Free Play index out of range." } };
  }

  const entry = entries[i];
  const solution = answerFor(tier, entry);
  // Same stale-puzzle rule as the Daily endpoint: the lean base is servable, an easier rung that
  // reveals out of a missing answer key is not.
  if (solution == null && level != null && Number(level) !== 3) {
    return { status: 409, body: { ok: false, error: staleReason(tier, entry) } };
  }
  const view = levelView(tier, entry, level, solution);
  if (!view) {
    return { status: 400, body: { ok: false, error: `Unknown level for ${tier}: ${level}` } };
  }

  return { status: 200, body: { ok: true, count: entries.length, ...publicEntry(tier, entry, view, solution) } };
}

module.exports = { meta, daily, freeplay, todayKey, DATA_DIR };
