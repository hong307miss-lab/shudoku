// Shared board geometry for every Classic grid size the app can render.
//
// The client and the authoritative round engine both need the same answer to "how big is this board,
// how many digits does it hold, and which box does a row/column belong to?" — and they must agree
// exactly, because one writes the round state and the other paints it. This file is that one answer:
// pure data plus lookups, no rendering, no rules, no I/O. Both `app.js` (browser global) and
// `room-round-engine.js` (CommonJS require) load it.
//
// Three sizes ship: 4×4 (2×2 boxes, digits 1–4), 6×6 (2×3 boxes, digits 1–6) and the original 9×9
// (3×3 boxes, digits 1–9). `arcadeComboPerEnergy` is the one rule that changes with size: a 4×4 board
// has far fewer empty squares, so a combo there pays out every second first-correct fill instead of
// every third, which keeps power-ups reachable inside a short Lightning-length match.
(function (global) {
  "use strict";

  var DEFAULT_BOARD_SIZE = 9;

  var SPECS_BY_SIZE = {
    4: Object.freeze({
      size: 4,
      boxRows: 2,
      boxCols: 2,
      digits: 4,
      cellCount: 16,
      arcadeComboPerEnergy: 2,
    }),
    6: Object.freeze({
      size: 6,
      boxRows: 2,
      boxCols: 3,
      digits: 6,
      cellCount: 36,
      arcadeComboPerEnergy: 3,
    }),
    9: Object.freeze({
      size: 9,
      boxRows: 3,
      boxCols: 3,
      digits: 9,
      cellCount: 81,
      arcadeComboPerEnergy: 3,
    }),
  };

  // Smallest → largest, so a UI that lists the Classic sizes reads in a stable order.
  var SUPPORTED_SIZES = Object.freeze([4, 6, 9]);

  function normalizeBoardSize(value) {
    var size = Number(value);
    return SPECS_BY_SIZE[size] ? size : 0;
  }

  function getBoardSpec(value) {
    var size = normalizeBoardSize(value);
    return size ? SPECS_BY_SIZE[size] : null;
  }

  function resolveBoardSize(value) {
    return normalizeBoardSize(value) || DEFAULT_BOARD_SIZE;
  }

  // A puzzle string's length is the square of the board size (16 / 36 / 81), so the size can always
  // be recovered from the puzzle itself. That is what lets an authoritative snapshot carry geometry
  // implicitly: the client reads the size straight back off the puzzle it was handed.
  function boardSpecForLength(value) {
    var length = typeof value === "string" ? value.length : Number(value);

    if (!Number.isInteger(length) || length <= 0) {
      return null;
    }

    var size = Math.round(Math.sqrt(length));
    return size * size === length ? SPECS_BY_SIZE[size] || null : null;
  }

  function boardSpecForPuzzle(puzzle) {
    return boardSpecForLength(puzzle);
  }

  // Puzzle ids carry their board size as a prefix (`b4-`, `b6-`); the original 9×9 bank keeps its
  // unprefixed ids. This is the lookup that turns a queued puzzle id back into a size for a caller
  // that only has the id — the server fallback for a ready selection that omitted the size.
  function boardSizeFromPuzzleId(puzzleId) {
    var match = /^b([0-9]+)-/.exec(String(puzzleId || ""));
    return match ? normalizeBoardSize(match[1]) : 0;
  }

  function getArcadeComboPerEnergy(value) {
    var spec = getBoardSpec(value);
    return spec
      ? spec.arcadeComboPerEnergy
      : SPECS_BY_SIZE[DEFAULT_BOARD_SIZE].arcadeComboPerEnergy;
  }

  // Box index of a cell, counting boxes row-major: for 9×9 this is the familiar
  // floor(row/3)*3 + floor(col/3); for 6×6 it is floor(row/2)*2 + floor(col/3).
  function boxIndexFor(spec, row, col) {
    if (!spec) {
      return 0;
    }

    var boxesPerBand = spec.size / spec.boxCols;
    return Math.floor(row / spec.boxRows) * boxesPerBand + Math.floor(col / spec.boxCols);
  }

  function toRowCol(spec, index) {
    if (!spec) {
      return { row: 0, col: 0 };
    }

    return { row: Math.floor(index / spec.size), col: index % spec.size };
  }

  function toIndex(spec, row, col) {
    if (!spec) {
      return 0;
    }

    return row * spec.size + col;
  }

  var api = {
    DEFAULT_BOARD_SIZE: DEFAULT_BOARD_SIZE,
    SUPPORTED_SIZES: SUPPORTED_SIZES,
    SPECS_BY_SIZE: SPECS_BY_SIZE,
    normalizeBoardSize: normalizeBoardSize,
    resolveBoardSize: resolveBoardSize,
    getBoardSpec: getBoardSpec,
    boardSpecForLength: boardSpecForLength,
    boardSpecForPuzzle: boardSpecForPuzzle,
    boardSizeFromPuzzleId: boardSizeFromPuzzleId,
    getArcadeComboPerEnergy: getArcadeComboPerEnergy,
    boxIndexFor: boxIndexFor,
    toRowCol: toRowCol,
    toIndex: toIndex,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.SUDOKU_BOARD_SPEC = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
