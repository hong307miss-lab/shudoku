const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = __dirname;
const readFile = (relative) => fs.readFileSync(path.join(ROOT, relative), "utf8");

const appSource = readFile("app.js");
const indexPage = readFile("index.html");
const lobbyPage = readFile("lobby-b.html");
const playerPage = readFile("player-b.html");

function extractFunctionSource(functionName, source = appSource) {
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

/* ----------------------------------------------------------------- *
 * Only a shipped level can ever be entered
 * ----------------------------------------------------------------- */

test("only a shipped level is reachable; every other level returns unchanged", () => {
  assert.match(appSource, /const SHAPE_SHIFT_PLAYABLE_DIFFICULTIES = new Set\(\["beginner", "easy", "medium", "hard", "hell"\]\);/);

  const openSource = extractFunctionSource("openShapeShiftDifficulty");
  // The guard is the first statement: a difficulty the lobby did not ship can never smuggle a player
  // into a board that was never generated, whatever dataset value a card happens to carry.
  assert.match(openSource, /if \(!SHAPE_SHIFT_PLAYABLE_DIFFICULTIES\.has\(difficulty\)\) \{\s*return;\s*\}/);
  assert.equal(openSource.split("return;").length - 1 >= 1, true);
});

test("the difficulty cards gate play on every shipped level and would lock anything unshipped", () => {
  const detailSource = extractFunctionSource("renderUniverseVariantDetail");

  assert.match(detailSource, /universeAction: isPlayable \? playAction : "locked-difficulty"/);
  // Shape Echo shares this pane, so the play action is resolved per variant; the butterfly still
  // opens the Shape Shift entry.
  assert.match(detailSource, /const playAction = isEcho \? "play-shape-echo" : "play-shape-shift";/);
  assert.match(detailSource, /statusLabel: isPlayable \? null : "Coming Soon"/);
  // A locked card opens nothing, so it is disabled outright rather than left as a dead click.
  assert.match(detailSource, /disabled: !isPlayable/);
  // The click handler answers only the play action; "locked-difficulty" has no branch on purpose.
  const clickSource = extractFunctionSource("handleUniverseHomeClick");
  assert.doesNotMatch(clickSource, /locked-difficulty/);
});

/* ----------------------------------------------------------------- *
 * Production entry never reveals answers and never enables test tooling
 * ----------------------------------------------------------------- */

test("the production mount hands over a day, the opening level and two step-out actions, and nothing that reveals answers", () => {
  const openSource = extractFunctionSource("openShapeShiftDifficulty");

  // Exactly the production options: the confirmed day, the level the player picked, and the two ways
  // out — "Back to Shape" (the catalogue one level up) and "Back to Universe" (straight to the
  // three-series home). `date` (test day) and `debug` (answer tooling) are never passed from the
  // shipped path.
  assert.match(openSource, /ShapeShiftUI\.mount\(shapeShiftMount, \{\s*dailyDate,\s*initialDifficulty: difficulty,\s*onBack: \(\) => closeShapeShiftView\(\),\s*onUniverse: \(\) => closeShapeShiftView\(openUniverseHome\),\s*\}\);/);
  assert.doesNotMatch(openSource, /\bdebug\s*:/);
  assert.doesNotMatch(openSource, /\bdate\s*:/);
  // The integrated path never reads a query string, so `?debug=1` / `?date=` cannot switch anything on.
  assert.doesNotMatch(openSource, /location\.search|URLSearchParams|location\.href|location\.(assign|replace)\(/);
});

/* ----------------------------------------------------------------- *
 * Shape Shift and Classic never share state, a round or a listener
 * ----------------------------------------------------------------- */

test("entering Shape Shift never chooses a mode, joins a room or resets the round", () => {
  const openSource = extractFunctionSource("openShapeShiftDifficulty");

  assert.doesNotMatch(openSource, /applyGameModeSelection|activateGameMode/);
  assert.doesNotMatch(openSource, /state\.gameMode\s*=/);
  assert.doesNotMatch(openSource, /state\.sessions/);
  assert.doesNotMatch(openSource, /room:create|room:join|newRound|resetSession|clearSession|socket/);
  // It is a layer swap: the lobby steps aside and no document is loaded.
  assert.match(openSource, /closeUniverseHome\(\);/);
  assert.doesNotMatch(openSource, /location\.(href|assign|replace)|window\.open\(/);
});

test("leaving the butterfly tears the game down, then lands on Shape or the Universe", () => {
  const closeSource = extractFunctionSource("closeShapeShiftView");

  assert.match(closeSource, /shapeShiftHandle\.destroy\(\)/);
  assert.match(closeSource, /shapeShiftMount\.innerHTML = "";/);
  // The teardown is identical whichever exit is taken; only the landing differs. No argument (or a
  // click event) means "Back to Shape"; a function argument means an explicit landing such as
  // `openUniverseHome` for "Back to Universe".
  assert.match(closeSource, /typeof landing === "function"/);
  assert.match(closeSource, /landing\(\);/);
  assert.match(closeSource, /openUniverseHomeToShapeCatalogue\(\);/);

  const catalogueSource = extractFunctionSource("openUniverseHomeToShapeCatalogue");
  assert.match(catalogueSource, /universeNav\.view = "cards";/);
  assert.match(catalogueSource, /universeNav\.seriesId = "shape";/);
  assert.doesNotMatch(catalogueSource, /state\.gameMode\s*=|state\.sessions/);
});

test("a second entry destroys the previous mount, so no event or board is duplicated", () => {
  const openSource = extractFunctionSource("openShapeShiftDifficulty");

  // The stale handle is destroyed before a new mount, so re-entering never leaves two butterflies or
  // two key listeners running at once.
  const destroyIndex = openSource.indexOf("shapeShiftHandle.destroy()");
  const mountIndex = openSource.indexOf("ShapeShiftUI.mount(");
  assert.ok(destroyIndex >= 0 && mountIndex > destroyIndex, "the old mount must be destroyed before the new one");
});

test("the butterfly's assets load lazily and only once, so Classic keeps its first paint", () => {
  [indexPage, lobbyPage, playerPage].forEach((page, pageIndex) => {
    assert.doesNotMatch(
      page,
      /shape-shift-easy\/ui\/(engine|daily-manifest|app)\.js/,
      `entry document #${pageIndex} must not load the butterfly eagerly`,
    );
    assert.doesNotMatch(
      page,
      /shape-shift-easy\/ui\/styles\.css/,
      `entry document #${pageIndex} must not load the butterfly styles eagerly`,
    );
  });

  const loadSource = extractFunctionSource("loadShapeShiftAssets");
  assert.match(loadSource, /if \(window\.ShapeShiftUI && window\.ShapeShiftEngine\)/);
  assert.match(loadSource, /if \(!shapeShiftAssetsPromise\)/);
  // A failed load stays retryable instead of latching the game off for the whole session.
  assert.match(loadSource, /shapeShiftAssetsPromise = null;/);
});

/* ----------------------------------------------------------------- *
 * The layer is script-built, so the three entry documents stay identical
 * ----------------------------------------------------------------- */

test("the butterfly layer is created in script, adding no id the entry documents must agree on", () => {
  const ensureSource = extractFunctionSource("ensureShapeShiftView");

  assert.match(ensureSource, /document\.createElement\("section"\)/);
  assert.match(ensureSource, /shapeShiftView\.id = "shape-shift-view"/);

  [indexPage, lobbyPage, playerPage].forEach((page, pageIndex) => {
    assert.doesNotMatch(page, /id="shape-shift-view"/, `entry document #${pageIndex} must not hardcode the layer`);
  });
});

/* ----------------------------------------------------------------- *
 * The butterfly owns the keyboard while it is up
 * ----------------------------------------------------------------- */

test("the Classic keyboard handler bails while the butterfly is on top", () => {
  const keyboardSource = extractFunctionSource("handleKeyboardInput");

  assert.match(keyboardSource, /if \(isShapeShiftViewOpen\(\) \|\| isShapeEchoViewOpen\(\)\) \{\s*return;\s*\}/);
  // The bail must precede Space and every digit entry, or those would be applied to the hidden board.
  const guardIndex = keyboardSource.indexOf("isShapeShiftViewOpen()");
  assert.ok(guardIndex < keyboardSource.indexOf('event.code === "Space"'), "Space must not leak to Classic");
  assert.ok(guardIndex < keyboardSource.indexOf("applyDigitInput("), "a digit must not leak to Classic");
});
