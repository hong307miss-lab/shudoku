'use strict';

/**
 * Assertions for the release layer: rule-version identity and canonical daily dedup.
 *
 * Run with:  node --test shape-sudoku/shape-shift-easy/generator/manifest.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const S = require('../solver/shape-shift.js');
const SM = require('../solver/shape-shift-medium.js');
const SH = require('../solver/shape-shift-hard.js');
const SHE = require('../solver/shape-shift-hell-expert.js');
const L = require('../solver/logic-solver.js');
const G = require('./shape-shift-generator.js');
const daily = require('./daily.js');
const M = require('./manifest.js');

// Building the full year once keeps the suite quick; every long-run test reuses it.
let yearCache = null;
function year() {
  if (!yearCache) yearCache = M.buildManifest({ startDate: '2026-01-01', days: 365 });
  return yearCache;
}

// The Medium year is its own list over its own rule version; built once, reused by the Medium tests.
let mediumYearCache = null;
function mediumYear() {
  if (!mediumYearCache) mediumYearCache = M.buildManifest({ startDate: '2026-01-01', days: 365, difficulty: 'medium' });
  return mediumYearCache;
}

/* --------------------------- identity --------------------------- */

test('the puzzle identity carries date, difficulty and rule version', () => {
  assert.equal(M.puzzleIdentity('2026-12-07'), `shape-shift-easy-2026-12-07@${M.RULE_VERSION}`);
  // The public id contract is untouched; only the seed/record gains the rule version.
  assert.equal(daily.puzzleIdForDate('2026-12-07'), 'shape-shift-easy-2026-12-07');
});

test('the same day, difficulty and rule version always resolve to the same puzzle', () => {
  const a = M.resolveEntry('2026-12-07', 'easy', new Set());
  const b = M.resolveEntry('2026-12-07', 'easy', new Set());
  assert.deepEqual(a.givens, b.givens);
  assert.equal(a.seed, b.seed);
  assert.equal(a.canonical, b.canonical);
});

test('a different rule version is a different puzzle identity hence a different seed', () => {
  const id = daily.puzzleIdForDate('2026-12-07');
  const v2 = G.hashSeed(`${id}@shape-shift-easy-rules-v2`);
  const v3 = G.hashSeed(`${id}@shape-shift-easy-rules-v3`);
  assert.notEqual(v2, v3);
});

/* --------------------------- avoid set --------------------------- */

test('the avoid set forces a different, non-equivalent puzzle', () => {
  const seed = G.hashSeed('avoid-demo');
  const first = G.generatePuzzle(seed, {});
  const second = G.generatePuzzle(seed, { avoid: new Set([first.canonical]) });
  assert.ok(second, 'a replacement was found');
  assert.notEqual(second.canonical, first.canonical);
  assert.equal(S.equivalenceKind(second.givens, first.givens), null, 'replacement is not equivalent');
  assert.equal(second.gate.pass, true, 'the gate is never relaxed');
  assert.equal(second.logic.solved, true, 'still solvable without guessing');
});

test('avoiding every clue set of a solution makes the generator report failure, not a repeat', () => {
  const seed = G.hashSeed('exhaust-demo');
  const first = G.generatePuzzle(seed, {});
  // Avoiding all subsets of this solution's clue space: nothing acceptable can remain.
  const everything = new Set();
  for (let size = 3; size <= 4; size += 1) {
    for (const subset of G.subsetsOfSize(size)) {
      everything.add(S.canonicalSignature(Object.fromEntries(subset.map((id) => [id, first.solution[id]]))));
    }
  }
  const result = G.generatePuzzle(seed, { avoid: everything, maxAttempts: 10 });
  assert.equal(result, null, 'the generator refuses rather than re-issuing an equivalent puzzle');
});

/* --------------------------- long-run dedup --------------------------- */

test('a full year of dailies is filled with zero failures', () => {
  const manifest = year();
  assert.equal(manifest.failures.length, 0, JSON.stringify(manifest.failures.slice(0, 5)));
  assert.equal(manifest.entryCount, 365);
  assert.equal(manifest.uniqueCanonicals, 365);
});

test('every published puzzle in the year passes the full gate and needs no guessing', () => {
  const manifest = year();
  for (const entry of manifest.entries) {
    assert.equal(entry.gate.pass, true, `${entry.dateKey} gate`);
    assert.ok(entry.gate.noFolds >= 2, `${entry.dateKey} folds matter`);
    assert.ok(entry.gate.noVeins >= 2, `${entry.dateKey} veins matter`);
    assert.equal(entry.unique, true, `${entry.dateKey} unique`);
    assert.equal(entry.logic.solved, true, `${entry.dateKey} guess-free`);
    assert.ok(entry.givenCount >= 3 && entry.givenCount <= 4, `${entry.dateKey} clue band`);
  }
});

test('the year is collision free and structurally verified', () => {
  const manifest = year();
  assert.equal(M.isCollisionFree(manifest), true);
  const check = M.verifyManifest(manifest);
  assert.equal(check.ok, true, JSON.stringify(check.problems.slice(0, 5)));
});

test('no published day is equivalent to any earlier day under any symmetry', () => {
  const manifest = year();
  const first = manifest.entries.slice(0, 60);
  for (let i = 0; i < first.length; i += 1) {
    for (let j = 0; j < i; j += 1) {
      assert.equal(S.equivalenceKind(first[i].givens, first[j].givens), null, `${first[i].dateKey} vs ${first[j].dateKey}`);
    }
  }
});

test('the raw (un-deduplicated) year really did contain equivalences the manifest replaced', () => {
  const manifest = year();
  const replaced = Object.values(manifest.equivalence).reduce((a, b) => a + b, 0);
  assert.ok(replaced > 0, 'dedup is not a no-op: the naive stream repeats');
  assert.ok(replaced < 60, `dedup replaces a small minority (replaced ${replaced})`);
});

/* --------------------------- snapshot --------------------------- */

test('the manifest is a plain snapshot that survives a serialise/parse round trip', () => {
  const manifest = M.buildManifest({ startDate: '2026-06-01', days: 5 });
  const restored = M.parseManifest(M.serializeManifest(manifest));
  assert.deepEqual(restored, manifest);
  assert.equal(M.entryForDate(restored, '2026-06-03').dateKey, '2026-06-03');
  assert.equal(M.entryForDate(restored, '2099-01-01'), null);
});

/* --------------------------- rule-version split (round 6.1) --------------------------- */

test('each level carries its own rule version, and Easy keeps the one it already shipped', () => {
  // Easy is byte-for-byte the level that is already published: its version must not have moved.
  assert.equal(M.RULE_VERSION, 'shape-shift-easy-rules-v3');
  assert.equal(M.ruleVersionFor('easy'), 'shape-shift-easy-rules-v3');
  // Medium moved from the shared 12-cell rules to its own 16-cell rule set, so it gets its own
  // version - which is what keeps a pre-6.1 twelve-cell Medium save out of the sixteen-cell board.
  assert.equal(M.ruleVersionFor('medium'), 'shape-shift-medium-rules-v1');
  assert.notEqual(M.ruleVersionFor('easy'), M.ruleVersionFor('medium'));
  // Hard shipped in round 9.1 as a 20-cell butterfly, so it carries its own version too.
  assert.equal(M.ruleVersionFor('hard'), 'shape-shift-hard-rules-v1');
  assert.notEqual(M.ruleVersionFor('hard'), M.ruleVersionFor('easy'));
  assert.notEqual(M.ruleVersionFor('hard'), M.ruleVersionFor('medium'));
  // Hell shipped in round 10 as a 24-cell butterfly, so it carries its own version as well.
  assert.equal(M.ruleVersionFor('hell'), 'shape-shift-hell-rules-v1');
  assert.notEqual(M.ruleVersionFor('hell'), M.ruleVersionFor('easy'));
  assert.notEqual(M.ruleVersionFor('hell'), M.ruleVersionFor('medium'));
  assert.notEqual(M.ruleVersionFor('hell'), M.ruleVersionFor('hard'));
  // An unknown, unshipped name still falls back to Easy rather than inventing a version.
  assert.equal(M.ruleVersionFor('nonesuch'), 'shape-shift-easy-rules-v3');
});

test('a Medium day has a Medium identity, and its own seed stream', () => {
  assert.equal(M.puzzleIdentity('2026-12-07', 'medium'), `shape-shift-medium-2026-12-07@shape-shift-medium-rules-v1`);
  assert.equal(daily.puzzleIdForDate('2026-12-07', 'medium'), 'shape-shift-medium-2026-12-07');
  // Same day, different level: different identity hence a different puzzle.
  const easy = M.resolveEntry('2026-12-07', 'easy', new Set());
  const medium = M.resolveEntry('2026-12-07', 'medium', new Set());
  assert.notDeepEqual(easy.givens, medium.givens);
  assert.equal(SM.isLegalClues(medium.givens), true);
  assert.equal(S.isLegalClues(easy.givens), true);
});

/* --------------------------- Medium long-run dedup --------------------------- */

test('a full year of Medium dailies is filled with zero failures on its own rule version', () => {
  const manifest = mediumYear();
  assert.equal(manifest.ruleVersion, 'shape-shift-medium-rules-v1');
  assert.equal(manifest.difficulty, 'medium');
  assert.equal(manifest.failures.length, 0, JSON.stringify(manifest.failures.slice(0, 5)));
  assert.equal(manifest.entryCount, 365);
  assert.equal(manifest.uniqueCanonicals, 365);
});

test('every published Medium puzzle passes the full gate on the 16-cell model and needs no guessing', () => {
  const manifest = mediumYear();
  for (const entry of manifest.entries) {
    assert.equal(entry.gate.pass, true, `${entry.dateKey} gate`);
    assert.ok(entry.gate.noFolds >= 2, `${entry.dateKey} fold rule matters`);
    assert.ok(entry.gate.noVeins >= 2, `${entry.dateKey} rib rule matters`);
    assert.equal(entry.unique, true, `${entry.dateKey} unique`);
    assert.equal(entry.logic.solved, true, `${entry.dateKey} guess-free`);
    assert.ok(entry.givenCount >= 4 && entry.givenCount <= 5, `${entry.dateKey} clue band`);
    // The canonical form is the Medium model's, not Easy's.
    assert.equal(entry.canonical, SM.canonicalSignature(entry.givens), `${entry.dateKey} medium canonical`);
  }
});

test('the Medium year is collision free and structurally verified by the Medium model', () => {
  const manifest = mediumYear();
  assert.equal(M.isCollisionFree(manifest), true);
  const check = M.verifyManifest(manifest);
  assert.equal(check.ok, true, JSON.stringify(check.problems.slice(0, 5)));
});

test('a Medium manifest is a plain snapshot that survives a serialise/parse round trip', () => {
  const manifest = M.buildManifest({ startDate: '2026-06-01', days: 5, difficulty: 'medium' });
  const restored = M.parseManifest(M.serializeManifest(manifest));
  assert.deepEqual(restored, manifest);
  assert.equal(M.entryForDate(restored, '2026-06-03').difficulty, 'medium');
});

test('deep into the production span the Medium list stays collision free, not only its first year', () => {
  // The production snapshot runs past 365 days; a longer list must not silently start repeating.
  const manifest = M.buildManifest({ startDate: '2026-01-01', days: 400, difficulty: 'medium' });
  assert.equal(manifest.failures.length, 0);
  assert.equal(manifest.uniqueCanonicals, 400);
  assert.equal(M.verifyManifest(manifest).ok, true);
});

/* --------------------------- shipped snapshot (round 7.1) --------------------------- */

// The committed browser snapshot is the artifact the UI actually serves (`ui/app.js` reads it
// first). Nothing above reads it, so it gets its own independent check: every entry is re-derived
// from its clues, not from the generator, and the shipped list must be strictly canonical-unique
// and fully gated. This is the evidence that backs the published 365/365 distinct figure.
function loadSnapshot(file, globalName) {
  const code = fs.readFileSync(path.join(__dirname, '..', 'ui', file), 'utf8');
  const sandbox = { window: {} };
  vm.runInNewContext(code, sandbox);
  return sandbox.window[globalName];
}

test('the committed Medium snapshot is strictly canonical-unique and every entry passes the gate', () => {
  const snapshot = loadSnapshot('daily-manifest-medium.js', 'ShapeShiftDailyManifestMedium');
  assert.equal(snapshot.ruleVersion, 'shape-shift-medium-rules-v1');
  assert.equal(snapshot.failures.length, 0);
  assert.equal(snapshot.entries.length, snapshot.entryCount);

  const canonicals = new Set();
  for (const entry of snapshot.entries) {
    const verdict = SM.validatePuzzle(entry.givens);
    assert.equal(verdict.legal, true, `${entry.dateKey} illegal clues`);
    assert.equal(verdict.unique, true, `${entry.dateKey} not a unique solution`);
    assert.equal(SM.dualNecessity(entry.givens).pass, true, `${entry.dateKey} fails dual necessity`);
    assert.equal(L.logicSolve(entry.givens, SM).solved, true, `${entry.dateKey} needs guessing`);
    const canonical = SM.canonicalSignature(entry.givens);
    assert.equal(canonicals.has(canonical), false, `${entry.dateKey} repeats a canonical signature`);
    canonicals.add(canonical);
  }
  assert.equal(canonicals.size, snapshot.entries.length);
});

test('the shipped snapshot covers a full 365-day window with 365 distinct canonical signatures', () => {
  const snapshot = loadSnapshot('daily-manifest-medium.js', 'ShapeShiftDailyManifestMedium');
  const year = snapshot.entries.filter((e) => e.dateKey >= '2026-12-07' && e.dateKey <= '2027-12-06');
  assert.equal(year.length, 365);
  assert.equal(new Set(year.map((e) => SM.canonicalSignature(e.givens))).size, 365);
});

test('the days the raw single-salt stream repeated are de-duplicated in the shipped snapshot', () => {
  const snapshot = loadSnapshot('daily-manifest-medium.js', 'ShapeShiftDailyManifestMedium');
  const byDate = new Map(snapshot.entries.map((e) => [e.dateKey, e]));
  // The un-deduplicated stream paired these days; the published list must not.
  const pairs = [
    ['2027-09-21', '2027-02-24'],
    ['2027-11-02', '2027-06-04'],
    ['2027-05-21', '2027-03-25'],
  ];
  for (const [later, earlier] of pairs) {
    assert.ok(byDate.has(later) && byDate.has(earlier), `${later}/${earlier} missing from the snapshot`);
    assert.equal(SM.equivalenceKind(byDate.get(later).givens, byDate.get(earlier).givens), null, `${later} is still equivalent to ${earlier}`);
  }
});

/* --------------------------- shipped Hard snapshot (round 9.1) --------------------------- */

test('the committed Hard snapshot is strictly canonical-unique and every entry passes the gate', () => {
  const snapshot = loadSnapshot('daily-manifest-hard.js', 'ShapeShiftDailyManifestHard');
  assert.equal(snapshot.ruleVersion, 'shape-shift-hard-rules-v1');
  assert.equal(snapshot.difficulty, 'hard');
  assert.equal(snapshot.failures.length, 0);
  assert.equal(snapshot.entries.length, snapshot.entryCount);

  const canonicals = new Set();
  for (const entry of snapshot.entries) {
    const verdict = SH.validatePuzzle(entry.givens);
    assert.equal(verdict.legal, true, `${entry.dateKey} illegal clues`);
    assert.equal(verdict.unique, true, `${entry.dateKey} not a unique solution`);
    assert.equal(SH.dualNecessity(entry.givens).pass, true, `${entry.dateKey} fails dual necessity`);
    assert.equal(L.logicSolve(entry.givens, SH).solved, true, `${entry.dateKey} needs guessing`);
    const canonical = SH.canonicalSignature(entry.givens);
    assert.equal(canonicals.has(canonical), false, `${entry.dateKey} repeats a canonical signature`);
    canonicals.add(canonical);
  }
  assert.equal(canonicals.size, snapshot.entries.length);
});

test('the shipped Hard snapshot is exactly what the generator rebuilds, 400 days with no failure', () => {
  const snapshot = loadSnapshot('daily-manifest-hard.js', 'ShapeShiftDailyManifestHard');
  assert.equal(snapshot.generatedDays, 400);
  assert.equal(snapshot.entries.length, 400);
  assert.equal(snapshot.entries[0].dateKey, snapshot.startDate);
  assert.equal(snapshot.entries[snapshot.entries.length - 1].dateKey, snapshot.endDate);
  assert.equal(new Set(snapshot.entries.map((e) => SH.canonicalSignature(e.givens))).size, 400);

  // Rebuild the same window live: the committed artifact must not be hand-tuned, and the gate the
  // manifest enforces (unique + dual necessity + no guessing + canonical-unique) must re-hold.
  const rebuilt = M.buildManifest({ startDate: snapshot.startDate, days: 400, difficulty: 'hard' });
  assert.equal(rebuilt.failures.length, 0, 'a Hard day could not be filled');
  assert.equal(rebuilt.uniqueCanonicals, 400);
  assert.deepEqual(M.verifyManifest(rebuilt), { ok: true, problems: [] });
  // Compare as a JSON string: the snapshot's arrays come from a vm realm, so a structural deepEqual
  // would trip on prototype identity rather than on the data.
  assert.equal(
    JSON.stringify(rebuilt.entries.map((e) => [e.dateKey, e.id, e.ruleVersion, SH.canonicalSignature(e.givens)])),
    JSON.stringify(snapshot.entries.map((e) => [e.dateKey, e.id, e.ruleVersion, SH.canonicalSignature(e.givens)])),
  );
});

/* --------------------------- shipped Hell Expert snapshot (round 10 final) --------------------------- */

test('the committed Hell Expert snapshot is canonical-unique, fully gated and never BASIC-solvable', () => {
  const snapshot = loadSnapshot('daily-manifest-hell-expert.js', 'ShapeShiftDailyManifestHellExpert');
  assert.equal(snapshot.ruleVersion, 'shape-shift-hell-expert-rules-v1');
  assert.equal(snapshot.difficulty, 'hell-expert');
  assert.equal(snapshot.failures.length, 0);
  assert.equal(snapshot.entries.length, snapshot.entryCount);

  const canonicals = new Set();
  for (const entry of snapshot.entries) {
    const verdict = SHE.validatePuzzle(entry.givens);
    assert.equal(verdict.legal, true, `${entry.dateKey} illegal clues`);
    assert.equal(verdict.unique, true, `${entry.dateKey} not a unique solution`);
    assert.equal(SHE.dualNecessity(entry.givens).pass, true, `${entry.dateKey} fails dual necessity`);
    assert.equal(L.logicSolve(entry.givens, SHE).solved, true, `${entry.dateKey} needs guessing`);
    // The expert discriminator: the BASIC solver (rules A/B/C only) must NOT finish any single day.
    assert.equal(L.logicSolve(entry.givens, SHE, { useCrossVeins: false }).solved, false, `${entry.dateKey} is solvable without the cross-wing rule`);
    const canonical = SHE.canonicalSignature(entry.givens);
    assert.equal(canonicals.has(canonical), false, `${entry.dateKey} repeats a canonical signature`);
    canonicals.add(canonical);
  }
  assert.equal(canonicals.size, snapshot.entries.length);
});

test('the shipped Hell Expert snapshot is exactly what the generator rebuilds, with no failure', () => {
  const snapshot = loadSnapshot('daily-manifest-hell-expert.js', 'ShapeShiftDailyManifestHellExpert');
  assert.equal(snapshot.generatedDays, 400);
  assert.equal(snapshot.entries.length, 400);
  assert.equal(snapshot.entries[0].dateKey, snapshot.startDate);
  assert.equal(snapshot.entries[snapshot.entries.length - 1].dateKey, snapshot.endDate);
  assert.equal(new Set(snapshot.entries.map((e) => SHE.canonicalSignature(e.givens))).size, 400);

  // Rebuild a short window live: the committed artifact must not be hand-tuned. A full 400-day
  // rebuild is the same computation the snapshot build already ran (about a minute), so the test
  // pins a bounded prefix instead and compares it clue-for-clue. Each day's puzzle depends only on
  // its own seed and the canonicals of the earlier days, so the prefix reproduces exactly.
  const prefix = M.buildManifest({ startDate: snapshot.startDate, days: 4, difficulty: 'hell-expert' });
  assert.equal(prefix.failures.length, 0, 'a Hell Expert day could not be filled');
  assert.deepEqual(M.verifyManifest(prefix), { ok: true, problems: [] });
  assert.equal(
    JSON.stringify(prefix.entries.map((e) => [e.dateKey, e.id, e.ruleVersion, SHE.canonicalSignature(e.givens)])),
    JSON.stringify(snapshot.entries.slice(0, 4).map((e) => [e.dateKey, e.id, e.ruleVersion, SHE.canonicalSignature(e.givens)])),
  );
});

/* --------------------------- already-published Easy days are frozen --------------------------- */

test('an Easy day that is already published resolves to exactly the same puzzle', () => {
  // 2026-12-07 is an already-shipped Easy date. Adding Medium must not move a single clue of it:
  // same givens, same rule version, same canonical form.
  const entry = M.buildManifest({ startDate: '2026-12-07', days: 1 }).entries[0];
  assert.deepEqual(entry.givens, { R2: 5, L1: 1, R6: 3 });
  assert.equal(entry.ruleVersion, 'shape-shift-easy-rules-v3');
  assert.equal(entry.canonical, 'L1=1,R2=5,R4=3');
});
