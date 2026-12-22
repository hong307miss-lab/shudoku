const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");
const boardSpec = require("./board-spec.js");

const ROUND_PROTOCOL_VERSION = 3;
const ROUND_ENGINE_VERSION = "p2-phase-d";

const ROUND_TIMINGS = Object.freeze({
  contestWindowMs: 320,
  versusFreezeDurationMs: 1500,
  coopHeartWindowMs: 180,
  coopEffectDurationMs: 900,
  versusEffectDurationMs: 700,
});

const VERSUS_SCORING_RULES = Object.freeze({
  correctClaimPoints: 1,
  wrongClaimPoints: -1,
  contestBonusPoints: 0,
  bombPenaltyPoints: 0,
});

// Classic Arcade (Versus powerups). Every timer below is authoritative on the server: the client
// only renders what this state says, so a laggy or patched client can never shorten a hit or grant
// itself extra energy.
const ARCADE_RULES = Object.freeze({
  comboPerEnergy: 3,
  maxEnergy: 2,
  globalCooldownMs: 3000,
  inkBombDurationMs: 2500,
  earthquakeDurationMs: 2000,
  freezeLockDurationMs: 3000,
  freezeLockMaxCells: 2,
  shieldBlockEffectMs: 900,
  castFlashEffectMs: 700,
});

// Hotkey order is the array order: 1 Ink Bomb, 2 Earthquake, 3 Freeze Lock, 4 Shield.
const ARCADE_TOOLS = Object.freeze(["ink_bomb", "earthquake", "freeze_lock", "shield"]);
const ARCADE_ATTACK_TOOLS = Object.freeze(["ink_bomb", "earthquake", "freeze_lock"]);

// `ARCADE_RULES` is the 9×9 baseline and every value in it holds for the 6×6 board too. A 4×4 board
// simply has too few empty squares for a three-fill combo to pay out inside a short match, so the one
// size-dependent rule — how many first-correct fills buy a power-up — is read from the shared board
// spec here rather than frozen into the constant.
function resolveArcadeRules(boardSize) {
  return {
    ...ARCADE_RULES,
    comboPerEnergy: boardSpec.getArcadeComboPerEnergy(boardSize),
  };
}

const MAX_REQUEST_LEDGER_SIZE = 256;
const MAX_UNDO_STACK_SIZE = 64;

const puzzleBankCache = new Map();
const puzzleSolutionCache = new Map();

const PUZZLE_BANK_FILES = Object.freeze({
  easy: {
    filePath: path.join(__dirname, "puzzle-bank", "easy.js"),
    globalName: "SUDOKU_PUZZLE_BANK_EASY",
  },
  medium: {
    filePath: path.join(__dirname, "puzzle-bank", "medium.js"),
    globalName: "SUDOKU_PUZZLE_BANK_MEDIUM",
  },
  hard: {
    filePath: path.join(__dirname, "puzzle-bank", "hard.js"),
    globalName: "SUDOKU_PUZZLE_BANK_HARD",
  },
});

// The 4×4 and 6×6 banks ship one file per board size rather than one per difficulty: each file is an
// object keyed by the same `{ easy, medium, hard }` the 9×9 banks are flattened into, so a caller can
// pick a puzzle by board size and difficulty with a single lookup.
const BOARD_SIZE_BANK_FILES = Object.freeze({
  4: {
    filePath: path.join(__dirname, "puzzle-bank", "board4.js"),
    globalName: "SUDOKU_PUZZLE_BANK_4",
  },
  6: {
    filePath: path.join(__dirname, "puzzle-bank", "board6.js"),
    globalName: "SUDOKU_PUZZLE_BANK_6",
  },
});

const CONTENT_CONFIG_FILE = path.join(__dirname, "game-content.js");
const CONTENT_CONFIG_GLOBAL = "SUDOKU_CONTENT";
let contentConfigCache = null;

class RoundRevisionMismatchError extends Error {
  constructor(expectedRevision, receivedRevision) {
    super(`Round revision mismatch. Expected ${expectedRevision}, received ${receivedRevision}.`);
    this.name = "RoundRevisionMismatchError";
    this.code = "ROUND_REVISION_MISMATCH";
    this.expectedRevision = expectedRevision;
    this.receivedRevision = receivedRevision;
  }
}

function cloneCell(cell) {
  return {
    given: cell.given === true,
    value: typeof cell.value === "string" ? cell.value : "",
    owner: cell.owner === "A" || cell.owner === "B" || cell.owner === "given" ? cell.owner : null,
    peerEdited: cell.peerEdited === true,
    locked: cell.locked === true,
    claimCorrect: cell.claimCorrect === true ? true : cell.claimCorrect === false ? false : null,
    notes: cloneNotes(cell.notes),
    version: Number.isInteger(cell.version) ? cell.version : 0,
    lastCommitAt: Number.isFinite(cell.lastCommitAt) ? Number(cell.lastCommitAt) : null,
    lastCommitBy: cell.lastCommitBy === "A" || cell.lastCommitBy === "B" ? cell.lastCommitBy : null,
  };
}

function cloneUndoStackByPlayer(undoStackByPlayer) {
  const source = undoStackByPlayer && typeof undoStackByPlayer === "object" ? undoStackByPlayer : {};

  return {
    A: Array.isArray(source.A) ? source.A.map(cloneUndoEntry) : [],
    B: Array.isArray(source.B) ? source.B.map(cloneUndoEntry) : [],
  };
}

function cloneUndoEntry(entry) {
  if (!entry || typeof entry !== "object") {
    return {};
  }

  return {
    cellIndex: Number.isInteger(entry.cellIndex) ? entry.cellIndex : -1,
    action: typeof entry.action === "string" ? entry.action : "set",
    digit: typeof entry.digit === "string" ? entry.digit : "",
    scored: entry.scored === true,
    before: cloneCell(entry.before),
    after: cloneCell(entry.after),
  };
}

function createArcadePlayerState() {
  return {
    // combo counts first-correct fills toward the next energy point. It resets on a wrong entry and
    // whenever it pays out, so it never grows past `comboPerEnergy`.
    combo: 0,
    energy: 0,
    cooldownUntil: 0,
    shield: false,
    // scoredCells remembers every cell that already paid combo credit, so clearing and refilling the
    // same cell cannot be farmed for a second point of energy.
    scoredCells: [],
    // The single negative effect this player is currently suffering, or null. Versus only ever lets
    // one land per player, which is what makes a fresh hit show as "immune" instead of stacking.
    attack: null,
  };
}

function cloneArcadePlayerState(state) {
  const source = state && typeof state === "object" ? state : {};

  return {
    combo: Number.isInteger(source.combo) && source.combo > 0 ? source.combo : 0,
    energy: Number.isInteger(source.energy) && source.energy > 0 ? source.energy : 0,
    cooldownUntil: Number.isFinite(source.cooldownUntil) ? Number(source.cooldownUntil) : 0,
    shield: source.shield === true,
    scoredCells: Array.isArray(source.scoredCells)
      ? source.scoredCells.filter((index) => Number.isInteger(index) && index >= 0)
      : [],
    attack: source.attack && typeof source.attack === "object"
      ? {
        ...source.attack,
        cells: Array.isArray(source.attack.cells) ? [...source.attack.cells] : [],
      }
      : null,
  };
}

function cloneArcadeState(arcade) {
  const source = arcade && typeof arcade === "object" ? arcade : {};

  return {
    A: cloneArcadePlayerState(source.A),
    B: cloneArcadePlayerState(source.B),
  };
}

// Per-seat telemetry that the post-match highlight badges and the Discord battle report are built
// from. Every field is incremented at the one authoritative place its event happens, and the whole
// block is frozen into `matchSummary` the moment the round completes — before `resetArcadeState()`
// throws away the seat state those numbers were read from.
function createMatchStats() {
  return {
    // `arcade.combo` cannot stand in for this: it is zeroed whenever it pays out an energy point, so
    // the longest run of first-try correct fills needs a counter of its own.
    maxStreak: 0,
    currentStreak: 0,
    // Offensive casts and the subset that actually landed. A cast eaten by a shield or by an already
    // live attack is a cast, never a hit.
    attacksCast: 0,
    attacksHit: 0,
    // Correct fills made while this seat was the one blinded by an Ink Bomb / shaken by an
    // Earthquake.
    blindCellsFilled: 0,
    quakeCellsFilled: 0,
    // Incoming attacks this seat's own shield ate, and incoming attacks that landed on it.
    shieldsTriggered: 0,
    timesFrozen: 0,
    timesInked: 0,
    // Co-op bookkeeping: how much of the board each seat solved, and how often it guessed wrong.
    correctFills: 0,
    mistakes: 0,
  };
}

function readMatchCount(value) {
  return Number.isInteger(value) && value > 0 ? value : 0;
}

function cloneMatchStats(stats) {
  const source = stats && typeof stats === "object" ? stats : {};

  return {
    maxStreak: readMatchCount(source.maxStreak),
    currentStreak: readMatchCount(source.currentStreak),
    attacksCast: readMatchCount(source.attacksCast),
    attacksHit: readMatchCount(source.attacksHit),
    blindCellsFilled: readMatchCount(source.blindCellsFilled),
    quakeCellsFilled: readMatchCount(source.quakeCellsFilled),
    shieldsTriggered: readMatchCount(source.shieldsTriggered),
    timesFrozen: readMatchCount(source.timesFrozen),
    timesInked: readMatchCount(source.timesInked),
    correctFills: readMatchCount(source.correctFills),
    mistakes: readMatchCount(source.mistakes),
  };
}

function cloneMatchSummary(summary) {
  if (!summary || typeof summary !== "object") {
    return null;
  }

  return {
    matchMode: summary.matchMode === "versus" ? "versus" : "coop",
    boardSize: readMatchCount(summary.boardSize),
    winner: summary.winner === "A" || summary.winner === "B" ? summary.winner : "",
    completedAt: Number.isFinite(summary.completedAt) ? Number(summary.completedAt) : null,
    stats: {
      A: cloneMatchStats(summary.stats?.A),
      B: cloneMatchStats(summary.stats?.B),
    },
    // Non-given squares this seat never claimed. In Versus that is exactly the number of cells the
    // opponent took, which is what "lost with 1 cell left" is measured against.
    cellsLeft: {
      A: readMatchCount(summary.cellsLeft?.A),
      B: readMatchCount(summary.cellsLeft?.B),
    },
    contributionPct: {
      A: readMatchCount(summary.contributionPct?.A),
      B: readMatchCount(summary.contributionPct?.B),
    },
    totalMistakes: readMatchCount(summary.totalMistakes),
    streakBroken: readMatchCount(summary.streakBroken),
    winStreak: readMatchCount(summary.winStreak),
  };
}

function cloneRoundState(roundState) {
  return {
    ...roundState,
    scoringRules: { ...roundState.scoringRules },
    timings: { ...roundState.timings },
    arcadeRules: { ...roundState.arcadeRules },
    arcade: cloneArcadeState(roundState.arcade),
    matchStats: {
      A: cloneMatchStats(roundState.matchStats?.A),
      B: cloneMatchStats(roundState.matchStats?.B),
    },
    matchSummary: cloneMatchSummary(roundState.matchSummary),
    scores: { ...roundState.scores },
    restartVotes: {
      A: roundState.restartVotes?.A === true,
      B: roundState.restartVotes?.B === true,
    },
    undoStackByPlayer: cloneUndoStackByPlayer(roundState.undoStackByPlayer),
    playerStates: {
      A: { ...roundState.playerStates.A },
      B: { ...roundState.playerStates.B },
    },
    cells: roundState.cells.map(cloneCell),
    recentEffects: roundState.recentEffects.map((effect) => ({ ...effect })),
    requestLedger: {
      requestIds: [...roundState.requestLedger.requestIds],
      lastClientSeqByPlayer: {
        A: Number.isInteger(roundState.requestLedger.lastClientSeqByPlayer.A)
          ? roundState.requestLedger.lastClientSeqByPlayer.A
          : 0,
        B: Number.isInteger(roundState.requestLedger.lastClientSeqByPlayer.B)
          ? roundState.requestLedger.lastClientSeqByPlayer.B
          : 0,
      },
    },
    interactionLedger: {
      byCell: Object.fromEntries(
        Object.entries(roundState.interactionLedger?.byCell || {}).map(([cellIndex, submission]) => [
          cellIndex,
          cloneInteractionEntry(submission),
        ]),
      ),
    },
  };
}

function cloneInteractionEntry(entry) {
  if (!entry || typeof entry !== "object") {
    return {};
  }

  return {
    ...entry,
    resolvedLosers: entry.resolvedLosers && typeof entry.resolvedLosers === "object"
      ? { ...entry.resolvedLosers }
      : {},
  };
}

function createEmptyNotes() {
  return { A: {}, B: {} };
}

function cloneNotes(notes) {
  const source = notes && typeof notes === "object" && !Array.isArray(notes) ? notes : {};
  const nextNotes = createEmptyNotes();

  ["A", "B"].forEach((seat) => {
    const seatNotes = source[seat];

    if (!seatNotes || typeof seatNotes !== "object" || Array.isArray(seatNotes)) {
      return;
    }

    Object.keys(seatNotes).forEach((digit) => {
      if (/^[1-9]$/.test(digit) && seatNotes[digit]) {
        nextNotes[seat][digit] = true;
      }
    });
  });

  return nextNotes;
}

function readPuzzleBank(difficulty, boardSize = 9) {
  const size = boardSpec.resolveBoardSize(boardSize);
  const cacheKey = `${size}:${difficulty}`;

  if (puzzleBankCache.has(cacheKey)) {
    return puzzleBankCache.get(cacheKey);
  }

  const descriptor = size === 9 ? PUZZLE_BANK_FILES[difficulty] : BOARD_SIZE_BANK_FILES[size];

  if (!descriptor) {
    throw new Error(`Unsupported puzzle difficulty: ${difficulty}`);
  }

  const code = fs.readFileSync(descriptor.filePath, "utf8");
  const sandbox = { window: {} };
  vm.runInNewContext(code, sandbox, { filename: descriptor.filePath });
  const raw = sandbox.window[descriptor.globalName];
  // A 9×9 bank file is the bare array of puzzles; a size bank file is the `{ easy, medium, hard }`
  // object those arrays are grouped into, so the level is selected here instead of at the call site.
  const source = size === 9 ? raw : raw ? raw[difficulty] : null;
  const puzzles = Array.isArray(source) ? source.map((entry) => ({ ...entry })) : [];

  puzzleBankCache.set(cacheKey, puzzles);
  return puzzles;
}

function readContentConfig() {
  if (contentConfigCache) {
    return contentConfigCache;
  }

  const code = fs.readFileSync(CONTENT_CONFIG_FILE, "utf8");
  const sandbox = { window: {} };
  vm.runInNewContext(code, sandbox, { filename: CONTENT_CONFIG_FILE });
  contentConfigCache = sandbox.window[CONTENT_CONFIG_GLOBAL] && typeof sandbox.window[CONTENT_CONFIG_GLOBAL] === "object"
    ? { ...sandbox.window[CONTENT_CONFIG_GLOBAL] }
    : {};
  return contentConfigCache;
}

function getStandardDailyPuzzleCount() {
  const puzzlePolicy = readContentConfig().puzzlePolicy;
  const configuredCount = Number(puzzlePolicy?.standardDailyCount);
  return Math.max(1, Number.isFinite(configuredCount) ? configuredCount : 3);
}

function getDailyPuzzleDateKey(now = new Date()) {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  const day = String(now.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function hashString(value) {
  let hash = 2166136261;

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }

  return hash >>> 0;
}

function greatestCommonDivisor(a, b) {
  let left = Math.abs(a);
  let right = Math.abs(b);

  while (right !== 0) {
    const next = left % right;
    left = right;
    right = next;
  }

  return left || 1;
}

function getDailyPuzzleConfigs(difficulty, boardSize = 9, requestedCount = getStandardDailyPuzzleCount()) {
  const size = boardSpec.resolveBoardSize(boardSize);
  const puzzles = readPuzzleBank(difficulty, size);

  if (puzzles.length <= requestedCount) {
    return puzzles;
  }

  const todayKey = getDailyPuzzleDateKey();
  const selected = [];
  // The size is part of the seed so the 4×4, 6×6 and 9×9 dailies rotate independently instead of
  // always landing on the same offset within their own, differently-sized banks.
  const start = hashString(`${todayKey}:${size}:${difficulty}:start`) % puzzles.length;
  let step = (hashString(`${todayKey}:${size}:${difficulty}:step`) % (puzzles.length - 1)) + 1;

  while (greatestCommonDivisor(step, puzzles.length) !== 1) {
    step = (step % (puzzles.length - 1)) + 1;
  }

  for (let offset = 0; offset < requestedCount; offset += 1) {
    selected.push(puzzles[(start + step * offset) % puzzles.length]);
  }

  return selected;
}

function solvePuzzleString(puzzleString) {
  const cells = String(puzzleString || "").split("");
  const spec = boardSpec.boardSpecForLength(cells.length);

  if (!spec) {
    return "";
  }

  const { size, digits, boxRows, boxCols } = spec;
  const boxesPerBand = size / boxCols;
  const boxOf = (row, col) => Math.floor(row / boxRows) * boxesPerBand + Math.floor(col / boxCols);
  const rows = Array.from({ length: size }, () => new Set());
  const cols = Array.from({ length: size }, () => new Set());
  const boxes = Array.from({ length: size }, () => new Set());
  const empties = [];

  for (let index = 0; index < cells.length; index += 1) {
    const digit = cells[index];
    const row = Math.floor(index / size);
    const col = index % size;
    const box = boxOf(row, col);

    if (digit === "0") {
      empties.push(index);
      continue;
    }

    rows[row].add(digit);
    cols[col].add(digit);
    boxes[box].add(digit);
  }

  function backtrack(emptyIndex = 0) {
    if (emptyIndex >= empties.length) {
      return true;
    }

    let bestIndex = emptyIndex;
    let bestOptions = null;

    for (let cursor = emptyIndex; cursor < empties.length; cursor += 1) {
      const cellIndex = empties[cursor];
      const row = Math.floor(cellIndex / size);
      const col = cellIndex % size;
      const box = boxOf(row, col);
      const options = [];

      for (let digit = 1; digit <= digits; digit += 1) {
        const value = String(digit);

        if (!rows[row].has(value) && !cols[col].has(value) && !boxes[box].has(value)) {
          options.push(value);
        }
      }

      if (!bestOptions || options.length < bestOptions.length) {
        bestIndex = cursor;
        bestOptions = options;
      }

      if (!bestOptions.length) {
        return false;
      }
    }

    [empties[emptyIndex], empties[bestIndex]] = [empties[bestIndex], empties[emptyIndex]];
    const cellIndex = empties[emptyIndex];
    const row = Math.floor(cellIndex / size);
    const col = cellIndex % size;
    const box = boxOf(row, col);

    for (const value of bestOptions) {
      cells[cellIndex] = value;
      rows[row].add(value);
      cols[col].add(value);
      boxes[box].add(value);

      if (backtrack(emptyIndex + 1)) {
        return true;
      }

      cells[cellIndex] = "0";
      rows[row].delete(value);
      cols[col].delete(value);
      boxes[box].delete(value);
    }

    return false;
  }

  return backtrack() ? cells.join("") : "";
}

function getPuzzleConfigForSelection(selection = {}) {
  const difficulty = String(selection.difficulty || "").trim().toLowerCase();
  const puzzleId = String(selection.puzzleId || "").trim();
  const puzzleIndex = Number(selection.puzzleIndex);
  const puzzles = readPuzzleBank(difficulty, selection.boardSize);

  if (puzzleId) {
    const byId = puzzles.find((entry) => entry.id === puzzleId);

    if (byId) {
      return byId;
    }
  }

  if (Number.isInteger(puzzleIndex) && puzzleIndex >= 0 && puzzleIndex < puzzles.length) {
    return puzzles[puzzleIndex];
  }

  return null;
}

// Whether a bank exists for this difficulty at this board size. The 9×9 banks are keyed by difficulty
// alone; the small boards ship one file per size holding the same three levels.
function hasPuzzleBank(difficulty, boardSize) {
  const size = boardSpec.resolveBoardSize(boardSize);

  if (size === 9) {
    return Boolean(PUZZLE_BANK_FILES[difficulty]);
  }

  return Boolean(BOARD_SIZE_BANK_FILES[size]) && ["easy", "medium", "hard"].includes(difficulty);
}

function resolveAuthoritativeSelection(selection = {}) {
  const difficulty = String(selection.difficulty || "").trim().toLowerCase();
  const puzzleIndex = Number(selection.puzzleIndex);
  const boardSize = boardSpec.resolveBoardSize(selection.boardSize);

  if (!hasPuzzleBank(difficulty, boardSize) || !Number.isInteger(puzzleIndex) || puzzleIndex < 0) {
    return null;
  }

  const puzzles = getDailyPuzzleConfigs(difficulty, boardSize);

  if (puzzleIndex >= puzzles.length) {
    return null;
  }

  const config = puzzles[puzzleIndex];

  return {
    difficulty,
    boardSize,
    puzzleId: config.id,
    puzzleIndex,
    // The puzzle id already carries the board size (e.g. `b4-easy-001`), so the session key stays the
    // same `difficulty:puzzleId` string every existing caller and test already compares.
    sessionKey: `${difficulty}:${config.id}`,
  };
}

function getPuzzleSolution(difficulty, puzzleId, puzzleString) {
  const cacheKey = `${difficulty}:${puzzleId}`;

  if (puzzleSolutionCache.has(cacheKey)) {
    return puzzleSolutionCache.get(cacheKey);
  }

  const solution = solvePuzzleString(puzzleString);
  puzzleSolutionCache.set(cacheKey, solution);
  return solution;
}

function createAuthoritativeCell(value) {
  if (value !== "0") {
    return {
      given: true,
      value,
      owner: "given",
      peerEdited: false,
      locked: true,
      claimCorrect: null,
      notes: createEmptyNotes(),
      version: 1,
      lastCommitAt: null,
      lastCommitBy: null,
    };
  }

  return {
    given: false,
    value: "",
    owner: null,
    peerEdited: false,
    locked: false,
    claimCorrect: null,
    notes: createEmptyNotes(),
    version: 0,
    lastCommitAt: null,
    lastCommitBy: null,
  };
}

function createAuthoritativeRoundState(options = {}) {
  const selection = resolveAuthoritativeSelection(options.selection || {});
  const config = selection ? getPuzzleConfigForSelection(selection) : null;

  if (!config) {
    throw new Error("Unable to initialize authoritative round state for the requested puzzle.");
  }

  const difficulty = String(selection.difficulty || "").trim().toLowerCase();
  const puzzleIndex = selection.puzzleIndex;
  const createdAt = Number.isFinite(options.createdAt) ? Number(options.createdAt) : Date.now();
  const puzzleString = String(config.puzzle || "");
  const boardSize = boardSpec.resolveBoardSize(selection.boardSize);
  const spec = boardSpec.getBoardSpec(boardSize);

  if (!new RegExp(`^[0-9]{${spec.cellCount}}$`).test(puzzleString)) {
    throw new Error(
      `Authoritative round state requires a valid ${spec.cellCount}-cell puzzle string.`,
    );
  }

  const solution = getPuzzleSolution(difficulty, config.id, puzzleString);

  if (!new RegExp(`^[1-${spec.digits}]{${spec.cellCount}}$`).test(solution)) {
    throw new Error("Authoritative round state requires a solvable puzzle.");
  }

  return {
    protocolVersion: ROUND_PROTOCOL_VERSION,
    engineVersion: ROUND_ENGINE_VERSION,
    roundId: `round-${createdAt}-${crypto.randomBytes(4).toString("hex")}`,
    status: "active",
    matchMode: String(options.matchMode || "coop").trim().toLowerCase() === "versus" ? "versus" : "coop",
    sessionKey: String(selection.sessionKey || `${difficulty}:${config.id}`).trim(),
    difficulty,
    boardSize,
    puzzleId: config.id,
    puzzleIndex,
    puzzle: puzzleString,
    solution,
    revision: 1,
    createdAt,
    updatedAt: createdAt,
    completedAt: null,
    completedEventId: null,
    restartEventId: null,
    restartVotes: { A: false, B: false },
    undoStackByPlayer: { A: [], B: [] },
    scoringRules: { ...VERSUS_SCORING_RULES },
    timings: { ...ROUND_TIMINGS },
    arcadeRules: resolveArcadeRules(boardSize),
    arcade: {
      A: createArcadePlayerState(),
      B: createArcadePlayerState(),
    },
    matchStats: {
      A: createMatchStats(),
      B: createMatchStats(),
    },
    // Null while the round is live; the frozen, shareable result of the match once it completes.
    matchSummary: null,
    scores: { A: 0, B: 0 },
    playerStates: {
      A: {
        freezeUntil: 0,
        lastAcceptedSeq: 0,
      },
      B: {
        freezeUntil: 0,
        lastAcceptedSeq: 0,
      },
    },
    cells: puzzleString.split("").map((value) => createAuthoritativeCell(value)),
    recentEffects: [],
    requestLedger: {
      requestIds: [],
      lastClientSeqByPlayer: { A: 0, B: 0 },
    },
    interactionLedger: {
      byCell: {},
    },
  };
}

function toPublicNotes(cell, viewer) {
  if (viewer !== "A" && viewer !== "B") {
    return {};
  }

  const seatNotes = cell.notes?.[viewer];

  if (!seatNotes || typeof seatNotes !== "object") {
    return {};
  }

  return Object.fromEntries(
    Object.keys(seatNotes)
      .filter((digit) => /^[1-9]$/.test(digit) && seatNotes[digit])
      .map((digit) => [digit, viewer]),
  );
}

function toPublicArcadeSeat(arcade, now) {
  const source = arcade && typeof arcade === "object" ? arcade : {};
  const attack = source.attack && typeof source.attack === "object"
    ? {
      effectId: source.attack.effectId,
      kind: source.attack.kind,
      caster: source.attack.caster,
      startedAt: source.attack.startedAt,
      expiresAt: source.attack.expiresAt,
      remainingMs: Math.max(0, Number(source.attack.expiresAt || 0) - now),
      seed: Number(source.attack.seed || 0),
      cells: Array.isArray(source.attack.cells) ? [...source.attack.cells] : [],
    }
    : null;

  return {
    combo: Number(source.combo || 0),
    energy: Number(source.energy || 0),
    shield: source.shield === true,
    cooldownUntil: Number(source.cooldownUntil || 0),
    cooldownRemainingMs: Math.max(0, Number(source.cooldownUntil || 0) - now),
    attack,
  };
}

function toPublicRoundState(roundState, now = Date.now(), viewer = null) {
  if (!roundState || typeof roundState !== "object") {
    return null;
  }

  return {
    protocolVersion: ROUND_PROTOCOL_VERSION,
    engineVersion: ROUND_ENGINE_VERSION,
    roundId: roundState.roundId,
    status: roundState.status,
    matchMode: roundState.matchMode,
    sessionKey: roundState.sessionKey,
    difficulty: roundState.difficulty,
    // Derived, not copied, so a hand-built round state from a test or an older snapshot still reports
    // the right geometry for whatever puzzle it carries (the length of the puzzle is its square).
    boardSize: boardSpec.resolveBoardSize(
      roundState.boardSize || Math.round(Math.sqrt(String(roundState.puzzle || "").length)),
    ),
    puzzleId: roundState.puzzleId,
    puzzleIndex: roundState.puzzleIndex,
    revision: roundState.revision,
    createdAt: roundState.createdAt,
    updatedAt: roundState.updatedAt,
    completedAt: roundState.completedAt,
    completedEventId: roundState.completedEventId || null,
    restartEventId: roundState.restartEventId || null,
    restartVotes: {
      A: roundState.restartVotes?.A === true,
      B: roundState.restartVotes?.B === true,
    },
    scoringRules: { ...roundState.scoringRules },
    timings: { ...roundState.timings },
    arcadeRules: { ...roundState.arcadeRules },
    arcade: {
      A: toPublicArcadeSeat(roundState.arcade?.A, now),
      B: toPublicArcadeSeat(roundState.arcade?.B, now),
    },
    scores: { ...roundState.scores },
    playerStates: {
      A: {
        freezeUntil: roundState.playerStates.A.freezeUntil,
        freezeRemainingMs: Math.max(0, roundState.playerStates.A.freezeUntil - now),
      },
      B: {
        freezeUntil: roundState.playerStates.B.freezeUntil,
        freezeRemainingMs: Math.max(0, roundState.playerStates.B.freezeUntil - now),
      },
    },
    cells: roundState.cells.map((cell) => ({
      ...cloneCell(cell),
      notes: toPublicNotes(cell, viewer),
    })),
    // The settlement popup and the copyable Discord battle report both read this, so it travels with
    // every snapshot. It stays null until the round completes.
    matchSummary: cloneMatchSummary(roundState.matchSummary),
    recentEffects: roundState.recentEffects
      .filter((effect) => !Number.isFinite(effect.expiresAt) || effect.expiresAt > now)
      .map((effect) => ({ ...effect })),
  };
}

function updateAuthoritativeRoundState(roundState, options = {}) {
  if (!roundState || typeof roundState !== "object") {
    throw new Error("Round state is required.");
  }

  const baseRevision = Number(options.baseRevision);

  if (Number.isFinite(baseRevision) && baseRevision !== roundState.revision) {
    throw new RoundRevisionMismatchError(roundState.revision, baseRevision);
  }

  const nextRoundState = cloneRoundState(roundState);

  if (typeof options.mutate === "function") {
    options.mutate(nextRoundState);
  }

  const nextUpdatedAt = Number.isFinite(options.updatedAt) ? Number(options.updatedAt) : Date.now();
  nextRoundState.updatedAt = nextUpdatedAt;
  nextRoundState.revision += 1;
  nextRoundState.protocolVersion = ROUND_PROTOCOL_VERSION;
  nextRoundState.engineVersion = ROUND_ENGINE_VERSION;
  return nextRoundState;
}

function getRelatedIndexes(index, boardSize = 9) {
  const spec = boardSpec.getBoardSpec(boardSize) || boardSpec.getBoardSpec(9);
  const size = spec.size;
  const row = Math.floor(index / size);
  const col = index % size;
  const bandStart = Math.floor(row / spec.boxRows) * spec.boxRows;
  const stackStart = Math.floor(col / spec.boxCols) * spec.boxCols;
  const related = new Set();

  for (let i = 0; i < size; i += 1) {
    related.add(row * size + i);
    related.add(i * size + col);
  }

  for (let r = bandStart; r < bandStart + spec.boxRows; r += 1) {
    for (let c = stackStart; c < stackStart + spec.boxCols; c += 1) {
      related.add(r * size + c);
    }
  }

  related.delete(index);
  return related;
}

function clearPeerNotesForDigit(cells, index, digit) {
  if (!/^[1-9]$/.test(String(digit || ""))) {
    return;
  }

  const spec = boardSpec.boardSpecForLength(cells.length);
  getRelatedIndexes(index, spec ? spec.size : 9).forEach((relatedIndex) => {
    const relatedCell = cells[relatedIndex];

    if (!relatedCell || relatedCell.given || relatedCell.value) {
      return;
    }

    ["A", "B"].forEach((seat) => {
      if (relatedCell.notes?.[seat]) {
        delete relatedCell.notes[seat][digit];
      }
    });
  });
}

function sanitizeAction(action, matchMode) {
  const normalized = String(action || "").trim().toLowerCase();

  if (normalized === "clear") {
    return "clear";
  }

  if (normalized === "note_toggle") {
    return "note_toggle";
  }

  return "set";
}

function sanitizeSubmissionDigit(digit, action, boardSize = 9) {
  if (action === "clear") {
    return "";
  }

  const spec = boardSpec.getBoardSpec(boardSize) || boardSpec.getBoardSpec(9);
  const normalized = String(digit || "").trim();
  return new RegExp(`^[1-${spec.digits}]$`).test(normalized) ? normalized : "";
}

function sanitizeRequestId(value) {
  const normalized = String(value || "").trim();
  return /^[a-z0-9:_-]{8,128}$/i.test(normalized) ? normalized : "";
}

function sanitizeObservedCellVersion(value) {
  const normalized = Number(value);
  return Number.isInteger(normalized) && normalized >= 0 ? normalized : null;
}

function isDuplicateRequest(roundState, requestId) {
  return Boolean(requestId && roundState.requestLedger.requestIds.includes(requestId));
}

function createEffectId() {
  return `fx-${crypto.randomBytes(6).toString("hex")}`;
}

function pruneExpiredEffects(nextRoundState, now) {
  nextRoundState.recentEffects = nextRoundState.recentEffects.filter((effect) => (
    !Number.isFinite(effect.expiresAt) || effect.expiresAt > now
  ));
}

function pruneInteractionLedger(nextRoundState, now) {
  const maxAge = Number(nextRoundState.timings.contestWindowMs || 0) * 2;

  nextRoundState.interactionLedger.byCell = Object.fromEntries(
    Object.entries(nextRoundState.interactionLedger.byCell || {}).filter(([, submission]) => (
      submission
      && Number.isFinite(submission.receivedAt)
      && now - submission.receivedAt <= maxAge
    )),
  );
}

function pruneExpiredArcadeState(nextRoundState, now) {
  ["A", "B"].forEach((seat) => {
    const arcade = nextRoundState.arcade?.[seat];

    if (!arcade) {
      return;
    }

    if (arcade.attack && Number.isFinite(arcade.attack.expiresAt) && arcade.attack.expiresAt <= now) {
      arcade.attack = null;
    }

    if (Number.isFinite(arcade.cooldownUntil) && arcade.cooldownUntil <= now) {
      arcade.cooldownUntil = 0;
    }
  });
}

function resetArcadeState(nextRoundState) {
  nextRoundState.arcade = {
    A: createArcadePlayerState(),
    B: createArcadePlayerState(),
  };
}

function getOtherSeat(player) {
  return player === "A" ? "B" : "A";
}

function sanitizeArcadeToolId(value) {
  const normalized = String(value || "").trim().toLowerCase();
  return ARCADE_TOOLS.includes(normalized) ? normalized : "";
}

// A combo point is only ever paid once per cell, which is what stops a player from clearing and
// refilling the same square to farm energy.
function applyArcadeCorrectClaim(nextRoundState, player, cellIndex) {
  const arcade = nextRoundState.arcade?.[player];

  if (!arcade) {
    return;
  }

  if (arcade.scoredCells.includes(cellIndex)) {
    return;
  }

  arcade.scoredCells.push(cellIndex);
  arcade.combo += 1;

  if (arcade.combo >= nextRoundState.arcadeRules.comboPerEnergy) {
    arcade.combo = 0;
    arcade.energy = Math.min(nextRoundState.arcadeRules.maxEnergy, arcade.energy + 1);
  }
}

// The negative effect this seat is currently suffering from, or "" when it is free. Read from the
// same authoritative `attack` the renderer draws, so "filled a cell while blinded" counts exactly
// the fills that happened under the ink.
function getLiveSelfAttackKind(roundState, player, now) {
  const attack = roundState.arcade?.[player]?.attack;

  if (!attack) {
    return "";
  }

  if (Number.isFinite(attack.expiresAt) && attack.expiresAt <= now) {
    return "";
  }

  return typeof attack.kind === "string" ? attack.kind : "";
}

function recordMatchCorrectFill(nextRoundState, player, now) {
  const stats = nextRoundState.matchStats?.[player];

  if (!stats) {
    return;
  }

  stats.correctFills += 1;
  stats.currentStreak += 1;
  stats.maxStreak = Math.max(stats.maxStreak, stats.currentStreak);

  const selfAttack = getLiveSelfAttackKind(nextRoundState, player, now);

  if (selfAttack === "ink_bomb") {
    stats.blindCellsFilled += 1;
  } else if (selfAttack === "earthquake") {
    stats.quakeCellsFilled += 1;
  }
}

function recordMatchMistake(nextRoundState, player) {
  const stats = nextRoundState.matchStats?.[player];

  if (!stats) {
    return;
  }

  stats.mistakes += 1;
  stats.currentStreak = 0;
}

function isPlayerArcadeLocked(roundState, player, cellIndex, now = Date.now()) {
  const attack = roundState?.arcade?.[player]?.attack;

  if (!attack || attack.kind !== "freeze_lock") {
    return false;
  }

  if (Number.isFinite(attack.expiresAt) && attack.expiresAt <= now) {
    return false;
  }

  return Array.isArray(attack.cells) && attack.cells.includes(cellIndex);
}

function isAttackLive(arcade, now) {
  return Boolean(arcade?.attack && (!Number.isFinite(arcade.attack.expiresAt) || arcade.attack.expiresAt > now));
}

// Freeze Lock only ever takes empty, not-yet-correct squares: a given clue is untouchable and a cell
// the player already filled (right or wrong) would let the lock erase work the rules never mention.
// The pool can be empty late in a match, so an empty result is a legal answer, never an error.
function chooseArcadeFreezeCells(roundState, player, rng = Math.random) {
  const candidates = [];

  roundState.cells.forEach((cell, index) => {
    if (cell.given || cell.value) {
      return;
    }

    if (isCellSolved(roundState, cell, index)) {
      return;
    }

    candidates.push(index);
  });

  const limit = Math.min(roundState.arcadeRules.freezeLockMaxCells, candidates.length);
  const chosen = [];

  for (let index = 0; index < limit; index += 1) {
    const pick = Math.floor(rng() * candidates.length);
    chosen.push(candidates.splice(pick, 1)[0]);
  }

  return chosen;
}

function createRoundEffect(kind, options = {}) {
  const startedAt = Number.isFinite(options.startedAt) ? Number(options.startedAt) : Date.now();
  const durationMs = Number.isFinite(options.durationMs) ? Number(options.durationMs) : 0;

  return {
    effectId: createEffectId(),
    kind,
    cellIndex: Number.isFinite(Number(options.cellIndex)) ? Number(options.cellIndex) : null,
    digit: typeof options.digit === "string" ? options.digit : "",
    players: Array.isArray(options.players) ? [...options.players] : [],
    winner: options.winner === "A" || options.winner === "B" ? options.winner : null,
    loser: options.loser === "A" || options.loser === "B" ? options.loser : null,
    tool: typeof options.tool === "string" ? options.tool : "",
    startedAt,
    expiresAt: startedAt + durationMs,
  };
}

function getRecentCellSubmission(nextRoundState, cellIndex, now) {
  const submission = nextRoundState.interactionLedger.byCell[cellIndex];

  if (!submission || !Number.isFinite(submission.receivedAt)) {
    return null;
  }

  if (now - submission.receivedAt > nextRoundState.timings.contestWindowMs) {
    delete nextRoundState.interactionLedger.byCell[cellIndex];
    return null;
  }

  return submission;
}

function registerRequest(nextRoundState, requestId, player, clientSeq) {
  if (requestId) {
    nextRoundState.requestLedger.requestIds.push(requestId);

    if (nextRoundState.requestLedger.requestIds.length > MAX_REQUEST_LEDGER_SIZE) {
      nextRoundState.requestLedger.requestIds.splice(
        0,
        nextRoundState.requestLedger.requestIds.length - MAX_REQUEST_LEDGER_SIZE,
      );
    }
  }

  if (player === "A" || player === "B") {
    const safeSeq = Number.isInteger(clientSeq) && clientSeq > 0 ? clientSeq : 0;
    nextRoundState.requestLedger.lastClientSeqByPlayer[player] = Math.max(
      nextRoundState.requestLedger.lastClientSeqByPlayer[player] || 0,
      safeSeq,
    );
    nextRoundState.playerStates[player].lastAcceptedSeq = nextRoundState.requestLedger.lastClientSeqByPlayer[player];
  }
}

function registerCellInteraction(nextRoundState, cellIndex, submission) {
  nextRoundState.interactionLedger.byCell[cellIndex] = {
    ...submission,
    resolvedLosers: submission.resolvedLosers && typeof submission.resolvedLosers === "object"
      ? { ...submission.resolvedLosers }
      : {},
  };
}

function isPlayerFrozen(roundState, player, now = Date.now()) {
  if (player !== "A" && player !== "B") {
    return false;
  }

  return Number(roundState.playerStates[player]?.freezeUntil || 0) > now;
}

function recordUndoEntry(nextRoundState, player, entry) {
  if (player !== "A" && player !== "B") {
    return;
  }

  const stack = nextRoundState.undoStackByPlayer[player];

  stack.push({
    cellIndex: entry.cellIndex,
    action: entry.action,
    digit: entry.digit,
    scored: entry.scored === true,
    before: cloneCell(entry.before),
    after: cloneCell(entry.after),
  });

  if (stack.length > MAX_UNDO_STACK_SIZE) {
    stack.splice(0, stack.length - MAX_UNDO_STACK_SIZE);
  }
}

function applyVersusCellSubmit(nextRoundState, cell, player, digit, now) {
  const solutionDigit = nextRoundState.solution[cell.index];
  const isCorrect = solutionDigit === digit;
  const previousVersion = cell.version;

  cell.value = digit;
  cell.owner = player;
  cell.peerEdited = false;
  cell.claimCorrect = isCorrect;
  cell.notes = createEmptyNotes();
  cell.locked = isCorrect;
  cell.lastCommitAt = now;
  cell.lastCommitBy = player;
  cell.version += 1;

  if (isCorrect) {
    nextRoundState.scores[player] += nextRoundState.scoringRules.correctClaimPoints;
    applyArcadeCorrectClaim(nextRoundState, player, cell.index);
    recordMatchCorrectFill(nextRoundState, player, now);
  } else {
    nextRoundState.scores[player] += nextRoundState.scoringRules.wrongClaimPoints;
    nextRoundState.arcade[player].combo = 0;
    recordMatchMistake(nextRoundState, player);
  }

  registerCellInteraction(nextRoundState, cell.index, {
    kind: "versus_claim",
    winner: player,
    digit,
    isCorrect,
    claimAt: now,
    receivedAt: now,
    cellVersionBeforeClaim: previousVersion,
    cellVersionAfterClaim: cell.version,
    resolvedLosers: {},
  });

  return isCorrect;
}

function clearVersusOwnCell(nextRoundState, cell, player, now) {
  cell.value = "";
  cell.owner = null;
  cell.peerEdited = false;
  cell.claimCorrect = null;
  cell.locked = false;
  cell.notes = createEmptyNotes();
  cell.lastCommitAt = now;
  cell.lastCommitBy = player;
  cell.version += 1;
  delete nextRoundState.interactionLedger.byCell[cell.index];
}

function applyNoteToggle(nextRoundState, cell, player, digit, now) {
  const seatNotes = cell.notes[player] || (cell.notes[player] = {});

  if (seatNotes[digit]) {
    delete seatNotes[digit];
  } else {
    seatNotes[digit] = true;
  }

  cell.lastCommitAt = now;
  cell.lastCommitBy = player;
  cell.version += 1;
  delete nextRoundState.interactionLedger.byCell[cell.index];
}

function applyCoopCellSubmit(nextRoundState, cell, player, action, digit, now) {
  const cellIndex = cell.index;

  if (action === "note_toggle") {
    if (cell.value) {
      throw new Error("Cannot edit notes on a filled cell.");
    }

    applyNoteToggle(nextRoundState, cell, player, digit, now);
    return;
  }

  if (action === "clear") {
    if (cell.value) {
      cell.value = "";
      cell.owner = null;
      cell.peerEdited = false;
      cell.claimCorrect = null;
      cell.notes = createEmptyNotes();
    } else {
      cell.notes[player] = {};
    }

    cell.lastCommitAt = now;
    cell.lastCommitBy = player;
    cell.version += 1;
    delete nextRoundState.interactionLedger.byCell[cellIndex];
    return;
  }

  const solutionDigit = nextRoundState.solution[cellIndex];
  const incomingCorrect = digit === solutionDigit;
  const currentCorrect = cell.value === solutionDigit;
  const previousOwner = cell.owner;
  const wasPeerEdited = Boolean(cell.owner && cell.owner !== player && cell.value && cell.value !== digit);
  const previousSubmission = getRecentCellSubmission(nextRoundState, cellIndex, now);

  if (
    previousSubmission
    && previousSubmission.player !== player
    && previousSubmission.action === "set"
  ) {
    if (
      previousSubmission.digit === digit
      && previousSubmission.isCorrect
      && incomingCorrect
    ) {
      nextRoundState.recentEffects.push(createRoundEffect("coop_heart", {
        cellIndex,
        digit,
        players: [previousSubmission.player, player],
        startedAt: now,
        durationMs: nextRoundState.timings.coopEffectDurationMs,
      }));
    } else if (previousSubmission.digit !== digit) {
      nextRoundState.recentEffects.push(createRoundEffect("coop_clash", {
        cellIndex,
        digit: incomingCorrect ? digit : previousSubmission.digit,
        players: [previousSubmission.player, player],
        startedAt: now,
        durationMs: nextRoundState.timings.coopEffectDurationMs,
      }));
    }
  }

  if (incomingCorrect) {
    cell.value = digit;
    cell.owner = (
      previousSubmission
      && previousSubmission.player !== player
      && previousSubmission.digit === digit
      && previousSubmission.isCorrect
    ) ? null : player;
    cell.peerEdited = Boolean(previousOwner && previousOwner !== player && cell.value && cell.value !== digit);
    recordMatchCorrectFill(nextRoundState, player, now);
  } else if (currentCorrect) {
    cell.value = solutionDigit;
    recordMatchMistake(nextRoundState, player);
  } else {
    cell.value = digit;
    cell.owner = player;
    cell.peerEdited = wasPeerEdited;
    recordMatchMistake(nextRoundState, player);
  }

  cell.claimCorrect = null;
  cell.notes = createEmptyNotes();
  cell.lastCommitAt = now;
  cell.lastCommitBy = player;
  cell.version += 1;
  clearPeerNotesForDigit(nextRoundState.cells, cell.index, digit);
  registerCellInteraction(nextRoundState, cellIndex, {
    player,
    action: "set",
    digit,
    isCorrect: incomingCorrect,
    receivedAt: now,
  });
}

function isCellSolved(nextRoundState, cell, index) {
  if (cell.given) {
    return true;
  }

  return cell.locked || cell.value === nextRoundState.solution[index];
}

function countCellsLeftForSeat(roundState, seat) {
  return roundState.cells.reduce((total, cell) => (
    cell.given || cell.owner === seat ? total : total + 1
  ), 0);
}

// The round's shareable result. Built the instant the board completes and never recomputed, so the
// numbers the settlement popup and the Discord battle report quote survive the `resetArcadeState()`
// that immediately follows — that call is what frees the seat state these counts were read from.
function buildMatchSummary(nextRoundState, now) {
  const versus = nextRoundState.matchMode === "versus";
  const scoreA = Number(nextRoundState.scores.A || 0);
  const scoreB = Number(nextRoundState.scores.B || 0);
  const winner = versus && scoreA !== scoreB ? (scoreA > scoreB ? "A" : "B") : "";
  const statsA = cloneMatchStats(nextRoundState.matchStats?.A);
  const statsB = cloneMatchStats(nextRoundState.matchStats?.B);
  const totalFills = statsA.correctFills + statsB.correctFills;
  const pctA = totalFills > 0 ? Math.round((statsA.correctFills / totalFills) * 100) : 50;

  return {
    matchMode: versus ? "versus" : "coop",
    boardSize: Number(nextRoundState.boardSize) || 0,
    winner,
    completedAt: now,
    stats: { A: statsA, B: statsB },
    cellsLeft: {
      A: countCellsLeftForSeat(nextRoundState, "A"),
      B: countCellsLeftForSeat(nextRoundState, "B"),
    },
    // The two shares always add up to 100, so the Co-op report can never print 33% vs 66%.
    contributionPct: {
      A: totalFills > 0 ? pctA : 50,
      B: totalFills > 0 ? 100 - pctA : 50,
    },
    totalMistakes: statsA.mistakes + statsB.mistakes,
    // Both fields belong to the room's cross-round history, not to this round's own telemetry, so
    // the room fills them in when it records the win. They stay 0 on a room that has no history.
    streakBroken: 0,
    winStreak: 0,
  };
}

function maybeCompleteRound(nextRoundState, now) {
  if (nextRoundState.status !== "active") {
    return;
  }

  const roundSolved = nextRoundState.cells.every((cell, index) => isCellSolved(nextRoundState, cell, index));

  if (!roundSolved) {
    return;
  }

  nextRoundState.status = "completed";
  nextRoundState.completedAt = now;
  nextRoundState.completedEventId = nextRoundState.completedEventId || `complete-${nextRoundState.roundId}-${now}`;
  nextRoundState.matchSummary = buildMatchSummary(nextRoundState, now);
  nextRoundState.restartVotes = { A: false, B: false };
  nextRoundState.undoStackByPlayer = { A: [], B: [] };
  nextRoundState.recentEffects = [];
  nextRoundState.interactionLedger.byCell = {};
  resetArcadeState(nextRoundState);
  nextRoundState.playerStates.A.freezeUntil = 0;
  nextRoundState.playerStates.B.freezeUntil = 0;
}

function canQualifyForVersusContest(nextRoundState, cell, player, digit, now, options = {}) {
  const interaction = nextRoundState.interactionLedger.byCell[cell.index];

  if (!interaction || interaction.kind !== "versus_claim") {
    return { qualifies: false, reason: "no_recent_claim" };
  }

  const observedCellVersion = sanitizeObservedCellVersion(options.observedCellVersion);
  const observedCellLocked = options.observedCellLocked === true;
  const withinWindow = now - interaction.claimAt <= nextRoundState.timings.contestWindowMs;
  const correctDigit = nextRoundState.solution[cell.index] === digit;
  const differentPlayer = interaction.winner && interaction.winner !== player;
  const unresolved = !interaction.resolvedLosers?.[player];
  const sawOpenCell = observedCellLocked === false && observedCellVersion === interaction.cellVersionBeforeClaim;

  if (
    interaction.isCorrect
    && withinWindow
    && correctDigit
    && differentPlayer
    && unresolved
    && sawOpenCell
  ) {
    return {
      qualifies: true,
      interaction,
    };
  }

  return { qualifies: false, reason: "claim_not_eligible" };
}

function applyVersusContestLoss(nextRoundState, cell, player, now, interaction) {
  nextRoundState.playerStates[player].freezeUntil = Math.max(
    Number(nextRoundState.playerStates[player].freezeUntil || 0),
    now + nextRoundState.timings.versusFreezeDurationMs,
  );

  interaction.resolvedLosers[player] = true;
  recordMatchMistake(nextRoundState, player);
  nextRoundState.recentEffects.push(createRoundEffect("versus_contest", {
    cellIndex: cell.index,
    digit: interaction.digit,
    winner: interaction.winner,
    loser: player,
    players: [interaction.winner, player],
    startedAt: now,
    durationMs: nextRoundState.timings.versusEffectDurationMs,
  }));
}

function castAuthoritativeArcadeTool(roundState, options = {}) {
  if (!roundState || typeof roundState !== "object") {
    throw new Error("Round state is required.");
  }

  const player = options.player === "A" || options.player === "B" ? options.player : "";
  const requestId = sanitizeRequestId(options.requestId);
  const tool = sanitizeArcadeToolId(options.tool);
  const now = Number.isFinite(options.receivedAt) ? Number(options.receivedAt) : Date.now();

  if (!player) {
    throw new Error("Player seat is required.");
  }

  if (roundState.status !== "active") {
    throw new Error("Round is not active.");
  }

  if (roundState.matchMode !== "versus") {
    throw new Error("Arcade tools are only available in Versus mode.");
  }

  if (options.roundId !== roundState.roundId) {
    throw new Error("Round has changed. Refresh to continue.");
  }

  if (!requestId) {
    throw new Error("Request id is required.");
  }

  if (isDuplicateRequest(roundState, requestId)) {
    return {
      roundState,
      duplicate: true,
      accepted: false,
    };
  }

  if (!tool) {
    throw new Error("Unknown tool.");
  }

  const nextRoundState = cloneRoundState(roundState);
  pruneExpiredArcadeState(nextRoundState, now);
  pruneExpiredEffects(nextRoundState, now);
  pruneInteractionLedger(nextRoundState, now);

  const arcade = nextRoundState.arcade[player];
  const rules = nextRoundState.arcadeRules;
  const isAttack = ARCADE_ATTACK_TOOLS.includes(tool);

  // A shield is a one-layer state, so "already up" is an invalid-state readout and is reported ahead
  // of the resource checks — it stays true whether or not the caster still has energy.
  if (tool === "shield" && arcade.shield) {
    throw new Error("Shield is already active.");
  }

  if (arcade.energy < 1) {
    throw new Error("Not enough energy.");
  }

  if (isAttack && Number(arcade.cooldownUntil || 0) > now) {
    throw new Error("Skill is cooling down.");
  }

  registerRequest(nextRoundState, requestId, player, Number(options.clientSeq));
  arcade.energy = Math.max(0, arcade.energy - 1);

  let blocked = false;
  let reason = "";
  let target = null;

  if (tool === "shield") {
    arcade.shield = true;
    nextRoundState.recentEffects.push(createRoundEffect("arcade_shield_cast", {
      players: [player],
      winner: player,
      tool,
      startedAt: now,
      durationMs: rules.castFlashEffectMs,
    }));
  } else {
    arcade.cooldownUntil = now + rules.globalCooldownMs;
    nextRoundState.matchStats[player].attacksCast += 1;
    target = getOtherSeat(player);
    const targetArcade = nextRoundState.arcade[target];

    if (targetArcade.shield) {
      // The shield eats the whole hit and is spent doing it — the caster still pays energy and
      // cooldown, so the trade is real for both sides.
      targetArcade.shield = false;
      blocked = true;
      reason = "shield";
      nextRoundState.matchStats[target].shieldsTriggered += 1;
      nextRoundState.recentEffects.push(createRoundEffect("arcade_shield_block", {
        players: [player, target],
        winner: target,
        loser: player,
        tool,
        startedAt: now,
        durationMs: rules.shieldBlockEffectMs,
      }));
    } else if (isAttackLive(targetArcade, now)) {
      // One hit at a time. A second tool never extends the clock; it lands as an "immune" readout.
      blocked = true;
      reason = "immune";
      nextRoundState.recentEffects.push(createRoundEffect("arcade_immune", {
        players: [player, target],
        winner: player,
        loser: target,
        tool,
        startedAt: now,
        durationMs: rules.castFlashEffectMs,
      }));
    } else {
      const durationMs = tool === "ink_bomb"
        ? rules.inkBombDurationMs
        : tool === "earthquake"
          ? rules.earthquakeDurationMs
          : rules.freezeLockDurationMs;
      const rng = typeof options.rng === "function" ? options.rng : Math.random;
      const seed = Number.isFinite(Number(options.seed))
        ? Math.floor(Number(options.seed))
        : crypto.randomInt(0, 2147483647);

      targetArcade.attack = {
        effectId: `atk-${crypto.randomBytes(6).toString("hex")}`,
        kind: tool,
        caster: player,
        startedAt: now,
        expiresAt: now + durationMs,
        seed,
        // Freeze Lock carries the concrete squares it took, so both the input gate and the frost
        // overlay read from one authoritative list rather than each guessing its own.
        cells: tool === "freeze_lock" ? chooseArcadeFreezeCells(nextRoundState, target, rng) : [],
      };

      nextRoundState.matchStats[player].attacksHit += 1;

      if (tool === "ink_bomb") {
        nextRoundState.matchStats[target].timesInked += 1;
      } else if (tool === "freeze_lock") {
        nextRoundState.matchStats[target].timesFrozen += 1;
      }

      nextRoundState.recentEffects.push(createRoundEffect(`arcade_${tool}`, {
        players: [player, target],
        winner: player,
        loser: target,
        tool,
        startedAt: now,
        durationMs: rules.castFlashEffectMs,
      }));
    }
  }

  nextRoundState.updatedAt = now;
  nextRoundState.revision += 1;

  return {
    roundState: nextRoundState,
    duplicate: false,
    accepted: true,
    blocked,
    reason,
    tool,
    target,
  };
}

// A bot is only ever a seat driven by the same authoritative functions a socket uses, so an AI
// opponent obeys the identical energy, cooldown and freeze-lock rules a human does.
function chooseBotSudokuMove(roundState, seat, options = {}) {
  if (!roundState || roundState.status !== "active") {
    return null;
  }

  if (seat !== "A" && seat !== "B") {
    return null;
  }

  const now = Number.isFinite(options.now) ? Number(options.now) : Date.now();

  if (isPlayerFrozen(roundState, seat, now)) {
    return null;
  }

  const rng = typeof options.rng === "function" ? options.rng : Math.random;
  const candidates = [];

  roundState.cells.forEach((cell, index) => {
    // Only untouched squares: a filled-but-wrong tile already belongs to a seat, so attempting it
    // would just bounce off "Cell is already claimed." and burn the bot's tick.
    if (cell.given || cell.value || isCellSolved(roundState, cell, index)) {
      return;
    }

    if (isPlayerArcadeLocked(roundState, seat, index, now)) {
      return;
    }

    candidates.push({ cellIndex: index, digit: roundState.solution[index] });
  });

  if (!candidates.length) {
    return null;
  }

  return candidates[Math.floor(rng() * candidates.length)];
}

function chooseBotArcadeTool(roundState, seat, options = {}) {
  if (!roundState || roundState.matchMode !== "versus" || roundState.status !== "active") {
    return null;
  }

  const arcade = roundState.arcade?.[seat];

  if (!arcade || arcade.energy < 1) {
    return null;
  }

  const now = Number.isFinite(options.now) ? Number(options.now) : Date.now();
  const rng = typeof options.rng === "function" ? options.rng : Math.random;
  const target = getOtherSeat(seat);
  const gcdReady = Number(arcade.cooldownUntil || 0) <= now;
  const legal = [];

  if (!arcade.shield && (isAttackLive(arcade, now) || rng() < 0.35)) {
    legal.push("shield");
  }

  if (gcdReady && !isAttackLive(roundState.arcade?.[target], now)) {
    legal.push("ink_bomb", "earthquake");

    if (chooseArcadeFreezeCells(roundState, target, () => 0).length > 0) {
      legal.push("freeze_lock");
    }
  }

  if (!legal.length) {
    return null;
  }

  return legal[Math.floor(rng() * legal.length)];
}

function submitAuthoritativeCell(roundState, options = {}) {
  if (!roundState || typeof roundState !== "object") {
    throw new Error("Round state is required.");
  }

  const player = options.player === "A" || options.player === "B" ? options.player : "";
  const requestId = sanitizeRequestId(options.requestId);
  const cellIndex = Number(options.cellIndex);
  const clientSeq = Number(options.clientSeq);
  const now = Number.isFinite(options.receivedAt) ? Number(options.receivedAt) : Date.now();
  const observedCellVersion = sanitizeObservedCellVersion(options.observedCellVersion);
  const observedCellLocked = options.observedCellLocked === true;

  if (!player) {
    throw new Error("Player seat is required.");
  }

  if (roundState.status !== "active") {
    throw new Error("Round is not active.");
  }

  if (options.roundId !== roundState.roundId) {
    throw new Error("Round has changed. Refresh to continue.");
  }

  if (!requestId) {
    throw new Error("Request id is required.");
  }

  if (isDuplicateRequest(roundState, requestId)) {
    return {
      roundState,
      duplicate: true,
      accepted: false,
    };
  }

  if (!Number.isInteger(cellIndex) || cellIndex < 0 || cellIndex >= roundState.cells.length) {
    throw new Error("Cell index is invalid.");
  }

  if (isPlayerFrozen(roundState, player, now)) {
    throw new Error("Player is frozen.");
  }

  const action = sanitizeAction(options.action, roundState.matchMode);
  const boardSize = roundState.boardSize || Math.round(Math.sqrt(roundState.cells.length));
  const digit = sanitizeSubmissionDigit(options.digit, action, boardSize);

  if (action !== "clear" && !digit) {
    throw new Error("Digit is invalid.");
  }

  const nextRoundState = cloneRoundState(roundState);
  pruneExpiredEffects(nextRoundState, now);
  pruneExpiredArcadeState(nextRoundState, now);
  pruneInteractionLedger(nextRoundState, now);
  const cell = nextRoundState.cells[cellIndex];
  cell.index = cellIndex;

  if (!cell || cell.given) {
    throw new Error("Cell cannot be edited.");
  }

  if (nextRoundState.matchMode === "versus" && isPlayerArcadeLocked(nextRoundState, player, cellIndex, now)) {
    throw new Error("Cell is frozen.");
  }

  registerRequest(nextRoundState, requestId, player, clientSeq);
  const beforeCell = cloneCell(roundState.cells[cellIndex]);

  if (nextRoundState.matchMode === "versus") {
    if (cell.locked) {
      const contest = canQualifyForVersusContest(nextRoundState, cell, player, digit, now, {
        observedCellVersion,
        observedCellLocked,
      });

      if (!contest.qualifies) {
        throw new Error("Cell is already claimed.");
      }

      applyVersusContestLoss(nextRoundState, cell, player, now, contest.interaction);
    } else if (cell.value) {
      if (cell.owner !== player) {
        throw new Error("Cell is already claimed.");
      }

      if (action === "note_toggle") {
        throw new Error("Cannot edit notes on a filled cell.");
      }

      if (action === "clear") {
        clearVersusOwnCell(nextRoundState, cell, player, now);
        recordUndoEntry(nextRoundState, player, { cellIndex, action, digit, before: beforeCell, after: cell });
      } else if (!applyVersusCellSubmit(nextRoundState, cell, player, digit, now)) {
        recordUndoEntry(nextRoundState, player, { cellIndex, action, digit, before: beforeCell, after: cell });
      }
    } else if (action === "note_toggle") {
      applyNoteToggle(nextRoundState, cell, player, digit, now);
      recordUndoEntry(nextRoundState, player, { cellIndex, action, digit, before: beforeCell, after: cell });
    } else if (action === "clear") {
      cell.notes[player] = {};
      cell.lastCommitAt = now;
      cell.lastCommitBy = player;
      cell.version += 1;
      recordUndoEntry(nextRoundState, player, { cellIndex, action, digit, before: beforeCell, after: cell });
    } else if (!applyVersusCellSubmit(nextRoundState, cell, player, digit, now)) {
      recordUndoEntry(nextRoundState, player, { cellIndex, action, digit, before: beforeCell, after: cell });
    }
  } else {
    applyCoopCellSubmit(nextRoundState, cell, player, action, digit, now);
    recordUndoEntry(nextRoundState, player, { cellIndex, action, digit, before: beforeCell, after: cell });
  }

  delete cell.index;
  nextRoundState.updatedAt = now;
  nextRoundState.revision += 1;
  maybeCompleteRound(nextRoundState, now);

  return {
    roundState: nextRoundState,
    duplicate: false,
    accepted: true,
  };
}

function undoAuthoritativeCell(roundState, options = {}) {
  if (!roundState || typeof roundState !== "object") {
    throw new Error("Round state is required.");
  }

  const player = options.player === "A" || options.player === "B" ? options.player : "";
  const requestId = sanitizeRequestId(options.requestId);
  const now = Number.isFinite(options.receivedAt) ? Number(options.receivedAt) : Date.now();

  if (!player) {
    throw new Error("Player seat is required.");
  }

  if (roundState.status !== "active") {
    throw new Error("Round is not active.");
  }

  if (options.roundId !== roundState.roundId) {
    throw new Error("Round has changed. Refresh to continue.");
  }

  if (!requestId) {
    throw new Error("Request id is required.");
  }

  if (isDuplicateRequest(roundState, requestId)) {
    return {
      roundState,
      duplicate: true,
      accepted: false,
    };
  }

  const stack = roundState.undoStackByPlayer?.[player] || [];
  const entry = stack[stack.length - 1];

  if (!entry) {
    throw new Error("Nothing to undo.");
  }

  const currentCell = roundState.cells[entry.cellIndex];

  if (!currentCell || currentCell.given) {
    throw new Error("That move can no longer be undone.");
  }

  if (
    currentCell.version !== entry.after.version
    || currentCell.value !== entry.after.value
    || currentCell.owner !== entry.after.owner
  ) {
    throw new Error("That move can no longer be undone.");
  }

  if (roundState.matchMode === "versus" && entry.scored) {
    throw new Error("Locked claims cannot be undone.");
  }

  const nextRoundState = cloneRoundState(roundState);
  pruneExpiredEffects(nextRoundState, now);
  pruneExpiredArcadeState(nextRoundState, now);
  pruneInteractionLedger(nextRoundState, now);
  registerRequest(nextRoundState, requestId, player, Number(options.clientSeq));

  const nextStack = nextRoundState.undoStackByPlayer[player];
  nextStack.pop();

  const restoredCell = cloneCell(entry.before);
  restoredCell.version = entry.before.version;
  restoredCell.lastCommitAt = now;
  restoredCell.lastCommitBy = player;
  nextRoundState.cells[entry.cellIndex] = restoredCell;
  delete nextRoundState.interactionLedger.byCell[entry.cellIndex];

  nextRoundState.updatedAt = now;
  nextRoundState.revision += 1;
  maybeCompleteRound(nextRoundState, now);

  return {
    roundState: nextRoundState,
    duplicate: false,
    accepted: true,
    undoneCellIndex: entry.cellIndex,
  };
}

function setAuthoritativeRestartVote(roundState, options = {}) {
  if (!roundState || typeof roundState !== "object") {
    throw new Error("Round state is required.");
  }

  const player = options.player === "A" || options.player === "B" ? options.player : "";
  const requestId = sanitizeRequestId(options.requestId);
  const now = Number.isFinite(options.receivedAt) ? Number(options.receivedAt) : Date.now();
  const vote = options.vote !== false;

  if (!player) {
    throw new Error("Player seat is required.");
  }

  if (options.roundId !== roundState.roundId) {
    throw new Error("Round has changed. Refresh to continue.");
  }

  if (roundState.status !== "active" && !(roundState.status === "completed" && vote === false)) {
    throw new Error("Round is not active.");
  }

  if (isDuplicateRequest(roundState, requestId)) {
    return {
      roundState,
      duplicate: true,
      restarted: false,
    };
  }

  const nextRoundState = cloneRoundState(roundState);
  pruneExpiredEffects(nextRoundState, now);
  registerRequest(nextRoundState, requestId, player, Number(options.clientSeq));
  nextRoundState.restartVotes[player] = vote;

  if (!nextRoundState.restartVotes.A || !nextRoundState.restartVotes.B) {
    nextRoundState.updatedAt = now;
    nextRoundState.revision += 1;
    return {
      roundState: nextRoundState,
      restarted: false,
    };
  }

  const createdAt = roundState.createdAt;
  const freshCells = nextRoundState.puzzle.split("").map((value) => createAuthoritativeCell(value));

  nextRoundState.status = "active";
  nextRoundState.completedAt = null;
  nextRoundState.completedEventId = null;
  nextRoundState.restartVotes = { A: false, B: false };
  nextRoundState.restartEventId = `restart-${roundState.roundId}-${now}`;
  nextRoundState.undoStackByPlayer = { A: [], B: [] };
  nextRoundState.scores = { A: 0, B: 0 };
  nextRoundState.matchStats = { A: createMatchStats(), B: createMatchStats() };
  nextRoundState.matchSummary = null;
  nextRoundState.cells = freshCells;
  nextRoundState.recentEffects = [];
  nextRoundState.interactionLedger = { byCell: {} };
  resetArcadeState(nextRoundState);
  nextRoundState.playerStates.A.freezeUntil = 0;
  nextRoundState.playerStates.B.freezeUntil = 0;
  nextRoundState.createdAt = createdAt;
  nextRoundState.updatedAt = now;
  nextRoundState.revision += 1;

  return {
    roundState: nextRoundState,
    restarted: true,
  };
}

module.exports = {
  ARCADE_ATTACK_TOOLS,
  ARCADE_RULES,
  ARCADE_TOOLS,
  ROUND_ENGINE_VERSION,
  ROUND_PROTOCOL_VERSION,
  ROUND_TIMINGS,
  VERSUS_SCORING_RULES,
  RoundRevisionMismatchError,
  castAuthoritativeArcadeTool,
  chooseBotArcadeTool,
  chooseBotSudokuMove,
  createAuthoritativeRoundState,
  getPuzzleConfigForSelection,
  isPlayerArcadeLocked,
  isPlayerFrozen,
  resolveAuthoritativeSelection,
  setAuthoritativeRestartVote,
  submitAuthoritativeCell,
  toPublicRoundState,
  undoAuthoritativeCell,
  updateAuthoritativeRoundState,
};
