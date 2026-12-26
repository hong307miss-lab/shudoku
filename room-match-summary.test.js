const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  castAuthoritativeArcadeTool,
  createAuthoritativeRoundState,
  resolveAuthoritativeSelection,
  setAuthoritativeRestartVote,
  submitAuthoritativeCell,
  toPublicRoundState,
} = require("./room-round-engine");

const ROOT = __dirname;
const roomServiceSource = fs.readFileSync(path.join(ROOT, "room-service.js"), "utf8");

// The room's win-streak bookkeeping is a pure function of the room object, so it is lifted out of
// room-service.js and exercised directly rather than booting a socket server for one assertion.
function extractFunctionSource(functionName, source) {
  const signature = `function ${functionName}(`;
  const startIndex = source.indexOf(signature);

  if (startIndex < 0) {
    throw new Error(`Unable to find ${functionName}`);
  }

  let parenDepth = 0;
  let cursor = startIndex + signature.length - 1;

  for (; cursor < source.length; cursor += 1) {
    const char = source[cursor];

    if (char === "(") {
      parenDepth += 1;
    } else if (char === ")") {
      parenDepth -= 1;

      if (parenDepth === 0) {
        break;
      }
    }
  }

  const bodyStart = source.indexOf("{", cursor);
  let depth = 0;
  let endIndex = bodyStart;

  for (; endIndex < source.length; endIndex += 1) {
    const char = source[endIndex];

    if (char === "{") {
      depth += 1;
    } else if (char === "}") {
      depth -= 1;

      if (depth === 0) {
        endIndex += 1;
        break;
      }
    }
  }

  return source.slice(startIndex, endIndex);
}

const recordRoomMatchOutcome = new Function(
  `${extractFunctionSource("recordRoomMatchOutcome", roomServiceSource)}; return recordRoomMatchOutcome;`,
)();

const T0 = 1_730_000_000_000;

function createRound(matchMode, boardSize = 4) {
  return createAuthoritativeRoundState({
    matchMode,
    selection: resolveAuthoritativeSelection({ difficulty: "easy", puzzleIndex: 0, boardSize }),
    createdAt: T0,
  });
}

function editableIndexes(roundState) {
  return roundState.cells
    .map((cell, index) => ({ cell, index }))
    .filter(({ cell }) => !cell.given)
    .map(({ index }) => index);
}

let requestSeq = 0;

// The engine only accepts request ids of eight characters or more, so every id is padded to shape.
function submit(roundState, player, index, digit, receivedAt) {
  requestSeq += 1;

  return submitAuthoritativeCell(roundState, {
    player,
    requestId: `req-${String(requestSeq).padStart(6, "0")}`,
    roundId: roundState.roundId,
    cellIndex: index,
    digit,
    action: "set",
    clientSeq: requestSeq,
    receivedAt,
  }).roundState;
}

function cast(roundState, player, tool, receivedAt) {
  requestSeq += 1;

  return castAuthoritativeArcadeTool(roundState, {
    player,
    requestId: `req-${String(requestSeq).padStart(6, "0")}`,
    roundId: roundState.roundId,
    tool,
    clientSeq: requestSeq,
    receivedAt,
  });
}

function wrongDigitFor(roundState, index) {
  const solution = roundState.solution[index];
  return solution === "4" ? "1" : "4";
}

/* ----------------------------------------------------------------- *
 * Telemetry: a live round carries no summary, only its counters
 * ----------------------------------------------------------------- */

test("a live round ships no match summary and starts every counter at zero", () => {
  const roundState = createRound("versus");

  assert.deepEqual(roundState.matchStats.A, {
    maxStreak: 0,
    currentStreak: 0,
    attacksCast: 0,
    attacksHit: 0,
    blindCellsFilled: 0,
    quakeCellsFilled: 0,
    shieldsTriggered: 0,
    timesFrozen: 0,
    timesInked: 0,
    correctFills: 0,
    mistakes: 0,
  });
  assert.equal(roundState.matchSummary, null);
  assert.equal(toPublicRoundState(roundState, T0).matchSummary, null);
});

test("the first-try streak survives a wrong guess while the record keeps the peak", () => {
  let roundState = createRound("versus");
  const editable = editableIndexes(roundState);

  editable.slice(0, 3).forEach((index, offset) => {
    roundState = submit(roundState, "A", index, roundState.solution[index], T0 + 1 + offset);
  });

  assert.equal(roundState.matchStats.A.correctFills, 3);
  assert.equal(roundState.matchStats.A.maxStreak, 3);
  assert.equal(roundState.matchStats.A.currentStreak, 3);

  roundState = submit(roundState, "A", editable[3], wrongDigitFor(roundState, editable[3]), T0 + 10);

  assert.equal(roundState.matchStats.A.mistakes, 1);
  assert.equal(roundState.matchStats.A.currentStreak, 0);
  assert.equal(roundState.matchStats.A.maxStreak, 3);
  assert.equal(roundState.matchStats.A.correctFills, 3);
});

/* ----------------------------------------------------------------- *
 * Telemetry: casts, hits, shields and the effects that land
 * ----------------------------------------------------------------- */

test("a cast is counted apart from the hits it actually lands", () => {
  let roundState = createRound("versus");

  roundState.arcade.A.energy = 2;
  const ink = cast(roundState, "A", "ink_bomb", T0 + 1);
  assert.equal(ink.accepted, true);
  roundState = ink.roundState;

  assert.equal(roundState.matchStats.A.attacksCast, 1);
  assert.equal(roundState.matchStats.A.attacksHit, 1);
  assert.equal(roundState.matchStats.B.timesInked, 1);

  // B's shield eats A's next tool whole: still a cast, never a hit.
  roundState.arcade.B.shield = true;
  roundState.arcade.A.energy = 2;
  roundState.arcade.A.cooldownUntil = 0;
  const shielded = cast(roundState, "A", "earthquake", T0 + 4000);
  assert.equal(shielded.blocked, true);
  assert.equal(shielded.reason, "shield");
  roundState = shielded.roundState;

  assert.equal(roundState.matchStats.A.attacksCast, 2);
  assert.equal(roundState.matchStats.A.attacksHit, 1);
  assert.equal(roundState.matchStats.B.shieldsTriggered, 1);

  // A clean freeze then lands normally and is charged to the opponent.
  roundState.arcade.A.energy = 2;
  roundState.arcade.A.cooldownUntil = 0;
  const freeze = cast(roundState, "A", "freeze_lock", T0 + 8000);
  assert.equal(freeze.accepted, true);
  roundState = freeze.roundState;

  assert.equal(roundState.matchStats.A.attacksCast, 3);
  assert.equal(roundState.matchStats.A.attacksHit, 2);
  assert.equal(roundState.matchStats.B.timesFrozen, 1);
});

test("fills made while blinded or shaken are counted for the covered seat", () => {
  let roundState = createRound("versus");
  const editable = editableIndexes(roundState);

  roundState.arcade.A.energy = 2;
  roundState = cast(roundState, "A", "ink_bomb", T0 + 1).roundState;

  // The ink is up for 2500ms: both fills inside the window count, the one after it does not.
  roundState = submit(roundState, "B", editable[0], roundState.solution[editable[0]], T0 + 100);
  roundState = submit(roundState, "B", editable[1], roundState.solution[editable[1]], T0 + 200);
  assert.equal(roundState.matchStats.B.blindCellsFilled, 2);

  roundState = submit(roundState, "B", editable[2], roundState.solution[editable[2]], T0 + 3000);
  assert.equal(roundState.matchStats.B.blindCellsFilled, 2);

  roundState.arcade.A.energy = 2;
  roundState.arcade.A.cooldownUntil = 0;
  roundState = cast(roundState, "A", "earthquake", T0 + 3000).roundState;
  roundState = submit(roundState, "B", editable[3], roundState.solution[editable[3]], T0 + 3100);

  assert.equal(roundState.matchStats.B.quakeCellsFilled, 1);
});

/* ----------------------------------------------------------------- *
 * The frozen summary
 * ----------------------------------------------------------------- */

test("completing a versus board freezes a shareable match summary", () => {
  let roundState = createRound("versus");
  const editable = editableIndexes(roundState);
  const aCells = editable.slice(0, 6);
  const bCells = editable.slice(6);

  aCells.forEach((index, offset) => {
    roundState = submit(roundState, "A", index, roundState.solution[index], T0 + 1 + offset);
  });
  bCells.forEach((index, offset) => {
    roundState = submit(roundState, "B", index, roundState.solution[index], T0 + 100 + offset);
  });

  assert.equal(roundState.status, "completed");

  const summary = toPublicRoundState(roundState, T0 + 500).matchSummary;
  assert.ok(summary);
  assert.equal(summary.matchMode, "versus");
  assert.equal(summary.boardSize, 4);
  assert.equal(summary.winner, "A");
  assert.equal(summary.stats.A.correctFills, 6);
  assert.equal(summary.stats.B.correctFills, 1);
  // The loser's "cells left" is every square the winner claimed (and vice versa).
  assert.equal(summary.cellsLeft.A, 1);
  assert.equal(summary.cellsLeft.B, 6);
  assert.equal(summary.contributionPct.A, Math.round((6 / 7) * 100));
  assert.equal(summary.contributionPct.A + summary.contributionPct.B, 100);
  assert.equal(summary.totalMistakes, 0);
  // Cross-round fields stay untouched until the room records the win.
  assert.equal(summary.streakBroken, 0);
  assert.equal(summary.winStreak, 0);
});

test("the co-op summary splits the board by correct fills and totals the mistakes", () => {
  let roundState = createRound("coop");
  const editable = editableIndexes(roundState);
  const aCells = editable.slice(0, 4);
  const bCells = editable.slice(4);

  // One wrong guess, then corrected: it counts as a mistake but never as a fill of its own.
  roundState = submit(roundState, "A", aCells[0], wrongDigitFor(roundState, aCells[0]), T0 + 1);

  aCells.forEach((index, offset) => {
    roundState = submit(roundState, "A", index, roundState.solution[index], T0 + 2 + offset);
  });
  bCells.forEach((index, offset) => {
    roundState = submit(roundState, "B", index, roundState.solution[index], T0 + 100 + offset);
  });

  assert.equal(roundState.status, "completed");

  const summary = toPublicRoundState(roundState, T0 + 500).matchSummary;
  assert.ok(summary);
  assert.equal(summary.matchMode, "coop");
  assert.equal(summary.winner, "");
  assert.equal(summary.totalMistakes, 1);
  assert.equal(summary.contributionPct.A, Math.round((4 / 7) * 100));
  assert.equal(summary.contributionPct.A + summary.contributionPct.B, 100);
});

test("a restart wipes the telemetry the completed round published", () => {
  let roundState = createRound("versus");
  const editable = editableIndexes(roundState);

  roundState = submit(roundState, "A", editable[0], roundState.solution[editable[0]], T0 + 1);
  assert.equal(roundState.matchStats.A.correctFills, 1);

  // A stale summary is impossible on a live round, but the restart branch still has to clear it.
  roundState.matchSummary = { matchMode: "versus", winner: "A" };

  const votedA = setAuthoritativeRestartVote(roundState, {
    player: "A",
    requestId: "restart-vote-a",
    roundId: roundState.roundId,
    vote: true,
    receivedAt: T0 + 2,
  });
  assert.equal(votedA.restarted, false);

  const votedB = setAuthoritativeRestartVote(votedA.roundState, {
    player: "B",
    requestId: "restart-vote-b",
    roundId: votedA.roundState.roundId,
    vote: true,
    receivedAt: T0 + 3,
  });

  assert.equal(votedB.restarted, true);
  assert.equal(votedB.roundState.matchSummary, null);
  assert.equal(votedB.roundState.matchStats.A.correctFills, 0);
  assert.equal(votedB.roundState.matchStats.A.currentStreak, 0);
});

/* ----------------------------------------------------------------- *
 * The room's cross-round win streak
 * ----------------------------------------------------------------- */

function makeRoom(winner) {
  return {
    roundState: { matchSummary: { winner, streakBroken: 0, winStreak: 0 } },
    winStreaks: { A: 0, B: 0 },
  };
}

test("the room stamps the win streak onto the summary exactly once", () => {
  const room = makeRoom("A");

  recordRoomMatchOutcome(room);
  assert.equal(room.roundState.matchSummary.winStreak, 1);
  assert.equal(room.roundState.matchSummary.streakBroken, 0);
  assert.deepEqual(room.winStreaks, { A: 1, B: 0 });

  // The summary is frozen at completion, so a second pass must never double-count it.
  recordRoomMatchOutcome(room);
  assert.equal(room.roundState.matchSummary.winStreak, 1);
  assert.deepEqual(room.winStreaks, { A: 1, B: 0 });

  room.roundState = { matchSummary: { winner: "A", streakBroken: 0, winStreak: 0 } };
  recordRoomMatchOutcome(room);
  assert.equal(room.roundState.matchSummary.winStreak, 2);
  assert.equal(room.roundState.matchSummary.streakBroken, 0);
  assert.deepEqual(room.winStreaks, { A: 2, B: 0 });
});

test("a win reports how many games of the loser's streak it ended", () => {
  const room = makeRoom("B");
  room.winStreaks = { A: 3, B: 0 };

  recordRoomMatchOutcome(room);

  assert.equal(room.roundState.matchSummary.streakBroken, 3);
  assert.equal(room.roundState.matchSummary.winStreak, 1);
  assert.deepEqual(room.winStreaks, { A: 0, B: 1 });
});

test("a tie leaves both streaks alone and stamps nothing", () => {
  const room = makeRoom("");
  room.winStreaks = { A: 2, B: 5 };

  recordRoomMatchOutcome(room);

  assert.equal(room.roundState.matchSummary.winStreak, 0);
  assert.equal(room.roundState.matchSummary.streakBroken, 0);
  assert.deepEqual(room.winStreaks, { A: 2, B: 5 });
});
