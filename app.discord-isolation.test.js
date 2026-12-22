const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = __dirname;
const appSource = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
const stylesSource = fs.readFileSync(path.join(ROOT, "styles.css"), "utf8");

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

function createGate(isDiscordMode, window) {
  const factory = new Function(
    "window",
    "Element",
    "isDiscordMode",
    `${extractFunctionSource("isDiscordBlockedDestination")}
     ${extractFunctionSource("guardDiscordEmbedNavigation")}
     return guardDiscordEmbedNavigation;`,
  );

  return { gate: factory(window, FakeElement, isDiscordMode), window };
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
  const { gate } = createGate(env.isDiscordMode, env.window);

  const themeRooms = createFakeAnchor({ href: "./player-b.html?view=vip&rooms=vvip" });
  const event = clickThrough(gate, themeRooms);

  assert.equal(event.defaultPrevented, false, "a web page must keep its ordinary links");
  assert.equal(event.propagationStopped, false);
});

test("a Discord embed keeps the Theme Rooms / VVIP chip working", () => {
  const env = createIsolationEnvironment({ search: "?discord=1" });
  const { gate } = createGate(env.isDiscordMode, env.window);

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
  const { gate } = createGate(env.isDiscordMode, env.window);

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
  const { gate } = createGate(env.isDiscordMode, env.window);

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

  const { gate } = createGate(themeRooms.isDiscordMode, themeRooms.window);
  const arenaNav = clickThrough(gate, createFakeAnchor({ href: "./index.html", inArenaNav: true }));
  assert.equal(arenaNav.defaultPrevented, true, "the theme page must not offer the main hall");

  // …while the way back to the Classic board keeps working.
  const backToBoard = clickThrough(gate, createFakeAnchor({ href: "./index.html" }));
  assert.equal(backToBoard.defaultPrevented, false);
});

/* ----------------------------------------------------------------- *
 * 3. Direct entry to the Classic sub-app, inside the isolated surface
 * ----------------------------------------------------------------- */

test("the Discord launch opens the Classic mode cards without the aggregator's series picker", () => {
  const openSource = extractFunctionSource("openUniverseHome");

  assert.match(openSource, /if \(isDiscordMode\(\)\) \{/);
  assert.match(openSource, /universeNav\.view = "cards";/);
  assert.match(openSource, /universeNav\.seriesId = "classic";/);
  // The web path is untouched: it still opens on the series root.
  assert.match(openSource, /universeNav\.view = "series";/);
  // And the launch decision still routes through the one lobby entry.
  assert.match(extractFunctionSource("startApp"), /openUniverseHome\(\);/);
});

test("the step from the Classic cards back up to the multi-series root is removed in the embed", () => {
  const renderSource = extractFunctionSource("renderUniverseHome");

  assert.match(renderSource, /isDiscordMode\(\) && view === "cards"/);
  assert.match(renderSource, /universeHomeBackButton\.hidden = view === "series" \|\| discordLockedToClassic;/);
});

/* ----------------------------------------------------------------- *
 * 4. The UI hiding rule
 * ----------------------------------------------------------------- */

test("body[data-discord-embed=true] hides the main-hall entries but keeps the Theme Rooms chip", () => {
  const rule = /body\[data-discord-embed="true"\]([^{]*)\{([^}]*)\}/.exec(
    stylesSource.slice(stylesSource.indexOf("body[data-discord-embed=\"true\"]")),
  );

  assert.ok(rule, "the isolation rule must be declared");
  assert.match(rule[1], /#open-universe-home-button/);
  assert.match(rule[1], /\.universe-arena-nav/);
  assert.match(rule[1], /\.universe-series-card:not\(\[data-series-id="classic"\]\)/);
  // The skin-switch nav itself is kept: hiding it would take the Theme Rooms chip away with it.
  assert.doesNotMatch(rule[1], /\.page-switcher/);
  assert.match(rule[2], /display:\s*none\s*!important;/);
});

test("the isolation rule keys off the embed marker, never off the resolved runtime kind", () => {
  const isolationBlock = stylesSource.slice(stylesSource.indexOf("body[data-discord-embed=\"true\"]"));

  assert.match(isolationBlock, /body\[data-discord-embed="true"\] #open-universe-home-button,/);
  assert.match(isolationBlock, /body\[data-discord-embed="true"\] \.universe-arena-nav,/);
  assert.doesNotMatch(isolationBlock, /data-discord-embed[^{]*data-runtime-kind/);
});
