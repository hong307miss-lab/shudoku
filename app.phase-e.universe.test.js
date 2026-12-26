const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = __dirname;
const readFile = (relative) => fs.readFileSync(path.join(ROOT, relative), "utf8");

const appSource = readFile("app.js");
const registrySource = readFile("variant-registry.js");
const stylesSource = readFile("styles.css");
const indexPage = readFile("index.html");
const lobbyPage = readFile("lobby-b.html");
const playerPage = readFile("player-b.html");

const registry = require("./variant-registry.js");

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
 * The variant registry: three series, the planned/available split
 * ----------------------------------------------------------------- */

test("the registry offers exactly the three product series", () => {
  assert.deepEqual(
    registry.series.map((series) => series.seriesId),
    ["classic", "shape", "dimension"],
  );
});

test("the registry covers the product's planned variants per series", () => {
  assert.deepEqual(
    registry.getVariantsForSeries("shape").map((variant) => variant.variantId),
    ["butterfly", "shape-echo", "shape-path", "irregular-regions", "snowflake", "diamond", "star", "maze", "honeycomb"],
  );
  assert.deepEqual(
    registry.getVariantsForSeries("dimension").map((variant) => variant.variantId),
    ["voxel", "projection", "hollow", "cube", "hyper", "quantum"],
  );
});

test("every variant points at a real series and only at real modes", () => {
  const modeIds = new Set(registry.modes.map((mode) => mode.modeId));
  const seriesIds = new Set(registry.series.map((series) => series.seriesId));

  registry.variants.forEach((variant) => {
    assert.ok(seriesIds.has(variant.seriesId), `${variant.variantId} names an unknown series`);

    variant.supportedModes.forEach((modeId) => {
      assert.ok(modeIds.has(modeId), `${variant.variantId} plans an unknown mode ${modeId}`);
    });
    variant.availableModes.forEach((modeId) => {
      assert.ok(modeIds.has(modeId), `${variant.variantId} makes an unknown mode ${modeId} available`);
    });
    assert.deepEqual(
      variant.availableModes.filter((modeId) => !variant.supportedModes.includes(modeId)),
      [],
      `${variant.variantId} makes a mode available that it never planned to support`,
    );
  });
});

test("planned support and verified availability are never conflated", () => {
  registry.variants.forEach((variant) => {
    // A variant is only enterable when it is `available`, and `available` only ever means at least
    // one mode has been implemented and verified. The two lists stay in lockstep with the status.
    if (variant.implementationStatus === "available") {
      assert.ok(variant.availableModes.length > 0, `${variant.variantId} claims to be playable but exposes no mode`);
    } else {
      assert.deepEqual(variant.availableModes, [], `${variant.variantId} is not shipped yet but exposes a mode`);
    }
  });
});

test("the shipped games are exactly Classic, Shape Shift and Shape Echo, and only Classic runs the four modes", () => {
  const playable = registry.variants.filter((variant) => variant.implementationStatus === "available");

  assert.deepEqual(playable.map((variant) => variant.variantId), ["classic-9x9", "butterfly", "shape-echo"]);

  const classic = registry.getVariant("classic", "classic-9x9");
  assert.deepEqual(classic.availableModes, ["single", "ranked", "coop", "versus"]);

  // Shape Shift ships all five tiers: Beginner | Easy | Medium | Hard | Hell. The ids below are the
  // TIER ids the cards open; the game's own regrade layer resolves each to the permanent stream key
  // the board, save, score and rule version are keyed by, so a card's identity never moves under the
  // regrade and no shipped record is ever re-keyed.
  const butterfly = registry.getVariant("shape", "butterfly");
  assert.deepEqual(butterfly.availableModes, ["single"]);
  assert.deepEqual(
    butterfly.difficulties.map((level) => [level.difficultyId, level.status]),
    [
      ["beginner", "available"],
      ["easy", "available"],
      ["medium", "available"],
      ["hard", "available"],
      ["hell", "available"],
    ],
  );

  const voxel = registry.getVariant("dimension", "voxel");
  assert.equal(voxel.implementationStatus, "research", "Voxel stays a research track, not a playable game");
  assert.deepEqual(voxel.availableModes, []);
});

/* ----------------------------------------------------------------- *
 * The registry never touches game or player state
 * ----------------------------------------------------------------- */

test("the registry is pure data: it is a self-contained description, not a runtime", () => {
  assert.doesNotMatch(registrySource, /localStorage|sessionStorage|removeItem|\.clear\(/);
  assert.doesNotMatch(registrySource, /document\.|window\.location|fetch\(|XMLHttpRequest|WebSocket|socket/i);
  // It must carry no engine, board or rule implementation.
  assert.doesNotMatch(registrySource, /function\s+(solve|generate|createBoard|renderBoard|validate)\b/i);
});

/* ----------------------------------------------------------------- *
 * The Universe lobby is the one mode-selection surface
 * ----------------------------------------------------------------- */

const UNIVERSE_FUNCTIONS = [
  "getVariantRegistry",
  "isUniverseHomeOpen",
  "getImplementationStatusLabel",
  "createUniverseCard",
  "renderUniverseSeriesGrid",
  "renderUniverseCardsGrid",
  "renderUniverseVariantDetail",
  "renderUniverseHome",
  "openUniverseHome",
  "closeUniverseHome",
  "handleUniverseHomeClick",
];

const universeBundle = UNIVERSE_FUNCTIONS.map((name) => extractFunctionSource(name)).join("\n");

test("a launch that is not a continuation opens the lobby instead of the legacy picker", () => {
  const startSource = extractFunctionSource("startApp");
  const promptIndex = startSource.indexOf("shouldPromptModeSelectionOnLaunch()");

  assert.ok(promptIndex >= 0, "the launch decision must still exist");
  assert.match(startSource, /openUniverseHome\(\);/);
  assert.doesNotMatch(startSource, /openModeSelectModal\(\)/);

  // The round/mode store is still the single authority: the lobby does not add a second decision.
  assert.equal(startSource.split("state.gameMode = ").length - 1, 1);
});

test("the legacy picker survives only as the lobby's own fallback", () => {
  const openSource = extractFunctionSource("openUniverseHome");

  assert.match(openSource, /if \(!universeHome \|\| !getVariantRegistry\(\)\) \{\s*openModeSelectModal\(\);\s*return;\s*\}/);
  // The lobby is a layer over the live board: opening it never resets the round.
  assert.doesNotMatch(openSource, /newRound|resetSession|clearSession|state\.gameMode\s*=/);
});

test("entering and leaving a mode always dismisses the lobby", () => {
  assert.match(extractFunctionSource("activateGameMode"), /closeUniverseHome\(\);/);
  assert.match(extractFunctionSource("applyGameModeSelection"), /closeUniverseHome\(\);/);
  // The multiplayer Exit lands on the lobby too, and still releases the seat through the shared
  // binding helper rather than reaching into the room directly.
  const resetSource = extractFunctionSource("resetRoomStateForModeSelection");
  assert.match(resetSource, /openUniverseHome\(\);/);
  assert.doesNotMatch(resetSource, /openModeSelectModal\(\)/);
  assert.match(resetSource, /clearMultiplayerRoomBinding\(\);/);
});

test("the lobby navigates in place and enters a game only through the one mode entry", () => {
  const clickSource = extractFunctionSource("handleUniverseHomeClick");

  // `choose-mode` is the only action that reaches the game, and it does so via the shared entry. The
  // lobby's pending board size rides along, so the four modes are entered on the size the player
  // picked rather than on whatever board happened to be showing.
  assert.match(clickSource, /applyGameModeSelection\(mode, universeNav\.boardSize\);/);
  assert.equal(clickSource.split("applyGameModeSelection(").length - 1, 1);
  // A card click is a view change, never a document load, and never a direct mode write.
  assert.doesNotMatch(clickSource, /location\.(href|assign|replace)|window\.open\(|state\.gameMode\s*=/);
});

test("the lobby reads the authoritative mode but never writes it", () => {
  assert.doesNotMatch(universeBundle, /state\.gameMode\s*=[^=]/);
  assert.doesNotMatch(universeBundle, /state\.sessions\b/);
});

test("the lobby keeps its navigation state outside the authoritative game state", () => {
  assert.match(appSource, /const universeNav = \{/);
  assert.match(appSource, /universeNav\.view\s*=/);
  // It carries series / variant / the pending board size only — never a copy of the chosen mode or
  // the round.
  assert.match(appSource, /universeNav\.seriesId/);
  assert.match(appSource, /universeNav\.variantId/);
  assert.match(appSource, /universeNav\.boardSize/);
  assert.doesNotMatch(appSource, /universeNav\.(mode|round|session)/);
});

test("the Classic page offers the shipped board sizes as a step above the four modes", () => {
  const cardsSource = extractFunctionSource("renderUniverseCardsGrid");
  const sizeSource = extractFunctionSource("createUniverseBoardSizeSection");

  // The sizes are registry data, not a second list baked into the view. Largest first, so the
  // default 9×9 leads.
  assert.deepEqual(
    registry.classicBoardSizes.map((entry) => entry.boardSize),
    [9, 6, 4],
  );
  assert.match(cardsSource, /createUniverseBoardSizeSection\(registry\)/);

  // A size is deliberately not a fifth mode: the chips carry their own action and hand the runtime's
  // own size value (`state.boardSize`) to the lobby, never a parallel vocabulary.
  assert.match(sizeSource, /chip\.dataset\.universeAction = "choose-size"/);
  assert.match(sizeSource, /chip\.dataset\.boardSize = String\(size\)/);
  // The chip is a selectable group member, so it reports its state and marks the chosen size.
  assert.match(sizeSource, /aria-pressed/);

  // Picking a chip only records the choice in the lobby's own navigation state; the one mode entry
  // (`applyGameModeSelection`) is what adopts it, so a tap over a running board disturbs nothing.
  const clickSource = extractFunctionSource("handleUniverseHomeClick");
  assert.match(clickSource, /universeNav\.boardSize = resolveClientBoardSize\(trigger\.dataset\.boardSize\)/);
  assert.match(
    extractFunctionSource("applyGameModeSelection"),
    /state\.boardSize = nextSize;/,
  );
});

/* The size selector is rendering code, so it is exercised rather than only pattern-matched. */

function createFakeDocument() {
  return {
    createElement(tagName) {
      return {
        tagName: String(tagName).toUpperCase(),
        className: "",
        id: "",
        textContent: "",
        dataset: {},
        children: [],
        attributes: {},
        appendChild(child) {
          this.children.push(child);
          return child;
        },
        setAttribute(name, value) {
          this.attributes[name] = String(value);
        },
      };
    },
  };
}

const sizeSectionFactory = new Function(
  "document",
  "resolveClientBoardSize",
  "universeNav",
  "state",
  `${extractFunctionSource("getUniverseBoardSize")}
   ${extractFunctionSource("createUniverseBoardSizeSection")}
   return createUniverseBoardSizeSection;`,
);

function renderSizeSection(pendingBoardSize, liveBoardSize) {
  const buildSection = sizeSectionFactory(
    createFakeDocument(),
    (size) => (size === 4 || size === 6 || size === 9 ? size : 9),
    { boardSize: pendingBoardSize },
    { boardSize: liveBoardSize },
  );

  return buildSection(registry);
}

test("the size selector paints one chip per shipped size and marks the chosen one", () => {
  const defaultSection = renderSizeSection(null, 9);
  const [heading, group] = defaultSection.children;
  const chips = group.children;
  const labels = chips.map((chip) => chip.children[0].textContent);

  assert.equal(heading.textContent, "Board size");
  assert.deepEqual(labels, ["9×9", "6×6", "4×4"]);
  assert.deepEqual(chips.map((chip) => chip.dataset.universeAction), ["choose-size", "choose-size", "choose-size"]);
  assert.deepEqual(chips.map((chip) => chip.dataset.boardSize), ["9", "6", "4"]);
  // With no pending choice the size of the board on screen is the active chip.
  assert.deepEqual(chips.map((chip) => chip.attributes["aria-pressed"]), ["true", "false", "false"]);
  assert.deepEqual(chips.map((chip) => chip.dataset.selected), ["true", undefined, undefined]);

  // A pending 6×6 moves the mark on its own; the live board is untouched until a mode is entered.
  const pendingSection = renderSizeSection(6, 9);
  assert.deepEqual(
    pendingSection.children[1].children.map((chip) => chip.attributes["aria-pressed"]),
    ["false", "true", "false"],
  );
});

/* ----------------------------------------------------------------- *
 * Data isolation: the lobby introduces no storage of its own
 * ----------------------------------------------------------------- */

test("the lobby bundle never touches storage or a player's round", () => {
  assert.doesNotMatch(universeBundle, /localStorage|sessionStorage|removeItem|\.clear\(/);
  assert.doesNotMatch(universeBundle, /newRound|resetSession|clearSession|disconnect\(|socket/);
});

/* ----------------------------------------------------------------- *
 * The three entry documents ship the same lobby, so the swap needs no reload
 * ----------------------------------------------------------------- */

test("all three entry documents carry the lobby and its registry", () => {
  [indexPage, lobbyPage, playerPage].forEach((page, pageIndex) => {
    assert.match(
      page,
      /<script src="\.\/variant-registry\.js\?[^"]*"><\/script>/,
      `entry document #${pageIndex} is missing the variant registry`,
    );
  });

  [
    "universe-home",
    "universe-series-grid",
    "universe-variant-grid",
    "universe-variant-pane",
    "universe-home-back-button",
    "universe-home-board-button",
    "open-universe-home-button",
  ].forEach((id) => {
    [indexPage, lobbyPage, playerPage].forEach((page, pageIndex) => {
      assert.match(page, new RegExp(`id="${id}"`), `entry document #${pageIndex} is missing #${id}`);
    });
  });
});

/* ----------------------------------------------------------------- *
 * Game UI V2: a static CSS-painted arena replaces the Phase-1 artwork by default
 * ----------------------------------------------------------------- */

test("the Phase-1 home artwork is preserved on disk and stays recoverable", () => {
  const assetPath = path.join(ROOT, "assets", "universe", "universe-home.webp");

  // Rollback safety: the asset is never deleted, even though Game UI V2 no longer paints it.
  assert.ok(fs.existsSync(assetPath), "assets/universe/universe-home.webp must be kept for rollback");

  const header = fs.readFileSync(assetPath).subarray(0, 12);
  assert.equal(header.subarray(0, 4).toString("ascii"), "RIFF", "the home artwork must be a RIFF/WebP");
  assert.equal(header.subarray(8, 12).toString("ascii"), "WEBP", "the home artwork must be a RIFF/WebP");

  // The artwork is off by default, but its path survives as the documented one-line rollback.
  assert.match(stylesSource, /--universe-home-image:\s*none;/);
  assert.match(
    stylesSource,
    /assets\/universe\/universe-home\.webp/,
    "the artwork path must survive as the documented rollback",
  );
});

test("the default backdrop is a static, CSS-painted arena rather than an image", () => {
  const lobby = stylesSource.slice(
    stylesSource.indexOf("#universe-home {"),
    stylesSource.indexOf("#universe-home.hidden"),
  );

  // Deep-navy base plus a low-contrast geometric grid and a few static halos.
  assert.match(lobby, /--arena-bg:\s*#0d1524;/);
  assert.match(lobby, /repeating-linear-gradient\(/);
  assert.match(lobby, /radial-gradient\(/);
  assert.match(lobby, /--universe-home-image:\s*none;/);

  // Nothing in the lobby namespace animates: no keyframes, no particle loop.
  const lobbyNamespace = stylesSource.slice(stylesSource.indexOf("#universe-home {"));
  assert.doesNotMatch(lobbyNamespace, /@keyframes|animation:/);
});

test("the artwork layer stays non-interactive and the arena restyle stays namespaced", () => {
  const backdrop = stylesSource.slice(
    stylesSource.indexOf(".universe-home-backdrop {"),
    stylesSource.indexOf(".universe-home-backdrop::after"),
  );

  assert.match(backdrop, /background-image:\s*var\(--universe-home-image\);/);
  // Cover + centre is the "reasonable crop" contract for the rollback artwork.
  assert.match(backdrop, /background-size:\s*cover;/);
  assert.match(backdrop, /background-position:\s*center;/);
  // The layer must never swallow a click, tap or key press.
  assert.match(backdrop, /pointer-events:\s*none;/);

  // The dark-surface chip treatment lives inside the lobby, never as a bare global rule.
  assert.match(stylesSource, /#universe-home \.chip-button \{/);
  assert.match(stylesSource, /#universe-home \.chip-button:focus-visible \{/);
});

test("all three entry documents ship the arena bar and keep the lobby ids intact", () => {
  [indexPage, lobbyPage, playerPage].forEach((page, pageIndex) => {
    assert.match(page, /class="universe-arena-bar"/, `entry document #${pageIndex} is missing the arena bar`);
    assert.match(page, /class="universe-wordmark"/, `entry document #${pageIndex} is missing the wordmark`);
    assert.match(page, /class="universe-arena-hero"/, `entry document #${pageIndex} is missing the hero`);
    // The section nav holds the Classic rooms entries and nothing else, and it ships hidden so it can
    // only be revealed on the Classic series page.
    assert.match(page, /class="universe-arena-nav"[^>]*aria-label="Classic rooms"[^>]*hidden/, `entry document #${pageIndex} is missing the hidden Classic rooms nav`);
    assert.match(page, /data-page-view="lobby"/, `entry document #${pageIndex} is missing the lobby entry`);
    assert.match(page, /data-page-view="vvip"/, `entry document #${pageIndex} is missing the theme rooms entry`);
    // There is no Home control anywhere in the shell: the root page cannot offer a dead button.
    assert.doesNotMatch(page, /data-universe-action="home"/, `entry document #${pageIndex} still offers a Home control`);
  });
});

test("the lobby marks availability and the current mode without writing game state", () => {
  const cardsSource = extractFunctionSource("renderUniverseCardsGrid");
  const seriesSource = extractFunctionSource("renderUniverseSeriesGrid");

  // Planned series and variants carry the locked tone; only shipped entries read as available.
  assert.match(seriesSource, /tone:\s*playable > 0 \? "available" : "locked"/);
  assert.match(cardsSource, /tone:\s*variant\.implementationStatus === "available" \? "available" : "locked"/);
  // The current mode is a read for display only, and the lobby still never writes it.
  assert.match(cardsSource, /modeId === state\.gameMode/);
  assert.doesNotMatch(universeBundle, /state\.gameMode\s*=[^=]/);
});

test("an explicit view change dismisses the lobby layer", () => {
  const switchSource = extractFunctionSource("switchPageView");

  assert.match(switchSource, /closeUniverseHome\(\);/);
});

/* ----------------------------------------------------------------- *
 * The Classic rooms doors belong to the Classic series page alone
 * ----------------------------------------------------------------- */

test("the Classic rooms nav is shown on the Classic page and nowhere else", () => {
  const renderSource = extractFunctionSource("renderUniverseHome");

  // The nav is revealed only where `view` is the Classic cards page. Everywhere else — the root, the
  // Shape / Dimension catalogues, a variant detail, the room pane — it is `hidden`, which also takes
  // its two anchors out of the tab order. It is never merely painted over.
  assert.match(
    renderSource,
    /universeArenaNav\.hidden = !\(view === "cards" && universeNav\.seriesId === "classic"\)/,
  );
  // Classic's rooms entries are not exposed as an action the lobby handler can be handed elsewhere.
  assert.match(renderSource, /renderUniverseCardsGrid\(registry, series\)/);
});

/* ----------------------------------------------------------------- *
 * Cross-series switch guard: a live Classic seat is never dropped silently
 * ----------------------------------------------------------------- */

test("a cross-series click asks before it costs a live Classic seat", () => {
  const clickSource = extractFunctionSource("handleUniverseHomeClick");

  // Only a non-Classic series can cost a seat, and only a genuine live room counts as one.
  assert.match(clickSource, /seriesId !== "classic" && hasActiveMultiplayerRoom\(\)/);
  assert.match(clickSource, /openSeriesSwitchGuard\(/);

  // A seat exists exactly when the player is in a multiplayer mode with a bound room.
  assert.match(
    extractFunctionSource("hasActiveMultiplayerRoom"),
    /isRoomMultiplayerMode\(\) && Boolean\(state\.roomId\)/,
  );
});

test("the guard releases the seat through the room server before it switches", () => {
  const ensureSource = extractFunctionSource("ensureSeriesSwitchGuard");

  // The dialog offers exactly two outcomes: continue (cancel) and leave.
  assert.match(ensureSource, /dataset\.seriesSwitchGuard = "continue"/);
  assert.match(ensureSource, /dataset\.seriesSwitchGuard = "leave"/);
  assert.match(ensureSource, /choice\.dataset\.seriesSwitchGuard === "continue"/);
  // Leave releases the seat first — `leaveCurrentRoom()` only resolves on the server's `room:leave`
  // acknowledgement — and clears the binding before the pending switch runs.
  assert.match(ensureSource, /leaveCurrentRoom\(\)\s*\.then\(\(\) => \{\s*clearMultiplayerRoomBinding\(\);/);
  assert.match(ensureSource, /const proceed = pendingSeriesSwitch;/);
  // The cancellation path returns before any of that can run.
  assert.match(ensureSource, /closeSeriesSwitchGuard\(\);\s*return;/);
});
