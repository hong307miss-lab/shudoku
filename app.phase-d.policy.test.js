const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = __dirname;
const readFile = (relative) => fs.readFileSync(path.join(ROOT, relative), "utf8");

const appSource = readFile("app.js");
const stylesSource = readFile("styles.css");
const indexPage = readFile("index.html");
const lobbyPage = readFile("lobby-b.html");
const playerPage = readFile("player-b.html");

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

/* ----------------------------------------------------------------- *
 * The single-document view swap.
 *
 * Inside a resolved Activity a destination is a view of the document that is already running, not a
 * document of its own. Everything below exists to keep that true: a full-page jump is the one
 * operation that hands the host a fresh document to handshake, and a handshake that does not land
 * there leaves `body[data-runtime-kind]` unwritten and the whole Activity on the web layout.
 * ----------------------------------------------------------------- */

const VIEW_FUNCTIONS = [
  "isActivityViewSwitching",
  "getPageIdentityForView",
  "syncPageLinkActiveState",
  "clearVipRoomSurface",
  "syncLocationWithPageView",
  "syncLocationWithPageViewIfActivity",
  "normalizeActivityViewFromLocation",
  "applyPageView",
  "switchPageView",
];

const viewSources = Object.fromEntries(
  VIEW_FUNCTIONS.map((name) => [name, extractFunctionSource(name)]),
);
const viewBundle = VIEW_FUNCTIONS.map((name) => `/* ${name} */\n${viewSources[name]}`).join("\n");

const scriptSrcList = (page) => Array.from(page.matchAll(/<script src="([^"]+)"/g), (match) => match[1]);
const idSet = (page) => new Set(Array.from(page.matchAll(/id="([^"]+)"/g), (match) => match[1]));

test("the Activity swaps the three destinations inside one document instead of loading them", () => {
  const clickSource = extractFunctionSource("handlePageLinkClick");
  const branchIndex = clickSource.indexOf("isActivityViewSwitching() && link.dataset.pageView");

  assert.ok(branchIndex >= 0, "a chip click must be intercepted once the Activity is resolved");
  assert.ok(
    clickSource.indexOf("switchPageView(link.dataset.pageView)") > branchIndex,
    "the intercepted click must swap the view",
  );
  // The web behaviour has to survive below the branch: outside an Activity the chip is still a link.
  assert.ok(
    clickSource.indexOf("persistPendingRoomNavigation") > branchIndex,
    "the web fallback must stay reachable after the Activity branch",
  );
});

test("a nav-chip click is intercepted from the first paint, before the SDK handshake settles", () => {
  // The in-place handler is bound only once `ready()` resolves, so a click before that has to be held
  // rather than fall through to the anchor's default full-page load — the very jump that drops the
  // host query and forces the next document to win its own handshake.
  assert.match(appSource, /document\.addEventListener\("click", guardActivityNavClick, true\);/);

  const guardSource = extractFunctionSource("guardActivityNavClick");
  assert.match(guardSource, /if \(appEventsBound \|\| !isLikelyDiscordFrame\(\)\)/);
  assert.match(guardSource, /event\.preventDefault\(\);/);
  assert.match(guardSource, /pendingNavViewIntent = link\.dataset\.pageView;/);
  // Holding a click must never grant a Discord identity: the layout still follows the resolved runtime.
  assert.doesNotMatch(guardSource, /state\.runtime\.kind/);

  const replaySource = extractFunctionSource("applyPendingNavIntent");
  assert.match(replaySource, /switchPageView\(view\);/);

  // Both runtime paths replay the held intent after the launch decision, exactly once each.
  const initSource = extractFunctionSource("initRuntimeEnvironment");
  assert.equal(initSource.split("applyPendingNavIntent();").length - 1, 2);
  assert.ok(
    initSource.lastIndexOf("applyPendingNavIntent();") > initSource.lastIndexOf("startApp();"),
    "the held intent must be replayed after the launch decision",
  );
});

test("each nav chip names the view it swaps to, on every entry document", () => {
  [indexPage, lobbyPage, playerPage].forEach((page, pageIndex) => {
    ["lobby", "vvip"].forEach((view) => {
      assert.match(
        page,
        new RegExp(`data-page-view="${view}"`),
        `entry document #${pageIndex} is missing the ${view} chip`,
      );
    });
    // VIP and VVIP share a single Theme Rooms entry, so the standalone `vip` chip is gone.
    assert.doesNotMatch(
      page,
      /data-page-view="vip"/,
      `entry document #${pageIndex} still ships a separate VIP chip`,
    );
  });
});

test("the view swap never navigates, reloads or re-runs the SDK", () => {
  assert.doesNotMatch(viewBundle, /location\.href\s*=/);
  assert.doesNotMatch(viewBundle, /location\.(assign|replace)\(/);
  assert.doesNotMatch(viewBundle, /window\.open\(/);
  // Re-running any part of the launch sequence would rebuild the SDK, the session and the board.
  assert.doesNotMatch(viewBundle, /initRuntimeEnvironment|new DiscordSDK|ready\(\)|bootstrapOnce|bootstrap\(/);
  // The layout follows the resolved runtime; a swap may never re-decide it.
  assert.doesNotMatch(viewBundle, /state\.runtime\.kind\s*=[^=]/);
});

test("the address bar is rewritten in place, never pushed onto a history stack", () => {
  assert.match(viewSources.syncLocationWithPageView, /window\.history\.replaceState\(/);
  assert.doesNotMatch(appSource, /history\.pushState/);
  assert.match(viewSources.syncLocationWithPageView, /searchParams\.set\("view", "vip"\)/);
  assert.match(viewSources.syncLocationWithPageView, /searchParams\.set\("rooms", "vvip"\)/);
  // Only the Activity rewrites its own address; the web keeps the URL the player asked for.
  assert.match(
    viewSources.syncLocationWithPageViewIfActivity,
    /if \(isActivityViewSwitching\(\)\) \{\s*syncLocationWithPageView\(\);\s*\}/,
  );
});

test("the served document's view is only ever promoted, never demoted, from the address bar", () => {
  const normalizeSource = viewSources.normalizeActivityViewFromLocation;

  assert.match(normalizeSource, /if \(!isActivityViewSwitching\(\) \|\| isVipRoomView\(\)\)/);
  assert.match(normalizeSource, /searchParams\.get\("view"\) !== "vip"/);
  assert.match(normalizeSource, /getPageIdentityForView\(PAGE_VIEW_VIP\)/);
  assert.doesNotMatch(normalizeSource, /location\.href\s*=|location\.(assign|replace)\(/);
});

test("the two redirects a room entry used to trigger are suppressed inside the frame", () => {
  assert.equal(
    appSource.split("window.location.replace(").length - 1,
    2,
    "only the two documented web redirects may remain",
  );

  const guardSource = extractFunctionSource("guardVipEntry");
  assert.ok(
    guardSource.indexOf("isLikelyDiscordFrame()") < guardSource.indexOf("window.location.replace("),
    "the frame check must gate the redirect, not follow it",
  );

  const routeSource = extractFunctionSource("routeRoomEntryToLobby");
  const activityIndex = routeSource.indexOf("isActivityViewSwitching()");

  assert.ok(activityIndex >= 0, "the lobby routing needs an in-place branch");
  assert.ok(
    activityIndex < routeSource.indexOf("window.location.replace("),
    "the in-place branch must run before the redirect",
  );
  assert.match(routeSource, /persistPendingRoomNavigation\(window\.location\.href\)/);
  assert.match(routeSource, /switchPageView\(PAGE_VIEW_LOBBY\)/);
  assert.match(routeSource, /return true;/);
});

test("every event binding happens once per document, before any launch decision", () => {
  const bindSource = extractFunctionSource("bindAppEvents");

  assert.match(bindSource, /if \(appEventsBound\) \{\s*return;\s*\}/);
  assert.match(bindSource, /appEventsBound = true;/);
  assert.match(
    bindSource,
    /pageLinkButtons\.forEach\(\(link\) => \{\s*link\.addEventListener\("click", handlePageLinkClick\);/,
  );

  assert.equal(
    appSource.split("bindAppEvents();").length - 1,
    2,
    "both runtime paths must bind the document exactly once",
  );
  // The bindings used to live here, which is why the first Lobby — the one that never boots —
  // had no nav handlers and every chip click was a real page load.
  assert.doesNotMatch(extractFunctionSource("bootstrap"), /bindAppEvents|addEventListener/);
  assert.match(extractFunctionSource("bootstrap"), /if \(isVvipRoomsDeepLink\(\)\) \{\s*openVvipRoomsView\(\);/);

  const initSource = extractFunctionSource("initRuntimeEnvironment");
  const bindIndex = initSource.lastIndexOf("bindAppEvents();");
  const startIndex = initSource.lastIndexOf("startApp();");

  assert.ok(bindIndex >= 0 && startIndex > bindIndex, "handlers must exist before the launch decision runs");
});

test("a view swap repaints the layout from the resolved runtime and nothing else", () => {
  assert.match(viewSources.applyPageView, /document\.body\.dataset\.pageLabel = identity\.label;/);
  assert.match(viewSources.applyPageView, /document\.body\.dataset\.playerPage = identity\.playerPage;/);
  assert.match(viewSources.applyPageView, /syncPageLinkActiveState\(\);/);
  assert.match(viewSources.applyPageView, /syncRuntimeSurface\(\);/);

  const surfaceSource = extractFunctionSource("syncRuntimeSurface");
  assert.match(surfaceSource, /const runtimeKind = state\.runtime\.kind === "discord" \? "discord" : "web";/);
  assert.match(surfaceSource, /document\.body\.dataset\.runtimeKind = runtimeKind;/);
});

test("the view functions never write to storage or disturb the running round", () => {
  assert.doesNotMatch(viewBundle, /localStorage|sessionStorage|removeItem\(|\.clear\(\)/);
  assert.doesNotMatch(
    viewBundle,
    /newRound|resetSession|clearSession|resetRoomState|disconnect\(|socket|room:create|room:join/,
  );
});

test("the room lobby rides on the VIP view and records itself in the address inside the Activity", () => {
  assert.match(extractFunctionSource("openVvipRoomsView"), /syncLocationWithPageViewIfActivity\(\);/);
  assert.match(extractFunctionSource("closeVvipRoomsView"), /syncLocationWithPageViewIfActivity\(\);/);
  // The dream rooms are a layer on the VIP view, so the swap resolves to that view before the
  // overlay opens — which is also the only identity the VVIP controller will paint into.
  assert.match(viewSources.switchPageView, /applyPageView\(view === PAGE_VIEW_VVIP \? PAGE_VIEW_VIP : view\);/);
  assert.match(viewSources.switchPageView, /if \(view === PAGE_VIEW_VVIP\) \{\s*openVvipRoomsView\(\);/);
});

test("the three entry documents ship the same play surface, so a swap needs no re-render", () => {
  const referenceScripts = scriptSrcList(indexPage);

  assert.deepEqual(scriptSrcList(lobbyPage), referenceScripts);
  assert.deepEqual(scriptSrcList(playerPage), referenceScripts);
  assert.ok(
    referenceScripts.includes("./vvip/vvip-theme.js?v=20261112-ranked-readability"),
    "the VIP skin module has to load on every document that can show the VIP view",
  );

  [
    "vip-skin-root",
    "vvip-rooms-view",
    "vvip-room-grid",
    "theme-controls",
    "close-vvip-rooms-button",
    "mode-select-modal",
    "sudoku-board",
    "keypad",
  ].forEach((id) => {
    [indexPage, lobbyPage, playerPage].forEach((page, pageIndex) => {
      assert.match(page, new RegExp(`id="${id}"`), `entry document #${pageIndex} is missing #${id}`);
    });
  });

  // And the three documents really are the same surface: the only surviving divergences are the
  // VIP-room jump button (extra) and the mode chip in the status strip (absent on the operator-B
  // lobby, where its single render site is already null-guarded).
  const referenceIds = idSet(indexPage);
  const divergence = (page) => {
    const ids = idSet(page);
    return {
      onlyHere: [...ids].filter((id) => !referenceIds.has(id)).sort(),
      missing: [...referenceIds].filter((id) => !ids.has(id)).sort(),
    };
  };

  assert.deepEqual(divergence(lobbyPage), { onlyHere: [], missing: ["status-mode"] });
  assert.deepEqual(divergence(playerPage), { onlyHere: ["open-vvip-rooms-button"], missing: [] });
});

test("the Discord layout stays gated on the runtime kind and the viewport width alone", () => {
  assert.match(stylesSource, /body\[data-runtime-kind="discord"\] \.app-shell/);
  assert.match(stylesSource, /@media \(min-width: 880px\) \{/);
  assert.doesNotMatch(stylesSource, /min-height: 560px/);
  // The swap rewrites the page label, so the label may never take part in the layout decision.
  assert.doesNotMatch(stylesSource, /data-page-label="VIP Room"\]/);
});

test("a handshake that fails still reports why, and one that lands late still raises the layout", () => {
  const initSource = extractFunctionSource("initRuntimeEnvironment");

  assert.match(initSource, /promoteSurfaceWhenDiscordHandshakeLands\(\);/);
  assert.match(initSource, /state\.runtime\.readyState = \/timed out\/\.test/);
  assert.match(initSource, /syncRuntimeSurface\(\);/);
  assert.match(initSource, /state\.runtime\.sdkConstructor = `failed \(/);
});

/* ----------------------------------------------------------------- *
 * The room request outlives the authorization round-trip
 * ----------------------------------------------------------------- */

test("every room entry records what the player asked for before it can await anything", () => {
  // The authorization step is the one part of the flow that can reload the Activity, so the record
  // has to exist before the first `await` — otherwise the reload destroys the only description of
  // the room the player wanted, which is exactly the "authorized but still on the picker" failure.
  const autoSource = extractFunctionSource("joinDiscordAutoRoom");
  const createSource = extractFunctionSource("createManualRoom");
  const joinSource = extractFunctionSource("joinManualRoomByCode");

  assert.ok(autoSource.indexOf('createRoomActionIntent("auto-join"') < autoSource.indexOf('await roomSocketRequest("room:auto_join"'));
  assert.ok(createSource.indexOf('createRoomActionIntent("create"') < createSource.indexOf('await roomSocketRequest("room:create"'));
  assert.ok(joinSource.indexOf('createRoomActionIntent("join-by-name"') < joinSource.indexOf('await roomSocketRequest("room:join"'));
});

test("the recorded room intent holds only the player's own room parameters", () => {
  const createSource = extractFunctionSource("createRoomActionIntent");

  // No authorization material may ever be written down here.
  assert.doesNotMatch(createSource, /token|secret|authorization/i);
  assert.match(createSource, /writeSessionValue\(ROOM_ACTION_INTENT_KEY/);
  assert.match(createSource, /action/);
  assert.match(createSource, /mode/);
  assert.match(createSource, /createdAt: Date\.now\(\)/);
});

test("a recorded intent expires and is discarded instead of being replayed late", () => {
  const readSource = extractFunctionSource("readRoomActionIntent");

  assert.match(readSource, /ROOM_ACTION_INTENT_TTL_MS/);
  assert.match(readSource, /Date\.now\(\) - createdAt > ROOM_ACTION_INTENT_TTL_MS/);
  assert.match(readSource, /removeSessionValue\(ROOM_ACTION_INTENT_KEY\)/);
});

test("the pending intent is cleared the moment the server confirms, fails, or the player changes their mind", () => {
  assert.match(extractFunctionSource("finalizeRoomJoin"), /clearRoomActionIntent\(\);/);
  assert.match(extractFunctionSource("runRoomAction"), /clearRoomActionIntent\(\);/);
  // The room picker is a pane of the Universe lobby now, so "the player changes their mind" is the
  // lobby's own close action rather than the old detached dialog's backdrop click.
  assert.match(extractFunctionSource("handleUniverseHomeClick"), /clearRoomActionIntent\(\);/);
  assert.match(extractFunctionSource("applyGameModeSelection"), /clearRoomActionIntent\(\);/);
  // "Back to the picker" drops the whole room binding, and the pending request is part of it. The
  // clearing moved into the shared helper both exits go through, so the intent is asserted there.
  assert.match(extractFunctionSource("clearMultiplayerRoomBinding"), /clearRoomActionIntent\(\);/);
  assert.match(extractFunctionSource("resetRoomStateForModeSelection"), /clearMultiplayerRoomBinding\(\);/);
});

test("the pending intent is only resumed inside a continuing Activity session", () => {
  const resumeSource = extractFunctionSource("resumePendingRoomActionIfAny");

  assert.match(resumeSource, /state\.runtime\.activitySession !== "continuing"/);
  assert.match(resumeSource, /readRoomActionIntent\(\)/);
  assert.match(resumeSource, /hasDiscordAuthorizationDenialInLocation\(\)/);
  assert.match(resumeSource, /state\.roomId \|\| hasExplicitManualRoomEntry\(\)/);
});

test("a declined authorization is a cancel, not a request to retry", () => {
  assert.match(extractFunctionSource("hasDiscordAuthorizationDenialInLocation"), /error_description/);
  assert.match(extractFunctionSource("hasDiscordAuthorizationDenialInLocation"), /params\.get\("error"\)/);
});

test("resuming the pending action is wired into the boot sequence after the layout decision", () => {
  const initSource = extractFunctionSource("initRuntimeEnvironment");

  assert.match(initSource, /void resumePendingRoomActionIfAny\(\);/);
  assert.ok(initSource.indexOf("applyPendingNavIntent()") < initSource.indexOf("resumePendingRoomActionIfAny()"));
});

test("one player action opens exactly one sign-in page", () => {
  const ensureSource = extractFunctionSource("ensureDiscordAuthenticated");

  assert.match(ensureSource, /discordAuthInFlightPromise/);
  assert.match(ensureSource, /if \(!discordAuthInFlightPromise\)/);
  assert.match(ensureSource, /cachedAuth\.status === "authenticated"/);
  assert.match(ensureSource, /cachedAuth\.expiresAt > Date\.now\(\) \+ 5_000/);
});

/* ----------------------------------------------------------------- *
 * Locating a stall in the socket chain
 * ----------------------------------------------------------------- */

test("a room socket request marks each stage so a stall can be located", () => {
  const requestSource = extractFunctionSource("roomSocketRequest");

  assert.match(requestSource, /roomFlowStage = "room:payload"/);
  assert.match(requestSource, /roomFlowStage = "room:socket"/);
  assert.match(requestSource, /roomFlowStage = `room:\$\{eventName\}:sent`/);
  assert.match(requestSource, /roomFlowStage = `room:\$\{eventName\}:confirmed`/);
  assert.match(requestSource, /roomFlowStage = `room:\$\{eventName\}:rejected`/);
  assert.match(requestSource, /roomFlowStage = `room:\$\{eventName\}:timeout`/);
});

test("the diagnostics panel reports the pending intent and the socket stage", () => {
  const diagnosticsSource = extractFunctionSource("collectRuntimeDiagnostics");

  assert.match(diagnosticsSource, /describeRoomActionIntent\(\)/);
  assert.match(diagnosticsSource, /roomFlowStage/);
});
