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
const fs = require("node:fs");
const path = require("node:path");
const G = require("../shape-sudoku/shape-echo/solver/geometry.js");
const S = require("../shape-sudoku/shape-echo/solver/solver.js");
const Daily = require("../shape-sudoku/shape-echo/solver/daily.js");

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

/** The one puzzle the client needs: clues, the six crystal regions and the recovered answer. */
function publicEntry(tier, entry) {
  return {
    id: entry.id,
    tier,
    dateKey: entry.dateKey || null,
    ruleVersion: entry.ruleVersion || Daily.ruleVersionFor(tier),
    givens: entry.givens,
    regions: G.regionSpecs(tier),
    regionOfCell: G.regionOfCell(tier),
    givenCount: entry.givenCount,
    solution: answerFor(tier, entry),
  };
}

/* ------------------------------ payloads ------------------------------ */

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
    ruleVersionRoot: data.bank.ruleVersionRoot,
    timeZone: Daily.TIME_ZONE,
    startDate: data.bank.startDate,
    days: data.bank.days,
    today: todayKey(),
  };
}

/** The served day. A day in the future is refused: no future puzzle ever leaves the server. */
function daily(tier, dateKey) {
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

  return { status: 200, body: { ok: true, ...publicEntry(tier, entry) } };
}

/** One Free Play candidate by pool index. `count` lets the client pick a bounded random index. */
function freeplay(tier, index) {
  const data = load();

  if (!G.tierExists(tier)) {
    return { status: 400, body: { ok: false, error: `Unknown tier: ${tier}` } };
  }

  const entries = data.freeIndex[tier] || [];
  const i = Number.isInteger(index) ? index : 0;

  if (i < 0 || i >= entries.length) {
    return { status: 404, body: { ok: false, error: "Free Play index out of range." } };
  }

  return { status: 200, body: { ok: true, count: entries.length, ...publicEntry(tier, entries[i]) } };
}

module.exports = { meta, daily, freeplay, todayKey, DATA_DIR };
