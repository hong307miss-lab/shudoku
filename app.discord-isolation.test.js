const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

const ROOT = __dirname;
const appSource = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
const stylesSource = fs.readFileSync(path.join(ROOT, "styles.css"), "utf8");
const serverSource = fs.readFileSync(path.join(ROOT, "server.js"), "utf8");

// The same brace-matching extractor the other app.js suites use: it lifts one top-level function out
// of the bundle so a pure helper can run in isolation without booting the whole document.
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

const embedKey = /const DISCORD_EMBED_STORAGE_KEY = "([^"]+)"/.exec(appSource);

// The series-lock constants, read straight out of app.js so the suite is bound to the real values
// rather than to a copy that could quietly drift from them.
const lockedSeriesKey = /const LOCKED_SERIES_STORAGE_KEY = "([^"]+)"/.exec(appSource)[1];
const clientId = /const DISCORD_CLIENT_ID = "([^"]+)"/.exec(appSource)[1];
const appSeriesMapLiteral = /const DISCORD_APP_SERIES_MAP = Object\.freeze\((\{[\s\S]*?\})\);/.exec(appSource)[1];
const lockedSeriesAliasesLiteral = /const LOCKED_SERIES_ALIASES = Object\.freeze\((\{[\s\S]*?\})\);/.exec(appSource)[1];

/* ----------------------------------------------------------------- *
 * A minimal sandbox for the detector. It supplies exactly the globals
 * `isDiscordEmbed()` / `applyDiscordEmbedIsolation()` read, so one
 * browsing context (URL, host, frame nest, storage, runtime kind) can
 * be described declaratively and the real function source executed.
 * ----------------------------------------------------------------- */

function createIsolationEnvironment(overrides = {}) {
  const {
    search = "",
    hostname = "localhost",
    nested = false,
    kind = "web",
    stored = {},
  } = overrides;

  const storage = { ...stored };
  const state = { runtime: { kind } };
  const document = { body: { dataset: {} } };

  // A top-level page has `self === top`; a nested one has a distinct `top`.
  const self = {};
  const window = {
    location: {
      search,
      hostname,
      href: `https://${hostname}/index.html${search}`,
      origin: `https://${hostname}`,
    },
    sessionStorage: {
      getItem: (key) => (key in storage ? storage[key] : null),
      setItem: (key, value) => {
        storage[key] = String(value);
      },
      removeItem: (key) => {
        delete storage[key];
      },
    },
    self,
    top: nested ? { frameElement: {} } : self,
  };

  const factory = new Function(
    "window",
    "document",
    "state",
    "sessionStorageFallback",
    `const DISCORD_EMBED_STORAGE_KEY = ${JSON.stringify(embedKey[1])};
     ${extractFunctionSource("readSessionValue")}
     ${extractFunctionSource("writeSessionValue")}
     ${extractFunctionSource("removeSessionValue")}
     ${extractFunctionSource("isDiscordEmbed")}
     ${extractFunctionSource("isDiscordMode")}
     ${extractFunctionSource("applyDiscordEmbedIsolation")}
     return { isDiscordEmbed, isDiscordMode, applyDiscordEmbedIsolation };`,
  );

  const api = factory(window, document, state, {});

  return { ...api, window, document, state, storage };
}

class FakeElement {
  constructor(anchor) {
    this.anchor = anchor;
  }

  closest(selector) {
    return selector === "a[href]" ? this.anchor : null;
  }
}

function createFakeAnchor(options = {}) {
  const {
    href = "./index.html",
    target = "_self",
    rel = "",
    series = null,
    inArenaNav = false,
  } = options;

  return {
    href,
    target,
    rel,
    getAttribute: (name) => {
      if (name === "href") {
        return href;
      }

      if (name === "data-series-id") {
        return series;
      }

      return null;
    },
    closest: (selector) => (selector === ".universe-arena-nav" && inArenaNav ? { anchor: true } : null),
  };
}

function createGate(isDiscordMode, getLockedSeriesId, window) {
  const factory = new Function(
    "window",
    "Element",
    "isDiscordMode",
    "getLockedSeriesId",
    `${extractFunctionSource("isDiscordBlockedDestination")}
     ${extractFunctionSource("guardDiscordEmbedNavigation")}
     return guardDiscordEmbedNavigation;`,
  );

  return { gate: factory(window, FakeElement, isDiscordMode, getLockedSeriesId), window };
}

function clickThrough(gate, anchor) {
  const event = {
    target: anchor ? new FakeElement(anchor) : new FakeElement(null),
    defaultPrevented: false,
    propagationStopped: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    stopPropagation() {
      this.propagationStopped = true;
    },
  };

  gate(event);
  return event;
}

/* ----------------------------------------------------------------- *
 * A sandbox for the series lock. It runs the real `getLockedSeriesId()`
 * over a declarative browsing context (path, query, host, storage,
 * runtime kind, Application id), so every priority can be exercised in
 * isolation.
 * ----------------------------------------------------------------- */

function createSeriesLockEnvironment(overrides = {}) {
  const {
    pathname = "/index.html",
    search = "",
    hostname = "localhost",
    nested = false,
    kind = "web",
    stored = {},
    clientId: clientIdOverride = clientId,
  } = overrides;

  const storage = { ...stored };
  const state = { runtime: { kind } };
  const document = { body: { dataset: {} } };

  const self = {};
  const window = {
    location: {
      pathname,
      search,
      hostname,
      href: `https://${hostname}${pathname}${search}`,
      origin: `https://${hostname}`,
    },
    sessionStorage: {
      getItem: (key) => (key in storage ? storage[key] : null),
      setItem: (key, value) => {
        storage[key] = String(value);
      },
      removeItem: (key) => {
        delete storage[key];
      },
    },
    self,
    top: nested ? { frameElement: {} } : self,
  };

  const factory = new Function(
    "window",
    "document",
    "state",
    "sessionStorageFallback",
    `const DISCORD_EMBED_STORAGE_KEY = ${JSON.stringify(embedKey[1])};
     const LOCKED_SERIES_STORAGE_KEY = ${JSON.stringify(lockedSeriesKey)};
     const DISCORD_CLIENT_ID = ${JSON.stringify(clientIdOverride)};
     const DISCORD_APP_SERIES_MAP = Object.freeze(${appSeriesMapLiteral});
     const LOCKED_SERIES_ALIASES = Object.freeze(${lockedSeriesAliasesLiteral});
     ${extractFunctionSource("readSessionValue")}
     ${extractFunctionSource("writeSessionValue")}
     ${extractFunctionSource("removeSessionValue")}
     ${extractFunctionSource("isDiscordEmbed")}
     ${extractFunctionSource("normalizeLockedSeriesId")}
     ${extractFunctionSource("getLockedSeriesFromPath")}
     ${extractFunctionSource("getLockedSeriesId")}
     ${extractFunctionSource("applyLockedSeriesSurface")}
     return { normalizeLockedSeriesId, getLockedSeriesFromPath, getLockedSeriesId, applyLockedSeriesSurface };`,
  );

  const api = factory(window, document, state, {});

  return { ...api, window, document, state, storage };
}

/* ----------------------------------------------------------------- *
 * 1. The detection signal and the persisted marker
 * ----------------------------------------------------------------- */

test("every documented Discord embed signal is recognised", () => {
  const cases = [
    { label: "frame_id", overrides: { search: "?frame_id=abc" } },
    { label: "instance_id", overrides: { search: "?instance_id=abc" } },
    { label: "discord=1", overrides: { search: "?discord=1" } },
    { label: "embed=1", overrides: { search: "?embed=1" } },
    { label: "discordsays.com host", overrides: { hostname: "1234.discordsays.com" } },
    { label: "a nested browsing context", overrides: { nested: true } },
    { label: "the persisted marker", overrides: { stored: { [embedKey[1]]: "1" } } },
    { label: "a resolved SDK handshake", overrides: { kind: "discord" } },
  ];

  cases.forEach(({ label, overrides }) => {
    const env = createIsolationEnvironment(overrides);
    assert.equal(env.isDiscordEmbed(), true, `${label} must be recognised as an embed`);
    assert.equal(env.isDiscordMode(), true, `isDiscordMode() must mirror isDiscordEmbed() for ${label}`);
  });
});

test("an ordinary browser visit is never mistaken for an embed", () => {
  const env = createIsolationEnvironment({ hostname: "sudoku.example", search: "" });

  assert.equal(env.isDiscordEmbed(), false);
  assert.equal(env.isDiscordMode(), false);
  // A same-origin iframe would still count, so the plain case is the top-level one.
  assert.notEqual(env.window.self, undefined);
});

test("detecting an embed stamps the marker and the body attribute, and never does so on the web", () => {
  const embed = createIsolationEnvironment({ search: "?discord=1" });
  assert.equal(embed.applyDiscordEmbedIsolation(), true);
  assert.equal(embed.storage[embedKey[1]], "1", "the marker must be written to sessionStorage");
  assert.equal(embed.document.body.dataset.discordEmbed, "true");

  const web = createIsolationEnvironment({ hostname: "sudoku.example" });
  assert.equal(web.applyDiscordEmbedIsolation(), false);
  assert.equal(web.storage[embedKey[1]], undefined, "the web must not be stamped");
  assert.equal(web.document.body.dataset.discordEmbed, undefined);
});

test("the marker makes an internal refresh stay isolated even after the frame parameters are gone", () => {
  // The first document of the Activity carries the host query and stamps the marker…
  const launch = createIsolationEnvironment({ search: "?frame_id=abc&instance_id=def" });
  launch.applyDiscordEmbedIsolation();

  // …a later document of the same browsing context no longer carries it, but the marker survives.
  const refresh = createIsolationEnvironment({ stored: launch.storage, hostname: "sudoku.example" });
  assert.equal(refresh.isDiscordEmbed(), true);
  assert.equal(refresh.applyDiscordEmbedIsolation(), true);
});

test("the detector never writes the runtime kind, which still comes from ready() alone", () => {
  const source = extractFunctionSource("isDiscordEmbed");
  assert.doesNotMatch(source, /state\.runtime\.kind\s*=[^=]/);
  assert.doesNotMatch(source, /navigator\.userAgent|innerWidth|innerHeight/);

  // And the isolation hook is what the runtime paths call, so the kind is still assigned only there.
  const initSource = extractFunctionSource("initRuntimeEnvironment");
  assert.match(initSource, /applyDiscordEmbedIsolation\(\);/);
});

/* ----------------------------------------------------------------- *
 * 2. The navigation gate — the comparison the requirement asks for
 * ----------------------------------------------------------------- */

test("the web shows the site nav and its links behave normally", () => {
  const env = createIsolationEnvironment({ hostname: "sudoku.example" });
  const { gate } = createGate(env.isDiscordMode, () => "classic", env.window);

  const themeRooms = createFakeAnchor({ href: "./player-b.html?view=vip&rooms=vvip" });
  const event = clickThrough(gate, themeRooms);

  assert.equal(event.defaultPrevented, false, "a web page must keep its ordinary links");
  assert.equal(event.propagationStopped, false);
});

test("a Discord embed keeps the Theme Rooms / VVIP chip working", () => {
  const env = createIsolationEnvironment({ search: "?discord=1" });
  const { gate } = createGate(env.isDiscordMode, () => "classic", env.window);

  // The skin switch repaints the Classic board and never leaves the sub-app, so it must survive.
  const themeRooms = clickThrough(gate, createFakeAnchor({ href: "./player-b.html?view=vip&rooms=vvip" }));
  assert.equal(themeRooms.defaultPrevented, false, "the Theme Rooms chip must keep working");
  assert.equal(themeRooms.propagationStopped, false);

  // The Classic lobby chip is this sub-app's own lobby, so it stays too.
  const lobby = clickThrough(gate, createFakeAnchor({ href: "./index.html" }));
  assert.equal(lobby.defaultPrevented, false, "the Classic lobby chip must keep working");
});

test("a Discord embed shuts the main-hall entries, sibling series, new tabs and off-origin links", () => {
  const env = createIsolationEnvironment({ search: "?discord=1" });
  const { gate } = createGate(env.isDiscordMode, () => "classic", env.window);

  // The aggregator's own Classic-rooms nav is a second copy of the site's page links.
  const arenaNav = clickThrough(gate, createFakeAnchor({ href: "./index.html", inArenaNav: true }));
  assert.equal(arenaNav.defaultPrevented, true, "the aggregator's rooms nav must be shut");
  assert.equal(arenaNav.propagationStopped, true);

  // A card that opens a sibling series is another game of the main site.
  const siblingSeries = clickThrough(gate, createFakeAnchor({ href: "./index.html", series: "shape" }));
  assert.equal(siblingSeries.defaultPrevented, true, "a sibling series card must be shut");

  // The Classic card itself is this very sub-app and stays.
  const classicSeries = clickThrough(gate, createFakeAnchor({ href: "./index.html", series: "classic" }));
  assert.equal(classicSeries.defaultPrevented, false, "the Classic card is the sub-app itself");

  // An outbound link that opens a new tab is the store-review case.
  const newTab = clickThrough(gate, createFakeAnchor({ href: "https://example.com", target: "_blank" }));
  assert.equal(newTab.defaultPrevented, true, "a target=_blank jump must be blocked");

  // And a plain cross-origin link, even without target=_blank.
  const crossOrigin = clickThrough(gate, createFakeAnchor({ href: "https://example.com/game" }));
  assert.equal(crossOrigin.defaultPrevented, true, "an off-origin link must be blocked");
});

test("a Discord embed leaves an ordinary in-document control alone", () => {
  const env = createIsolationEnvironment({ search: "?embed=1" });
  const { gate } = createGate(env.isDiscordMode, () => "classic", env.window);

  const internal = clickThrough(gate, createFakeAnchor({ href: "#universe-home" }));
  assert.equal(internal.defaultPrevented, false, "an in-document anchor must keep working");
});

test("the Theme Rooms / VVIP document keeps the marker, so its main-hall entries stay shut", () => {
  // The launch document carries the host parameters and stamps the marker…
  const launch = createIsolationEnvironment({ search: "?frame_id=abc&instance_id=def" });
  launch.applyDiscordEmbedIsolation();

  // …and the Theme Rooms document, reached without them, still reads the marker as isolated.
  const themeRooms = createIsolationEnvironment({ stored: launch.storage, hostname: "sudoku.example" });
  assert.equal(themeRooms.isDiscordEmbed(), true);

  const { gate } = createGate(themeRooms.isDiscordMode, () => "classic", themeRooms.window);
  const arenaNav = clickThrough(gate, createFakeAnchor({ href: "./index.html", inArenaNav: true }));
  assert.equal(arenaNav.defaultPrevented, true, "the theme page must not offer the main hall");

  // …while the way back to the Classic board keeps working.
  const backToBoard = clickThrough(gate, createFakeAnchor({ href: "./index.html" }));
  assert.equal(backToBoard.defaultPrevented, false);
});

/* ----------------------------------------------------------------- *
 * 3. Direct entry to the locked sub-app, inside the isolated surface
 * ----------------------------------------------------------------- */

test("a locked launch opens the locked series' mode cards without the aggregator's series picker", () => {
  const openSource = extractFunctionSource("openUniverseHome");

  assert.match(openSource, /const lockedSeriesId = getLockedSeriesId\(\);/);
  assert.match(openSource, /if \(lockedSeriesId\) \{/);
  assert.match(openSource, /universeNav\.view = "cards";/);
  assert.match(openSource, /universeNav\.seriesId = lockedSeriesId;/);
  // The web path is untouched: it still opens on the series root.
  assert.match(openSource, /universeNav\.view = "series";/);
  // And the launch decision still routes through the one lobby entry.
  assert.match(extractFunctionSource("startApp"), /openUniverseHome\(\);/);
});

test("the step from a locked series' cards back up to the multi-series root is removed", () => {
  const renderSource = extractFunctionSource("renderUniverseHome");

  assert.match(renderSource, /Boolean\(getLockedSeriesId\(\)\) && view === "cards"/);
  assert.match(renderSource, /universeHomeBackButton\.hidden = view === "series" \|\| lockedBuildAtCards;/);
});

/* ----------------------------------------------------------------- *
 * 4. The UI hiding rules
 * ----------------------------------------------------------------- */

test("the Home chip is hidden only inside the embed, while the lock hides the sibling series cards", () => {
  const ruleStart = stylesSource.indexOf('body[data-discord-embed="true"] #open-universe-home-button');
  const rule = stylesSource.slice(ruleStart, stylesSource.indexOf("}", ruleStart) + 1);

  assert.ok(ruleStart >= 0, "the isolation rule must be declared");
  assert.match(rule, /#open-universe-home-button/);
  assert.match(rule, /\.universe-series-card:not\(\[data-series-id="classic"\]\)/);
  assert.match(rule, /\[data-locked-series="shape"\]/);
  assert.match(rule, /\[data-locked-series="dimension"\]/);
  // The skin-switch nav itself is kept: hiding it would take the Theme Rooms chip away with it.
  assert.doesNotMatch(rule, /\.page-switcher/);
  assert.match(rule, /display:\s*none\s*!important;/);
});

test("the isolation rules key off the DOM markers, never off the resolved runtime kind", () => {
  // The Home chip is shut by the embed marker alone. A locked open-web visit — `/classic`,
  // `/shape`, `/3d` or `?series=` — still keeps its way back to the Universe hall.
  assert.match(stylesSource, /body\[data-discord-embed="true"\] #open-universe-home-button/);
  assert.doesNotMatch(stylesSource, /body\[data-locked-series\] #open-universe-home-button/);

  // The embed's own rooms nav is shut under the embed marker.
  const embedRule = stylesSource.slice(
    stylesSource.indexOf('body[data-discord-embed="true"] .universe-arena-nav'),
  );
  assert.match(embedRule, /body\[data-discord-embed="true"\] \.universe-arena-nav/);
  assert.doesNotMatch(embedRule, /data-discord-embed[^{]*data-runtime-kind/);
});

/* ----------------------------------------------------------------- *
 * 5. The series lock — URL parameter, Application id, embed default
 * ----------------------------------------------------------------- */

test("the ?series= parameter locks the named series and records it", () => {
  const cases = [
    { value: "classic", expected: "classic" },
    { value: "shape", expected: "shape" },
    { value: "3d", expected: "dimension" },
    { value: "dimension", expected: "dimension" },
    { value: "CLASSIC", expected: "classic" },
  ];

  cases.forEach(({ value, expected }) => {
    const env = createSeriesLockEnvironment({ search: `?series=${value}` });

    assert.equal(env.getLockedSeriesId(), expected, `?series=${value} must lock ${expected}`);
    assert.equal(env.storage[lockedSeriesKey], expected, "the lock must be recorded for later documents");
  });
});

test("the lock survives an in-app navigation that drops the query string", () => {
  const launch = createSeriesLockEnvironment({ search: "?series=shape" });
  assert.equal(launch.getLockedSeriesId(), "shape");

  // The next document of the same browsing context no longer carries `?series=`.
  const next = createSeriesLockEnvironment({ stored: launch.storage, hostname: "sudoku.example" });
  assert.equal(next.getLockedSeriesId(), "shape");
});

test("an unknown ?series= value is ignored rather than pinning the app to nothing", () => {
  const env = createSeriesLockEnvironment({ search: "?series=triangle", hostname: "sudoku.example" });

  assert.equal(env.getLockedSeriesId(), null);
  assert.equal(env.storage[lockedSeriesKey], undefined);
});

test("the registered Discord Application locks its series even without a URL parameter", () => {
  const env = createSeriesLockEnvironment({ search: "?discord=1" });

  assert.equal(env.getLockedSeriesId(), "classic");
});

test("the URL parameter outranks the Application map, which outranks the embed default", () => {
  const byUrl = createSeriesLockEnvironment({ search: "?discord=1&series=shape" });
  assert.equal(byUrl.getLockedSeriesId(), "shape", "an explicit parameter must win");

  const byStore = createSeriesLockEnvironment({
    search: "?discord=1",
    stored: { [lockedSeriesKey]: "dimension" },
  });
  assert.equal(byStore.getLockedSeriesId(), "dimension", "a recorded lock must outrank the map");

  const byDefault = createSeriesLockEnvironment({ search: "?embed=1" });
  assert.equal(byDefault.getLockedSeriesId(), "classic", "any other embed defaults to Classic");
});

test("an unknown Application id falls through to the embed default, not the map", () => {
  const env = createSeriesLockEnvironment({ search: "?discord=1", clientId: "0000000000000000000" });

  assert.equal(env.getLockedSeriesId(), "classic");
});

test("an ordinary web visit is left unlocked, so every series stays on offer", () => {
  const env = createSeriesLockEnvironment({ hostname: "sudoku.example" });

  assert.equal(env.getLockedSeriesId(), null);
});

test("applyLockedSeriesSurface stamps the lock on the body and clears it on the open web", () => {
  const locked = createSeriesLockEnvironment({ search: "?series=classic" });
  assert.equal(locked.applyLockedSeriesSurface(), "classic");
  assert.equal(locked.document.body.dataset.lockedSeries, "classic");

  const web = createSeriesLockEnvironment({ hostname: "sudoku.example" });
  assert.equal(web.applyLockedSeriesSurface(), null);
  assert.equal(web.document.body.dataset.lockedSeries, undefined);
});

test("the embed navigation gate lets the locked series through and shuts the others", () => {
  const env = createIsolationEnvironment({ search: "?discord=1" });
  // The build is locked to Shape, so the Shape card is its own game and Classic is the sibling.
  const { gate } = createGate(env.isDiscordMode, () => "shape", env.window);

  const lockedSeries = clickThrough(gate, createFakeAnchor({ href: "./index.html", series: "shape" }));
  assert.equal(lockedSeries.defaultPrevented, false, "the locked series must stay reachable");

  const sibling = clickThrough(gate, createFakeAnchor({ href: "./index.html", series: "classic" }));
  assert.equal(sibling.defaultPrevented, true, "every other series is a door out of the sub-app");
  assert.equal(sibling.propagationStopped, true);
});

test("the reusable isolation surface exposes the series lock", () => {
  const exportBlock = appSource.slice(appSource.indexOf("window.SUDOKU_DISCORD_ISOLATION"));

  assert.match(exportBlock, /getLockedSeriesId,/);
  assert.match(exportBlock, /applyLockedSeriesSurface,/);
  assert.match(exportBlock, /LOCKED_SERIES_STORAGE_KEY,/);
});

/* ----------------------------------------------------------------- *
 * 6. The short series paths — one shareable link per game
 * ----------------------------------------------------------------- */

test("a short series path locks its series and records it, with or without the trailing slash", () => {
  const cases = [
    { pathname: "/classic", expected: "classic" },
    { pathname: "/classic/", expected: "classic" },
    { pathname: "/shape", expected: "shape" },
    { pathname: "/shape/", expected: "shape" },
    { pathname: "/3d", expected: "dimension" },
    { pathname: "/3d/", expected: "dimension" },
    { pathname: "/dimension", expected: "dimension" },
    { pathname: "/CLASSIC", expected: "classic" },
  ];

  cases.forEach(({ pathname, expected }) => {
    const env = createSeriesLockEnvironment({ pathname, hostname: "sudoku.example" });

    assert.equal(env.getLockedSeriesId(), expected, `${pathname} must lock ${expected}`);
    assert.equal(
      env.storage[lockedSeriesKey],
      expected,
      "the lock must be recorded so the next document keeps it",
    );
  });
});

test("any document served under a short path carries the same lock", () => {
  const env = createSeriesLockEnvironment({ pathname: "/shape/player-b.html", hostname: "sudoku.example" });

  assert.equal(env.getLockedSeriesId(), "shape");
});

test("the short path's lock survives the navigation back to the site root", () => {
  const launch = createSeriesLockEnvironment({ pathname: "/3d", hostname: "sudoku.example" });
  assert.equal(launch.getLockedSeriesId(), "dimension");

  // The sibling documents live at the root, so the next document carries neither the path nor a query.
  const next = createSeriesLockEnvironment({ stored: launch.storage, hostname: "sudoku.example" });
  assert.equal(next.getLockedSeriesId(), "dimension");
});

test("the root path and the ordinary documents are never mistaken for a short path", () => {
  ["/", "/index.html", "/lobby-b.html", "/player-b.html"].forEach((pathname) => {
    const env = createSeriesLockEnvironment({ pathname, hostname: "sudoku.example" });

    assert.equal(env.getLockedSeriesId(), null, `${pathname} must stay unlocked on the open web`);
    assert.equal(env.storage[lockedSeriesKey], undefined, `${pathname} must not record a lock`);
  });
});

test("?series= outranks the short path, which outranks an already recorded lock", () => {
  const byQuery = createSeriesLockEnvironment({ pathname: "/shape", search: "?series=classic" });
  assert.equal(byQuery.getLockedSeriesId(), "classic", "an explicit parameter must win");

  const byPath = createSeriesLockEnvironment({
    pathname: "/shape",
    stored: { [lockedSeriesKey]: "classic" },
    hostname: "sudoku.example",
  });
  assert.equal(byPath.getLockedSeriesId(), "shape", "a shared link must beat a stale lock");
});

test("a short path inside Discord resolves to the series it names, not the Application default", () => {
  const env = createSeriesLockEnvironment({ pathname: "/shape", search: "?discord=1" });

  assert.equal(env.getLockedSeriesId(), "shape");
});

test("returning Home rewrites the URL to the aggregator's entry, releasing every URL-borne lock", () => {
  const factory = new Function(
    "window",
    `const LOCKED_SERIES_ALIASES = Object.freeze(${lockedSeriesAliasesLiteral});
     ${extractFunctionSource("normalizeLockedSeriesId")}
     ${extractFunctionSource("resetUniverseLockUrl")}
     return resetUniverseLockUrl;`,
  );

  const cases = [
    { href: "https://sudoku.example/classic", expected: "/" },
    { href: "https://sudoku.example/classic/", expected: "/" },
    { href: "https://sudoku.example/3d", expected: "/" },
    // A sub-path and the remaining query survive; only the lock's mount segment goes.
    { href: "https://sudoku.example/shape/player-b.html?view=vip", expected: "/player-b.html?view=vip" },
    // `?series=` is the other lock source: the parameter is dropped, the document is not.
    { href: "https://sudoku.example/index.html?series=classic", expected: "/index.html" },
    { href: "https://sudoku.example/3d?series=shape&roomId=7", expected: "/?roomId=7" },
    // An already-open aggregator entry is left alone.
    { href: "https://sudoku.example/", expected: "/" },
    { href: "https://sudoku.example/index.html", expected: "/index.html" },
  ];

  cases.forEach(({ href, expected }) => {
    let rewritten = null;
    const window = {
      location: { href },
      history: {
        replaceState: (_state, _title, next) => {
          rewritten = next;
        },
      },
    };

    factory(window)();
    assert.equal(rewritten, expected, `${href} must return to ${expected}`);
  });
});

test("the Home chip releases the lock before the lobby re-derives it", () => {
  const bindSource = extractFunctionSource("bindAppEvents");
  const handlerStart = bindSource.indexOf("openUniverseHomeButton?.addEventListener");
  const handler = bindSource.slice(handlerStart, bindSource.indexOf("});", handlerStart) + 3);

  assert.ok(handlerStart >= 0, "the Home chip must be bound");
  assert.match(handler, /removeSessionValue\(LOCKED_SERIES_STORAGE_KEY\);/);
  assert.match(handler, /resetUniverseLockUrl\(\);/);
  assert.match(handler, /applyLockedSeriesSurface\(\);/);
  assert.match(handler, /openUniverseHome\(\);/);
  // The store and the URL are cleared first: `openUniverseHome()` reads the lock back from both, so
  // releasing it afterwards would re-pin the lobby one level deeper.
  assert.ok(
    handler.indexOf("removeSessionValue(LOCKED_SERIES_STORAGE_KEY)") < handler.indexOf("openUniverseHome()"),
    "the lock must be released before the lobby opens",
  );
});

/* ----------------------------------------------------------------- *
 * 7. Serving the short paths — a mount, never a redirect
 * ----------------------------------------------------------------- */

const seriesPrefixLiteral = /const SERIES_PATH_PREFIXES = new Set\((\[[^\]]*\])\)/.exec(serverSource)[1];

test("only a whole leading segment counts as a series mount", () => {
  const strip = new Function(
    "SERIES_PATH_PREFIXES",
    `${extractFunctionSource("stripSeriesPathPrefix", serverSource)}
     return stripSeriesPathPrefix;`,
  )(new Set(JSON.parse(seriesPrefixLiteral)));

  assert.equal(strip("/classic"), "/");
  assert.equal(strip("/classic/"), "/");
  assert.equal(strip("/CLASSIC/app.js"), "/app.js");
  assert.equal(strip("/3d/api/health"), "/api/health");
  assert.equal(strip("/dimension/"), "/");

  // A path that merely begins with an alias' letters is a real path and must survive untouched.
  assert.equal(strip("/shape-sudoku/shape-shift-easy/ui/index.html"), "/shape-sudoku/shape-shift-easy/ui/index.html");
  assert.equal(strip("/index.html"), "/index.html");
  assert.equal(strip("/"), "/");
});

function startStaticServer(t) {
  const port = 3900 + Math.floor(Math.random() * 600);
  const child = spawn(process.execPath, ["server.js"], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), HOST: "127.0.0.1" },
    stdio: "ignore",
  });

  t.after(() => {
    child.kill("SIGTERM");
  });

  return port;
}

async function waitForStaticServer(port) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/health`);

      if (response.ok) {
        return true;
      }
    } catch {
      // still booting
    }

    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  return false;
}

test("every short path serves the entry document itself, without a redirect", async (t) => {
  const port = startStaticServer(t);
  assert.ok(await waitForStaticServer(port), "the local server must come up");

  const paths = ["/classic", "/classic/", "/shape", "/shape/", "/3d", "/3d/", "/dimension", "/dimension/"];

  for (const path of paths) {
    const response = await fetch(`http://127.0.0.1:${port}${path}`);
    const body = await response.text();

    assert.equal(response.status, 200, `${path} must answer 200`);
    assert.equal(new URL(response.url).pathname, path, `${path} must not be redirected away`);
    assert.match(response.headers.get("content-type") || "", /text\/html/, `${path} must be the document`);
    assert.match(body, /Discord Sudoku Prototype/, `${path} must serve index.html`);
  }
});

test("the assets of a short path are served from the root with their own content types", async (t) => {
  const port = startStaticServer(t);
  assert.ok(await waitForStaticServer(port), "the local server must come up");

  const cases = [
    { path: "/classic/styles.css", type: /text\/css/ },
    { path: "/classic/app.js", type: /javascript/ },
    { path: "/shape/vendor/discord-runtime-loader.js", type: /javascript/ },
    { path: "/3d/assets/universe/universe-home.webp", type: /image\/webp/ },
  ];

  for (const { path, type } of cases) {
    const response = await fetch(`http://127.0.0.1:${port}${path}`);

    assert.equal(response.status, 200, `${path} must be served, not 404`);
    assert.match(response.headers.get("content-type") || "", type, `${path} must keep its own MIME type`);
  }
});

test("the API answers under a short path too, so the mounted document keeps working", async (t) => {
  const port = startStaticServer(t);
  assert.ok(await waitForStaticServer(port), "the local server must come up");

  const response = await fetch(`http://127.0.0.1:${port}/classic/api/health`);
  const payload = await response.json();

  assert.equal(response.status, 200, "the mounted API path must reach the real handler");
  assert.equal(typeof payload.leaderboard, "object");
  assert.equal(typeof payload.discordAuth, "object");
});
