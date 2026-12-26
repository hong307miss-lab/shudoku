const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

const ROOT = __dirname;
const readFile = (relative) => fs.readFileSync(path.join(ROOT, relative), "utf8");

const appSource = readFile("app.js");
const stylesSource = readFile("styles.css");
const vvipThemeCss = readFile("vvip/vvip-theme.css");
const loaderSource = readFile("vendor/discord-runtime-loader.js");
const vendorSdkSource = readFile("vendor/discord-embedded-app-sdk.mjs");
const playerPage = readFile("player-b.html");
const indexPage = readFile("index.html");
const lobbyPage = readFile("lobby-b.html");

function extractFunctionSource(functionName, source = appSource) {
  const signature = `function ${functionName}(`;
  const startIndex = source.indexOf(signature);

  if (startIndex < 0) {
    throw new Error(`Unable to find ${functionName}`);
  }

  // Walk past the parameter list first: default values such as `options = {}` contain braces,
  // so the body brace must be located after the matching closing parenthesis.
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

function extractCssRuleBody(source, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`${escaped}\\s*\\{([^}]*)\\}`).exec(source);
  return match ? match[1] : null;
}

function cssCustomPropertyNames(body) {
  return Array.from(new Set(Array.from(body.matchAll(/(--[a-z0-9-]+)\s*:/gi), (match) => match[1]))).sort();
}

function createFakeElement(tagName) {
  const element = {
    tagName: String(tagName).toUpperCase(),
    className: "",
    dataset: {},
    children: [],
    textContent: "",
    classList: {
      add(...names) {
        names.forEach((name) => {
          if (!element.className.split(" ").includes(name)) {
            element.className = `${element.className} ${name}`.trim();
          }
        });
      },
      remove(name) {
        element.className = element.className.split(" ").filter((entry) => entry !== name).join(" ");
      },
      toggle(name, force) {
        const has = element.className.split(" ").includes(name);
        const on = force === undefined ? !has : Boolean(force);

        if (on && !has) {
          element.className = `${element.className} ${name}`.trim();
        } else if (!on && has) {
          element.classList.remove(name);
        }

        return on;
      },
      contains(name) {
        return element.className.split(" ").includes(name);
      },
    },
    setAttribute() {},
    appendChild(child) {
      element.children.push(child);
      return child;
    },
  };

  return element;
}

/* ----------------------------------------------------------------- *
 * 1. Discord runtime detection — the only trusted signal is ready()
 * ----------------------------------------------------------------- */

test("Discord SDK is constructed with the client id as its first positional argument", () => {
  const initSource = extractFunctionSource("initRuntimeEnvironment");

  assert.match(initSource, /new DiscordSDKConstructor\(DISCORD_CLIENT_ID\)/);
  assert.doesNotMatch(initSource, /clientId:\s*DISCORD_CLIENT_ID/);
});

test("the runtime only becomes 'discord' after ready() resolves, and falls back to 'web' otherwise", () => {
  const initSource = extractFunctionSource("initRuntimeEnvironment");
  const readyIndex = initSource.indexOf("discordSdk.ready()");
  const discordIndex = initSource.indexOf('state.runtime.kind = "discord"');

  assert.ok(readyIndex >= 0, "ready() must be awaited");
  assert.ok(discordIndex > readyIndex, 'kind = "discord" must be set after ready() resolves');
  assert.match(initSource, /state\.runtime\.kind = "web"/);
});

test("runtime kind detection never keys off URL, user agent, or window size", () => {
  const initSource = extractFunctionSource("initRuntimeEnvironment");
  const isDiscordFrameSource = extractFunctionSource("isLikelyDiscordFrame");

  assert.doesNotMatch(initSource, /navigator\.userAgent/);
  assert.doesNotMatch(initSource, /innerWidth|innerHeight|outerWidth/);
  assert.doesNotMatch(isDiscordFrameSource, /navigator\.userAgent|innerWidth|innerHeight/);
  // A frame gate may only *permit loading*; it must never assign the runtime kind.
  assert.doesNotMatch(isDiscordFrameSource, /state\.runtime\.kind/);
});

test("the vendored loader starts the same-origin ESM import and never sets the runtime kind", () => {
  assert.match(loaderSource, /import\("\.\/discord-embedded-app-sdk\.mjs"\)/);
  assert.doesNotMatch(loaderSource, /["']https:\/\/cdn\.discordapp\.com/);
  assert.doesNotMatch(loaderSource, /data-runtime-kind|dataset\.runtimeKind|state\.runtime\.kind/);
  assert.match(loaderSource, /__DISCORD_SDK_PROMISE__/);
});

test("no page or app script still references the retired Discord CDN bundle", () => {
  // The loader keeps a prose note about the retired CDN, so match quoted URLs and script tags only.
  [appSource, playerPage, indexPage, lobbyPage].forEach((source) => {
    assert.doesNotMatch(source, /["']https:\/\/cdn\.discordapp\.com\/sdk\.js/);
  });

  [appSource, playerPage, indexPage, lobbyPage, loaderSource].forEach((source) => {
    assert.doesNotMatch(source, /src=["'][^"']*cdn\.discordapp\.com/);
  });
});

/* ----------------------------------------------------------------- *
 * 2. Discord three-column grid contract
 * ----------------------------------------------------------------- */

test("the wide Discord layout declares the three-column rail grid and no full-width panel row", () => {
  const discordShellBody = extractCssRuleBody(stylesSource, 'body[data-runtime-kind="discord"] .app-shell');

  assert.ok(discordShellBody, "the single-column Discord fallback shell must exist");
  assert.match(stylesSource, /grid-template-columns:\s*var\(--discord-side-left\)\s+max-content\s+var\(--discord-side-right\)/);

  const areas = /"topbar board keypad"\s*\n\s*"status board keypad"\s*\n\s*"controls board keypad"/.test(stylesSource);
  assert.ok(areas, "topbar/status/controls must share the left rail and keypad must own the right rail");

  // Every rail child must be pinned to a named grid area, never to a full-width span.
  ["topbar", "status", "controls", "board", "keypad"].forEach((area) => {
    assert.match(stylesSource, new RegExp(`grid-area:\\s*${area}\\s*;`));
  });

  // Host identity and available space are two separate questions. The three-column contract is
  // gated on width only, so a short Activity panel keeps the rails instead of collapsing into the
  // long vertical web page.
  assert.match(stylesSource, /@media \(min-width: 880px\) \{/);
  assert.doesNotMatch(stylesSource, /@media \(min-width: 880px\) and \(min-height: 560px\)/);

  // Short landscape is still three columns, just tightened: the rows become fractions so a crowded
  // rail scrolls inside the viewport rather than overflowing the page. The band has to reach the
  // 720px large preset, because the two content-sized rows above the controls rail already need
  // ~536px on their own — a 559px ceiling left the real 1226x560 Activity on the broken side of it.
  assert.match(stylesSource, /@media \(min-width: 880px\) and \(max-height: 719px\)/);
  assert.doesNotMatch(
    stylesSource,
    /@media \(min-width: 880px\) and \(max-height: 559px\)/,
    "a 559px ceiling puts a 560px Activity host outside the tightened layout",
  );

  // The only stacked, page-scrolling fallback is the narrow layout.
  assert.match(stylesSource, /@media \(max-width: 879px\) \{/);
  assert.doesNotMatch(stylesSource, /\(max-width: 879px\), \(max-height: 719px\)/);
});

test("the board owns the widest track and the rails stay bounded", () => {
  assert.match(stylesSource, /--discord-side-left:\s*clamp\(176px/);
  assert.match(stylesSource, /--discord-side-right:\s*clamp\(184px/);

  const boardWidth = extractCssRuleBody(stylesSource, 'body[data-runtime-kind="discord"]');
  assert.match(boardWidth, /--discord-board-width:/);
});

test("the left rail surfaces mode, difficulty, time, sync and players before the board", () => {
  const statusPanelHtml = /<section class="panel status-panel">[\s\S]*?<\/section>/.exec(playerPage);

  assert.ok(statusPanelHtml, "the VIP Room page needs its status panel");

  ["Mode", "Difficulty", "Time", "Sync", "Players"].forEach((label) => {
    assert.match(statusPanelHtml[0], new RegExp(`>${label}<`), `${label} must appear in the status panel`);
  });

  assert.match(statusPanelHtml[0], /id="status-mode"/);
  assert.match(statusPanelHtml[0], /id="start-game-button"/);
  // The room state (mode + room name) lives in the controls rail, not in a wide top strip.
  assert.match(playerPage, /id="room-summary-title"/);
});

test("renderControls keeps the mode chip in sync with the active game mode", () => {
  const renderSource = extractFunctionSource("renderControls");

  assert.match(renderSource, /statusMode\.textContent = gameModeLabels\[state\.gameMode\]/);
  assert.match(appSource, /const statusMode = document\.querySelector\("#status-mode"\);/);
  assert.match(appSource, /const gameModeLabels = \{[\s\S]*?versus:\s*"Versus Mode"/);
});

/* ----------------------------------------------------------------- *
 * 3. Theme Rooms as the single VIP / VVIP navigation entry
 * ----------------------------------------------------------------- */

test("all three pages expose Lobby and Theme Rooms as the two navigation entries", () => {
  [playerPage, indexPage, lobbyPage].forEach((page) => {
    assert.match(page, />Lobby \/ 大厅</);
    assert.match(page, />Theme Rooms \/ 主题房间</);
    assert.match(page, /href="\.\/player-b\.html\?view=vip&amp;rooms=vvip"/);
    // The redundant standalone VIP Room / VVIP Rooms chips are gone: VIP and VVIP themes live in
    // one picker now, so the nav names it once.
    assert.doesNotMatch(page, />VIP Room</);
    assert.doesNotMatch(page, /VVIP Rooms · 梦幻房间/);
  });
});

test("the VVIP entry is navigation, not a button buried in the VIP game status panel", () => {
  assert.doesNotMatch(playerPage, /id="open-theme-room-button"/);
  assert.doesNotMatch(appSource, /openThemeRoomModal|themeRoomModal|theme-room-modal/);
  assert.doesNotMatch(stylesSource, /\.theme-room-/);
});

test("the room lobby is a separate view that leaves the running game untouched", () => {
  const openSource = extractFunctionSource("openVvipRoomsView");
  const closeSource = extractFunctionSource("closeVvipRoomsView");

  assert.match(openSource, /renderVvipRoomCards\(\)/);
  assert.match(closeSource, /classList\.add\("hidden"\)/);

  [openSource, closeSource].forEach((source) => {
    assert.doesNotMatch(source, /newRound|resetSession|clearSession|sessionKey|room:create|socket/i);
  });

  // Deep link from the lobby nav, and the on-page entry intercepts so the socket survives.
  assert.match(appSource, /get\("rooms"\) === "vvip"/);
  assert.match(appSource, /link\.id === "open-vvip-rooms-button" && vvipRoomsView/);
  // Landing on the lobby from the nav must not bounce the player into the mode picker first.
  assert.match(appSource, /if \(isVvipRoomsDeepLink\(\)\)/);
});

test("the hidden lobby really leaves the page instead of covering the board", () => {
  // `.vvip-rooms-view` is declared after the generic `.hidden` rule with equal specificity, so it
  // needs its own hide rule or `display: flex` wins and the overlay swallows every click.
  assert.match(
    stylesSource,
    /\.vvip-rooms-view\.hidden\s*\{[^}]*display:\s*none/,
    "the lobby needs a .hidden-specific display:none rule",
  );
});

test("the room lobby cards carry preview, name, free badge, growth and an enter action", () => {
  const cardSource = extractFunctionSource("buildVvipRoomCardMarkup");

  ["vvip-room-card__preview", "vvip-room-card__title", "免费体验中", "vvip-room-card__growth", "vvip-room-card__enter", "data-room-enter"].forEach((token) => {
    assert.ok(cardSource.includes(token), `${token} must be part of the room card`);
  });

  assert.match(cardSource, /data-room-stage=/);
});

test("entering a dream room repaints the skin without touching the match state", () => {
  const clickSource = extractFunctionSource("handleThemeClick");
  const roomEnterBranch = clickSource.slice(0, clickSource.indexOf('closest("[data-theme]")'));

  assert.match(roomEnterBranch, /dataset\.roomEnter/);
  assert.match(roomEnterBranch, /applyVipTheme\(roomButton\.dataset\.roomEnter\)/);
  // Picking a room returns the player to the board rather than leaving the lobby stacked on top.
  assert.match(roomEnterBranch, /closeVvipRoomsView\(\)/);
  assert.doesNotMatch(roomEnterBranch, /resetSession|clearSession|newRound|room:create|disconnect/i);
  // The card must not start the round or re-create a room when a room is picked.
  assert.doesNotMatch(roomEnterBranch, /submitAuthoritativeCellChange|startGame/);
  // The cards live in the lobby grid, not in `#theme-controls`, so the delegated handler must be
  // bound to their own container too.
  assert.match(appSource, /vvipRoomGrid\?\.addEventListener\("click", handleThemeClick\)/);
});

/* ----------------------------------------------------------------- *
 * 4. VVIP skin variables — three palettes, one contract, no bleed
 * ----------------------------------------------------------------- */

test("all three dream rooms declare the same UI variable set so no earlier skin can linger", () => {
  const palettes = {
    moonlight: extractCssRuleBody(vvipThemeCss, 'body[data-vip-theme="vvip-moonlight"]'),
    observatory: extractCssRuleBody(vvipThemeCss, 'body[data-vip-theme="vvip-observatory"]'),
    sakura: extractCssRuleBody(vvipThemeCss, 'body[data-vip-theme="vvip-sakura"]'),
  };

  Object.entries(palettes).forEach(([name, body]) => {
    assert.ok(body, `${name} palette must exist`);
  });

  const requiredSurfaces = [
    "--panel-surface", // info panels
    "--board-frame", // board border
    "--cell-surface", // board cells
    "--button-surface", // digit buttons
    "--selected", // selection state
    "--modal-surface", // modals
    "--panel-backdrop", // glass panels
    "--heading-glow",
  ];

  const base = cssCustomPropertyNames(palettes.moonlight);

  requiredSurfaces.forEach((property) => {
    assert.ok(base.includes(property), `moonlight must define ${property}`);
  });

  assert.deepEqual(cssCustomPropertyNames(palettes.observatory), base, "observatory must mirror the moonlight variable contract");
  assert.deepEqual(cssCustomPropertyNames(palettes.sakura), base, "sakura must mirror the moonlight variable contract");
});

test("each dream room maps onto its briefed palette family", () => {
  const moonlight = extractCssRuleBody(vvipThemeCss, 'body[data-vip-theme="vvip-moonlight"]');
  const observatory = extractCssRuleBody(vvipThemeCss, 'body[data-vip-theme="vvip-observatory"]');
  const sakura = extractCssRuleBody(vvipThemeCss, 'body[data-vip-theme="vvip-sakura"]');

  // Ice blue / silver white vs deep purple with champagne gold vs sakura pink with cream.
  assert.match(moonlight, /--accent:\s*#3f8fc4/);
  assert.match(observatory, /--accent:\s*#d3b063/);
  assert.match(sakura, /--accent:\s*#c9a24a/);

  // Warm/dark bases keep the semi-transparent glass panels readable.
  assert.match(moonlight, /--bg:\s*#0a1a28/);
  assert.match(observatory, /--bg:\s*#150b2e/);
  assert.match(sakura, /--bg:\s*#2b1622/);
});

test("theme visuals stay behind the board and keep the board size untouched", () => {
  const decorBody = extractCssRuleBody(vvipThemeCss, ".vvip-decor");

  assert.match(decorBody, /pointer-events:\s*none/);
  assert.doesNotMatch(vvipThemeCss, /\.board\s*\{[^}]*width/);
  assert.match(stylesSource, /#vip-skin-root \{[\s\S]*?pointer-events: none;/);
});

/* ----------------------------------------------------------------- *
 * 5. Notes: only the digits the player actually marked
 * ----------------------------------------------------------------- */

const createCellContentFactory = new Function(
  "document",
  "state",
  "isAuthoritativeMultiplayerRoundActive",
  "getActiveRoundEffect",
  "hasCellDuel",
  "isVersusMode",
  `${extractFunctionSource("createCellContent")}; return createCellContent;`,
);

function renderNoteSlots(cell, options = {}) {
  const state = { selectedIndex: options.selectedIndex ?? -1, activeDigit: null };
  const createCellContent = createCellContentFactory(
    { createElement: createFakeElement },
    state,
    () => false,
    () => null,
    (target) => Boolean(target && target.duel),
    () => false,
  );
  const content = createCellContent(cell, options.index ?? 0, options.createOptions || {});
  const grid = content.children.find((child) => String(child.className).includes("notes-grid"));

  if (!grid) {
    return null;
  }

  return grid.children.map((slot) => ({ digit: slot.dataset.noteDigit, text: slot.textContent }));
}

function visibleDigits(slots) {
  return slots.filter((slot) => slot.text).map((slot) => slot.digit);
}

test("an untouched empty cell shows no candidate digits at all", () => {
  assert.equal(renderNoteSlots({ value: "", notes: {} }), null);
});

test("a focused empty cell reserves the nine slots but leaves every one blank", () => {
  const slots = renderNoteSlots({ value: "", notes: {} }, { selectedIndex: 0, index: 0 });

  assert.equal(slots.length, 9);
  assert.deepEqual(visibleDigits(slots), []);
  assert.deepEqual(slots.map((slot) => slot.digit), ["1", "2", "3", "4", "5", "6", "7", "8", "9"]);
});

test("one marked candidate shows exactly one digit", () => {
  const slots = renderNoteSlots({ value: "", notes: { 2: "A" } }, { selectedIndex: 0, index: 0 });

  assert.equal(slots.length, 9);
  assert.deepEqual(visibleDigits(slots), ["2"]);
});

test("three marked candidates show exactly those three digits", () => {
  const slots = renderNoteSlots({ value: "", notes: { 2: "A", 6: "A", 9: "B" } }, { selectedIndex: 0, index: 0 });

  assert.deepEqual(visibleDigits(slots), ["2", "6", "9"]);
});

test("nine marked candidates stay fully visible", () => {
  const notes = {};
  for (let digit = 1; digit <= 9; digit += 1) {
    notes[digit] = "A";
  }

  const slots = renderNoteSlots({ value: "", notes }, { selectedIndex: 0, index: 0 });

  assert.deepEqual(visibleDigits(slots), ["1", "2", "3", "4", "5", "6", "7", "8", "9"]);
});

test("unmarked candidates hide again as soon as the mark is removed", () => {
  const slots = renderNoteSlots({ value: "", notes: { 2: "A", 9: "A" } }, { selectedIndex: 0, index: 0 });

  assert.deepEqual(visibleDigits(slots), ["2", "9"]);
  assert.ok(!visibleDigits(slots).includes("6"));
});

test("the note renderer only prints marked digits, never a faint placeholder", () => {
  const createSource = extractFunctionSource("createCellContent");

  assert.match(createSource, /note\.textContent = owner \? key : ""/);
  assert.doesNotMatch(createSource, /note\.textContent = key\b/);
  assert.match(createSource, /note\.classList\.toggle\("filled", Boolean\(owner\)\)/);
  // No CSS pseudo-element may paint a digit the player has not chosen.
  assert.doesNotMatch(stylesSource, /\.note-slot[^{]*::(?:before|after)/);
});

const toggleCellNoteFactory = new Function(
  "state",
  "syncSharedStateFromStorage",
  "isAuthoritativeMultiplayerRoundActive",
  "getCurrentSession",
  "isVersusMode",
  "hasCellDuel",
  "snapshotSoloCell",
  "recordSoloUndoEntry",
  "saveState",
  "renderBoard",
  `${extractFunctionSource("toggleCellNote")}; return toggleCellNote;`,
);

function createNoteToggleHarness(cell) {
  const state = { operator: "A", feedback: "", difficulty: "easy", puzzleIndexes: {} };
  const session = { cells: [cell] };
  const undoEntries = [];
  const renders = [];

  const toggle = toggleCellNoteFactory(
    state,
    () => {},
    () => false,
    () => session,
    () => false,
    (target) => Boolean(target && target.duel),
    (target) => ({ value: target.value, notes: { ...target.notes } }),
    (entry) => undoEntries.push(entry),
    () => {},
    () => renders.push(1),
  );

  return { toggle, cell, undoEntries, renders };
}

test("toggling notes accumulates the player's own picks and removes them on a second tap", () => {
  const harness = createNoteToggleHarness({ value: "", given: false, owner: null, notes: {}, duel: null });

  harness.toggle(0, "2");
  assert.deepEqual(Object.keys(harness.cell.notes), ["2"]);

  harness.toggle(0, "6");
  assert.deepEqual(Object.keys(harness.cell.notes), ["2", "6"]);

  harness.toggle(0, "9");
  assert.deepEqual(Object.keys(harness.cell.notes), ["2", "6", "9"]);

  harness.toggle(0, "6");
  assert.deepEqual(Object.keys(harness.cell.notes), ["2", "9"]);

  // Each toggle is undoable and repaints the board.
  assert.equal(harness.undoEntries.length, 4);
  assert.equal(harness.renders.length, 4);
});

test("notes cannot be written onto given or already solved cells", () => {
  const givenHarness = createNoteToggleHarness({ value: "", given: true, owner: null, notes: {}, duel: null });
  givenHarness.toggle(0, "4");
  assert.deepEqual(givenHarness.cell.notes, {});

  const solvedHarness = createNoteToggleHarness({ value: "7", given: false, owner: "A", notes: {}, duel: null });
  solvedHarness.toggle(0, "4");
  assert.deepEqual(solvedHarness.cell.notes, {});
});

/* ----------------------------------------------------------------- *
 * 6. Serving the module SDK with a JavaScript MIME type
 * ----------------------------------------------------------------- */

test("server.js serves .mjs as JavaScript and bypasses caches", () => {
  const serverSource = readFile("server.js");

  assert.match(serverSource, /"\.mjs":\s*"text\/javascript; charset=utf-8"/);
  assert.match(serverSource, /const shouldBypassCache = [^;]*ext === "\.mjs"/);
});

test("the vendored SDK module is served with a JavaScript content type", async (t) => {
  const port = 3300 + Math.floor(Math.random() * 300);
  const child = spawn(process.execPath, ["server.js"], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), HOST: "127.0.0.1" },
    stdio: "ignore",
  });

  t.after(() => {
    child.kill("SIGTERM");
  });

  let ready = false;

  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/health`);

      if (response.ok) {
        ready = true;
        break;
      }
    } catch {
      // server still booting
    }

    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  assert.ok(ready, "the local server must come up");

  const moduleResponse = await fetch(`http://127.0.0.1:${port}/vendor/discord-embedded-app-sdk.mjs`);
  const contentType = moduleResponse.headers.get("content-type") || "";

  assert.equal(moduleResponse.status, 200);
  assert.match(contentType, /javascript/);
  assert.equal(moduleResponse.headers.get("cache-control"), "no-store");

  const loaderResponse = await fetch(`http://127.0.0.1:${port}/vendor/discord-runtime-loader.js`);
  assert.match(loaderResponse.headers.get("content-type") || "", /javascript/);
});

/* ----------------------------------------------------------------- *
 * 7. Ranked Solo readability — the name dialog and the ranked cards
 * ----------------------------------------------------------------- */

const RANKED_CARD_SELECTORS = [
  ".ranked-summary-card strong",
  ".ranked-live-stat strong",
  ".ranked-leaderboard-item-name",
];

function extractRuleBodyContaining(source, fragment) {
  const index = source.indexOf(fragment);

  if (index < 0) {
    return null;
  }

  const open = source.indexOf("{", index);
  const close = source.indexOf("}", open);
  return open < 0 || close < 0 ? null : source.slice(open + 1, close);
}

function cssValue(body, property) {
  const match = new RegExp(`(?:^|[;{\\s])${property}\\s*:\\s*([^;]+);`).exec(body);
  return match ? match[1].trim() : null;
}

function hexToRgb(hex) {
  const value = String(hex).replace("#", "").trim();
  const full = value.length === 3 ? value.split("").map((channel) => channel + channel).join("") : value;
  return [0, 2, 4].map((offset) => Number.parseInt(full.slice(offset, offset + 2), 16));
}

/** A translucent white surface is at its lightest over white and at its darkest over black. */
function translucentWhiteOver(alpha, background) {
  return [0, 1, 2].map((channel) => 255 * alpha + background[channel] * (1 - alpha));
}

function relativeLuminance(rgb) {
  const [red, green, blue] = rgb.map((channel) => {
    const normalized = channel / 255;
    return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrastRatio(foreground, background) {
  const [lighter, darker] = [relativeLuminance(foreground), relativeLuminance(background)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

test("the name field is inked from its own light surface instead of from the room", () => {
  const fieldRule = extractCssRuleBody(stylesSource, ".room-form-field input");

  assert.match(fieldRule, /color:\s*var\(--field-text\)/);
  // The touch height and the light fill that made the field usable stay untouched.
  assert.match(fieldRule, /min-height:\s*44px/);
  assert.match(fieldRule, /background:\s*rgba\(255,\s*255,\s*255,\s*0\.94\)/);

  assert.match(extractCssRuleBody(stylesSource, ".room-form-field input::placeholder"), /color:\s*var\(--field-placeholder\)/);
  assert.match(extractCssRuleBody(stylesSource, ".room-form-field input::selection"), /color:\s*#ffffff/);
  assert.match(extractCssRuleBody(stylesSource, ".room-form-field input:focus"), /outline:\s*2px solid var\(--field-focus-ring/);
});

test("the dark room keeps its own light text while only the field and card ink goes dark", () => {
  const observatory = extractCssRuleBody(vvipThemeCss, 'body[data-vip-theme="vvip-observatory"]');

  // The room's own copy stays light on the dark glass; that is what must not be flipped.
  assert.match(observatory, /--text:\s*#f3f0ff/);
  assert.match(observatory, /--muted:\s*#c4bcec/);

  // The light surfaces get their own, darker ink.
  const fieldText = hexToRgb(cssValue(observatory, "--field-text"));
  const cardText = hexToRgb(cssValue(observatory, "--card-text"));

  assert.ok(relativeLuminance(fieldText) < 0.1, "--field-text must be a dark ink");
  assert.ok(relativeLuminance(cardText) < 0.1, "--card-text must be a dark ink");
  assert.notEqual(cssValue(observatory, "--field-text"), "#f3f0ff");
});

test("every ranked card text node is inked from the card and none from the room", () => {
  // From the white room summary card down to the ranked panel: every surface in this stretch is
  // the same translucent white, in both the web host and the Discord host.
  // Anchored on the leading newline: the same selector also appears inside the Discord host
  // override block, and only the standalone rule starts a line.
  const rankedRegion = stylesSource.slice(stylesSource.indexOf("\n.room-summary-card {"), stylesSource.indexOf("\n.room-hub-card {"));

  assert.ok(rankedRegion.length > 0, "the ranked panel region must be locatable");
  // The cards are white at 0.82 alpha, so a room-flavoured ink would vanish in the dark room.
  assert.doesNotMatch(rankedRegion, /color:\s*var\(--muted\)/);
  assert.doesNotMatch(rankedRegion, /color:\s*var\(--text\)/);
  assert.match(rankedRegion, /color:\s*var\(--card-text\)/);
  assert.match(rankedRegion, /color:\s*var\(--card-muted\)/);

  RANKED_CARD_SELECTORS.forEach((selector) => {
    const rule = extractRuleBodyContaining(rankedRegion, selector);
    assert.match(rule || "", /color:\s*var\(--card-text\)/, `${selector} must be inked from the card`);
  });

  // The Discord host re-inks the cards at a higher specificity, so it has to agree.
  const discordCardRule = extractRuleBodyContaining(stylesSource, 'body[data-runtime-kind="discord"] .ranked-summary-card strong');
  const discordMutedRule = extractRuleBodyContaining(stylesSource, 'body[data-runtime-kind="discord"] .ranked-live-stat-label');

  assert.match(discordCardRule || "", /color:\s*var\(--card-text\)/);
  assert.match(discordMutedRule || "", /color:\s*var\(--card-muted\)/);
});

test("the observatory Name button is inked for the light card and keeps its press and focus states", () => {
  const buttonBase = extractCssRuleBody(vvipThemeCss, 'body[data-vvip-theme="vvip-observatory"] .ranked-summary-card .chip-button');
  const pressed = extractCssRuleBody(vvipThemeCss, 'body[data-vvip-theme="vvip-observatory"] .ranked-summary-card .chip-button:active');
  const focus = extractCssRuleBody(vvipThemeCss, 'body[data-vvip-theme="vvip-observatory"] .ranked-summary-card .chip-button:focus-visible');

  assert.match(buttonBase, /color:\s*var\(--card-text\)/);
  // The override outranks `.chip-button:active`, so the pressed state has to be restated here or
  // the button would give no feedback at all.
  assert.ok(pressed, "the pressed state must be restated on the more specific rule");
  assert.match(pressed, /color:\s*#f3f0ff/);
  assert.match(pressed, /background:\s*#3a2a63/);
  assert.match(focus, /outline:\s*2px solid/);
});

test("the dream room ink clears WCAG AA on the lightest and darkest card and field surfaces", () => {
  const palettes = ["vvip-moonlight", "vvip-observatory", "vvip-sakura"];

  palettes.forEach((themeId) => {
    const palette = extractCssRuleBody(vvipThemeCss, `body[data-vip-theme="${themeId}"]`);
    const roomBackground = hexToRgb(cssValue(palette, "--bg"));

    // White at 0.82 alpha: brightest over white, dimmest over black.
    const cardSurfaces = [
      hexToRgb("#ffffff"),
      translucentWhiteOver(0.82, roomBackground),
      translucentWhiteOver(0.82, [0, 0, 0]),
    ];
    const fieldSurfaces = [hexToRgb("#ffffff"), translucentWhiteOver(0.94, [0, 0, 0])];

    const cardInks = [cssValue(palette, "--card-text"), cssValue(palette, "--card-muted")];
    const fieldInks = [cssValue(palette, "--field-text"), cssValue(palette, "--field-placeholder")];

    cardSurfaces.forEach((surface) => {
      cardInks.forEach((ink) => {
        const ratio = contrastRatio(hexToRgb(ink), surface);
        assert.ok(ratio >= 4.5, `${themeId} ${ink} on a ranked card is ${ratio.toFixed(2)}:1, below AA 4.5:1`);
      });
    });

    fieldSurfaces.forEach((surface) => {
      fieldInks.forEach((ink) => {
        const ratio = contrastRatio(hexToRgb(ink), surface);
        assert.ok(ratio >= 4.5, `${themeId} ${ink} in the name field is ${ratio.toFixed(2)}:1, below AA 4.5:1`);
      });
    });
  });
});

test("the Enter Your Name dialog keeps one deliberate gap between the field and its buttons", () => {
  const actionsRule = extractCssRuleBody(stylesSource, ".ranked-profile-card .room-hub-inline-actions");
  const marginTop = actionsRule ? /margin-top:\s*(\d+)px/.exec(actionsRule) : null;

  assert.ok(actionsRule, "the ranked profile action row needs its own spacing rule");
  assert.ok(marginTop, "the gap must come from a single explicit margin");
  assert.ok(Number(marginTop[1]) >= 16 && Number(marginTop[1]) <= 20, `the gap must sit in the 16-20px band, got ${marginTop[1]}px`);

  // The form only supplies the label -> input gap, so no second margin is stacked into the space.
  const formField = extractCssRuleBody(stylesSource, ".room-form-field");
  assert.match(formField, /gap:\s*6px/);
  assert.doesNotMatch(formField, /margin/);

  // Touch sizes and the narrow-window fallback are untouched.
  assert.match(extractCssRuleBody(stylesSource, ".room-form-field input"), /min-height:\s*44px/);
  assert.match(extractCssRuleBody(stylesSource, "\n.room-hub-inline-actions"), /flex-wrap:\s*wrap/);
});

/* ----------------------------------------------------------------- *
 * 8. The hidden, read-only diagnostics entry
 * ----------------------------------------------------------------- */

test("the diagnostics panel needs either the query flag or the developer chord", () => {
  assert.match(appSource, /function isRuntimeDebugActive\(\)/);
  assert.match(appSource, /function toggleRuntimeDiagnostics\(\)/);
  assert.match(extractFunctionSource("isRuntimeDebugActive"), /isRuntimeDebugEnabled\(\)\s*\|\|\s*runtimeDebugShortcutActive/);
  assert.match(extractFunctionSource("setupRuntimeDiagnostics"), /!isRuntimeDebugActive\(\)/);
  assert.match(extractFunctionSource("toggleRuntimeDiagnostics"), /setupRuntimeDiagnostics\(\)/);

  // Rendered by the query flag on load and by the chord on demand - nowhere else.
  assert.match(appSource, /if \(!guardVipEntry\(\)\) \{\s*setupRuntimeDiagnostics\(\);/);
});

test("the developer chord is an explicit three-key combination with no on-screen affordance", () => {
  assert.match(appSource, /const isShortcutChord = \(event\.ctrlKey \|\| event\.metaKey\) && event\.shiftKey && !event\.altKey/);
  assert.match(appSource, /event\.key\.toLowerCase\(\) !== "d"/);
  assert.match(appSource, /event\.preventDefault\(\);\s*toggleRuntimeDiagnostics\(\);/);

  // No player-facing page advertises the panel or its chord.
  [indexPage, lobbyPage, playerPage].forEach((page) => {
    assert.doesNotMatch(page, /runtime-debug|runtime-diagnostics|Shift \+ D/i);
  });
});

test("the diagnostics entry is read-only, reports the required fields and never fabricates a host", () => {
  const diagnosticsSource = extractFunctionSource("collectRuntimeDiagnostics");
  const panelSource = extractFunctionSource("setupRuntimeDiagnostics");
  const toggleSource = extractFunctionSource("toggleRuntimeDiagnostics");

  [diagnosticsSource, panelSource, toggleSource].forEach((source) => {
    // The panel must report the runtime, never write it: forcing `runtime.kind` would fake the
    // exact condition the panel exists to measure.
    assert.doesNotMatch(source, /runtime\.kind\s*=\s*[^=]/);
    assert.doesNotMatch(source, /syncRuntimeSurface\(/);
    assert.doesNotMatch(source, /dataset\.runtimeKind\s*=/);
    assert.doesNotMatch(source, /applyDiscordRuntimeDetails\(/);
  });

  // `runtime.kind` is read straight off the state the rest of the app uses.
  assert.match(diagnosticsSource, /\["runtime\.kind", state\.runtime\.kind\]/);

  // Every field the release checklist needs the panel to show, including the socket's own transport
  // and connection status as two separate rows.
  ["runtime.kind", "ready() handshake", "viewport", "grid column count", "active theme", "build css / js", "activity session", "activity instance", "auth status", "pending room intent", "room flow stage", "room socket", "room socket transport", "room error"].forEach((label) => {
    assert.match(diagnosticsSource, new RegExp(`\\["${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}",`), `the panel must report ${label}`);
  });

  // No tokens, secrets, OAuth codes, room passwords or profile data.
  assert.doesNotMatch(diagnosticsSource, /token|secret|authorization|password|oauth|\bcode\b/i);
  assert.doesNotMatch(diagnosticsSource, /global_name|avatar|discriminator|email/i);
});

test("the diagnostics panel separates every launch stage and never leaks a host value", () => {
  const diagnosticsSource = extractFunctionSource("collectRuntimeDiagnostics");

  // The web layout alone cannot tell "the SDK module never loaded" from "the constructor threw" from
  // "the handshake never came back", so each stage is reported on its own row.
  [
    "page url origin",
    "full-page navigation",
    "SDK module load",
    "SDK library",
    "SDK constructor",
    "host signal: hostname",
    "host signal: query params",
    "host signal: referrer",
    "host signal: sdk loader",
  ].forEach((label) => {
    assert.match(diagnosticsSource, new RegExp(`\\["${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}",`), `the panel must report ${label}`);
  });

  // Host signals are reduced to present / absent: neither the hostname nor a query parameter value
  // may reach the panel, and the page URL is reduced to its pathname and origin.
  assert.doesNotMatch(diagnosticsSource, /signals\.hostname/);
  assert.doesNotMatch(diagnosticsSource, /location\.search/);
  assert.doesNotMatch(diagnosticsSource, /location\.href/);
  assert.doesNotMatch(diagnosticsSource, /location\.hash/);

  // Every launch stage is read off the state the bootstrap path writes, never recomputed here.
  ["sdkModule", "sdkLibrary", "sdkConstructor", "readyState", "pageLoads"].forEach((field) => {
    assert.match(diagnosticsSource, new RegExp(`state\\.runtime\\.${field}`), `the panel must read state.runtime.${field}`);
  });

  // The panel must never assert the Activity proxy: it reports the origin and nothing more.
  assert.match(extractFunctionSource("initRuntimeEnvironment"), /state\.runtime\.sdkConstructor = "ok"/);
  assert.match(extractFunctionSource("initRuntimeEnvironment"), /state\.runtime\.readyState = "pending"/);
});

test("a rapid tap burst opens the diagnostics panel, and only outside interactive controls", () => {
  assert.match(appSource, /const DIAGNOSTICS_TAP_COUNT = \d+/);
  assert.match(appSource, /const DIAGNOSTICS_TAP_WINDOW_MS = \d+/);
  assert.match(appSource, /target\.closest\(DIAGNOSTICS_TAP_IGNORE\)/);
  assert.match(appSource, /diagnosticsTapCount < DIAGNOSTICS_TAP_COUNT/);
  assert.match(appSource, /diagnosticsTapCount = 0;\s*toggleRuntimeDiagnostics\(\);/);

  // The board cells, the keypad and every control are buttons, so play can never trip the burst.
  const ignoreList = /const DIAGNOSTICS_TAP_IGNORE = "([^"]+)"/.exec(appSource);
  assert.ok(ignoreList, "DIAGNOSTICS_TAP_IGNORE must stay declared");
  ["button", "input", "textarea"].forEach((selector) => {
    assert.ok(ignoreList[1].includes(selector), `the burst must ignore ${selector} clicks`);
  });
  assert.ok(ignoreList[1].includes("a,"), "the burst must ignore link clicks");

  // The burst is an in-memory gesture, not a persisted flag.
  const burstStart = appSource.indexOf("window.addEventListener(\"click\"");
  const burstSource = appSource.slice(burstStart, appSource.indexOf("window.addEventListener(\"keydown\"", burstStart));
  assert.doesNotMatch(burstSource, /localStorage|sessionStorage/);
});

test("the Activity page-load counter survives an in-app jump without touching localStorage", () => {
  const source = extractFunctionSource("recordActivityPageLoad");

  assert.match(source, /readSessionValue\(ACTIVITY_PAGE_LOAD_STORAGE_KEY\)/);
  assert.match(source, /writeSessionValue\(ACTIVITY_PAGE_LOAD_STORAGE_KEY/);
  assert.match(source, /state\.runtime\.pageLoads/);
  assert.doesNotMatch(source, /localStorage/);
  assert.doesNotMatch(source, /\.clear\(\)/);

  // Stamped once per document, and observational only: the runtime decision never reads it.
  assert.match(appSource, /recordActivityPageLoad\(\);/);
  assert.doesNotMatch(extractFunctionSource("isLikelyDiscordFrame"), /pageLoads/);
  assert.doesNotMatch(extractFunctionSource("initRuntimeEnvironment"), /pageLoads/);
  assert.match(appSource, /pageLoads: 0,/);
});

/* ----------------------------------------------------------------- *
 * 9. Keeping the Activity layout across pages, and starting a new
 *    Activity session from the initial lobby
 * ----------------------------------------------------------------- */

test("the in-app nav links carry the Discord frame query so the next page can still handshake", () => {
  const linkSyncSource = extractFunctionSource("syncPageLinksWithRoom");
  const carrySource = extractFunctionSource("carryDiscordHostParams");

  // The nav chips are the only full-page jump between Lobby / Theme Rooms, and the href they
  // publish has to keep `frame_id` — the vendored SDK reads it back out of location.search and
  // throws without it, which is what used to drop every later page onto the web layout.
  assert.match(linkSyncSource, /carryDiscordHostParams\(targetUrl\)/);

  // Only parameters already on the current page are copied, and only from inside a Discord frame.
  assert.match(carrySource, /isLikelyDiscordFrame\(\)/);
  assert.match(carrySource, /new URLSearchParams\(window\.location\.search\)/);
  assert.ok(
    carrySource.indexOf("isLikelyDiscordFrame()") < carrySource.indexOf("URLSearchParams"),
    "the Discord check must gate the copy, not follow it",
  );
  assert.doesNotMatch(carrySource, /localStorage|sessionStorage/);
  assert.doesNotMatch(carrySource, /userAgent|innerWidth|innerHeight/);

  // The carried list has to cover every parameter the vendored SDK throws on. It is not just
  // `frame_id` / `instance_id`: `platform` is mandatory too, and a real Discord iframe carries all
  // three, so a jump that dropped `platform` would fail the SDK exactly like a dropped `frame_id`.
  const hostParams = /const DISCORD_HOST_QUERY_PARAMS = \[([^\]]*)\]/.exec(appSource);
  assert.ok(hostParams, "DISCORD_HOST_QUERY_PARAMS must still be declared");
  const requiredParams = Array.from(
    vendorSdkSource.matchAll(/"([a-z_]+) query param is not defined"/g),
    (match) => match[1],
  );
  assert.deepEqual(
    [...requiredParams].sort(),
    ["frame_id", "instance_id", "platform"],
    "the vendored SDK's mandatory frame parameters changed; the carry list must be revisited",
  );
  requiredParams.forEach((name) => {
    assert.ok(
      hostParams[1].includes(`"${name}"`),
      `DISCORD_HOST_QUERY_PARAMS must carry every mandatory SDK parameter (missing ${name})`,
    );
  });
  // `channel_id` is optional to the SDK but becomes the channel name in the status rail, so it has
  // to survive an in-app jump as well.
  assert.ok(hostParams[1].includes('"channel_id"'), "DISCORD_HOST_QUERY_PARAMS must carry channel_id");

  // The first Lobby of a session only shows the mode picker, so `bootstrap()` — and with it the
  // room-aware rewrite above — never runs there. The chips still have to be stamped at boot, and
  // they inherit the same gate because the stamping goes through `carryDiscordHostParams`.
  const bootStampSource = extractFunctionSource("applyDiscordHostParamsToNavLinks");
  assert.match(bootStampSource, /carryDiscordHostParams\(/);
  assert.doesNotMatch(bootStampSource, /localStorage|sessionStorage|isLikelyDiscordFrame/);
  assert.doesNotMatch(bootStampSource, /state\.runtime\.kind/);
});

test("no page hard-codes a Discord frame id, so the host context can only come from the live frame", () => {
  [indexPage, lobbyPage, playerPage].forEach((page) => {
    assert.doesNotMatch(page, /frame_id=|instance_id=/);
  });
});

test("a new Discord Activity session drops the finished solo board and nothing else", () => {
  const discardSource = extractFunctionSource("discardCompletedSoloBoards");
  const beginSource = extractFunctionSource("beginDiscordActivitySession");

  assert.match(discardSource, /\[SOLO_STORAGE_KEY, SOLO_RANKED_STORAGE_KEY\]/);
  assert.match(discardSource, /hasWon !== true/);

  // A round that is still being played keeps its resume, and so does every other stored key: the
  // ranked name, the theme rights, the auth session and the multiplayer room payloads.
  assert.doesNotMatch(discardSource, /isPaused|hasProgress/);
  ["VIP_THEME_STORAGE_KEY", "RANKED_PLAYER_NAME_STORAGE_KEY", "DISCORD_AUTH_STORAGE_KEY", "STORAGE_KEY:"].forEach((key) => {
    assert.ok(!discardSource.includes(key), `discardCompletedSoloBoards must not touch ${key}`);
  });

  // No lifecycle shortcut: a page jump or a hidden window must never clear a board.
  assert.doesNotMatch(discardSource, /beforeunload|visibilitychange|pagehide|\.clear\(\)/);
  assert.doesNotMatch(beginSource, /beforeunload|visibilitychange|pagehide|\.clear\(\)/);

  // The marker lives in sessionStorage, which survives every in-app jump and dies with the Activity.
  assert.match(extractFunctionSource("readActivitySessionMarker"), /readSessionValue\(ACTIVITY_SESSION_STORAGE_KEY\)/);
  assert.match(beginSource, /writeSessionValue\(ACTIVITY_SESSION_STORAGE_KEY, "1"\)/);
  assert.match(beginSource, /discardCompletedSoloBoards\(\)/);
  assert.doesNotMatch(appSource, /localStorage\.setItem\(ACTIVITY_SESSION_STORAGE_KEY/);
});

test("no script wipes a whole storage area", () => {
  assert.doesNotMatch(appSource, /localStorage\.clear\(|sessionStorage\.clear\(/);
});

test("the Activity session is opened after ready() and before the launch decision runs", () => {
  const initSource = extractFunctionSource("initRuntimeEnvironment");
  const readyIndex = initSource.indexOf("discordSdk.ready()");
  const kindIndex = initSource.indexOf('state.runtime.kind = "discord"');
  const sessionIndex = initSource.indexOf("beginDiscordActivitySession()");
  // `startApp()` also runs on the web-fallback branch early in the function; the launch decision
  // that matters here is the shared tail call, so anchor on the last occurrence.
  const startAppIndex = initSource.lastIndexOf("startApp()");

  assert.ok(readyIndex >= 0, "ready() must still be awaited");
  assert.ok(kindIndex > readyIndex, "the runtime must still claim Discord only after ready()");
  assert.ok(sessionIndex > kindIndex, "the session marker may only be written from a resolved handshake");
  assert.ok(startAppIndex > sessionIndex, "the finished board must be dropped before the launch decision");
});

test("a new Activity session opens on the lobby even when the stored round is unfinished", () => {
  const startAppSource = extractFunctionSource("startApp");
  const gateIndex = startAppSource.indexOf('state.runtime.activitySession === "new"');
  // The resume of the stored mode is the one shared branch now, so anchor on the block it guards.
  const resumeIndex = startAppSource.indexOf("if (resumableMode) {");

  // "Not reopened" is not "not kept": the unfinished round is silenced for the launch, not deleted —
  // the only code that removes a stored board is `discardCompletedSoloBoards()`, and it removes
  // finished ones only. This branch must therefore never reach for a storage API.
  assert.ok(gateIndex >= 0, "startApp must consult the Activity session marker before resuming");
  assert.ok(resumeIndex > gateIndex, "the Activity session must be checked before the round is resumed");
  assert.doesNotMatch(startAppSource, /hasWon|removeItem|\.clear\(\)/);
});

test("the stored mode is resumed on launch, and only three launches are not continuations", () => {
  const startAppSource = extractFunctionSource("startApp");

  // Rule 3.2 / 3.6: the mode the player picked survives a refresh and the trip through the Theme
  // Rooms. Three launches deliberately do not resume it, and each is an explicit gate rather than a
  // side effect of whether some single-player round happened to hold progress.
  assert.match(startAppSource, /state\.runtime\.activitySession === "new"/);
  assert.match(startAppSource, /isVvipRoomsDeepLink\(\)/);
  assert.match(startAppSource, /readRoomActionIntent\(\)/);

  const resumeIndex = startAppSource.indexOf("if (resumableMode) {");
  assert.ok(resumeIndex >= 0, "the resume branch must exist");

  // A resumed co-op / versus launch re-enters the room the same way picking the mode does.
  assert.ok(
    startAppSource.indexOf("ensureCoopRoomSelection()") > resumeIndex,
    "a resumed multiplayer launch must re-enter the room",
  );

  // The picker is the fallback and nothing else: a resumable mode can never fall through to it.
  assert.ok(
    startAppSource.indexOf("shouldPromptModeSelectionOnLaunch()") > resumeIndex,
    "the mode picker must be reached only after the resume branch declines",
  );
});

test("the Activity session split is decided by the host instance id, not by sessionStorage alone", () => {
  const beginSource = extractFunctionSource("beginDiscordActivitySession");

  // The host id (`instance_id`, exposed as `sdk.instanceId`) is the primary signal: Discord reissues
  // it on a fresh launch and preserves it across a reload of the running Activity, which is exactly
  // the difference the stored Coop / Versus mode used to blur.
  assert.match(beginSource, /ACTIVITY_INSTANCE_STORAGE_KEY/);
  assert.match(beginSource, /storedInstanceId !== instanceId/);
  // sessionStorage stays the fallback, and only for a host that supplies no id at all.
  assert.match(beginSource, /instanceId \? storedInstanceId !== instanceId : !hasMarker/);
  // A missing id is reported, never guessed at — the panel names the limitation instead.
  assert.match(beginSource, /"\(host did not supply\)"/);

  // Still non-destructive: the split changes what is resumed, never what is stored.
  assert.doesNotMatch(beginSource, /removeItem|\.clear\(\)/);
});

test("an OAuth code/error return is a continuation of an authorization, not a fresh Activity", () => {
  const returnSource = extractFunctionSource("hasDiscordAuthorizationReturnInLocation");

  ["code", "error", "error_description"].forEach((param) => {
    assert.match(returnSource, new RegExp(`params\\.get\\("${param}"\\)`));
  });

  const beginSource = extractFunctionSource("beginDiscordActivitySession");

  // A launch that looks new is demoted to a continuation only while a pending request (or a
  // recorded denial) proves the document load is the tail of an authorization already started — so a
  // reissued instance id can never strand the request the round-trip was carrying.
  assert.match(beginSource, /hasDiscordAuthorizationReturnInLocation\(\)/);
  assert.match(beginSource, /readRoomActionIntent\(\) \|\| hasDiscordAuthorizationDenialInLocation\(\)/);
});

test("a chosen mode becomes active through one entry, not by rewriting the fields per call site", () => {
  const activateSource = extractFunctionSource("activateGameMode");

  assert.match(activateSource, /state\.gameMode = mode;/);
  assert.match(activateSource, /writeStoredGameMode\(mode\);/);
  assert.match(activateSource, /closeModeSelectModal\(\);/);
  assert.match(activateSource, /bootstrapOnce\(\);/);

  // The launch paths and the post-authorization replay both go through it. The only direct
  // assignment left in `startApp()` is the deliberate `null` of "no mode chosen yet"; the direct
  // write in `applyGameModeSelection()` stays because it has to set `state.gameMode` before its own
  // mode-change cleanup runs.
  const startAppSource = extractFunctionSource("startApp");
  assert.equal((startAppSource.match(/state\.gameMode = /g) || []).length, 1);
  assert.match(startAppSource, /state\.gameMode = null;/);
  assert.match(extractFunctionSource("resumePendingRoomActionIfAny"), /activateGameMode\(/);
});

test("the single Exit steps out of the current context and never switches the player to Solo", () => {
  const exitSource = extractFunctionSource("handleExitToModeSelectClick");

  // Exit must not activate any mode on its own: a Co-op room with one player in it is still a room.
  assert.doesNotMatch(exitSource, /activateGameMode\(/);
  assert.doesNotMatch(exitSource, /roomRoster\.length < 2/);
  assert.doesNotMatch(exitSource, /startSinglePlayerRound\(/);

  // The Theme Rooms overlay is closed first and on its own: it is a look, not a seat.
  const vvipIndex = exitSource.indexOf("isVvipRoomsViewOpen()");
  const leaveIndex = exitSource.indexOf("leaveCurrentRoom()");
  assert.ok(vvipIndex >= 0, "Exit must close the Theme Rooms overlay when it is showing");
  assert.ok(leaveIndex > vvipIndex, "the overlay is closed before anything touches the room server");
  assert.match(exitSource, /closeVvipRoomsView\(\);/);

  // A released seat lands on the mode's own room picker, not on the four-mode picker.
  assert.match(exitSource, /await leaveCurrentRoom\(\);/);
  assert.ok(
    exitSource.indexOf("clearMultiplayerRoomBinding()") > leaveIndex,
    "the local binding is dropped only after the server confirmed the release",
  );
  assert.ok(
    exitSource.indexOf("showRoomSelectionLobby()") > exitSource.indexOf("clearMultiplayerRoomBinding()"),
    "a multiplayer Exit returns to that mode's room picker",
  );
  // That picker must not start anything: auto-joining here would drag the player back into the seat
  // they just released. Only a fresh Create / Quick Match / Join by Code may open a room again.
  assert.doesNotMatch(
    exitSource,
    /ensureCoopRoomSelection\(\)/,
    "Exit must show the room lobby instead of auto-joining the shared room",
  );
  assert.doesNotMatch(
    exitSource,
    /room:auto_join|joinDiscordAutoRoom\(\)/,
    "Exit never auto-joins"
  );

  // A failed release must not be swallowed into a fake success.
  assert.match(exitSource, /catch \(error\)/);
  assert.match(exitSource, /state\.lastRoomError = /);
  assert.ok(
    exitSource.indexOf("clearMultiplayerRoomBinding()") > exitSource.indexOf("catch (error)"),
    "the binding survives a failed release",
  );

  // Only a player with no seat left reaches the four-mode picker.
  assert.match(exitSource, /resetRoomStateForModeSelection\(\);/);
});

test("the room Exit names the seat it releases, in Co-op and Versus alike", () => {
  const renderSource = extractFunctionSource("renderControls");

  // The label follows the same condition the click handler uses, so the wording and the behaviour
  // cannot drift apart: a held multiplayer seat is what makes the control an "Exit Room".
  assert.match(renderSource, /isRoomMultiplayerMode\(\) && Boolean\(state\.roomId\)/);
  assert.match(renderSource, /exitsRoom \? "Exit Room" : "Exit"/);

  // The retired "Switch to Solo" wording promised a mode change the handler never performs: Exit
  // leaves the room and lands on that mode's own lobby.
  assert.doesNotMatch(appSource, /Switch to Solo/);
});

const exitHandlerFactory = new Function(
  "isVvipRoomsViewOpen",
  "closeVvipRoomsView",
  "isRoomMultiplayerMode",
  "state",
  "leaveCurrentRoom",
  "clearMultiplayerRoomBinding",
  "showRoomSelectionLobby",
  "updateSyncStatus",
  "renderRoomHub",
  "resetRoomStateForModeSelection",
  `${extractFunctionSource("handleExitToModeSelectClick")}; return handleExitToModeSelectClick;`,
);

test("a confirmed Exit releases the seat, shows that mode's lobby and starts nothing", async () => {
  const order = [];
  const state = { roomId: "seat-room", lastRoomError: null };
  const handleExit = exitHandlerFactory(
    () => false,
    () => {},
    () => true,
    state,
    async () => { order.push("leave"); },
    () => { order.push("clear"); },
    () => { order.push("lobby"); },
    () => {},
    () => {},
    () => { order.push("resetMode"); },
  );

  handleExit();
  await new Promise((resolve) => setTimeout(resolve, 0));

  // Release first, then drop the binding, then show the picker — and never fall through to the
  // four-mode picker once a multiplayer seat was involved.
  assert.deepEqual(order, ["leave", "clear", "lobby"]);
  assert.equal(state.lastRoomError, null);
});

test("a failed Exit keeps the seat bound, names the error and never shows the released lobby", async () => {
  const calls = { cleared: 0, lobby: 0, rendered: 0, resetMode: 0, sync: "" };
  const state = { roomId: "seat-room", lastRoomError: null };
  const handleExit = exitHandlerFactory(
    () => false,
    () => {},
    () => true,
    state,
    async () => { throw new Error("Room request timed out (room:leave)."); },
    () => { calls.cleared += 1; },
    () => { calls.lobby += 1; },
    (label) => { calls.sync = label; },
    () => { calls.rendered += 1; },
    () => { calls.resetMode += 1; },
  );

  handleExit();
  await new Promise((resolve) => setTimeout(resolve, 0));

  // The seat was never confirmed released, so the binding must survive: clearing it would fake a
  // successful exit and strand the player in a room they are still sitting in.
  assert.equal(calls.cleared, 0, "the binding must survive a failed release");
  assert.equal(calls.lobby, 0, "the released lobby must not be shown on failure");
  assert.equal(calls.resetMode, 0, "a failed release must not drop the player to the mode picker");
  assert.equal(calls.sync, "Offline", "the failure must be surfaced as an explicit offline state");
  assert.match(String(state.lastRoomError), /room:leave/, "the server error must be kept, not swallowed");
  assert.equal(calls.rendered, 1, "the room hub is repainted so the error is visible");
});

test("one room:leave per seat, and never from a theme change", () => {
  // Exactly one emitter of the protocol event, and the in-flight request is shared.
  assert.equal((appSource.match(/"room:leave"/g) || []).length, 1);
  assert.match(extractFunctionSource("leaveCurrentRoom"), /pendingRoomLeave/);
  assert.match(extractFunctionSource("leaveCurrentRoom"), /isRoomMultiplayerMode\(\)/);

  // Switching a dream room repaints the local skin and returns to the board: no seat, no socket.
  const themeSource = extractFunctionSource("handleThemeClick");
  assert.doesNotMatch(themeSource, /leaveCurrentRoom|room:leave|roomSocket/);
  assert.match(themeSource, /writePreferredVipTheme\(state\.vipTheme\);/);
});

test("a handshake that lands after the timeout closes an unfinished board too", () => {
  const promoteSource = extractFunctionSource("promoteSurfaceWhenDiscordHandshakeLands");

  // The late handshake promotes the surface after `startApp()` already ran against the web surface,
  // so it has to take the in-progress board off the screen the same way it does a finished one.
  assert.match(promoteSource, /hasStoredSessionProgress\(session\)/);
});

test("a handshake that lands after the timeout resets a finished board instead of leaving it up", () => {
  const promoteSource = extractFunctionSource("promoteSurfaceWhenDiscordHandshakeLands");

  assert.match(promoteSource, /beginDiscordActivitySession\(\)/);
  assert.match(promoteSource, /resetRoomStateForModeSelection\(\)/);
  // A live multiplayer room keeps its own snapshot and reconnection rules.
  assert.match(promoteSource, /!isRoomMultiplayerMode\(\)/);

  // Exactly one definition and the two call sites that rewrite the nav chips — no listener may open
  // a session.
  assert.equal((appSource.match(/beginDiscordActivitySession\(\)/g) || []).length, 3);
  assert.equal((appSource.match(/carryDiscordHostParams\(/g) || []).length, 3);
  // The boot path must rewrite the chips even when the mode picker means `bootstrap()` never runs.
  const initSource = extractFunctionSource("initRuntimeEnvironment");
  assert.ok(
    initSource.indexOf("applyDiscordHostParamsToNavLinks()") > initSource.indexOf("syncRuntimeSurface()"),
    "the nav chips must be stamped after the runtime surface is written",
  );
});

test("the diagnostics report which Activity session the page belongs to", () => {
  assert.match(extractFunctionSource("collectRuntimeDiagnostics"), /\["activity session", state\.runtime\.activitySession\]/);
  assert.match(appSource, /activitySession: "pending"/);
});

/* ----------------------------------------------------------------- *
 * V2.4 P-a — a late SDK handshake must never overwrite a later choice.
 *
 * The recovery reset in `promoteSurfaceWhenDiscordHandshakeLands()` exists for a brand-new Activity
 * whose `ready()` outlived the timeout: the launch decision already ran against the web surface, so
 * a finished or in-progress solo board has to be taken off the screen. It is only legitimate while
 * nobody has touched the screen. The guard is a navigation sequence number (`state.navigationVersion`)
 * captured when the handshake loses its race and compared when it finally lands — deliberately not a
 * DOM reading, so a panel the player merely hid can never be dragged back and a page they opened can
 * never be yanked away.
 * ----------------------------------------------------------------- */

const promoteFactory = new Function(
  "discordReadyHandshake",
  "state",
  "applyDiscordRuntimeDetails",
  "syncRuntimeSurface",
  "beginDiscordActivitySession",
  "discardRoomActionIntentForNewSession",
  "hasPlayerNavigatedSince",
  "appBootstrapped",
  "isRoomMultiplayerMode",
  "getCurrentSession",
  "hasStoredSessionProgress",
  "resetRoomStateForModeSelection",
  "renderRoomHub",
  `${extractFunctionSource("promoteSurfaceWhenDiscordHandshakeLands")}; return promoteSurfaceWhenDiscordHandshakeLands;`,
);

/**
 * Drives the exact race the fix is about: the handshake loses its race, the player may navigate
 * while it is still pending, and only then does the handshake land.
 */
async function resolveLateHandshake(options = {}) {
  const {
    navigateDuringDelay = false,
    isNewActivitySession = true,
    session = null,
    multiplayer = false,
    runtimeKind = "web",
  } = options;
  let settleReady;
  const readyPromise = new Promise((resolve) => { settleReady = resolve; });
  const state = { navigationVersion: 0, runtime: { kind: runtimeKind } };
  const calls = { reset: 0, rendered: 0, discarded: [] };

  const promote = promoteFactory(
    readyPromise,
    state,
    () => {},
    () => {},
    () => isNewActivitySession,
    (isNew) => { calls.discarded.push(isNew); return isNew; },
    (navigationVersion) => state.navigationVersion !== navigationVersion,
    true,
    () => multiplayer,
    () => session,
    (candidate) => Boolean(candidate && candidate.inProgress),
    () => { calls.reset += 1; },
    () => { calls.rendered += 1; },
  );

  promote();
  if (navigateDuringDelay) {
    state.navigationVersion += 1;
  }
  settleReady();
  await new Promise((resolve) => setTimeout(resolve, 0));
  return { calls, state };
}

test("the late-handshake reset is a navigation guard, not a DOM reading", () => {
  const promoteSource = extractFunctionSource("promoteSurfaceWhenDiscordHandshakeLands");

  // The guard captures the operation sequence number when the handshake loses its race …
  assert.match(promoteSource, /const navigationVersionAtTimeout = state\.navigationVersion;/);
  // … and compares it when the handshake lands.
  assert.match(promoteSource, /hasPlayerNavigatedSince\(navigationVersionAtTimeout\)/);
  assert.ok(
    promoteSource.indexOf("!hasPlayerNavigatedSince(navigationVersionAtTimeout)")
      < promoteSource.indexOf("resetRoomStateForModeSelection()"),
    "the reset must sit behind the navigation guard",
  );
  // Never the current visibility of a panel.
  assert.doesNotMatch(promoteSource, /classList\.contains|isUniverseHomeOpen\(|\.hidden/);

  // The session split and the stale-request cleanup still run, so the marker and the diagnostics
  // panel stay correct even when the reset is skipped.
  assert.match(promoteSource, /const isNewActivitySession = beginDiscordActivitySession\(\);/);
  assert.match(promoteSource, /discardRoomActionIntentForNewSession\(isNewActivitySession\);/);
});

test("the recovery reset is registered only when the handshake loses its race", () => {
  const initSource = extractFunctionSource("initRuntimeEnvironment");
  // `lastIndexOf` on purpose: the web fallback branch also reveals the surface and the channel
  // lookup has its own inner catch, so the *last* of each is the post-timeout path.
  const catchIndex = initSource.lastIndexOf("catch (error)");
  const promoteIndex = initSource.indexOf("promoteSurfaceWhenDiscordHandshakeLands()");
  const revealIndex = initSource.lastIndexOf("revealDiscordActivitySurface()");

  assert.ok(
    catchIndex >= 0 && promoteIndex > catchIndex && promoteIndex < revealIndex,
    "the late-handshake recovery belongs to the timeout branch alone",
  );
  assert.equal((initSource.match(/promoteSurfaceWhenDiscordHandshakeLands\(\)/g) || []).length, 1);
});

test("every hand-driven navigation bumps the shared navigation version", () => {
  // Solo / Ranked / Co-op / Versus all arrive through the one mode entry.
  assert.match(extractFunctionSource("applyGameModeSelection"), /notePlayerNavigation\(\);/);
  // The view chips (Theme Rooms / VIP / Lobby) swap in place through `switchPageView()`.
  assert.match(extractFunctionSource("switchPageView"), /notePlayerNavigation\(\);/);
  // The Theme Rooms open through their own entry as well as the chip.
  assert.match(extractFunctionSource("openVvipRoomsView"), /notePlayerNavigation\(\);/);
  // And every recognised lobby action — open series/variant, Back, close, choose mode.
  assert.match(extractFunctionSource("handleUniverseHomeClick"), /notePlayerNavigation\(\);/);

  assert.match(extractFunctionSource("notePlayerNavigation"), /state\.navigationVersion \+= 1;/);
  assert.match(appSource, /navigationVersion: 0,/);
});

// The four choices the brief names. Each is a real, distinguishable entry point above; at the moment
// the late handshake lands they are all "the player navigated after the race", which is exactly what
// the guard has to catch.
["Solo", "Ranked", "the Co-op room lobby", "the Theme Rooms"].forEach((label) => {
  test(`a delayed handshake never overwrites ${label} chosen after the timeout`, async () => {
    const { calls } = await resolveLateHandshake({
      navigateDuringDelay: true,
      isNewActivitySession: true,
      session: { inProgress: true },
    });

    assert.equal(calls.reset, 0, "the late reset must not overwrite the player's own navigation");
    assert.equal(calls.rendered, 1, "the board still repaints against the promoted runtime");
    assert.deepEqual(calls.discarded, [true], "the session split still ran");
  });
});

test("a late handshake still lands an untouched brand-new Activity on the lobby", async () => {
  const { calls } = await resolveLateHandshake({ session: { inProgress: true } });

  assert.equal(calls.reset, 1, "with nobody acting, the recovery reset runs as before");
});

test("a late handshake leaves a live multiplayer room alone", async () => {
  const { calls } = await resolveLateHandshake({ session: { inProgress: true }, multiplayer: true });

  assert.equal(calls.reset, 0);
});

test("a late handshake on a continuing session reopens no board", async () => {
  const { calls } = await resolveLateHandshake({
    session: { inProgress: true },
    isNewActivitySession: false,
  });

  assert.equal(calls.reset, 0);
  assert.deepEqual(calls.discarded, [false], "a continuation keeps its request");
});

test("a handshake that already resolved promotes nothing and resets nothing", async () => {
  let settleReady;
  const readyPromise = new Promise((resolve) => { settleReady = resolve; });
  const state = { navigationVersion: 0, runtime: { kind: "discord" } };
  const calls = { reset: 0, rendered: 0 };
  const promote = promoteFactory(
    readyPromise,
    state,
    () => {},
    () => {},
    () => { throw new Error("an already-resolved handshake must not open a session"); },
    () => false,
    (navigationVersion) => state.navigationVersion !== navigationVersion,
    true,
    () => false,
    () => null,
    () => false,
    () => { calls.reset += 1; },
    () => { calls.rendered += 1; },
  );

  promote();
  settleReady();
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(calls.reset, 0);
  assert.equal(calls.rendered, 0);
});

/* ----------------------------------------------------------------- *
 * V2.4 P-b — a brand-new Activity must invalidate the previous session's room request.
 * ----------------------------------------------------------------- */

const discardIntentFactory = new Function(
  "readRoomActionIntent",
  "clearRoomActionIntent",
  `${extractFunctionSource("discardRoomActionIntentForNewSession")}; return discardRoomActionIntentForNewSession;`,
);

test("the stale-request discard only ever drops a request from a new session", () => {
  let cleared = 0;
  const withIntent = discardIntentFactory(
    () => ({ action: "create", mode: "coop", roomName: "old-room" }),
    () => { cleared += 1; },
  );

  assert.equal(withIntent(false), false, "a continuing session keeps its request");
  assert.equal(cleared, 0);
  assert.equal(withIntent(true), true, "a new session drops it");
  assert.equal(cleared, 1);

  const withoutIntent = discardIntentFactory(() => null, () => { cleared += 1; });
  assert.equal(withoutIntent(true), false, "nothing to drop when no request survives");
  assert.equal(cleared, 1);
});

test("the stale-request discard touches one key and never the player's progress", () => {
  const discardSource = extractFunctionSource("discardRoomActionIntentForNewSession");

  assert.match(discardSource, /clearRoomActionIntent\(\);/);
  // No storage wipe, no local store, no solo / ranked / VIP data.
  assert.doesNotMatch(discardSource, /removeItem|\.clear\(\)|localStorage|sessions|SOLO_|VIP|vvip/i);
});

test("a new Activity session invalidates the previous session's room request", () => {
  const resumeSource = extractFunctionSource("resumePendingRoomActionIfAny");

  assert.match(
    resumeSource,
    /discardRoomActionIntentForNewSession\(state\.runtime\.activitySession === "new"\)/,
  );
  // The continuing gate is not loosened: it is still what authorizes a replay.
  assert.match(resumeSource, /state\.runtime\.activitySession !== "continuing"/);
});

test("a session with no host instance id still falls back to the sessionStorage marker", () => {
  const beginSource = extractFunctionSource("beginDiscordActivitySession");

  assert.match(beginSource, /instanceId \? storedInstanceId !== instanceId : !hasMarker/);
  assert.match(beginSource, /state\.runtime\.instanceId/);
});

const resumeFactory = new Function(
  "state",
  "discardRoomActionIntentForNewSession",
  "readRoomActionIntent",
  "hasDiscordAuthorizationDenialInLocation",
  "clearRoomActionIntent",
  "updateSyncStatus",
  "setRoomHubView",
  "openRoomHubModal",
  "renderRoomHub",
  "hasExplicitManualRoomEntry",
  "activateGameMode",
  "runRoomAction",
  "executeRoomActionIntent",
  "routeRoomEntryToLobby",
  "closeRoomHubModal",
  "resolveClientBoardSize",
  `async ${extractFunctionSource("resumePendingRoomActionIfAny")}; return resumePendingRoomActionIfAny;`,
);

function buildResume(overrides = {}) {
  const calls = { activated: [], ranAction: 0, cleared: 0, discardedWith: "untouched" };
  const state = Object.assign(
    { runtime: { kind: "discord", activitySession: "new" }, roomId: "", roomCode: "", lastRoomError: "" },
    overrides.state,
  );
  const resume = resumeFactory(
    state,
    overrides.discard || ((isNew) => { calls.discardedWith = isNew; return isNew; }),
    overrides.readIntent || (() => ({ action: "create", mode: "coop", id: "intent-1" })),
    () => false,
    () => { calls.cleared += 1; },
    () => {},
    () => {},
    () => {},
    () => {},
    overrides.hasManualEntry || (() => false),
    (mode) => { calls.activated.push(mode); },
    async (fn) => { calls.ranAction += 1; await fn(); },
    async () => {},
    () => false,
    () => {},
    // `resolveClientBoardSize` is the real board-spec lookup; the isolated stub keeps the three sizes
    // the app supports and falls back to the 9×9 default exactly as the spec does.
    overrides.resolveBoardSize || ((size) => (size === 4 || size === 6 || size === 9 ? size : 9)),
  );
  return { resume, calls, state };
}

test("a brand-new Activity never executes the previous session's request", async () => {
  const { resume, calls } = buildResume();

  const resumed = await resume();

  assert.equal(resumed, false);
  assert.equal(calls.discardedWith, true, "the new session is the one that discards");
  assert.equal(calls.activated.length, 0, "no mode is auto-activated for a stale request");
  assert.equal(calls.ranAction, 0, "the old request is never executed");
});

test("an authorized continuing request is still resumed, never discarded", async () => {
  const { resume, calls } = buildResume({
    state: { runtime: { kind: "discord", activitySession: "continuing" } },
  });

  const resumed = await resume();

  assert.equal(resumed, true);
  assert.equal(calls.discardedWith, false, "a continuing session is never discarded");
  assert.deepEqual(calls.activated, ["coop"], "the authorized request still activates its mode");
  assert.equal(calls.ranAction, 1, "and still runs");
});

test("the board size the request was made on survives the authorization round-trip", async () => {
  const { resume, state } = buildResume({
    state: { runtime: { kind: "discord", activitySession: "continuing" }, boardSize: 9 },
    readIntent: () => ({ action: "create", mode: "versus", id: "intent-2", boardSize: 6 }),
  });

  await resume();

  // The record is the description of the room the player asked for, so the retry rebuilds the same
  // board rather than dropping a 6×6 request back to the 9×9 default.
  assert.equal(state.boardSize, 6);
});

test("a plain web page never reads or clears the room request", async () => {
  let discardConsulted = false;
  const { resume } = buildResume({
    state: { runtime: { kind: "web", activitySession: "new" } },
    discard: () => { discardConsulted = true; return true; },
  });

  assert.equal(await resume(), false);
  assert.equal(discardConsulted, false, "the request is only touched inside a resolved Activity");
});

/* ----------------------------------------------------------------- *
 * V2.5 §2 — choosing Co-op / Versus opens that mode's room lobby; it never creates or joins a room.
 *
 * Picking a mode and asking for a room are two separate events. Every multiplayer entry that is not
 * an explicit room action — choosing Co-op / Versus, resuming a stored multiplayer mode, a confirmed
 * Exit — lands on `showRoomSelectionLobby()`, whose only job is to show the picker. The first
 * `room:create` / `room:auto_join` / `room:join` leaves the client only when the player picks Create
 * Room, Quick Match or Join by Code themselves.
 * ----------------------------------------------------------------- */

const showRoomSelectionLobbyFactory = new Function(
  "setRoomHubView",
  "openRoomHubModal",
  "updateSyncStatus",
  "renderRoomHub",
  `${extractFunctionSource("showRoomSelectionLobby")}; return showRoomSelectionLobby;`,
);

const ensureCoopRoomSelectionFactory = new Function(
  "isRoomMultiplayerMode",
  "disconnectRoomEventStream",
  "stopRoomHeartbeat",
  "renderRoomHub",
  "showRoomSelectionLobby",
  `${extractFunctionSource("ensureCoopRoomSelection")}; return ensureCoopRoomSelection;`,
);

test("the multiplayer entry lobby only shows the picker and starts no room request", () => {
  const showSource = extractFunctionSource("showRoomSelectionLobby");

  assert.match(showSource, /setRoomHubView\("entry"\);/);
  assert.match(showSource, /openRoomHubModal\(\);/);
  assert.match(showSource, /renderRoomHub\(\);/);
  // Not one of the three room requests may be reachable from the picker surface itself.
  assert.doesNotMatch(
    showSource,
    /room:create|room:auto_join|room:join|joinDiscordAutoRoom\(|createManualRoom\(|quickMatchRoom\(|roomSocketRequest\(/,
  );
});

test("opening the picker drives the entry view and nothing else", () => {
  const calls = { view: null, opened: 0, status: null, rendered: 0 };
  const show = showRoomSelectionLobbyFactory(
    (view) => { calls.view = view; },
    () => { calls.opened += 1; },
    (status) => { calls.status = status; },
    () => { calls.rendered += 1; },
  );

  show();

  assert.deepEqual(calls, { view: "entry", opened: 1, status: "Choose Room", rendered: 1 });
});

test("activating a multiplayer mode no longer auto-joins the shared room", () => {
  const ensureSource = extractFunctionSource("ensureCoopRoomSelection");

  // The whole Discord auto-join branch is gone: the mode entry now only opens the picker.
  assert.match(ensureSource, /showRoomSelectionLobby\(\);/);
  assert.doesNotMatch(
    ensureSource,
    /joinDiscordAutoRoom|room:auto_join|room:create|room:join|quickMatchRoom|createManualRoom|roomSocketRequest/,
  );
});

test("activating a multiplayer mode reaches only the picker and leaves the room socket alone", async () => {
  const calls = { disconnected: 0, stopped: 0, rendered: 0, lobby: 0 };
  const ensure = ensureCoopRoomSelectionFactory(
    () => true,
    () => { calls.disconnected += 1; },
    () => { calls.stopped += 1; },
    () => { calls.rendered += 1; },
    () => { calls.lobby += 1; },
  );

  await ensure();

  assert.equal(calls.lobby, 1, "the picker is the only surface a mode entry opens");
  assert.equal(calls.disconnected, 0, "opening a mode never tears down a live room stream");
  assert.equal(calls.stopped, 0);
});

test("a non-multiplayer mode simply drops the stream without opening any room surface", async () => {
  const calls = { disconnected: 0, stopped: 0, rendered: 0, lobby: 0 };
  const ensure = ensureCoopRoomSelectionFactory(
    () => false,
    () => { calls.disconnected += 1; },
    () => { calls.stopped += 1; },
    () => { calls.rendered += 1; },
    () => { calls.lobby += 1; },
  );

  await ensure();

  assert.equal(calls.disconnected, 1);
  assert.equal(calls.stopped, 1);
  assert.equal(calls.rendered, 1);
  assert.equal(calls.lobby, 0);
});

test("choosing Co-op / Versus by hand routes through the picker, never a room request", () => {
  const applySource = extractFunctionSource("applyGameModeSelection");

  assert.match(applySource, /if \(isRoomMultiplayerMode\(\)\) \{\n\s*void ensureCoopRoomSelection\(\);\n\s*\}/);
  assert.doesNotMatch(applySource, /room:auto_join|joinDiscordAutoRoom\(|room:create|room:join|roomSocketRequest\(/);
});

test("a resumed multiplayer launch also routes through the picker", () => {
  const startAppSource = extractFunctionSource("startApp");
  const resumeIndex = startAppSource.indexOf("if (resumableMode) {");

  assert.ok(resumeIndex >= 0);
  assert.ok(
    startAppSource.indexOf("ensureCoopRoomSelection()") > resumeIndex,
    "a resumed multiplayer launch re-enters through the same picker",
  );
  assert.doesNotMatch(startAppSource, /room:auto_join|joinDiscordAutoRoom\(|createManualRoom\(|quickMatchRoom\(/);
});

test("the two legitimate automatic room entries are untouched", () => {
  // A valid invite link still resumes its room …
  assert.match(extractFunctionSource("resolveExplicitRoomEntryOnLaunch"), /room:resume/);

  // … and a request recorded before the authorization round-trip still replays …
  const executeSource = extractFunctionSource("executeRoomActionIntent");
  assert.match(executeSource, /joinDiscordAutoRoom\(\)/);
  assert.match(executeSource, /createManualRoom\(/);
  assert.match(executeSource, /joinManualRoomByCode\(/);

  // … but only for a document that already existed, gated exactly as before.
  assert.match(
    extractFunctionSource("resumePendingRoomActionIfAny"),
    /state\.runtime\.activitySession !== "continuing"/,
  );
});

/* ----------------------------------------------------------------- *
 * V2.5 §3 — a fresh Activity launch must show the Universe lobby first, never the old board.
 *
 * The old board is the document's own markup, so hiding it with JavaScript after the fact is always
 * one frame too late. `discord-pending` ships on `<body>` in the markup, so the board is invisible
 * from the very first painted frame; `revealDiscordActivitySurface()` drops it the moment the
 * runtime and the launch decision are settled.
 * ----------------------------------------------------------------- */

[["index.html", indexPage], ["lobby-b.html", lobbyPage], ["player-b.html", playerPage]]
  .forEach(([name, source]) => {
    test(`${name} hides its board from the first frame, before app.js runs`, () => {
      // The class is in the static markup, not applied later by script.
      assert.match(source, /<body class="discord-pending"/);
      // The inline rule — parsed with the document, not fetched — is what keeps the board off screen.
      assert.match(source, /body\.discord-pending \.app-shell/);
    });
  });

test("the startup mask is lifted by the runtime owner and never by a fixed delay", () => {
  const revealSource = extractFunctionSource("revealDiscordActivitySurface");

  assert.match(revealSource, /classList\.remove\("discord-pending"\)/);
  assert.doesNotMatch(revealSource, /setTimeout|setInterval|animation|transition/);

  const initSource = extractFunctionSource("initRuntimeEnvironment");
  // The open web drops the mask inside the resolved microtask chain, before `startApp()` and the
  // first paint …
  const firstReveal = initSource.indexOf("revealDiscordActivitySurface()");
  const firstStartApp = initSource.indexOf("startApp()");
  assert.ok(firstReveal >= 0 && firstReveal < firstStartApp, "the open web must drop the mask first");
  // … and the resolved-Discord / timeout tail does the same, right before its own launch decision.
  assert.ok(
    initSource.lastIndexOf("revealDiscordActivitySurface()") < initSource.lastIndexOf("startApp()"),
    "a resolved handshake drops the mask before the launch decision runs",
  );
  assert.equal((initSource.match(/revealDiscordActivitySurface\(\)/g) || []).length, 2);
});

test("the startup mask is the brand surface and contains no board element", () => {
  const maskBody = extractCssRuleBody(stylesSource, "body.discord-pending");
  assert.ok(maskBody, "the mask background rule must exist");
  assert.match(maskBody, /background-color:\s*#0b1220/);

  const maskAfter = extractCssRuleBody(stylesSource, "body.discord-pending::after");
  assert.ok(maskAfter, "the brand wordmark rule must exist");
  assert.match(maskAfter, /content:\s*"Kali's Sudoku"/);
  assert.match(maskAfter, /background:\s*none/);
  assert.match(maskAfter, /pointer-events:\s*none/);
  // It is a still surface: no animation and no fixed hold.
  assert.doesNotMatch(maskAfter, /animation|transition|keyframes/);

  // The static hook that keeps the board off the first frame is the visibility rule.
  assert.match(stylesSource, /body\.discord-pending #universe-home\s*\{\s*visibility:\s*hidden/);
});

test("a stalled SDK module import falls back to the web surface instead of masking forever", () => {
  const resolveSource = extractFunctionSource("resolveDiscordSdkConstructor");

  assert.match(resolveSource, /Promise\.race\(/);
  assert.match(resolveSource, /DISCORD_READY_TIMEOUT_MS/);
  assert.match(resolveSource, /SDK module load timed out/);
});
