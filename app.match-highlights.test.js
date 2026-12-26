const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = __dirname;
const appSource = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");

// The same brace-matching extractor the other app.js test suites use: it lifts one top-level function
// out of the bundle so a pure helper can be run in isolation without booting the whole document.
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

const highlightFactory = new Function(
  `${extractFunctionSource("normalizeMatchSummary")}
   ${extractFunctionSource("resolveMatchHighlights")}
   return { normalizeMatchSummary, resolveMatchHighlights };`,
);
const { normalizeMatchSummary, resolveMatchHighlights } = highlightFactory();

const reportFactory = new Function(
  `${extractFunctionSource("normalizeMatchSummary")}
   ${extractFunctionSource("getBattleReportBanter")}
   ${extractFunctionSource("pickBattleReportBanter")}
   ${extractFunctionSource("buildBattleReportText")}
   return { getBattleReportBanter, pickBattleReportBanter, buildBattleReportText };`,
);
const { getBattleReportBanter, pickBattleReportBanter, buildBattleReportText } = reportFactory();

const clipboardFactory = new Function(
  "document",
  "globalThis",
  `${extractFunctionSource("copyTextWithHiddenTextarea")}
   ${extractFunctionSource("writeClipboardText")}
   return { copyTextWithHiddenTextarea, writeClipboardText };`,
);

const T0 = 1_730_000_000_000;

function seat(overrides = {}) {
  return {
    maxStreak: 0,
    attacksCast: 0,
    attacksHit: 0,
    blindCellsFilled: 0,
    quakeCellsFilled: 0,
    shieldsTriggered: 0,
    timesFrozen: 0,
    timesInked: 0,
    correctFills: 0,
    mistakes: 0,
    ...overrides,
  };
}

function makeSummary(overrides = {}) {
  const { statsA = {}, statsB = {}, ...rest } = overrides;

  return {
    matchMode: "versus",
    boardSize: 9,
    winner: "A",
    completedAt: T0,
    stats: { A: seat(statsA), B: seat(statsB) },
    cellsLeft: { A: 5, B: 4 },
    contributionPct: { A: 60, B: 40 },
    totalMistakes: 0,
    streakBroken: 0,
    winStreak: 1,
    ...rest,
  };
}

function firstBanter(group) {
  return getBattleReportBanter(group)[0];
}

/* ----------------------------------------------------------------- *
 * Badge rules
 * ----------------------------------------------------------------- */

test("no summary means no badges, so Solo and Ranked clears stay unchanged", () => {
  assert.deepEqual(resolveMatchHighlights(null), []);
  assert.deepEqual(resolveMatchHighlights(undefined), []);
  assert.equal(normalizeMatchSummary(null), null);
  assert.equal(normalizeMatchSummary(undefined), null);
});

test("Boss Slayer fires on a broken three-win streak", () => {
  const badges = resolveMatchHighlights(makeSummary({ streakBroken: 3, statsA: { attacksCast: 1 } }));
  assert.equal(badges.length, 1);
  assert.equal(badges[0].id, "boss_slayer");
  assert.equal(badges[0].emoji, "🐉");
});

test("Blindfolded Master fires on two fills under the ink", () => {
  const badges = resolveMatchHighlights(makeSummary({ statsA: { blindCellsFilled: 2, attacksCast: 1 } }));
  assert.equal(badges.length, 1);
  assert.equal(badges[0].id, "blindfolded_master");
  assert.equal(badges[0].emoji, "🕶️");
});

test("Mind Reader fires when the winner's shield ate an attack", () => {
  const badges = resolveMatchHighlights(makeSummary({ statsA: { shieldsTriggered: 1, attacksCast: 1 } }));
  assert.equal(badges.length, 1);
  assert.equal(badges[0].id, "mind_reader");
  assert.equal(badges[0].emoji, "🛡️");
});

test("Quake Survivor fires on two fills during an earthquake", () => {
  const badges = resolveMatchHighlights(makeSummary({ statsA: { quakeCellsFilled: 2, attacksCast: 1 } }));
  assert.equal(badges.length, 1);
  assert.equal(badges[0].id, "quake_survivor");
  assert.equal(badges[0].emoji, "🌋");
});

test("Sub-Zero Bully fires when the winner froze the loser three times", () => {
  const summary = makeSummary({ winner: "B", statsB: { attacksCast: 1 }, statsA: { timesFrozen: 3 } });
  const badges = resolveMatchHighlights(summary);
  assert.equal(badges.length, 1);
  assert.equal(badges[0].id, "sub_zero_bully");
  assert.equal(badges[0].emoji, "🧊");
});

test("Pacifist fires when the winner never cast an offensive tool", () => {
  const badges = resolveMatchHighlights(makeSummary({ statsA: { attacksCast: 0 } }));
  assert.equal(badges[0].id, "pacifist");
  assert.equal(badges[0].emoji, "🕊️");
});

test("Ink Connoisseur fires when the loser ate three ink bombs", () => {
  const summary = makeSummary({ statsA: { attacksCast: 1 }, statsB: { timesInked: 3 } });
  const badges = resolveMatchHighlights(summary);
  assert.equal(badges.length, 1);
  assert.equal(badges[0].id, "ink_connoisseur");
  assert.equal(badges[0].emoji, "🦑");
});

test("0.1s Heartbreak fires when the loser lost with a single square left", () => {
  const summary = makeSummary({ statsA: { attacksCast: 1 }, cellsLeft: { A: 5, B: 1 } });
  const badges = resolveMatchHighlights(summary);
  assert.equal(badges.length, 1);
  assert.equal(badges[0].id, "heartbreak");
  assert.equal(badges[0].emoji, "💔");
});

test("Telepathy Duo fires on a flawless co-op clear with a balanced split", () => {
  const summary = makeSummary({
    matchMode: "coop",
    winner: "",
    totalMistakes: 0,
    contributionPct: { A: 57, B: 43 },
  });
  const badges = resolveMatchHighlights(summary);
  assert.equal(badges.length, 1);
  assert.equal(badges[0].id, "telepathy_duo");
  assert.equal(badges[0].emoji, "✨");
});

test("Telepathy Duo is withheld when a seat carried or made mistakes", () => {
  const lopsided = makeSummary({
    matchMode: "coop",
    winner: "",
    contributionPct: { A: 70, B: 30 },
  });
  assert.deepEqual(resolveMatchHighlights(lopsided), []);

  const sloppy = makeSummary({
    matchMode: "coop",
    winner: "",
    totalMistakes: 1,
    contributionPct: { A: 55, B: 45 },
  });
  assert.deepEqual(resolveMatchHighlights(sloppy), []);
});

test("a versus match with no winner only ever awards the losing seat's badges", () => {
  const tie = makeSummary({ winner: "", statsA: { blindCellsFilled: 5 } });
  assert.deepEqual(resolveMatchHighlights(tie), []);
});

test("at most two badges survive and they follow the priority order", () => {
  const summary = makeSummary({
    streakBroken: 3,
    statsA: { blindCellsFilled: 2, shieldsTriggered: 1, quakeCellsFilled: 2, attacksCast: 1 },
  });
  const badges = resolveMatchHighlights(summary);

  assert.equal(badges.length, 2);
  assert.deepEqual(badges.map((badge) => badge.id), ["boss_slayer", "blindfolded_master"]);
});

/* ----------------------------------------------------------------- *
 * Banter
 * ----------------------------------------------------------------- */

test("each result group draws from its own lines and the pick is deterministic", () => {
  assert.equal(getBattleReportBanter("win").length, 4);
  assert.equal(getBattleReportBanter("loss").length, 3);
  assert.equal(getBattleReportBanter("coop").length, 2);

  assert.equal(pickBattleReportBanter("win", () => 0), getBattleReportBanter("win")[0]);
  assert.equal(pickBattleReportBanter("win", () => 0.9999), getBattleReportBanter("win")[3]);
  assert.equal(pickBattleReportBanter("loss", () => 0.5), getBattleReportBanter("loss")[1]);
  // An unknown group falls back to the win lines rather than throwing.
  assert.equal(pickBattleReportBanter("nonsense", () => 0), getBattleReportBanter("win")[0]);
});

/* ----------------------------------------------------------------- *
 * Battle report scenes
 * ----------------------------------------------------------------- */

test("scene A renders a standard versus win with the winner's headline stats", () => {
  const text = buildBattleReportText(
    {
      summary: makeSummary({ winStreak: 1 }),
      badges: [{ id: "pacifist", emoji: "🕊️", name: "Pacifist" }],
      duration: "01:23",
      names: { A: "Alice", B: "Bob" },
      viewerSeat: "A",
      scoreA: 10,
      scoreB: 5,
    },
    () => 0,
  );

  assert.match(text, /^🏆 \*\*Kali’s Sudoku Battle Report\*\* \| `9×9 Arcade`$/m);
  assert.match(text, /> 👑 \*\*Alice\*\* defeated 💀 \*\*Bob\*\*$/m);
  assert.match(text, /> ⏱️ Time: `01:23` \| ⚡ Max Streak: `0` \| 🎯 Hits: `0`$/m);
  assert.match(text, /> 🏅 Highlight: \*\*\[🕊️ Pacifist\]\*\*$/m);
  assert.match(text, /💬 \*"Ink bombs won't save you\. GG!"\* 👉 Ready for a rematch\?$/);
});

test("scene A shows the win streak only once it reaches two", () => {
  const base = {
    badges: [],
    duration: "00:30",
    names: { A: "Alice", B: "Bob" },
    viewerSeat: "A",
    scoreA: 3,
    scoreB: 1,
  };

  const quiet = buildBattleReportText({ ...base, summary: makeSummary({ winStreak: 1 }) }, () => 0);
  assert.match(quiet, /> 👑 \*\*Alice\*\* defeated 💀 \*\*Bob\*\*$/m);
  assert.doesNotMatch(quiet, /Highlight:/);

  const hot = buildBattleReportText({ ...base, summary: makeSummary({ winStreak: 3 }) }, () => 0);
  assert.match(hot, /> 👑 \*\*Alice\*\* \(🔥 3 Win Streak\) defeated 💀 \*\*Bob\*\*$/m);
});

test("scene B turns a broken streak into an upset alert", () => {
  const text = buildBattleReportText(
    {
      summary: makeSummary({ streakBroken: 3 }),
      badges: [{ id: "boss_slayer", emoji: "🐉", name: "Boss Slayer" }],
      duration: "02:00",
      names: { A: "Alice", B: "Bob" },
      viewerSeat: "A",
      scoreA: 9,
      scoreB: 2,
    },
    () => 0,
  );

  assert.match(text, /^🚨 \*\*UPSET ALERT!\*\* \| `9×9 Arcade`$/m);
  assert.match(text, /> 🗡️ \*\*Alice\*\* ended \*\*Bob\*\*'s \*\*3-Win Streak\*\*!$/m);
  assert.match(text, /> 🔥 Clutch Rating: `⭐⭐⭐⭐⭐`$/m);
  assert.match(text, /> 🏅 Unlocked: \*\*\[🐉 Boss Slayer\]\*\*$/m);
});

test("scene B also covers the one-cell clutch when no streak was at stake", () => {
  const text = buildBattleReportText(
    {
      summary: makeSummary({ cellsLeft: { A: 5, B: 1 } }),
      badges: [],
      duration: "01:00",
      names: { A: "Alice", B: "Bob" },
      viewerSeat: "A",
      scoreA: 6,
      scoreB: 5,
    },
    () => 0,
  );

  assert.match(text, /^🚨 \*\*UPSET ALERT!\*\* \| `9×9 Arcade`$/m);
  assert.match(text, /> 🗡️ \*\*Alice\*\* snatched the last cell from \*\*Bob\*\*!$/m);
});

test("scene C is the loser's own card", () => {
  const text = buildBattleReportText(
    {
      summary: makeSummary({
        statsA: { attacksCast: 1 },
        statsB: { timesFrozen: 2, timesInked: 3 },
        cellsLeft: { A: 5, B: 4 },
      }),
      badges: [{ id: "ink_connoisseur", emoji: "🦑", name: "Ink Connoisseur" }],
      duration: "03:00",
      names: { A: "Alice", B: "Bob" },
      viewerSeat: "B",
      scoreA: 8,
      scoreB: 3,
    },
    () => 0,
  );

  assert.match(text, /^🦑 \*\*Survived a Chaotic Match!\*\* \| `9×9 Arcade`$/m);
  assert.match(text, /> 💀 \*\*Bob\*\* fell to 👑 \*\*Alice\*\* \(`4` cells left\)$/m);
  assert.match(text, /> 🧊 Frozen: `2x` \| 🦑 Inked: `3x`$/m);
  assert.match(text, /> 🏅 Consolation Badge: \*\*\[🦑 Ink Connoisseur\]\*\*$/m);
  assert.match(text, /This isn't Sudoku, it's a horror game! Send backup!/);
});

test("scene D renders the co-op clear with the contribution split", () => {
  const text = buildBattleReportText(
    {
      summary: makeSummary({
        matchMode: "coop",
        winner: "",
        totalMistakes: 0,
        contributionPct: { A: 57, B: 43 },
      }),
      badges: [{ id: "telepathy_duo", emoji: "✨", name: "Telepathy Duo" }],
      duration: "04:00",
      names: { A: "Alice", B: "Bob" },
      viewerSeat: "A",
      scoreA: 0,
      scoreB: 0,
    },
    () => 0,
  );

  assert.match(text, /^🤝 \*\*Co-op Victory!\*\* \| `9×9 Co-op`$/m);
  assert.match(text, /> 🧩 Duo: \*\*Alice\*\* & \*\*Bob\*\*$/m);
  assert.match(text, /> ⏱️ Time: `04:00` \| ❌ Mistakes: `0`$/m);
  assert.match(text, /> 📊 Split: `57%` vs `43%`$/m);
  assert.match(text, /> 🏅 Team Badge: \*\*\[✨ Telepathy Duo\]\*\*$/m);
  assert.match(text, /💬 \*"Braincells synced\. Who can beat our time\?"\*$/);
});

test("an unresolved score prints a dead heat instead of a winner", () => {
  const text = buildBattleReportText(
    {
      summary: makeSummary({ winner: "" }),
      badges: [],
      duration: "01:00",
      names: { A: "Alice", B: "Bob" },
      viewerSeat: "A",
      scoreA: 4,
      scoreB: 4,
    },
    () => 0,
  );

  assert.match(text, /^🤝 \*\*Dead Heat!\*\* \| `9×9 Arcade`$/m);
  assert.match(text, /> ⚖️ \*\*Alice\*\* and \*\*Bob\*\* tied at `4 : 4`$/m);
});

test("the grid label follows the board size and names fall back to the seat", () => {
  const text = buildBattleReportText(
    {
      summary: makeSummary({ boardSize: 4 }),
      badges: [],
      duration: "00:10",
      names: {},
      viewerSeat: "A",
      scoreA: 1,
      scoreB: 0,
    },
    () => 0,
  );

  assert.match(text, /`4×4 Arcade`/);
  assert.match(text, /> 👑 \*\*Player A\*\* defeated 💀 \*\*Player B\*\*/);
});

/* ----------------------------------------------------------------- *
 * Clipboard: the async API first, the hidden textarea as the fallback
 * ----------------------------------------------------------------- */

function createFakeClipboardDocument({ execResult = true } = {}) {
  const calls = { appended: [], exec: 0, command: "" };
  const textarea = {
    value: "",
    style: {},
    attributes: {},
    removed: false,
    selected: false,
    setAttribute(name, value) {
      this.attributes[name] = value;
    },
    select() {
      this.selected = true;
    },
    setSelectionRange(start, end) {
      this.selectionRange = [start, end];
    },
    remove() {
      this.removed = true;
    },
  };

  const document = {
    body: {
      appendChild(node) {
        calls.appended.push(node);
      },
    },
    createElement(tag) {
      calls.tag = tag;
      return textarea;
    },
    execCommand(command) {
      calls.exec += 1;
      calls.command = command;
      return execResult;
    },
  };

  return { document, textarea, calls };
}

test("the report prefers the async clipboard and never touches the textarea on success", async () => {
  const writes = [];
  const fakeGlobal = {
    navigator: {
      clipboard: {
        writeText(text) {
          writes.push(text);
          return Promise.resolve();
        },
      },
    },
  };
  const { document, calls } = createFakeClipboardDocument();
  const { writeClipboardText } = clipboardFactory(document, fakeGlobal);

  assert.equal(await writeClipboardText("battle report"), true);
  assert.deepEqual(writes, ["battle report"]);
  assert.equal(calls.exec, 0);
});

test("a blocked clipboard falls back to the hidden textarea so the sandbox still copies", async () => {
  const fakeGlobal = {
    navigator: {
      clipboard: {
        writeText() {
          return Promise.reject(new Error("blocked by permissions policy"));
        },
      },
    },
  };
  const { document, textarea, calls } = createFakeClipboardDocument({ execResult: true });
  const { writeClipboardText } = clipboardFactory(document, fakeGlobal);

  assert.equal(await writeClipboardText("battle report"), true);
  assert.equal(calls.exec, 1);
  assert.equal(calls.command, "copy");
  assert.equal(calls.appended.length, 1);
  assert.equal(textarea.value, "battle report");
  assert.equal(textarea.attributes.readonly, "");
  assert.equal(textarea.style.position, "fixed");
  assert.equal(textarea.selected, true);
  assert.deepEqual(textarea.selectionRange, [0, "battle report".length]);
  assert.equal(textarea.removed, true);
});

test("without a Clipboard API the fallback runs directly", async () => {
  const { document, calls } = createFakeClipboardDocument({ execResult: true });
  const { writeClipboardText } = clipboardFactory(document, {});

  assert.equal(await writeClipboardText("x"), true);
  assert.equal(calls.exec, 1);
});

test("a failed fallback reports failure instead of pretending it copied", async () => {
  const { document } = createFakeClipboardDocument({ execResult: false });
  const { writeClipboardText } = clipboardFactory(document, {});

  assert.equal(await writeClipboardText("x"), false);
});
