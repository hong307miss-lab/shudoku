'use strict';

/**
 * Assertions for the playable game-state layer.
 *
 * Run with:  node --test shape-sudoku/shape-shift-easy/ui/game-state.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const S = require('../solver/shape-shift.js');
const SM = require('../solver/shape-shift-medium.js');
const SH = require('../solver/shape-shift-hard.js');
const SHE = require('../solver/shape-shift-hell-expert.js');
const manifest = require('../generator/manifest.js');
const GS = require('./game-state.js');

/** A real, gate-passing daily puzzle to drive the tests. */
function samplePuzzle() {
  const entry = manifest.buildManifest({ startDate: '2026-12-07', days: 1 }).entries[0];
  const solution = S.solve(entry.givens)[0];
  return {
    id: entry.id,
    dateKey: entry.dateKey,
    difficulty: entry.difficulty,
    ruleVersion: entry.ruleVersion,
    givens: entry.givens,
    solution,
  };
}

/** The same, on the 16-cell Medium board (wing 1..8, fold 9, eight pairs). */
function mediumPuzzle() {
  const entry = manifest.buildManifest({ startDate: '2026-12-07', days: 1, difficulty: 'medium' }).entries[0];
  const solution = SM.solve(entry.givens)[0];
  return {
    id: entry.id,
    dateKey: entry.dateKey,
    difficulty: entry.difficulty,
    ruleVersion: entry.ruleVersion,
    givens: entry.givens,
    solution,
  };
}

/** The same, on the 20-cell Hard butterfly (wing 1..10, fold 11, ten pairs). */
function hardPuzzle() {
  const entry = manifest.buildManifest({ startDate: '2026-12-01', days: 1, difficulty: 'hard' }).entries[0];
  const solution = SH.solve(entry.givens)[0];
  return {
    id: entry.id,
    dateKey: entry.dateKey,
    difficulty: entry.difficulty,
    ruleVersion: entry.ruleVersion,
    givens: entry.givens,
    solution,
  };
}

const emptyCells = (puzzle) => S.CELL_IDS.filter((id) => puzzle.givens[id] == null);
const mediumEmptyCells = (puzzle) => SM.CELL_IDS.filter((id) => puzzle.givens[id] == null);
const hardEmptyCells = (puzzle) => SH.CELL_IDS.filter((id) => puzzle.givens[id] == null);

/** The same, on the 28-cell Hell Expert butterfly (wing 1..14, fold 15, fourteen pairs). */
function hellExpertPuzzle() {
  const entry = manifest.buildManifest({ startDate: '2026-12-01', days: 1, difficulty: 'hell-expert' }).entries[0];
  const solution = SHE.solve(entry.givens)[0];
  return {
    id: entry.id,
    dateKey: entry.dateKey,
    difficulty: entry.difficulty,
    ruleVersion: entry.ruleVersion,
    givens: entry.givens,
    solution,
  };
}
const hellExpertEmptyCells = (puzzle) => SHE.CELL_IDS.filter((id) => puzzle.givens[id] == null);

test('a new game shows the clues and leaves the rest empty', () => {
  const puzzle = samplePuzzle();
  const game = GS.createGame(puzzle);
  for (const id of S.CELL_IDS) {
    if (puzzle.givens[id] != null) assert.equal(game.values[id], puzzle.givens[id], `${id} clue`);
    else assert.equal(game.values[id], null, `${id} empty`);
  }
  assert.equal(game.foldView, 'open');
  assert.equal(game.mode, 'value');
  assert.equal(game.completed, false);
});

test('given cells are protected from input, notes and erase', () => {
  const puzzle = samplePuzzle();
  const game = GS.createGame(puzzle);
  const given = Object.keys(puzzle.givens)[0];
  GS.selectCell(game, given);
  GS.input(game, 6);
  GS.setMode(game, 'notes');
  GS.input(game, 6);
  GS.setMode(game, 'value');
  GS.erase(game);
  assert.equal(game.values[given], puzzle.givens[given]);
  assert.deepEqual(game.notes[given], []);
  assert.equal(game.history.length, 0, 'no history was created for an illegal edit');
});

test('input places a value, clears notes there and undo restores the previous state', () => {
  const puzzle = samplePuzzle();
  const game = GS.createGame(puzzle);
  const cell = emptyCells(puzzle)[0];
  GS.selectCell(game, cell);
  GS.setMode(game, 'notes');
  GS.input(game, 2);
  GS.input(game, 4);
  assert.deepEqual(game.notes[cell], [2, 4]);
  GS.setMode(game, 'value');
  GS.input(game, 5);
  assert.equal(game.values[cell], 5);
  assert.deepEqual(game.notes[cell], [], 'notes are cleared once a value is placed');
  GS.undo(game);
  assert.equal(game.values[cell], null);
  assert.deepEqual(game.notes[cell], [2, 4], 'undo brings the notes back');
  GS.undo(game);
  assert.deepEqual(game.notes[cell], [2], 'the earlier note toggle is undone too');
});

test('notes toggle off, and cannot be added to a filled cell', () => {
  const puzzle = samplePuzzle();
  const game = GS.createGame(puzzle);
  const cell = emptyCells(puzzle)[0];
  GS.selectCell(game, cell);
  GS.setMode(game, 'notes');
  GS.input(game, 3);
  GS.input(game, 3);
  assert.deepEqual(game.notes[cell], [], 'second toggle removes the candidate');
  GS.setMode(game, 'value');
  GS.input(game, 3);
  GS.setMode(game, 'notes');
  GS.input(game, 5);
  assert.deepEqual(game.notes[cell], [], 'no notes on a filled cell');
});

test('erase clears the selected cell and undo restores it', () => {
  const puzzle = samplePuzzle();
  const game = GS.createGame(puzzle);
  const cell = emptyCells(puzzle)[0];
  GS.selectCell(game, cell);
  GS.input(game, 4);
  GS.erase(game);
  assert.equal(game.values[cell], null);
  GS.undo(game);
  assert.equal(game.values[cell], 4);
});

test('restart returns to the clues only and clears history', () => {
  const puzzle = samplePuzzle();
  const game = GS.createGame(puzzle);
  for (const cell of emptyCells(puzzle).slice(0, 3)) {
    GS.selectCell(game, cell);
    GS.input(game, puzzle.solution[cell]);
  }
  GS.restart(game);
  for (const id of S.CELL_IDS) {
    if (puzzle.givens[id] != null) assert.equal(game.values[id], puzzle.givens[id]);
    else assert.equal(game.values[id], null);
  }
  assert.equal(game.history.length, 0);
  assert.equal(game.completed, false);
  assert.equal(game.elapsedMs, 0);
});

test('undo past the beginning is a safe no-op', () => {
  const puzzle = samplePuzzle();
  const game = GS.createGame(puzzle);
  const before = JSON.stringify(game.values);
  GS.undo(game);
  GS.undo(game);
  assert.equal(JSON.stringify(game.values), before);
});

test('switching OPEN / FOLD never changes entries, clues or completion', () => {
  const puzzle = samplePuzzle();
  const game = GS.createGame(puzzle);
  const cell = emptyCells(puzzle)[0];
  GS.selectCell(game, cell);
  GS.input(game, 3);
  const snapshot = JSON.stringify({ values: game.values, notes: game.notes, givens: game.givens });
  GS.toggleFoldView(game);
  assert.equal(game.foldView, 'fold');
  assert.equal(JSON.stringify({ values: game.values, notes: game.notes, givens: game.givens }), snapshot);
  GS.toggleFoldView(game);
  assert.equal(game.foldView, 'open');
  assert.equal(JSON.stringify({ values: game.values, notes: game.notes, givens: game.givens }), snapshot);
  // and it cannot legitimise a wrong entry: a rule-breaking board stays rule-breaking
  GS.selectCell(game, emptyCells(puzzle)[1]);
  GS.input(game, 3);
  GS.toggleFoldView(game);
  assert.equal(S.isValidSolution(game.values), false);
});

test('a fully correct board finishes the puzzle, a rule-breaking one does not', () => {
  const puzzle = samplePuzzle();
  const game = GS.createGame(puzzle);
  const cells = emptyCells(puzzle);
  for (const cell of cells) {
    GS.selectCell(game, cell);
    GS.input(game, puzzle.solution[cell]);
  }
  assert.equal(game.completed, true);
  assert.equal(GS.progress(game).filled, 12);
  assert.equal(GS.progress(game).conflicts, 0);

  // A wrong-but-complete board that breaks Rule A must not be accepted.
  const bad = GS.createGame(puzzle);
  const badCells = emptyCells(puzzle);
  const first = badCells[0];
  const second = badCells[1];
  GS.selectCell(bad, first);
  GS.input(bad, 6);
  GS.selectCell(bad, second);
  GS.input(bad, 6);
  assert.equal(S.isValidSolution(bad.values), false);
  assert.equal(bad.completed, false);
});

test('conflicts flag a duplicate in a wing and a broken fold pair', () => {
  const puzzle = samplePuzzle();
  const game = GS.createGame(puzzle);
  const lefts = emptyCells(puzzle).filter((id) => S.LEFT_IDS.includes(id));
  if (lefts.length >= 2) {
    GS.selectCell(game, lefts[0]);
    GS.input(game, 1);
    GS.selectCell(game, lefts[1]);
    GS.input(game, 1);
    const bad = GS.conflicts(game);
    assert.ok(bad.has(lefts[0]) && bad.has(lefts[1]), 'duplicate in the same wing is flagged');
  }
  // Fold pair that does not sum to 7.
  const fold = GS.createGame(puzzle);
  const l = emptyCells(puzzle).find((id) => S.LEFT_IDS.includes(id));
  if (l) {
    const r = S.mirrorOf(l);
    if (puzzle.givens[r] == null) {
      GS.selectCell(fold, l);
      GS.input(fold, 1);
      GS.selectCell(fold, r);
      GS.input(fold, 3);
      const bad = GS.conflicts(fold);
      assert.ok(bad.has(l) && bad.has(r), 'fold pair violating the sum is flagged');
    }
  }
});

test('foldPairs expose the six mirror pairs and their satisfied state', () => {
  const puzzle = samplePuzzle();
  const game = GS.createGame(puzzle);
  const pairs = GS.foldPairs(game);
  assert.equal(pairs.length, 6);
  for (const cell of emptyCells(puzzle)) {
    GS.selectCell(game, cell);
    GS.input(game, puzzle.solution[cell]);
  }
  for (const pair of GS.foldPairs(game)) {
    assert.equal(pair.satisfied, true, `${pair.left}/${pair.right}`);
    assert.equal(pair.sum, S.FOLD_SUM);
  }
});

test('the highlighted partner is the mirror of the selected cell', () => {
  const game = GS.createGame(samplePuzzle());
  GS.selectCell(game, 'L3');
  assert.equal(GS.partnerOf(game), 'R3');
  GS.selectCell(game, 'R5');
  assert.equal(GS.partnerOf(game), 'L5');
});

test('a hint only ever names an empty cell and a correct value', () => {
  const puzzle = samplePuzzle();
  const game = GS.createGame(puzzle);
  for (let i = 0; i < 6; i += 1) {
    const h = GS.hint(game);
    assert.ok(h, 'a hint is available while cells remain');
    assert.equal(game.values[h.cell], null, 'the hinted cell is empty');
    assert.equal(h.value, puzzle.solution[h.cell], 'the hinted value matches the unique solution');
    assert.equal(h.source, 'logic', 'the hint comes from the real logic solver, not a stored answer');
    assert.ok(['A', 'B', 'C'].includes(h.rule), 'the hint names the rule that pinned it');
    GS.selectCell(game, h.cell);
    GS.input(game, h.value);
  }
  // Puzzle may not be finished after 6 hints; when it is, hint is null.
  if (S.CELL_IDS.every((id) => game.values[id] != null)) assert.equal(GS.hint(game), null);
});

test('a hint is withheld when the entries are contradictory', () => {
  const puzzle = samplePuzzle();
  const game = GS.createGame(puzzle);
  const cell = emptyCells(puzzle)[0];
  const wrong = (puzzle.solution[cell] % 6) + 1;
  GS.selectCell(game, cell);
  GS.input(game, wrong);
  // Forcing another wing cell to the same value makes the clues unsatisfiable.
  const other = emptyCells(puzzle).find((id) => id !== cell && S.LEFT_IDS.includes(id) === S.LEFT_IDS.includes(cell));
  if (other) {
    GS.selectCell(game, other);
    GS.input(game, wrong);
    assert.equal(GS.hint(game), null, 'no hint is invented for an impossible position');
  }
});

test('save / restore round-trips a position and refuses a foreign save', () => {
  const puzzle = samplePuzzle();
  const game = GS.createGame(puzzle);
  const cell = emptyCells(puzzle)[0];
  GS.selectCell(game, cell);
  GS.input(game, puzzle.solution[cell]);
  GS.toggleFoldView(game);
  game.elapsedMs = 12345;
  const save = JSON.parse(JSON.stringify(GS.toSave(game)));

  const restored = GS.applySave(GS.createGame(puzzle), save);
  assert.equal(restored.values[cell], puzzle.solution[cell]);
  assert.equal(restored.foldView, 'fold');
  assert.equal(restored.elapsedMs, 12345);

  const foreign = { ...save, id: 'shape-shift-easy-1999-01-01' };
  const untouched = GS.applySave(GS.createGame(puzzle), foreign);
  assert.equal(untouched.values[cell], null, 'a save for another puzzle is ignored');

  const staleRules = { ...save, ruleVersion: 'shape-shift-easy-rules-v1' };
  const ignored = GS.applySave(GS.createGame(puzzle), staleRules);
  assert.equal(ignored.values[cell], null, 'a save from another rule version is ignored');
});

test('the save key includes the rule version so a redeploy cannot resume a stale board', () => {
  const game = GS.createGame(samplePuzzle());
  assert.match(GS.storageKey(game), /@shape-shift-easy-rules-v\d+$/);
});

test('completion history is keyed by day and never overwrites an earlier day', () => {
  let history = {};
  history = GS.recordCompletion(history, { dateKey: '2026-12-07', elapsedMs: 90000, completedAt: 1 });
  history = GS.recordCompletion(history, { dateKey: '2026-12-08', elapsedMs: 60000, completedAt: 2 });
  assert.equal(GS.completionFor(history, '2026-12-07').elapsedMs, 90000, 'yesterday is preserved');
  assert.equal(GS.completionFor(history, '2026-12-08').elapsedMs, 60000);
  assert.equal(GS.completionFor(history, '2026-12-09'), null);
});

test('a faster replay replaces the day record, a slower one does not', () => {
  let history = GS.recordCompletion({}, { dateKey: '2026-12-07', elapsedMs: 90000 });
  history = GS.recordCompletion(history, { dateKey: '2026-12-07', elapsedMs: 50000 });
  assert.equal(GS.completionFor(history, '2026-12-07').elapsedMs, 50000);
  history = GS.recordCompletion(history, { dateKey: '2026-12-07', elapsedMs: 80000 });
  assert.equal(GS.completionFor(history, '2026-12-07').elapsedMs, 50000, 'the best time stands');
});

test('todayKey follows the challenge calendar, not UTC', () => {
  const instant = new Date('2026-12-06T16:00:00Z');
  assert.equal(GS.todayKey('Asia/Tokyo', instant), '2026-12-07');
  assert.equal(GS.todayKey('UTC', instant), '2026-12-06');
});

/* ------------------------ Medium plays on its own 16-cell board ------------------------ */

test('a Medium game is created on the 16-cell model: values 1..8, fold sum 9, eight pairs', () => {
  const puzzle = mediumPuzzle();
  const game = GS.createGame(puzzle);
  assert.equal(game.model, SM, 'the game is bound to the Medium model, not the Easy one');
  assert.equal(game.model.CELL_IDS.length, 16);
  assert.equal(game.model.WING_VALUES.length, 8);
  assert.equal(game.model.FOLD_SUM, 9);
  assert.equal(GS.foldPairs(game).length, 8);
  assert.equal(GS.progress(game).total, 16);
  for (const id of SM.CELL_IDS) {
    if (puzzle.givens[id] != null) assert.equal(game.values[id], puzzle.givens[id], `${id} clue`);
    else assert.equal(game.values[id], null, `${id} empty`);
  }
});

test('a Medium puzzle is played to a valid 16-cell solution, and its hint is real', () => {
  const puzzle = mediumPuzzle();
  const game = GS.createGame(puzzle);
  for (const cell of mediumEmptyCells(puzzle)) {
    GS.selectCell(game, cell);
    GS.input(game, puzzle.solution[cell]);
  }
  assert.equal(game.completed, true);
  assert.equal(SM.isValidSolution(game.values), true);
  assert.equal(GS.progress(game).conflicts, 0);

  const hinted = GS.createGame(puzzle);
  const h = GS.hint(hinted);
  assert.ok(h, 'a hint is available');
  assert.equal(h.value, puzzle.solution[h.cell]);
  assert.match(h.cell, /^[LR][1-8]$/, 'the hinted cell is a Medium cell');
});

test('Easy and Medium saves live in separate slots and cannot cross levels', () => {
  const easy = GS.createGame(samplePuzzle());
  const medium = GS.createGame(mediumPuzzle());
  assert.notEqual(GS.storageKey(easy), GS.storageKey(medium));
  assert.match(GS.storageKey(medium), /^shapeshift-medium:save:shape-shift-medium-2026-12-07@shape-shift-medium-rules-v1$/);
  // The same day on the two levels is two ids, so neither save can ever land on the other's board.
  const mediumSave = JSON.parse(JSON.stringify(GS.toSave(medium)));
  mediumSave.elapsedMs = 9999;
  const ontoEasy = GS.applySave(GS.createGame(samplePuzzle()), mediumSave);
  assert.equal(ontoEasy.elapsedMs, 0, 'a Medium save is ignored on the Easy board');
  const easySave = JSON.parse(JSON.stringify(GS.toSave(GS.createGame(samplePuzzle()))));
  easySave.elapsedMs = 9999;
  const ontoMedium = GS.applySave(GS.createGame(mediumPuzzle()), easySave);
  assert.equal(ontoMedium.elapsedMs, 0, 'an Easy save is ignored on the Medium board');
});

test('a pre-6.1 twelve-cell Medium save is refused by the sixteen-cell board', () => {
  const puzzle = mediumPuzzle();
  // The old Medium ran on the shared Easy rules, so its save carries that version and twelve cells.
  const staleSave = {
    id: puzzle.id, // same day, same level name - only the rules moved
    dateKey: puzzle.dateKey,
    difficulty: 'medium',
    ruleVersion: 'shape-shift-easy-rules-v3',
    values: { L1: 1, L2: 2, L3: 3, L4: 4, L5: 5, L6: 6, R1: 6, R2: 5, R3: 4, R4: 3, R5: 2, R6: 1 },
    notes: {},
    foldView: 'open',
    mode: 'value',
    elapsedMs: 12345,
    completed: false,
    completedAt: null,
  };
  const restored = GS.applySave(GS.createGame(puzzle), staleSave);
  assert.equal(restored.ruleVersion, 'shape-shift-medium-rules-v1', 'the fresh board keeps its own rule version');
  assert.equal(restored.foldView, 'open');
  assert.equal(restored.elapsedMs, 0, 'nothing was restored from the twelve-cell board');
  for (const id of SM.CELL_IDS) {
    if (puzzle.givens[id] != null) assert.equal(restored.values[id], puzzle.givens[id], `${id} keeps only its clue`);
    else assert.equal(restored.values[id], null, `${id} was not written from the stale save`);
  }
  // An Easy save from the same day cannot land on the Medium board either.
  const easyOnMedium = GS.applySave(GS.createGame(puzzle), { ...GS.toSave(GS.createGame(samplePuzzle())) });
  assert.equal(easyOnMedium.elapsedMs, 0, 'a foreign level save is ignored');
});

/* ------------------------ Hard plays on its own 20-cell butterfly ------------------------ */

test('a Hard game is created on the 20-cell model: values 1..10, fold sum 11, ten pairs', () => {
  const puzzle = hardPuzzle();
  const game = GS.createGame(puzzle);
  assert.equal(game.model, SH, 'the game is bound to the Hard model, not Easy or Medium');
  assert.equal(game.model.CELL_IDS.length, 20);
  assert.equal(game.model.WING_VALUES.length, 10);
  assert.equal(game.model.FOLD_SUM, 11);
  assert.equal(GS.foldPairs(game).length, 10);
  assert.equal(GS.progress(game).total, 20);
  for (const id of SH.CELL_IDS) {
    if (puzzle.givens[id] != null) assert.equal(game.values[id], puzzle.givens[id], `${id} clue`);
    else assert.equal(game.values[id], null, `${id} empty`);
  }
});

test('ten is one legal value on the Hard board: input, notes, undo and erase', () => {
  const puzzle = hardPuzzle();
  // Find an empty cell whose only correct value is ten, so the digit is exercised on its own.
  const cell = hardEmptyCells(puzzle).find((id) => puzzle.solution[id] === 10);
  assert.ok(cell, 'the daily Hard board has an empty cell whose answer is ten');

  const game = GS.createGame(puzzle);
  GS.selectCell(game, cell);
  GS.input(game, 10);
  assert.equal(game.values[cell], 10, 'ten is stored as a single value, never split into 1 and 0');
  assert.deepEqual(game.notes[cell], []);

  GS.undo(game);
  assert.equal(game.values[cell], null, 'undo removes the ten cleanly');

  // Notes record, show and erase ten without leaving a stray 0.
  GS.setMode(game, 'notes');
  GS.input(game, 10);
  assert.deepEqual(game.notes[cell], [10], 'ten is a single pencil mark');
  GS.input(game, 10);
  assert.deepEqual(game.notes[cell], [], 'ten toggles off as one mark, not two');
  GS.setMode(game, 'value');

  GS.input(game, 10);
  GS.erase(game);
  assert.equal(game.values[cell], null, 'erase clears the ten');
  assert.deepEqual(game.notes[cell], [], 'erase leaves no pencil marks behind');
});

test('a Hard puzzle is played to a valid 20-cell solution, and its hint is real', () => {
  const puzzle = hardPuzzle();
  const game = GS.createGame(puzzle);
  for (const cell of hardEmptyCells(puzzle)) {
    GS.selectCell(game, cell);
    GS.input(game, puzzle.solution[cell]);
  }
  assert.equal(game.completed, true);
  assert.equal(SH.isValidSolution(game.values), true);
  assert.equal(GS.progress(game).conflicts, 0);

  const hinted = GS.createGame(puzzle);
  const h = GS.hint(hinted);
  assert.ok(h, 'a hint is available');
  assert.equal(h.value, puzzle.solution[h.cell]);
  assert.match(h.cell, /^[LR]([1-9]|10)$/, 'the hinted cell is a Hard cell');
});

test('a Hard restart returns to the clues and clears the ten', () => {
  const puzzle = hardPuzzle();
  const game = GS.createGame(puzzle);
  const cell = hardEmptyCells(puzzle).find((id) => puzzle.solution[id] === 10);
  GS.selectCell(game, cell);
  GS.input(game, 10);
  GS.restart(game);
  for (const id of SH.CELL_IDS) {
    if (puzzle.givens[id] != null) assert.equal(game.values[id], puzzle.givens[id], `${id} clue`);
    else assert.equal(game.values[id], null, `${id} cleared`);
  }
  assert.equal(game.history.length, 0);
  assert.equal(game.completed, false);
});

test('Easy, Medium and Hard saves live in separate slots and cannot cross levels', () => {
  const easy = GS.createGame(samplePuzzle());
  const medium = GS.createGame(mediumPuzzle());
  const hard = GS.createGame(hardPuzzle());
  assert.notEqual(GS.storageKey(hard), GS.storageKey(easy));
  assert.notEqual(GS.storageKey(hard), GS.storageKey(medium));
  assert.match(GS.storageKey(hard), /^shapeshift-hard:save:shape-shift-hard-2026-12-01@shape-shift-hard-rules-v1$/);

  const hardSave = JSON.parse(JSON.stringify(GS.toSave(hard)));
  hardSave.elapsedMs = 9999;
  assert.equal(GS.applySave(GS.createGame(samplePuzzle()), hardSave).elapsedMs, 0, 'a Hard save is ignored on the Easy board');
  assert.equal(GS.applySave(GS.createGame(mediumPuzzle()), hardSave).elapsedMs, 0, 'a Hard save is ignored on the Medium board');
  const easySave = JSON.parse(JSON.stringify(GS.toSave(GS.createGame(samplePuzzle()))));
  easySave.elapsedMs = 9999;
  assert.equal(GS.applySave(GS.createGame(hardPuzzle()), easySave).elapsedMs, 0, 'an Easy save is ignored on the Hard board');
});

test('the save key includes the Hard rule version so a redeploy cannot resume a stale board', () => {
  const game = GS.createGame(hardPuzzle());
  assert.match(GS.storageKey(game), /@shape-shift-hard-rules-v1$/);
});

test('a save that carries a ten round-trips through the Hard board', () => {
  const puzzle = hardPuzzle();
  const game = GS.createGame(puzzle);
  const cell = hardEmptyCells(puzzle).find((id) => puzzle.solution[id] === 10);
  GS.selectCell(game, cell);
  GS.input(game, 10);
  GS.toggleFoldView(game);
  const save = JSON.parse(JSON.stringify(GS.toSave(game)));

  const restored = GS.applySave(GS.createGame(puzzle), save);
  assert.equal(restored.values[cell], 10, 'the ten survives save / restore as one value');
  assert.equal(restored.foldView, 'fold');

  const staleRules = { ...save, ruleVersion: 'shape-shift-medium-rules-v1' };
  assert.equal(GS.applySave(GS.createGame(puzzle), staleRules).values[cell], null, 'a save from another level is ignored');
});

/* --------------------- Hell Expert plays on its own 28-cell butterfly --------------------- */

test('a Hell Expert game is created on the 28-cell model: values 1..14, fold sum 15, fourteen pairs', () => {
  const puzzle = hellExpertPuzzle();
  const game = GS.createGame(puzzle);
  assert.equal(game.model, SHE, 'the game is bound to the Hell Expert model');
  assert.equal(game.model.CELL_IDS.length, 28);
  assert.equal(game.model.WING_VALUES.length, 14);
  assert.equal(game.model.FOLD_SUM, 15);
  assert.equal(GS.foldPairs(game).length, 14);
  assert.equal(GS.progress(game).total, 28);
  for (const id of SHE.CELL_IDS) {
    if (puzzle.givens[id] != null) assert.equal(game.values[id], puzzle.givens[id], `${id} clue`);
    else assert.equal(game.values[id], null, `${id} empty`);
  }
});

test('fourteen is one legal value on the Hell Expert board: input, notes, undo and erase', () => {
  const puzzle = hellExpertPuzzle();
  // Find an empty cell whose only correct value is fourteen, so the widest value is exercised alone.
  const cell = hellExpertEmptyCells(puzzle).find((id) => puzzle.solution[id] === 14);
  assert.ok(cell, 'the daily Hell Expert board has an empty cell whose answer is fourteen');

  const game = GS.createGame(puzzle);
  GS.selectCell(game, cell);
  GS.input(game, 14);
  assert.equal(game.values[cell], 14, 'fourteen is stored as a single value, never split into 1 and 4');
  assert.deepEqual(game.notes[cell], []);

  GS.undo(game);
  assert.equal(game.values[cell], null, 'undo removes the fourteen cleanly');

  // Notes record, show and erase fourteen without leaving a stray digit.
  GS.setMode(game, 'notes');
  GS.input(game, 14);
  assert.deepEqual(game.notes[cell], [14], 'fourteen is a single pencil mark');
  GS.input(game, 14);
  assert.deepEqual(game.notes[cell], [], 'fourteen toggles off as one mark, not two');
  GS.setMode(game, 'value');

  GS.input(game, 14);
  GS.erase(game);
  assert.equal(game.values[cell], null, 'erase clears the fourteen');
  assert.deepEqual(game.notes[cell], [], 'erase leaves no pencil marks behind');
});

test('a Hell Expert puzzle is played to a valid 28-cell solution, and its hint is real', () => {
  const puzzle = hellExpertPuzzle();
  const game = GS.createGame(puzzle);
  for (const cell of hellExpertEmptyCells(puzzle)) {
    GS.selectCell(game, cell);
    GS.input(game, puzzle.solution[cell]);
  }
  assert.equal(game.completed, true);
  assert.equal(SHE.isValidSolution(game.values), true);
  assert.equal(GS.progress(game).conflicts, 0);

  const hinted = GS.createGame(puzzle);
  const h = GS.hint(hinted);
  assert.ok(h, 'a hint is available');
  assert.equal(h.value, puzzle.solution[h.cell]);
  assert.match(h.cell, /^[LR]([1-9]|1[0-4])$/, 'the hinted cell is a Hell Expert cell');
});

test('Hell Expert and the other levels keep separate save slots keyed by their stream key', () => {
  const expert = GS.createGame(hellExpertPuzzle());
  const hard = GS.createGame(hardPuzzle());
  assert.notEqual(GS.storageKey(expert), GS.storageKey(hard));
  assert.match(GS.storageKey(expert), /^shapeshift-hell-expert:save:shape-shift-hell-expert-2026-12-01@shape-shift-hell-expert-rules-v1$/);

  const expertSave = JSON.parse(JSON.stringify(GS.toSave(expert)));
  expertSave.elapsedMs = 9999;
  assert.equal(GS.applySave(GS.createGame(hardPuzzle()), expertSave).elapsedMs, 0, 'a Hell Expert save is ignored on the Hard board');
  const hardSave = JSON.parse(JSON.stringify(GS.toSave(hard)));
  hardSave.elapsedMs = 9999;
  assert.equal(GS.applySave(GS.createGame(hellExpertPuzzle()), hardSave).elapsedMs, 0, 'a Hard save is ignored on the Hell Expert board');
});

test('a save that carries a fourteen round-trips through the Hell Expert board', () => {
  const puzzle = hellExpertPuzzle();
  const game = GS.createGame(puzzle);
  const cell = hellExpertEmptyCells(puzzle).find((id) => puzzle.solution[id] === 14);
  GS.selectCell(game, cell);
  GS.input(game, 14);
  GS.toggleFoldView(game);
  const save = JSON.parse(JSON.stringify(GS.toSave(game)));

  const restored = GS.applySave(GS.createGame(puzzle), save);
  assert.equal(restored.values[cell], 14, 'the fourteen survives save / restore as one value');
  assert.equal(restored.foldView, 'fold');

  const staleRules = { ...save, ruleVersion: 'shape-shift-hell-rules-v1' };
  assert.equal(GS.applySave(GS.createGame(puzzle), staleRules).values[cell], null, 'a save from another level is ignored');
});

/* ---- §7: a full board is never silent — conflicts() must cover every rule family ---- */

// The bug this guards: a 28-cell board could be filled so that Rule A, B and C all hold but a
// cross-wing vein (Rule D) is broken. isValidSolution() then returned false (no completion, no
// flight) while conflicts() — which only looked at the within-wing ribs — returned an empty set.
// The player saw a full board, no win and nothing flagged. conflicts() now checks the cross veins
// too, so "full and not complete" always implies "at least one flagged cell".
test('a full Hell Expert board that breaks only a cross-wing vein is flagged, not silent', () => {
  const board = SHE.bandLefts()
    .map((left) => SHE.boardFromLeftWing(left))
    .find((b) => SHE.ruleA(b) && SHE.ruleB(b) && SHE.ruleCAll(b) && !SHE.ruleDAll(b));
  assert.ok(board, 'a full board that keeps A/B/C but breaks a cross-wing vein exists');

  const game = GS.createGame({ id: 'probe', dateKey: '2026-12-01', difficulty: 'hell-expert', ruleVersion: 'probe-v1', givens: board });
  const p = GS.progress(game);
  assert.equal(p.filled, 28, 'every cell holds a digit');
  assert.equal(game.completed, false, 'a cross-wing violation is not a solution');
  assert.ok(p.conflicts > 0, 'the broken cross-wing cells are reported, so the full board is never silent');
  assert.equal(SHE.isValidSolution(game.values), false);
});

test('the true Hell Expert solution completes cleanly with no flagged cells', () => {
  const puzzle = hellExpertPuzzle();
  const game = GS.createGame(puzzle);
  for (const cell of hellExpertEmptyCells(puzzle)) {
    GS.selectCell(game, cell);
    GS.input(game, puzzle.solution[cell]);
  }
  const p = GS.progress(game);
  assert.equal(p.filled, p.total, 'the board is full');
  assert.equal(game.completed, true, 'a genuine solution completes');
  assert.equal(p.conflicts, 0, 'and it flags nothing');
});
