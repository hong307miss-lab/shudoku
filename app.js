const DISCORD_CLIENT_ID = "1541798952150499349";
const DISCORD_READY_TIMEOUT_MS = 8000;
const DISCORD_AUTH_STORAGE_KEY = "discord-sudoku-discord-auth-v1";
// Marks the browsing context of one Discord Activity launch. It lives in sessionStorage because that
// store survives every in-app page jump and dies with the Activity, which is exactly the difference
// between "the player moved from the Lobby to the VIP Room" and "the player reopened the Activity".
const ACTIVITY_SESSION_STORAGE_KEY = "discord-sudoku-activity-session-v1";
// Counts the documents this browsing context has loaded. The real Discord host cannot be instrumented
// from the outside, so this is the only way the diagnostic panel can tell "the first document of the
// Activity" apart from "a later document reached by a full-page navigation" - the exact distinction
// the cross-page layout failure lives in. Like `ACTIVITY_SESSION_STORAGE_KEY` it lives in
// sessionStorage and is never read by the runtime decision.
const ACTIVITY_PAGE_LOAD_STORAGE_KEY = "discord-sudoku-activity-page-loads-v1";
// The host-provided Activity instance id (`instance_id`, exposed by the SDK as `instanceId`) of the
// launch this browsing context last saw. Discord regenerates the id when the Activity is launched
// again from the channel and keeps it when the already-running Activity is reloaded, so comparing
// the stored id with the current one is the one host-supplied signal that separates "the player
// reopened the Activity" from "the player refreshed it". sessionStorage on its own cannot: the host
// may keep the same browsing context alive across a close and reopen, which is exactly how a stale
// Coop / Versus board used to greet a brand-new launch.
const ACTIVITY_INSTANCE_STORAGE_KEY = "discord-sudoku-activity-instance-v1";
// The isolation marker of a Discord embed. It is a plain flag rather than a re-derivation of the
// host signals on purpose: the isolation rules have to hold for the whole browsing context, and an
// internal refresh or an in-app view swap must never be able to drop the marker and re-expose the
// public site chrome. sessionStorage is exactly the store that survives those two and dies with the
// Activity, the same reasoning that puts the Activity session marker there.
const DISCORD_EMBED_STORAGE_KEY = "discord_embed";
// The one Sudoku series a *locked* build is pinned to. A locked build is either a dedicated Discord
// Activity (traditional / shape / 3D Sudoku, each its own Application) or any launch that carries an
// explicit `?series=`. Like the embed marker it lives in sessionStorage, so an in-app navigation that
// drops the query string cannot release the lock, and it dies with the Activity.
const LOCKED_SERIES_STORAGE_KEY = "locked_series";
// Which series each Discord Application serves, keyed by the Application (Client) ID the build was
// launched as. That id is the one signal that survives a URL carrying no parameters at all, which is
// exactly the case the lock exists for. The first release ships the Classic Activity; the Shape and
// 3D apps are added here as their own Application IDs exist, and nothing else in the routing changes.
const DISCORD_APP_SERIES_MAP = Object.freeze({
  "1541798952150499349": "classic",
});
// The spellings the `?series=` parameter and the short series paths accept, normalized to the
// registry's own `seriesId`. `3d` is the public name of the third series; `dimension` is its
// registry id.
const LOCKED_SERIES_ALIASES = Object.freeze({
  classic: "classic",
  shape: "shape",
  "3d": "dimension",
  dimension: "dimension",
});
// The three nav destinations. On the open web they are three real documents; inside a Discord
// Activity they are three views of the one document that already holds a resolved SDK session. A
// full-page jump is the single operation the real host cannot be trusted to survive, so the Activity
// never performs one — see `switchPageView()`.
const PAGE_VIEW_LOBBY = "lobby";
const PAGE_VIEW_VIP = "vip";
const PAGE_VIEW_VVIP = "vvip";
const ROOM_LINK_PARAM = "roomId";
const ROOM_CLIENT_ID_KEY = "discord-sudoku-room-client-id-v1";
const ROOM_JOINED_AT_KEY = "discord-sudoku-room-joined-at-v1";
const ROOM_OPERATOR_KEY = "discord-sudoku-room-operator-v1";
const ROOM_CONTEXT_KEY = "discord-sudoku-room-context-v1";
const ROOM_NAV_INTENT_KEY = "discord-sudoku-room-nav-intent-v1";
// The room the player asked for, recorded before the Discord authorization round-trip starts.
//
// This is a different thing from `ROOM_NAV_INTENT_KEY`: that one carries a room the player is
// *already in* across an in-app view jump, while this one carries the *request* that produced it.
// The distinction matters because the authorization step is the single part of the multiplayer flow
// that can hand the Activity a brand-new document — the OAuth round-trip is the host's navigation,
// not ours — and a request that only lived in the promise chain was destroyed by that reload, which
// is why the player finished authorizing and landed back on the room picker.
//
// It holds the player's own room parameters and nothing else: no authorization code, no access
// token, no session token, no Discord user data. It expires on its own and is dropped the moment the
// action resolves, fails, or the player changes their mind.
const ROOM_ACTION_INTENT_KEY = "discord-sudoku-room-action-intent-v1";
const ROOM_ACTION_INTENT_TTL_MS = 120_000;
const VIP_THEME_STORAGE_KEY = "discord-sudoku-vip-theme-v1";
const RANKED_PLAYER_NAME_STORAGE_KEY = "discord-sudoku-ranked-player-name-v1";
const DEFAULT_VIP_THEME = "retro";
const ROOM_CONTEXT_TTL_MS = 45_000;
const ROOM_PROTOCOL_VERSION = 3;
let appBootstrapped = false;
// Event wiring is a property of the document, not of the game: it is bound once the runtime is
// resolved, even on the first Lobby where no mode has been picked and `bootstrap()` never runs.
let appEventsBound = false;
let sharedStateSyncPromise = Promise.resolve();
let isApplyingRemoteState = false;
let sharedRevision = 0;
let roomCellRequestSeq = 0;
let roundEffectSweepId = null;
let freezeCountdownTickId = null;
// Classic Arcade (Versus powerups). Hotkey order is the array order: 1 Ink Bomb, 2 Earthquake,
// 3 Freeze Lock, 4 Shield.
const ARCADE_TOOLS = Object.freeze(["ink_bomb", "earthquake", "freeze_lock", "shield"]);
// The letter row for the same four tools, in the same order. Unlike the 1-4 digits — which have to
// yield the number row to cell entry and so only fire while no cell is selected — Q/W/E/R are
// unambiguous power-ups, so they work even with a cell selected. That is what makes a mid-fill
// counter-attack possible.
const ARCADE_TOOL_HOTKEYS = Object.freeze({
  q: "ink_bomb",
  w: "earthquake",
  e: "freeze_lock",
  r: "shield",
});
const ARCADE_TOOL_LABELS = Object.freeze({
  ink_bomb: "Ink Bomb",
  earthquake: "Earthquake",
  freeze_lock: "Freeze Lock",
  shield: "Shield",
});
const ARCADE_BANNER_TTL_MS = 3200;
let arcadeRequestSeq = 0;
let arcadeCastPending = false;
// The board FX currently on screen, keyed by the live hit. It is rebuilt only when that key changes,
// so a periodic re-render can never restart an ink splat or a shake mid-flight.
let arcadeFxSignature = "";
// The last Shield block effect id whose defender banner / shatter FX were already played, so a
// periodic re-render never re-fires the block animation while the effect is still live.
let arcadeShieldBlockSignature = "";
// Effect ids already turned into a sound, so one broadcast is heard once. It is pruned against the
// live effect list on every pass, which keeps it bounded by the effects actually on screen.
const arcadeHeardEffectIds = new Set();
let arcadeBannerToken = 0;
let arcadeAudioContext = null;
let sessionStorageFallback = {};
let discordSdk = null;
// The `ready()` promise is kept so a handshake that outlives the timeout can still promote the
// surface once it lands, instead of dropping the Activity back to the web layout for the session.
let discordReadyHandshake = null;
// A nav-chip click that lands before the handshake settles has no handler yet, so the anchor's
// default would load a whole document. The intent is held here and replayed once the launch
// decision has run — see `guardActivityNavClick()` and `applyPendingNavIntent()`.
let pendingNavViewIntent = null;
let roomSocket = null;
let roomSocketReadyPromise = null;
let roomReconnectPending = false;
// One `room:leave` per seat. Exit is a real button and can be clicked twice before the first
// request is answered; a second release would race the first snapshot and ask the server to give up
// a seat it may already have handed to somebody else. The in-flight request is shared instead.
let pendingRoomLeave = null;
// One authorization round-trip per Activity, shared by every caller that needs it. Without this a
// second room request that arrives while the OAuth page is still open used to start a *second*
// authorization, which is exactly the "one click, two authorization prompts" failure.
let discordAuthInFlightPromise = null;
// Where the multiplayer chain currently is, for the diagnostics panel only. Nothing reads it back:
// it exists so the real host can say whether the flow stopped in authorization, in the socket
// handshake, or waiting for the server, instead of collapsing all three into one error string.
let roomFlowStage = "idle";
const puzzleSolutionCache = new Map();

function getRoomJoinCode() {
  const params = new URLSearchParams(window.location.search);
  const roomCode = params.get(ROOM_LINK_PARAM) || params.get("room");
  return /^[a-z0-9_-]{1,64}$/i.test(roomCode || "") ? roomCode : "";
}

function getRoomJoinPassword() {
  const password = new URLSearchParams(window.location.search).get("password");
  return typeof password === "string" ? password.trim().slice(0, 32) : "";
}

function getRoomJoinMode() {
  return getRoomJoinCode() ? "manual" : "";
}

function getRoomMatchMode() {
  return state.gameMode === "versus" ? "versus" : "coop";
}

function revealDiscordActivitySurface() {
  document.body.classList.remove("discord-pending");
  // An inline `background-color` outranks every stylesheet rule, so the hard-coded white that used
  // to live here beat `body[data-vvip-theme] { background-color: var(--bg) }` and no VVIP room
  // could ever paint its own base colour. `body` already declares `background: var(--bg)`.
  document.body.style.removeProperty("background-color");
}

function bootstrapOnce() {
  if (appBootstrapped) {
    return;
  }

  appBootstrapped = true;
  bootstrap();
}

function getDiscordSdkConstructor() {
  return window.DiscordSDK || window.Discord?.DiscordSDK || null;
}

/**
 * Resolves the Discord Activity SDK constructor.
 *
 * The vendored loader (`./vendor/discord-runtime-loader.js`) starts an ESM import of
 * `@discord/embedded-app-sdk` and exposes the pending promise on the page. Awaiting it here
 * keeps the runtime decision inside app.js: `isLikelyDiscordFrame()` still only gates *loading*
 * the SDK, while `state.runtime.kind = "discord"` is only set after `discordSdk.ready()` resolves.
 */
async function resolveDiscordSdkConstructor() {
  const pendingSdk = window.__DISCORD_SDK_PROMISE__;

  if (pendingSdk && typeof pendingSdk.then === "function") {
    state.runtime.sdkModule = "loading";

    try {
      // Bounded exactly like the `ready()` race below. The startup mask cannot be lifted until the
      // runtime is resolved, so an SDK import that never answers would leave the Activity on the
      // mask for good; the timeout turns that into the same safe web fallback a failed import gets.
      const resolved = await Promise.race([
        pendingSdk,
        new Promise((_, reject) => {
          window.setTimeout(
            () => reject(new Error("Discord Activity SDK module load timed out")),
            DISCORD_READY_TIMEOUT_MS,
          );
        }),
      ]);

      if (resolved) {
        state.runtime.sdkModule = "loaded";
        state.runtime.sdkLibrary = "available";
        return resolved;
      }

      state.runtime.sdkModule = "loaded (empty export)";
    } catch (error) {
      state.runtime.sdkModule = `failed (${error?.name || "Error"})`;
      console.warn("Discord Activity SDK module failed to resolve.", error);
    }
  } else {
    // No host signal at all: the vendored loader never even started the same-origin ESM import.
    state.runtime.sdkModule = "not requested (no host signal)";
  }

  const globalConstructor = getDiscordSdkConstructor();
  state.runtime.sdkLibrary = globalConstructor ? "available (global)" : "missing";
  return globalConstructor;
}

/**
 * Host signals for "this page is running inside a Discord Activity frame".
 *
 * These are deliberately *not* the runtime decision. They only decide whether it is worth fetching
 * the SDK and whether a failed handshake should be reported rather than swallowed. Only a resolved
 * `discordSdk.ready()` may ever set `state.runtime.kind = "discord"`.
 *
 * Keep this list byte-for-byte equivalent to `isLikelyDiscordHost()` in
 * `./vendor/discord-runtime-loader.js`. That loader already decided whether to download the SDK
 * from exactly these signals, so any divergence here silently desynchronises the two halves of the
 * same check.
 */
function getDiscordHostSignals() {
  const hostname = window.location.hostname || "";
  const search = window.location.search || "";
  const referrer = document.referrer || "";

  return {
    hostname: hostname || "(none)",
    byHostname: hostname.includes("discordsays.com") || hostname.includes("discordapp.net"),
    byQueryParam: search.includes("frame_id=") || search.includes("instance_id="),
    byReferrer: referrer.includes("discord.com") || referrer.includes("discordsays.com"),
    sdkLoaderStarted: Boolean(window.__DISCORD_SDK_PROMISE__),
  };
}

function isLikelyDiscordFrame() {
  const signals = getDiscordHostSignals();
  return signals.byHostname || signals.byQueryParam || signals.byReferrer;
}

/**
 * The isolation signal for a Discord embed, and the reusable entry point every sibling Sudoku
 * Activity (the future Shape / Dimension builds) can call.
 *
 * This is deliberately wider than `isLikelyDiscordFrame()`. That one only decides whether fetching
 * the SDK is worth attempting; the isolation below is a *safety* property that has to hold even
 * when the handshake is slow, fails, or never starts, so it also honours the explicit
 * `discord=1` / `embed=1` opt-in, a nested browsing context, and the persisted marker. Like the
 * frame gate it never writes `state.runtime.kind`: the kind still comes from a resolved `ready()`
 * alone, and the `kind` is only *read* here as one more signal that the embed already succeeded.
 */
function isDiscordEmbed() {
  const search = window.location.search || "";

  // The host-supplied frame parameters are the strongest URL signal: a real Activity iframe always
  // carries them, and the vendored SDK refuses to boot without them.
  if (search.includes("frame_id=") || search.includes("instance_id=")) {
    return true;
  }

  const params = new URLSearchParams(search);

  if (params.get("discord") === "1" || params.get("embed") === "1") {
    return true;
  }

  if ((window.location.hostname || "").includes("discordsays.com")) {
    return true;
  }

  // A nested browsing context is structural proof of an embed: a top-level page can never have a
  // distinct `self` and `top`. Reading `top` across origins throws, which is that same fact.
  try {
    if (window.self !== window.top) {
      return true;
    }
  } catch (error) {
    return true;
  }

  // The marker, written the moment the embed was first detected, keeps an internal refresh or an
  // in-app view swap — both of which can land on a URL without the frame parameters — isolated.
  if (readSessionValue(DISCORD_EMBED_STORAGE_KEY) === "1") {
    return true;
  }

  return state.runtime.kind === "discord";
}

/**
 * The reusable alias future Discord verticals call. Kept as a named wrapper so the sibling builds
 * depend on a stable entry point rather than on the internals of the detector above.
 */
function isDiscordMode() {
  return isDiscordEmbed();
}

/**
 * Pins the browsing context to the isolated Discord surface and stamps the marker.
 *
 * Called on every runtime outcome, so a Discord embed stays isolated whether the handshake resolved,
 * failed or timed out. `body[data-discord-embed="true"]` is what the stylesheet hides the public
 * site chrome behind; the sessionStorage marker is what survives an internal refresh or an in-app
 * view swap so neither can re-expose that chrome. On the open web the detector above is false and
 * this is a no-op.
 */
function applyDiscordEmbedIsolation() {
  if (!isDiscordEmbed()) {
    return false;
  }

  writeSessionValue(DISCORD_EMBED_STORAGE_KEY, "1");

  if (document.body) {
    document.body.dataset.discordEmbed = "true";
  }

  return true;
}

/**
 * Normalizes one series spelling to the registry's own `seriesId`, or null when it names no series.
 *
 * The URL is the one input here that comes from outside the build, so it is matched against the known
 * aliases rather than trusted: an unknown value is ignored and the lock falls through to the next
 * priority, instead of pinning the app to a series that does not exist.
 */
function normalizeLockedSeriesId(value) {
  if (typeof value !== "string") {
    return null;
  }

  return LOCKED_SERIES_ALIASES[value.trim().toLowerCase()] || null;
}

/**
 * The series a *short path* names, or null when the path names none.
 *
 * `/classic`, `/shape` and `/3d` (plus `/dimension`) are the three series' own entry points — the
 * links meant to be shared on their own, and the URLs a Discord Application can be mapped to. Only
 * the first path segment is read, so both spellings of the entry document (`/classic` and
 * `/classic/`) and any document below the mount resolve to the same series.
 */
function getLockedSeriesFromPath() {
  const pathname = window.location.pathname || "";
  const [firstSegment = ""] = pathname.split("/").filter(Boolean);

  return normalizeLockedSeriesId(firstSegment);
}

/**
 * The one series this browsing context is locked to, or null on the open multi-series site.
 *
 * Priorities, highest first:
 *   1. the explicit `?series=` parameter;
 *   2. the series' own short path — `/classic`, `/shape`, `/3d` or `/dimension`;
 *   3. the lock this browsing context already carries;
 *   4. the Discord Application this build was launched as, through `DISCORD_APP_SERIES_MAP`;
 *   5. any other Discord embed, which defaults to Classic.
 *
 * The first three are URL-borne choices, and each is persisted the moment it is read, so the lock
 * outlives the in-app navigation that drops both the query string and the path — the sibling
 * documents live at the site root, not under the mount. The last two only exist inside Discord:
 * there is no Activity to be locked to on the open web, and the public site has to keep all three
 * series on offer, so a plain web visit that carries none of these is not locked.
 */
function getLockedSeriesId() {
  // 1. An explicit choice on the URL — recorded so it outlives a navigation that loses the query.
  const fromUrl = normalizeLockedSeriesId(
    new URLSearchParams(window.location.search || "").get("series"),
  );

  if (fromUrl) {
    writeSessionValue(LOCKED_SERIES_STORAGE_KEY, fromUrl);
    return fromUrl;
  }

  // 2. The series' own short path.
  const fromPath = getLockedSeriesFromPath();

  if (fromPath) {
    writeSessionValue(LOCKED_SERIES_STORAGE_KEY, fromPath);
    return fromPath;
  }

  // 3. A lock this browsing context already carries.
  const stored = normalizeLockedSeriesId(readSessionValue(LOCKED_SERIES_STORAGE_KEY));

  if (stored) {
    return stored;
  }

  // The last two priorities only exist inside Discord: there is no Activity to be locked to on the
  // open web, and the public site has to keep all three series on offer.
  if (isDiscordEmbed()) {
    // 4. The Discord Application this build was launched as…
    // 5. …or, for any other embed, Classic.
    return DISCORD_APP_SERIES_MAP[DISCORD_CLIENT_ID] || "classic";
  }

  return null;
}

/**
 * Stamps the locked series on the document, the way `applyDiscordEmbedIsolation()` stamps the embed
 * marker. `body[data-locked-series]` is what the stylesheet removes the doors to the other series
 * behind, so it is set from the one decision `getLockedSeriesId()` makes and cleared when the build
 * is not locked — which is how the ordinary web keeps all three series on offer.
 */
function applyLockedSeriesSurface() {
  const lockedSeriesId = getLockedSeriesId();

  if (document.body) {
    if (lockedSeriesId) {
      document.body.dataset.lockedSeries = lockedSeriesId;
    } else {
      delete document.body.dataset.lockedSeries;
    }
  }

  return lockedSeriesId;
}

/**
 * Rewrites the address bar to the aggregator's own entry point, releasing every URL-borne series
 * lock the current page carries.
 *
 * Both lock sources on the URL are undone, because `openUniverseHome()` re-derives the lock from the
 * URL it is still looking at: the explicit `?series=` parameter is dropped, and a short series path
 * (`/classic`, `/shape`, `/3d`) loses its mount segment. Anything else — a sub-path, `?roomId=`, a
 * hash — is preserved, so the caller lands on the same document with only the lock removed.
 */
function resetUniverseLockUrl() {
  const url = new URL(window.location.href);
  url.searchParams.delete("series");

  const [firstSegment, ...rest] = url.pathname.split("/").filter(Boolean);

  if (firstSegment && normalizeLockedSeriesId(firstSegment)) {
    url.pathname = `/${rest.join("/")}`;
  }

  window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
}

/**
 * Copies the identity carried by a completed `ready()` handshake. Callers set
 * `state.runtime.kind` themselves so the promotion stays visible right beside the awaited
 * handshake — the runtime must never claim Discord before `ready()` resolves.
 */
function applyDiscordRuntimeDetails() {
  clearDiscordRuntimeError();
  state.runtime.guildId = discordSdk?.guildId || null;
  state.runtime.channelId = discordSdk?.channelId || discordSdk?.instanceId || "";
  state.runtime.instanceId = discordSdk?.instanceId || null;
  state.runtime.channelType = "";
}

/**
 * Records one navigation the player drove by hand inside the Activity. See `state.navigationVersion`
 * for what the counter is for; `hasPlayerNavigatedSince()` is the read side every recovery step uses.
 */
function notePlayerNavigation() {
  state.navigationVersion += 1;
  return state.navigationVersion;
}

function hasPlayerNavigatedSince(navigationVersion) {
  return state.navigationVersion !== navigationVersion;
}

/**
 * On a cold Activity start `discordSdk.ready()` can outlive the timeout. Pinning the page to the
 * web layout for the rest of the session used to be the only outcome; instead, keep the handshake
 * that was already started and promote the surface the moment it resolves. `ready()` is never
 * called a second time, and nothing here forces a Discord identity on a plain web page.
 */
function promoteSurfaceWhenDiscordHandshakeLands() {
  if (!discordReadyHandshake) {
    return;
  }

  // The recovery reset below is a step for a launch nobody touched. Record the navigation version
  // of the moment the handshake lost its race and compare it when the handshake finally lands: any
  // explicit navigation the player made in between bumps the counter, so the late callback steps
  // aside rather than overwrite a choice that came after it.
  const navigationVersionAtTimeout = state.navigationVersion;

  discordReadyHandshake.then(
    () => {
      if (state.runtime.kind === "discord") {
        return;
      }

      // The handshake landed after the timeout: promote the surface exactly as a fast ready() would.
      state.runtime.kind = "discord";
      state.runtime.readyState = "resolved (after the timeout)";
      applyDiscordRuntimeDetails();
      syncRuntimeSurface();

      // The session split still runs so the marker, the host instance id and the diagnostics panel
      // stay correct even when the recovery reset below is skipped.
      const isNewActivitySession = beginDiscordActivitySession();
      // A request recorded by a previous Activity session is stale by definition here, so it is
      // dropped rather than left for a later replay behind the player's back.
      discardRoomActionIntentForNewSession(isNewActivitySession);

      // The late handshake means the launch decision already ran against the web surface, so the
      // board has to be reset here instead of before `startApp()`: a board that has already been
      // rendered cannot be retracted by cleaning storage. That covers the finished board and the
      // round that was still in progress — a new Activity opens on the initial lobby either way,
      // and the unfinished round keeps its data, it is only taken off the screen. A live
      // multiplayer room is left alone, and so is any screen the player navigated to themselves:
      // their navigation bumped the counter past the one recorded above.
      if (
        !hasPlayerNavigatedSince(navigationVersionAtTimeout)
        && isNewActivitySession
        && appBootstrapped
        && !isRoomMultiplayerMode()
      ) {
        const session = getCurrentSession();

        if (session?.hasWon === true || hasStoredSessionProgress(session)) {
          resetRoomStateForModeSelection();
          return;
        }
      }

      if (appBootstrapped) {
        renderRoomHub();
      }
    },
    () => {},
  );
}

/**
 * A finished solo / ranked board is display state that belongs to the round that just ended, but it
 * is persisted and restored on every load, so a player who closed the Activity and reopened it used
 * to walk straight back into a board they had already cleared.
 *
 * Discord gives every Activity launch its own browsing context, while Lobby -> VIP Room -> VVIP is a
 * navigation *inside* that context. sessionStorage survives the in-app jumps and disappears with the
 * context, so the marker below tells the two apart without reading the URL and without listening to
 * `beforeunload` / `visibilitychange`, which also fire on internal navigation and window switching.
 * The marker is only ever written from a resolved `ready()` handshake, so a plain web visit can
 * never clear a board this way.
 *
 * Only completed session entries are dropped. The ranked leaderboard and its history live on the
 * server, and the saved name, the VVIP growth credits, the unlocked themes and the rest of the
 * settings live under other keys, so none of them is touched. An unfinished round keeps its resume,
 * and multiplayer payloads are left alone entirely so a room that is still alive keeps following its
 * own reconnection rules.
 */
function readActivitySessionMarker() {
  return readSessionValue(ACTIVITY_SESSION_STORAGE_KEY) === "1";
}

function discardCompletedSoloBoards() {
  [SOLO_STORAGE_KEY, SOLO_RANKED_STORAGE_KEY].forEach((storageKey) => {
    const raw = readPersistedStateByKey(storageKey);

    if (!raw) {
      return;
    }

    let payload = null;

    try {
      payload = JSON.parse(raw);
    } catch (error) {
      return;
    }

    if (!payload || typeof payload !== "object" || !payload.sessions) {
      return;
    }

    let discarded = false;

    Object.keys(payload.sessions).forEach((sessionKey) => {
      if (payload.sessions[sessionKey]?.hasWon !== true) {
        return;
      }

      delete payload.sessions[sessionKey];
      discarded = true;

      if (payload.gameStart?.startedSessionKey === sessionKey) {
        payload.gameStart = { readyBy: { A: null, B: null }, startedSessionKey: null };
      }
    });

    if (!discarded) {
      return;
    }

    const serialized = JSON.stringify(payload);
    persistedStorageFallback[storageKey] = serialized;

    try {
      window.localStorage.setItem(storageKey, serialized);
    } catch (error) {
      // The in-memory fallback is enough: the next load still starts from the initial lobby.
    }
  });
}

/**
 * A declined or completed authorization comes back to the document as an OAuth redirect: `error` /
 * `error_description` on a cancel, `code` on a grant. Either one proves the document load is the
 * tail of an authorization the player already started, not a fresh Activity launch — so a
 * re-launch that happens to change the instance id (or a host that drops it) must not be allowed to
 * strand the pending room action that the round-trip was carrying.
 */
function hasDiscordAuthorizationReturnInLocation() {
  const params = new URLSearchParams(window.location.search);
  return Boolean(params.get("code") || params.get("error") || params.get("error_description"));
}

/**
 * Marks the first page of a Discord Activity session. Returns true exactly once per Activity launch
 * — on every later page of the same session the marker is already there. Only ever called once
 * `runtime.kind` is "discord", so it can never act on a plain web visit.
 *
 * The Activity/session split is decided by the *host*: `discordSdk.instanceId` comes straight from
 * the `instance_id` the host puts on the Activity frame, and the host reissues it for a fresh
 * launch while preserving it across a reload of the running Activity. sessionStorage alone was the
 * original signal and it is not trustworthy for this: when the host reuses one browsing context
 * across a close and reopen the store survives, the marker still reads "continuing", and the stored
 * Coop / Versus mode was resumed onto a board the player had never re-entered. When the host gives
 * no id at all the marker stays the fallback — a documented limitation, reported in the diagnostics
 * panel as `activity instance` — and no storage is ever wiped in either branch.
 */
function beginDiscordActivitySession() {
  const instanceId = typeof state.runtime.instanceId === "string" ? state.runtime.instanceId : "";
  const storedInstanceId = readSessionValue(ACTIVITY_INSTANCE_STORAGE_KEY) || "";
  const hasMarker = readActivitySessionMarker();
  let isNewSession = instanceId ? storedInstanceId !== instanceId : !hasMarker;

  // The authorization round-trip is the one navigation that reaches back into an Activity the
  // player never left, so it stays a continuation even if the host reissued the instance id.
  if (isNewSession && hasDiscordAuthorizationReturnInLocation()) {
    isNewSession = !(readRoomActionIntent() || hasDiscordAuthorizationDenialInLocation());
  }

  writeSessionValue(ACTIVITY_SESSION_STORAGE_KEY, "1");

  if (instanceId) {
    writeSessionValue(ACTIVITY_INSTANCE_STORAGE_KEY, instanceId);
  }

  state.runtime.activityInstanceMatched = Boolean(instanceId) && !isNewSession;
  state.runtime.activityInstanceId = instanceId || "(host did not supply)";

  if (!isNewSession) {
    state.runtime.activitySession = "continuing";
    return false;
  }

  state.runtime.activitySession = "new";
  discardCompletedSoloBoards();
  return true;
}

/**
 * Records that this document just loaded, so the diagnostic panel can report whether the page the
 * host is showing was reached by a full-page navigation. Purely observational: the count only ever
 * feeds the panel, never a layout or SDK decision, and it is not in the same storage key as the
 * Activity session marker, so overlapping the two can never confuse them.
 */
function recordActivityPageLoad() {
  const previous = Number(readSessionValue(ACTIVITY_PAGE_LOAD_STORAGE_KEY)) || 0;
  state.runtime.pageLoads = previous === 0 ? 1 : previous + 1;
  writeSessionValue(ACTIVITY_PAGE_LOAD_STORAGE_KEY, String(state.runtime.pageLoads));
  return state.runtime.pageLoads;
}

async function initRuntimeEnvironment() {
  const DiscordSDKConstructor = await resolveDiscordSdkConstructor();
  setDiscordAuthState(readStoredDiscordAuth());
  // The isolation is decided before the handshake can settle, so the site chrome is hidden even
  // while the SDK is still loading — and it stays hidden when the handshake later fails or times
  // out, because the URL / iframe / marker signals do not depend on the SDK.
  applyDiscordEmbedIsolation();
  // The series lock is resolved from the same signals (URL parameter, Application id, embed), so it
  // is stamped here too and therefore holds whether or not the handshake ever settles.
  applyLockedSeriesSurface();

  if (!DiscordSDKConstructor) {
    state.runtime.kind = "web";
    state.runtime.sdkLibrary = "missing";
    clearDiscordRuntimeError();
    revealDiscordActivitySurface();
    syncRuntimeSurface();
    bindAppEvents();
    startApp();
    applyPendingNavIntent();
    return;
  }

  try {
    // `@discord/embedded-app-sdk` takes the client id as its first positional argument
    // (`constructor(clientId: string, configuration?: SdkConfiguration)`). Passing an options
    // object here left `discordSdk.clientId` as an object, so the RPC handshake never echoed a
    // valid `client_id`, `ready()` never resolved, and the runtime silently fell back to "web".
    discordSdk = new DiscordSDKConstructor(DISCORD_CLIENT_ID);
    state.runtime.sdkConstructor = "ok";
    discordReadyHandshake = discordSdk.ready();
    state.runtime.readyState = "pending";
    // A late rejection must not surface as an unhandled rejection once the race below has settled.
    discordReadyHandshake.catch(() => {});

    await Promise.race([
      discordReadyHandshake,
      new Promise((_, reject) => {
        window.setTimeout(() => reject(new Error("Discord SDK ready() timed out")), DISCORD_READY_TIMEOUT_MS);
      }),
    ]);

    // `ready()` resolved inside the race above — only now may the runtime claim Discord.
    state.runtime.kind = "discord";
    state.runtime.readyState = "resolved";
    applyDiscordRuntimeDetails();
    // The handshake is the third isolation signal: an embed that only reveals itself through a
    // resolved `ready()` is stamped here, once, for the rest of the browsing context.
    applyDiscordEmbedIsolation();
    applyLockedSeriesSurface();
    // A new Activity launch must start from the initial lobby, so a board finished in the previous
    // launch is dropped before the launch decision runs. An in-app page jump lands on the very same
    // Activity session and therefore keeps the marker, so nothing is dropped there.
    beginDiscordActivitySession();

    if (discordSdk.commands?.getChannel && discordSdk.channelId) {
      try {
        const channel = await discordSdk.commands.getChannel({ channel_id: discordSdk.channelId });
        state.runtime.channelName = channel?.name || "";
        state.runtime.channelType = channel?.type ?? "";
      } catch (error) {
        console.warn("Failed to resolve Discord channel details.", error);
      }
    }
  } catch (error) {
    console.warn("Discord SDK bootstrap failed.", error);
    state.runtime.kind = "web";
    state.runtime.channelId = "";
    state.runtime.channelType = "";
    // Record *which* stage failed, for the diagnostics panel only. A constructor that never ran
    // leaves `readyState` at "not attempted"; a handshake that was awaited but never settled is a
    // timeout, and anything else is a rejection from the SDK itself.
    if (state.runtime.readyState === "pending") {
      state.runtime.readyState = /timed out/.test(error?.message || "")
        ? "timed out"
        : `rejected (${error?.name || "Error"})`;
    }
    if (state.runtime.sdkConstructor !== "ok") {
      state.runtime.sdkConstructor = `failed (${error?.name || "Error"})`;
    }
    // `discordReadyHandshake` only exists when the vendored loader already decided this was a
    // Discord-like host, so a handshake that outlives the timeout is still worth waiting for.
    // This used to be gated on `isLikelyDiscordFrame()`: a navigation that dropped the frame query
    // parameters turned a slow-but-successful handshake into a permanently web layout.
    promoteSurfaceWhenDiscordHandshakeLands();
    if (isLikelyDiscordFrame()) {
      setDiscordRuntimeError(error?.message || "Discord SDK failed to initialize.");
    } else {
      clearDiscordRuntimeError();
    }
  }

  revealDiscordActivitySurface();
  // Sync here, not only from `bootstrap()`. The first Lobby visit opens the mode picker and never
  // runs `bootstrap()`, so the runtime surface used to stay unwritten and `body` carried no
  // `data-runtime-kind` at all — every Discord-only rule, three-column grid included, stayed dead.
  syncRuntimeSurface();
  // Same reason for the nav chips: the mode-picker Lobby has no `bootstrap()`, so this is the only
  // place that can keep the Activity's frame query on the anchors of the first page.
  applyDiscordHostParamsToNavLinks();
  // And the same reason once more for the handlers themselves. Bound here rather than in
  // `bootstrap()` so the nav can never navigate the whole page on a Lobby that has not picked a mode.
  bindAppEvents();
  // The runtime is resolved at this point, so this is the first moment the address bar can be
  // trusted to name a view the served document does not.
  normalizeActivityViewFromLocation();
  startApp();
  // The runtime is resolved and the launch decision has run, so anything the pre-handshake guard
  // held can be applied now — identical to a click made after the handshake.
  applyPendingNavIntent();
  // And the same for a room action whose authorization step reloaded this document: the request is
  // only now resumable, because only now does the runtime know it is a Discord Activity.
  void resumePendingRoomActionIfAny();
}

const STORAGE_KEY = "discord-sudoku-prototype-v4";
const SOLO_STORAGE_KEY = "discord-sudoku-solo-v1";
const SOLO_RANKED_STORAGE_KEY = "discord-sudoku-ranked-solo-v1";
const GAME_MODE_STORAGE_KEY = "discord-sudoku-game-mode-v1";
// The VS AI difficulty the player last chose. It is a per-device preference, not room state, so it
// survives between sessions the way the game mode does; Balanced is the default the product promises
// before anything is stored. It rides the room-creation payload so the server side of the duel knows
// which of the three bands the resident AI should play in.
const AI_DIFFICULTY_STORAGE_KEY = "discord-sudoku-ai-difficulty-v1";
const AI_DIFFICULTIES = Object.freeze(["casual", "balanced", "challenge"]);
const DEFAULT_AI_DIFFICULTY = "balanced";
// The VS AI chooser is the one Classic surface that ships in three languages. The rest of the board
// stays English; this small table exists only so the new entrances read in the player's own language.
// The board itself never consults it.
const AI_SETUP_DICTIONARIES = Object.freeze({
  en: {
    "ai.difficulty.eyebrow": "VS AI",
    "ai.difficulty.title": "Choose AI Difficulty",
    "ai.difficulty.copy": "Pick how hard Kali AI should push. You always get a moment to read the board before it starts.",
    "ai.difficulty.casual.name": "Casual",
    "ai.difficulty.casual.desc": "Kali plays at 75–90% of your pace. Plenty of room to think.",
    "ai.difficulty.balanced.name": "Balanced",
    "ai.difficulty.balanced.desc": "Kali matches your pace at 90–110%. A close, fair race.",
    "ai.difficulty.challenge.name": "Challenge",
    "ai.difficulty.challenge.desc": "Kali pushes at 110–125% of your pace. Stay sharp.",
    "ai.difficulty.cancel": "Back",
    "ai.difficulty.play": "Play",
  },
  ja: {
    "ai.difficulty.eyebrow": "VS AI",
    "ai.difficulty.title": "AIの難易度を選択",
    "ai.difficulty.copy": "Kali AI の強さを選びます。開始前に盤面を確認する時間は必ずあります。",
    "ai.difficulty.casual.name": "のんびり",
    "ai.difficulty.casual.desc": "Kali はあなたの 75〜90% の速さで打ちます。考える余裕は十分です。",
    "ai.difficulty.balanced.name": "ふつう",
    "ai.difficulty.balanced.desc": "Kali はあなたの 90〜110% で並走します。接戦になります。",
    "ai.difficulty.challenge.name": "挑戦",
    "ai.difficulty.challenge.desc": "Kali はあなたの 110〜125% で攻めます。気を抜けません。",
    "ai.difficulty.cancel": "戻る",
    "ai.difficulty.play": "対戦開始",
  },
  zh: {
    "ai.difficulty.eyebrow": "对战 AI",
    "ai.difficulty.title": "选择 AI 难度",
    "ai.difficulty.copy": "选择 Kali AI 的强度。开局后你始终有时间先看清棋盘。",
    "ai.difficulty.casual.name": "轻松",
    "ai.difficulty.casual.desc": "Kali 以你 75%–90% 的速度落子，有充足时间思考。",
    "ai.difficulty.balanced.name": "均衡",
    "ai.difficulty.balanced.desc": "Kali 以你 90%–110% 的速度并跑，势均力敌。",
    "ai.difficulty.challenge.name": "挑战",
    "ai.difficulty.challenge.desc": "Kali 以你 110%–125% 的速度紧逼，全神贯注。",
    "ai.difficulty.cancel": "返回",
    "ai.difficulty.play": "开始对战",
  },
});
// The second Classic surface that reads the player's own language: the opponent mirror and the
// player-facing result card. The board copy itself stays English; these two Versus surfaces speak
// en / ja / zh through the same browser-locale collapse the AI chooser uses. Values are copied from
// the shipped Discord Classic table so the two clients word a result identically.
const BATTLE_SETUP_DICTIONARIES = Object.freeze({
  en: {
    "identity.guest": "Guest",
    "mini.title": "Opponent board",
    "mini.waiting": "Waiting for the round to start",
    "mini.clean": "No active hit",
    "mini.ink": "Ink",
    "mini.freeze": "Frozen",
    "mini.quake": "Shaking",
    "mini.shield": "Shield",
    "mini.blocked": "Blocked",
    "arcade.ready": "Ready",
    "arcade.shieldUp": "Shield up",
    "arcade.cooldown": "Cooldown {time}",
    "arcade.incoming": "{tool} {time}",
    "arcade.hitYou": "{tool} hit you!",
    "arcade.recoverIn": "{tool} hit you — recover in {time}.",
    "arcade.shieldActivated": "Shield activated.",
    "arcade.launched": "{tool} launched!",
    "arcade.blockedByShield": "{tool} was blocked by a Shield.",
    "arcade.targetImmune": "Target is already under a hit — they are immune.",
    "arcade.failed": "Power-up failed.",
    "arcade.youBlocked": "Shield held — blocked the {tool} attack!",
    "tool.ink_bomb": "Ink Bomb",
    "tool.earthquake": "Quake",
    "tool.freeze_lock": "Freeze",
    "tool.shield": "Shield",
    "result.youWin": "You Win!",
    "result.youLose": "You Lose",
    "result.draw": "Draw",
    "result.seatWins": "{name} Wins",
    "result.scoreLine": "Final score {a} : {b}.",
  },
  ja: {
    "identity.guest": "ゲスト",
    "mini.title": "相手の盤面",
    "mini.waiting": "対戦開始を待っています",
    "mini.clean": "攻撃なし",
    "mini.ink": "インク",
    "mini.freeze": "凍結",
    "mini.quake": "振動",
    "mini.shield": "シールド",
    "mini.blocked": "防御",
    "arcade.ready": "スタンバイ",
    "arcade.shieldUp": "シールド展開中",
    "arcade.cooldown": "クールダウン {time}",
    "arcade.incoming": "{tool} {time}",
    "arcade.hitYou": "{tool} が命中！",
    "arcade.recoverIn": "{tool} が命中 — 回復まで {time}",
    "arcade.shieldActivated": "シールドを展開しました。",
    "arcade.launched": "{tool} を発射！",
    "arcade.blockedByShield": "{tool} はシールドに防がれた。",
    "arcade.targetImmune": "相手はすでに攻撃を受けています。",
    "arcade.failed": "パワーアップに失敗しました。",
    "arcade.youBlocked": "シールドで {tool} 攻撃を防いだ！",
    "tool.ink_bomb": "インク爆弾",
    "tool.earthquake": "地震",
    "tool.freeze_lock": "凍結",
    "tool.shield": "シールド",
    "result.youWin": "勝利！",
    "result.youLose": "敗北",
    "result.draw": "引き分け",
    "result.seatWins": "{name} の勝ち",
    "result.scoreLine": "最終スコア {a} ： {b}",
  },
  zh: {
    "identity.guest": "游客",
    "mini.title": "对手棋盘",
    "mini.waiting": "等待对战开始",
    "mini.clean": "无攻击",
    "mini.ink": "墨水",
    "mini.freeze": "冻结",
    "mini.quake": "震动",
    "mini.shield": "护盾",
    "mini.blocked": "被防御",
    "arcade.ready": "就绪",
    "arcade.shieldUp": "护盾保护中",
    "arcade.cooldown": "冷却 {time}",
    "arcade.incoming": "{tool} {time}",
    "arcade.hitYou": "{tool} 命中你！",
    "arcade.recoverIn": "{tool} 命中你 — {time} 后恢复。",
    "arcade.shieldActivated": "护盾已启动。",
    "arcade.launched": "{tool} 已发射！",
    "arcade.blockedByShield": "{tool} 被护盾挡下。",
    "arcade.targetImmune": "对方正在受击，暂时免疫。",
    "arcade.failed": "道具使用失败。",
    "arcade.youBlocked": "已用护盾挡下 {tool} 攻击！",
    "tool.ink_bomb": "墨水炸弹",
    "tool.earthquake": "震动",
    "tool.freeze_lock": "冰冻",
    "tool.shield": "护盾",
    "result.youWin": "你赢了！",
    "result.youLose": "你输了",
    "result.draw": "平局",
    "result.seatWins": "{name} 获胜",
    "result.scoreLine": "最终比分 {a} ： {b}。",
  },
});
// Marks the browsing context as one the app has already run. sessionStorage is exactly the right
// store for it: it survives a refresh and every in-app page jump (the Lobby → VIP Room → back trip
// is three real documents on the open web) but is empty in a brand-new tab or a freshly launched
// Activity. That single bit is what separates "the player continued where they were" from "the
// player opened the game", so a stored mode can resume a continuation without dragging a fresh
// visit past the Universe lobby and onto the old board. It is deliberately never cleared on a
// launch: it only ever describes the browsing context, never the player's round.
const APP_SESSION_STORAGE_KEY = "discord-sudoku-app-session-v1";
const RUNTIME_CONFIG = window.SUDOKU_RUNTIME_CONFIG || {};
const CONTENT_CONFIG = window.SUDOKU_CONTENT || {};
const PUZZLES = CONTENT_CONFIG.puzzleBank || { easy: [], medium: [], hard: [] };
const PUZZLE_POLICY = CONTENT_CONFIG.puzzlePolicy || {
  standardDailyCount: 3,
  vipReservedDailyCount: 10,
};
const STANDARD_DAILY_PUZZLE_COUNT = Math.max(1, Number(PUZZLE_POLICY.standardDailyCount) || 3);
const RESERVED_VIP_DAILY_PUZZLE_COUNT = Math.max(
  STANDARD_DAILY_PUZZLE_COUNT,
  Number(PUZZLE_POLICY.vipReservedDailyCount) || 10,
);
const VIP_THEME_REGISTRY = Array.isArray(CONTENT_CONFIG.vipThemes)
  ? CONTENT_CONFIG.vipThemes
  : [];
const vipThemeRegistryById = Object.fromEntries(
  VIP_THEME_REGISTRY.map((theme) => [theme.id, theme]),
);

const difficultyLabels = {
  easy: "Easy",
  medium: "Medium",
  hard: "Hard",
};

/* ---------------------------------------------------------------------------
 * Board geometry (4×4 / 6×6 / 9×9)
 * ---------------------------------------------------------------------------
 * `board-spec.js` is the one source of truth for how big a board is, how many digits it holds and
 * where its boxes fall. Every render, validation and Arcade path below reads the size from here so a
 * small board paints and plays exactly like the original 9×9 one.
 */
const BOARD_SPEC = window.SUDOKU_BOARD_SPEC || null;

function getBoardSpecForSize(size) {
  return BOARD_SPEC ? BOARD_SPEC.getBoardSpec(size) : null;
}

function resolveClientBoardSize(size) {
  return BOARD_SPEC ? BOARD_SPEC.resolveBoardSize(size) : 9;
}

function boardSpecForPuzzleLength(length) {
  return BOARD_SPEC ? BOARD_SPEC.boardSpecForLength(length) : null;
}

// The geometry of the board on screen. A puzzle's length is its size squared, so the spec is read
// straight back off the session's cells; `boardSize` is the fallback for an empty or absent session.
function getSessionBoardSpec(session = getCurrentSession()) {
  return (session && boardSpecForPuzzleLength(session.cells.length))
    || getBoardSpecForSize(session && session.boardSize)
    || getBoardSpecForSize(9);
}

function getSessionDigitCount(session = getCurrentSession()) {
  return getSessionBoardSpec(session)?.digits || 9;
}

// The 4×4 and 6×6 banks ship grouped by size; the 9×9 bank stays the flat `PUZZLES` object.
const BOARD_SIZE_BANKS = CONTENT_CONFIG.boardSizeBanks || {};

function getPuzzleBank(difficulty, boardSize = state.boardSize) {
  const size = resolveClientBoardSize(boardSize);

  if (size === 9) {
    return PUZZLES[difficulty] || [];
  }

  const bank = BOARD_SIZE_BANKS[size];
  return bank && Array.isArray(bank[difficulty]) ? bank[difficulty] : [];
}

const entryModeLabels = {
  value: "Digit",
  note: "Notes",
};

const gameModeLabels = {
  single: "Single Mode",
  ranked: "Ranked Solo",
  coop: "Co-op Mode",
  versus: "Versus Mode",
};

const vipThemeLabels = Object.fromEntries(
  VIP_THEME_REGISTRY.map((theme) => [theme.id, theme.label]),
);

// VVIP room themes are registered by ./vvip/vvip-theme.js, which is only loaded on the VIP Room
// page. Everything below stays null-safe so the other pages keep working untouched.
const VVIP_SKIN_CSS_PATH = "./vvip/vvip-theme.css?v=20261112-ranked-readability";

function getVvipModule() {
  const vvipModule = window.SUDOKU_VVIP;
  return vvipModule && typeof vvipModule === "object" ? vvipModule : null;
}

function getVvipThemeList() {
  const vvipModule = getVvipModule();
  return vvipModule && Array.isArray(vvipModule.themes) ? vvipModule.themes : [];
}

function getVvipTheme(themeId) {
  const vvipModule = getVvipModule();
  return vvipModule && typeof vvipModule.getVvipTheme === "function"
    ? vvipModule.getVvipTheme(themeId)
    : null;
}

function isVvipThemeId(themeId) {
  return Boolean(getVvipTheme(themeId));
}

function getVvipStorage() {
  try {
    return window.localStorage || null;
  } catch (error) {
    return null;
  }
}

let vvipControllerInstance = null;

function getVvipController() {
  if (!isVipRoomView()) {
    return null;
  }

  const vvipModule = getVvipModule();

  if (!vvipModule || typeof vvipModule.createController !== "function") {
    return null;
  }

  if (!vvipControllerInstance) {
    vvipControllerInstance = vvipModule.createController({
      root: vipSkinRoot,
      storage: getVvipStorage(),
      getReducedMotion: () => window.matchMedia
        ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
        : false,
      onAssetError: (themeId) => fallbackFromVvipTheme(themeId),
    });
  }

  return vvipControllerInstance;
}

function fallbackFromVvipTheme(themeId) {
  if (!isVvipThemeId(themeId) || state.vipTheme !== themeId) {
    return;
  }

  console.warn(`VVIP theme assets failed to load for ${themeId}. Falling back to ${DEFAULT_VIP_THEME}.`);
  applyVipTheme(DEFAULT_VIP_THEME);
  writePreferredVipTheme(DEFAULT_VIP_THEME);
  renderThemeControls();
}

/**
 * Credits one valid completion. Repeats of the same round id (server re-delivery, reload
 * resume, storage sync) never add growth twice.
 */
function recordVvipCompletionIfNeeded(session) {
  if (!session?.hasWon) {
    return;
  }

  const controller = getVvipController();

  if (!controller || !isVvipThemeId(state.vipTheme)) {
    return;
  }

  const result = controller.recordCompletion({
    themeId: state.vipTheme,
    roundId: getVvipCompletionRoundId(session),
    playerId: state.runtime?.auth?.userId || "",
  });

  if (result.credited) {
    renderThemeControls();
  }
}

function getVvipCompletionRoundId(session) {
  if (hasAuthoritativeMultiplayerRound() && state.activeRound.completedEventId) {
    return `round:${state.activeRound.completedEventId}`;
  }

  if (state.activeRound.id) {
    return `round:${state.activeRound.id}`;
  }

  const sessionKey = getSessionKey(state.difficulty, getPuzzleConfig(state.difficulty).id);

  return `session:${session?.runId || sessionKey}`;
}

const SIMULTANEOUS_INPUT_WINDOW_MS = 300;
const HEART_TIE_WINDOW_MS = 140;
const EXPLOSION_DURATION_MS = 650;
const HEART_EFFECT_DURATION_MS = 850;
const ROOM_SEAT_STALE_MS = 20000;
const ROOM_SEAT_HEARTBEAT_MS = 5000;
const DISCORD_VOICE_CHANNEL_TYPES = new Set([2, 13, "2", "13"]);

const state = {
  gameMode: readStoredGameMode(),
  // The VS AI difficulty band the next AI duel is created on. It is a remembered preference, so it
  // is read once here the same way the game mode is.
  aiDifficulty: readStoredAiDifficulty(),
  // A plain operation sequence number, bumped by every navigation the *player* drove by hand:
  // choosing a mode, swapping a view chip, opening the room lobby or the Theme Rooms. A late
  // `ready()` handshake records the value it saw when it lost its race and refuses its "a brand-new
  // Activity opens on the lobby" reset once the value has moved, so a callback that arrives after
  // the player acted can never pull the screen out from under them. It is deliberately a counter
  // and not a DOM reading: a page the player merely looked away from must never be torn down, and a
  // page they opened must never be yanked back.
  navigationVersion: 0,
  difficulty: "easy",
  // The Classic board size the lobby is configured for. It is chosen on the Universe entry and
  // rides every session, ready selection and room payload so a 4×4 or 6×6 round is fully
  // self-describing on the wire.
  boardSize: 9,
  operator: null,
  entryMode: "value",
  selectedIndex: null,
  activeDigit: null,
  feedback: "No conflicts yet. Finish the board to trigger the win popup.",
  puzzleIndexes: {
    easy: 0,
    medium: 0,
    hard: 0,
  },
  sessions: {},
  explosionTimeouts: {},
  explodingCells: {},
  heartTimeouts: {},
  heartCelebrations: {},
  syncStatus: "Choose Room",
  roomProtocolVersion: 0,
  roomId: "",
  roomCode: getRoomJoinCode(),
  roomName: "",
  roomPassword: getRoomJoinPassword(),
  roomJoinMode: getRoomJoinMode(),
  roomInviteUrl: "",
  roomType: "",
  roomSource: "",
  roomHubView: "entry",
  roomCreateLinkReady: false,
  lastRoomError: "",
  roomRoster: [],
  roomSeats: {
    A: null,
    B: null,
  },
  // The seat the server's synthetic Kali AI occupies, read from `room.botSeat`. Held apart from the
  // seat entries so `isBotSeat()` is a protocol fact, not a name match that a human called "Kali AI"
  // could spoof.
  roomBotSeat: null,
  // When the server has armed a Quick Match AI backfill, this holds the local deadline (milliseconds)
  // the countdown renderer ticks against. It is derived from the server's remaining-ms reading so a
  // client clock that drifted from the server's still shows the same "AI joins in Ns".
  roomMatchAiFillAt: 0,
  runtime: {
    kind: "pending",
    channelId: "",
    channelName: "",
    channelType: "",
    guildId: null,
    instanceId: null,
    auth: getDefaultDiscordAuthState(),
    lastError: "",
    activitySession: "pending",
    // The host-supplied Activity instance id and whether it matched the one the previous load of this
    // browsing context saw. Diagnostics only: the split itself happens in `beginDiscordActivitySession`.
    activityInstanceId: "",
    activityInstanceMatched: false,
    // Launch stages, recorded for the diagnostics panel only. They never feed the runtime decision:
    // they exist so the real Discord host can tell "the SDK module never loaded" apart from "the
    // module loaded but the constructor threw" and from "the handshake never came back", which the
    // web layout alone cannot distinguish.
    sdkModule: "not requested",
    sdkLibrary: "unknown",
    sdkConstructor: "not attempted",
    readyState: "not attempted",
    pageLoads: 0,
  },
  vipTheme: DEFAULT_VIP_THEME,
  gameStart: {
    readyBy: {
      A: null,
      B: null,
    },
    startedSessionKey: null,
  },
  activeRound: {
    id: "",
    sessionKey: "",
    status: "",
    revision: 0,
    protocolVersion: 0,
    effects: [],
    completedEventId: "",
    restartEventId: "",
    restartVotes: { A: false, B: false },
    scores: { A: 0, B: 0 },
    // Classic Arcade readouts. Every number here is a copy of the authoritative round state, so the
    // rail can only ever show the energy, combo and cooldown the server already granted.
    arcadeRules: getDefaultArcadeRules(),
    arcade: {
      A: getDefaultArcadeSeat(),
      B: getDefaultArcadeSeat(),
    },
    playerStates: {
      A: { freezeUntil: 0, freezeRemainingMs: 0 },
      B: { freezeUntil: 0, freezeRemainingMs: 0 },
    },
  },
  shownCompletionEventId: "",
  soloUndoStack: [],
  ranked: {
    playerName: readStoredRankedPlayerName(),
    leaderboard: [],
    playerEntry: null,
    playerRank: null,
    totalEntries: 0,
    status: "Choose Ranked Solo to load this puzzle leaderboard.",
    isLoading: false,
    boardKey: "",
    liveElapsedSeconds: null,
  },
};
// The player identity this document was served with. A view swap inside an Activity rewrites
// `dataset.pageLabel` in place, and the Lobby view is the one destination with no label of its own to
// fall back on — a document served as the VIP Room is not a lobby document — so the served player
// identity has to be remembered even though the view is free to move.
const launchPlayerPage = document.body.dataset.playerPage || "A";

/**
 * Which view this document is showing right now.
 *
 * This used to be a load-time constant, which was correct while every view was its own document. It
 * is a function now because an Activity swaps views inside a single document, so every VIP-gated
 * entry point has to follow the *current* view rather than the one the file was served with.
 */
function isVipRoomView() {
  return document.body?.dataset.pageLabel === "VIP Room";
}

let persistedStorageFallback = {};
let gameModeStorageFallback = null;
let vipThemeStorageFallback = null;
let rankedPlayerNameStorageFallback = "";
let roomHeartbeatId = null;
// The one-second repaint that ticks a Quick Match room's "AI joins in Ns" countdown. Null whenever
// no fill is pending.
let roomMatchAiFillTimerId = null;

function getDefaultDiscordAuthState() {
  return {
    status: "idle",
    sessionToken: "",
    expiresAt: 0,
    userId: "",
    displayName: "",
    username: "",
    avatarUrl: "",
    error: "",
  };
}

function sanitizeRoomNameInput(value) {
  return String(value || "").trim().toLowerCase().slice(0, 24);
}

function isValidManualRoomName(value) {
  return /^[a-z0-9][a-z0-9_-]{0,23}$/i.test(String(value || "").trim());
}

function isDiscordVoiceChannelContext() {
  if (state.runtime.kind !== "discord" || !state.runtime.channelId) {
    return false;
  }

  const channelType = state.runtime.channelType;

  if (DISCORD_VOICE_CHANNEL_TYPES.has(channelType)) {
    return true;
  }

  if (channelType === "" || channelType == null) {
    return true;
  }

  const normalizedType = String(channelType).toLowerCase();
  return normalizedType.includes("voice") || normalizedType.includes("stage");
}

function parseInviteLink(value) {
  const rawValue = String(value || "").trim();

  if (!rawValue) {
    throw new Error("Invite link is required.");
  }

  let inviteUrl;

  try {
    inviteUrl = new URL(rawValue, window.location.href);
  } catch (error) {
    throw new Error("Invite link is invalid.");
  }

  const roomCode = inviteUrl.searchParams.get(ROOM_LINK_PARAM) || inviteUrl.searchParams.get("room") || "";
  const password = inviteUrl.searchParams.get("password") || "";

  if (!/^[a-z0-9_-]{1,64}$/i.test(roomCode)) {
    throw new Error("Invite link is missing a valid room name.");
  }

  return {
    roomCode,
    password: String(password).trim().slice(0, 32),
  };
}

function readSessionValue(key) {
  try {
    return window.sessionStorage.getItem(key);
  } catch (error) {
    return sessionStorageFallback[key] ?? null;
  }
}

function writeSessionValue(key, value) {
  sessionStorageFallback[key] = value;

  try {
    window.sessionStorage.setItem(key, value);
  } catch (error) {
    // Keep the in-memory fallback so the current tab can still function.
  }
}

function removeSessionValue(key) {
  delete sessionStorageFallback[key];

  try {
    window.sessionStorage.removeItem(key);
  } catch (error) {
    // Ignore storage removal errors and rely on in-memory fallback.
  }
}

function readStoredDiscordAuth() {
  const rawValue = readSessionValue(DISCORD_AUTH_STORAGE_KEY);

  if (!rawValue) {
    return getDefaultDiscordAuthState();
  }

  try {
    const parsed = JSON.parse(rawValue);
    const expiresAt = Number(parsed?.expiresAt);

    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      removeSessionValue(DISCORD_AUTH_STORAGE_KEY);
      return getDefaultDiscordAuthState();
    }

    const userId = String(parsed?.userId || "").trim();

    if (!/^\d{5,32}$/.test(userId)) {
      removeSessionValue(DISCORD_AUTH_STORAGE_KEY);
      return getDefaultDiscordAuthState();
    }

    return {
      status: "authenticated",
      sessionToken: typeof parsed?.sessionToken === "string" ? parsed.sessionToken : "",
      expiresAt,
      userId,
      displayName: typeof parsed?.displayName === "string" ? parsed.displayName : "",
      username: typeof parsed?.username === "string" ? parsed.username : "",
      avatarUrl: typeof parsed?.avatarUrl === "string" ? parsed.avatarUrl : "",
      error: "",
    };
  } catch (error) {
    removeSessionValue(DISCORD_AUTH_STORAGE_KEY);
    return getDefaultDiscordAuthState();
  }
}

function persistDiscordAuthState() {
  const auth = state.runtime.auth || getDefaultDiscordAuthState();

  if (auth.status !== "authenticated" || !auth.sessionToken || !auth.userId || auth.expiresAt <= Date.now()) {
    removeSessionValue(DISCORD_AUTH_STORAGE_KEY);
    return;
  }

  writeSessionValue(DISCORD_AUTH_STORAGE_KEY, JSON.stringify({
    sessionToken: auth.sessionToken,
    expiresAt: auth.expiresAt,
    userId: auth.userId,
    displayName: auth.displayName || "",
    username: auth.username || "",
    avatarUrl: auth.avatarUrl || "",
  }));
}

function setDiscordAuthState(nextAuthState) {
  state.runtime.auth = {
    ...getDefaultDiscordAuthState(),
    ...(nextAuthState || {}),
  };
  persistDiscordAuthState();
}

function setDiscordRuntimeError(message) {
  state.runtime.lastError = String(message || "").trim();
}

function clearDiscordRuntimeError() {
  state.runtime.lastError = "";
}

function getDiscordActivityKey() {
  return state.runtime.instanceId || state.runtime.channelId || "";
}

function getCurrentRoomIdentityKey() {
  if (state.runtime.kind === "discord" && state.runtime.auth?.status === "authenticated" && state.runtime.auth.userId) {
    return `discord:${state.runtime.auth.userId}`;
  }

  return `web:${roomClientId}`;
}

function getCurrentPlayerDisplayName() {
  if (state.runtime.kind === "discord" && state.runtime.auth?.status === "authenticated") {
    return state.runtime.auth.displayName || state.runtime.auth.username || "";
  }

  return "";
}

async function requestDiscordActivityAuthCode() {
  if (!discordSdk?.commands?.authorize) {
    throw new Error("Discord authorize() is unavailable in this client.");
  }

  const authorizeResult = await discordSdk.commands.authorize({
    client_id: DISCORD_CLIENT_ID,
    response_type: "code",
    state: roomClientId,
    prompt: "none",
    scope: ["identify"],
  });

  const code = typeof authorizeResult?.code === "string" ? authorizeResult.code : "";

  if (!code) {
    throw new Error("Discord authorize() did not return an authorization code.");
  }

  return code;
}

async function ensureDiscordAuthenticated() {
  if (state.runtime.kind !== "discord") {
    return getDefaultDiscordAuthState();
  }

  const cachedAuth = state.runtime.auth || getDefaultDiscordAuthState();

  if (
    cachedAuth.status === "authenticated"
    && cachedAuth.sessionToken
    && cachedAuth.userId
    && cachedAuth.expiresAt > Date.now() + 5_000
  ) {
    return cachedAuth;
  }

  // Sharing the in-flight round-trip is what keeps one player action to one authorization page: a
  // room request that arrives while the OAuth page is open joins the same promise instead of
  // opening a second one, and a failure clears the slot so the player can retry.
  if (!discordAuthInFlightPromise) {
    discordAuthInFlightPromise = runDiscordAuthentication(cachedAuth).finally(() => {
      discordAuthInFlightPromise = null;
    });
  }

  return discordAuthInFlightPromise;
}

async function runDiscordAuthentication(cachedAuth) {
  if (!discordSdk?.commands?.authenticate) {
    throw new Error("Discord authenticate() is unavailable in this client.");
  }

  setDiscordAuthState({
    ...cachedAuth,
    status: "authorizing",
    error: "",
  });
  clearDiscordRuntimeError();

  try {
    roomFlowStage = "auth:authorize";
    const code = await requestDiscordActivityAuthCode();
    roomFlowStage = "auth:exchange";
    const response = await window.fetch("./api/discord/auth", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ code }),
    });
    // Read the body as text first: a non-JSON answer (the Activity proxy answering instead of the
    // room server, an HTML error page) used to surface as "Unexpected token '<'", which said
    // nothing about what actually went wrong.
    const rawPayload = await response.text();
    let payload = null;

    try {
      payload = JSON.parse(rawPayload);
    } catch (error) {
      payload = null;
    }

    if (!response.ok || payload?.ok !== true) {
      throw new Error(payload?.error || `Discord authorization was rejected by the room server (HTTP ${response.status}).`);
    }

    const accessToken = typeof payload?.accessToken === "string" ? payload.accessToken : "";
    roomFlowStage = "auth:authenticate";
    const authenticated = await discordSdk.commands.authenticate({
      access_token: accessToken,
    });
    const authenticatedUserId = String(authenticated?.user?.id || "").trim();
    const resolvedUserId = String(payload?.user?.id || "").trim();

    if (authenticatedUserId && resolvedUserId && authenticatedUserId !== resolvedUserId) {
      throw new Error("Discord user verification failed. Please reopen the Activity and try again.");
    }

    const nextAuthState = {
      status: "authenticated",
      sessionToken: typeof payload?.sessionToken === "string" ? payload.sessionToken : "",
      expiresAt: Number(payload?.sessionExpiresAt) || 0,
      userId: resolvedUserId || authenticatedUserId,
      displayName: String(payload?.user?.displayName || authenticated?.user?.global_name || authenticated?.user?.username || ""),
      username: String(payload?.user?.username || authenticated?.user?.username || ""),
      avatarUrl: String(payload?.user?.avatarUrl || ""),
      error: "",
    };

    if (!nextAuthState.sessionToken || !nextAuthState.userId || nextAuthState.expiresAt <= Date.now()) {
      throw new Error("Discord authorization finished without a reusable room session.");
    }

    setDiscordAuthState(nextAuthState);
    return state.runtime.auth;
  } catch (error) {
    const message = error?.message || "Discord authorization failed.";
    setDiscordAuthState({
      ...getDefaultDiscordAuthState(),
      status: "error",
      error: message,
    });
    setDiscordRuntimeError(message);
    throw new Error(message);
  }
}

function readStoredRoomContext() {
  const rawValue = readSessionValue(ROOM_CONTEXT_KEY);

  if (!rawValue) {
    return null;
  }

  try {
    const parsed = JSON.parse(rawValue);
    const roomCode = /^[a-z0-9_-]{1,64}$/i.test(parsed?.roomCode || "") ? parsed.roomCode : "";
    const roomPassword = typeof parsed?.roomPassword === "string" ? parsed.roomPassword.trim().slice(0, 32) : "";
    const pageLabel = typeof parsed?.pageLabel === "string" ? parsed.pageLabel : "";
    const roomJoinMode = typeof parsed?.roomJoinMode === "string" ? parsed.roomJoinMode : "";
    const updatedAt = Number(parsed?.updatedAt);

    if (!roomCode) {
      return null;
    }

    if (!Number.isFinite(updatedAt) || Date.now() - updatedAt > ROOM_CONTEXT_TTL_MS) {
      removeSessionValue(ROOM_CONTEXT_KEY);
      return null;
    }

    return {
      roomCode,
      roomPassword,
      pageLabel,
      roomJoinMode,
      updatedAt,
    };
  } catch (error) {
    return null;
  }
}

function persistCurrentRoomContext() {
  const roomCode = state.roomCode || state.roomId;

  if (isRoomMultiplayerMode() && roomCode) {
    writeSessionValue(ROOM_CONTEXT_KEY, JSON.stringify({
      roomCode,
      roomPassword: state.roomPassword || "",
      roomJoinMode: state.roomJoinMode || "",
      pageLabel: document.body?.dataset.pageLabel || "",
      updatedAt: Date.now(),
    }));
    return;
  }

  removeSessionValue(ROOM_CONTEXT_KEY);
}

function getCrossPageRoomContextOnLaunch() {
  const pendingNavigation = readPendingRoomNavigation();

  if (pendingNavigation) {
    removeSessionValue(ROOM_NAV_INTENT_KEY);
    return pendingNavigation;
  }

  const storedContext = readStoredRoomContext();

  if (!storedContext) {
    return null;
  }

  return storedContext;
}

function readPendingRoomNavigation() {
  const rawValue = readSessionValue(ROOM_NAV_INTENT_KEY);

  if (!rawValue) {
    return null;
  }

  try {
    const parsed = JSON.parse(rawValue);
    const roomCode = /^[a-z0-9_-]{1,64}$/i.test(parsed?.roomCode || "") ? parsed.roomCode : "";
    const roomPassword = typeof parsed?.roomPassword === "string" ? parsed.roomPassword.trim().slice(0, 32) : "";
    const roomJoinMode = typeof parsed?.roomJoinMode === "string" ? parsed.roomJoinMode : "";
    const pathname = typeof parsed?.pathname === "string" ? parsed.pathname : "";
    const search = typeof parsed?.search === "string" ? parsed.search : "";
    const createdAt = Number(parsed?.createdAt);
    const currentPath = `${window.location.pathname}${window.location.search}`;

    if (!roomCode || !pathname || `${pathname}${search}` !== currentPath) {
      return null;
    }

    if (!Number.isFinite(createdAt) || Date.now() - createdAt > 15000) {
      return null;
    }

    return {
      roomCode,
      roomPassword,
      roomJoinMode,
    };
  } catch (error) {
    return null;
  }
}

function persistPendingRoomNavigation(targetHref) {
  const roomCode = state.roomCode || state.roomId;

  if (!isRoomMultiplayerMode() || !roomCode) {
    removeSessionValue(ROOM_NAV_INTENT_KEY);
    return;
  }

  const targetUrl = new URL(targetHref, window.location.href);
  const payload = {
    roomCode,
    roomPassword: state.roomPassword || "",
    roomJoinMode: state.roomJoinMode || "",
    pathname: targetUrl.pathname,
    search: targetUrl.search,
    createdAt: Date.now(),
  };
  writeSessionValue(ROOM_NAV_INTENT_KEY, JSON.stringify(payload));
}

/**
 * Records the room action the player just asked for, before anything asynchronous starts.
 *
 * Called at the top of every Discord room action so the request is durable by the time the first
 * `await` can hand control back to the host. It is the same idea as `persistPendingRoomNavigation()`
 * and deliberately uses the same storage (sessionStorage: survives an in-Activity reload, dies with
 * the Activity), so a brand-new launch can never inherit an old request.
 */
function createRoomActionIntent(action, params = {}) {
  if (action !== "create" && action !== "auto-join" && action !== "join-by-name") {
    clearRoomActionIntent();
    return null;
  }

  const intent = {
    id: `intent-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 8)}`,
    action,
    mode: params.mode === "versus" ? "versus" : "coop",
    roomName: typeof params.roomName === "string" ? params.roomName.trim().slice(0, 32) : "",
    password: typeof params.password === "string" ? params.password.trim().slice(0, 32) : "",
    roomCode: typeof params.roomCode === "string" ? params.roomCode.trim().slice(0, 64) : "",
    // The board size the request was made on. It is part of what the player asked for — a 6×6 room is
    // a different room from a 9×9 one — so a replay of this record after a reload rebuilds the same
    // board instead of silently falling back to the default nine-by-nine.
    boardSize: resolveClientBoardSize(params.boardSize || state.boardSize),
    createdAt: Date.now(),
  };

  writeSessionValue(ROOM_ACTION_INTENT_KEY, JSON.stringify(intent));
  return intent;
}

function readRoomActionIntent() {
  const rawValue = readSessionValue(ROOM_ACTION_INTENT_KEY);

  if (!rawValue) {
    return null;
  }

  try {
    const parsed = JSON.parse(rawValue);
    const action = parsed?.action;
    const createdAt = Number(parsed?.createdAt);

    if (
      (action !== "create" && action !== "auto-join" && action !== "join-by-name")
      || !Number.isFinite(createdAt)
      || Date.now() - createdAt > ROOM_ACTION_INTENT_TTL_MS
    ) {
      removeSessionValue(ROOM_ACTION_INTENT_KEY);
      return null;
    }

    return {
      id: typeof parsed?.id === "string" ? parsed.id : "",
      action,
      mode: parsed?.mode === "versus" ? "versus" : "coop",
      roomName: typeof parsed?.roomName === "string" ? parsed.roomName : "",
      password: typeof parsed?.password === "string" ? parsed.password : "",
      roomCode: typeof parsed?.roomCode === "string" ? parsed.roomCode : "",
      boardSize: resolveClientBoardSize(parsed?.boardSize),
      createdAt,
    };
  } catch (error) {
    removeSessionValue(ROOM_ACTION_INTENT_KEY);
    return null;
  }
}

function clearRoomActionIntent() {
  removeSessionValue(ROOM_ACTION_INTENT_KEY);
}

/**
 * The redacted one-liner the diagnostics panel shows. Never the room password.
 */
function describeRoomActionIntent() {
  const intent = readRoomActionIntent();

  if (!intent) {
    return "(none)";
  }

  return `${intent.action}/${intent.mode} id=${intent.id || "(none)"} age=${Math.round((Date.now() - intent.createdAt) / 1000)}s`;
}

/**
 * Drops a room request that belongs to a previous Activity session.
 *
 * `sessionStorage` travels with the browsing context and dies with the Activity, but the host may
 * keep one context alive across a close and reopen, so an unexpired request can outlive the session
 * that recorded it. A launch the host judged new must never execute it — and must never inherit it as
 * the reason a stored Co-op / Versus mode is resumed — so it is removed here, where a later
 * `resumePendingRoomActionIfAny()` can no longer replay it either. Only the request is dropped: the
 * player's round, the ranked history, the saved name and the VIP / VVIP data all live under other
 * keys. A `continuing` session is left exactly as it was, so the authorization round-trip it carries
 * is preserved.
 */
function discardRoomActionIntentForNewSession(isNewActivitySession) {
  if (!isNewActivitySession) {
    return false;
  }

  if (!readRoomActionIntent()) {
    return false;
  }

  clearRoomActionIntent();
  return true;
}

/**
 * A declined authorization comes back to the Activity as `?error=access_denied`, which is a cancel,
 * not a request to try again — so the pending action must be dropped rather than replayed.
 */
function hasDiscordAuthorizationDenialInLocation() {
  const params = new URLSearchParams(window.location.search);
  return Boolean(params.get("error") || params.get("error_description"));
}

function readInitialStoredOperator() {
  try {
    const stored = window.sessionStorage.getItem(ROOM_OPERATOR_KEY);
    return stored === "A" || stored === "B" ? stored : null;
  } catch (error) {
    const fallback = sessionStorageFallback[ROOM_OPERATOR_KEY];
    return fallback === "A" || fallback === "B" ? fallback : null;
  }
}

function guardVipEntry() {
  if (document.body?.dataset.pageLabel !== "VIP Room") {
    return false;
  }

  const currentUrl = new URL(window.location.href);

  if (currentUrl.searchParams.get("view") === "vip") {
    return false;
  }

  // Inside a Discord frame a redirect is the one response that must never happen: it hands the host a
  // brand-new document to bootstrap, and a handshake that does not land there drops the whole
  // Activity back to the web layout — the failure this change exists to remove. The served document
  // is taken as the intent instead and `view=vip` is written back by the view sync. This only ever
  // *suppresses* a redirect; it grants no Discord identity, and `state.runtime.kind` still comes from
  // `discordSdk.ready()` alone.
  if (isLikelyDiscordFrame()) {
    return false;
  }

  const targetFile = readInitialStoredOperator() === "B" ? "lobby-b.html" : "index.html";
  const targetUrl = new URL(`./${targetFile}`, window.location.href);
  targetUrl.search = currentUrl.search;
  targetUrl.searchParams.delete("view");
  targetUrl.hash = currentUrl.hash;
  window.location.replace(targetUrl.toString());
  return true;
}

function getDefaultLobbyFile() {
  if (state.operator === "B" || document.body?.dataset.playerPage === "B") {
    return "lobby-b.html";
  }

  return "index.html";
}

function routeRoomEntryToLobby() {
  const pageLabel = document.body?.dataset.pageLabel;

  if (pageLabel === "Lobby" || pageLabel === "VIP Room") {
    return false;
  }

  // Inside an Activity the lobby is a view of this document, and a redirect here would hand the host
  // a fresh document to bootstrap — the one response that can leave the Activity stuck in the web
  // layout. The pending room intent is still recorded so the lobby can pick the room back up.
  if (isActivityViewSwitching()) {
    persistPendingRoomNavigation(window.location.href);
    switchPageView(PAGE_VIEW_LOBBY);
    return true;
  }

  const targetUrl = new URL(`./${getDefaultLobbyFile()}`, window.location.href);
  targetUrl.hash = window.location.hash;
  persistPendingRoomNavigation(targetUrl.toString());
  window.location.replace(targetUrl.toString());
  return true;
}

function generateClientId() {
  if (window.crypto?.randomUUID) {
    return window.crypto.randomUUID();
  }

  return `client-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function getRoomClientId() {
  const existing = readSessionValue(ROOM_CLIENT_ID_KEY);

  if (existing) {
    return existing;
  }

  const created = generateClientId();
  writeSessionValue(ROOM_CLIENT_ID_KEY, created);
  return created;
}

function getRoomJoinedAt() {
  const existing = Number(readSessionValue(ROOM_JOINED_AT_KEY));

  if (Number.isFinite(existing) && existing > 0) {
    return existing;
  }

  const created = Date.now();
  writeSessionValue(ROOM_JOINED_AT_KEY, String(created));
  return created;
}

function readStoredOperator() {
  const stored = readSessionValue(ROOM_OPERATOR_KEY);
  return stored === "A" || stored === "B" ? stored : null;
}

function writeStoredOperator(operator) {
  if (operator === "A" || operator === "B") {
    writeSessionValue(ROOM_OPERATOR_KEY, operator);
    return;
  }

  try {
    window.sessionStorage.removeItem(ROOM_OPERATOR_KEY);
  } catch (error) {
    delete sessionStorageFallback[ROOM_OPERATOR_KEY];
  }
}

const roomClientId = getRoomClientId();
const roomJoinedAt = getRoomJoinedAt();

function readStoredGameMode() {
  try {
    const stored = localStorage.getItem(GAME_MODE_STORAGE_KEY);
    return stored === "single" || stored === "ranked" || stored === "coop" || stored === "versus" ? stored : null;
  } catch (error) {
    return gameModeStorageFallback;
  }
}

function writeStoredGameMode(mode) {
  gameModeStorageFallback = mode;

  try {
    localStorage.setItem(GAME_MODE_STORAGE_KEY, mode);
  } catch (error) {
    // Keep the in-memory fallback so the current session still works.
  }
}

function clearStoredGameMode() {
  gameModeStorageFallback = null;

  try {
    localStorage.removeItem(GAME_MODE_STORAGE_KEY);
  } catch (error) {
    // Keep the in-memory fallback cleared for this session.
  }
}

function readStoredAiDifficulty() {
  try {
    const stored = localStorage.getItem(AI_DIFFICULTY_STORAGE_KEY);
    return AI_DIFFICULTIES.includes(stored) ? stored : DEFAULT_AI_DIFFICULTY;
  } catch (error) {
    return DEFAULT_AI_DIFFICULTY;
  }
}

function writeStoredAiDifficulty(value) {
  const normalized = AI_DIFFICULTIES.includes(value) ? value : DEFAULT_AI_DIFFICULTY;

  try {
    localStorage.setItem(AI_DIFFICULTY_STORAGE_KEY, normalized);
  } catch (error) {
    // The choice still lives on `state.aiDifficulty` for this session.
  }

  return normalized;
}

// The three shipped locales collapse a browser locale (`zh-CN`, `ja-JP`, `en-GB`) onto one of the
// three keys; anything unrecognised falls through to English rather than a half-translated mix.
function resolveAiSetupLocale() {
  const raw = String((window.navigator && window.navigator.language) || "").trim().toLowerCase();

  if (raw.indexOf("zh") === 0) {
    return "zh";
  }

  if (raw.indexOf("ja") === 0) {
    return "ja";
  }

  return "en";
}

function translateAiSetup(key) {
  const table = AI_SETUP_DICTIONARIES[resolveAiSetupLocale()] || AI_SETUP_DICTIONARIES.en;
  return table[key] !== undefined ? table[key] : AI_SETUP_DICTIONARIES.en[key];
}

// The battle-surface translator: the same locale collapse as the AI chooser, with `{token}`
// placeholder substitution so a word order can carry a player's nickname or a score line intact.
function tr(key, params) {
  const table = BATTLE_SETUP_DICTIONARIES[resolveAiSetupLocale()] || BATTLE_SETUP_DICTIONARIES.en;
  const template = table[key] !== undefined ? table[key] : BATTLE_SETUP_DICTIONARIES.en[key];

  if (template === undefined) {
    return key;
  }

  if (!params) {
    return template;
  }

  return template.replace(/\{(\w+)\}/g, (match, token) => (
    params[token] !== undefined ? String(params[token]) : match
  ));
}

// The localized power-up name for a tool id, for every Arcade prompt that names a tool. The English
// `ARCADE_TOOL_LABELS` stays the fallback, so an unknown id still reads sensibly.
function arcadeToolLabel(tool) {
  if (!tool) {
    return ARCADE_TOOL_LABELS.shield || "Power-up";
  }

  const localized = tr(`tool.${tool}`);
  return localized === `tool.${tool}` ? (ARCADE_TOOL_LABELS[tool] || "Power-up") : localized;
}

// Rewrites every `data-i18n` element inside the VS AI chooser. Called once at boot and again whenever
// the chooser opens, so the copy is correct on every entry without a full localization layer.
function applyAiSetupI18n(root = aiDifficultyModal) {
  if (!root) {
    return;
  }

  root.querySelectorAll("[data-i18n]").forEach((element) => {
    const text = translateAiSetup(element.dataset.i18n);

    if (text !== undefined) {
      element.textContent = text;
    }
  });
}

function sanitizeRankedPlayerName(value) {
  return String(value || "").trim().replace(/\s+/g, " ").slice(0, 20);
}

function readStoredRankedPlayerName() {
  try {
    return sanitizeRankedPlayerName(localStorage.getItem(RANKED_PLAYER_NAME_STORAGE_KEY) || "");
  } catch (error) {
    return rankedPlayerNameStorageFallback;
  }
}

function writeStoredRankedPlayerName(name) {
  const normalizedName = sanitizeRankedPlayerName(name);
  rankedPlayerNameStorageFallback = normalizedName;

  try {
    if (normalizedName) {
      localStorage.setItem(RANKED_PLAYER_NAME_STORAGE_KEY, normalizedName);
    } else {
      localStorage.removeItem(RANKED_PLAYER_NAME_STORAGE_KEY);
    }
  } catch (error) {
    // Keep the in-memory fallback for this session.
  }
}

function isSinglePlayerMode() {
  return state.gameMode === "single" || state.gameMode === "ranked";
}

function isRankedSoloMode() {
  return state.gameMode === "ranked";
}

function isCoopMode() {
  return state.gameMode === "coop";
}

function isVersusMode() {
  return state.gameMode === "versus";
}

function isRoomMultiplayerMode() {
  return isCoopMode() || isVersusMode();
}

function isFilledClaimCell(cell) {
  return Boolean(cell && !cell.given && cell.value && (cell.owner === "A" || cell.owner === "B"));
}

function getActiveStateStorageKey() {
  if (isRankedSoloMode()) {
    return SOLO_RANKED_STORAGE_KEY;
  }

  return isSinglePlayerMode()
    ? SOLO_STORAGE_KEY
    : `${STORAGE_KEY}:${state.roomId || state.roomCode || "pending"}`;
}

function readPersistedState() {
  const storageKey = getActiveStateStorageKey();

  try {
    return localStorage.getItem(storageKey);
  } catch (error) {
    console.warn("Sudoku storage read failed. Falling back to in-memory state.", error);
    return persistedStorageFallback[storageKey] ?? null;
  }
}

function readPersistedStateByKey(storageKey) {
  if (!storageKey) {
    return null;
  }

  try {
    return localStorage.getItem(storageKey);
  } catch (error) {
    console.warn("Sudoku storage read failed. Falling back to in-memory state.", error);
    return persistedStorageFallback[storageKey] ?? null;
  }
}

function readPreferredVipTheme() {
  try {
    return localStorage.getItem(VIP_THEME_STORAGE_KEY);
  } catch (error) {
    return vipThemeStorageFallback;
  }
}

function writePreferredVipTheme(theme) {
  vipThemeStorageFallback = theme;

  try {
    localStorage.setItem(VIP_THEME_STORAGE_KEY, theme);
  } catch (error) {
    // Keep the fallback value for the current browser session.
  }
}

function writePersistedState(value) {
  const storageKey = getActiveStateStorageKey();
  persistedStorageFallback[storageKey] = value;

  try {
    localStorage.setItem(storageKey, value);
    return true;
  } catch (error) {
    console.warn("Sudoku storage write failed. Using in-memory state only.", error);
    return false;
  }
}

const boardElement = document.querySelector("#sudoku-board");
const controlsPanel = document.querySelector("#controls-panel");
const controlDrawerToggle = document.querySelector("#control-drawer-toggle");
const controlDrawerBackdrop = document.querySelector("#control-drawer-backdrop");
const topbarEyebrow = document.querySelector(".eyebrow");
const topbarTitle = document.querySelector(".topbar h1");
const topbarSubtitle = document.querySelector(".subtitle");
const difficultyControls = document.querySelector("#difficulty-controls");
const operatorGroup = document.querySelector("#operator-group");
const operatorControls = document.querySelector("#operator-controls");
const entryModeControls = document.querySelector("#entry-mode-controls");
const themeControls = document.querySelector("#theme-controls");
const vvipRoomsView = document.querySelector("#vvip-rooms-view");
const vvipRoomGrid = document.querySelector("#vvip-room-grid");
const openVvipRoomsButton = document.querySelector("#open-vvip-rooms-button");
const closeVvipRoomsButton = document.querySelector("#close-vvip-rooms-button");
const vipSkinRoot = document.querySelector("#vip-skin-root");
const keypad = document.querySelector("#keypad");
// Classic Arcade surface: the stage the hits move, the two pointer-transparent overlay layers, and
// the Versus-only power-up rail.
const boardStage = document.querySelector("#board-stage");
const boardFxInk = document.querySelector("#board-fx-ink");
const boardFxFreeze = document.querySelector("#board-fx-freeze");
const arcadePanel = document.querySelector("#arcade-panel");
const arcadeCombo = document.querySelector("#arcade-combo");
const arcadeEnergy = document.querySelector("#arcade-energy");
const arcadeStatus = document.querySelector("#arcade-status");
const arcadeToolbar = document.querySelector("#arcade-toolbar");
const arcadeBanner = document.querySelector("#arcade-banner");
// The board column and the opponent mirror. The column gains `.board-panel--railed` for the whole
// Versus session (waiting, live round and the result card), which is what moves the rail beside the
// board on desktop and keeps the board from resizing between phases. Solo and Co-op never gain it.
const boardPanel = document.querySelector(".board-panel");
const opponentMini = document.querySelector("#opponent-mini");
const opponentMiniTitle = document.querySelector("#opponent-mini-title");
const opponentMiniGrid = document.querySelector("#opponent-mini-grid");
const opponentMiniProgress = document.querySelector("#opponent-mini-progress");
const opponentMiniStatus = document.querySelector("#opponent-mini-status");
const roomHubVsBotRow = document.querySelector("#room-hub-vs-bot-row");
const roomHubVsBotButton = document.querySelector("#room-hub-vs-bot-button");
const aiDifficultyModal = document.querySelector("#ai-difficulty-modal");
const aiDifficultyButtons = document.querySelectorAll("[data-ai-difficulty]");
const aiSetupPlayButton = document.querySelector("#ai-difficulty-play-button");
const aiDifficultyCancelButton = document.querySelector("#ai-difficulty-cancel-button");
const boardLegend = document.querySelector(".legend");
const newPuzzleButton = document.querySelector("#new-puzzle-button");
const startGameButton = document.querySelector("#start-game-button");
const statusMode = document.querySelector("#status-mode");
const statusDifficulty = document.querySelector("#status-difficulty");
const statusOperator = document.querySelector("#status-operator");
const statusEntryMode = document.querySelector("#status-entry-mode");
const statusGame = document.querySelector("#status-game");
const statusTimer = document.querySelector("#status-timer");
const statusSync = document.querySelector("#status-sync");
const roomPlayerStatus = document.querySelector("#room-player-status");
const helperText = document.querySelector("#helper-text");
const railHelp = document.querySelector("#rail-help");
const feedbackElement = document.querySelector("#game-feedback");
const modeSelectModal = document.querySelector("#mode-select-modal");
const modeOptionButtons = document.querySelectorAll("[data-game-mode]");
const universeHome = document.querySelector("#universe-home");
const universeHomeCopy = document.querySelector("#universe-home-copy");
const universeSeriesPane = document.querySelector("#universe-series-pane");
const universeSeriesGrid = document.querySelector("#universe-series-grid");
const universeCatalogPane = document.querySelector("#universe-catalog-pane");
const universeCatalogTitle = document.querySelector("#universe-catalog-title");
const universeCatalogCopy = document.querySelector("#universe-catalog-copy");
const universeVariantGrid = document.querySelector("#universe-variant-grid");
const universeVariantPane = document.querySelector("#universe-variant-pane");
const universeVariantSeries = document.querySelector("#universe-variant-series");
const universeVariantTitle = document.querySelector("#universe-variant-title");
const universeVariantCopy = document.querySelector("#universe-variant-copy");
const universeVariantMeta = document.querySelector("#universe-variant-meta");
const universeVariantEnterButton = document.querySelector("#universe-variant-enter-button");
const universeRoomPane = document.querySelector("#universe-room-pane");
const roomHubModeLabel = document.querySelector("#room-hub-mode-label");
const universeHomeBackButton = document.querySelector("#universe-home-back-button");
const universeHomeBoardButton = document.querySelector("#universe-home-board-button");
// The Classic rooms entries (Lobby / Theme Rooms) are the arena nav's only content now, so the
// nav itself is the switch: shown on the Classic series page and nowhere else.
const universeArenaNav = document.querySelector("#universe-home .universe-arena-nav");
const openUniverseHomeButton = document.querySelector("#open-universe-home-button");
const roomHubTitle = document.querySelector("#room-hub-title");
const roomHubCopy = document.querySelector("#room-hub-copy");
const roomHubStatus = document.querySelector("#room-hub-status");
const roomEnvironmentBadge = document.querySelector("#room-environment-badge");
const roomHubMeta = document.querySelector(".room-hub-meta");
const roomHubNav = document.querySelector("#room-hub-nav");
const roomHubBackButton = document.querySelector("#room-hub-back-button");
const roomHubEntryPane = document.querySelector("#room-hub-entry-pane");
const roomHubCreatePane = document.querySelector("#room-hub-create-pane");
const roomHubJoinEntryCopy = document.querySelector("#room-hub-join-entry-copy");
const roomHubAutoJoinCopy = document.querySelector("#room-hub-auto-join-copy");
const roomControlGroup = document.querySelector(".room-control-group");
const roomSummaryTitle = document.querySelector("#room-summary-title");
const roomSummaryCopy = document.querySelector("#room-summary-copy");
const openRoomHubButton = document.querySelector("#open-room-hub-button");
const copyRoomLinkButton = document.querySelector("#copy-room-link-button");
const roomInviteBlock = document.querySelector(".room-invite-block");
const roomInviteField = document.querySelector("#room-invite-field");
const copyRoomLinkInlineButton = document.querySelector("#copy-room-link-inline-button");
const enterCreatedRoomButton = document.querySelector("#enter-created-room-button");
const roomHubEnterCreateButton = document.querySelector("#room-hub-enter-create-button");
const roomJoinTabCodeButton = document.querySelector("#room-join-tab-code");
const roomJoinTabLinkButton = document.querySelector("#room-join-tab-link");
const roomJoinFormCode = document.querySelector("#room-join-form-code");
const roomJoinFormLink = document.querySelector("#room-join-form-link");
const roomJoinAutoButton = document.querySelector("#room-join-auto-button");
const roomJoinCodeInput = document.querySelector("#room-join-code-input");
const roomJoinPasswordInput = document.querySelector("#room-join-password-input");
const roomJoinLinkInput = document.querySelector("#room-join-link-input");
const roomJoinByCodeButton = document.querySelector("#room-join-by-code-button");
const roomJoinByLinkButton = document.querySelector("#room-join-by-link-button");
const roomCreateNameInput = document.querySelector("#room-create-name-input");
const roomCreatePasswordInput = document.querySelector("#room-create-password-input");
const roomCreateButton = document.querySelector("#room-create-button");
const roomCreateLinkButton = document.querySelector("#room-create-link-button");
const exitToModeSelectButton = document.querySelector("#exit-to-mode-select-button");
const rankedPanel = document.querySelector("#ranked-panel");
const rankedPlayerNameDisplay = document.querySelector("#ranked-player-name-display");
const rankedPlayerNameCopy = document.querySelector("#ranked-player-name-copy");
const rankedCurrentTime = document.querySelector("#ranked-current-time");
const rankedCurrentRank = document.querySelector("#ranked-current-rank");
const rankedLeaderboardSubtitle = document.querySelector("#ranked-leaderboard-subtitle");
const rankedLeaderboardStatus = document.querySelector("#ranked-leaderboard-status");
const rankedLeaderboardList = document.querySelector("#ranked-leaderboard-list");
const rankedChangeNameButton = document.querySelector("#ranked-change-name-button");
const rankedProfileModal = document.querySelector("#ranked-profile-modal");
const rankedPlayerNameInput = document.querySelector("#ranked-player-name-input");
const rankedProfileCancelButton = document.querySelector("#ranked-profile-cancel-button");
const rankedProfileSaveButton = document.querySelector("#ranked-profile-save-button");
const winModal = document.querySelector("#win-modal");
const winTitle = document.querySelector("#win-title");
const winCopy = document.querySelector("#win-copy");
const winTime = document.querySelector("#win-time");
const winHighlights = document.querySelector("#win-highlights");
const copyBattleReportButton = document.querySelector("#copy-battle-report-button");
const closeWinModalButton = document.querySelector("#close-win-modal");
const pageLinkButtons = document.querySelectorAll(".page-link-button");
// The Classic board shell. While a full-screen overlay (the Universe lobby, the butterfly, the
// Theme Rooms) owns the screen, the shell behind it is made `inert` so its own nav chips — the top
// bar's Lobby / Theme Rooms / Home — cannot keep keyboard focus and answer the next Enter or Space.
const appShell = document.querySelector(".app-shell");
const defaultTopbarEyebrowText = topbarEyebrow?.textContent || "";
const defaultTopbarTitleText = topbarTitle?.textContent || "";
const defaultTopbarSubtitleText = topbarSubtitle?.textContent || "";
let timerIntervalId = null;
let vipSkinLinkElement = null;
let vipSkinLoadToken = 0;

function setControlsDrawerOpen(isOpen) {
  document.body.dataset.controlsOpen = isOpen ? "true" : "false";
  controlDrawerToggle?.setAttribute("aria-expanded", isOpen ? "true" : "false");
  controlDrawerToggle?.setAttribute("aria-label", isOpen ? "Close controls" : "Open controls");

  if (controlDrawerBackdrop) {
    controlDrawerBackdrop.hidden = !isOpen;
  }
}

function openModeSelectModal() {
  if (!modeSelectModal) {
    return;
  }

  modeSelectModal.classList.remove("hidden");
  modeSelectModal.setAttribute("aria-hidden", "false");
}

function closeModeSelectModal() {
  if (!modeSelectModal) {
    return;
  }

  modeSelectModal.classList.add("hidden");
  modeSelectModal.setAttribute("aria-hidden", "true");
}

/**
 * The Universe lobby is the product's home: three series, then the variants of a series, then the
 * modes of the one implemented variant. It is a *view* layered over the existing Classic board, and
 * it keeps its own navigation state outside `state` on purpose so it can never compete with the one
 * authoritative game mode (`state.gameMode`) or the one round store (`state.sessions`). The
 * `selectedMode` concept from the product spec is exactly `state.gameMode` — nothing here copies it.
 */
const universeNav = {
  // "series" (three series), "cards" (a series' modes or catalogue), "variant" (one catalogue entry),
  // "room" (the Co-op / Versus room lobby, which is the multiplayer entrance).
  view: "series",
  seriesId: null,
  variantId: null,
  // The Classic board size the player has picked in the lobby, or null when they have not picked one
  // — in which case the live board's own size stands. It is a *pending* choice on purpose: the lobby
  // overlays a running game, so nothing here may move `state.boardSize` until the player actually
  // enters a mode, where the one mode entry adopts it.
  boardSize: null,
};

function getVariantRegistry() {
  return window.SUDOKU_VARIANTS || null;
}

function isUniverseHomeOpen() {
  return Boolean(universeHome) && !universeHome.classList.contains("hidden");
}

function getImplementationStatusLabel(status) {
  if (status === "available") {
    return "Available";
  }

  if (status === "research") {
    return "In research";
  }

  return "Coming Soon";
}

/** The short, player-facing name of a series, for controls that must fit on one line. */
function getSeriesShortName(seriesId) {
  if (seriesId === "shape") {
    return "Shape";
  }

  if (seriesId === "dimension") {
    return "Dimension";
  }

  if (seriesId === "classic") {
    return "Classic";
  }

  return "Universe";
}

/* ----------------------------------------------------------------- *
 * Cross-series switch guard
 *
 * A Classic multiplayer seat belongs to the room server: it is released through exactly one call,
 * `room:leave`, and only once the server has acknowledged it. Walking from a live Classic room into
 * Shape or Dimension must therefore never be silent — the seat stays the player's until they choose
 * to give it up, and a plain series click never reads as an exit. The dialog is built here rather
 * than put in the three entry documents so one surface stays identical everywhere and no document
 * has to agree on a new id.
 * ----------------------------------------------------------------- */

const SERIES_SWITCH_GUARD_ID = "series-switch-guard";
// The continuation to run once a seat has actually been released, or null while the guard is closed.
let pendingSeriesSwitch = null;

/** Whether this player is seated in a live Classic multiplayer room right now. */
function hasActiveMultiplayerRoom() {
  return isRoomMultiplayerMode() && Boolean(state.roomId);
}

function ensureSeriesSwitchGuard() {
  let guard = document.getElementById(SERIES_SWITCH_GUARD_ID);

  if (guard) {
    return guard;
  }

  guard = document.createElement("div");
  guard.id = SERIES_SWITCH_GUARD_ID;
  guard.className = "modal-backdrop hidden";
  guard.setAttribute("aria-hidden", "true");

  const card = document.createElement("div");
  card.className = "modal-card";
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-modal", "true");
  card.setAttribute("aria-labelledby", "series-switch-guard-title");

  const eyebrow = document.createElement("p");
  eyebrow.className = "modal-eyebrow";
  eyebrow.textContent = "Still in a room";

  const title = document.createElement("h2");
  title.id = "series-switch-guard-title";
  title.textContent = "Leave your room?";

  const copy = document.createElement("p");
  copy.className = "modal-copy";
  copy.textContent = "You are still seated in a multiplayer room. Stay where you are, or release your seat and switch series.";

  const actions = document.createElement("div");
  actions.className = "room-hub-inline-actions";

  const continueButton = document.createElement("button");
  continueButton.type = "button";
  continueButton.className = "chip-button secondary-chip-button";
  continueButton.dataset.seriesSwitchGuard = "continue";
  continueButton.textContent = "Continue current room";

  const leaveButton = document.createElement("button");
  leaveButton.type = "button";
  leaveButton.className = "chip-button";
  leaveButton.dataset.seriesSwitchGuard = "leave";
  leaveButton.textContent = "Leave room and switch";

  actions.append(continueButton, leaveButton);
  card.append(eyebrow, title, copy, actions);
  guard.appendChild(card);

  guard.addEventListener("click", (event) => {
    const choice = event.target instanceof Element
      ? event.target.closest("[data-series-switch-guard]")
      : null;

    if (!choice) {
      return;
    }

    if (choice.dataset.seriesSwitchGuard === "continue") {
      // "Continue" is the cancel path: nothing changes, the seat is untouched and the round carries
      // on exactly as it was. The dialog just closes.
      closeSeriesSwitchGuard();
      return;
    }

    const proceed = pendingSeriesSwitch;
    // Release first, switch second. The seat is dropped through the one `room:leave` path, and only
    // once the server confirms it; a failure keeps the player in the room they are actually still in
    // and leaves the series where it was, so the lobby never disagrees with the room it sits over.
    leaveCurrentRoom()
      .then(() => {
        clearMultiplayerRoomBinding();
        closeSeriesSwitchGuard();
        if (typeof proceed === "function") {
          proceed();
        }
      })
      .catch((error) => {
        state.lastRoomError = error.message || "Failed to leave the room.";
        updateSyncStatus("Offline");
        closeSeriesSwitchGuard();
        updateFeedback("Could not leave the room. You are still seated.");
      });
  });

  document.body.appendChild(guard);
  return guard;
}

function closeSeriesSwitchGuard() {
  const guard = document.getElementById(SERIES_SWITCH_GUARD_ID);
  pendingSeriesSwitch = null;

  if (guard) {
    guard.classList.add("hidden");
    guard.setAttribute("aria-hidden", "true");
  }
}

/** Ask before a series switch would cost a live seat. `onSwitch` runs only after the seat is gone. */
function openSeriesSwitchGuard(onSwitch) {
  const guard = ensureSeriesSwitchGuard();

  if (!guard) {
    return;
  }

  pendingSeriesSwitch = typeof onSwitch === "function" ? onSwitch : null;
  guard.classList.remove("hidden");
  guard.setAttribute("aria-hidden", "false");

  const continueButton = guard.querySelector('[data-series-switch-guard="continue"]');
  continueButton?.focus();
}

/**
 * Marks the Classic board shell unreachable while a full-screen overlay owns the screen.
 *
 * The overlays are siblings of the shell, so without this the shell's own nav chips stay tabbable
 * behind the overlay: a keyboard player tabbing out of the lobby lands on a chip they cannot see and
 * the next Enter drives the hidden board. `inert` removes the whole subtree from the tab order and
 * the accessibility tree in one move, and is a no-op wherever it is unsupported.
 */
function setAppShellInert(isInert) {
  if (appShell) {
    appShell.toggleAttribute("inert", Boolean(isInert));
  }
}

/** The shell is inert for exactly as long as one of the three full-screen overlays is showing. */
function syncAppShellInert() {
  const universeOpen = Boolean(universeHome) && !universeHome.classList.contains("hidden");
  setAppShellInert(universeOpen || isShapeShiftViewOpen() || isShapeEchoViewOpen() || isVvipRoomsViewOpen());
}

function createUniverseCard(config) {
  const registry = getVariantRegistry();
  const card = document.createElement("button");
  card.type = "button";
  card.className = config.className;

  Object.entries(config.dataset || {}).forEach(([key, value]) => {
    card.dataset[key] = value;
  });

  // `tone` drives the available/locked treatment and `selected` marks the mode the player is
  // already in when the lobby is reopened over a live board. Both are presentational: the chosen
  // mode is read from the authoritative state, never written from here.
  if (config.tone) {
    card.dataset.tone = config.tone;
  }

  if (config.selected) {
    card.dataset.selected = "true";
  }

  // The one headline entry of a catalogue — today the shipped Shape Shift — is marked so the
  // stylesheet can give it a louder surface and a corner flag without changing the grid rhythm.
  if (config.featured) {
    card.dataset.featured = "true";
  }

  // The mode cards are one single-select group, so each reports its pressed state to assistive
  // tech; the series and catalogue cards are not toggles and carry no such attribute.
  if (typeof config.pressed === "boolean") {
    card.setAttribute("aria-pressed", config.pressed ? "true" : "false");
  }

  // A locked difficulty is a leaf: unlike a catalogue card, it opens no pane, so it is disabled
  // outright and can never be clicked into a game that has not been generated.
  if (config.disabled) {
    card.disabled = true;
    card.setAttribute("aria-disabled", "true");
  }

  const icon = document.createElement("span");
  // The series cards open with a large decorative play graphic; the catalogue and mode tiles keep
  // the smaller icon. Both are authored markup from the registry, never player input.
  const hasArt = Boolean(config.art);
  icon.className = hasArt ? "universe-card-art" : "universe-card-icon";
  icon.setAttribute("aria-hidden", "true");
  icon.innerHTML = hasArt ? registry.getSeriesArtSvg(config.art) : registry.getIconSvg(config.iconKey);
  card.appendChild(icon);

  // The corner flag that marks the catalogue's headline entry. It is real text, so a screen reader
  // hears "Featured" as part of the card's name rather than reading a decorative CSS shape.
  if (config.featured) {
    const flag = document.createElement("span");
    flag.className = "universe-card-flag";
    flag.textContent = "Featured";
    card.appendChild(flag);
  }

  const body = document.createElement("span");
  body.className = "universe-card-body";

  const title = document.createElement("strong");
  title.className = "universe-card-title";
  title.textContent = config.title;
  body.appendChild(title);

  const copy = document.createElement("span");
  copy.className = "universe-card-copy";
  copy.textContent = config.copy;
  body.appendChild(copy);

  if (config.statusLabel) {
    const status = document.createElement("span");
    status.className = "universe-card-status";
    status.textContent = config.statusLabel;
    body.appendChild(status);
  }

  card.appendChild(body);

  // The clear action row a series card closes with. The whole card is the one control, so this is a
  // plain label — "PLAY CLASSIC" or "EXPLORE" — and never a second, nested button.
  if (config.actionLabel) {
    const action = document.createElement("span");
    action.className = "universe-card-action";
    action.textContent = config.actionLabel;
    card.appendChild(action);
  }

  return card;
}

function renderUniverseSeriesGrid(registry) {
  if (!universeSeriesGrid) {
    return;
  }

  universeSeriesGrid.innerHTML = "";

  registry.series.forEach((series) => {
    const variants = registry.getVariantsForSeries(series.seriesId);
    const playable = variants.filter((entry) => entry.implementationStatus === "available").length;
    // Classic is the series that ships today, so its card invites a game ("PLAY CLASSIC"); the two
    // planned series can only open their catalogue ("EXPLORE"). The action word is what keeps a
    // browsable card from reading as a playable one.
    const isPlayable = series.seriesId === "classic" && playable > 0;

    universeSeriesGrid.appendChild(createUniverseCard({
      className: "universe-card universe-series-card",
      dataset: {
        universeAction: "open-series",
        seriesId: series.seriesId,
        accent: series.accent || "cyan",
      },
      tone: playable > 0 ? "available" : "locked",
      art: series.seriesId,
      title: series.displayName,
      copy: series.tagline || series.description,
      actionLabel: isPlayable ? "PLAY CLASSIC" : "EXPLORE",
    }));
  });
}

// The Shape catalogue is a two-tier reading list — the shipped games as full-width headline
// cards, the nearest roadmap entry and the rest as smaller tiers — rather than a flat grid of
// equal tiles. The tiering is a catalogue-presentation decision, so it lives here rather than in
// the registry data; every entry the registry holds still appears somewhere below, so no future
// gameplay is dropped.
const SHAPE_CATALOG_COMING_NEXT_IDS = ["shape-path"];
// Short, catalogue-sized copy for the named Shape entries. Each variant keeps its longer
// registry description for the variant detail pane; only the catalogue tile reads this line.
const SHAPE_CATALOG_COPY = {
  butterfly: "Fold butterfly wings. Solve mirrored pairs.",
  // The second shipped game advertises what it actually ships: the frozen 5,500-puzzle bank and
  // its two ways to play, so the card reads as a playable game rather than a roadmap entry.
  "shape-echo": "Six-petal snowflake with echoed branches. 5,500 puzzles · Daily & Free Play.",
  "shape-path": "Follow the path to solve.",
};
// Per-game accent for the two headline Shape cards. Shape Shift keeps the series violet; Shape
// Echo carries its own ice-blue, so the pair reads as one family with two identities.
const SHAPE_CATALOG_ACCENT = {
  butterfly: "amethyst",
  "shape-echo": "ice",
};

/** The one-line "Easy · Medium" chip for a variant whose levels are playable today, else null. */
function getAvailableDifficultyLabel(variant) {
  const levels = Array.isArray(variant.difficulties) ? variant.difficulties : [];
  const names = levels
    .filter((level) => level.status === "available")
    .map((level) => level.displayName);

  return names.length > 0 ? names.join(" · ") : null;
}

/**
 * The Shape series' catalogue, laid out as full-width headline cards over the roadmap. Every game
 * that ships today (Shape Shift, then Shape Echo) takes one full-width `universe-featured-card`
 * stacked in registration order — identical mark, type, spacing and PLAY rhythm, differing only by
 * accent — so neither shipped game is demoted to a compact grid tile. The nearest roadmap entry
 * ("Coming Next") and the remaining registered shapes follow as smaller tiers. It is deliberately
 * Shape-only — the Dimension catalogue keeps its flat `data-grid="catalog"` rhythm.
 */
function renderShapeCatalog(registry, series) {
  const variants = registry.getVariantsForSeries(series.seriesId);
  const comingNext = SHAPE_CATALOG_COMING_NEXT_IDS
    .map((variantId) => variants.find((entry) => entry.variantId === variantId))
    .filter(Boolean);
  // Every shipped Shape game (Shape Shift, Shape Echo) is a headline card, in registration order.
  const headline = variants.filter((entry) => entry.implementationStatus === "available"
    && comingNext.indexOf(entry) === -1);
  const more = variants.filter((entry) => headline.indexOf(entry) === -1
    && comingNext.indexOf(entry) === -1);

  universeVariantGrid.dataset.grid = "shape";

  headline.forEach((variant) => {
    universeVariantGrid.appendChild(createUniverseCard({
      // It keeps the shared `universe-variant-card` class — it is still one entry of the Shape
      // catalogue — and the `universe-featured-card` modifier gives both games the same full-width
      // headline layout. Only the per-game accent differs.
      className: "universe-card universe-variant-card universe-featured-card",
      dataset: {
        // The headline card enters through the same variant pane the flat catalogue used, so the
        // player still picks a shipped level there. No second entry path is introduced.
        universeAction: "open-variant",
        variantId: variant.variantId,
        accent: SHAPE_CATALOG_ACCENT[variant.variantId] || series.accent || "amethyst",
      },
      tone: "available",
      iconKey: variant.iconKey,
      title: variant.displayName,
      copy: SHAPE_CATALOG_COPY[variant.variantId] || variant.description,
      statusLabel: getAvailableDifficultyLabel(variant),
      actionLabel: "PLAY",
    }));
  });

  if (comingNext.length > 0) {
    universeVariantGrid.appendChild(createShapeCatalogSection(
      "Coming Next",
      "universe-coming-grid",
      comingNext.map((variant) => createUniverseCard({
        className: "universe-card universe-variant-card universe-coming-card",
        dataset: { universeAction: "open-variant", variantId: variant.variantId, accent: series.accent || "amethyst" },
        tone: "locked",
        iconKey: variant.iconKey,
        title: variant.displayName,
        copy: SHAPE_CATALOG_COPY[variant.variantId] || variant.description,
        statusLabel: getImplementationStatusLabel(variant.implementationStatus),
      })),
    ));
  }

  if (more.length > 0) {
    universeVariantGrid.appendChild(createShapeCatalogSection(
      "More Shapes",
      "universe-more-grid",
      more.map((variant) => createUniverseCard({
        className: "universe-card universe-variant-card universe-more-tile",
        dataset: { universeAction: "open-variant", variantId: variant.variantId, accent: series.accent || "amethyst" },
        tone: "locked",
        iconKey: variant.iconKey,
        title: variant.displayName,
        copy: "",
        statusLabel: getImplementationStatusLabel(variant.implementationStatus),
      })),
    ));
  }
}

/** One titled tier of the Shape catalogue: a small section heading over a grid of cards. */
function createShapeCatalogSection(title, gridClassName, cards) {
  const section = document.createElement("section");
  section.className = "universe-catalog-section";

  const heading = document.createElement("h4");
  heading.className = "universe-catalog-section-title";
  heading.textContent = title;
  section.appendChild(heading);

  const grid = document.createElement("div");
  grid.className = gridClassName;
  cards.forEach((card) => grid.appendChild(card));
  section.appendChild(grid);

  return section;
}

/**
 * The board the Classic mode cards will enter: the size the player picked in the lobby, or — when
 * they have not picked one — the size of the board already on screen. It is a read for display;
 * `applyGameModeSelection()` is what actually moves `state.boardSize`.
 */
function getUniverseBoardSize() {
  return resolveClientBoardSize(universeNav.boardSize || state.boardSize);
}

/**
 * The Classic page's board-size selector: one compact chip per size the registry ships, with the
 * chosen one marked. It is the step *above* the four mode tiles — the same modes run on every size,
 * so a size is never modelled as a mode — and picking a chip only records the choice in the lobby's
 * own navigation state.
 */
function createUniverseBoardSizeSection(registry) {
  const sizes = Array.isArray(registry.classicBoardSizes) ? registry.classicBoardSizes : [];
  const currentSize = getUniverseBoardSize();

  const section = document.createElement("section");
  section.className = "universe-size-section";

  const heading = document.createElement("h4");
  heading.className = "universe-size-title";
  heading.id = "universe-board-size-label";
  heading.textContent = "Board size";
  section.appendChild(heading);

  const group = document.createElement("div");
  group.className = "universe-size-grid";
  group.setAttribute("role", "group");
  group.setAttribute("aria-labelledby", heading.id);

  sizes.forEach((entry) => {
    const size = resolveClientBoardSize(entry.boardSize);
    const isSelected = size === currentSize;
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "universe-size-chip";
    chip.dataset.universeAction = "choose-size";
    chip.dataset.boardSize = String(size);
    chip.setAttribute("aria-pressed", isSelected ? "true" : "false");

    if (isSelected) {
      chip.dataset.selected = "true";
    }

    const label = document.createElement("strong");
    label.className = "universe-size-label";
    label.textContent = entry.displayName;
    chip.appendChild(label);

    if (entry.tagline) {
      const tagline = document.createElement("span");
      tagline.className = "universe-size-tagline";
      tagline.textContent = entry.tagline;
      chip.appendChild(tagline);
    }

    group.appendChild(chip);
  });

  section.appendChild(group);
  return section;
}

function renderUniverseCardsGrid(registry, series) {
  if (!universeVariantGrid) {
    return;
  }

  universeVariantGrid.innerHTML = "";

  if (series.seriesId === "classic") {
    // The Classic series opens its four live modes as a fixed 2x2 block — the four modes must read as
    // one block rather than the ragged 3+1 an auto-fit track produced at some widths.
    universeVariantGrid.dataset.grid = "modes";

    // Above the modes sits the one board parameter the four of them share: the size. The same four
    // modes run on every size, so the size is a choice *below* the mode, never a fifth mode tile.
    universeVariantGrid.appendChild(createUniverseBoardSizeSection(registry));

    // Classic ships exactly one implemented variant and all four of its modes are live, so the
    // series card opens those modes directly rather than adding a catalogue step in front of a game
    // that already works.
    const variant = registry.getVariant("classic", "classic-9x9");
    const modes = variant ? variant.availableModes : [];

    modes.forEach((modeId) => {
      const mode = registry.getMode(modeId);

      if (!mode) {
        return;
      }

      // The one live mode is remembered by the authoritative round, so reopening the lobby over a
      // running game can mark the tile the player is already on. It is a read for display only.
      const isCurrentMode = modeId === state.gameMode;

      // Every Classic mode is live, so each tile closes with a PLAY NOW action. Like the series
      // cards, that action is a label inside the one card-button, never a second control.
      universeVariantGrid.appendChild(createUniverseCard({
        className: "universe-card universe-mode-card",
        dataset: {
          universeAction: "choose-mode",
          universeMode: modeId,
          accent: series.accent || "cyan",
        },
        tone: "available",
        selected: isCurrentMode,
        pressed: isCurrentMode,
        iconKey: mode.iconKey,
        title: mode.displayName,
        copy: mode.description,
        actionLabel: "PLAY NOW",
      }));
    });

    return;
  }

  // The Shape series gets its own three-tier layout; the Dimension catalogue and any future series
  // keep the flat rhythm.
  if (series.seriesId === "shape") {
    renderShapeCatalog(registry, series);
    return;
  }

  universeVariantGrid.dataset.grid = "catalog";

  registry.getVariantsForSeries(series.seriesId).forEach((variant) => {
    // A shipped variant invites play and opens its own detail pane — which, for Shape Shift, is
    // where its Easy level is chosen. Every other entry is a catalogue card that states its status.
    const isPlayable = variant.implementationStatus === "available";

    universeVariantGrid.appendChild(createUniverseCard({
      className: "universe-card universe-variant-card",
      dataset: {
        universeAction: "open-variant",
        variantId: variant.variantId,
        accent: series.accent || "cyan",
      },
      tone: variant.implementationStatus === "available" ? "available" : "locked",
      // The series' headline variant (Shape Shift, the one playable entry today) is flagged by the
      // registry, so the catalogue's emphasis follows the data rather than a hard-coded id here.
      featured: Boolean(variant.featured),
      iconKey: variant.iconKey,
      title: variant.displayName,
      copy: variant.description,
      statusLabel: isPlayable ? null : getImplementationStatusLabel(variant.implementationStatus),
      actionLabel: isPlayable ? "PLAY" : null,
    }));
  });
}

function renderUniverseVariantDetail(registry) {
  const variant = registry.getVariant(universeNav.seriesId, universeNav.variantId);

  if (!variant) {
    universeNav.view = "cards";
    renderUniverseHome();
    return;
  }

  const series = registry.getSeries(variant.seriesId);

  if (universeVariantSeries) {
    universeVariantSeries.textContent = series ? series.displayName : "";
  }

  if (universeVariantTitle) {
    universeVariantTitle.textContent = variant.displayName;
  }

  if (universeVariantCopy) {
    universeVariantCopy.textContent = variant.description;
  }

  // The technical status table (rule version, planned modes, requirements) is internal bookkeeping:
  // it stays in the registry and the docs and is cleared here, so a player only ever reads the
  // title, the short description, the level list and the way in. `[hidden]` wins over the element's
  // own grid layout, so clearing it is also what collapses the empty panel.
  if (universeVariantMeta) {
    universeVariantMeta.innerHTML = "";
    universeVariantMeta.hidden = true;
  }

  // A variant whose playability is split by level (Shape Shift and Shape Echo) paints one card per
  // level: the shipped level plays, the rest stay catalogue entries. A variant with no levels clears
  // the grid so this shared pane can never show the previous variant's levels behind a new title.
  const difficultyGrid = getVariantDifficultyGrid();
  const difficulties = Array.isArray(variant.difficulties) ? variant.difficulties : [];
  // Shape Echo is a distinct variant with its own route, so its levels open `play-shape-echo`;
  // every other shipped variant keeps the Shape Shift entry.
  const isEcho = variant.variantId === "shape-echo";
  const playAction = isEcho ? "play-shape-echo" : "play-shape-shift";
  const playCopy = isEcho ? "Play today's daily snowflake." : "Play today's daily butterfly.";

  if (difficultyGrid) {
    difficultyGrid.innerHTML = "";
    difficultyGrid.classList.toggle("hidden", difficulties.length === 0);

    difficulties.forEach((level) => {
      const isPlayable = level.status === "available";

      difficultyGrid.appendChild(createUniverseCard({
        className: "universe-card universe-difficulty-card",
        dataset: {
          // Only the shipped level reaches the game; a locked level carries an action no branch
          // answers, so a click is inert even before the card is disabled.
          universeAction: isPlayable ? playAction : "locked-difficulty",
          universeDifficulty: level.difficultyId,
          accent: series ? series.accent || "cyan" : "cyan",
        },
        tone: isPlayable ? "available" : "locked",
        iconKey: variant.iconKey,
        title: level.displayName,
        // The detail pane above already carries the full description, so the card only adds what
        // the pane does not: whether this level can be played right now.
        copy: isPlayable ? playCopy : "Not available yet.",
        statusLabel: isPlayable ? null : "Coming Soon",
        actionLabel: isPlayable ? "PLAY" : null,
        disabled: !isPlayable,
      }));
    });
  }

  // The shared Enter button is the notice for a wholly-unplayable catalogue entry. A variant that
  // enters through its own level cards steps aside, so it never reads "Coming Soon" beside a
  // playable Easy.
  if (universeVariantEnterButton) {
    universeVariantEnterButton.hidden = difficulties.length > 0;
    universeVariantEnterButton.disabled = true;
    universeVariantEnterButton.textContent = getImplementationStatusLabel(variant.implementationStatus);
  }
}

function renderUniverseHome() {
  const registry = getVariantRegistry();

  if (!registry || !universeHome) {
    return;
  }

  const view = universeNav.view;
  const series = universeNav.seriesId ? registry.getSeries(universeNav.seriesId) : null;

  // `data-view` / `data-series` let the stylesheet tell the Universe root from a series page. A
  // catalogue page leads with its own series title, so the arena hero steps back to a single quiet
  // line there; the root and the Classic mode picker keep the full hero.
  universeHome.dataset.view = view;
  universeHome.dataset.series = universeNav.seriesId || "";

  universeSeriesPane?.classList.toggle("hidden", view !== "series");
  universeCatalogPane?.classList.toggle("hidden", view !== "cards");
  universeVariantPane?.classList.toggle("hidden", view !== "variant");
  universeRoomPane?.classList.toggle("hidden", view !== "room");

  // The room lobby is a live surface, not a static pane: its status line, its disabled buttons and
  // the invite block all read from the room state, so it is repainted whenever the lobby is shown.
  if (view === "room") {
    renderRoomHub();
  }

  // Back steps one level up, and only exists below the root. Its label names where it returns to,
  // so "Back" never leaves the player guessing which series they are walking out of: the series
  // root is the Universe, the catalogue of a series is that series.
  if (universeHomeBackButton) {
    // A locked build has no aggregator root above it — that root is the main site's multi-series
    // lobby, the one surface the lock keeps shut — so the step that would walk up from the series'
    // mode cards to it is removed rather than merely painted over.
    const lockedBuildAtCards = Boolean(getLockedSeriesId()) && view === "cards";
    universeHomeBackButton.hidden = view === "series" || lockedBuildAtCards;
    universeHomeBackButton.textContent = view === "room"
      ? "Back to modes"
      : view === "variant"
        ? `Back to ${getSeriesShortName(universeNav.seriesId)}`
        : "Back to Universe";
  }

  // The Classic rooms entries (Lobby / Theme Rooms) belong to the Classic series alone. The nav is
  // shown on the Classic page and hidden — out of the tab order and out of the accessibility tree,
  // not merely painted over — everywhere else, so the Universe root and the Shape / Dimension
  // catalogues can never offer a door into the Classic lobby.
  if (universeArenaNav) {
    universeArenaNav.hidden = !(view === "cards" && universeNav.seriesId === "classic");
  }

  // The lobby is only a layer when a mode is already active underneath, so "Back to board" is
  // offered exactly then.
  if (universeHomeBoardButton) {
    universeHomeBoardButton.hidden = !state.gameMode;
  }

  if (view === "series") {
    if (universeHomeCopy) {
      universeHomeCopy.textContent = "Choose a series to begin.";
    }

    renderUniverseSeriesGrid(registry);
    return;
  }

  if (view === "cards") {
    if (!series) {
      universeNav.view = "series";
      renderUniverseHome();
      return;
    }

    if (universeCatalogTitle) {
      universeCatalogTitle.textContent = series.displayName;
    }

    if (universeCatalogCopy) {
      universeCatalogCopy.textContent = series.description;
    }

    if (universeHomeCopy) {
      universeHomeCopy.textContent = series.tagline || "";
    }

    renderUniverseCardsGrid(registry, series);
    return;
  }

  if (view === "room") {
    // The room pane paints itself through `renderRoomHub()` above; nothing else on the lobby is
    // rebuilt for it, so the `variant` fall-through below is never reached with this view.
    if (universeHomeCopy) {
      universeHomeCopy.textContent = "Create a room or join the one your friend already opened.";
    }

    return;
  }

  renderUniverseVariantDetail(registry);
}

function openUniverseHome() {
  // The Universe lobby is the product's mode-selection surface. The legacy picker is kept as the
  // internal fallback the product spec allows, so a document that cannot paint the lobby still lets
  // the player choose a mode instead of stranding them on a board with no way forward.
  if (!universeHome || !getVariantRegistry()) {
    openModeSelectModal();
    return;
  }

  // A locked build serves exactly one series, so it never passes through the aggregator's series
  // picker: the lobby opens one level deeper, directly on that series' own entry pane. Inside a
  // Discord embed this is what keeps the player off the main site's lobby and on the sub-app's mode
  // cards (Classic / Arcade Versus / Co-op); with an explicit `?series=` it is the same door taken on
  // the open web, so the lock is testable without the host.
  const lockedSeriesId = getLockedSeriesId();

  if (lockedSeriesId) {
    universeNav.view = "cards";
    universeNav.seriesId = lockedSeriesId;
    universeNav.variantId = null;
    universeNav.boardSize = null;
    renderUniverseHome();
    universeHome.classList.remove("hidden");
    universeHome.setAttribute("aria-hidden", "false");
    document.body.classList.add("universe-home-open");
    syncAppShellInert();
    return;
  }

  universeNav.view = "series";
  universeNav.seriesId = null;
  universeNav.variantId = null;
  // A fresh visit to the lobby starts with no pending size, so the selector opens on the board that
  // is actually on screen rather than a size left over from an earlier visit.
  universeNav.boardSize = null;
  renderUniverseHome();
  universeHome.classList.remove("hidden");
  universeHome.setAttribute("aria-hidden", "false");
  document.body.classList.add("universe-home-open");
  syncAppShellInert();
}

function openUniverseRoomLobby() {
  // The Co-op / Versus entrance. It is a pane of the lobby, so the room controls, their ids and the
  // room runtime all stay where they were and only the surface changes. `seriesId` is pinned to
  // Classic so the lobby's Back step returns to the four mode cards the player came from, and the
  // home's own fallback picker still covers a document without a variant registry.
  if (!universeHome || !getVariantRegistry()) {
    openModeSelectModal();
    return;
  }

  universeNav.view = "room";
  universeNav.seriesId = "classic";
  universeNav.variantId = null;
  renderUniverseHome();
  universeHome.classList.remove("hidden");
  universeHome.setAttribute("aria-hidden", "false");
  document.body.classList.add("universe-home-open");
  syncAppShellInert();
}

function closeUniverseHome() {
  if (!universeHome) {
    return;
  }

  universeHome.classList.add("hidden");
  universeHome.setAttribute("aria-hidden", "true");
  document.body.classList.remove("universe-home-open");
  syncAppShellInert();
}

function isUniverseRoomLobbyOpen() {
  return Boolean(universeHome)
    && !universeHome.classList.contains("hidden")
    && universeNav.view === "room";
}

function handleUniverseHomeClick(event) {
  const trigger = event.target instanceof Element
    ? event.target.closest("[data-universe-action]")
    : null;

  if (!trigger || !universeHome?.contains(trigger)) {
    return;
  }

  // Any recognised lobby action — opening a series or variant, stepping Back, dismissing the lobby,
  // or choosing a mode — is the player navigating by hand, so it counts before the branch is picked.
  notePlayerNavigation();
  const action = trigger.dataset.universeAction;

  if (action === "close") {
    // Dismissing the room lobby is the player changing their mind, so a room request still waiting on
    // an authorization page must never be executed afterwards. The same rule the old picker's
    // backdrop had; the lobby's own Back step keeps the intent, because that one only walks up one
    // level of the lobby.
    if (universeNav.view === "room") {
      clearRoomActionIntent();
    }

    closeUniverseHome();
    return;
  }

  if (action === "back") {
    if (universeNav.view === "variant") {
      universeNav.view = "cards";
      universeNav.variantId = null;
    } else if (universeNav.view === "room") {
      // Leaving the room lobby returns to the mode cards it was opened from, not all the way to the
      // series root — the player is backing out of one decision, not out of the whole lobby.
      universeNav.view = "cards";
      universeNav.variantId = null;
    } else {
      universeNav.view = "series";
      universeNav.seriesId = null;
      universeNav.variantId = null;
    }

    renderUniverseHome();
    return;
  }

  if (action === "home") {
    // Retained for any document that still carries a Home marker; the arena nav no longer ships one,
    // so this is a no-op in the current markup rather than a control the player can reach.
    universeNav.view = "series";
    universeNav.seriesId = null;
    universeNav.variantId = null;
    renderUniverseHome();
    return;
  }

  if (action === "open-series") {
    const seriesId = trigger.dataset.seriesId || null;

    // A player standing in a live Classic multiplayer room may browse the other series, but never
    // silently: the seat stays theirs until they explicitly choose to leave it, and a plain series
    // click must not read as an exit. The guard asks which they want; only its "leave" answer
    // releases the seat, and only after the server acknowledges it.
    if (seriesId && seriesId !== "classic" && hasActiveMultiplayerRoom()) {
      openSeriesSwitchGuard(() => {
        universeNav.seriesId = seriesId;
        universeNav.variantId = null;
        universeNav.view = "cards";
        renderUniverseHome();
      });
      return;
    }

    universeNav.seriesId = seriesId;
    universeNav.variantId = null;
    universeNav.view = "cards";
    renderUniverseHome();
    return;
  }

  if (action === "open-variant") {
    universeNav.variantId = trigger.dataset.variantId || null;
    universeNav.view = "variant";
    renderUniverseHome();
    return;
  }

  if (action === "play-shape-shift") {
    // The Shape series' first shipped game. It opens a layer over the live Classic board rather than
    // choosing a mode, so it never reaches the mode-selection entry and never touches the round.
    openShapeShiftDifficulty(trigger.dataset.universeDifficulty);
    return;
  }

  if (action === "play-shape-echo") {
    // The Shape series' second shipped game. A separate variant with its own route, state, rule
    // version, saves and daily bank — opened the same way (a layer over the live Classic board),
    // never as a level inside Shape Shift.
    openShapeEchoDifficulty(trigger.dataset.universeDifficulty);
    return;
  }

  if (action === "choose-size") {
    // The Classic page's size selector. It only records the choice in the lobby's navigation state —
    // the same place the series and variant live — so a chip can be tapped over a running 9×9 board
    // without disturbing it. The one mode entry below is what adopts the size.
    universeNav.boardSize = resolveClientBoardSize(trigger.dataset.boardSize);
    renderUniverseHome();
    return;
  }

  if (action === "choose-mode") {
    const mode = trigger.dataset.universeMode;

    if (mode) {
      // The single implemented path: hand the exact runtime id to the one mode-selection entry, the
      // same one the old picker fed. Nothing shape- or dimension-specific is reachable from here.
      // The lobby's pending size rides along, so the chosen board is built at the size the player
      // picked rather than whatever the surface happened to be on.
      applyGameModeSelection(mode, universeNav.boardSize);
    }
  }
}

/* ----------------------------------------------------------------- *
 * Shape Shift - the first Shape-series game
 *
 * The butterfly is a *view* of this one document, exactly like the Universe lobby and the Theme
 * Rooms overlay: it is mounted into a layer above the live Classic board rather than loaded as a
 * page of its own. That is what keeps one Discord SDK context, one socket and one running round
 * alive underneath, so browsing to Shape can never release a multiplayer seat or disturb
 * `state.gameMode`.
 *
 * The butterfly's assets are pulled in on first entry, not on every launch, because it is a whole
 * second game: loading its engine and its 400-day manifest eagerly would slow down the Classic
 * first paint that "Playability First" puts ahead of everything else.
 * ----------------------------------------------------------------- */

// The butterfly tiers that have been generated, verified and wired to play. These are TIER ids
// (Beginner | Easy | Medium | Hard | Hell), not stream keys: the game's own regrade layer resolves a
// tier to the permanent stream key the board, save, score and rule version are keyed by, so the
// lobby never addresses a stream directly and a relabelled level can never reinterpret a shipped
// record. Medium is a dual tier (the 20-cell `hard` stream or the 24-cell `hell` stream, one fixed
// board per day), Hard is the new `hard-ef` stream and Hell the new `hell-efg` stream.
const SHAPE_SHIFT_PLAYABLE_DIFFICULTIES = new Set(["beginner", "easy", "medium", "hard", "hell"]);
const SHAPE_SHIFT_ASSET_BASE = "./shape-sudoku/shape-shift-easy/ui/";
const SHAPE_SHIFT_ASSET_VERSION = "20261219-shape-shift-v3";
const SHAPE_SHIFT_STYLESHEET = `${SHAPE_SHIFT_ASSET_BASE}styles.css?v=${SHAPE_SHIFT_ASSET_VERSION}`;
// Order matters: the engine defines `window.ShapeShiftEngine`, the frozen daily manifests are read
// by the UI at its own load time (Beginner under `ShapeShiftDailyManifest`, Easy — the 16-cell board
// on fold 9 — under `ShapeShiftDailyManifestMedium`, Medium — 20 cells under `...Hard` or 24 cells
// under `...Hell` — under `ShapeShiftDailyManifestHard` / `ShapeShiftDailyManifestHell`, Hard — the
// 24-cell board plus Balance/Triad — under `ShapeShiftDailyManifestHardEf`, Hell — 28 cells plus the
// cross-wing veins and E/F/G — under `ShapeShiftDailyManifestHellEfg`, and the round-10 expert board
// under `ShapeShiftDailyManifestHellExpert`), and `app.js` defines `window.ShapeShiftUI`.
const SHAPE_SHIFT_SCRIPTS = [
  `${SHAPE_SHIFT_ASSET_BASE}engine.js?v=${SHAPE_SHIFT_ASSET_VERSION}`,
  `${SHAPE_SHIFT_ASSET_BASE}daily-manifest.js?v=${SHAPE_SHIFT_ASSET_VERSION}`,
  `${SHAPE_SHIFT_ASSET_BASE}daily-manifest-medium.js?v=${SHAPE_SHIFT_ASSET_VERSION}`,
  `${SHAPE_SHIFT_ASSET_BASE}daily-manifest-hard.js?v=${SHAPE_SHIFT_ASSET_VERSION}`,
  `${SHAPE_SHIFT_ASSET_BASE}daily-manifest-hell.js?v=${SHAPE_SHIFT_ASSET_VERSION}`,
  `${SHAPE_SHIFT_ASSET_BASE}daily-manifest-hell-expert.js?v=${SHAPE_SHIFT_ASSET_VERSION}`,
  `${SHAPE_SHIFT_ASSET_BASE}daily-manifest-hard-ef.js?v=${SHAPE_SHIFT_ASSET_VERSION}`,
  `${SHAPE_SHIFT_ASSET_BASE}daily-manifest-hell-efg.js?v=${SHAPE_SHIFT_ASSET_VERSION}`,
  `${SHAPE_SHIFT_ASSET_BASE}app.js?v=${SHAPE_SHIFT_ASSET_VERSION}`,
];

let universeVariantDifficulties = null;
let shapeShiftView = null;
let shapeShiftMount = null;
let shapeShiftHandle = null;
let shapeShiftAssetsPromise = null;
// The Asia/Tokyo challenge day the server confirmed, or null while there is none. A null is not an
// error: the butterfly then falls back to its own local Asia/Tokyo clock.
let shapeShiftServerDate = null;

/** The grid a shipped variant paints its levels into, created the first time one has levels. */
function getVariantDifficultyGrid() {
  if (universeVariantDifficulties || !universeVariantPane) {
    return universeVariantDifficulties;
  }

  universeVariantDifficulties = document.createElement("div");
  universeVariantDifficulties.className = "universe-variant-grid universe-difficulty-grid";
  universeVariantDifficulties.id = "universe-variant-difficulties";
  // The tiers share the two-column rhythm the four Classic modes use; with five tiers (V3) it
  // reads as a 2 + 2 + 1 block, which still wraps cleanly on a phone and never forces a scrollbar.
  universeVariantDifficulties.dataset.grid = "modes";

  const actions = universeVariantPane.querySelector(".universe-variant-actions");

  if (actions) {
    universeVariantPane.insertBefore(universeVariantDifficulties, actions);
  } else {
    universeVariantPane.appendChild(universeVariantDifficulties);
  }

  return universeVariantDifficulties;
}

/** The full-screen layer the butterfly is mounted into. Built here so the three entry documents stay
 *  one surface, and so the Shape game adds no id the three of them would have to agree on. */
function ensureShapeShiftView() {
  if (shapeShiftView) {
    return shapeShiftView;
  }

  shapeShiftView = document.createElement("section");
  shapeShiftView.id = "shape-shift-view";
  shapeShiftView.className = "shape-shift-view hidden";
  shapeShiftView.setAttribute("aria-hidden", "true");
  shapeShiftMount = document.createElement("div");
  shapeShiftMount.className = "shape-shift-mount";
  shapeShiftView.appendChild(shapeShiftMount);
  document.body.appendChild(shapeShiftView);
  return shapeShiftView;
}

function isShapeShiftViewOpen() {
  return Boolean(shapeShiftView) && !shapeShiftView.classList.contains("hidden");
}

function loadShapeShiftScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    // Sequential on purpose: the UI reads the engine and the manifest as it runs.
    script.async = false;
    script.src = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Shape Shift asset failed to load: ${src}`));
    document.head.appendChild(script);
  });
}

/** Load the butterfly's stylesheet, engine, manifest and UI exactly once. */
function loadShapeShiftAssets() {
  if (window.ShapeShiftUI && window.ShapeShiftEngine) {
    return Promise.resolve();
  }

  if (!shapeShiftAssetsPromise) {
    if (!document.querySelector("link[data-shape-shift-asset]")) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = SHAPE_SHIFT_STYLESHEET;
      link.dataset.shapeShiftAsset = "styles";
      document.head.appendChild(link);
    }

    shapeShiftAssetsPromise = SHAPE_SHIFT_SCRIPTS
      .reduce((chain, src) => chain.then(() => loadShapeShiftScript(src)), Promise.resolve())
      .catch((error) => {
        // A failed load must stay retryable instead of latching the game off for the whole session.
        shapeShiftAssetsPromise = null;
        throw error;
      });
  }

  return shapeShiftAssetsPromise;
}

/**
 * The challenge day the way the server sees it.
 *
 * "Today" for the butterfly is the Asia/Tokyo calendar day, and the server owns the one clock every
 * player shares, so its answer wins over the device clock. A player who is offline simply keeps the
 * local clock: a failure resolves to null and never blocks the game.
 */
function fetchShapeShiftDailyDate() {
  if (shapeShiftServerDate) {
    return Promise.resolve(shapeShiftServerDate);
  }

  const url = new URL("/api/daily-date", getRoomServerUrl());

  return window.fetch(url.toString(), { cache: "no-store", headers: { Accept: "application/json" } })
    .then((response) => (response.ok ? response.json() : null))
    .then((payload) => {
      if (payload && typeof payload.dateKey === "string") {
        shapeShiftServerDate = payload.dateKey;
      }

      return shapeShiftServerDate;
    })
    .catch(() => shapeShiftServerDate);
}

/** Enter one butterfly difficulty. Only a level that ships a generated board is reachable (Easy and
 *  Medium today); every other level returns unchanged, so a catalogue entry can never smuggle a
 *  player into an ungenerated board. The chosen level is handed to the UI as its opening level, so
 *  the player lands on the tile they clicked and can still switch levels inside the game. */
function openShapeShiftDifficulty(difficulty) {
  if (!SHAPE_SHIFT_PLAYABLE_DIFFICULTIES.has(difficulty)) {
    return;
  }

  notePlayerNavigation();
  const view = ensureShapeShiftView();
  view.classList.remove("hidden");
  view.setAttribute("aria-hidden", "false");
  document.body.classList.add("shape-shift-open");
  // The lobby steps aside so the butterfly is the surface that owns the keyboard. It is a layer
  // swap, never a document load: the Classic board, the room and the SDK all stay as they were.
  closeUniverseHome();
  // Nothing in the hidden Classic shell may keep focus and answer the next Enter or Space.
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }

  syncAppShellInert();

  Promise.all([loadShapeShiftAssets(), fetchShapeShiftDailyDate()])
    .then(([, dailyDate]) => {
      if (!isShapeShiftViewOpen()) {
        // The player left again while the assets were in flight.
        return;
      }

      if (shapeShiftHandle) {
        shapeShiftHandle.destroy();
        shapeShiftHandle = null;
      }

      // `dailyDate` and the two step-out callbacks are the whole handover. The production caller
      // never passes `date` or `debug`, so no answer-revealing tooling and no test-day badge can be
      // switched on from here. "Back to Shape" steps one level up to the catalogue the butterfly was
      // entered from; "Back to Universe" jumps straight to the three-series home, so a player who is
      // finished never has to walk back through the directory.
      shapeShiftHandle = window.ShapeShiftUI.mount(shapeShiftMount, {
        dailyDate,
        initialDifficulty: difficulty,
        onBack: () => closeShapeShiftView(),
        onUniverse: () => closeShapeShiftView(openUniverseHome),
      });
    })
    .catch((error) => {
      console.warn("Shape Shift could not be opened.", error);
      closeShapeShiftView();
      updateFeedback("Shape Shift could not be loaded. Please try again.");
    });
}

/**
 * Leave the butterfly. `landing` decides where the player arrives: with no argument the butterfly
 * returns to the Shape catalogue it was entered from ("Back to Shape"); a caller that wants the top
 * level passes `openUniverseHome` instead ("Back to Universe"). Either way the teardown is identical
 * — the handle is destroyed and the layer hidden — so leaving never changes how the game is closed.
 */
function closeShapeShiftView(landing) {
  if (shapeShiftHandle) {
    shapeShiftHandle.destroy();
    shapeShiftHandle = null;
  }

  if (shapeShiftMount) {
    shapeShiftMount.innerHTML = "";
  }

  if (shapeShiftView) {
    shapeShiftView.classList.add("hidden");
    shapeShiftView.setAttribute("aria-hidden", "true");
  }

  document.body.classList.remove("shape-shift-open");
  if (typeof landing === "function") {
    landing();
  } else {
    openUniverseHomeToShapeCatalogue();
  }
  syncAppShellInert();
}

/** The lobby reopened on the Shape catalogue, so Back from the butterfly lands where it came from. */
function openUniverseHomeToShapeCatalogue() {
  if (!universeHome || !getVariantRegistry()) {
    return;
  }

  universeNav.view = "cards";
  universeNav.seriesId = "shape";
  universeNav.variantId = null;
  renderUniverseHome();
  universeHome.classList.remove("hidden");
  universeHome.setAttribute("aria-hidden", "false");
  document.body.classList.add("universe-home-open");
  syncAppShellInert();
}

/* ----------------------------------------------------------------- *
 * Shape Echo - the second Shape-series game
 *
 * Like the butterfly, the snowflake is a *view* of this one document: it is mounted into a layer
 * above the live Classic board rather than loaded as a page of its own, so one Discord SDK context,
 * one socket and one running round stay alive underneath.
 *
 * It is a SEPARATE variant — its own route, its own rule version, its own saves and its own 400-day
 * daily bank, served by a minimal read-only endpoint (`/api/shape-echo/*`). None of Shape Shift's
 * engines, manifests, difficulties or records are reused, and its own stylesheet is scoped to
 * `.shape-echo-root`, so the two games never see each other's CSS.
 * ----------------------------------------------------------------- */

const SHAPE_ECHO_PLAYABLE_DIFFICULTIES = new Set(["beginner", "easy", "medium", "hard", "hell"]);
const SHAPE_ECHO_ASSET_BASE = "./shape-sudoku/shape-echo/ui/";
const SHAPE_ECHO_ASSET_VERSION = "20261221-shape-echo-v1";
const SHAPE_ECHO_STYLESHEET = `${SHAPE_ECHO_ASSET_BASE}style.css?v=${SHAPE_ECHO_ASSET_VERSION}`;
// Order matters: the language pack (i18n.js), the maths (game-state.js), the renderer
// (snowflake.js) and the completion performance (anim.js) must all be defined before `app.js`
// reads them off `window`. `i18n.js` is loaded FIRST and must never be dropped: without it
// `window.ShapeEchoI18n` is undefined, so the screen falls back to raw keys (`level.n`,
// `status.filled`, `status.rules.nob`) and the operation bar paints blank. The standalone page
// (shape-sudoku/shape-echo/ui/index.html) already loads it; this mirrors that order.
const SHAPE_ECHO_SCRIPTS = [
  `${SHAPE_ECHO_ASSET_BASE}i18n.js?v=${SHAPE_ECHO_ASSET_VERSION}`,
  `${SHAPE_ECHO_ASSET_BASE}game-state.js?v=${SHAPE_ECHO_ASSET_VERSION}`,
  `${SHAPE_ECHO_ASSET_BASE}snowflake.js?v=${SHAPE_ECHO_ASSET_VERSION}`,
  `${SHAPE_ECHO_ASSET_BASE}anim.js?v=${SHAPE_ECHO_ASSET_VERSION}`,
  `${SHAPE_ECHO_ASSET_BASE}app.js?v=${SHAPE_ECHO_ASSET_VERSION}`,
];

let shapeEchoView = null;
let shapeEchoMount = null;
let shapeEchoHandle = null;
let shapeEchoAssetsPromise = null;

/** The full-screen layer the snowflake is mounted into — a sibling of the Shape Shift layer. */
function ensureShapeEchoView() {
  if (shapeEchoView) {
    return shapeEchoView;
  }

  shapeEchoView = document.createElement("section");
  shapeEchoView.id = "shape-echo-view";
  shapeEchoView.className = "shape-echo-view hidden";
  shapeEchoView.setAttribute("aria-hidden", "true");
  shapeEchoMount = document.createElement("div");
  shapeEchoMount.className = "shape-echo-mount";
  shapeEchoView.appendChild(shapeEchoMount);
  document.body.appendChild(shapeEchoView);
  return shapeEchoView;
}

function isShapeEchoViewOpen() {
  return Boolean(shapeEchoView) && !shapeEchoView.classList.contains("hidden");
}

function loadShapeEchoScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    // Sequential on purpose: app.js reads game-state/snowflake/anim as it runs.
    script.async = false;
    script.src = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Shape Echo asset failed to load: ${src}`));
    document.head.appendChild(script);
  });
}

/** Load the snowflake's stylesheet and scripts exactly once. The puzzles come from the server. */
function loadShapeEchoAssets() {
  if (window.ShapeEchoUI && window.ShapeEchoState) {
    return Promise.resolve();
  }

  if (!shapeEchoAssetsPromise) {
    if (!document.querySelector("link[data-shape-echo-asset]")) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = SHAPE_ECHO_STYLESHEET;
      link.dataset.shapeEchoAsset = "styles";
      document.head.appendChild(link);
    }

    shapeEchoAssetsPromise = SHAPE_ECHO_SCRIPTS
      .reduce((chain, src) => chain.then(() => loadShapeEchoScript(src)), Promise.resolve())
      .catch((error) => {
        // A failed load must stay retryable instead of latching the game off for the whole session.
        shapeEchoAssetsPromise = null;
        throw error;
      });
  }

  return shapeEchoAssetsPromise;
}

/** Enter one snowflake tier (Beginner | Easy | Medium | Hard | Hell). A tier that does not ship
 *  returns unchanged, so a catalogue entry can never smuggle a player into an ungenerated board. */
function openShapeEchoDifficulty(difficulty) {
  if (!SHAPE_ECHO_PLAYABLE_DIFFICULTIES.has(difficulty)) {
    return;
  }

  notePlayerNavigation();
  const view = ensureShapeEchoView();
  view.classList.remove("hidden");
  view.setAttribute("aria-hidden", "false");
  document.body.classList.add("shape-echo-open");
  // The lobby steps aside so the snowflake owns the keyboard; it is a layer swap, never a page load.
  closeUniverseHome();
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }

  syncAppShellInert();

  loadShapeEchoAssets()
    .then(() => {
      if (!isShapeEchoViewOpen()) {
        // The player left again while the assets were in flight.
        return;
      }

      if (shapeEchoHandle) {
        shapeEchoHandle.destroy();
        shapeEchoHandle = null;
      }

      // The clicked tier is handed in as the opening level; the step-out callbacks are the whole
      // handover. No answer-revealing tooling and no test-day badge can be switched on from here.
      // `returnSource: "sudoku"` states the entrance EXPLICITLY: the Universe lobby is the Sudoku
      // site's own door, so the cross-site "Back to Playground" pill can never show here even if the
      // tab remembered a Playground source from an earlier standalone visit.
      shapeEchoHandle = window.ShapeEchoUI.mount(shapeEchoMount, {
        initialTier: difficulty,
        returnSource: "sudoku",
        onBack: () => closeShapeEchoView(),
        onUniverse: () => closeShapeEchoView(openUniverseHome),
      });
    })
    .catch((error) => {
      console.warn("Shape Echo could not be opened.", error);
      closeShapeEchoView();
      updateFeedback("Shape Echo could not be loaded. Please try again.");
    });
}

/** Leave the snowflake. With no argument it returns to the Shape catalogue ("Back to Shape"); a
 *  caller that wants the top level passes `openUniverseHome` ("Back to Universe"). */
function closeShapeEchoView(landing) {
  if (shapeEchoHandle) {
    shapeEchoHandle.destroy();
    shapeEchoHandle = null;
  }

  if (shapeEchoMount) {
    shapeEchoMount.innerHTML = "";
  }

  if (shapeEchoView) {
    shapeEchoView.classList.add("hidden");
    shapeEchoView.setAttribute("aria-hidden", "true");
  }

  document.body.classList.remove("shape-echo-open");
  if (typeof landing === "function") {
    landing();
  } else {
    openUniverseHomeToShapeCatalogue();
  }
  syncAppShellInert();
}

function openVvipRoomsView() {
  if (!vvipRoomsView) {
    return false;
  }

  // Opening the Theme Rooms is a navigation the player drove — through the nav chip, the VIP Room
  // entry or the `?rooms=vvip` address — so it records itself like any other choice.
  notePlayerNavigation();
  renderVvipRoomCards();
  renderThemeControls();
  vvipRoomsView.classList.remove("hidden");
  vvipRoomsView.setAttribute("aria-hidden", "false");
  document.body.classList.add("vvip-rooms-open");
  // The overlay is part of the address inside the Activity so a reload comes back to it. On the web
  // `?rooms=vvip` is already on the URL that loaded the page, so nothing is rewritten there.
  syncLocationWithPageViewIfActivity();
  syncAppShellInert();
  return true;
}

function closeVvipRoomsView() {
  if (!vvipRoomsView) {
    return;
  }

  vvipRoomsView.classList.add("hidden");
  vvipRoomsView.setAttribute("aria-hidden", "true");
  document.body.classList.remove("vvip-rooms-open");
  syncLocationWithPageViewIfActivity();
  syncAppShellInert();
}

function isVvipRoomsViewOpen() {
  return Boolean(vvipRoomsView) && !vvipRoomsView.classList.contains("hidden");
}

function openRoomHubModal() {
  // The room picker is the lobby's own room pane now. The room runtime calls this name from every
  // entrance — the mode activation, a failed auto-join, the Exit flow, the "Room Lobby" chip — and
  // what it opens changed, not what it means, so none of those call sites had to move.
  openUniverseRoomLobby();
}

function closeRoomHubModal() {
  if (
    universeHome
    && universeNav.view === "room"
    && !universeHome.classList.contains("hidden")
  ) {
    closeUniverseHome();
  }
}

function getRankedBoardKey(selection = getCurrentSelection()) {
  return `${selection.difficulty}:${selection.puzzleId}`;
}

function getRankedLeaderboardSubtitleText(selection = getCurrentSelection()) {
  return `${difficultyLabels[selection.difficulty]} Puzzle ${selection.puzzleIndex + 1}`;
}

function hasRankedPlayerName() {
  return Boolean(sanitizeRankedPlayerName(state.ranked.playerName));
}

function getRankedLiveElapsedSeconds(session = getCurrentSession()) {
  if (
    !isRankedSoloMode()
    || !hasRankedPlayerName()
    || !session
    || session.hasWon
    || !isCurrentRoundStarted(session)
  ) {
    return null;
  }

  return getElapsedSeconds(session);
}

function isSameRankedEntry(left, right) {
  if (!left || !right) {
    return false;
  }

  if (left.entryId && right.entryId) {
    return left.entryId === right.entryId;
  }

  return (
    String(left.playerName || "").toLowerCase() === String(right.playerName || "").toLowerCase()
    && Number(left.rank) === Number(right.rank)
    && Number(left.elapsedSeconds) === Number(right.elapsedSeconds)
  );
}

function openRankedProfileModal() {
  if (!rankedProfileModal) {
    return;
  }

  rankedPlayerNameInput.value = state.ranked.playerName || "";
  rankedProfileModal.classList.remove("hidden");
  rankedProfileModal.setAttribute("aria-hidden", "false");
  window.setTimeout(() => {
    rankedPlayerNameInput?.focus();
    rankedPlayerNameInput?.select();
  }, 0);
}

function closeRankedProfileModal() {
  if (!rankedProfileModal) {
    return;
  }

  rankedProfileModal.classList.add("hidden");
  rankedProfileModal.setAttribute("aria-hidden", "true");
}

function renderRankedPanel() {
  if (!rankedPanel) {
    return;
  }

  const rankedMode = isRankedSoloMode();
  rankedPanel.classList.toggle("hidden", !rankedMode);

  if (!rankedMode) {
    return;
  }

  const selection = getCurrentSelection();
  const currentSession = getCurrentSession();
  const liveElapsedSeconds = getRankedLiveElapsedSeconds(currentSession);
  const currentPlayerEntry = state.ranked.playerEntry;
  const currentElapsedSeconds = Number.isFinite(liveElapsedSeconds) && liveElapsedSeconds > 0
    ? liveElapsedSeconds
    : currentPlayerEntry?.elapsedSeconds || (hasSessionProgress(currentSession) ? getElapsedSeconds(currentSession) : null);

  rankedPlayerNameDisplay.textContent = state.ranked.playerName || "No Name Yet";
  rankedPlayerNameCopy.textContent = !state.ranked.playerName
    ? "Enter your name to see this puzzle's fastest 10 clears and your live rank."
    : state.ranked.playerRank
      ? liveElapsedSeconds !== null
        ? `Current run projects to #${state.ranked.playerRank} on this exact puzzle.`
        : `Your best visible rank on this puzzle is #${state.ranked.playerRank}.`
      : "This panel shows the fastest 10 clears for this exact puzzle.";
  if (rankedCurrentTime) {
    rankedCurrentTime.textContent = Number.isFinite(currentElapsedSeconds) && currentElapsedSeconds > 0
      ? formatElapsedTime(currentElapsedSeconds)
      : "--:--";
  }
  if (rankedCurrentRank) {
    rankedCurrentRank.textContent = state.ranked.playerRank
      ? `#${state.ranked.playerRank}/${Math.max(state.ranked.totalEntries, state.ranked.playerRank)}`
      : "--";
  }
  rankedLeaderboardSubtitle.textContent = getRankedLeaderboardSubtitleText(selection);
  rankedLeaderboardStatus.textContent = state.ranked.status;
  rankedLeaderboardStatus.hidden = state.ranked.leaderboard.length > 0;
  rankedLeaderboardList.replaceChildren();

  const currentPlayerShown = state.ranked.leaderboard.some((entry) => isSameRankedEntry(entry, currentPlayerEntry));

  state.ranked.leaderboard.forEach((entry) => {
    const item = document.createElement("li");
    item.className = "ranked-leaderboard-item";

    if (isSameRankedEntry(entry, currentPlayerEntry)) {
      item.classList.add("current-player");
    }

    const name = document.createElement("span");
    name.className = "ranked-leaderboard-item-name";
    name.textContent = `#${entry.rank} ${entry.playerName}`;

    const time = document.createElement("span");
    time.className = "ranked-leaderboard-item-time";
    time.textContent = formatElapsedTime(entry.elapsedSeconds);

    item.append(name, time);
    rankedLeaderboardList.append(item);
  });

  if (currentPlayerEntry && !currentPlayerShown) {
    const ellipsisItem = document.createElement("li");
    ellipsisItem.className = "ranked-leaderboard-gap";
    ellipsisItem.textContent = "...";
    rankedLeaderboardList.append(ellipsisItem);

    const playerItem = document.createElement("li");
    playerItem.className = "ranked-leaderboard-item current-player";

    const playerName = document.createElement("span");
    playerName.className = "ranked-leaderboard-item-name";
    playerName.textContent = `#${currentPlayerEntry.rank} ${currentPlayerEntry.playerName}`;

    const playerTime = document.createElement("span");
    playerTime.className = "ranked-leaderboard-item-time";
    playerTime.textContent = formatElapsedTime(currentPlayerEntry.elapsedSeconds);

    playerItem.append(playerName, playerTime);
    rankedLeaderboardList.append(playerItem);
  }
}

async function refreshRankedLeaderboard(options = {}) {
  if (!isRankedSoloMode()) {
    state.ranked.leaderboard = [];
    state.ranked.playerEntry = null;
    state.ranked.playerRank = null;
    state.ranked.totalEntries = 0;
    state.ranked.status = "Choose Ranked Solo to load this puzzle leaderboard.";
    state.ranked.isLoading = false;
    state.ranked.boardKey = "";
    state.ranked.liveElapsedSeconds = null;
    renderRankedPanel();
    return;
  }

  const selection = options.selection || getCurrentSelection();
  const boardKey = getRankedBoardKey(selection);
  const liveElapsedSeconds = Number.isFinite(options.liveElapsedSeconds)
    ? Math.floor(options.liveElapsedSeconds)
    : getRankedLiveElapsedSeconds();

  if (
    !options.force
    && state.ranked.boardKey === boardKey
    && state.ranked.liveElapsedSeconds === liveElapsedSeconds
    && !state.ranked.isLoading
  ) {
    renderRankedPanel();
    return;
  }

  state.ranked.boardKey = boardKey;
  state.ranked.liveElapsedSeconds = liveElapsedSeconds;
  state.ranked.isLoading = true;
  state.ranked.status = "Loading top 10 times...";
  renderRankedPanel();

  try {
    const url = new URL("/api/ranked-leaderboard", getRoomServerUrl());
    url.searchParams.set("difficulty", selection.difficulty);
    url.searchParams.set("puzzleId", selection.puzzleId);
    if (state.ranked.playerName) {
      url.searchParams.set("playerName", state.ranked.playerName);
    }
    if (Number.isFinite(liveElapsedSeconds) && liveElapsedSeconds > 0) {
      url.searchParams.set("elapsedSeconds", String(liveElapsedSeconds));
    }

    const response = await window.fetch(url.toString(), { cache: "no-store" });
    const payload = await response.json();

    if (!response.ok || !payload.ok) {
      throw new Error(payload.error || "Failed to load leaderboard.");
    }

    state.ranked.leaderboard = Array.isArray(payload.leaderboard) ? payload.leaderboard : [];
    state.ranked.playerEntry = payload.playerEntry || null;
    state.ranked.playerRank = Number.isInteger(payload.playerRank) && payload.playerRank > 0
      ? payload.playerRank
      : null;
    state.ranked.totalEntries = Number.isInteger(payload.totalEntries) && payload.totalEntries >= 0
      ? payload.totalEntries
      : state.ranked.leaderboard.length;
    state.ranked.status = state.ranked.leaderboard.length > 0
      ? ""
      : "No clear times yet for this puzzle.";
  } catch (error) {
    state.ranked.leaderboard = [];
    state.ranked.playerEntry = null;
    state.ranked.playerRank = null;
    state.ranked.totalEntries = 0;
    state.ranked.status = error.message || "Failed to load leaderboard.";
  } finally {
    state.ranked.isLoading = false;
    renderRankedPanel();
  }
}

async function submitRankedLeaderboardResult(session = getCurrentSession()) {
  if (
    !isRankedSoloMode()
    || !session?.hasWon
    || !hasRankedPlayerName()
    || session.rankedEntryId
  ) {
    return;
  }

  const url = new URL("/api/ranked-leaderboard", getRoomServerUrl());
  const selection = {
    difficulty: session.difficulty,
    puzzleId: session.puzzleId,
    puzzleIndex: state.puzzleIndexes[session.difficulty] ?? 0,
  };

  session.rankedSubmissionError = "";
  renderRankedPanel();

  try {
    const response = await window.fetch(url.toString(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        playerName: state.ranked.playerName,
        difficulty: session.difficulty,
        puzzleId: session.puzzleId,
        elapsedSeconds: getElapsedSeconds(session),
      }),
    });
    const payload = await response.json();

    if (!response.ok || !payload.ok) {
      throw new Error(payload.error || "Failed to submit ranked time.");
    }

    session.rankedEntryId = payload.entry?.entryId || "";
    session.rankedRank = Number.isInteger(payload.rank) && payload.rank > 0 ? payload.rank : null;
    state.ranked.leaderboard = Array.isArray(payload.leaderboard) ? payload.leaderboard : [];
    state.ranked.playerEntry = payload.playerEntry || payload.entry || null;
    state.ranked.playerRank = Number.isInteger(payload.playerRank) && payload.playerRank > 0
      ? payload.playerRank
      : session.rankedRank;
    state.ranked.totalEntries = Number.isInteger(payload.totalEntries) && payload.totalEntries >= 0
      ? payload.totalEntries
      : state.ranked.leaderboard.length;
    state.ranked.status = state.ranked.leaderboard.length > 0 ? "" : "No clear times yet for this puzzle.";
    state.ranked.boardKey = getRankedBoardKey(selection);
    state.ranked.liveElapsedSeconds = null;
    saveState();

    if (winCopy) {
      winCopy.textContent = state.ranked.playerRank
        ? `Finished in ${formatElapsedTime(getElapsedSeconds(session))}. You are now #${state.ranked.playerRank} on this puzzle leaderboard.`
        : `Finished in ${formatElapsedTime(getElapsedSeconds(session))}. Your time has been added to this puzzle leaderboard.`;
    }
  } catch (error) {
    session.rankedSubmissionError = error.message || "Failed to submit ranked time.";
    saveState();

    if (winCopy) {
      winCopy.textContent = `Finished in ${formatElapsedTime(getElapsedSeconds(session))}. ${session.rankedSubmissionError}`;
    }
  }

  renderRankedPanel();
}

function getRoomSummaryTitle() {
  if (isRankedSoloMode()) {
    return "Ranked Solo";
  }

  if (isSinglePlayerMode()) {
    return "Solo Board";
  }

  if (!state.roomId) {
    if (state.runtime.lastError) {
      return "Discord Status";
    }

    return isDiscordVoiceChannelContext() ? "Discord Room Pending" : "No Room Joined";
  }

  if (state.roomType === "discord-activity") {
    return state.runtime.channelName
      ? `Discord Activity · ${state.runtime.channelName}`
      : `Discord Channel · ${state.roomId}`;
  }

  const baseLabel = state.roomType === "vip"
    ? "Private Room"
    : state.roomType === "quick-match"
      ? "Quick Match Room"
      : "Private Room";

  if (state.roomCode && state.roomName) {
    return `${baseLabel} · ${state.roomName}`;
  }

  if (state.roomName) {
    return `${baseLabel} · ${state.roomName}`;
  }

  return state.roomCode ? `${baseLabel} · ${state.roomCode}` : baseLabel;
}

/**
 * The milliseconds left before a Quick Match room hands its empty seat to the AI, or 0 when no fill
 * is pending.
 *
 * The server sends the remaining duration with each snapshot and the client turns it into a local
 * deadline, so the countdown is correct even when the browser clock is skewed from the server's.
 */
function getRoomMatchAiFillRemainingMs() {
  if (!state.roomMatchAiFillAt) {
    return 0;
  }

  return Math.max(0, state.roomMatchAiFillAt - Date.now());
}

function stopRoomMatchAiFillTicker() {
  if (roomMatchAiFillTimerId) {
    window.clearInterval(roomMatchAiFillTimerId);
    roomMatchAiFillTimerId = null;
  }
}

/**
 * Keeps a one-second repaint running while a Quick Match room waits for its AI fill, so the
 * "AI joins in Ns" line actually ticks. It stops itself the moment the countdown is over — a fresh
 * snapshot with the bot seated clears `matchAiFillAt`, and this ticker with it.
 */
function syncRoomMatchAiFillTicker() {
  if (getRoomMatchAiFillRemainingMs() <= 0) {
    stopRoomMatchAiFillTicker();
    return;
  }

  if (roomMatchAiFillTimerId) {
    return;
  }

  roomMatchAiFillTimerId = window.setInterval(() => {
    if (getRoomMatchAiFillRemainingMs() <= 0) {
      stopRoomMatchAiFillTicker();
    }

    renderRoomHub();
  }, 1000);
}

function getRoomSummaryCopy() {
  if (isRankedSoloMode()) {
    return "Play alone, submit your time to the same-puzzle leaderboard, and compare against the top 10 clears.";
  }

  if (isSinglePlayerMode()) {
    return "Play locally. Other browsers can open the game too, but their inputs stay isolated.";
  }

  if (state.lastRoomError) {
    return state.lastRoomError;
  }

  if (state.runtime.lastError) {
    return state.runtime.lastError;
  }

  const realtimeRoomUnavailableMessage = getRealtimeRoomUnavailableMessage();

  if (realtimeRoomUnavailableMessage) {
    return realtimeRoomUnavailableMessage;
  }

  if (!state.roomId) {
    return isDiscordVoiceChannelContext()
      ? "Pick Coop or Versus to create the Discord Activity room for this instance, then let your second player join the same Activity."
      : "Auto-join a waiting room, join with room name and password, or paste a room link.";
  }

  if (state.roomType === "discord-activity") {
    const participants = getRoomParticipantSummary();
    return `${gameModeLabels[state.gameMode] || "Multiplayer"} room linked to this Discord Activity. Player B joins the same room when opening the same Activity instance.${participants ? ` ${participants}.` : ""}`;
  }

  // A Quick Match room that is still waiting for a second human advertises the countdown to the AI
  // fill, so the player knows an opponent is on the way rather than that the room is stuck.
  const aiFillRemainingMs = getRoomMatchAiFillRemainingMs();

  if (aiFillRemainingMs > 0) {
    return `Searching for opponent... (AI joins in ${Math.ceil(aiFillRemainingMs / 1000)}s)`;
  }

  if (state.roomInviteUrl) {
    return state.roomCode
      ? `Room name: ${state.roomCode}. Share this room name and password with your friend, or use the generated invite link.`
      : "Invite your friend with the generated link. Room state and board progress stay isolated inside this room.";
  }

  return state.roomCode
    ? `Room name: ${state.roomCode}. Progress is synced only inside this room.`
    : "Room connected. Progress is synced only inside this room.";
}

function getRoomHubHeading() {
  return state.roomHubView === "create" ? "Create Room" : "Choose Room Action";
}

function getRoomHubIntroCopy() {
  if (state.roomHubView === "create") {
    if (state.roomCreateLinkReady) {
      return "Invite link is ready. Copy it, then tap Enter Room to start playing in the room you just created.";
    }

    return "Choose whether to create a room with a room name and password, or create one with an invite link. The room name is the only private-room identifier.";
  }

  return "Choose whether to enter an existing room or create a new room.";
}

function setRoomHubView(view) {
  state.roomHubView = view === "create" ? "create" : "entry";
}

/**
 * Switch the Join Room card between its two forms.
 *
 * Both forms stay in the document, so a room name typed under one tab is still there when the
 * player looks at the other one and comes back — only `hidden` moves.
 */
function setRoomHubJoinTab(tab) {
  const showLink = tab === "link";

  if (roomJoinTabCodeButton) {
    roomJoinTabCodeButton.classList.toggle("is-active", !showLink);
    roomJoinTabCodeButton.setAttribute("aria-selected", String(!showLink));
  }

  if (roomJoinTabLinkButton) {
    roomJoinTabLinkButton.classList.toggle("is-active", showLink);
    roomJoinTabLinkButton.setAttribute("aria-selected", String(showLink));
  }

  if (roomJoinFormCode) {
    roomJoinFormCode.hidden = showLink;
  }

  if (roomJoinFormLink) {
    roomJoinFormLink.hidden = !showLink;
  }
}

function syncRuntimeSurface() {
  const runtimeKind = state.runtime.kind === "discord" ? "discord" : "web";
  document.body.dataset.runtimeKind = runtimeKind;
  document.body.dataset.roomHubView = state.roomHubView;

  // The help copy stays expanded on a web page and folds into a disclosure inside the Activity,
  // where the rails should spend their height on the board instead of on prose.
  if (railHelp && railHelp.open === (runtimeKind === "discord")) {
    railHelp.open = runtimeKind !== "discord";
  }

  if (roomHubCopy) {
    roomHubCopy.textContent = getRoomHubIntroCopy();
  }

  if (roomHubTitle) {
    roomHubTitle.textContent = getRoomHubHeading();
  }

  if (roomHubJoinEntryCopy) {
    roomHubJoinEntryCopy.textContent = "Auto join, room name join, or invite link join.";
  }

  if (roomHubAutoJoinCopy) {
    roomHubAutoJoinCopy.textContent = isDiscordVoiceChannelContext()
      ? "Join this Activity's shared room, or create it if it does not exist yet."
      : "If you are on the web or not in a Discord voice channel, this will join any waiting room. If none is waiting, it creates one for you.";
  }

  if (roomHubNav) {
    roomHubNav.hidden = state.roomHubView === "entry";
  }

  if (roomHubMeta) {
    // The entry pane now hosts the actionable forms (Quick Match, Join by Code), so the status line
    // that reports their result — and every room error — has to stay visible there instead of only
    // appearing below the entry step.
    roomHubMeta.hidden = false;
  }

  if (roomHubEntryPane) {
    roomHubEntryPane.hidden = state.roomHubView !== "entry";
  }

  if (roomHubCreatePane) {
    roomHubCreatePane.hidden = state.roomHubView !== "create";
  }
}

/**
 * True once the SDK handshake has resolved inside this document.
 *
 * View swapping is only correct where the host context lives in a document that keeps running. On
 * the open web the three destinations stay three real pages, exactly as before.
 */
function isActivityViewSwitching() {
  return state.runtime.kind === "discord";
}

/**
 * The body identity that belongs to one view.
 *
 * `data-page-label` is an input to both the layout (`body[data-page-label="Lobby"]` styles the drawer
 * handle) and every VIP-only entry point, so a view swap has to move it. The Lobby view is the one
 * destination that cannot simply restore what the document was served with: `player-b.html` is served
 * as the VIP Room and still has to be able to show the Lobby. `data-player-page` never gates the
 * layout, so borrowing the default lobby identity there costs nothing.
 */
function getPageIdentityForView(view) {
  if (view === PAGE_VIEW_VIP) {
    return {
      label: "VIP Room",
      playerPage: "vip",
      title: "Discord Sudoku Prototype - VIP Room",
    };
  }

  return {
    label: "Lobby",
    playerPage: launchPlayerPage === "vip" ? "A" : launchPlayerPage,
    title: "Discord Sudoku Prototype - Lobby",
  };
}

function syncPageLinkActiveState() {
  // The nav now offers exactly two entries: Lobby and Theme Rooms. Theme Rooms *is* the VIP
  // surface — the free themes and the dream-room cards live in the same view — so the current chip
  // is Theme Rooms whenever the document is showing the VIP Room, and Lobby otherwise.
  const currentView = isVipRoomView() ? PAGE_VIEW_VVIP : PAGE_VIEW_LOBBY;

  pageLinkButtons.forEach((link) => {
    const active = link.dataset.pageView === currentView;
    link.classList.toggle("active", active);

    if (active) {
      link.setAttribute("aria-current", "page");
    } else {
      link.removeAttribute("aria-current");
    }
  });
}

/**
 * Drops the VIP room's cosmetic surface.
 *
 * Leaving the room on the web throws the whole document away, so the destination comes back unthemed;
 * a view swap has to reproduce that explicitly. The stored theme preference is deliberately left
 * alone, so returning to the room restores exactly the theme the player picked.
 */
function clearVipRoomSurface() {
  getVvipController()?.clearTheme();
  delete document.body.dataset.vipTheme;
  delete document.body.dataset.vvipTheme;

  if (vipSkinRoot) {
    vipSkinRoot.innerHTML = "";
    vipSkinRoot.dataset.theme = "";
  }

  vipSkinLinkElement?.removeAttribute("href");
}

/**
 * Records the current view in the address bar.
 *
 * `replaceState`, not `pushState`: an Activity has no browser chrome to walk a history stack with,
 * and a reload has to land on the view that is actually on screen — which is what the URL now says.
 * That includes the dream-room lobby, which is a layer on the VIP view: `view=vip&rooms=vvip` is
 * exactly the address the web entry point uses, so a reload inside the Activity comes back to the
 * same place instead of quietly dropping the overlay.
 */
function syncLocationWithPageView() {
  const currentUrl = new URL(window.location.href);

  if (isVipRoomView()) {
    currentUrl.searchParams.set("view", "vip");
  } else {
    currentUrl.searchParams.delete("view");
  }

  if (isVipRoomView() && isVvipRoomsViewOpen()) {
    currentUrl.searchParams.set("rooms", "vvip");
  } else {
    currentUrl.searchParams.delete("rooms");
  }

  window.history.replaceState({}, "", `${currentUrl.pathname}${currentUrl.search}${currentUrl.hash}`);
}

/**
 * The address bar only has to be rewritten where the views are swapped inside one document.
 *
 * On the web each view is the page the player actually requested, so its URL is already correct and
 * is left alone — a web deep link like `player-b.html?view=vip&rooms=vvip` must survive both a
 * reload and being copied out of the address bar.
 */
function syncLocationWithPageViewIfActivity() {
  if (isActivityViewSwitching()) {
    syncLocationWithPageView();
  }
}

/**
 * Reconciles the served identity with the address bar, once, before the launch decision runs.
 *
 * A reload inside the Activity lands on the URL `syncLocationWithPageView()` last wrote, which can
 * name a view the served document does not: `index.html?view=vip` is a real state. The correction
 * only ever *adds* the VIP view. Demoting is deliberately not an option — a document served as the
 * VIP Room stays the VIP Room, because a host that dropped `view=vip` from the URL has not thereby
 * asked for the lobby, and answering that question with a redirect is the failure this change
 * exists to remove. Only the identity is moved here; the launch decision below does the rendering.
 */
function normalizeActivityViewFromLocation() {
  if (!isActivityViewSwitching() || isVipRoomView()) {
    return;
  }

  if (new URL(window.location.href).searchParams.get("view") !== "vip") {
    return;
  }

  const identity = getPageIdentityForView(PAGE_VIEW_VIP);
  document.body.dataset.pageLabel = identity.label;
  document.body.dataset.playerPage = identity.playerPage;
  document.title = identity.title;
  syncPageLinkActiveState();
}

/**
 * Swaps the document's view without reloading it.
 *
 * Only ever reached from an Activity whose handshake already resolved, so `state.runtime.kind` is
 * "discord" here and the re-assertion below can only write back the same value: a view swap can
 * never downgrade a resolved Activity to the web layout. Nothing here reaches for storage either —
 * the running round, its notes, the theme preference and the multiplayer socket are all left exactly
 * as they were. No game content is re-rendered and none is needed: the three entry documents ship
 * the same play surface, so what separates Lobby from the VIP Room is the identity below plus the
 * room's cosmetic skin, not a different set of elements.
 */
function applyPageView(view) {
  const wantsVip = view === PAGE_VIEW_VIP;

  // Cleared while the label still says VIP Room: the VVIP controller refuses to run off that view.
  if (!wantsVip) {
    clearVipRoomSurface();
  }

  const identity = getPageIdentityForView(view);
  document.body.dataset.pageLabel = identity.label;
  document.body.dataset.playerPage = identity.playerPage;
  document.title = identity.title;

  syncPageLinkActiveState();
  syncLocationWithPageView();
  // The layout is gated on `body[data-runtime-kind]`. Rewriting it from the resolved runtime on every
  // swap is what makes "a view change cannot leave a stale surface behind" hold by construction.
  syncRuntimeSurface();

  if (wantsVip) {
    loadVipThemePreference();
  }
}

/**
 * The nav destinations, reached without a navigation.
 *
 * `vvip` is the dream-room lobby layered on the VIP view — the same thing
 * `player-b.html?view=vip&rooms=vvip` means on the web. Opening it never touches the round in
 * progress: the board stays mounted underneath and the multiplayer connection stays connected.
 */
function switchPageView(view) {
  // An explicit destination change is a navigation the player drove: record it before the swap so a
  // late SDK handshake can see it happened after its race and stand down. See `navigationVersion`.
  notePlayerNavigation();
  // The lobby is a layer over whatever view it was opened on, so an explicit view change has to
  // dismiss it: otherwise the arena would stay painted over the destination the player just chose.
  closeUniverseHome();
  applyPageView(view === PAGE_VIEW_VVIP ? PAGE_VIEW_VIP : view);

  if (view === PAGE_VIEW_VVIP) {
    openVvipRoomsView();
  } else {
    closeVvipRoomsView();
  }
}

function renderRoomHub() {
  const environmentLabel = state.runtime.kind === "discord" ? "Discord Activity" : "Web Browser";
  syncRuntimeSurface();

  if (roomEnvironmentBadge) {
    roomEnvironmentBadge.textContent = environmentLabel;
  }

  if (roomHubModeLabel) {
    roomHubModeLabel.textContent = isRoomMultiplayerMode()
      ? `${gameModeLabels[state.gameMode] || "Multiplayer"} · Room Lobby`
      : "Room Lobby";
  }

  if (roomHubStatus) {
    roomHubStatus.textContent = state.lastRoomError || getRoomSummaryCopy();
  }

  if (roomSummaryTitle) {
    roomSummaryTitle.textContent = getRoomSummaryTitle();
  }

  if (roomSummaryCopy) {
    roomSummaryCopy.textContent = getRoomSummaryCopy();
  }

  if (roomInviteField) {
    roomInviteField.value = state.roomInviteUrl || "";
  }

  if (roomInviteBlock) {
    roomInviteBlock.hidden = state.roomHubView !== "create";
  }

  const canCopyInvite = Boolean(state.roomInviteUrl);
  const canEnterCreatedRoom = state.roomCreateLinkReady && Boolean(state.roomId);
  copyRoomLinkButton?.toggleAttribute("disabled", !canCopyInvite);
  copyRoomLinkInlineButton?.toggleAttribute("disabled", !canCopyInvite);
  if (enterCreatedRoomButton) {
    enterCreatedRoomButton.hidden = !state.roomCreateLinkReady;
    enterCreatedRoomButton.toggleAttribute("disabled", !canEnterCreatedRoom);
  }
  openRoomHubButton?.toggleAttribute("disabled", !isRoomMultiplayerMode());
  roomJoinTabCodeButton?.toggleAttribute("disabled", !isRoomMultiplayerMode());
  roomJoinTabLinkButton?.toggleAttribute("disabled", !isRoomMultiplayerMode());
  roomHubEnterCreateButton?.toggleAttribute("disabled", !isRoomMultiplayerMode());
  roomJoinAutoButton?.toggleAttribute("disabled", !isRoomMultiplayerMode());
  roomJoinByCodeButton?.toggleAttribute("disabled", !isRoomMultiplayerMode());
  roomJoinByLinkButton?.toggleAttribute("disabled", !isRoomMultiplayerMode());
  roomCreateButton?.toggleAttribute("disabled", !isRoomMultiplayerMode());
  roomCreateLinkButton?.toggleAttribute("disabled", !isRoomMultiplayerMode());
  // The AI-opponent route is a Versus feature: the Arcade power-ups only exist in a Versus round, so
  // the row stays hidden in Co-op and Solo.
  roomHubVsBotRow?.toggleAttribute("hidden", !isVersusMode());
}

async function copyInviteLink() {
  if (!state.roomInviteUrl) {
    return;
  }

  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(state.roomInviteUrl);
    return;
  }

  roomInviteField?.focus();
  roomInviteField?.select();
  document.execCommand("copy");
}

async function finalizeRoomJoin(snapshot, options = {}) {
  state.lastRoomError = "";
  // The request has been answered by the server — a room the player is standing in is no longer a
  // pending action, so nothing may replay it.
  clearRoomActionIntent();
  state.roomCreateLinkReady = false;
  state.roomName = options.roomName ?? state.roomName;
  state.roomPassword = options.roomPassword ?? state.roomPassword;
  state.roomJoinMode = options.roomJoinMode ?? state.roomJoinMode;
  applyRoomSnapshot(snapshot, { force: true });
  connectRoomEventStream();
  startRoomHeartbeat();
  renderRoomHub();
}

async function joinDiscordAutoRoom() {
  if (state.runtime.kind !== "discord") {
    throw new Error("Discord Activity room join is only available inside Discord.");
  }

  if (!getDiscordActivityKey()) {
    throw new Error("Discord Activity context is missing. Reopen the Activity from the same channel and try again.");
  }

  // Durable before the first `await`: the authorization round-trip below is the one step that can
  // reload this document, and a request that only lived in memory did not survive it.
  createRoomActionIntent("auto-join", { mode: getRoomMatchMode(), boardSize: state.boardSize });

  updateSyncStatus("Connecting...");
  renderRoomHub();
  const snapshot = await roomSocketRequest("room:auto_join", {
    matchMode: getRoomMatchMode(),
    runtimeKind: "discord",
    boardSize: resolveClientBoardSize(state.boardSize),
  });

  await finalizeRoomJoin(snapshot, {
    roomPassword: "",
    roomJoinMode: "discord-activity",
  });

  if (snapshot?.room?.matchMode && snapshot.room.matchMode !== getRoomMatchMode()) {
    state.lastRoomError = `${gameModeLabels[snapshot.room.matchMode] || "Room"} is already active in this Discord Activity.`;
  }
}

async function createManualRoom(options = {}) {
  updateSyncStatus("Connecting...");
  renderRoomHub();
  const password = String(options.password || "").trim();
  const roomName = sanitizeRoomNameInput(options.roomName || "");
  createRoomActionIntent("create", { mode: getRoomMatchMode(), roomName, password, boardSize: state.boardSize });
  const snapshot = await roomSocketRequest("room:create", {
    clientId: roomClientId,
    joinedAt: roomJoinedAt,
    page: getCurrentPageLabel(),
    matchMode: getRoomMatchMode(),
    boardSize: resolveClientBoardSize(state.boardSize),
    roomName,
    autoRoomName: options.autoRoomName === true,
    password,
    source: options.source || "web",
    bot: options.bot === true,
    // The server reads this only when a bot seat is requested: it picks which of the three VS AI
    // difficulty bands the resident AI plays in. A human room never sends it.
    botDifficulty: options.bot === true
      ? (AI_DIFFICULTIES.includes(options.aiDifficulty) ? options.aiDifficulty : state.aiDifficulty)
      : undefined,
  });

  await finalizeRoomJoin(snapshot, {
    roomName: roomName || snapshot.room?.roomName || "",
    roomPassword: password,
    roomJoinMode: "manual",
  });
}

async function joinManualRoomByCode(roomCode, password) {
  createRoomActionIntent("join-by-name", { mode: getRoomMatchMode(), roomCode, password });
  updateSyncStatus("Connecting...");
  renderRoomHub();
  const snapshot = await roomSocketRequest("room:join", {
    clientId: roomClientId,
    joinedAt: roomJoinedAt,
    page: getCurrentPageLabel(),
    roomId: roomCode,
    password,
  });

  await finalizeRoomJoin(snapshot, {
    roomPassword: password,
    roomJoinMode: "manual",
  });
}

async function quickMatchRoom() {
  updateSyncStatus("Connecting...");
  renderRoomHub();
  const snapshot = await roomSocketRequest("room:auto_join", {
    clientId: roomClientId,
    joinedAt: roomJoinedAt,
    page: getCurrentPageLabel(),
    matchMode: getRoomMatchMode(),
    runtimeKind: "web",
    channelId: "",
    boardSize: resolveClientBoardSize(state.boardSize),
  });

  await finalizeRoomJoin(snapshot, {
    roomPassword: "",
    roomJoinMode: "quick-match",
  });
}

/**
 * Shows this mode's own room picker and starts nothing.
 *
 * This is the single landing surface for every multiplayer entry that is not an explicit room
 * action: choosing Co-op or Versus, resuming a stored multiplayer mode, and a confirmed Exit all
 * end here. The next `room:create` / `room:auto_join` / `room:join` only happens when the player
 * picks Create Room, Quick Match or Join by Code themselves. The mode is left untouched, so the
 * lobby shown is the Co-op or Versus one and never Solo.
 */
function showRoomSelectionLobby() {
  setRoomHubView("entry");
  openRoomHubModal();
  updateSyncStatus("Choose Room");
  renderRoomHub();
}

/**
 * The entry rule for a multiplayer mode: show that mode's own room picker and start nothing.
 *
 * Choosing Co-op or Versus and creating or joining a room are two separate events. This used to
 * auto-join the Activity's shared room the moment a multiplayer mode became active, which is why a
 * click on Co-op skipped the room lobby entirely; the first `room:create` / `room:auto_join` /
 * `room:join` now only leaves the client when the player picks Create Room, Quick Match or Join by
 * Code.
 *
 * The two legitimate automatic entries live elsewhere and are untouched: a valid invite link
 * resumes through `resolveExplicitRoomEntryOnLaunch()`, and a request recorded before the
 * authorization round-trip replays through `resumePendingRoomActionIfAny()`. Both record the request
 * before authorizing, so neither fires when the player merely opens the mode. A room already
 * bound to this browsing context is not re-created or re-seated either — the lobby reads that
 * binding from `state.roomId` and the socket keeps the seat.
 */
async function ensureCoopRoomSelection() {
  if (!isRoomMultiplayerMode()) {
    disconnectRoomEventStream();
    stopRoomHeartbeat();
    renderRoomHub();
    return;
  }

  showRoomSelectionLobby();
}

async function resolveExplicitRoomEntryOnLaunch() {
  if (!hasExplicitManualRoomEntry()) {
    return;
  }

  const roomId = state.roomId || state.roomCode;

  if (!roomId) {
    return;
  }

  closeRoomHubModal();
  updateSyncStatus("Connecting...");
  renderRoomHub();

  try {
    const snapshot = await roomSocketRequest("room:resume", {
      clientId: roomClientId,
      joinedAt: roomJoinedAt,
      roomId,
      password: state.roomPassword,
      page: getCurrentPageLabel(),
    });

    await finalizeRoomJoin(snapshot, {
      roomPassword: state.roomPassword,
      roomJoinMode: state.roomJoinMode || "manual",
    });

    if (routeRoomEntryToLobby()) {
      return;
    }

    closeRoomHubModal();
  } catch (error) {
    state.lastRoomError = error.message || "Failed to join room.";
    updateSyncStatus("Choose Room");
    setRoomHubView("entry");
    openRoomHubModal();
    renderRoomHub();
  }
}

/**
 * Runs the room action that was recorded before the authorization round-trip.
 */
async function executeRoomActionIntent(intent) {
  if (intent.action === "join-by-name") {
    await joinManualRoomByCode(intent.roomCode, intent.password);
    return;
  }

  if (intent.action === "auto-join") {
    await joinDiscordAutoRoom();
    return;
  }

  await createManualRoom({
    source: "discord",
    kind: "manual",
    roomName: intent.roomName,
    password: intent.password,
  });
}

/**
 * Picks the request back up after the Activity document was reloaded mid-authorization.
 *
 * Only a *reloaded* Activity document can reach here. A brand-new launch gets its own
 * sessionStorage, so it can never inherit somebody's earlier request, and `activitySession` reads
 * "continuing" exactly when this browsing context already existed. A declined authorization is a
 * cancel rather than a retry, so it is reported and dropped instead of being executed later behind
 * the player's back. The action re-records its own intent when it runs, so a second reload during a
 * retry is still recoverable, and the record is cleared the moment the action resolves or fails.
 */
async function resumePendingRoomActionIfAny() {
  if (state.runtime.kind !== "discord") {
    return false;
  }

  // A brand-new Activity session must never execute the request a previous session recorded: it is
  // dropped here so a later replay cannot pick it up either, and the player lands on the Universe
  // lobby with only their own explicit Co-op / Versus request able to open a room again. This does
  // not loosen the `continuing` gate below — that gate is still what authorizes a replay.
  if (discardRoomActionIntentForNewSession(state.runtime.activitySession === "new")) {
    return false;
  }

  if (state.runtime.activitySession !== "continuing") {
    return false;
  }

  const intent = readRoomActionIntent();

  if (!intent) {
    return false;
  }

  if (hasDiscordAuthorizationDenialInLocation()) {
    clearRoomActionIntent();
    state.lastRoomError = "Discord authorization was cancelled. Choose a room to try again.";
    updateSyncStatus("Choose Room");
    setRoomHubView("entry");
    openRoomHubModal();
    renderRoomHub();
    return false;
  }

  if (state.roomId || hasExplicitManualRoomEntry()) {
    clearRoomActionIntent();
    return false;
  }

  // The board size the request was made on travels with the record, so the authorized retry rebuilds
  // the same board. Without it a reload mid-authorization dropped a 6×6 request back to the default.
  state.boardSize = resolveClientBoardSize(intent.boardSize);
  activateGameMode(intent.mode === "versus" ? "versus" : "coop");

  await runRoomAction(async () => {
    await executeRoomActionIntent(intent);

    if (routeRoomEntryToLobby()) {
      return;
    }

    closeRoomHubModal();
  });

  return true;
}

function resetInMemoryRoundForModeSwitch() {
  // `state.sessions` is one in-memory object shared by every mode, while each single-player mode
  // persists to its own store. Without dropping it here, the round the player just left would be
  // shown under the new mode — Solo's board leaking into Ranked — and then saved into Ranked's
  // store on the next write. Clearing the in-memory round lets `loadState()` bring back the target
  // mode's own board (or a clean one), so `roundState` is isolated per `gameMode` while the room /
  // theme stays a pure visual preference.
  state.sessions = {};
  state.puzzleIndexes = normalizePuzzleIndexes(null);
  state.gameStart = normalizeGameStartState(null);
  state.selectedIndex = null;
  state.activeDigit = null;
  loadState();
  ensureSession("easy");
  ensureSession("medium");
  ensureSession("hard");
}

function applyGameModeSelection(mode, boardSize) {
  if (mode !== "single" && mode !== "ranked" && mode !== "coop" && mode !== "versus") {
    return;
  }

  // The player just chose a mode by hand — Solo, Ranked, or the Co-op / Versus room lobby. Record
  // the navigation first, so a late SDK handshake can tell this selection came after its race and
  // must not be reset out from under them.
  notePlayerNavigation();
  const previousMode = state.gameMode;
  const modeChanged = previousMode !== mode;
  const wasMultiplayer = previousMode === "coop" || previousMode === "versus";
  // The board the new round is built on. A size is a parameter *below* the mode — the same four modes
  // run on every size — so it is adopted here, at the one entry, rather than at each of the four mode
  // cards. A caller that names no size (the legacy picker) keeps the board it is already on.
  const previousSize = resolveClientBoardSize(state.boardSize);
  const nextSize = resolveClientBoardSize(boardSize || state.boardSize);
  const sizeChanged = nextSize !== previousSize;
  // Picking a mode supersedes whatever room request was in flight for the previous one, so a late
  // authorization result can never create the room the player just navigated away from. The new
  // request records its own intent below.
  clearRoomActionIntent();
  state.gameMode = mode;
  state.boardSize = nextSize;
  if (isVersusMode()) {
    state.entryMode = "value";
  }
  writeStoredGameMode(mode);

  if (modeChanged || sizeChanged) {
    // `state.sessions` is one in-memory object shared by every mode, and the room binding (`roomId`,
    // its seats, the local operator, the authoritative round) survives a mode switch on its own.
    // Both belong to the mode that produced them: without this a Co-op room surfaced under Versus,
    // and a Solo board carried the previous mode's room into the next round. A board that changed
    // size is a different board for the same reason, so it resets on exactly the same terms.
    if (wasMultiplayer && (modeChanged || sizeChanged)) {
      clearMultiplayerRoomBinding();
    }

    resetInMemoryRoundForModeSwitch();
  }

  state.lastRoomError = "";
  updateSyncStatus(isRankedSoloMode() ? "Ranked" : isSinglePlayerMode() ? "Solo" : "Choose Room");
  closeModeSelectModal();
  closeUniverseHome();
  bootstrapOnce();

  if (isRoomMultiplayerMode()) {
    void ensureCoopRoomSelection();
  } else {
    removeSessionValue(ROOM_CONTEXT_KEY);
    closeRoomHubModal();
    updateRoomAssignment();
    renderRoomHub();
    if (isRankedSoloMode()) {
      void refreshRankedLeaderboard({ force: true });

      if (!hasRankedPlayerName()) {
        openRankedProfileModal();
      } else {
        closeRankedProfileModal();
      }
    } else {
      closeRankedProfileModal();
    }
  }
}

function handleModeOptionClick(event) {
  const button = event.currentTarget;
  const mode = button?.dataset.gameMode;

  if (!mode || button.disabled) {
    return;
  }

  applyGameModeSelection(mode);
}

function hasExplicitManualRoomEntry() {
  return Boolean(state.roomCode || state.roomId);
}

function hasStoredSessionProgress(session) {
  return Boolean(
    Array.isArray(session?.cells)
      && session.cells.some((cell) =>
        cell
        && !cell.given
        && (
          cell.value
          || (cell.duel && (cell.duel.A || cell.duel.B))
          || Object.keys(cell.notes || {}).length > 0
        )),
  );
}

function shouldPromptModeSelectionOnLaunch() {
  return !hasExplicitManualRoomEntry();
}

function isVvipRoomsDeepLink() {
  return new URLSearchParams(window.location.search).get("rooms") === "vvip";
}

/**
 * The one place a chosen mode becomes the active mode.
 *
 * Picking a mode is exactly four steps and they always happen together: record the authoritative
 * mode, remember it for the next launch, dismiss the picker, and start the surface that renders it.
 * They used to be spelled out at each call site, which is how the launch paths drifted apart.
 *
 * It deliberately touches nothing else. The round belongs to `resetInMemoryRoundForModeSwitch()`,
 * the room binding to `clearMultiplayerRoomBinding()`, and the look to the theme owner — a mode
 * activation must never reach into any of them.
 */
function activateGameMode(mode) {
  state.gameMode = mode;
  writeStoredGameMode(mode);
  closeModeSelectModal();
  closeUniverseHome();
  bootstrapOnce();
}

/**
 * Whether the app has already run in this browsing context.
 *
 * Read at the top of the launch decision and answered by the browsing context itself, not by any
 * player data: a marker that is present means this document is a refresh or an in-app jump, a
 * marker that is absent means the player opened the game. Nothing else about it is load-bearing,
 * so it is safe to write unconditionally on every launch — the very first document of a fresh tab
 * or Activity reads the store before it is marked and is therefore treated as an opening.
 */
function hasLiveAppSession() {
  return readSessionValue(APP_SESSION_STORAGE_KEY) === "live";
}

function markAppSessionLive() {
  writeSessionValue(APP_SESSION_STORAGE_KEY, "live");
}

function startApp() {
  const crossPageRoomContext = getCrossPageRoomContextOnLaunch();
  const storedMode = readStoredGameMode();
  // Resolved before the marker is written: the first document of a fresh tab or Activity sees an
  // empty store, every later document of the same context sees it and continues.
  const isContinuation = hasLiveAppSession();
  markAppSessionLive();

  if (hasExplicitManualRoomEntry()) {
    activateGameMode(storedMode === "versus" ? "versus" : "coop");
    void resolveExplicitRoomEntryOnLaunch();
    return;
  }

  if (crossPageRoomContext) {
    state.roomCode = crossPageRoomContext.roomCode;
    state.roomPassword = crossPageRoomContext.roomPassword;
    state.roomJoinMode = crossPageRoomContext.roomJoinMode || "manual";
    activateGameMode(storedMode === "versus" ? "versus" : "coop");
    void resolveExplicitRoomEntryOnLaunch();
    return;
  }

  // The stored mode is the mode the player chose last, and every launch that *continues this
  // browsing context* — a plain refresh, or the trip out to the Theme Rooms and back, which on the
  // open web is three real documents — has to keep them there. It is resumed only then: a launch
  // that opens the game is not a continuation, and a stored mode must never be the reason a fresh
  // visit skips the Universe lobby and lands on the old board. `hasLiveAppSession()` is the open-web
  // half of that signal (`state.runtime.activitySession` is the Discord half).
  //
  // Exactly four launches are *not* a continuation, and each is a real rule rather than a heuristic:
  //   1. a brand-new Activity session — it opens on the lobby by design (rule 3.6), and the
  //      board itself is kept in storage, only kept off the screen;
  //   2. the explicit `?rooms=vvip` entry, which is user intent to browse the dream rooms rather than
  //      to re-enter the mode they last played;
  //   3. a room request recorded before the authorization round-trip and not yet replayed — that
  //      record is the authoritative description of what the player asked for, and
  //      `resumePendingRoomActionIfAny()` runs right after this decision to execute it. Resuming the
  //      mode here would route through `applyGameModeSelection()`, which drops the record as soon as
  //      the player picks a mode, and the authorized request would be lost before it could run;
  //   4. a browsing context the app has not run in yet — a fresh tab or a first visit, which is
  //      simply the player opening the game rather than continuing it.
  const hasPendingRoomAction = Boolean(readRoomActionIntent());
  const resumableMode = state.runtime.activitySession === "new"
    || isVvipRoomsDeepLink()
    || hasPendingRoomAction
    || !isContinuation
    ? null
    : storedMode;

  if (resumableMode) {
    activateGameMode(resumableMode);

    // Co-op / Versus reconnect through the same entry choosing the mode uses, so a resumed launch
    // re-establishes the room (or opens the room picker when there is none yet).
    if (isRoomMultiplayerMode()) {
      void ensureCoopRoomSelection();
    }

    return;
  }

  // Reaching the room lobby straight from the nav (`?rooms=vvip`) must show the dream rooms, not
  // the mode picker. Start the stored/default solo board underneath so the lobby overlays a live game.
  if (isVvipRoomsDeepLink()) {
    activateGameMode(storedMode || "single");
    return;
  }

  if (shouldPromptModeSelectionOnLaunch()) {
    state.gameMode = null;
    clearStoredGameMode();
    // The Universe lobby is the product's mode-selection surface now, so a launch that is not a
    // continuation opens the lobby instead of forcing the old Solo/Ranked/Multiplayer modal. The
    // stored mode stays cleared so the lobby is what the next launch builds on.
    openUniverseHome();
  }
}

function toggleControlsDrawer() {
  setControlsDrawerOpen(document.body.dataset.controlsOpen !== "true");
}

function closeControlsDrawer() {
  setControlsDrawerOpen(false);
}

function getDailyPuzzleDateKey() {
  const now = new Date();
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

function getDailyPuzzleConfigs(
  difficulty,
  boardSize = state.boardSize,
  requestedCount = STANDARD_DAILY_PUZZLE_COUNT,
) {
  const size = resolveClientBoardSize(boardSize);
  const puzzles = getPuzzleBank(difficulty, size);

  if (puzzles.length <= requestedCount) {
    return puzzles;
  }

  const todayKey = getDailyPuzzleDateKey();
  const selected = [];
  // The size is part of the seed so the 4×4, 6×6 and 9×9 dailies rotate independently, exactly as
  // the authoritative engine computes them.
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

function getAvailablePuzzleCount(difficulty, boardSize = state.boardSize) {
  return getDailyPuzzleConfigs(difficulty, boardSize).length;
}

function getPuzzleConfig(difficulty, boardSize = state.boardSize) {
  const puzzles = getDailyPuzzleConfigs(difficulty, boardSize);
  const index = state.puzzleIndexes[difficulty] ?? 0;
  const safeIndex = index >= 0 && index < puzzles.length ? index : 0;
  return puzzles[safeIndex];
}

function solvePuzzleString(puzzleString) {
  const cells = String(puzzleString || "").split("");
  const spec = boardSpecForPuzzleLength(cells.length);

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

function getPuzzleSolution(difficulty, puzzleId, boardSize = state.boardSize) {
  const cacheKey = `${difficulty}:${puzzleId}`;

  if (puzzleSolutionCache.has(cacheKey)) {
    return puzzleSolutionCache.get(cacheKey);
  }

  const config = getDailyPuzzleConfigs(difficulty, boardSize).find((item) => item.id === puzzleId);
  const solution = config ? solvePuzzleString(config.puzzle) : "";
  puzzleSolutionCache.set(cacheKey, solution);
  return solution;
}

function getSessionKey(difficulty, puzzleId) {
  return `${difficulty}:${puzzleId}`;
}

function normalizePuzzleIndexes(puzzleIndexes, boardSize = state.boardSize) {
  const nextIndexes = {};

  Object.keys(difficultyLabels).forEach((difficulty) => {
    const value = puzzleIndexes?.[difficulty];
    const max = getAvailablePuzzleCount(difficulty, boardSize);
    nextIndexes[difficulty] =
      Number.isInteger(value) && value >= 0 && value < max ? value : 0;
  });

  return nextIndexes;
}

function normalizeReadySelection(selection, boardSize = state.boardSize) {
  if (!selection || typeof selection !== "object") {
    return null;
  }

  if (!Object.prototype.hasOwnProperty.call(difficultyLabels, selection.difficulty)) {
    return null;
  }

  // The queued selection carries its own board size, so a snapshot that arrived while the local board
  // was still on another size normalises against the puzzle that was actually queued.
  const config = getDailyPuzzleConfigs(selection.difficulty, selection.boardSize || boardSize)[selection.puzzleIndex];

  if (!config || config.id !== selection.puzzleId) {
    return null;
  }

  return {
    difficulty: selection.difficulty,
    puzzleIndex: selection.puzzleIndex,
    puzzleId: selection.puzzleId,
    sessionKey: getSessionKey(selection.difficulty, selection.puzzleId),
  };
}

function normalizeGameStartState(gameStart) {
  return {
    readyBy: {
      A: normalizeReadySelection(gameStart?.readyBy?.A),
      B: normalizeReadySelection(gameStart?.readyBy?.B),
    },
    startedSessionKey: typeof gameStart?.startedSessionKey === "string"
      ? gameStart.startedSessionKey
      : null,
  };
}

function normalizeRoomSeatEntry(entry) {
  if (!entry || typeof entry !== "object") {
    return null;
  }

  if (!entry.clientId && !entry.identityKey) {
    return null;
  }

  const joinedAt = Number(entry.joinedAt);
  const lastSeenAt = Number(entry.lastSeenAt);

  return {
    clientId: typeof entry.clientId === "string" ? entry.clientId : "",
    identityKey: typeof entry.identityKey === "string" ? entry.identityKey : "",
    identitySource: typeof entry.identitySource === "string" ? entry.identitySource : "",
    authUserId: typeof entry.authUserId === "string" ? entry.authUserId : "",
    joinedAt: Number.isFinite(joinedAt) && joinedAt > 0 ? joinedAt : Number.MAX_SAFE_INTEGER,
    lastSeenAt: Number.isFinite(lastSeenAt) && lastSeenAt > 0 ? lastSeenAt : 0,
    page: typeof entry.page === "string" ? entry.page : "",
    displayName: typeof entry.displayName === "string" ? entry.displayName : "",
    avatarUrl: typeof entry.avatarUrl === "string" ? entry.avatarUrl : "",
  };
}

function normalizeRoomSeats(roomSeats) {
  return {
    A: normalizeRoomSeatEntry(roomSeats?.A),
    B: normalizeRoomSeatEntry(roomSeats?.B),
  };
}

function isSeatActive(seat, now = Date.now()) {
  return Boolean(seat && now - seat.lastSeenAt <= ROOM_SEAT_STALE_MS);
}

function buildRoomRosterFromSeats(roomSeats = state.roomSeats, now = Date.now()) {
  return ["A", "B"]
    .map((operator) => {
      const seat = normalizeRoomSeatEntry(roomSeats?.[operator]);

      if (!isSeatActive(seat, now)) {
        return null;
      }

      return {
        ...seat,
        operator,
      };
    })
    .filter(Boolean);
}

function getRoomParticipantSummary() {
  return ["A", "B"]
    .map((operator) => {
      const seat = normalizeRoomSeatEntry(state.roomSeats?.[operator]);

      if (!isSeatActive(seat)) {
        return null;
      }

      return seat.displayName
        ? `Player ${operator}: ${seat.displayName}`
        : `Player ${operator}`;
    })
    .filter(Boolean)
    .join(" | ");
}

function createEmptyCell() {
  return {
    given: false,
    value: "",
    owner: null,
    peerEdited: false,
    claimCorrect: null,
    notes: {},
    duel: null,
    harmonyAt: null,
    harmonyDigit: null,
    lastMoveAt: null,
    lastMoveBy: null,
    locked: false,
  };
}

function normalizeNotes(notes) {
  if (!notes || typeof notes !== "object" || Array.isArray(notes)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(notes).filter(([digit, owner]) => /^[1-9]$/.test(digit) && (owner === "A" || owner === "B")),
  );
}

function normalizeDuel(duel) {
  if (!duel || typeof duel !== "object" || Array.isArray(duel)) {
    return null;
  }

  const nextDuel = {};

  if (/^[1-9]$/.test(duel.A || "")) {
    nextDuel.A = duel.A;
  }

  if (/^[1-9]$/.test(duel.B || "")) {
    nextDuel.B = duel.B;
  }

  return Object.keys(nextDuel).length > 0 ? nextDuel : null;
}

function normalizeCell(cell) {
  if (!cell || typeof cell !== "object") {
    return createEmptyCell();
  }

  if (cell.given) {
    return {
      given: true,
      value: /^[1-9]$/.test(cell.value) ? cell.value : "",
      owner: "given",
      peerEdited: false,
      claimCorrect: null,
      notes: {},
      duel: null,
      harmonyAt: null,
      harmonyDigit: null,
      lastMoveAt: null,
      lastMoveBy: null,
      locked: true,
    };
  }

  const duel = normalizeDuel(cell.duel);
  const value = duel ? "" : /^[1-9]$/.test(cell.value) ? cell.value : "";
  const harmonyAt = Number.isFinite(cell.harmonyAt) ? cell.harmonyAt : null;
  const harmonyDigit =
    value && /^[1-9]$/.test(cell.harmonyDigit) && cell.harmonyDigit === value ? cell.harmonyDigit : null;

  return {
    given: false,
    value,
    owner: duel ? null : cell.owner === "A" || cell.owner === "B" ? cell.owner : null,
    peerEdited: !duel && value ? cell.peerEdited === true : false,
    claimCorrect: duel ? null : cell.claimCorrect === true ? true : cell.claimCorrect === false ? false : null,
    notes: normalizeNotes(cell.notes),
    duel,
    harmonyAt: harmonyDigit ? harmonyAt : null,
    harmonyDigit,
    lastMoveAt: Number.isFinite(cell.lastMoveAt) ? cell.lastMoveAt : null,
    lastMoveBy: cell.lastMoveBy === "A" || cell.lastMoveBy === "B" ? cell.lastMoveBy : null,
    locked: cell.locked === true,
  };
}

function createSessionRunId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function createSession(difficulty, boardSize = state.boardSize) {
  const size = resolveClientBoardSize(boardSize);
  const config = getPuzzleConfig(difficulty, size);

  return {
    difficulty,
    boardSize: size,
    puzzleId: config.id,
    runId: createSessionRunId(),
    hasWon: false,
    isPaused: false,
    elapsedSeconds: 0,
    timerStartedAt: null,
    rankedEntryId: "",
    rankedRank: null,
    rankedSubmissionError: "",
    cells: config.puzzle.split("").map((char) => {
      if (char === "0") {
        return createEmptyCell();
      }

      return {
        given: true,
        value: char,
        owner: "given",
        peerEdited: false,
        claimCorrect: null,
        notes: {},
        duel: null,
        harmonyAt: null,
        harmonyDigit: null,
        lastMoveAt: null,
        lastMoveBy: null,
        locked: true,
      };
    }),
  };
}

function updateSyncStatus(label) {
  state.syncStatus = label;

  if (statusSync) {
    statusSync.textContent = label;
  }

  renderRoomHub();
}

// Every query parameter the vendored SDK parses back out of `location.search` as its frame context,
// in the order the SDK reads them. `frame_id`, `instance_id` and `platform` are mandatory — the
// constructor throws on each one that is missing — and the rest are the optional context the SDK
// keeps for the launch (`channel_id` is what `applyDiscordRuntimeDetails()` turns into the channel
// name). Discord stamps all of them on the Activity iframe, so they describe one Activity session
// and have to stay identical on every page of it.
const DISCORD_HOST_QUERY_PARAMS = [
  "frame_id",
  "instance_id",
  "platform",
  "custom_id",
  "referrer_id",
  "guild_id",
  "channel_id",
  "location_id",
];

/**
 * Discord stamps the Activity frame's URL with those parameters, and the vendored SDK reads them
 * straight back out of `location.search` to build its handshake. The nav chips are plain relative
 * links, so every full-page jump between the Lobby, the VIP Room and the VVIP rooms used to drop
 * them; the next `new DiscordSDK()` then threw, the runtime fell back to "web", and the
 * three-column Activity layout was replaced by the web one for the rest of the session.
 *
 * Only parameters that are already on the current page are carried over, and only while the page is
 * already running in a Discord frame, so a plain web visit can never be turned into a Discord one.
 */
function carryDiscordHostParams(targetUrl) {
  if (!isLikelyDiscordFrame()) {
    return targetUrl;
  }

  const currentParams = new URLSearchParams(window.location.search);

  DISCORD_HOST_QUERY_PARAMS.forEach((name) => {
    const value = currentParams.get(name);

    if (value !== null && !targetUrl.searchParams.has(name)) {
      targetUrl.searchParams.set(name, value);
    }
  });

  return targetUrl;
}

/**
 * The nav chips are plain anchors, and the very first Lobby of an Activity session shows the mode
 * picker, which never runs `bootstrap()` and therefore never runs `syncPageLinksWithRoom()`. Writing
 * the host parameters into the anchors as soon as the runtime is resolved keeps the Discord frame
 * query on every chip whichever page the player is on. The check itself stays inside
 * `carryDiscordHostParams`, so a plain web page is still left untouched.
 */
function applyDiscordHostParamsToNavLinks() {
  pageLinkButtons.forEach((link) => {
    const targetUrl = carryDiscordHostParams(new URL(link.getAttribute("href"), window.location.href));
    link.setAttribute("href", `${targetUrl.pathname.split("/").pop()}${targetUrl.search}${targetUrl.hash}`);
  });
}

function syncPageLinksWithRoom() {
  const useManualParams = (
    state.roomType === "manual"
    || state.roomType === "vip"
    || state.roomType === "quick-match"
    || (state.roomJoinMode === "manual" && Boolean(state.roomCode || state.roomId))
  );

  pageLinkButtons.forEach((link) => {
    const targetUrl = new URL(link.getAttribute("href"), window.location.href);
    if (targetUrl.pathname.endsWith("/index.html") || targetUrl.pathname.endsWith("/lobby-b.html")) {
      targetUrl.pathname = targetUrl.pathname.replace(/(?:index|lobby-b)\.html$/, state.operator === "B" ? "lobby-b.html" : "index.html");
      targetUrl.searchParams.delete("view");
    }

    if (targetUrl.pathname.endsWith("/player-b.html")) {
      targetUrl.searchParams.set("view", "vip");
    }

    if (useManualParams) {
      targetUrl.searchParams.set(ROOM_LINK_PARAM, state.roomCode || state.roomId);

      if (state.roomPassword) {
        targetUrl.searchParams.set("password", state.roomPassword);
      } else {
        targetUrl.searchParams.delete("password");
      }
    } else {
      targetUrl.searchParams.delete(ROOM_LINK_PARAM);
      targetUrl.searchParams.delete("room");
      targetUrl.searchParams.delete("password");
    }

    carryDiscordHostParams(targetUrl);
    link.setAttribute("href", `${targetUrl.pathname.split("/").pop()}${targetUrl.search}${targetUrl.hash}`);
  });
}

function syncCurrentUrlWithRoom() {
  const currentUrl = new URL(window.location.href);
  currentUrl.searchParams.delete("join");
  currentUrl.searchParams.delete(ROOM_LINK_PARAM);
  currentUrl.searchParams.delete("room");
  currentUrl.searchParams.delete("password");

  if (document.body?.dataset.pageLabel === "VIP Room") {
    currentUrl.searchParams.set("view", "vip");
  } else {
    currentUrl.searchParams.delete("view");
  }

  window.history.replaceState({}, "", `${currentUrl.pathname}${currentUrl.search}${currentUrl.hash}`);
}

function buildSharedPayload() {
  return {
    difficulty: state.difficulty,
    puzzleIndexes: state.puzzleIndexes,
    sessions: state.sessions,
    roomSeats: state.roomSeats,
    gameStart: state.gameStart,
  };
}

function isAuthoritativeProtocolVersion(protocolVersion) {
  return Number(protocolVersion) >= 2;
}

function getDefaultActiveRoundPlayerStates() {
  return {
    A: { freezeUntil: 0, freezeRemainingMs: 0 },
    B: { freezeUntil: 0, freezeRemainingMs: 0 },
  };
}

function isAuthoritativeMultiplayerRoundActive() {
  return Boolean(
    isRoomMultiplayerMode()
    && isAuthoritativeProtocolVersion(state.activeRound.protocolVersion)
    && state.activeRound.id
    && state.activeRound.sessionKey
    && state.gameStart.startedSessionKey,
  );
}

function hasAuthoritativeMultiplayerRound() {
  return Boolean(
    isRoomMultiplayerMode()
    && isAuthoritativeProtocolVersion(state.activeRound.protocolVersion)
    && state.activeRound.id
    && state.activeRound.sessionKey,
  );
}

function resetActiveRoundState() {
  if (roundEffectSweepId) {
    window.clearTimeout(roundEffectSweepId);
    roundEffectSweepId = null;
  }

  if (freezeCountdownTickId) {
    window.clearTimeout(freezeCountdownTickId);
    freezeCountdownTickId = null;
  }

  // A round that ends must take every Arcade mark with it: the ink blobs, the frost tiles, the
  // shake and the flash all live on the stage, outside the board this function redraws.
  clearArcadeBoardFx();

  state.activeRound = {
    id: "",
    sessionKey: "",
    status: "",
    revision: 0,
    protocolVersion: 0,
    effects: [],
    completedEventId: "",
    restartEventId: "",
    restartVotes: { A: false, B: false },
    scores: { A: 0, B: 0 },
    // The room's frozen match result, or null while a round is still live.
    matchSummary: null,
    arcadeRules: getDefaultArcadeRules(),
    arcade: {
      A: getDefaultArcadeSeat(),
      B: getDefaultArcadeSeat(),
    },
    playerStates: getDefaultActiveRoundPlayerStates(),
  };
}

function clearArcadeBoardFx() {
  arcadeFxSignature = "";
  arcadeHeardEffectIds.clear();

  if (boardStage) {
    boardStage.classList.remove(
      "arcade-ink",
      "arcade-quake",
      "arcade-frozen",
      "arcade-shielded",
      "arcade-shield-deploy",
      "arcade-shield-blocked",
      "arcade-hit",
    );
    boardStage.style.removeProperty("--arcade-freeze-ms");
  }

  boardFxInk?.replaceChildren();
  boardFxFreeze?.replaceChildren();
}

function normalizeArcadeSeat(value) {
  const seat = getDefaultArcadeSeat();

  if (!value || typeof value !== "object") {
    return seat;
  }

  seat.combo = Math.max(0, Number(value.combo) || 0);
  seat.energy = Math.max(0, Number(value.energy) || 0);
  seat.shield = value.shield === true;
  seat.cooldownUntil = Number(value.cooldownUntil) || 0;
  seat.cooldownRemainingMs = Math.max(0, Number(value.cooldownRemainingMs) || 0);
  seat.attack = value.attack && typeof value.attack === "object"
    ? {
      ...value.attack,
      cells: Array.isArray(value.attack.cells) ? [...value.attack.cells] : [],
    }
    : null;
  return seat;
}

function createRoomRequestId() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    return window.crypto.randomUUID();
  }

  return `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function pruneActiveRoundEffects(now = Date.now()) {
  if (!Array.isArray(state.activeRound.effects)) {
    state.activeRound.effects = [];
    return;
  }

  state.activeRound.effects = state.activeRound.effects.filter((effect) => (
    effect
    && Number.isFinite(effect.expiresAt)
    && effect.expiresAt > now
  ));
}

function getActiveRoundPlayerState(operator = state.operator) {
  if (operator !== "A" && operator !== "B") {
    return { freezeUntil: 0, freezeRemainingMs: 0 };
  }

  return state.activeRound.playerStates?.[operator] || { freezeUntil: 0, freezeRemainingMs: 0 };
}

function getSelfFreezeRemainingMs(now = Date.now()) {
  const playerState = getActiveRoundPlayerState();
  return Math.max(0, Number(playerState.freezeUntil || 0) - now);
}

function isSelfFrozen(now = Date.now()) {
  return getSelfFreezeRemainingMs(now) > 0;
}

function scheduleFreezeCountdownTick() {
  if (freezeCountdownTickId) {
    window.clearTimeout(freezeCountdownTickId);
    freezeCountdownTickId = null;
  }

  if (!isSelfFrozen()) {
    return;
  }

  freezeCountdownTickId = window.setTimeout(() => {
    freezeCountdownTickId = null;
    renderControls();
    renderKeypad();
    renderBoard();
    scheduleFreezeCountdownTick();
  }, 100);
}

function scheduleRoundEffectSweep() {
  if (roundEffectSweepId) {
    window.clearTimeout(roundEffectSweepId);
    roundEffectSweepId = null;
  }

  const now = Date.now();

  pruneActiveRoundEffects(now);
  scheduleFreezeCountdownTick();

  // The Arcade rail shows live seconds for a cooldown and for an incoming hit, so a sweep has to
  // keep running while either is counting even when no shared effect is on screen.
  const arcadeCounting = isArcadeActive()
    && (getSelfArcadeCooldownRemainingMs(now) > 0 || Boolean(getSelfArcadeAttack(now)));

  if (!state.activeRound.effects.length && !isSelfFrozen(now) && !arcadeCounting) {
    return;
  }

  const expiries = state.activeRound.effects
    .map((effect) => Number(effect.expiresAt))
    .filter((expiresAt) => Number.isFinite(expiresAt));

  if (isSelfFrozen(now) || arcadeCounting) {
    expiries.push(now + 100);
  }

  const nextExpiry = Math.min(...expiries);

  if (!Number.isFinite(nextExpiry)) {
    return;
  }

  const delay = Math.max(0, nextExpiry - Date.now()) + 8;
  roundEffectSweepId = window.setTimeout(() => {
    roundEffectSweepId = null;
    pruneActiveRoundEffects();
    renderBoard();
    renderControls();
    renderKeypad();
    scheduleRoundEffectSweep();
  }, delay);
}

function getActiveRoundEffects(now = Date.now()) {
  pruneActiveRoundEffects(now);
  return state.activeRound.effects;
}

function getActiveRoundEffect(index, kind = "") {
  const effects = getActiveRoundEffects();

  return effects.find((effect) => (
    effect
    && effect.cellIndex === index
    && (!kind || effect.kind === kind)
  )) || null;
}

function getFreezeCountdownLabel(milliseconds) {
  return `${(Math.max(0, milliseconds) / 1000).toFixed(1)}s`;
}

/* ------------------------------------------------------------------ *
 * Classic Arcade (Versus powerups)
 * ------------------------------------------------------------------ */

// Fallbacks only. The live numbers always come from the authoritative round state, which ships its
// own `arcadeRules`, so a rebalanced server never needs a matching client release. The one rule that
// varies by board size — the combo that buys energy — reads from the shared board spec (4×4 pays
// every 2 fills, 6×6 and 9×9 every 3).
function getDefaultArcadeRules(boardSize = 9) {
  const spec = BOARD_SPEC ? BOARD_SPEC.getBoardSpec(boardSize) : null;

  return {
    comboPerEnergy: spec ? spec.arcadeComboPerEnergy : 3,
    maxEnergy: 2,
    globalCooldownMs: 3000,
    inkBombDurationMs: 2500,
    earthquakeDurationMs: 2000,
    freezeLockDurationMs: 3000,
    freezeLockMaxCells: 2,
    shieldBlockEffectMs: 900,
    castFlashEffectMs: 700,
  };
}

function getDefaultArcadeSeat() {
  return {
    combo: 0,
    energy: 0,
    shield: false,
    cooldownUntil: 0,
    cooldownRemainingMs: 0,
    attack: null,
  };
}

function getArcadeRules() {
  const rules = state.activeRound.arcadeRules;
  return rules && typeof rules === "object" ? rules : getDefaultArcadeRules();
}

function isArcadeActive() {
  return isVersusMode() && hasAuthoritativeMultiplayerRound() && state.activeRound.status === "active";
}

// Whether the battle rail owns the board layout right now. Deliberately a different question from
// `isArcadeActive()`: that one means the *round* is live (power-ups armed, attack clock running),
// while this one means the player is standing on a Versus surface at all. It switches on the moment
// a Classic race with a rival opens and stays on through waiting, the live round and the result
// card, so the board never changes size when the round starts or when the win modal closes. Solo and
// Co-op never satisfy it, so they keep the plain single-column board.
function isVersusRailActive() {
  return isVersusMode() && hasActiveMultiplayerRoom();
}

function getSelfArcadeSeat() {
  if (state.operator !== "A" && state.operator !== "B") {
    return getDefaultArcadeSeat();
  }

  return state.activeRound.arcade?.[state.operator] || getDefaultArcadeSeat();
}

// The live hit on *this* board. The server stamps `expiresAt`, so the overlay and the input gate
// read one clock and can never disagree about whether a cell is still frozen. The round status is
// part of the check too: the engine keeps the seat's `attack` after a round completes, so without
// this the ink and the frost would outlive the match they belong to.
function getSelfArcadeAttack(now = Date.now()) {
  if (!isArcadeActive()) {
    return null;
  }

  const attack = getSelfArcadeSeat().attack;

  if (!attack || !Number.isFinite(Number(attack.expiresAt)) || Number(attack.expiresAt) <= now) {
    return null;
  }

  return attack;
}

function getArcadeFrozenIndexes(now = Date.now()) {
  const attack = getSelfArcadeAttack(now);

  if (!attack || attack.kind !== "freeze_lock" || !Array.isArray(attack.cells)) {
    return new Set();
  }

  return new Set(attack.cells.filter((index) => Number.isInteger(index)));
}

function isCellArcadeLocked(index, now = Date.now()) {
  return getArcadeFrozenIndexes(now).has(index);
}

function getSelfArcadeCooldownRemainingMs(now = Date.now()) {
  return Math.max(0, Number(getSelfArcadeSeat().cooldownUntil || 0) - now);
}

function createArcadeRng(seed) {
  let value = Number(seed);

  if (!Number.isFinite(value)) {
    value = 0;
    const text = String(seed ?? "");

    for (let index = 0; index < text.length; index += 1) {
      value = (value * 31 + text.charCodeAt(index)) % 2147483647;
    }
  }

  let cursor = (Math.floor(value) % 2147483647) || 1;

  return () => {
    cursor = (cursor * 48271) % 2147483647;
    return cursor / 2147483647;
  };
}

// Two or three connected blobs, seeded from the server so both clients paint the same ink. The walk
// only ever steps to a neighbouring square, which is what gives each blob an irregular outline
// instead of a rectangle. Coverage stays in the 30-40% band the rules call for, scaled to whatever
// board is showing so a 4×4 blots a similar share of its (far fewer) cells as a 9×9 does.
function chooseArcadeInkCells(rng, boardSize = getSessionBoardSpec().size) {
  const spec = getBoardSpecForSize(boardSize) || getBoardSpecForSize(9);
  const size = spec.size;
  const totalCells = spec.cellCount;
  const target = Math.round(totalCells * (0.3 + rng() * 0.1));
  const clusterCount = 2 + (rng() < 0.5 ? 0 : 1);
  const perCluster = Math.ceil(target / clusterCount);
  const covered = new Set();

  for (let cluster = 0; cluster < clusterCount && covered.size < target; cluster += 1) {
    let cursor = Math.floor(rng() * totalCells);
    let steps = 0;

    while (steps < perCluster && covered.size < target) {
      covered.add(cursor);
      steps += 1;

      const row = Math.floor(cursor / size);
      const col = cursor % size;
      const moves = [];

      if (col > 0) moves.push(cursor - 1);
      if (col < size - 1) moves.push(cursor + 1);
      if (row > 0) moves.push(cursor - size);
      if (row < size - 1) moves.push(cursor + size);

      const fresh = moves.filter((next) => !covered.has(next));
      cursor = fresh.length && rng() < 0.85
        ? fresh[Math.floor(rng() * fresh.length)]
        : Math.floor(rng() * totalCells);
    }
  }

  return [...covered];
}

function setArcadeBanner(text, tone = "") {
  if (!arcadeBanner) {
    return;
  }

  arcadeBanner.textContent = text || "";
  arcadeBanner.classList.toggle("is-alert", tone === "alert");
  arcadeBanner.classList.toggle("is-good", tone === "good");
  arcadeBannerToken += 1;
  const token = arcadeBannerToken;

  if (text) {
    window.setTimeout(() => {
      if (token === arcadeBannerToken) {
        setArcadeBanner("", "");
      }
    }, ARCADE_BANNER_TTL_MS);
  }
}

function getArcadeAudioContext() {
  if (arcadeAudioContext) {
    return arcadeAudioContext;
  }

  const Ctor = window.AudioContext || window.webkitAudioContext;

  if (!Ctor) {
    return null;
  }

  try {
    arcadeAudioContext = new Ctor();
  } catch (error) {
    arcadeAudioContext = null;
  }

  return arcadeAudioContext;
}

async function unlockArcadeAudio() {
  const context = getArcadeAudioContext();

  if (context && context.state === "suspended") {
    try {
      await context.resume();
    } catch (error) {
      // A refused resume only means silence; the hit itself still lands.
    }
  }
}

// A tiny procedural synth: the Arcade spec asks for a distinct sound per hit, and an oscillator
// pair is enough to tell a splat from a freeze from shattering glass without shipping audio files.
function playArcadeSound(kind) {
  const context = getArcadeAudioContext();

  if (!context || context.state !== "running") {
    return;
  }

  const start = context.currentTime;

  const tone = (type, fromHz, toHz, duration, gain = 0.18, delay = 0) => {
    const osc = context.createOscillator();
    const amp = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(fromHz, start + delay);
    osc.frequency.linearRampToValueAtTime(toHz, start + delay + duration);
    amp.gain.setValueAtTime(0.0001, start + delay);
    amp.gain.exponentialRampToValueAtTime(gain, start + delay + Math.min(0.02, duration / 3));
    amp.gain.exponentialRampToValueAtTime(0.0001, start + delay + duration);
    osc.connect(amp).connect(context.destination);
    osc.start(start + delay);
    osc.stop(start + delay + duration + 0.02);
  };

  const noise = (duration, cutoffHz, gain = 0.22) => {
    const frames = Math.max(1, Math.floor(context.sampleRate * duration));
    const buffer = context.createBuffer(1, frames, context.sampleRate);
    const data = buffer.getChannelData(0);

    for (let index = 0; index < frames; index += 1) {
      data[index] = (Math.random() * 2 - 1) * (1 - index / frames);
    }

    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const amp = context.createGain();
    source.buffer = buffer;
    filter.type = "lowpass";
    filter.frequency.value = cutoffHz;
    amp.gain.value = gain;
    source.connect(filter).connect(amp).connect(context.destination);
    source.start(start);
    source.stop(start + duration);
  };

  switch (kind) {
    case "ink_bomb":
      noise(0.32, 900, 0.24);
      tone("sine", 320, 90, 0.26, 0.12);
      break;
    case "earthquake":
      tone("square", 70, 44, 0.5, 0.16);
      tone("sine", 52, 34, 0.5, 0.14, 0.04);
      break;
    case "freeze_lock":
      tone("triangle", 900, 1500, 0.24, 0.14);
      tone("sine", 1400, 2100, 0.3, 0.1, 0.05);
      break;
    case "shield_cast":
      tone("sine", 380, 900, 0.22, 0.16);
      break;
    case "shield_block":
      noise(0.2, 5200, 0.18);
      tone("triangle", 1500, 2600, 0.26, 0.16);
      tone("triangle", 1180, 2100, 0.26, 0.12, 0.02);
      break;
    case "immune":
      tone("square", 190, 150, 0.2, 0.14);
      break;
    case "error":
      tone("sawtooth", 220, 130, 0.22, 0.12);
      break;
    case "cast":
    default:
      tone("sine", 660, 320, 0.18, 0.14);
      break;
  }
}

// One sound per effect broadcast. The seen-set is pruned against the live list every pass, so it is
// bounded by the effects actually on screen and a rebroadcast of the same id never double-plays.
function syncArcadeSounds(now = Date.now()) {
  const effects = getActiveRoundEffects(now);
  const liveIds = new Set();

  effects.forEach((effect) => {
    const id = effect?.effectId;

    if (!id) {
      return;
    }

    liveIds.add(id);

    if (!String(effect.kind || "").startsWith("arcade_") || arcadeHeardEffectIds.has(id)) {
      return;
    }

    arcadeHeardEffectIds.add(id);

    if (effect.kind === "arcade_shield_block") {
      playArcadeSound("shield_block");
      return;
    }

    if (effect.winner !== state.operator) {
      return;
    }

    if (effect.kind === "arcade_shield_cast") {
      playArcadeSound("shield_cast");
    } else if (effect.kind === "arcade_immune") {
      playArcadeSound("immune");
    } else if (
      effect.kind === "arcade_ink_bomb"
      || effect.kind === "arcade_earthquake"
      || effect.kind === "arcade_freeze_lock"
    ) {
      playArcadeSound("cast");
    }
  });

  arcadeHeardEffectIds.forEach((id) => {
    if (!liveIds.has(id)) {
      arcadeHeardEffectIds.delete(id);
    }
  });
}

// The Ink Bomb now lands as the supplied splash art instead of geometry rebuilt on the client: one
// transparent pour for the big board and one for the rival mirror. The covered squares still come
// from the same seeded walk (`chooseArcadeInkCells`), so the range of disrupted cells and its logic
// are unchanged — only the painted silhouette is. Neither image carries a digit, so an Ink Bomb can
// never leak the answer it covers, and the player's own controls live outside `.board-stage`.
const ARCADE_INK_SPLASH_SRC = "./assets/Kalis_Classic_InkSplash_Reference.png?v=20261226-ink-splash";
const ARCADE_INK_MINI_SRC = "./assets/Kalis_Classic_InkSplash_Mini.png?v=20261226-ink-splash";

function renderArcadeInkBlobs(attack) {
  if (!boardFxInk) {
    return;
  }

  const size = getSessionBoardSpec().size;
  const rng = createArcadeRng(attack.seed);
  const covered = chooseArcadeInkCells(rng, size);

  // The bomb's own window, straight off the server, keeps the pour on screen for exactly the effect
  // and lifts it on the authoritative clock. Negative delay so a late joiner resumes mid-window.
  const total = Math.max(1, Number(attack.expiresAt) - Number(attack.startedAt || Date.now()));
  const elapsed = Math.max(0, Math.min(total, Date.now() - Number(attack.startedAt || Date.now())));
  boardFxInk.style.setProperty("--arcade-ink-ms", `${total}ms`);
  boardFxInk.style.setProperty("--arcade-ink-delay", `-${elapsed}ms`);

  // Sit one splash over the middle of the covered squares, scaled to swallow them with a margin, so
  // the pour still lands on the same disrupted patch the seed picked out.
  let minCol = size;
  let minRow = size;
  let maxCol = -1;
  let maxRow = -1;

  covered.forEach((index) => {
    const row = Math.floor(index / size);
    const col = index % size;
    minRow = Math.min(minRow, row);
    minCol = Math.min(minCol, col);
    maxRow = Math.max(maxRow, row);
    maxCol = Math.max(maxCol, col);
  });

  const centreX = ((minCol + maxCol + 1) / 2 / size) * 100;
  const centreY = ((minRow + maxRow + 1) / 2 / size) * 100;
  const span = Math.max(maxCol - minCol, maxRow - minRow) + 1 + 2;
  const side = Math.min(104, Math.max(58, (span / size) * 100));

  const img = document.createElement("img");
  img.className = "board-ink-img";
  img.src = ARCADE_INK_SPLASH_SRC;
  img.alt = "";
  img.setAttribute("aria-hidden", "true");
  img.style.left = `${centreX}%`;
  img.style.top = `${centreY}%`;
  img.style.width = `${side}%`;
  img.style.height = `${side}%`;

  boardFxInk.replaceChildren(img);
}

function renderArcadeFreezeTiles(attack) {
  if (!boardFxFreeze || !Array.isArray(attack.cells)) {
    return;
  }

  const size = getSessionBoardSpec().size;
  const cellSize = 100 / size;

  attack.cells.forEach((index) => {
    if (!Number.isInteger(index)) {
      return;
    }

    const tile = document.createElement("span");
    tile.className = "freeze-tile";
    tile.style.left = `${(index % size) * cellSize}%`;
    tile.style.top = `${Math.floor(index / size) * cellSize}%`;
    tile.style.width = `${cellSize}%`;
    tile.style.height = `${cellSize}%`;
    boardFxFreeze.appendChild(tile);
  });
}

function renderArcadeBoardFx(now = Date.now()) {
  if (!boardStage) {
    return;
  }

  const attack = getSelfArcadeAttack(now);
  const signature = attack ? `${attack.effectId}|${attack.kind}` : "";

  if (signature !== arcadeFxSignature) {
    arcadeFxSignature = signature;
    boardStage.classList.remove("arcade-ink", "arcade-quake", "arcade-frozen");
    boardFxInk?.replaceChildren();
    boardFxFreeze?.replaceChildren();

    if (attack) {
      if (attack.kind === "ink_bomb") {
        boardStage.classList.add("arcade-ink");
        renderArcadeInkBlobs(attack);
      } else if (attack.kind === "earthquake") {
        boardStage.classList.add("arcade-quake");
      } else if (attack.kind === "freeze_lock") {
        // The whole board freezes, not just the locked squares. The stage class carries the ice sheet
        // and crystals; the per-cell tiles stay on as accents. The sheet's own animation is pinned to
        // the server window so it spreads in on the hit and thaws only as the freeze lifts.
        const freezeTotal = Math.max(1, Number(attack.expiresAt) - Number(attack.startedAt || now));
        boardStage.style.setProperty("--arcade-freeze-ms", `${freezeTotal}ms`);
        boardStage.classList.add("arcade-frozen");
        renderArcadeFreezeTiles(attack);
      }

      // The defender hears the hit land; the caster already heard the launch.
      playArcadeSound(attack.kind);
      setArcadeBanner(tr("arcade.hitYou", { tool: arcadeToolLabel(attack.kind) }), "alert");
    } else {
      boardStage.style.removeProperty("--arcade-freeze-ms");
    }
  }

  const arcadeOn = isArcadeActive();
  const selfSeatFx = getSelfSeat();
  const shieldUp = arcadeOn && Boolean(getSelfArcadeSeat().shield);

  // The held shield: the ring rides the whole time the shield is up, and the dome deploy plays once on
  // cast. Both are pure `pointer-events: none` paint, so the board stays fully clickable underneath.
  boardStage.classList.toggle("arcade-shielded", shieldUp);

  const shieldCastLive = arcadeOn
    && getActiveRoundEffects(now).some((effect) => effect?.kind === "arcade_shield_cast"
      && (effect.players || []).includes(selfSeatFx));
  boardStage.classList.toggle("arcade-shield-deploy", Boolean(shieldCastLive));

  // A Shield block is one shared trade: the defender's board takes the impact (flash, cracks, a burst
  // of shards) while the attacker's board only reads "attack blocked" — neither side ever paints the
  // ink / freeze / quake that the shield just ate.
  const selfBlock = selfSeatFx ? getSeatRecentBlock(selfSeatFx, now) : null;
  const attackerBlock = arcadeOn
    ? getActiveRoundEffects(now).find((effect) => effect?.kind === "arcade_shield_block"
      && effect.loser === selfSeatFx
      && Number.isFinite(effect.expiresAt)
      && effect.expiresAt > now) || null
    : null;

  boardStage.classList.toggle("arcade-shield-blocked", Boolean(selfBlock));
  boardStage.classList.toggle("arcade-hit", Boolean(attackerBlock));

  // The block sound itself is played once by `syncArcadeSounds`; here the defender only gets the
  // banner, keyed by the effect id so a rebroadcast never re-announces the same trade.
  if (selfBlock && selfBlock.effectId !== arcadeShieldBlockSignature) {
    arcadeShieldBlockSignature = selfBlock.effectId;
    setArcadeBanner(tr("arcade.youBlocked", { tool: arcadeToolLabel(selfBlock.tool) }), "good");
  } else if (!selfBlock) {
    arcadeShieldBlockSignature = "";
  }
}

/* ------------------------------------------------------------------ *
 * Versus identity + opponent mirror
 * ------------------------------------------------------------------ */

/**
 * The seat this client is sitting in, when it holds one.
 *
 * `getOperatorFromRoomSeats()` re-derives the seat from the live snapshot and wins when it disagrees
 * with `state.operator`, which only covers the window before the first snapshot lands.
 */
function getSelfSeat() {
  const fromSeats = getOperatorFromRoomSeats();

  if (fromSeats) {
    return fromSeats;
  }

  return state.operator === "A" || state.operator === "B" ? state.operator : null;
}

// True when `seat` is the server's synthetic Kali AI. Read from the server's own `room.botSeat`
// rather than sniffing the name, so a human who happens to be called "Kali AI" is never mislabelled.
function isBotSeat(seat) {
  return Boolean(seat) && state.roomBotSeat === seat;
}

// One seat as this client should paint it. The real display name is always preferred; the synthetic
// opponent is "Kali AI"; a nameless guest gets a plain guest label rather than an invented profile.
function getSeatIdentity(seat) {
  const entry = state.roomSeats?.[seat] || null;
  const rawName = typeof entry?.displayName === "string" ? entry.displayName.trim() : "";
  const isBot = isBotSeat(seat);
  const isSelf = Boolean(seat) && seat === getSelfSeat();
  const guestName = tr("identity.guest");

  return {
    seat: seat || null,
    isBot,
    isSelf,
    name: rawName || (isBot ? "Kali AI" : isSelf ? guestName : `${guestName} ${seat}`),
  };
}

function getSeatDisplayName(seat) {
  return getSeatIdentity(seat).name;
}

function getOpponentSeat(seat) {
  if (seat === "A") {
    return "B";
  }

  if (seat === "B") {
    return "A";
  }

  return null;
}

/**
 * Public fill progress for one seat — never a digit, an answer or a note.
 *
 * Versus shares one grid, so a seat's progress is the count of cells it already owns. The number is
 * derived from the same round state every client already holds, so the mirror needs no extra payload
 * and cannot leak the rival's solution.
 */
function getSeatFillProgress(seat) {
  const session = getCurrentSession();
  const cells = Array.isArray(session?.cells) ? session.cells : [];
  let total = 0;
  let done = 0;

  cells.forEach((cell) => {
    if (cell?.given) {
      return;
    }

    total += 1;

    if (cell?.owner === seat) {
      done += 1;
    }
  });

  return {
    done,
    total,
    percent: total > 0 ? Math.round((done / total) * 100) : 0,
  };
}

// The hit currently sitting on `seat`'s board, read straight off the authoritative arcade seat so the
// mirror can only paint a hit the server still calls live — and it carries the server's own
// `expiresAt`, so the effect's duration on the mirror is the clock the defender's board obeys.
function getSeatLiveAttack(seat, now = Date.now()) {
  if (!seat || !isArcadeActive()) {
    return null;
  }

  const attack = state.activeRound.arcade?.[seat]?.attack;

  if (!attack || !Number.isFinite(Number(attack.expiresAt)) || Number(attack.expiresAt) <= now) {
    return null;
  }

  return attack;
}

function getSeatShield(seat) {
  return Boolean(seat) && isArcadeActive() && Boolean(state.activeRound.arcade?.[seat]?.shield);
}

// The most recent Shield block where `seat` was the defender, if it is still live. The engine records
// the block as `arcade_shield_block` with `winner === defender`, so the mirror reads the trade back
// instead of inferring a hit from the cast that never landed.
function getSeatRecentBlock(seat, now = Date.now()) {
  if (!seat || !hasAuthoritativeMultiplayerRound()) {
    return null;
  }

  return state.activeRound.effects.find((effect) => (
    effect
    && effect.kind === "arcade_shield_block"
    && effect.winner === seat
    && Number.isFinite(effect.expiresAt)
    && effect.expiresAt > now
  )) || null;
}

/**
 * Paint the opponent's board at a glance.
 *
 * Every square comes from public round state only — given / theirs / mine / empty, plus the lock and
 * freeze flags the server already publishes — so a rival taking fire can be shown without a single
 * digit, answer or note crossing the wire. The attack overlay is driven by the same authoritative
 * `arcade[seat].attack` the defender's own board obeys, so range and duration match, and a Shield
 * block is read back as a block rather than a hit.
 */
function renderOpponentMiniBoard() {
  if (!opponentMini) {
    return;
  }

  const selfSeat = getSelfSeat();
  const oppSeat = getOpponentSeat(selfSeat);
  // Versus only: Co-op is a shared solve with no rival to preview, and this round of work is scoped
  // to the VS AI / human-Versus surfaces, so Co-op keeps the exact UI it had before. The slab shows
  // the moment the Versus room is open — before the rival is seated or the round starts — so its
  // place in the rail is fixed and nothing shifts when play begins.
  const visible = Boolean(oppSeat) && isVersusMode() && hasActiveMultiplayerRoom();
  opponentMini.hidden = !visible;
  // Mirrored onto the body the same way the Arcade flag is, so the Discord Activity can give the
  // mirror its own band of height without a layout query the stylesheet cannot express.
  document.body.dataset.miniVisible = visible ? "true" : "false";

  if (!visible) {
    opponentMiniGrid?.replaceChildren();
    opponentMini.style.removeProperty("--mini-attack-ms");
    opponentMini.style.removeProperty("--mini-attack-delay");
    return;
  }

  const session = getCurrentSession();
  const size = resolveClientBoardSize(state.boardSize);
  const cells = Array.isArray(session?.cells) ? session.cells : [];
  const now = Date.now();

  if (opponentMiniTitle) {
    opponentMiniTitle.textContent = tr("mini.title");
  }

  // No authoritative round yet: the rival may not even be seated. No live hit can exist on this
  // clock, so the slab drops every attack class and shows a neutral, empty grid with a waiting note
  // instead of the 0% a progress readout would report without a round to derive it from.
  if (!hasAuthoritativeMultiplayerRound()) {
    opponentMini.dataset.attack = "none";
    opponentMini.classList.remove("is-inked", "is-quaking", "is-shielded");
    opponentMini.style.removeProperty("--mini-attack-ms");
    opponentMini.style.removeProperty("--mini-attack-delay");

    if (opponentMiniProgress) {
      opponentMiniProgress.textContent = "—";
    }

    if (opponentMiniGrid) {
      opponentMiniGrid.style.setProperty("--board-size", String(size));
      const fragment = document.createDocumentFragment();
      const count = size * size;

      for (let index = 0; index < count; index += 1) {
        const square = document.createElement("span");
        square.className = "mini-cell is-empty";
        fragment.appendChild(square);
      }

      opponentMiniGrid.replaceChildren(fragment);
    }

    if (opponentMiniStatus) {
      opponentMiniStatus.textContent = tr("mini.waiting");
      opponentMiniStatus.className = "opponent-mini-status";
    }

    return;
  }

  const attack = getSeatLiveAttack(oppSeat, now);
  const frozen = attack && attack.kind === "freeze_lock" && Array.isArray(attack.cells)
    ? new Set(attack.cells.filter((index) => Number.isInteger(index)))
    : new Set();
  const shielded = getSeatShield(oppSeat);

  opponentMini.dataset.attack = attack ? attack.kind : "none";
  opponentMini.classList.toggle("is-inked", Boolean(attack && attack.kind === "ink_bomb"));
  opponentMini.classList.toggle("is-quaking", Boolean(attack && attack.kind === "earthquake"));
  opponentMini.classList.toggle("is-shielded", shielded);

  if (attack) {
    // The overlay's animation is pinned to the server's own window, so the ink clears exactly when
    // the authoritative hit expires rather than on a guess the client made for itself.
    const total = Math.max(1, Number(attack.expiresAt) - Number(attack.startedAt || now));
    const elapsed = Math.max(0, Math.min(total, now - Number(attack.startedAt || now)));
    opponentMini.style.setProperty("--mini-attack-ms", `${total}ms`);
    opponentMini.style.setProperty("--mini-attack-delay", `-${elapsed}ms`);
  } else {
    opponentMini.style.removeProperty("--mini-attack-ms");
    opponentMini.style.removeProperty("--mini-attack-delay");
  }

  const progress = getSeatFillProgress(oppSeat);

  if (opponentMiniProgress) {
    opponentMiniProgress.textContent = `${progress.percent}%`;
  }

  if (opponentMiniGrid) {
    opponentMiniGrid.style.setProperty("--board-size", String(size));
    const fragment = document.createDocumentFragment();
    const count = size * size;

    for (let index = 0; index < count; index += 1) {
      const cell = cells[index] || null;
      const square = document.createElement("span");
      square.className = "mini-cell";

      if (cell?.given) {
        square.classList.add("is-given");
      } else if (cell?.owner === oppSeat) {
        square.classList.add("is-opponent");
      } else if (cell?.owner === selfSeat) {
        square.classList.add("is-self");
      } else {
        square.classList.add("is-empty");
      }

      if (cell?.locked === true) {
        square.classList.add("is-locked");
      }

      if (frozen.has(index)) {
        square.classList.add("is-frozen");
      }

      fragment.appendChild(square);
    }

    opponentMiniGrid.replaceChildren(fragment);

    // The Ink Bomb rides on the slab as the supplied Mini splash: one transparent pour, centred and
    // sized to cover most of the grid. It is rebuilt with the grid every render tick, and its
    // animation is pinned to the server's own window through the `--mini-attack-ms` /
    // `--mini-attack-delay` properties set above, so it clears on the authoritative clock. The image
    // carries no digit, so the slab still only ever shows given / theirs / mine.
    if (attack && attack.kind === "ink_bomb") {
      const inkImg = document.createElement("img");
      inkImg.className = "mini-ink-img";
      inkImg.src = ARCADE_INK_MINI_SRC;
      inkImg.alt = "";
      inkImg.setAttribute("aria-hidden", "true");
      opponentMiniGrid.appendChild(inkImg);
    }
  }

  if (opponentMiniStatus) {
    const block = getSeatRecentBlock(oppSeat, now);
    let text = tr("mini.clean");
    let tone = "";

    if (block) {
      text = `${arcadeToolLabel(block.tool)} · ${tr("mini.blocked")}`;
      tone = "is-blocked";
    } else if (attack) {
      text = attack.kind === "ink_bomb"
        ? tr("mini.ink")
        : attack.kind === "freeze_lock"
          ? tr("mini.freeze")
          : attack.kind === "earthquake"
            ? tr("mini.quake")
            : arcadeToolLabel(attack.kind);
      tone = "is-hit";
    } else if (shielded) {
      text = tr("mini.shield");
      tone = "is-shield";
    }

    opponentMiniStatus.textContent = text;
    opponentMiniStatus.className = `opponent-mini-status${tone ? ` ${tone}` : ""}`;
  }
}

function renderArcadePanel(now = Date.now()) {
  const active = isArcadeActive();

  arcadePanel?.classList.toggle("hidden", !active);
  // The Discord layout shrinks the board when the rail is up, so the flag lives on the body the same
  // way the other shell states do. A class-based check beats `:has()` here — the Activity runs in a
  // host browser this client cannot pin to a version.
  document.body.dataset.arcadeActive = active ? "true" : "false";
  renderArcadeBoardFx(now);
  syncArcadeSounds(now);

  if (!active) {
    return;
  }

  const rules = getArcadeRules();
  const seat = getSelfArcadeSeat();
  const combo = Math.max(0, Number(seat.combo) || 0);
  const energy = Math.max(0, Number(seat.energy) || 0);
  const cooldownMs = getSelfArcadeCooldownRemainingMs(now);
  const attack = getSelfArcadeAttack(now);
  const shieldUp = Boolean(seat.shield);

  if (arcadeCombo) {
    arcadeCombo.textContent = `${combo}/${Number(rules.comboPerEnergy) || 3}`;
  }

  if (arcadeEnergy) {
    arcadeEnergy.textContent = `${energy}/${Number(rules.maxEnergy) || 2}`;
  }

  let statusText = tr("arcade.ready");
  let statusAlert = false;

  if (attack) {
    statusText = tr("arcade.incoming", {
      tool: arcadeToolLabel(attack.kind),
      time: getFreezeCountdownLabel(Number(attack.expiresAt) - now),
    });
    statusAlert = true;
  } else if (shieldUp) {
    statusText = tr("arcade.shieldUp");
  } else if (cooldownMs > 0) {
    statusText = tr("arcade.cooldown", { time: getFreezeCountdownLabel(cooldownMs) });
    statusAlert = true;
  }

  if (arcadeStatus) {
    arcadeStatus.textContent = statusText;
  }

  arcadePanel?.classList.toggle("arcade-status-alert", statusAlert);

  arcadeToolbar?.querySelectorAll("[data-arcade-tool]").forEach((button) => {
    const tool = button.dataset.arcadeTool;
    const isAttack = tool !== "shield";
    const disabled = energy < 1
      || (tool === "shield" && shieldUp)
      || (isAttack && cooldownMs > 0);
    button.disabled = disabled;
    button.setAttribute("aria-disabled", disabled ? "true" : "false");
    button.classList.toggle("is-cooling", isAttack && cooldownMs > 0);
    button.classList.toggle("is-armed", tool === "shield" && shieldUp);
  });
}

function nextArcadeRequestSeq() {
  arcadeRequestSeq += 1;
  return arcadeRequestSeq;
}

async function castArcadeTool(tool) {
  if (!isArcadeActive() || arcadeCastPending || !ARCADE_TOOLS.includes(tool)) {
    return;
  }

  arcadeCastPending = true;
  void unlockArcadeAudio();

  try {
    const response = await roomSocketRequest("room:arcade_cast", {
      roundId: state.activeRound.id,
      requestId: createRoomRequestId(),
      clientSeq: nextArcadeRequestSeq(),
      tool,
    }, { returnResponse: true });

    handleArcadeCastResult(tool, response);
  } catch (error) {
    setArcadeBanner(error?.message || tr("arcade.failed"), "alert");
    playArcadeSound("error");
  } finally {
    arcadeCastPending = false;
    renderArcadePanel();
  }
}

function handleArcadeCastResult(tool, response = {}) {
  if (response.duplicate) {
    return;
  }

  if (response.blocked && response.reason === "shield") {
    setArcadeBanner(tr("arcade.blockedByShield", { tool: arcadeToolLabel(tool) }), "alert");
    return;
  }

  if (response.blocked && response.reason === "immune") {
    setArcadeBanner(tr("arcade.targetImmune"), "alert");
    return;
  }

  setArcadeBanner(
    tool === "shield" ? tr("arcade.shieldActivated") : tr("arcade.launched", { tool: arcadeToolLabel(tool) }),
    "good",
  );
}

// One delegated listener for the rail of four buttons. `renderArcadePanel` already disables a button
// the state will refuse, so the click only has to forward the tool id.
function handleArcadeToolbarClick(event) {
  const button = event.target.closest("[data-arcade-tool]");

  if (!button || button.disabled) {
    return;
  }

  void castArcadeTool(button.dataset.arcadeTool);
}

function buildSessionFromRoundState(roundState) {
  if (!roundState || typeof roundState !== "object") {
    return null;
  }

  const difficulty = roundState.difficulty || state.difficulty;
  // The round carries its own board size; when it is absent the size is read back off the puzzle.
  const boardSize = resolveClientBoardSize(
    roundState.boardSize || boardSpecForPuzzleLength(String(roundState.puzzle || "").length)?.size,
  );
  const puzzleId = roundState.puzzleId || getPuzzleConfig(difficulty, boardSize)?.id;
  const puzzleIndex = Number.isInteger(roundState.puzzleIndex)
    ? roundState.puzzleIndex
    : (state.puzzleIndexes[difficulty] ?? 0);
  const sessionKey = roundState.sessionKey || getSessionKey(difficulty, puzzleId);
  const previousSession = state.sessions[sessionKey];
  const isSameRound = state.activeRound.id && state.activeRound.id === roundState.roundId;

  state.puzzleIndexes[difficulty] = puzzleIndex;
  const nextSession = createSession(difficulty, boardSize);
  nextSession.puzzleId = puzzleId;
  nextSession.cells = Array.isArray(roundState.cells)
    ? roundState.cells.map((cell) => normalizeCell({
      ...cell,
      duel: null,
      harmonyAt: null,
      harmonyDigit: null,
    }))
    : nextSession.cells;
  nextSession.timerStartedAt = isSameRound && previousSession?.timerStartedAt
    ? previousSession.timerStartedAt
    : Date.now();
  nextSession.elapsedSeconds = isSameRound && previousSession ? previousSession.elapsedSeconds : 0;
  nextSession.isPaused = false;
  nextSession.hasWon = roundState.status === "completed"
    || (isSameRound && previousSession ? previousSession.hasWon : false);
  return {
    sessionKey,
    session: nextSession,
  };
}

function applyAuthoritativeRoundState(roundState) {
  if (!roundState || typeof roundState !== "object") {
    resetActiveRoundState();
    return;
  }

  const built = buildSessionFromRoundState(roundState);

  if (!built) {
    resetActiveRoundState();
    return;
  }

  const previousRestartEventId = state.activeRound.restartEventId || "";
  const nextRestartEventId = typeof roundState.restartEventId === "string" ? roundState.restartEventId : "";

  if (nextRestartEventId && nextRestartEventId !== previousRestartEventId) {
    built.session.timerStartedAt = Date.now();
    built.session.elapsedSeconds = 0;
    built.session.isPaused = false;
    built.session.hasWon = false;
    state.shownCompletionEventId = "";
  }

  state.difficulty = roundState.difficulty || state.difficulty;
  state.boardSize = built.session.boardSize || state.boardSize;
  if (roundState.status === "active" && roundState.sessionKey) {
    state.gameStart.startedSessionKey = roundState.sessionKey;
  }
  state.sessions[built.sessionKey] = built.session;
  state.activeRound = {
    id: roundState.roundId || "",
    sessionKey: built.sessionKey,
    status: typeof roundState.status === "string" ? roundState.status : "",
    boardSize: built.session.boardSize || state.boardSize,
    revision: Number.isFinite(roundState.revision) ? Number(roundState.revision) : 0,
    protocolVersion: Number.isFinite(roundState.protocolVersion)
      ? Number(roundState.protocolVersion)
      : state.roomProtocolVersion,
    effects: Array.isArray(roundState.recentEffects)
      ? roundState.recentEffects.map((effect) => ({ ...effect }))
      : [],
    completedEventId: typeof roundState.completedEventId === "string" ? roundState.completedEventId : "",
    restartEventId: typeof roundState.restartEventId === "string" ? roundState.restartEventId : "",
    restartVotes: {
      A: roundState.restartVotes?.A === true,
      B: roundState.restartVotes?.B === true,
    },
    scores: {
      A: Number(roundState.scores?.A || 0),
      B: Number(roundState.scores?.B || 0),
    },
    matchSummary: normalizeMatchSummary(roundState.matchSummary),
    arcadeRules: roundState.arcadeRules && typeof roundState.arcadeRules === "object"
      ? { ...getDefaultArcadeRules(), ...roundState.arcadeRules }
      : getDefaultArcadeRules(),
    arcade: {
      A: normalizeArcadeSeat(roundState.arcade?.A),
      B: normalizeArcadeSeat(roundState.arcade?.B),
    },
    playerStates: roundState.playerStates
      ? {
        A: {
          freezeUntil: Number(roundState.playerStates.A?.freezeUntil || 0),
          freezeRemainingMs: Math.max(0, Number(roundState.playerStates.A?.freezeRemainingMs || 0)),
        },
        B: {
          freezeUntil: Number(roundState.playerStates.B?.freezeUntil || 0),
          freezeRemainingMs: Math.max(0, Number(roundState.playerStates.B?.freezeRemainingMs || 0)),
        },
      }
      : getDefaultActiveRoundPlayerStates(),
  };
  scheduleRoundEffectSweep();
}

function applySharedPayload(payload) {
  if (!payload || typeof payload !== "object") {
    return;
  }

  state.difficulty = payload.difficulty || state.difficulty;
  state.puzzleIndexes = normalizePuzzleIndexes(payload.puzzleIndexes || state.puzzleIndexes);
  state.sessions = payload.sessions || state.sessions;
  state.roomSeats = normalizeRoomSeats(payload.roomSeats || state.roomSeats);
  state.gameStart = normalizeGameStartState(payload.gameStart);
}

function syncSharedStateFromStorage() {
  if (hasAuthoritativeMultiplayerRound()) {
    return;
  }

  try {
    const raw = readPersistedState();

    if (!raw) {
      return;
    }

    const parsed = JSON.parse(raw);

    state.difficulty = parsed.difficulty || state.difficulty;
    state.puzzleIndexes = normalizePuzzleIndexes(parsed.puzzleIndexes || state.puzzleIndexes);
    state.sessions = parsed.sessions || state.sessions;
    state.roomSeats = normalizeRoomSeats(parsed.roomSeats || state.roomSeats);
    state.gameStart = normalizeGameStartState(parsed.gameStart);
  } catch (error) {
    console.warn("Failed to sync sudoku state from storage.", error);
  }
}

function loadState() {
  try {
    state.operator = readStoredOperator();
    const raw = readPersistedState();

    if (!raw) {
      return;
    }

    const parsed = JSON.parse(raw);

    applySharedPayload(parsed);
  } catch (error) {
    console.warn("Failed to load persisted sudoku state.", error);
  }
}

function cacheStateLocally() {
  writePersistedState(JSON.stringify(buildSharedPayload()));
  persistCurrentRoomContext();
}

function getVipThemeDefinition(theme) {
  if (Object.prototype.hasOwnProperty.call(vipThemeRegistryById, theme)) {
    return vipThemeRegistryById[theme];
  }

  const vvipTheme = getVvipTheme(theme);

  if (!vvipTheme) {
    return null;
  }

  return {
    id: vvipTheme.id,
    label: vvipTheme.label,
    bundle: "vvip-room",
    tier: "vvip",
    skinCssPath: VVIP_SKIN_CSS_PATH,
    decorPath: "",
  };
}

function ensureVipSkinLinkElement() {
  if (!isVipRoomView()) {
    return null;
  }

  if (!vipSkinLinkElement) {
    vipSkinLinkElement = document.createElement("link");
    vipSkinLinkElement.id = "vip-skin-package-stylesheet";
    vipSkinLinkElement.rel = "stylesheet";
    document.head.appendChild(vipSkinLinkElement);
  }

  return vipSkinLinkElement;
}

async function loadVipThemePackage(theme) {
  if (!isVipRoomView()) {
    return;
  }

  const definition = getVipThemeDefinition(theme);
  const skinLink = ensureVipSkinLinkElement();

  if (!definition) {
    if (skinLink) {
      skinLink.removeAttribute("href");
    }

    if (vipSkinRoot) {
      vipSkinRoot.innerHTML = "";
      vipSkinRoot.dataset.theme = "";
    }
    return;
  }

  if (skinLink && skinLink.getAttribute("href") !== definition.skinCssPath) {
    skinLink.setAttribute("href", definition.skinCssPath);
  }

  const requestToken = ++vipSkinLoadToken;

  if (!definition.decorPath || !vipSkinRoot) {
    return;
  }

  try {
    const response = await window.fetch(definition.decorPath, { cache: "no-cache" });

    if (!response.ok) {
      throw new Error(`Skin decor request failed: ${response.status}`);
    }

    const markup = await response.text();

    if (requestToken !== vipSkinLoadToken) {
      return;
    }

    vipSkinRoot.innerHTML = markup.trim();
    vipSkinRoot.dataset.theme = theme;
  } catch (error) {
    console.error(`Failed to load VIP skin package for ${theme}.`, error);

    if (requestToken !== vipSkinLoadToken) {
      return;
    }

    vipSkinRoot.innerHTML = "";
    vipSkinRoot.dataset.theme = theme;
  }
}

function applyVipTheme(theme) {
  if (!isVipRoomView()) {
    return;
  }

  const normalizedTheme = theme === "meadow"
    ? "forest"
    : theme === "punk"
      ? DEFAULT_VIP_THEME
      : theme;

  const safeTheme = (
    Object.prototype.hasOwnProperty.call(vipThemeLabels, normalizedTheme)
    || isVvipThemeId(normalizedTheme)
  )
    ? normalizedTheme
    : DEFAULT_VIP_THEME;

  state.vipTheme = safeTheme;
  document.body.dataset.vipTheme = safeTheme;

  const vvipController = getVvipController();

  if (isVvipThemeId(safeTheme)) {
    // VVIP visuals are painted by the VVIP controller; the shared loader only swaps the stylesheet.
    document.body.dataset.vvipTheme = safeTheme;
    vvipController?.applyTheme(safeTheme);
  } else {
    delete document.body.dataset.vvipTheme;
    vvipController?.clearTheme();
  }

  loadVipThemePackage(safeTheme);
}

function loadVipThemePreference() {
  if (!isVipRoomView()) {
    return;
  }

  applyVipTheme(readPreferredVipTheme() || DEFAULT_VIP_THEME);
}

/**
 * Growth snapshot for one VVIP room, shaped for the room lobby cards.
 * Reads the existing VVIP progress manager; it never writes progress.
 */
function getVvipGrowthSnapshot(themeId) {
  const vvipModule = getVvipModule();
  const controller = getVvipController();
  const maxStage = vvipModule && Number.isFinite(vvipModule.maxStage) ? vvipModule.maxStage : 3;
  const empty = {
    stage: 0,
    maxStage,
    completedCount: 0,
    nextThreshold: 0,
    percent: 0,
    complete: false,
  };

  if (!controller || !themeId || typeof controller.getThemeProgress !== "function") {
    return empty;
  }

  const entry = controller.getThemeProgress(themeId) || { stage: 0, completedCount: 0 };
  const stage = Math.max(0, Number(entry.stage) || 0);
  const completedCount = Math.max(0, Number(entry.completedCount) || 0);
  const complete = stage >= maxStage;

  if (complete) {
    return { stage, maxStage, completedCount, nextThreshold: completedCount, percent: 100, complete };
  }

  const thresholds = vvipModule && Array.isArray(vvipModule.stageThresholds) ? vvipModule.stageThresholds : [];
  const stageFloor = Number(thresholds[stage]) || 0;
  const nextThreshold = typeof vvipModule?.getNextStageThreshold === "function"
    ? vvipModule.getNextStageThreshold(completedCount)
    : stageFloor;
  const span = Math.max(1, nextThreshold - stageFloor);
  const percent = Math.max(0, Math.min(100, Math.round(((completedCount - stageFloor) / span) * 100)));

  return { stage, maxStage, completedCount, nextThreshold, percent, complete };
}

function buildVvipRoomCardMarkup(theme, vvipModule) {
  const snapshot = getVvipGrowthSnapshot(theme.id);
  const paths = vvipModule && typeof vvipModule.getBackgroundPaths === "function"
    ? vvipModule.getBackgroundPaths(theme.id)
    : null;
  const previewSrc = paths ? paths.desktop : "";
  const isActive = state.vipTheme === theme.id;
  const growthCopy = snapshot.complete
    ? `Stage ${snapshot.stage} / ${snapshot.maxStage} · 已满级`
    : `Stage ${snapshot.stage} / ${snapshot.maxStage} · ${snapshot.completedCount}/${snapshot.nextThreshold}`;

  return `
    <article class="vvip-room-card${isActive ? " active" : ""}" data-room-theme="${theme.id}" data-room-stage="${snapshot.stage}">
      <div class="vvip-room-card__preview">
        ${previewSrc ? `<img src="${previewSrc}" alt="" loading="lazy" decoding="async" />` : ""}
        <span class="vvip-theme-badge vvip-room-card__badge">免费体验中</span>
      </div>
      <div class="vvip-room-card__body">
        <h3 class="vvip-room-card__title">
          <span class="vvip-room-card__zh">${theme.labelZh || theme.label}</span>
          <span class="vvip-room-card__en">${theme.label}</span>
        </h3>
        <p class="vvip-room-card__note">${theme.previewNote || ""}</p>
        <div class="vvip-room-card__growth" data-room-growth>
          <div class="vvip-room-card__growth-head">
            <span>Growth / 成长</span>
            <span>${growthCopy}</span>
          </div>
          <div class="vvip-room-card__bar"><span style="width: ${snapshot.percent}%"></span></div>
        </div>
        <button
          type="button"
          class="chip-button vvip-room-card__enter"
          data-room-enter="${theme.id}"
          aria-pressed="${isActive ? "true" : "false"}"
        >${isActive ? "当前房间 / In use" : "选择并进入 / Enter"}</button>
      </div>
    </article>
  `;
}

function renderVvipRoomCards() {
  if (!vvipRoomGrid) {
    return;
  }

  const vvipModule = getVvipModule();
  const vvipThemes = getVvipThemeList();
  const markup = vvipThemes.map((theme) => buildVvipRoomCardMarkup(theme, vvipModule)).join("");

  if (vvipRoomGrid.dataset.roomsMarkup !== markup) {
    vvipRoomGrid.innerHTML = markup;
    vvipRoomGrid.dataset.roomsMarkup = markup;
  }
}

function renderThemeControls() {
  if (!themeControls) {
    return;
  }

  const freeThemeMarkup = VIP_THEME_REGISTRY.map(
    (theme) => `<button type="button" class="chip-button theme-button" data-theme="${theme.id}">${theme.label}</button>`,
  ).join("");
  const controller = getVvipController();
  const effectsEnabled = controller ? controller.getEffectsEnabled() : true;

  const markup = `
    <div class="vvip-theme-group" data-theme-group="vip">
      <span class="vvip-theme-group__label">VIP Themes · 免费主题</span>
      <div class="vvip-theme-group__row">${freeThemeMarkup}</div>
    </div>
    <div class="vvip-theme-group" data-theme-group="vvip-effects">
      <button type="button" class="chip-button secondary-chip-button vvip-effects-toggle" data-vvip-effects="${effectsEnabled ? "on" : "off"}" aria-pressed="${effectsEnabled ? "true" : "false"}">Ambient effects: ${effectsEnabled ? "On" : "Off"}</button>
      <p class="vvip-theme-group__meta" data-vvip-notice>Free to preview during this test period — no payment is involved. Growth progress is stored in this browser only. Clearing site data or switching devices resets it.</p>
    </div>
  `.trim();

  if (themeControls.dataset.registryMarkup !== markup) {
    themeControls.innerHTML = markup;
    themeControls.dataset.registryMarkup = markup;
  }

  themeControls.querySelectorAll("[data-theme]").forEach((button) => {
    button.classList.toggle("active", button.dataset.theme === state.vipTheme);
  });
}

function getOperatorFromRoomSeats(now = Date.now()) {
  const currentIdentityKey = getCurrentRoomIdentityKey();

  if (isSeatActive(state.roomSeats.A, now) && state.roomSeats.A.identityKey === currentIdentityKey) {
    return "A";
  }

  if (isSeatActive(state.roomSeats.B, now) && state.roomSeats.B.identityKey === currentIdentityKey) {
    return "B";
  }

  return null;
}

function getOperatorLabel() {
  if (isSinglePlayerMode()) {
    return "Solo";
  }

  if (state.operator === "A") {
    return "Player A";
  }

  if (state.operator === "B") {
    return "Player B";
  }

  return state.roomRoster.length >= 2 ? "Spectator" : "Waiting...";
}

function hasPlayableSeat() {
  if (isSinglePlayerMode()) {
    return true;
  }

  return state.operator === "A" || state.operator === "B";
}

function updateRoomAssignment() {
  if (isSinglePlayerMode()) {
    const assignmentChanged = state.operator !== "A";
    state.roomRoster = [];
    state.roomSeats = normalizeRoomSeats();
    state.operator = "A";
    writeStoredOperator("A");

    if (!appBootstrapped) {
      return;
    }

    if (assignmentChanged) {
      state.selectedIndex = null;
      state.activeDigit = null;
    }

    syncPageLinksWithRoom();
    syncCurrentUrlWithRoom();
    updateGameStateAfterBoardChange();
    renderControls();
    renderKeypad();
    renderBoard();
    return;
  }

  const now = Date.now();
  state.roomRoster = buildRoomRosterFromSeats(state.roomSeats, now);
  const nextOperator = getOperatorFromRoomSeats(now);
  const assignmentChanged = nextOperator !== state.operator;

  state.operator = nextOperator;
  writeStoredOperator(nextOperator);

  if (!appBootstrapped) {
    return;
  }

  if (assignmentChanged) {
    state.selectedIndex = null;
    state.activeDigit = null;
  }

  syncPageLinksWithRoom();
  syncCurrentUrlWithRoom();
  updateGameStateAfterBoardChange();
  renderControls();
  renderKeypad();
  renderBoard();
}

function getCurrentPageLabel() {
  return document.body.dataset.pageLabel || "Lobby";
}

function getConfiguredRoomServerUrl() {
  const rawValue = typeof RUNTIME_CONFIG.roomServerUrl === "string"
    ? RUNTIME_CONFIG.roomServerUrl.trim()
    : "";

  if (!rawValue) {
    return "";
  }

  try {
    const normalizedUrl = new URL(rawValue, window.location.href);

    if (normalizedUrl.protocol !== "http:" && normalizedUrl.protocol !== "https:") {
      return "";
    }

    return normalizedUrl.origin;
  } catch (error) {
    return "";
  }
}

function getRoomServerUrl() {
  return getConfiguredRoomServerUrl() || window.location.origin;
}

function getInviteBaseHost() {
  return window.location.host;
}

function getInviteBaseProtocol() {
  return window.location.protocol.replace(/:$/, "") || "https";
}

async function getBaseRoomRequestPayload() {
  const basePayload = {
    clientId: roomClientId,
    joinedAt: roomJoinedAt,
    page: getCurrentPageLabel(),
    displayName: getCurrentPlayerDisplayName(),
  };

  if (state.runtime.kind !== "discord") {
    return basePayload;
  }

  const auth = await ensureDiscordAuthenticated();
  return {
    ...basePayload,
    runtimeKind: "discord",
    authToken: auth.sessionToken,
    activityKey: getDiscordActivityKey(),
    channelId: state.runtime.channelId,
    instanceId: state.runtime.instanceId,
  };
}

function getSocketIoFactory() {
  return typeof window.io === "function" ? window.io : null;
}

function getRealtimeRoomUnavailableMessage() {
  if (isSinglePlayerMode()) {
    return "";
  }

  if (!getSocketIoFactory()) {
    return "The room client failed to load. Make sure ./vendor/socket.io.min.js is deployed with the site.";
  }

  if (
    (window.location.hostname.endsWith("netlify.app") || window.location.hostname.endsWith("vercel.app"))
    && !getConfiguredRoomServerUrl()
  ) {
    return "This static deployment needs roomServerUrl in ./config.js set to your Railway site or custom domain.";
  }

  if (getSocketIoFactory()) {
    return "";
  }

  return "This web deployment does not have the live room service available. Local play works, but create/join room needs server.js + Socket.IO running on a Node host.";
}

/**
 * Builds the safe half of a socket failure message.
 *
 * Engine.IO names the transport that gave up ("websocket error", "polling error", …) and the
 * request that produced it; that is the only difference between "the Activity proxy carries neither
 * transport" and "the room server is down". Nothing here is a credential: the server URL, the
 * transport names and the engine's own type strings are already public to the page.
 */
function describeSocketTransportError(error) {
  const details = [];
  const description = error && error.description;

  if (typeof description === "string" && description) {
    details.push(description);
  } else if (description && typeof description === "object") {
    if (description.type) {
      details.push(String(description.type));
    }

    if (description.description) {
      details.push(String(description.description));
    }
  }

  const transport = roomSocket && roomSocket.io && roomSocket.io.engine
    ? roomSocket.io.engine.transport && roomSocket.io.engine.transport.name
    : "";

  if (transport) {
    details.push(`transport=${transport}`);
  }

  return details.length ? ` (${details.join("; ")})` : "";
}

async function ensureRoomSocket() {
  if (roomSocket?.connected) {
    return roomSocket;
  }

  if (roomSocketReadyPromise) {
    return roomSocketReadyPromise;
  }

  roomSocketReadyPromise = new Promise((resolve, reject) => {
    const ioFactory = getSocketIoFactory();

    if (!ioFactory) {
      roomSocketReadyPromise = null;
      reject(new Error(getRealtimeRoomUnavailableMessage() || "Socket.IO client is unavailable."));
      return;
    }

      if (!roomSocket) {
        roomSocket = ioFactory(getRoomServerUrl(), {
          path: "/api/socket-io.js",
          // Polling first, which is Socket.IO's own default order and the only one that actually
          // falls back. The Discord Activity host reaches this server through its own proxy, and the
          // HTTP requests that proxy forwards are what the long-polling transport is made of, so the
          // session comes up over HTTP and then upgrades to a websocket where the proxy allows it. A
          // websocket-first list does not degrade: engine.io only tries the next transport on
          // `tryAllTransports`, so it failed the whole connect instead of falling back.
          transports: ["polling", "websocket"],
          autoConnect: false,
        });

      roomSocket.on("room:snapshot", (snapshot) => {
        applyRoomSnapshot(snapshot, { force: true });
      });

      roomSocket.on("room:destroyed", ({ roomId }) => {
        if (roomId && roomId === state.roomId) {
          state.lastRoomError = "Room closed because all players left.";
          disconnectRoomEventStream();
          resetRoomStateForModeSelection();
        }
      });

      roomSocket.on("disconnect", () => {
        roomSocketReadyPromise = null;
        if (isRoomMultiplayerMode() && state.roomId) {
          updateSyncStatus("Reconnecting...");
          roomReconnectPending = true;
        }
      });

      roomSocket.on("connect", () => {
        if (roomReconnectPending && isRoomMultiplayerMode() && state.roomId) {
          roomReconnectPending = false;
          void roomSocketRequest("room:resume", {
            roomId: state.roomId,
            password: state.roomPassword,
          }).catch(() => {
            updateSyncStatus("Offline");
          });
        }
      });
    }

    const handleConnect = () => {
      cleanup();
      resolve(roomSocket);
    };

    const handleError = (error) => {
      cleanup();
      roomSocketReadyPromise = null;
        roomFlowStage = "room:socket:error";
        const errorMessage = error instanceof Error ? error.message : "Socket connection failed.";
        reject(new Error(`Failed to reach the room server at ${getRoomServerUrl()}. ${errorMessage}${describeSocketTransportError(error)}`));
    };

    const cleanup = () => {
      roomSocket.off("connect", handleConnect);
      roomSocket.off("connect_error", handleError);
    };

    roomSocket.on("connect", handleConnect);
    roomSocket.on("connect_error", handleError);

    if (!roomSocket.connected) {
      roomSocket.connect();
    }
  });

  return roomSocketReadyPromise;
}

async function roomSocketRequest(eventName, payload = {}, options = {}) {
  // Stage markers: the authorization page, the socket handshake and the server's answer all used to
  // collapse into one rejected promise, so the diagnostics panel could not say which one stopped.
  roomFlowStage = "room:payload";
  const identityPayload = await getBaseRoomRequestPayload();
  roomFlowStage = "room:socket";
  const socket = await ensureRoomSocket();
  roomFlowStage = `room:${eventName}:sent`;

  return new Promise((resolve, reject) => {
    const timeoutId = window.setTimeout(() => {
      roomFlowStage = `room:${eventName}:timeout`;
      reject(new Error(`Room request timed out (${eventName}).`));
    }, 10000);

    socket.emit(eventName, {
      ...identityPayload,
      ...payload,
      host: getInviteBaseHost(),
      forwardedProto: getInviteBaseProtocol(),
    }, (response = {}) => {
      window.clearTimeout(timeoutId);

      if (response.snapshot) {
        applyRoomSnapshot(response.snapshot, { force: true });
      }

      if (!response.ok) {
        roomFlowStage = `room:${eventName}:rejected`;
        if (response.error && /refresh/i.test(response.error)) {
          state.lastRoomError = response.error;
          state.feedback = response.error;
          updateFeedback(state.feedback);
          renderRoomHub();
        }

        reject(new Error(response.error || "Room request failed."));
        return;
      }

      roomFlowStage = `room:${eventName}:confirmed`;
      // Most callers only want the fresh snapshot. Arcade needs the whole answer — the `blocked` /
      // `reason` readout is not part of the snapshot — so it asks for the raw response instead.
      resolve(options.returnResponse ? response : (response.snapshot || response));
    });
  });
}

function disconnectRoomEventStream() {
  roomReconnectPending = false;
}

function stopRoomHeartbeat() {
  if (roomHeartbeatId) {
    window.clearInterval(roomHeartbeatId);
    roomHeartbeatId = null;
  }
}

function applyRoomSnapshot(snapshot, options = {}) {
  if (!snapshot) {
    return;
  }

  const previousPlayerCount = state.roomRoster.length;
  const previousStartedSessionKey = state.gameStart.startedSessionKey;
  const nextRevision = Number.isFinite(snapshot.revision) ? Number(snapshot.revision) : 0;

  if (!options.force && nextRevision < sharedRevision) {
    return;
  }

  sharedRevision = nextRevision;
  state.roomProtocolVersion = Number.isFinite(snapshot.protocolVersion) ? Number(snapshot.protocolVersion) : 0;

  if (state.roomProtocolVersion > ROOM_PROTOCOL_VERSION) {
    state.lastRoomError = "This room needs a newer client version. Refresh to continue.";
    updateFeedback(state.lastRoomError);
  }

  if (snapshot.room) {
    state.roomId = snapshot.room.roomId || state.roomId;
    state.roomCode = snapshot.room.roomCode || state.roomCode;
    state.roomName = snapshot.room.roomName || "";
    state.roomType = snapshot.room.kind || "";
    state.roomSource = snapshot.room.source || "";
    state.roomInviteUrl = snapshot.room.inviteUrl || "";
    // The server names which seat its synthetic AI took through `room.botSeat`. Adopting it here is
    // what lets the result card and the mirror label that seat as Kali AI without sniffing a name.
    state.roomBotSeat = snapshot.room.botSeat === "A" || snapshot.room.botSeat === "B"
      ? snapshot.room.botSeat
      : null;
    // The server sends the AI-fill countdown as a remaining duration, which the client turns into a
    // local deadline so the ticking text stays correct even with a skewed browser clock.
    const aiFillRemainingMs = Number(snapshot.room.matchAiFillRemainingMs) || 0;
    state.roomMatchAiFillAt = aiFillRemainingMs > 0 ? Date.now() + aiFillRemainingMs : 0;
    // The room owns the board geometry. Adopting it here keeps the local board on the same size as
    // everyone else's before the round starts, so a 4×4 or 6×6 room never renders a 9×9 grid while
    // the ready-check is still queued. The stored session for the old size is rebuilt on the next
    // `ensureSession()` because its cell count no longer matches.
    state.boardSize = resolveClientBoardSize(snapshot.room.boardSize);
    if (snapshot.room.matchMode === "coop" || snapshot.room.matchMode === "versus") {
      state.gameMode = snapshot.room.matchMode;
      writeStoredGameMode(state.gameMode);

      if (isVersusMode()) {
        state.entryMode = "value";
      }
    }
  }

  isApplyingRemoteState = true;

  const hasAuthoritativeRoundSnapshot = Boolean(
    isAuthoritativeProtocolVersion(snapshot.protocolVersion)
    && snapshot.roundState,
  );

  if (snapshot.sharedState && !hasAuthoritativeRoundSnapshot) {
    applySharedPayload({
      ...snapshot.sharedState,
      roomSeats: snapshot.seats || snapshot.sharedState.roomSeats,
      gameStart: snapshot.lobby || snapshot.sharedState.gameStart,
    });
  } else {
    state.roomSeats = normalizeRoomSeats(snapshot.seats || state.roomSeats);
    state.gameStart = normalizeGameStartState(snapshot.lobby || state.gameStart);
  }

  if (hasAuthoritativeRoundSnapshot) {
    applyAuthoritativeRoundState(snapshot.roundState);
  } else if (!snapshot.roundState) {
    resetActiveRoundState();
  }

  state.roomSeats = normalizeRoomSeats(snapshot.seats || state.roomSeats);
  state.roomRoster = buildRoomRosterFromSeats(state.roomSeats);
  cacheStateLocally();
  isApplyingRemoteState = false;
  if (!hasAuthoritativeRoundSnapshot) {
    syncStartedRoundFromSnapshot(previousStartedSessionKey);
  }
  if (!hasAuthoritativeMultiplayerRound()) {
    syncHarmonyEffects();
  }
  updateRoomAssignment();
  updateSyncStatus(
    snapshot.playerCount >= 2
      ? (isCurrentRoundStarted() ? "Live" : getReadyCountForCurrentSelection() === 2 ? "Ready" : "Waiting...")
      : "Waiting...",
  );

  if (
    previousPlayerCount < 2
    && state.roomRoster.length >= 2
    && hasPlayableSeat()
    && !isCurrentRoundStarted()
  ) {
    state.feedback = "Both players joined. Choose the same difficulty and puzzle, then press Start Game.";
    updateFeedback(state.feedback, "success");
  }

  renderRoomHub();
  syncRoomMatchAiFillTicker();
}

function connectRoomEventStream() {
  if (!isRoomMultiplayerMode()) {
    return;
  }

  void ensureRoomSocket().catch(() => {
    updateSyncStatus("Offline");
  });
}

async function heartbeatRoom() {
  if (!state.roomId || !isRoomMultiplayerMode()) {
    return;
  }

  try {
    await roomSocketRequest("room:ping", {
      clientId: roomClientId,
      joinedAt: roomJoinedAt,
      page: getCurrentPageLabel(),
    });
  } catch (error) {
    console.warn("Room heartbeat failed.", error);
    updateSyncStatus("Offline");
  }
}

function startRoomHeartbeat() {
  if (!isRoomMultiplayerMode()) {
    return;
  }

  stopRoomHeartbeat();
  void heartbeatRoom();
  roomHeartbeatId = window.setInterval(() => {
    if (document.visibilityState === "hidden") {
      return;
    }

    void heartbeatRoom();
  }, ROOM_SEAT_HEARTBEAT_MS);
}

async function refreshRoomSnapshot() {
  if (!state.roomId || !isRoomMultiplayerMode()) {
    return;
  }

  await heartbeatRoom();
}

async function updateRoomReadySelection(selection) {
  if (!state.roomId || !isRoomMultiplayerMode()) {
    throw new Error("Join a multiplayer room before changing ready state.");
  }

  const snapshot = await roomSocketRequest("room:set_ready", {
    selection: selection || null,
  });

  applyRoomSnapshot(snapshot, { force: true });
  return snapshot;
}

async function requestRoomRoundStart(selection) {
  if (!state.roomId || !isRoomMultiplayerMode()) {
    throw new Error("Join a multiplayer room before starting the round.");
  }

  const snapshot = await roomSocketRequest("room:start_round", {
    selection,
  });

  applyRoomSnapshot(snapshot, { force: true });
  return snapshot;
}

async function persistSharedState() {
  if (hasAuthoritativeMultiplayerRound()) {
    return;
  }

  if (!isRoomMultiplayerMode() || !state.roomId) {
    return;
  }

  const payload = buildSharedPayload();
  const baseRevision = sharedRevision;

  sharedStateSyncPromise = sharedStateSyncPromise
    .catch(() => undefined)
    .then(async () => {
      try {
        const snapshot = await roomSocketRequest("room:state_sync", {
          clientId: roomClientId,
          joinedAt: roomJoinedAt,
          page: getCurrentPageLabel(),
          baseRevision,
          sharedState: payload,
        });

        applyRoomSnapshot(snapshot, { force: true });
      } catch (error) {
        console.error("Failed to persist shared sudoku state.", error);
        updateSyncStatus("Offline");
      }
    });
}

function saveState() {
  cacheStateLocally();

  if (isRoomMultiplayerMode() && !isApplyingRemoteState && !hasAuthoritativeMultiplayerRound()) {
    void persistSharedState();
  }
}

async function submitAuthoritativeCellChange(index, options = {}) {
  if (!isAuthoritativeMultiplayerRoundActive() || !state.roomId) {
    throw new Error("No active authoritative round.");
  }

  const action = String(options.action || "set").trim().toLowerCase();
  const session = getCurrentSession();
  const observedCell = session?.cells?.[index];
  const snapshot = await roomSocketRequest("room:cell_submit", {
    roundId: state.activeRound.id,
    baseRoundRevision: state.activeRound.revision,
    requestId: createRoomRequestId(),
    clientSeq: ++roomCellRequestSeq,
    cellIndex: index,
    action,
    digit: action === "clear" ? "" : options.digit,
    observedCellVersion: Number.isInteger(observedCell?.version) ? observedCell.version : 0,
    observedCellLocked: observedCell?.locked === true,
  });

  applyRoomSnapshot(snapshot, { force: true });
  return snapshot;
}

function ensureSession(difficulty) {
  const config = getPuzzleConfig(difficulty);
  const sessionKey = getSessionKey(difficulty, config.id);
  const fallback = createSession(difficulty);

  if (!state.sessions[sessionKey]) {
    state.sessions[sessionKey] = fallback;
    return state.sessions[sessionKey];
  }

  const session = state.sessions[sessionKey];

  // A session's puzzle id fixes its board size, so the freshly-built fallback's cell count is the
  // authority a stored session is checked against — not a hard-coded 81 any more.
  if (!Array.isArray(session.cells) || session.cells.length !== fallback.cells.length) {
    state.sessions[sessionKey] = fallback;
    return state.sessions[sessionKey];
  }

  session.cells = session.cells.map(normalizeCell);
  session.puzzleId = session.puzzleId || fallback.puzzleId;
  session.boardSize = resolveClientBoardSize(session.boardSize || fallback.boardSize);
  session.runId = typeof session.runId === "string" && session.runId ? session.runId : fallback.runId;
  session.difficulty = difficulty;
  session.hasWon = Boolean(session.hasWon);
  session.isPaused = Boolean(session.isPaused);
  session.elapsedSeconds = Number.isFinite(session.elapsedSeconds) && session.elapsedSeconds >= 0
    ? Math.floor(session.elapsedSeconds)
    : 0;
  session.timerStartedAt = Number.isFinite(session.timerStartedAt) ? session.timerStartedAt : null;
  session.rankedEntryId = typeof session.rankedEntryId === "string" ? session.rankedEntryId : "";
  session.rankedRank = Number.isInteger(session.rankedRank) && session.rankedRank > 0 ? session.rankedRank : null;
  session.rankedSubmissionError = typeof session.rankedSubmissionError === "string" ? session.rankedSubmissionError : "";

  if (session.hasWon) {
    finalizeSessionTimer(session);
  }

  return session;
}

function getCurrentSelection() {
  const difficulty = state.difficulty;
  const boardSize = resolveClientBoardSize(state.boardSize);
  const puzzleIndex = state.puzzleIndexes[difficulty] ?? 0;
  const config = getPuzzleConfig(difficulty, boardSize);

  return {
    difficulty,
    boardSize,
    puzzleIndex,
    puzzleId: config.id,
    sessionKey: getSessionKey(difficulty, config.id),
  };
}

// A puzzle id is prefixed with its board size (e.g. `b4-easy-001`), so the size — and thus which bank
// to search — is recovered by walking the supported sizes until one owns the id.
function findSelectionForPuzzleId(difficulty, puzzleId) {
  const sizes = BOARD_SPEC?.SUPPORTED_SIZES || [9];

  for (const candidate of sizes) {
    const index = getDailyPuzzleConfigs(difficulty, candidate).findIndex((item) => item?.id === puzzleId);

    if (index >= 0) {
      return { boardSize: resolveClientBoardSize(candidate), puzzleIndex: index };
    }
  }

  return null;
}

function getSelectionFromSessionKey(sessionKey) {
  const normalizedKey = String(sessionKey || "").trim();
  const separatorIndex = normalizedKey.indexOf(":");

  if (separatorIndex <= 0) {
    return null;
  }

  const difficulty = normalizedKey.slice(0, separatorIndex);
  const puzzleId = normalizedKey.slice(separatorIndex + 1);

  if (!Object.prototype.hasOwnProperty.call(difficultyLabels, difficulty) || !puzzleId) {
    return null;
  }

  const located = findSelectionForPuzzleId(difficulty, puzzleId);

  if (!located) {
    return null;
  }

  return {
    difficulty,
    boardSize: located.boardSize,
    puzzleId,
    puzzleIndex: located.puzzleIndex,
    sessionKey: getSessionKey(difficulty, puzzleId),
  };
}

function resetCurrentSelectionSession() {
  const selection = getCurrentSelection();
  state.sessions[selection.sessionKey] = createSession(selection.difficulty);
}

function startSinglePlayerRound(selection = getCurrentSelection(), options = {}) {
  const nextSelection = selection || getCurrentSelection();
  const nextMessage = typeof options.feedback === "string" && options.feedback
    ? options.feedback
    : isRankedSoloMode()
      ? `Ranked run started on ${difficultyLabels[nextSelection.difficulty]} puzzle ${nextSelection.puzzleIndex + 1}.`
      : `Solo round started on ${difficultyLabels[nextSelection.difficulty]} puzzle ${nextSelection.puzzleIndex + 1}.`;

  state.selectedIndex = null;
  state.activeDigit = null;
  state.sessions[nextSelection.sessionKey] = createSession(nextSelection.difficulty);
  state.sessions[nextSelection.sessionKey].timerStartedAt = Date.now();
  state.gameStart.readyBy.A = nextSelection;
  state.gameStart.readyBy.B = null;
  state.gameStart.startedSessionKey = nextSelection.sessionKey;
  state.feedback = nextMessage;
  updateFeedback(state.feedback);
  saveState();

  if (isRankedSoloMode()) {
    void refreshRankedLeaderboard({ force: true });
  }

  updateGameStateAfterBoardChange();
  renderControls();
  renderKeypad();
  renderBoard();
}

function getVersusClaimableTotal(session = getCurrentSession()) {
  return session.cells.filter((cell) => !cell.given).length;
}

function getVersusClaimedCount(session = getCurrentSession()) {
  return session.cells.filter((cell) => isFilledClaimCell(cell)).length;
}

function getVersusScores(session = getCurrentSession()) {
  return session.cells.reduce((scores, cell) => {
    if (!isFilledClaimCell(cell)) {
      return scores;
    }

    const delta = cell.claimCorrect === false ? -1 : 1;
    scores[cell.owner] += delta;
    return scores;
  }, { A: 0, B: 0 });
}

function getVersusWinner(scores = getVersusScores()) {
  if (scores.A === scores.B) {
    return "tie";
  }

  return scores.A > scores.B ? "A" : "B";
}

function getVersusScoreSummary(session = getCurrentSession()) {
  const scores = getVersusScores(session);
  const claimedCount = getVersusClaimedCount(session);
  const totalClaimable = getVersusClaimableTotal(session);
  const remainingCells = Math.max(0, totalClaimable - claimedCount);

  return {
    scores,
    claimedCount,
    totalClaimable,
    remainingCells,
    winner: getVersusWinner(scores),
  };
}

function getVersusFinishMessage(session = getCurrentSession()) {
  const summary = getVersusScoreSummary(session);

  if (summary.winner === "tie") {
    return `Versus finished in a tie. A ${summary.scores.A} : B ${summary.scores.B}.`;
  }

  return `Player ${summary.winner} wins. A ${summary.scores.A} : B ${summary.scores.B}.`;
}

function hasBothPlayersJoined() {
  if (isSinglePlayerMode()) {
    return true;
  }

  return state.roomRoster.length >= 2;
}

function isReadyForSelection(operator, selection) {
  const normalizedSelection = normalizeReadySelection(selection);
  const readySelection = state.gameStart.readyBy[operator];

  return Boolean(
    normalizedSelection
      && readySelection
      && readySelection.sessionKey === normalizedSelection.sessionKey
      && readySelection.puzzleIndex === normalizedSelection.puzzleIndex
      && readySelection.difficulty === normalizedSelection.difficulty,
  );
}

function getReadyCountForSelection(selection) {
  const normalizedSelection = normalizeReadySelection(selection);

  if (!normalizedSelection) {
    return 0;
  }

  return ["A", "B"].filter((operator) => isReadyForSelection(operator, normalizedSelection)).length;
}

function hasBothPlayersReady() {
  if (isSinglePlayerMode()) {
    return true;
  }

  return hasBothPlayersJoined() && getReadyCountForCurrentSelection() === 2;
}

function isReadyForCurrentSelection(operator) {
  return isReadyForSelection(operator, getCurrentSelection());
}

function getReadyCountForCurrentSelection() {
  return getReadyCountForSelection(getCurrentSelection());
}

function isCompletedAuthoritativeMultiplayerRound() {
  return Boolean(
    isRoomMultiplayerMode()
    && isAuthoritativeProtocolVersion(state.activeRound.protocolVersion)
    && state.activeRound.id
    && state.activeRound.sessionKey
    && state.activeRound.status === "completed",
  );
}

function getCompletedRoundReadySelection(operator = state.operator) {
  if (!isCompletedAuthoritativeMultiplayerRound()) {
    return null;
  }

  const queuedSelection = operator
    ? normalizeReadySelection(state.gameStart.readyBy[operator])
    : null;

  if (queuedSelection && queuedSelection.sessionKey !== state.activeRound.sessionKey) {
    return queuedSelection;
  }

  const difficulty = state.difficulty;
  const puzzles = getDailyPuzzleConfigs(difficulty);

  if (!puzzles.length) {
    return null;
  }

  const currentIndex = state.puzzleIndexes[difficulty] ?? 0;
  const nextIndex = (currentIndex + 1) % puzzles.length;
  const config = puzzles[nextIndex];

  if (!config?.id) {
    return null;
  }

  return {
    difficulty,
    puzzleIndex: nextIndex,
    puzzleId: config.id,
    sessionKey: getSessionKey(difficulty, config.id),
  };
}

function getMultiplayerReadySelection(operator = state.operator) {
  return getCompletedRoundReadySelection(operator) || getCurrentSelection();
}

function isCurrentRoundStarted(session = getCurrentSession()) {
  return state.gameStart.startedSessionKey === getSessionKey(session.difficulty, session.puzzleId);
}

function canConfigureCurrentRound(session = getCurrentSession()) {
  return !isCurrentRoundStarted(session) || session.hasWon;
}

function canSwitchPuzzle(session = getCurrentSession()) {
  return !isCurrentRoundStarted(session) || session.hasWon || session.isPaused;
}

function resetCurrentRoundGate() {
  state.gameStart = normalizeGameStartState();
}

function getCurrentRoundStatus(session = getCurrentSession()) {
  if (session.hasWon) {
    return "Completed";
  }

  if (isResumableSession(session)) {
    return "Paused";
  }

  if (isCurrentRoundStarted(session)) {
    if (isVersusMode() && isSelfFrozen()) {
      return `Frozen ${getFreezeCountdownLabel(getSelfFreezeRemainingMs())}`;
    }

    return "Live";
  }

  if (isRankedSoloMode()) {
    return hasRankedPlayerName() ? "Leaderboard Ready" : "Name Needed";
  }

  if (isSinglePlayerMode()) {
    return "Ready";
  }

  if (isVersusMode()) {
    if (!hasBothPlayersJoined()) {
      return "Waiting for 2 Players";
    }

    const readyCount = getReadyCountForCurrentSelection();
    return readyCount === 2 ? "Face Off" : `${readyCount}/2 Ready`;
  }

  if (!hasBothPlayersJoined()) {
    return "Waiting for 2 Players";
  }

  const readyCount = getReadyCountForCurrentSelection();

  if (readyCount === 0) {
    return "Ready Check";
  }

  return `${readyCount}/2 Ready`;
}

function getPreStartFeedbackMessage() {
  if (isRankedSoloMode()) {
    return hasRankedPlayerName()
      ? "Choose a difficulty and puzzle, then press Start Game to post your best clear time onto this puzzle leaderboard."
      : "Enter your player name first, then press Start Game to begin your ranked run.";
  }

  if (isSinglePlayerMode()) {
    return "Choose a difficulty and puzzle, then press Start Game to begin your solo run.";
  }

  if (!hasPlayableSeat()) {
    if (!state.roomId) {
      return isVersusMode()
        ? "Choose or create a versus room first."
        : "Choose or create a co-op room first.";
    }

    return state.roomRoster.length >= 2
      ? "Room already has two players. You are watching as a spectator."
      : "Waiting for both players to join this room.";
  }

  if (!hasBothPlayersJoined()) {
    return isVersusMode()
      ? "Choose a difficulty and puzzle, then wait for both Player A and Player B to join the match."
      : "Choose a difficulty and puzzle, then wait for both Player A and Player B to join.";
  }

  if (isVersusMode()) {
    return hasBothPlayersReady()
      ? "Both players are ready. The server is starting the versus round now."
      : "Both players must lock the same puzzle. Each claimed cell is final: correct answers score, wrong answers lose points.";
  }

  const readyCount = getReadyCountForCurrentSelection();

  if (readyCount === 0) {
    return "Both players must confirm the same puzzle. Press Ready after agreeing on the current difficulty and puzzle.";
  }

  if (readyCount === 1) {
    return "One player is ready. The other player needs to confirm the same difficulty and puzzle, then press Ready.";
  }

  return "Both players are ready. Starting the round...";
}

function getRoomPlayerStatusMessage() {
  if (isSinglePlayerMode()) {
    return "Solo";
  }

  const playerCount = Math.min(state.roomRoster.length, 2);

  if (!state.roomId) {
    return "0/2";
  }

  if (playerCount >= 2) {
    return hasPlayableSeat() ? "2/2" : "Full";
  }

  return `${playerCount}/2`;
}

function hasSessionProgress(session = getCurrentSession()) {
  return Boolean(
    session?.cells?.some((cell) =>
      !cell.given && (
        cell.value
        || hasCellDuel(cell)
        || Object.keys(cell.notes || {}).length > 0
      )),
  );
}

function isResumableSession(session = getCurrentSession()) {
  return Boolean(session?.isPaused && hasSessionProgress(session));
}

function getElapsedSeconds(session, now = Date.now()) {
  const baseElapsed = Number.isFinite(session.elapsedSeconds) ? session.elapsedSeconds : 0;

  if (!session.timerStartedAt) {
    return baseElapsed;
  }

  return baseElapsed + Math.max(0, Math.floor((now - session.timerStartedAt) / 1000));
}

function finalizeSessionTimer(session) {
  if (!session) {
    return;
  }

  session.elapsedSeconds = getElapsedSeconds(session);
  session.timerStartedAt = null;
  session.isPaused = false;
}

function formatElapsedTime(totalSeconds) {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;

  if (hours > 0) {
    return [hours, minutes, seconds].map((value) => String(value).padStart(2, "0")).join(":");
  }

  return [minutes, seconds].map((value) => String(value).padStart(2, "0")).join(":");
}

function syncTimerDisplay() {
  const session = getCurrentSession();

  if (session.hasWon && session.timerStartedAt) {
    finalizeSessionTimer(session);
    saveState();
  }

  const formattedTime = (isCurrentRoundStarted(session) || session.hasWon)
    ? formatElapsedTime(getElapsedSeconds(session))
    : "00:00";

  statusTimer.textContent = session.isPaused ? `${formattedTime} (Paused)` : formattedTime;
  winTime.textContent = `Time: ${formattedTime}`;

  if (
    isRankedSoloMode()
    && hasRankedPlayerName()
    && !session.hasWon
    && !session.isPaused
    && isCurrentRoundStarted(session)
    && !state.ranked.isLoading
  ) {
    void refreshRankedLeaderboard({ liveElapsedSeconds: getElapsedSeconds(session) });
  }
}

function getCurrentSession() {
  const activeSessionKey = typeof state.activeRound.sessionKey === "string"
    ? state.activeRound.sessionKey
    : "";

  if (activeSessionKey && state.sessions[activeSessionKey]) {
    return state.sessions[activeSessionKey];
  }

  return ensureSession(state.difficulty);
}

function syncStartedRoundFromSnapshot(previousStartedSessionKey) {
  if (isSinglePlayerMode()) {
    return;
  }

  const nextStartedSessionKey = state.gameStart.startedSessionKey;

  if (!nextStartedSessionKey || nextStartedSessionKey === previousStartedSessionKey) {
    return;
  }

  const selection = getSelectionFromSessionKey(nextStartedSessionKey);

  if (!selection) {
    return;
  }

  state.difficulty = selection.difficulty;
  state.puzzleIndexes[selection.difficulty] = selection.puzzleIndex;

  const existingSession = state.sessions[selection.sessionKey];
  const canReuseExistingSession = Boolean(
    existingSession && (
      hasSessionProgress(existingSession)
      || existingSession.elapsedSeconds > 0
      || existingSession.timerStartedAt
      || existingSession.isPaused
      || existingSession.hasWon
    ),
  );

  if (!canReuseExistingSession) {
    state.sessions[selection.sessionKey] = createSession(selection.difficulty);
    state.sessions[selection.sessionKey].timerStartedAt = Date.now();
    state.feedback = isVersusMode()
      ? `Versus match started on ${difficultyLabels[selection.difficulty]} puzzle ${selection.puzzleIndex + 1}. Claim cells to score.`
      : `Round started on ${difficultyLabels[selection.difficulty]} puzzle ${selection.puzzleIndex + 1}.`;
    updateFeedback(state.feedback);
    saveState();
  }
}

function isSessionInteractive(session = getCurrentSession()) {
  return hasPlayableSeat()
    && isCurrentRoundStarted(session)
    && !session.hasWon
    && !session.isPaused
    && !isSelfFrozen();
}

function getCellKey(index, session = getCurrentSession()) {
  return `${session.difficulty}:${session.puzzleId}:${index}`;
}

function hasCellDuel(cell) {
  return Boolean(cell?.duel?.A || cell?.duel?.B);
}

function getCellDisplayDigits(cell) {
  if (!cell) {
    return [];
  }

  if (hasCellDuel(cell)) {
    return ["A", "B"].map((operator) => cell.duel?.[operator]).filter(Boolean);
  }

  return cell.value ? [cell.value] : [];
}

function getActiveDigitTone(cells) {
  if (state.selectedIndex === null || !state.activeDigit) {
    return null;
  }

  const selectedCell = cells[state.selectedIndex];

  if (!selectedCell || hasCellDuel(selectedCell) || selectedCell.value !== state.activeDigit) {
    return null;
  }

  if (selectedCell.given) {
    return "given";
  }

  if (selectedCell.owner === "B") {
    return "player-b";
  }

  return "player-a";
}

function getMatchedDigitIndexes(cells) {
  if (!state.activeDigit) {
    return new Set();
  }

  return cells.reduce((indexes, cell, index) => {
    if (getCellDisplayDigits(cell).includes(state.activeDigit)) {
      indexes.add(index);
    }

    return indexes;
  }, new Set());
}

function getSingleValueOwner(cell) {
  if (!cell || hasCellDuel(cell) || !cell.value) {
    return null;
  }

  return cell.owner;
}

function triggerCellExplosion(index, session = getCurrentSession()) {
  const cellKey = getCellKey(index, session);

  if (state.explosionTimeouts[cellKey]) {
    window.clearTimeout(state.explosionTimeouts[cellKey]);
  }

  state.explodingCells[cellKey] = true;
  state.explosionTimeouts[cellKey] = window.setTimeout(() => {
    delete state.explodingCells[cellKey];
    delete state.explosionTimeouts[cellKey];
    renderBoard();
  }, EXPLOSION_DURATION_MS);
}

function triggerCellHeart(index, session = getCurrentSession(), effectAt = Date.now()) {
  const cellKey = getCellKey(index, session);

  if (state.heartCelebrations[cellKey] === effectAt) {
    return;
  }

  if (state.heartTimeouts[cellKey]) {
    window.clearTimeout(state.heartTimeouts[cellKey]);
  }

  state.heartCelebrations[cellKey] = effectAt;
  state.heartTimeouts[cellKey] = window.setTimeout(() => {
    if (state.heartCelebrations[cellKey] === effectAt) {
      delete state.heartCelebrations[cellKey];
    }

    delete state.heartTimeouts[cellKey];
    renderBoard();
  }, HEART_EFFECT_DURATION_MS);
}

function syncHarmonyEffects() {
  Object.values(state.sessions).forEach((session) => {
    if (!session?.cells || !session.puzzleId || !session.difficulty) {
      return;
    }

    session.cells.forEach((cell, index) => {
      if (
        cell?.harmonyAt
        && cell.harmonyDigit
        && cell.value === cell.harmonyDigit
        && Date.now() - cell.harmonyAt <= HEART_EFFECT_DURATION_MS + 150
      ) {
        triggerCellHeart(index, session, cell.harmonyAt);
      }
    });
  });
}

function getRelatedIndexes(index, boardSize = state.boardSize) {
  const spec = getBoardSpecForSize(boardSize) || getBoardSpecForSize(9);
  const { size, boxRows, boxCols } = spec;
  const row = Math.floor(index / size);
  const col = index % size;
  const boxRow = Math.floor(row / boxRows) * boxRows;
  const boxCol = Math.floor(col / boxCols) * boxCols;
  const related = new Set();

  for (let i = 0; i < size; i += 1) {
    related.add(row * size + i);
    related.add(i * size + col);
  }

  for (let r = boxRow; r < boxRow + boxRows; r += 1) {
    for (let c = boxCol; c < boxCol + boxCols; c += 1) {
      related.add(r * size + c);
    }
  }

  related.delete(index);
  return related;
}

function clearPeerNotesForDigit(cells, index, digit) {
  if (!/^[1-9]$/.test(digit)) {
    return;
  }

  const spec = boardSpecForPuzzleLength(cells.length);
  const boardSize = spec ? spec.size : state.boardSize;

  getRelatedIndexes(index, boardSize).forEach((relatedIndex) => {
    const relatedCell = cells[relatedIndex];

    if (!relatedCell || relatedCell.given || relatedCell.value || !relatedCell.notes[digit]) {
      return;
    }

    delete relatedCell.notes[digit];
  });
}

function getConflictIndexes(cells) {
  const spec = boardSpecForPuzzleLength(cells.length) || getBoardSpecForSize(9);
  const { size, boxRows, boxCols } = spec;
  const conflictIndexes = new Set();

  for (let index = 0; index < cells.length; index += 1) {
    const cell = cells[index];

    if (!cell.value || hasCellDuel(cell)) {
      continue;
    }

    const row = Math.floor(index / size);
    const col = index % size;
    const boxRow = Math.floor(row / boxRows) * boxRows;
    const boxCol = Math.floor(col / boxCols) * boxCols;

    for (let i = 0; i < size; i += 1) {
      const rowIndex = row * size + i;
      const colIndex = i * size + col;

      if (rowIndex !== index && cells[rowIndex].value === cell.value) {
        conflictIndexes.add(index);
        conflictIndexes.add(rowIndex);
      }

      if (colIndex !== index && cells[colIndex].value === cell.value) {
        conflictIndexes.add(index);
        conflictIndexes.add(colIndex);
      }
    }

    for (let r = boxRow; r < boxRow + boxRows; r += 1) {
      for (let c = boxCol; c < boxCol + boxCols; c += 1) {
        const boxIndex = r * size + c;

        if (boxIndex !== index && cells[boxIndex].value === cell.value) {
          conflictIndexes.add(index);
          conflictIndexes.add(boxIndex);
        }
      }
    }
  }

  return conflictIndexes;
}

function getConflictSummary(cells) {
  if (isVersusMode()) {
    return {
      conflictIndexes: new Set(),
      message: "",
    };
  }

  const conflictIndexes = getConflictIndexes(cells);

  if (conflictIndexes.size === 0) {
    return {
      conflictIndexes,
      message: "",
    };
  }

  const spec = boardSpecForPuzzleLength(cells.length) || getBoardSpecForSize(9);

  return {
    conflictIndexes,
    message: `Duplicate digits detected. Each row, column, and ${spec.boxRows}x${spec.boxCols} box must contain unique numbers.`,
  };
}

function getDigitCounts(cells) {
  const versus = isVersusMode();

  return cells.reduce((counts, cell) => {
    if (!cell.value || hasCellDuel(cell)) {
      return counts;
    }

    if (versus && !cell.given && !cell.locked) {
      return counts;
    }

    counts[cell.value] = (counts[cell.value] || 0) + 1;
    return counts;
  }, {});
}

function isDigitCompleted(digit, cells = getCurrentSession().cells) {
  const counts = getDigitCounts(cells);
  // A digit is exhausted once the board already holds it `size` times, and for the Classic boards the
  // size is the square root of the cell count (16→4, 36→6, 81→9). Anything that is not one of those
  // shipped cell counts keeps the classic nine.
  const cellCount = cells.length;
  const size = cellCount === 16 ? 4 : cellCount === 36 ? 6 : 9;
  return (counts[digit] || 0) >= size;
}

function isBoardFilled(cells) {
  return cells.every((cell) => cell.value && !hasCellDuel(cell));
}

function updateFeedback(message, tone = "") {
  feedbackElement.textContent = message;
  feedbackElement.className = "game-feedback";

  if (tone) {
    feedbackElement.classList.add(tone);
  }
}

// ------------------------------------------------------------------ *
// Match highlights and the shareable Discord battle report
// ------------------------------------------------------------------ *

// The room publishes `matchSummary` as part of the round snapshot; it is null until the round
// completes, and the settlement popup is the only place that reads it.
function normalizeMatchSummary(summary) {
  if (!summary || typeof summary !== "object") {
    return null;
  }

  const readCount = (value) => (Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : 0);
  const readStats = (seat) => ({
    maxStreak: readCount(summary.stats?.[seat]?.maxStreak),
    attacksCast: readCount(summary.stats?.[seat]?.attacksCast),
    attacksHit: readCount(summary.stats?.[seat]?.attacksHit),
    blindCellsFilled: readCount(summary.stats?.[seat]?.blindCellsFilled),
    quakeCellsFilled: readCount(summary.stats?.[seat]?.quakeCellsFilled),
    shieldsTriggered: readCount(summary.stats?.[seat]?.shieldsTriggered),
    timesFrozen: readCount(summary.stats?.[seat]?.timesFrozen),
    timesInked: readCount(summary.stats?.[seat]?.timesInked),
    correctFills: readCount(summary.stats?.[seat]?.correctFills),
    mistakes: readCount(summary.stats?.[seat]?.mistakes),
  });

  return {
    matchMode: summary.matchMode === "coop" ? "coop" : "versus",
    boardSize: readCount(summary.boardSize),
    winner: summary.winner === "A" || summary.winner === "B" ? summary.winner : "",
    completedAt: Number.isFinite(Number(summary.completedAt)) ? Number(summary.completedAt) : 0,
    stats: { A: readStats("A"), B: readStats("B") },
    cellsLeft: { A: readCount(summary.cellsLeft?.A), B: readCount(summary.cellsLeft?.B) },
    contributionPct: {
      A: readCount(summary.contributionPct?.A),
      B: readCount(summary.contributionPct?.B),
    },
    totalMistakes: readCount(summary.totalMistakes),
    streakBroken: readCount(summary.streakBroken),
    winStreak: readCount(summary.winStreak),
  };
}

function getActiveMatchSummary() {
  return normalizeMatchSummary(state.activeRound?.matchSummary);
}

// The badge table, in priority order. Every rule is judged against the frozen `matchSummary` — never
// against live board state — so the badges in the popup and the badge quoted in the copied report can
// never disagree. At most two survive: the popup is meant to call out the match's best moment, not to
// list everything that happened.
function resolveMatchHighlights(summary) {
  const result = normalizeMatchSummary(summary);

  if (!result) {
    return [];
  }

  const winner = result.winner;
  const loser = winner === "A" ? "B" : winner === "B" ? "A" : "";
  const winnerStats = result.stats[winner] || {};
  const loserStats = result.stats[loser] || {};
  const badges = [];
  const add = (id, emoji, name) => {
    badges.push({ id, emoji, name });
  };

  if (result.matchMode === "coop") {
    // Telepathy Duo ✨ — flawless teamwork: nobody guessed wrong and neither seat sat it out.
    if (
      result.totalMistakes === 0
      && result.contributionPct.A >= 40
      && result.contributionPct.B >= 40
    ) {
      add("telepathy_duo", "✨", "Telepathy Duo");
    }
  } else if (winner) {
    if (result.streakBroken >= 3) {
      add("boss_slayer", "🐉", "Boss Slayer");
    }

    if (winnerStats.blindCellsFilled >= 2) {
      add("blindfolded_master", "🕶️", "Blindfolded Master");
    }

    if (winnerStats.shieldsTriggered >= 1) {
      add("mind_reader", "🛡️", "Mind Reader");
    }

    if (winnerStats.quakeCellsFilled >= 2) {
      add("quake_survivor", "🌋", "Quake Survivor");
    }

    if (loserStats.timesFrozen >= 3) {
      add("sub_zero_bully", "🧊", "Sub-Zero Bully");
    }

    if (winnerStats.attacksCast === 0) {
      add("pacifist", "🕊️", "Pacifist");
    }
  }

  // The two consolation badges only ever apply to a seat that lost.
  if (result.matchMode !== "coop" && loser) {
    if (loserStats.timesInked >= 3) {
      add("ink_connoisseur", "🦑", "Ink Connoisseur");
    }

    if (result.cellsLeft[loser] === 1) {
      add("heartbreak", "💔", "0.1s Heartbreak");
    }
  }

  return badges.slice(0, 2);
}

function getBattleReportBanter(group) {
  if (group === "loss") {
    return [
      "This isn't Sudoku, it's a horror game! Send backup!",
      "My screen was 90% ink and earthquakes. Rematch!",
      "Off by ONE cell... I demand a recount!",
    ];
  }

  if (group === "coop") {
    return [
      "Braincells synced. Who can beat our time?",
      "Smooth carry. Best duo in the server!",
    ];
  }

  return [
    "Ink bombs won't save you. GG!",
    "Pure brain diff. Who's next?",
    "Shields up, grid cleared. Easy.",
    "Too fast, too clean. Step up!",
  ];
}

function pickBattleReportBanter(group, rng = Math.random) {
  const lines = getBattleReportBanter(group);
  const roll = Number(rng());
  const normalized = Number.isFinite(roll) ? Math.min(0.999999, Math.max(0, roll)) : 0;
  return lines[Math.floor(normalized * lines.length)] || lines[0];
}

// A copy of the settlement popup, formatted for a Discord channel: the `>` quote blocks keep every
// stat on its own line inside one card, and the emoji carry the personalities the badges name.
function buildBattleReportText(input, rng = Math.random) {
  const source = input && typeof input === "object" ? input : {};
  const summary = normalizeMatchSummary(source.summary) || normalizeMatchSummary({});
  const size = summary.boardSize > 0 ? summary.boardSize : 9;
  const gridLabel = `${size}×${size}`;
  const duration = typeof source.duration === "string" && source.duration ? source.duration : "00:00";
  const names = source.names && typeof source.names === "object" ? source.names : {};
  const seatName = (seat) => (
    typeof names[seat] === "string" && names[seat].trim() ? names[seat].trim() : `Player ${seat}`
  );
  const badges = (Array.isArray(source.badges) ? source.badges : []).filter(Boolean);
  const badgeLabel = badges.length ? `${badges[0].emoji} ${badges[0].name}` : "";
  const winner = summary.winner;
  const loser = winner === "A" ? "B" : winner === "B" ? "A" : "";

  if (summary.matchMode === "coop") {
    const lines = [
      `🤝 **Co-op Victory!** | \`${gridLabel} Co-op\``,
      `> 🧩 Duo: **${seatName("A")}** & **${seatName("B")}**`,
      `> ⏱️ Time: \`${duration}\` | ❌ Mistakes: \`${summary.totalMistakes}\``,
      `> 📊 Split: \`${summary.contributionPct.A}%\` vs \`${summary.contributionPct.B}%\``,
    ];

    if (badgeLabel) {
      lines.push(`> 🏅 Team Badge: **[${badgeLabel}]**`);
    }

    lines.push(`💬 *"${pickBattleReportBanter("coop", rng)}"*`);
    return lines.join("\n");
  }

  // No winner means the two seats finished level: the win card still stands, its first line just
  // reports the dead heat instead of a crown.
  if (!winner) {
    const lines = [
      `🤝 **Dead Heat!** | \`${gridLabel} Arcade\``,
      `> ⚖️ **${seatName("A")}** and **${seatName("B")}** tied at \`${source.scoreA || 0} : ${source.scoreB || 0}\``,
      `> ⏱️ Time: \`${duration}\``,
    ];

    if (badgeLabel) {
      lines.push(`> 🏅 Highlight: **[${badgeLabel}]**`);
    }

    lines.push(`💬 *"${pickBattleReportBanter("win", rng)}"*`);
    return lines.join("\n");
  }

  // Scene C is the loser's own card, so it is chosen by who the report is about rather than by the
  // result alone — the same board reads very differently from the two seats.
  if (source.viewerSeat === loser) {
    const loserStats = summary.stats[loser] || {};
    const lines = [
      `🦑 **Survived a Chaotic Match!** | \`${gridLabel} Arcade\``,
      `> 💀 **${seatName(loser)}** fell to 👑 **${seatName(winner)}** (\`${summary.cellsLeft[loser]}\` cells left)`,
      `> 🧊 Frozen: \`${loserStats.timesFrozen || 0}x\` | 🦑 Inked: \`${loserStats.timesInked || 0}x\``,
    ];

    if (badgeLabel) {
      lines.push(`> 🏅 Consolation Badge: **[${badgeLabel}]**`);
    }

    lines.push(`💬 *"${pickBattleReportBanter("loss", rng)}"*`);
    return lines.join("\n");
  }

  const winnerStats = summary.stats[winner] || {};
  const clutch = summary.cellsLeft[loser] === 1;

  if (summary.streakBroken >= 3 || clutch) {
    const lines = [
      `🚨 **UPSET ALERT!** | \`${gridLabel} Arcade\``,
      summary.streakBroken >= 3
        ? `> 🗡️ **${seatName(winner)}** ended **${seatName(loser)}**'s **${summary.streakBroken}-Win Streak**!`
        : `> 🗡️ **${seatName(winner)}** snatched the last cell from **${seatName(loser)}**!`,
      "> 🔥 Clutch Rating: `⭐⭐⭐⭐⭐`",
    ];

    if (badgeLabel) {
      lines.push(`> 🏅 Unlocked: **[${badgeLabel}]**`);
    }

    lines.push(`💬 *"${pickBattleReportBanter("win", rng)}"*`);
    return lines.join("\n");
  }

  const streakText = summary.winStreak >= 2 ? ` (🔥 ${summary.winStreak} Win Streak)` : "";
  const lines = [
    `🏆 **Kali’s Sudoku Battle Report** | \`${gridLabel} Arcade\``,
    `> 👑 **${seatName(winner)}**${streakText} defeated 💀 **${seatName(loser)}**`,
    `> ⏱️ Time: \`${duration}\` | ⚡ Max Streak: \`${winnerStats.maxStreak || 0}\` | 🎯 Hits: \`${winnerStats.attacksHit || 0}\``,
  ];

  if (badgeLabel) {
    lines.push(`> 🏅 Highlight: **[${badgeLabel}]**`);
  }

  lines.push(`💬 *"${pickBattleReportBanter("win", rng)}"* 👉 Ready for a rematch?`);
  return lines.join("\n");
}

function getSeatBattleName(seat) {
  const seatEntry = state.roomSeats?.[seat];
  const displayName = typeof seatEntry?.displayName === "string" ? seatEntry.displayName.trim() : "";
  return displayName || `Player ${seat}`;
}

function buildActiveBattleReportInput(session) {
  const summary = getActiveMatchSummary();

  if (!summary) {
    return null;
  }

  const scores = state.activeRound.scores || { A: 0, B: 0 };
  const localSeat = state.operator === "A" || state.operator === "B" ? state.operator : "A";
  const badges = resolveMatchHighlights(summary);

  return {
    summary,
    badges,
    duration: formatElapsedTime(getElapsedSeconds(session)),
    names: { A: getSeatBattleName("A"), B: getSeatBattleName("B") },
    // The report is written from the seat that is reading it: the same decisive result is a victory
    // card for the winner and a "survived a chaotic match" card for the loser.
    viewerSeat: localSeat,
    scoreA: Number(scores.A || 0),
    scoreB: Number(scores.B || 0),
  };
}

// Discord runs the Activity in an iframe whose permissions policy blocks
// `navigator.clipboard` outright, and the rejection is a promise, not a thrown error — so the
// fallback has to live in both the `catch` and the no-API branch. `execCommand("copy")` is deprecated
// everywhere else, which is exactly why it is only ever the second choice.
function copyTextWithHiddenTextarea(text) {
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "-1000px";
    textarea.style.left = "-1000px";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    const copied = document.execCommand("copy");
    textarea.remove();
    return copied === true;
  } catch (error) {
    return false;
  }
}

function writeClipboardText(text) {
  const clipboard = globalThis.navigator?.clipboard;

  if (clipboard && typeof clipboard.writeText === "function") {
    return Promise.resolve(clipboard.writeText(text))
      .then(() => true)
      .catch(() => copyTextWithHiddenTextarea(text));
  }

  return Promise.resolve(copyTextWithHiddenTextarea(text));
}

let battleReportFeedbackId = null;

function showBattleReportCopyFeedback(message) {
  if (!copyBattleReportButton) {
    return;
  }

  window.clearTimeout(battleReportFeedbackId);
  copyBattleReportButton.textContent = message;
  battleReportFeedbackId = window.setTimeout(() => {
    battleReportFeedbackId = null;
    copyBattleReportButton.textContent = "📋 Copy Battle Report";
  }, 2000);
}

async function handleCopyBattleReportClick() {
  const input = buildActiveBattleReportInput(getCurrentSession());

  if (!input) {
    return;
  }

  const copied = await writeClipboardText(buildBattleReportText(input));
  showBattleReportCopyFeedback(copied ? "✅ Copied to Clipboard!" : "⚠️ Copy failed");
}

// Badges are painted from the frozen summary, so re-opening the popup for the same completed round
// always shows the same highlights — and a Solo / Ranked win, which has no summary at all, shows
// neither the badge rail nor the copy button.
function renderWinModalHighlights() {
  const summary = getActiveMatchSummary();
  const badges = summary ? resolveMatchHighlights(summary) : [];

  if (winHighlights) {
    winHighlights.replaceChildren();

    badges.forEach((badge) => {
      const chip = document.createElement("span");
      chip.className = "win-badge";
      chip.dataset.badgeId = badge.id;

      const emoji = document.createElement("span");
      emoji.className = "win-badge-emoji";
      emoji.setAttribute("aria-hidden", "true");
      emoji.textContent = badge.emoji;

      const label = document.createElement("span");
      label.className = "win-badge-name";
      label.textContent = badge.name;

      chip.append(emoji, label);
      winHighlights.appendChild(chip);
    });

    winHighlights.classList.toggle("hidden", badges.length === 0);
  }

  if (copyBattleReportButton) {
    copyBattleReportButton.classList.toggle("hidden", !summary);
    copyBattleReportButton.textContent = "📋 Copy Battle Report";
  }

  if (battleReportFeedbackId) {
    window.clearTimeout(battleReportFeedbackId);
    battleReportFeedbackId = null;
  }
}

function openWinModal() {
  const session = getCurrentSession();
  const formattedTime = formatElapsedTime(getElapsedSeconds(session));

  if (winTitle && winCopy) {
    if (isVersusMode()) {
      const summary = getVersusScoreSummary(session);
      const scores = hasAuthoritativeMultiplayerRound() ? state.activeRound.scores : summary.scores;
      const scoreA = Number(scores.A || 0);
      const scoreB = Number(scores.B || 0);
      const winner = scoreA === scoreB ? "tie" : scoreA > scoreB ? "A" : "B";
      // The authoritative winner is untouched; only the wording flips to this client's seat, so a
      // player is never shown "Player B Wins" without knowing whether that was them. A/C seat swaps
      // therefore read correctly from either side of the board.
      const selfSeat = getSelfSeat();
      const nameA = getSeatDisplayName("A");
      const nameB = getSeatDisplayName("B");
      const scoreLine = tr("result.scoreLine", { a: `${nameA} ${scoreA}`, b: `${nameB} ${scoreB}` });

      if (winner === "tie") {
        // A draw is a draw for both seats: there is no "you" to speak to.
        winTitle.textContent = tr("result.draw");
        winCopy.textContent = scoreLine;
      } else if (selfSeat) {
        winTitle.textContent = winner === selfSeat ? tr("result.youWin") : tr("result.youLose");
        winCopy.textContent = scoreLine;
      } else {
        winTitle.textContent = tr("result.seatWins", { name: winner === "A" ? nameA : nameB });
        winCopy.textContent = scoreLine;
      }
    } else if (isCoopMode()) {
      winTitle.textContent = "Co-op Complete";
      winCopy.textContent = `Solved together in ${formattedTime}. Press Next Round when both players are ready.`;
    } else if (isRankedSoloMode()) {
      winTitle.textContent = "Ranked Clear";
      winCopy.textContent = session.rankedRank
        ? `Finished in ${formattedTime}. You are now #${session.rankedRank} on this puzzle leaderboard.`
        : hasRankedPlayerName()
          ? "Finished clean. Submitting your ranked time to the puzzle leaderboard..."
          : "Finished clean. Enter a player name to submit ranked times.";
    } else {
      winTitle.textContent = "Congratulations!";
      winCopy.textContent = "You filled the whole board without any duplicate conflicts.";
    }
  }

  winTime.textContent = `Time: ${formattedTime}`;
  renderWinModalHighlights();
  syncTimerDisplay();
  winModal.classList.remove("hidden");
  winModal.setAttribute("aria-hidden", "false");
}

function closeWinModal() {
  winModal.classList.add("hidden");
  winModal.setAttribute("aria-hidden", "true");
}

function updateGameStateAfterBoardChange() {
  const session = getCurrentSession();
  const roundStarted = isCurrentRoundStarted(session);
  const { conflictIndexes, message } = getConflictSummary(session.cells);
  const boardFilled = isBoardFilled(session.cells);
  const previousHasWon = session.hasWon;

  if (state.activeRound.status === "active" && hasAuthoritativeMultiplayerRound()) {
    state.shownCompletionEventId = "";
  }

  if (isCompletedAuthoritativeMultiplayerRound()) {
    finalizeSessionTimer(session);
    session.hasWon = true;
    state.feedback = isVersusMode()
      ? getVersusFinishMessage(session)
      : `Co-op board complete in ${formatElapsedTime(getElapsedSeconds(session))}.`;
    updateFeedback(state.feedback, "success");
    syncTimerDisplay();
    saveState();
    recordVvipCompletionIfNeeded(session);

    if (state.shownCompletionEventId !== state.activeRound.completedEventId) {
      state.shownCompletionEventId = state.activeRound.completedEventId;
      openWinModal();
    }

    return;
  }

  if (!roundStarted) {
    if (session.hasWon) {
      state.feedback = isVersusMode()
        ? getVersusFinishMessage(session)
        : isRankedSoloMode()
          ? `Ranked clear in ${formatElapsedTime(getElapsedSeconds(session))}.`
          : `Board complete in ${formatElapsedTime(getElapsedSeconds(session))}.`;
      updateFeedback(state.feedback, "success");
    } else if (hasSessionProgress(session)) {
      state.feedback = isVersusMode()
        ? "Saved versus round loaded. Locked cells keep their score impact."
        : isRankedSoloMode()
          ? "Saved ranked run loaded. Your leaderboard entry will submit once you finish cleanly."
          : "Saved puzzle loaded. Switch back anytime to continue this board.";
      updateFeedback(state.feedback);
    } else {
      state.feedback = getPreStartFeedbackMessage();
      updateFeedback(state.feedback);
    }

    closeWinModal();
    syncTimerDisplay();
    return;
  }

  if (isVersusMode()) {
    if (session.isPaused) {
      session.hasWon = false;
      state.feedback = "Match paused. Resume to keep claiming cells.";
      updateFeedback(state.feedback);
      closeWinModal();
      syncTimerDisplay();

      if (previousHasWon !== session.hasWon) {
        saveState();
      }
      return;
    }

    const summary = getVersusScoreSummary(session);

    if (summary.claimedCount >= summary.totalClaimable) {
      finalizeSessionTimer(session);
      state.feedback = getVersusFinishMessage(session);
      updateFeedback(state.feedback, "success");
      syncTimerDisplay();

      if (!session.hasWon) {
        session.hasWon = true;
        saveState();
        openWinModal();
        recordVvipCompletionIfNeeded(session);
      }
      return;
    }

    session.hasWon = false;
    state.feedback = `Score A ${summary.scores.A} : B ${summary.scores.B}. ${summary.remainingCells} cells left to claim.`;
    updateFeedback(state.feedback);
    closeWinModal();
    syncTimerDisplay();

    if (previousHasWon !== session.hasWon) {
      saveState();
    }
    return;
  }

  if (session.isPaused) {
    session.hasWon = false;
    state.feedback = "Timer paused. Resume to continue solving.";
    updateFeedback(state.feedback);
    closeWinModal();
    syncTimerDisplay();

    if (previousHasWon !== session.hasWon) {
      saveState();
    }
    return;
  }

  if (conflictIndexes.size > 0) {
    session.hasWon = false;
    state.feedback = message;
    updateFeedback(state.feedback, "error");
    closeWinModal();

    if (previousHasWon !== session.hasWon) {
      saveState();
    }
    return;
  }

  if (boardFilled) {
    finalizeSessionTimer(session);
    state.feedback = isRankedSoloMode()
      ? `Ranked clear in ${formatElapsedTime(session.elapsedSeconds)}.`
      : `Board complete in ${formatElapsedTime(session.elapsedSeconds)}.`;
    updateFeedback(state.feedback, "success");
    syncTimerDisplay();

    if (!session.hasWon) {
      session.hasWon = true;
      saveState();
      openWinModal();

      if (isRankedSoloMode()) {
        void submitRankedLeaderboardResult(session);
      }

      recordVvipCompletionIfNeeded(session);
    }
    return;
  }

  session.hasWon = false;
  state.feedback = "No conflicts yet. Finish the board to trigger the win popup.";
  updateFeedback(state.feedback);
  closeWinModal();
  syncTimerDisplay();

  if (previousHasWon !== session.hasWon) {
    saveState();
  }
}

function renderControls() {
  const currentSession = getCurrentSession();
  const roundStarted = isCurrentRoundStarted(currentSession);
  const canConfigure = canConfigureCurrentRound(currentSession);
  const readySelection = !isSinglePlayerMode()
    ? getMultiplayerReadySelection(state.operator)
    : getCurrentSelection();
  const currentPlayerReady = state.operator ? isReadyForSelection(state.operator, readySelection) : false;
  const resumableSession = isResumableSession(currentSession);
  const versusSummary = isVersusMode() ? getVersusScoreSummary(currentSession) : null;
  const rankedMode = isRankedSoloMode();
  const multiplayerAutoStarting = !isSinglePlayerMode() && hasBothPlayersReady() && !roundStarted && !resumableSession;

  difficultyControls.querySelectorAll("button").forEach((button) => {
    button.classList.toggle("active", button.dataset.difficulty === state.difficulty);
  });

  roomControlGroup?.toggleAttribute("hidden", rankedMode);
  operatorGroup?.toggleAttribute("hidden", rankedMode);
  // The room switcher (Lobby / VIP Room / VVIP Rooms) stays visible in every mode. Ranked Solo is
  // a scoring mode, not a different room, so hiding this rail used to strand a Ranked player in
  // whichever dream room they had picked in Solo with no way back. The room remains a pure visual
  // preference: it never touches the board, the timer or the leaderboard classification.

  if (operatorControls) {
    operatorControls.querySelectorAll("button").forEach((button) => {
      button.classList.toggle("active", button.dataset.operator === state.operator);
    });
  }

  entryModeControls.querySelectorAll("button").forEach((button) => {
    button.classList.toggle("active", button.dataset.entryMode === state.entryMode);
  });

  if (statusMode) {
    statusMode.textContent = gameModeLabels[state.gameMode] || state.gameMode || "";
  }

  if (statusDifficulty) {
    statusDifficulty.textContent = difficultyLabels[state.difficulty];
  }

  if (statusOperator) {
    statusOperator.textContent = getOperatorLabel();
  }

  if (statusEntryMode) {
    statusEntryMode.textContent = entryModeLabels[state.entryMode];
  }

  if (statusGame) {
    statusGame.textContent = getCurrentRoundStatus(currentSession);
  }
  newPuzzleButton.textContent = `New Puzzle ${state.puzzleIndexes[state.difficulty] + 1}/${getAvailablePuzzleCount(state.difficulty)}`;
  startGameButton.textContent = currentSession.hasWon
    ? !isSinglePlayerMode() && isCompletedAuthoritativeMultiplayerRound() && !state.gameStart.startedSessionKey && currentPlayerReady
      ? "Ready Locked"
      : "Next Round"
    : resumableSession
      ? "Resume"
    : roundStarted
      ? currentSession.isPaused
        ? "Resume"
        : "Pause"
        : multiplayerAutoStarting
          ? "Starting..."
        : !isSinglePlayerMode() && currentPlayerReady
          ? "Ready Locked"
          : !isSinglePlayerMode()
            ? "Ready"
            : "Start Game";
  startGameButton.setAttribute(
    "aria-label",
    (roundStarted || resumableSession) && !currentSession.hasWon
      ? currentSession.isPaused
        ? "Resume game"
        : "Pause game"
      : startGameButton.textContent,
  );
  startGameButton.setAttribute(
    "title",
    (roundStarted || resumableSession) && !currentSession.hasWon
      ? currentSession.isPaused
        ? "Resume game"
        : "Pause game"
      : startGameButton.textContent,
  );
  startGameButton.classList.toggle(
    "active",
    (currentPlayerReady && !roundStarted && !resumableSession && !multiplayerAutoStarting)
      || ((roundStarted || resumableSession) && currentSession.isPaused),
  );
  startGameButton.disabled = !hasPlayableSeat() || multiplayerAutoStarting || (isRankedSoloMode() && !hasRankedPlayerName());
  if (roomPlayerStatus) {
    roomPlayerStatus.textContent = rankedMode ? "1/1" : getRoomPlayerStatusMessage();
    roomPlayerStatus.classList.toggle("ready", !isSinglePlayerMode() && state.roomRoster.length >= 2 && hasPlayableSeat());
  }
  if (exitToModeSelectButton) {
    // A player who holds a seat names the control after the thing it releases. "Exit" alone read as
    // "leave this screen", and the waiting-room label used to promise a switch to Solo that the
    // handler never performs — it leaves the room and lands on that mode's own lobby. One label, in
    // Co-op and Versus alike, matching the one `room:leave` the click actually sends.
    const exitsRoom = isRoomMultiplayerMode() && Boolean(state.roomId);
    exitToModeSelectButton.textContent = exitsRoom ? "Exit Room" : "Exit";
    exitToModeSelectButton.setAttribute("title", exitToModeSelectButton.textContent);
  }
  if (topbarEyebrow) {
    topbarEyebrow.textContent = rankedMode ? "Discord Ranked Sudoku" : defaultTopbarEyebrowText;
  }
  if (topbarTitle) {
    topbarTitle.textContent = rankedMode ? "Ranked Solo" : defaultTopbarTitleText;
  }
  if (topbarSubtitle) {
    topbarSubtitle.textContent = rankedMode
      ? "Single-player time attack on the same exact puzzle. Enter your name, clear cleanly, and track your live rank."
      : defaultTopbarSubtitleText;
  }
  if (boardLegend) {
    boardLegend.replaceChildren();

    const legendItems = isSinglePlayerMode()
      ? [
        { dotClass: "dot-a", label: isRankedSoloMode() ? "Your entries" : "Your entries" },
        { dotClass: "dot-given", label: "Given digits" },
      ]
      : [
        { dotClass: "dot-a", label: "Player A" },
        { dotClass: "dot-b", label: "Player B" },
        { dotClass: "dot-given", label: "Given digits" },
      ];

    legendItems.forEach((item) => {
      const legendEntry = document.createElement("span");
      const legendDot = document.createElement("i");
      legendDot.className = `dot ${item.dotClass}`;
      legendDot.setAttribute("aria-hidden", "true");
      legendEntry.append(legendDot, item.label);
      boardLegend.appendChild(legendEntry);
    });
  }
  difficultyControls.querySelectorAll("button").forEach((button) => {
    button.disabled = !hasPlayableSeat() || !canConfigure;
  });
  newPuzzleButton.disabled = !hasPlayableSeat() || !canSwitchPuzzle(currentSession);
  updateSyncStatus(isRankedSoloMode() ? "Ranked" : isSinglePlayerMode() ? "Solo" : state.syncStatus);
  renderThemeControls();
  renderRankedPanel();
  syncTimerDisplay();
  helperText.textContent =
      isRankedSoloMode()
        ? !hasRankedPlayerName()
          ? "Enter your player name first. Ranked Solo saves your best clear time for this exact puzzle."
          : !roundStarted
          ? "Ranked Solo shows this exact puzzle's fastest 10 clears, plus your live time and current rank."
          : currentSession.isPaused
          ? "Timer paused. Resume to continue your ranked run."
          : state.entryMode === "note"
          ? "Notes mode stays available in ranked runs. Finish cleanly to submit your time."
          : "Finish the puzzle without conflicts to submit your best time to this puzzle leaderboard."
        : isSinglePlayerMode()
        ? !roundStarted
          ? "Single mode keeps this board local to you. Choose a difficulty and press Start Game when ready."
          : currentSession.isPaused
          ? "Timer paused. Press Resume to continue your solo run."
          : state.entryMode === "note"
          ? "Notes mode: select an empty cell, then tap multiple digits to add or remove small pencil marks."
          : "Select an empty cell to open small pencil digits inside the cell, or enter one final number with the keypad."
        : !hasPlayableSeat()
        ? !state.roomId
          ? "Open Room Lobby first, then auto-join, create, or enter a room before starting the board."
          : state.roomRoster.length >= 2
          ? "Room already has two players. You are watching as a spectator."
          : "Joining room... the first player becomes A, the second becomes B."
        : !roundStarted
        ? isVersusMode()
          ? "Both players need to confirm the same puzzle. Once a cell is claimed, it is locked for the rest of the match."
          : "Both players need to confirm the current difficulty and puzzle before the board unlocks and the timer begins."
        : currentSession.isPaused
        ? isVersusMode()
          ? "Match paused. Resume to keep claiming cells."
          : "Timer paused. Press Resume to continue playing."
        : isVersusMode() && isArcadeActive() && getSelfArcadeAttack()
        ? tr("arcade.recoverIn", {
          tool: arcadeToolLabel(getSelfArcadeAttack().kind),
          time: getFreezeCountdownLabel(Number(getSelfArcadeAttack().expiresAt) - Date.now()),
        })
        : isVersusMode() && isSelfFrozen()
        ? `Your rival took that cell first. Your inputs unlock in ${getFreezeCountdownLabel(getSelfFreezeRemainingMs())}.`
        : isVersusMode()
        ? `Versus score A ${versusSummary?.scores.A ?? 0} : B ${versusSummary?.scores.B ?? 0}. ${versusSummary?.remainingCells ?? 0} cells remain.`
        : state.entryMode === "note"
        ? "Notes mode: select an empty cell, then tap multiple digits to add or remove small pencil marks."
        : "Select an empty cell to open small pencil digits inside the cell, or enter one final number with the keypad.";
}

function renderKeypad() {
  const session = getCurrentSession();
  const digitLimit = getSessionDigitCount(session);
  const digitCounts = getDigitCounts(session.cells);
  const inputsLocked = !isSessionInteractive(session);
  let activeDigitChanged = false;

  if (state.activeDigit && (digitCounts[state.activeDigit] || 0) >= digitLimit) {
    state.activeDigit = null;
    activeDigitChanged = true;
  }

  keypad.querySelectorAll("[data-value]").forEach((button) => {
    const digit = Number(button.dataset.value);
    // Digits the board does not use (5-9 on a 4×4, 7-9 on a 6×6) are hidden outright, so the keypad
    // shrinks to the board instead of offering a number that can never be placed.
    const outOfRange = digit > digitLimit;
    const count = digitCounts[button.dataset.value] || 0;
    const completed = count >= digitLimit;

    button.classList.toggle("keypad-digit-hidden", outOfRange);
    button.classList.toggle("active", !completed && !outOfRange && button.dataset.value === state.activeDigit);
    button.classList.toggle("completed", completed);
    button.disabled = completed || outOfRange || inputsLocked;
    button.setAttribute("aria-disabled", completed || outOfRange || inputsLocked ? "true" : "false");
  });

  const eraseButton = keypad.querySelector("[data-action=\"erase\"]");

  if (eraseButton) {
    eraseButton.disabled = inputsLocked;
    eraseButton.setAttribute("aria-disabled", inputsLocked ? "true" : "false");
  }

  const undoButton = keypad.querySelector("[data-action=\"undo\"]");

  if (undoButton) {
    const undoDisabled = !canUndoLastMove(session);
    undoButton.disabled = undoDisabled;
    undoButton.setAttribute("aria-disabled", undoDisabled ? "true" : "false");
  }

  const restartButton = keypad.querySelector("[data-action=\"restart\"]");

  if (restartButton) {
    const restartDisabled = !canRestartCurrentRound(session);
    const votes = state.activeRound.restartVotes || { A: false, B: false };
    const voteCount = (votes.A ? 1 : 0) + (votes.B ? 1 : 0);

    restartButton.textContent = hasAuthoritativeMultiplayerRound() && voteCount > 0
      ? `Restart ${voteCount}/2`
      : "Restart";
    restartButton.disabled = restartDisabled;
    restartButton.setAttribute("aria-disabled", restartDisabled ? "true" : "false");
  }

  if (activeDigitChanged) {
    renderControls();
  }
}

function canUndoLastMove(session = getCurrentSession()) {
  if (session.hasWon) {
    return false;
  }

  if (hasAuthoritativeMultiplayerRound()) {
    return state.activeRound.status === "active" && !isSelfFrozen();
  }

  return getSoloUndoStackForCurrentSession().length > 0;
}

function canRestartCurrentRound(session = getCurrentSession()) {
  if (hasAuthoritativeMultiplayerRound()) {
    return state.activeRound.status === "active";
  }

  return isCurrentRoundStarted(session) || session.hasWon;
}

const SOLO_UNDO_STACK_LIMIT = 64;

function snapshotSoloCell(cell) {
  if (!cell) {
    return null;
  }

  return {
    value: typeof cell.value === "string" ? cell.value : "",
    owner: cell.owner === "A" || cell.owner === "B" || cell.owner === "given" ? cell.owner : null,
    peerEdited: cell.peerEdited === true,
    claimCorrect: cell.claimCorrect === true ? true : cell.claimCorrect === false ? false : null,
    notes: { ...(cell.notes || {}) },
    duel: cell.duel ? { ...cell.duel } : null,
    harmonyAt: cell.harmonyAt ?? null,
    harmonyDigit: cell.harmonyDigit ?? null,
    lastMoveAt: cell.lastMoveAt ?? null,
    lastMoveBy: cell.lastMoveBy === "A" || cell.lastMoveBy === "B" ? cell.lastMoveBy : null,
  };
}

function restoreSoloCell(cell, snapshot) {
  if (!cell || !snapshot) {
    return;
  }

  cell.value = snapshot.value;
  cell.owner = snapshot.owner;
  cell.peerEdited = snapshot.peerEdited;
  cell.claimCorrect = snapshot.claimCorrect;
  cell.notes = { ...snapshot.notes };
  cell.duel = snapshot.duel ? { ...snapshot.duel } : null;
  cell.harmonyAt = snapshot.harmonyAt;
  cell.harmonyDigit = snapshot.harmonyDigit;
  cell.lastMoveAt = snapshot.lastMoveAt;
  cell.lastMoveBy = snapshot.lastMoveBy;
}

function getSoloUndoStackForCurrentSession() {
  const session = getCurrentSession();
  const sessionKey = getSessionKey(session.difficulty, session.puzzleId);

  return state.soloUndoStack.filter((entry) => entry.sessionKey === sessionKey);
}

function recordSoloUndoEntry(entry) {
  if (!entry || !entry.before || !entry.after) {
    return;
  }

  const session = getCurrentSession();

  state.soloUndoStack.push({
    sessionKey: getSessionKey(session.difficulty, session.puzzleId),
    cellIndex: entry.cellIndex,
    before: entry.before,
    after: entry.after,
  });

  if (state.soloUndoStack.length > SOLO_UNDO_STACK_LIMIT) {
    state.soloUndoStack.splice(0, state.soloUndoStack.length - SOLO_UNDO_STACK_LIMIT);
  }
}

function applySoloUndo() {
  if (hasAuthoritativeMultiplayerRound()) {
    void requestRoomUndo();
    return;
  }

  const session = getCurrentSession();
  const entry = getSoloUndoStackForCurrentSession().pop();

  if (!entry) {
    state.feedback = "Nothing to undo.";
    updateFeedback(state.feedback);
    return;
  }

  state.soloUndoStack = state.soloUndoStack.filter((item) => item !== entry);

  const cell = session.cells[entry.cellIndex];

  if (cell && !cell.given) {
    restoreSoloCell(cell, entry.before);
  }

  state.feedback = "Undid your last edit.";
  updateFeedback(state.feedback);
  saveState();
  updateGameStateAfterBoardChange();
  renderControls();
  renderKeypad();
  renderBoard();
}

function restartSoloRound() {
  const session = getCurrentSession();

  if (!isCurrentRoundStarted(session) && !session.hasWon) {
    state.feedback = "Start the round before restarting it.";
    updateFeedback(state.feedback);
    return;
  }

  const selection = getCurrentSelection();

  resetSoloUndoStack();
  state.shownCompletionEventId = "";
  state.selectedIndex = null;
  state.activeDigit = null;
  state.sessions[selection.sessionKey] = createSession(selection.difficulty);
  state.sessions[selection.sessionKey].timerStartedAt = Date.now();
  state.feedback = isRankedSoloMode()
    ? `Ranked run restarted on ${difficultyLabels[selection.difficulty]} puzzle ${selection.puzzleIndex + 1}.`
    : `Restarted ${difficultyLabels[selection.difficulty]} puzzle ${selection.puzzleIndex + 1}.`;
  updateFeedback(state.feedback);
  saveState();
  closeWinModal();
  updateGameStateAfterBoardChange();
  renderControls();
  renderKeypad();
  renderBoard();

  if (isRankedSoloMode()) {
    void refreshRankedLeaderboard({ force: true });
  }
}

function resetSoloUndoStack() {
  state.soloUndoStack = [];
}

function requestRestartCurrentRound() {
  if (hasAuthoritativeMultiplayerRound()) {
    void requestRoomRestart(true);
    return;
  }

  restartSoloRound();
}

async function requestRoomUndo() {
  if (!state.roomId || !isAuthoritativeMultiplayerRoundActive()) {
    state.feedback = "No active multiplayer round to undo.";
    updateFeedback(state.feedback);
    return;
  }

  try {
    await roomSocketRequest("room:cell_undo", {
      roundId: state.activeRound.id,
      requestId: createRoomRequestId(),
      clientSeq: ++roomCellRequestSeq,
    });
    state.feedback = "Undid your last edit.";
    updateFeedback(state.feedback);
  } catch (error) {
    state.feedback = error.message || "Undo failed.";
    updateFeedback(state.feedback, "error");
  }
}

async function requestRoomRestart(vote) {
  if (!state.roomId || !state.activeRound.id) {
    state.feedback = "No active multiplayer round to restart.";
    updateFeedback(state.feedback);
    return;
  }

  try {
    await roomSocketRequest("room:restart_vote", {
      roundId: state.activeRound.id,
      requestId: createRoomRequestId(),
      clientSeq: ++roomCellRequestSeq,
      vote: vote !== false,
    });
  } catch (error) {
    state.feedback = error.message || "Restart vote failed.";
    updateFeedback(state.feedback, "error");
  }
}

function createCellContent(cell, index, options = {}) {
  const { activeDigitTone = null, digitCount = 9 } = options;
  const content = document.createElement("div");
  content.className = "cell-content";
  const heartEffect = isAuthoritativeMultiplayerRoundActive() ? getActiveRoundEffect(index, "coop_heart") : null;
  const isSelectedEmpty = index === state.selectedIndex && !cell.value && !cell.given && !hasCellDuel(cell);

  if (hasCellDuel(cell)) {
    const duelValues = document.createElement("div");
    duelValues.className = "cell-duel-values";

    ["A", "B"].forEach((operator) => {
      if (!cell.duel?.[operator]) {
        return;
      }

      const duelValue = document.createElement("span");
      duelValue.className = "cell-duel-value";
      duelValue.textContent = cell.duel[operator];

      duelValue.classList.add(operator === "B" ? "player-b" : "player-a");

        if (cell.duel[operator] === state.activeDigit) {
          duelValue.classList.add("matched-digit");

          if (activeDigitTone) {
            duelValue.classList.add(activeDigitTone);
          }
        }

      duelValues.appendChild(duelValue);
    });

    content.appendChild(duelValues);
    return content;
  }

  if (cell.value) {
    const value = document.createElement("span");
    value.className = "cell-value";
    value.textContent = cell.value;

    if ((cell.harmonyAt && cell.harmonyDigit === cell.value) || (heartEffect && heartEffect.digit === cell.value)) {
      value.classList.add("harmony");
    }

    if (cell.owner === "A" || cell.owner === "B") {
      value.classList.add(cell.owner === "B" ? "player-b" : "player-a");
    }

    if (isVersusMode() && cell.claimCorrect === false) {
      value.classList.add("wrong-claim");
    }

    if (cell.value === state.activeDigit) {
      value.classList.add("matched-digit");

      if (activeDigitTone) {
        value.classList.add(activeDigitTone);
      }
    }

      if (cell.peerEdited) {
        value.classList.add("peer-edited");
      }

    content.appendChild(value);
    return content;
  }

  if (Object.keys(cell.notes).length === 0 && !isSelectedEmpty) {
    return content;
  }

  const notesGrid = document.createElement("div");
  notesGrid.className = `notes-grid notes-grid-${digitCount}`;

  for (let digit = 1; digit <= digitCount; digit += 1) {
    const key = String(digit);
    const owner = cell.notes[key];
    const note = document.createElement("span");

    note.className = "note note-slot";
    note.dataset.noteDigit = key;
    // Candidate digits are opt-in: a note slot only shows the digit the player actually marked.
    // Unmarked slots stay empty (but clickable) so Notes can never read as real board values.
    note.textContent = owner ? key : "";
    note.setAttribute("aria-label", `Note ${key}`);
    note.classList.toggle("filled", Boolean(owner));

    if (owner === "A" || owner === "B") {
      note.classList.add(owner === "B" ? "player-b" : "player-a");
    }

    notesGrid.appendChild(note);
  }

  content.appendChild(notesGrid);
  return content;
}

function renderBoard() {
  const session = getCurrentSession();
  const spec = getSessionBoardSpec(session);
  const { size, digits, boxRows, boxCols } = spec;
  const { conflictIndexes } = getConflictSummary(session.cells);
  const relatedIndexes =
    state.selectedIndex === null ? new Set() : getRelatedIndexes(state.selectedIndex, size);
  const matchedDigitIndexes = getMatchedDigitIndexes(session.cells);
  const activeDigitTone = getActiveDigitTone(session.cells);

  // The grid geometry rides on data attributes so the stylesheet can size the columns/rows and draw
  // the thick box rules for whichever board is showing, without a per-size stylesheet branch.
  boardElement.dataset.boardSize = String(size);
  boardElement.style.setProperty("--board-size", String(size));
  boardElement.style.setProperty("--box-rows", String(size / boxRows));
  boardElement.style.setProperty("--box-cols", String(size / boxCols));
  boardElement.setAttribute("aria-label", `${size}x${size} Sudoku board`);
  boardElement.innerHTML = "";

  session.cells.forEach((cell, index) => {
    const button = document.createElement("button");
    const row = Math.floor(index / size);
    const col = index % size;

    button.type = "button";
    button.className = "cell";
    button.dataset.index = String(index);
    button.dataset.row = String(row);
    button.dataset.col = String(col);
    // The thick box rules are drawn from these edges instead of `nth-child`, so they line up for any
    // box shape (2×2, 2×3, 3×3) the board spec supports.
    button.dataset.boxRight = (col + 1) % boxCols === 0 && col + 1 < size ? "true" : "false";
    button.dataset.boxBottom = (row + 1) % boxRows === 0 && row + 1 < size ? "true" : "false";
    button.setAttribute("aria-label", `Cell ${row + 1},${col + 1}`);

    if (cell.given) {
      button.classList.add("given");
    }

    if (cell.value && (cell.owner === "A" || cell.owner === "B")) {
      button.classList.add(cell.owner === "B" ? "player-b" : "player-a");
    }

    if (isVersusMode() && cell.claimCorrect === false) {
      button.classList.add("wrong-claim");
    }

    if (index === state.selectedIndex) {
      button.classList.add("selected");
    } else if (relatedIndexes.has(index)) {
      button.classList.add("related");
    }

      if (matchedDigitIndexes.has(index)) {
        button.classList.add("matched-digit-cell");
      }

    if (conflictIndexes.has(index)) {
      button.classList.add("conflict");
    }

    if (!isSessionInteractive(session)) {
      button.classList.add("paused");
      button.setAttribute("aria-disabled", "true");
    }

    // A Freeze-Locked square is frozen by the server, not by the pause state, so it is blocked on its
    // own — the rest of the board stays playable while the frost holds.
    if (isArcadeActive() && isCellArcadeLocked(index)) {
      button.classList.add("arcade-frozen");
      button.setAttribute("aria-disabled", "true");
    }

    if (hasCellDuel(cell)) {
      button.classList.add("dual-value");
    }

    if (state.explodingCells[getCellKey(index, session)]) {
      button.classList.add("exploding");
    }

    const heartEffect = isAuthoritativeMultiplayerRoundActive() ? getActiveRoundEffect(index, "coop_heart") : null;
    const clashEffect = isAuthoritativeMultiplayerRoundActive() ? getActiveRoundEffect(index, "coop_clash") : null;
    const versusContestEffect = isAuthoritativeMultiplayerRoundActive() ? getActiveRoundEffect(index, "versus_contest") : null;

      button.appendChild(createCellContent(cell, index, { activeDigitTone, digitCount: digits }));

    if (state.explodingCells[getCellKey(index, session)]) {
      const explosion = document.createElement("span");
      explosion.className = "cell-explosion";
      explosion.textContent = "💥";
      button.appendChild(explosion);
    }

    if (state.heartCelebrations[getCellKey(index, session)]) {
      const heart = document.createElement("span");
      heart.className = "cell-heart";
      heart.textContent = "💖";
      button.appendChild(heart);
    }

    if (heartEffect) {
      const heart = document.createElement("span");
      heart.className = "cell-heart";
      heart.textContent = "💖";
      button.appendChild(heart);
    }

    if (clashEffect) {
      const clash = document.createElement("span");
      clash.className = "cell-clash";
      clash.textContent = "⚡";
      button.appendChild(clash);
    }

    if (versusContestEffect) {
      const victory = document.createElement("span");
      victory.className = "cell-versus-peace";
      victory.textContent = "✌️";
      victory.setAttribute("aria-hidden", "true");
      button.appendChild(victory);

      const bomb = document.createElement("span");
      bomb.className = "cell-versus-bomb";
      bomb.textContent = "💣";
      bomb.setAttribute("aria-hidden", "true");
      button.appendChild(bomb);
    }

    boardElement.appendChild(button);
  });

  updateGameStateAfterBoardChange();
  renderKeypad();
  renderArcadePanel();
  // The rail takes the layout the moment a Classic race with a rival opens and keeps it until the
  // player leaves the room, so Solo and Co-op stay single-column and a Versus board never changes
  // size between the waiting screen, the live round and the result card. The body flag mirrors it
  // for the stylesheet, which cannot read the class on a narrow layout without a descendant query.
  const railed = isVersusRailActive();
  boardPanel?.classList.toggle("board-panel--railed", railed);
  document.body.dataset.versusRail = railed ? "true" : "false";
  renderOpponentMiniBoard();
}

function setEntryMode(mode) {
  state.entryMode = mode;
  renderControls();
}

function setActiveDigit(digit) {
  state.activeDigit = digit;
  renderKeypad();
  renderBoard();
}

function updateCellValue(index, nextValue) {
  syncSharedStateFromStorage();

  if (isAuthoritativeMultiplayerRoundActive()) {
    void submitAuthoritativeCellChange(index, {
      action: nextValue ? "set" : "clear",
      digit: nextValue,
    }).catch((error) => {
      state.feedback = error.message || "Failed to submit cell.";
      updateFeedback(state.feedback);
    });
    return;
  }

  const session = getCurrentSession();
  const cell = session.cells[index];
  const now = Date.now();

  if (!cell || cell.given) {
    return;
  }

  if (isVersusMode()) {
    if (!nextValue || isFilledClaimCell(cell) || hasCellDuel(cell)) {
      return;
    }

    const solution = getPuzzleSolution(session.difficulty, session.puzzleId);
    const isCorrect = solution[index] === nextValue;
    cell.value = nextValue;
    cell.owner = state.operator;
    cell.peerEdited = false;
    cell.claimCorrect = isCorrect;
    cell.duel = null;
    cell.harmonyAt = null;
    cell.harmonyDigit = null;
    cell.lastMoveAt = now;
    cell.lastMoveBy = state.operator;
    cell.notes = {};

    saveState();
    renderBoard();
    return;
  }

  const beforeSnapshot = snapshotSoloCell(cell);

  if (!nextValue) {
    cell.value = "";
    cell.owner = null;
    cell.peerEdited = false;
    cell.claimCorrect = null;
    cell.duel = null;
    cell.harmonyAt = null;
    cell.harmonyDigit = null;
    cell.lastMoveAt = now;
    cell.lastMoveBy = state.operator;
  } else {
    const currentOwner = getSingleValueOwner(cell);
    const wasPeerEdited =
      currentOwner &&
      currentOwner !== state.operator &&
      cell.value &&
      cell.value !== nextValue;
    const isRecentForeignMove =
      currentOwner &&
      currentOwner !== state.operator &&
      cell.lastMoveAt &&
      now - cell.lastMoveAt <= SIMULTANEOUS_INPUT_WINDOW_MS;

    if (isRecentForeignMove && cell.value !== nextValue) {
      cell.duel = {
        [currentOwner]: cell.value,
        [state.operator]: nextValue,
      };
      cell.value = "";
      cell.owner = null;
      cell.peerEdited = false;
      cell.claimCorrect = null;
      cell.notes = {};
      cell.harmonyAt = null;
      cell.harmonyDigit = null;
      cell.lastMoveAt = now;
      cell.lastMoveBy = state.operator;
      clearPeerNotesForDigit(session.cells, index, cell.duel[currentOwner]);
      clearPeerNotesForDigit(session.cells, index, nextValue);
    } else if (isRecentForeignMove && cell.value === nextValue) {
      const delta = Math.max(0, now - cell.lastMoveAt);

      if (delta <= HEART_TIE_WINDOW_MS) {
        cell.value = nextValue;
        cell.owner = null;
        cell.peerEdited = false;
        cell.claimCorrect = null;
        cell.duel = null;
        cell.notes = {};
        cell.harmonyAt = now;
        cell.harmonyDigit = nextValue;
        cell.lastMoveAt = now;
        cell.lastMoveBy = state.operator;
        clearPeerNotesForDigit(session.cells, index, nextValue);
        triggerCellHeart(index, session, now);
      } else {
        triggerCellExplosion(index, session);
        renderBoard();
        return;
      }
    } else {
      cell.value = nextValue;
      cell.owner = state.operator;
      cell.peerEdited = Boolean(wasPeerEdited);
      cell.claimCorrect = null;
      cell.duel = null;
      cell.harmonyAt = null;
      cell.harmonyDigit = null;
      cell.lastMoveAt = now;
      cell.lastMoveBy = state.operator;
      cell.notes = {};
      clearPeerNotesForDigit(session.cells, index, nextValue);
    }
  }

  recordSoloUndoEntry({ cellIndex: index, before: beforeSnapshot, after: snapshotSoloCell(cell) });

  saveState();
  renderBoard();
}

function toggleCellNote(index, digit) {
  syncSharedStateFromStorage();

  if (isAuthoritativeMultiplayerRoundActive()) {
    void submitAuthoritativeCellChange(index, {
      action: "note_toggle",
      digit,
    }).catch((error) => {
      state.feedback = error.message || "Failed to update notes.";
      updateFeedback(state.feedback);
    });
    return;
  }

  const session = getCurrentSession();
  const cell = session.cells[index];

  if (isVersusMode() || !cell || cell.given || cell.value || hasCellDuel(cell)) {
    return;
  }

  const beforeSnapshot = snapshotSoloCell(cell);

  if (cell.notes[digit]) {
    delete cell.notes[digit];
  } else {
    cell.notes[digit] = state.operator;
  }

  recordSoloUndoEntry({ cellIndex: index, before: beforeSnapshot, after: snapshotSoloCell(cell) });

  saveState();
  renderBoard();
}

function clearCell(index) {
  syncSharedStateFromStorage();

  // A Freeze-Lock square refuses erasure for the same reason it refuses entry: the server holds the
  // frost, so a local clear would only bounce off the authoritative round.
  if (isCellArcadeLocked(index)) {
    return;
  }

  if (isAuthoritativeMultiplayerRoundActive()) {
    void submitAuthoritativeCellChange(index, {
      action: "clear",
    }).catch((error) => {
      state.feedback = error.message || "Failed to clear cell.";
      updateFeedback(state.feedback, "error");
    });
    return;
  }

  const session = getCurrentSession();
  const cell = session.cells[index];

  if (isVersusMode() || !cell || cell.given) {
    return;
  }

  const beforeSnapshot = snapshotSoloCell(cell);

  if (cell.value) {
    cell.value = "";
    cell.owner = null;
    cell.peerEdited = false;
    cell.claimCorrect = null;
  } else if (hasCellDuel(cell)) {
    cell.duel = null;
  } else {
    cell.notes = {};
  }

  cell.harmonyAt = null;
  cell.harmonyDigit = null;
  cell.lastMoveAt = Date.now();
  cell.lastMoveBy = state.operator;
  recordSoloUndoEntry({ cellIndex: index, before: beforeSnapshot, after: snapshotSoloCell(cell) });

  saveState();
  renderBoard();
}

function applyDigitInput(digit) {
  syncSharedStateFromStorage();

  if (isDigitCompleted(digit)) {
    return;
  }

  setActiveDigit(digit);

  if (state.selectedIndex === null) {
    return;
  }

  const session = getCurrentSession();
  const cell = session.cells[state.selectedIndex];

  if (!cell || cell.given || (isVersusMode() && cell.locked) || isCellArcadeLocked(state.selectedIndex)) {
    return;
  }

  if (state.entryMode === "note" && !cell.value) {
    toggleCellNote(state.selectedIndex, digit);
    return;
  }

  updateCellValue(state.selectedIndex, digit);
}

function handleBoardClick(event) {
  if (!isSessionInteractive()) {
    return;
  }

  const noteTarget = event.target.closest(".note-slot");

  if (noteTarget) {
    const cellTarget = noteTarget.closest(".cell");

    if (!cellTarget) {
      return;
    }

    const index = Number(cellTarget.dataset.index);
    const session = getCurrentSession();
    const cell = session.cells[index];

    if (!cell || cell.given || cell.value || isCellArcadeLocked(index)) {
      return;
    }

    state.selectedIndex = index;
    toggleCellNote(index, noteTarget.dataset.noteDigit);
    return;
  }

  const target = event.target.closest(".cell");

  if (!target) {
    return;
  }

  state.selectedIndex = Number(target.dataset.index);

  const cell = getCurrentSession().cells[state.selectedIndex];

  if (cell.value) {
    state.activeDigit = cell.value;
  }

  renderKeypad();
  renderBoard();
}

function handleDifficultyClick(event) {
  if (!hasPlayableSeat()) {
    return;
  }

  const currentSession = getCurrentSession();
  const button = event.target.closest("[data-difficulty]");

  if (!button) {
    return;
  }

  if (!canSwitchPuzzle(currentSession)) {
    return;
  }

  state.difficulty = button.dataset.difficulty;
  state.selectedIndex = null;
  state.activeDigit = null;
  ensureSession(state.difficulty);
  saveState();
  updateGameStateAfterBoardChange();
  if (isRankedSoloMode()) {
    void refreshRankedLeaderboard({ force: true });
  }
  renderControls();
  renderKeypad();
  renderBoard();
}

function handleNewPuzzleClick() {
  if (!hasPlayableSeat()) {
    return;
  }

  const currentSession = getCurrentSession();

  if (!canSwitchPuzzle(currentSession)) {
    return;
  }

  const puzzles = getDailyPuzzleConfigs(state.difficulty);
  const currentIndex = state.puzzleIndexes[state.difficulty] ?? 0;

  state.puzzleIndexes[state.difficulty] = (currentIndex + 1) % puzzles.length;
  state.selectedIndex = null;
  state.activeDigit = null;
  ensureSession(state.difficulty);
  saveState();
  updateGameStateAfterBoardChange();
  if (isRankedSoloMode()) {
    void refreshRankedLeaderboard({ force: true });
  }
  renderControls();
  renderKeypad();
  renderBoard();
}

async function handleStartGameClick() {
  if (!hasPlayableSeat() || !state.operator) {
    return;
  }

  if (isRankedSoloMode() && !hasRankedPlayerName()) {
    openRankedProfileModal();
    return;
  }

  let currentSession = getCurrentSession();
  const shouldAdvanceToNextRound = currentSession.hasWon;
  const shouldResumeSavedSession = isResumableSession(currentSession) && !isCurrentRoundStarted(currentSession);

  if (isCurrentRoundStarted(currentSession) && !currentSession.hasWon) {
    toggleTimerPause();
    return;
  }

  if (shouldAdvanceToNextRound && isCompletedAuthoritativeMultiplayerRound() && !isSinglePlayerMode()) {
    await refreshRoomSnapshot();
    currentSession = getCurrentSession();

    if (!isCompletedAuthoritativeMultiplayerRound()) {
      renderControls();
      renderKeypad();
      renderBoard();
      return;
    }

    if (!hasBothPlayersJoined()) {
      state.feedback = "Both players need to be in the room before the next round can be readied.";
      updateFeedback(state.feedback);
      renderControls();
      return;
    }

    const selection = getMultiplayerReadySelection(state.operator);

    if (!selection) {
      state.feedback = "No next-round puzzle is available right now.";
      updateFeedback(state.feedback, "error");
      renderControls();
      return;
    }

    state.selectedIndex = null;
    state.activeDigit = null;

    if (!isReadyForSelection(state.operator, selection)) {
      await updateRoomReadySelection(selection);
      if (isAuthoritativeMultiplayerRoundActive() || isCurrentRoundStarted(getCurrentSession())) {
        renderControls();
        renderKeypad();
        renderBoard();
        return;
      }

      state.feedback = isVersusMode()
        ? "Next round ready locked. Waiting for the other player to confirm the same puzzle before the match starts."
        : "Next round ready locked. Waiting for the other player to confirm the same puzzle.";
      updateFeedback(state.feedback);
      renderControls();
      renderKeypad();
      renderBoard();
      return;
    }

    if (getReadyCountForSelection(selection) < 2) {
      await updateRoomReadySelection(null);
      state.feedback = "Next round ready cleared. Pick your puzzle and press Ready again when both players agree.";
      updateFeedback(state.feedback);
      renderControls();
      renderKeypad();
      renderBoard();
      return;
    }

    state.feedback = "Both players are locked in. Waiting for the server to start the next round...";
    updateFeedback(state.feedback);
    renderControls();
    renderKeypad();
    renderBoard();
    return;
  }

  if (shouldAdvanceToNextRound) {
    const puzzles = getDailyPuzzleConfigs(state.difficulty);
    const currentIndex = state.puzzleIndexes[state.difficulty] ?? 0;
    state.puzzleIndexes[state.difficulty] = (currentIndex + 1) % puzzles.length;
    state.selectedIndex = null;
    state.activeDigit = null;
    resetCurrentRoundGate();
    const nextSelection = getCurrentSelection();
    state.sessions[nextSelection.sessionKey] = createSession(nextSelection.difficulty);
    currentSession = state.sessions[nextSelection.sessionKey];
  }

  if (shouldResumeSavedSession) {
    currentSession.timerStartedAt = Date.now();
    currentSession.isPaused = false;
    state.gameStart.startedSessionKey = getSessionKey(currentSession.difficulty, currentSession.puzzleId);
    state.feedback = isVersusMode()
      ? "Saved versus match resumed."
      : isRankedSoloMode()
        ? "Saved ranked run resumed."
        : "Saved puzzle resumed.";
    updateFeedback(state.feedback);
    saveState();
    updateGameStateAfterBoardChange();
    renderControls();
    renderKeypad();
    renderBoard();
    return;
  }

  if (isSinglePlayerMode()) {
    const selection = getCurrentSelection();

    state.gameStart.readyBy.A = selection;
    state.gameStart.readyBy.B = null;
    state.selectedIndex = null;
    state.activeDigit = null;
    state.sessions[selection.sessionKey] = createSession(selection.difficulty);
    state.sessions[selection.sessionKey].timerStartedAt = Date.now();
    state.gameStart.startedSessionKey = selection.sessionKey;
    state.feedback = isRankedSoloMode()
      ? `Ranked run started on ${difficultyLabels[selection.difficulty]} puzzle ${selection.puzzleIndex + 1}.`
      : `Solo round started on ${difficultyLabels[selection.difficulty]} puzzle ${selection.puzzleIndex + 1}.`;
    updateFeedback(state.feedback);
    saveState();
    if (isRankedSoloMode()) {
      void refreshRankedLeaderboard({ force: true });
    }
    updateGameStateAfterBoardChange();
    renderControls();
    renderKeypad();
    renderBoard();
    return;
  }

  await refreshRoomSnapshot();
  currentSession = getCurrentSession();

  if (isCurrentRoundStarted(currentSession) && !currentSession.hasWon) {
    renderControls();
    renderKeypad();
    renderBoard();
    return;
  }

  if (!hasBothPlayersJoined()) {
    state.feedback = state.roomId
      ? "Both Player A and Player B need to be in the room before the game can start."
      : isVersusMode()
        ? "Open Room Lobby first and join a versus room before starting."
        : "Open Room Lobby first and join a co-op room before starting.";
    updateFeedback(state.feedback);
    renderControls();
    return;
  }

  const selection = getCurrentSelection();
  state.selectedIndex = null;
  state.activeDigit = null;

  if (!isReadyForCurrentSelection(state.operator)) {
    await updateRoomReadySelection(selection);
    if (isAuthoritativeMultiplayerRoundActive() || isCurrentRoundStarted(getCurrentSession())) {
      renderControls();
      renderKeypad();
      renderBoard();
      return;
    }

    state.feedback = isVersusMode()
      ? "Ready locked. Waiting for the other player to confirm the same puzzle before the match starts."
      : "Ready locked. Waiting for the other player to confirm the same puzzle.";
    updateFeedback(state.feedback);
    renderControls();
    renderKeypad();
    renderBoard();
    return;
  }

  if (!hasBothPlayersReady()) {
    await updateRoomReadySelection(null);
    state.feedback = "Ready cleared. Pick your puzzle and press Ready again when both players agree.";
    updateFeedback(state.feedback);
    renderControls();
    renderKeypad();
    renderBoard();
    return;
  }

    state.feedback = "Both players are locked in. Waiting for the server to start the round...";
  updateFeedback(state.feedback);
  renderControls();
  renderKeypad();
  renderBoard();
}

function handleOperatorClick(event) {
  event.preventDefault();
}

function handleThemeClick(event) {
  if (!themeControls) {
    return;
  }

  const effectsButton = event.target.closest("[data-vvip-effects]");

  if (effectsButton) {
    const controller = getVvipController();
    controller?.setEffects(effectsButton.dataset.vvipEffects !== "on");
    renderThemeControls();
    return;
  }

  const roomButton = event.target.closest("[data-room-enter]");

  if (roomButton) {
    // Entering a dream room only repaints the local skin and returns to the board. Game mode,
    // puzzle, timer, score, notes and the multiplayer socket are intentionally left untouched.
    applyVipTheme(roomButton.dataset.roomEnter);
    writePreferredVipTheme(state.vipTheme);
    renderVvipRoomCards();
    renderThemeControls();
    renderBoard();
    closeVvipRoomsView();
    return;
  }

  const button = event.target.closest("[data-theme]");

  if (!button) {
    return;
  }

  applyVipTheme(button.dataset.theme);
  writePreferredVipTheme(state.vipTheme);
  renderVvipRoomCards();
  renderThemeControls();
  renderControls();
  renderBoard();
}

function handleOpenVvipRoomsClick() {
  openVvipRoomsView();
}

function handleCloseVvipRoomsClick() {
  closeVvipRoomsView();
}

function handleVvipRoomsViewClick(event) {
  if (event.target === vvipRoomsView) {
    closeVvipRoomsView();
  }
}

function handleStorageSync(event) {
  if (!isSinglePlayerMode()) {
    return;
  }

  if (event.key !== getActiveStateStorageKey()) {
    return;
  }

  const previousEntryMode = state.entryMode;

  loadState();
  updateRoomAssignment();
  syncHarmonyEffects();
  state.entryMode = previousEntryMode;
  state.selectedIndex = null;
  state.activeDigit = null;
  renderControls();
  renderKeypad();
  renderBoard();

  if (isRankedSoloMode()) {
    void refreshRankedLeaderboard({ force: true });
  }
}

function toggleTimerPause() {
  if (!hasPlayableSeat()) {
    return;
  }

  const session = getCurrentSession();

  if (!isCurrentRoundStarted(session) || session.hasWon) {
    return;
  }

  if (session.isPaused) {
    session.isPaused = false;
    session.timerStartedAt = Date.now();
  } else {
    session.elapsedSeconds = getElapsedSeconds(session);
    session.timerStartedAt = null;
    session.isPaused = true;
    state.selectedIndex = null;
    state.activeDigit = null;
  }

  saveState();
  updateGameStateAfterBoardChange();
  renderControls();
  renderKeypad();
  renderBoard();
}

function handleEntryModeClick(event) {
  const button = event.target.closest("[data-entry-mode]");

  if (!button) {
    return;
  }

  setEntryMode(button.dataset.entryMode);
}

function handleKeypadClick(event) {
  const button = event.target.closest(".keypad-button");

  if (!button) {
    return;
  }

  if (button.dataset.action === "undo") {
    applySoloUndo();
    return;
  }

  if (button.dataset.action === "restart") {
    requestRestartCurrentRound();
    return;
  }

  if (!isSessionInteractive()) {
    return;
  }

  if (button.dataset.action === "erase") {
    if (state.selectedIndex !== null) {
      clearCell(state.selectedIndex);
    }
    return;
  }

  const value = button.dataset.value;

  if (!value) {
    return;
  }

  applyDigitInput(value);
}

function handleKeyboardInput(event) {
  // The butterfly and the snowflake are layers over the live Classic board and own the keyboard
  // while they are up. Their own listeners already handle the digits; bailing here is what keeps a
  // 1-9 or a Space from being applied to the Classic cell hidden underneath.
  if (isShapeShiftViewOpen() || isShapeEchoViewOpen()) {
    return;
  }

  if (event.code === "Space" && !event.repeat) {
    event.preventDefault();
    toggleTimerPause();
    return;
  }

  if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "z") {
    event.preventDefault();
    applySoloUndo();
    return;
  }

  if (!isSessionInteractive()) {
    if (event.key === "Escape") {
      state.activeDigit = null;
      renderKeypad();
      renderBoard();
    }
    return;
  }

  if (event.shiftKey && /^[1-9]$/.test(event.key) && state.selectedIndex !== null) {
    const session = getCurrentSession();
    const cell = session.cells[state.selectedIndex];

    if (cell && !cell.given && !cell.value && !cell.locked) {
      toggleCellNote(state.selectedIndex, event.key);
    }
    return;
  }

  // Classic Arcade hotkeys: 1 Ink Bomb, 2 Earthquake, 3 Freeze Lock, 4 Shield. The 1-9 row is still
  // how cells are filled, so the power-ups only claim the key while no cell is selected — picking a
  // cell (or Shift+digit for a note) keeps the full number row intact.
  if (
    isArcadeActive()
    && state.selectedIndex === null
    && !event.ctrlKey
    && !event.metaKey
    && !event.altKey
    && /^[1-4]$/.test(event.key)
  ) {
    event.preventDefault();
    void castArcadeTool(ARCADE_TOOLS[Number(event.key) - 1]);
    return;
  }

  // The letter row casts the same four tools and, because Q/W/E/R never collide with cell entry, it
  // works with a cell selected too. This is the shortcut the player reaches for mid-fill.
  if (
    isArcadeActive()
    && !event.ctrlKey
    && !event.metaKey
    && !event.altKey
    && !event.shiftKey
    && Object.prototype.hasOwnProperty.call(ARCADE_TOOL_HOTKEYS, String(event.key).toLowerCase())
  ) {
    event.preventDefault();
    void castArcadeTool(ARCADE_TOOL_HOTKEYS[String(event.key).toLowerCase()]);
    return;
  }

  if (/^[1-9]$/.test(event.key)) {
    applyDigitInput(event.key);
    return;
  }

  if (event.key === "Backspace" || event.key === "Delete" || event.key === "0") {
    if (state.selectedIndex !== null) {
      clearCell(state.selectedIndex);
    }
    return;
  }

  if (event.key.toLowerCase() === "n") {
    setEntryMode(state.entryMode === "value" ? "note" : "value");
    return;
  }

  if (event.key === "Escape") {
    state.activeDigit = null;
    renderKeypad();
    renderBoard();
  }
}

function handleWinModalClose() {
  closeWinModal();
}

function handleWinModalClick(event) {
  if (event.target === winModal) {
    closeWinModal();
  }
}

function handleRankedChangeNameClick() {
  openRankedProfileModal();
}

function handleRankedProfileCancelClick() {
  closeRankedProfileModal();

  if (!hasRankedPlayerName() && isRankedSoloMode()) {
    resetRoomStateForModeSelection();
  }
}

function handleRankedProfileSaveClick() {
  const nextName = sanitizeRankedPlayerName(rankedPlayerNameInput?.value || "");

  if (!nextName) {
    state.ranked.status = "Enter your name before starting a ranked run.";
    renderRankedPanel();
    rankedPlayerNameInput?.focus();
    return;
  }

  state.ranked.playerName = nextName;
  state.ranked.playerEntry = null;
  state.ranked.playerRank = null;
  state.ranked.totalEntries = 0;
  state.ranked.liveElapsedSeconds = null;
  writeStoredRankedPlayerName(nextName);
  closeRankedProfileModal();
  renderControls();
  void refreshRankedLeaderboard({ force: true });
}

function handleRankedProfileModalClick(event) {
  if (event.target === rankedProfileModal) {
    handleRankedProfileCancelClick();
  }
}

function handleControlsPanelClick(event) {
  if (event.target === controlDrawerBackdrop) {
    closeControlsDrawer();
  }
}

// One room action at a time. Every room entrance — Create, Quick Match, Join by Code, the resumed
// post-authorization request — runs through `runRoomAction`, and a second click while the first is
// still waiting on the socket used to emit a second `room:create` / `room:auto_join`. The server
// answered both, so one player ended up holding two rooms. The flag makes the repeat a no-op
// instead of a second request.
let roomActionInFlight = false;

async function runRoomAction(action) {
  if (roomActionInFlight) {
    return;
  }

  roomActionInFlight = true;

  try {
    state.lastRoomError = "";
    renderRoomHub();
    await action();
    renderRoomHub();
  } catch (error) {
    // A failure is an answer. Dropping the record here is what stops a failed attempt from being
    // replayed later as a real room: retrying stays a deliberate act by the player.
    clearRoomActionIntent();
    state.lastRoomError = error.message || "Room action failed.";
    updateSyncStatus("Offline");
    renderRoomHub();
  } finally {
    roomActionInFlight = false;
  }
}

function handleOpenRoomHubClick() {
  state.roomCreateLinkReady = false;
  setRoomHubView("entry");
  setRoomHubJoinTab("code");
  openRoomHubModal();
  renderRoomHub();
}

async function handleCopyRoomLinkClick() {
  await runRoomAction(async () => {
    await copyInviteLink();
    state.lastRoomError = "Invite link copied.";
  });
}

function handleRoomHubBackClick() {
  state.roomCreateLinkReady = false;
  setRoomHubView("entry");
  setRoomHubJoinTab("code");
  renderRoomHub();
}

function handleRoomHubEnterCreateClick() {
  state.lastRoomError = "";
  state.roomCreateLinkReady = false;
  setRoomHubView("create");
  renderRoomHub();
}

function handleRoomJoinAutoClick() {
  void runRoomAction(async () => {
    if (isDiscordVoiceChannelContext()) {
      await joinDiscordAutoRoom();
    } else {
      await quickMatchRoom();
    }

    if (routeRoomEntryToLobby()) {
      return;
    }

    closeRoomHubModal();
  });
}

function handleRoomJoinByCodeClick() {
  void runRoomAction(async () => {
    const roomCode = String(roomJoinCodeInput?.value || "").trim();
    const password = String(roomJoinPasswordInput?.value || "").trim();

    if (!roomCode) {
      throw new Error("Room name is required.");
    }

    if (!isValidManualRoomName(roomCode)) {
      throw new Error("Room name is invalid. Use letters and numbers, like 7, a7, or b12.");
    }

    await joinManualRoomByCode(roomCode, password);

    if (routeRoomEntryToLobby()) {
      return;
    }

    closeRoomHubModal();
  });
}

function handleRoomJoinByLinkClick() {
  void runRoomAction(async () => {
    const inviteLink = String(roomJoinLinkInput?.value || "").trim();
    const invite = parseInviteLink(inviteLink);
    roomJoinCodeInput.value = invite.roomCode;
    roomJoinPasswordInput.value = invite.password;
    await joinManualRoomByCode(invite.roomCode, invite.password);

    if (routeRoomEntryToLobby()) {
      return;
    }

    closeRoomHubModal();
  });
}

function handleRoomCreateClick() {
  void runRoomAction(async () => {
    state.roomCreateLinkReady = false;
    const roomName = String(roomCreateNameInput?.value || "").trim();

    if (!roomName) {
      throw new Error("Room name is required. Use letters and numbers, like 7, a7, or b12.");
    }

    if (!isValidManualRoomName(roomName)) {
      throw new Error("Room name is invalid. Use letters and numbers, like 7, a7, or b12.");
    }

    await createManualRoom({
      source: state.runtime.kind === "discord" ? "discord" : "web",
      kind: "manual",
      roomName,
      password: roomCreatePasswordInput?.value || "",
    });

    if (routeRoomEntryToLobby()) {
      return;
    }

    closeRoomHubModal();
  });
}

function handleRoomCreateLinkClick() {
  void runRoomAction(async () => {
    await createManualRoom({
      source: state.runtime.kind === "discord" ? "discord" : "web",
      kind: "manual",
      roomName: "",
      autoRoomName: true,
      password: "",
    });
    state.lastRoomError = "";
    state.roomCreateLinkReady = true;
    setRoomHubView("create");
    renderRoomHub();
  });
}

/**
 * Marks the difficulty chip that matches the remembered pick, so the chooser opens showing the
 * current choice instead of a blank slate.
 */
function syncAiDifficultySelection() {
  aiDifficultyButtons.forEach((button) => {
    const active = button.dataset.aiDifficulty === state.aiDifficulty;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", active ? "true" : "false");
  });
}

function openAiDifficultyModal() {
  if (!aiDifficultyModal) {
    // A document without the chooser (an older host page) still gets a working VS AI game on the
    // remembered difficulty rather than a dead button.
    launchRoomVsBot();
    return;
  }

  applyAiSetupI18n();
  syncAiDifficultySelection();
  aiDifficultyModal.classList.remove("hidden");
  aiDifficultyModal.setAttribute("aria-hidden", "false");
}

function closeAiDifficultyModal() {
  if (!aiDifficultyModal) {
    return;
  }

  aiDifficultyModal.classList.add("hidden");
  aiDifficultyModal.setAttribute("aria-hidden", "true");
}

// A chip in the chooser only records its own pick; the match itself starts on the chooser's Play
// button, so the difficulty is settled in the one dialog before the room is created.
function handleAiDifficultyChoice(event) {
  const value = event.currentTarget?.dataset.aiDifficulty;

  if (!AI_DIFFICULTIES.includes(value)) {
    return;
  }

  state.aiDifficulty = writeStoredAiDifficulty(value);
  syncAiDifficultySelection();
}

function handleAiSetupConfirm() {
  state.aiDifficulty = writeStoredAiDifficulty(state.aiDifficulty);
  closeAiDifficultyModal();
  launchRoomVsBot();
}

function handleAiDifficultyModalClick(event) {
  if (event.target === aiDifficultyModal) {
    closeAiDifficultyModal();
  }
}

// The VS AI entrance opens the difficulty chooser first; the actual room is only created once a
// difficulty is confirmed.
function handleRoomVsBotClick() {
  openAiDifficultyModal();
}

/**
 * Creates the bot room on the chosen difficulty. Split out of `handleRoomVsBotClick` so the chooser
 * can call it after the player picks — the room is not created until a difficulty is confirmed.
 */
function launchRoomVsBot() {
  void runRoomAction(async () => {
    state.roomCreateLinkReady = false;
    state.lastRoomError = "";
    // The server seats a synthetic Kali AI in the second seat, so the Arcade duel runs end to end
    // with one human. This is the solo-testing and storefront-review route.
    await createManualRoom({
      source: state.runtime.kind === "discord" ? "discord" : "web",
      kind: "bot",
      roomName: "",
      autoRoomName: true,
      password: "",
      bot: true,
      aiDifficulty: state.aiDifficulty,
    });

    if (routeRoomEntryToLobby()) {
      return;
    }

    closeRoomHubModal();
  });
}

function handleEnterCreatedRoomClick() {
  state.roomCreateLinkReady = false;
  state.lastRoomError = "";

  if (routeRoomEntryToLobby()) {
    return;
  }

  closeRoomHubModal();
  renderRoomHub();
}

function releaseRoomSeatOnUnload() {
  if (!state.roomId || !isRoomMultiplayerMode()) {
    return;
  }

  roomReconnectPending = false;

  if (roomSocket) {
    roomSocket.disconnect();
  }
}

/**
 * Releases this player's seat through the room protocol.
 *
 * This is the only place a `room:leave` is emitted. Two Exit clicks in quick succession share the
 * one in-flight request, so a seat is never released twice.
 */
async function leaveCurrentRoom() {
  if (!state.roomId || !isRoomMultiplayerMode()) {
    return;
  }

  if (!pendingRoomLeave) {
    pendingRoomLeave = roomSocketRequest("room:leave").finally(() => {
      pendingRoomLeave = null;
    });
  }

  await pendingRoomLeave;
}

/**
 * Drops every piece of state that belongs to one specific room — nothing here belongs to the visual
 * theme or to a single-player round.
 *
 * Shared by "leave the room and pick a new mode" and by a mode switch that leaves a room-bound mode,
 * so neither carries a room id, its seats, the local operator or the authoritative round into the
 * next mode.
 */
function clearMultiplayerRoomBinding() {
  disconnectRoomEventStream();
  stopRoomHeartbeat();
  // A room that is gone has no AI-fill countdown either; leaving the ticker alive would repaint a
  // lobby that is no longer showing.
  stopRoomMatchAiFillTicker();
  state.roomMatchAiFillAt = 0;
  resetCurrentRoundGate();
  clearRoomActionIntent();
  sharedRevision = 0;
  roomCellRequestSeq = 0;
  state.roomProtocolVersion = 0;
  state.roomId = "";
  state.roomCode = "";
  state.roomName = "";
  state.roomType = "";
  state.roomSource = "";
  state.roomInviteUrl = "";
  state.roomCreateLinkReady = false;
  state.roomPassword = "";
  state.roomJoinMode = "";
  state.lastRoomError = "";
  state.roomHubView = "entry";
  state.roomRoster = [];
  state.roomSeats = normalizeRoomSeats();
  resetActiveRoundState();
  state.operator = null;
  state.selectedIndex = null;
  state.activeDigit = null;
  writeStoredOperator(null);
  removeSessionValue(ROOM_CONTEXT_KEY);
  removeSessionValue(ROOM_NAV_INTENT_KEY);
  closeRoomHubModal();
}

function resetRoomStateForModeSelection() {
  clearMultiplayerRoomBinding();
  resetCurrentSelectionSession();
  state.gameMode = null;
  clearStoredGameMode();
  closeRankedProfileModal();
  closeControlsDrawer();
  saveState();
  updateSyncStatus("Choose Mode");
  syncPageLinksWithRoom();
  syncCurrentUrlWithRoom();
  updateGameStateAfterBoardChange();
  renderControls();
  renderRoomHub();
  renderKeypad();
  renderBoard();
  // Stepping out lands on the product's mode-selection surface, which is the Universe lobby: the
  // old picker only remains as the lobby's own fallback (see `openUniverseHome()`).
  openUniverseHome();
}

/**
 * The product has exactly one Exit, so it has exactly one meaning: step out of whatever the player
 * is currently standing in.
 *
 *   - the Theme Rooms overlay is a look, not a room — closing it returns to the board underneath
 *     and never touches the room server or the socket;
 *   - a Co-op / Versus seat is released through the room protocol and then lands on that mode's own
 *     room picker — the mode is kept, so a room with one player in it stays a room and never turns
 *     into Solo on its own;
 *   - with no seat to release (Solo, Ranked, or a picker already showing) it is the explicit
 *     "back to Mode Selection" action.
 *
 * The VVIP theme and growth data belong to the look, so no branch here touches them.
 */
function handleExitToModeSelectClick() {
  void (async () => {
    if (isVvipRoomsViewOpen()) {
      closeVvipRoomsView();
      return;
    }

    if (isRoomMultiplayerMode() && state.roomId) {
      try {
        await leaveCurrentRoom();
      } catch (error) {
        // The server never confirmed the release, so the seat may still be taken. Keep the player on
        // the room they are actually still in instead of clearing the binding and pretending the
        // exit worked.
        state.lastRoomError = error.message || "Failed to leave the room.";
        updateSyncStatus("Offline");
        renderRoomHub();
        return;
      }

      clearMultiplayerRoomBinding();
      // The seat is released and the mode is kept; show the mode's own lobby and wait for a fresh
      // choice. Nothing on this path starts a request, so the exit can never be undone by a re-join.
      showRoomSelectionLobby();
      return;
    }

    resetRoomStateForModeSelection();
  })();
}

function handlePageLinkClick(event) {
  const link = event.currentTarget;

  if (!(link instanceof HTMLAnchorElement)) {
    return;
  }

  if (
    event.defaultPrevented
    || event.button !== 0
    || event.metaKey
    || event.ctrlKey
    || event.shiftKey
    || event.altKey
  ) {
    return;
  }

  // Inside a resolved Activity not one of the three destinations is a document any more. A full-page
  // jump is the operation the real host has not been observed to survive: the new document has to win
  // its own SDK handshake, and when it does not, `body[data-runtime-kind]` is never written and the
  // three-column layout is dead. The chips carry their destination in `data-page-view`, so the view
  // is swapped in place here and nothing is reloaded.
  if (isActivityViewSwitching() && link.dataset.pageView) {
    event.preventDefault();
    switchPageView(link.dataset.pageView);
    return;
  }

  // The VVIP Rooms entry is a real navigation target from the lobby pages, but on the VIP Room page
  // it opens the in-place room lobby so the board, timer, notes and socket connection are preserved.
  if (link.id === "open-vvip-rooms-button" && vvipRoomsView) {
    event.preventDefault();
    openVvipRoomsView();
    return;
  }

  persistPendingRoomNavigation(link.href);
}

/**
 * Stops a nav-chip click from loading a whole document before the runtime has settled.
 *
 * Each chip is a real `<a>`, and the handler that replaces its default action (`handlePageLinkClick`)
 * is bound only once `discordSdk.ready()` resolves — up to `DISCORD_READY_TIMEOUT_MS` later. A click
 * in that window would load the destination document, drop the host's `frame_id` / `instance_id`,
 * and make the new document win its own handshake: exactly the host-parameter scramble the in-place
 * view swap exists to remove. This capture-phase guard is installed synchronously at boot, so it is
 * live for every moment the handlers are not.
 *
 * It only suppresses the jump — it grants no Discord identity. `guardVipEntry()` already gates its
 * redirect on `isLikelyDiscordFrame()` the same way, and `state.runtime.kind` still comes from
 * `ready()` alone. On a plain page the guard does nothing and the chips stay ordinary links.
 */
function guardActivityNavClick(event) {
  if (appEventsBound || !isLikelyDiscordFrame()) {
    return;
  }

  const link = event.target instanceof Element ? event.target.closest(".page-link-button") : null;

  if (!link || !link.dataset.pageView) {
    return;
  }

  event.preventDefault();
  pendingNavViewIntent = link.dataset.pageView;
}

/**
 * The anchors an isolated embed must never follow.
 *
 * Four doors are shut, and only those four:
 *
 *   1. a `target="_blank"` jump, which leaves Discord for a new tab;
 *   2. any anchor whose resolved origin is not this document's — the outbound link the store review
 *      exists to catch;
 *   3. the aggregator's own Classic-rooms nav (`.universe-arena-nav`), a second copy of the site's
 *      page links that lives inside the Universe page;
 *   4. a card that opens a series other than the locked one — the other games of the main site.
 *
 * The Theme Rooms chip is deliberately *not* in this set. It is a skin switch inside this same
 * sub-app: it repaints the Classic board and never leaves Discord, so it keeps working.
 */
function isDiscordBlockedDestination(anchor) {
  if (anchor.target === "_blank" || anchor.rel.includes("external")) {
    return true;
  }

  try {
    if (new URL(anchor.href, window.location.href).origin !== window.location.origin) {
      return true;
    }
  } catch (error) {
    // A href the browser cannot resolve to a URL is never a same-document view swap.
    return true;
  }

  if (anchor.closest(".universe-arena-nav")) {
    return true;
  }

  // Only the locked series is this build's own game; every other series card is a door out of it.
  const seriesId = anchor.getAttribute("data-series-id");
  return Boolean(seriesId) && seriesId !== getLockedSeriesId();
}

/**
 * The isolation gate for navigation inside a Discord embed.
 *
 * Installed in the capture phase at boot, so it runs before any bubble-phase handler and can stop a
 * click from leaving the embedded sub-app before anything else acts on it. It only ever *suppresses*
 * a jump, and it never grants a Discord identity: the runtime kind still comes from `ready()` alone
 * and the layout from `data-runtime-kind`. On the open web `isDiscordMode()` is false and the gate
 * does nothing, so every link keeps its ordinary behaviour.
 */
function guardDiscordEmbedNavigation(event) {
  if (!isDiscordMode()) {
    return;
  }

  const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;

  if (!anchor || !isDiscordBlockedDestination(anchor)) {
    return;
  }

  event.preventDefault();
  event.stopPropagation();
}

/**
 * Replays an intent the guard held while the runtime was unresolved. Called after the launch
 * decision has run, so the swap lands on exactly the state a click made after the handshake would
 * have produced, and the round, notes, theme and multiplayer socket are left as they were.
 */
function applyPendingNavIntent() {
  if (!pendingNavViewIntent) {
    return;
  }

  const view = pendingNavViewIntent;
  pendingNavViewIntent = null;
  switchPageView(view);
}

/**
 * Wires every event handler the document needs — once, and as soon as the runtime is resolved.
 *
 * These bindings used to live in `bootstrap()`, which only runs once a game mode is known. The first
 * Lobby of an Activity opens the mode picker and never reaches it, so the nav chips had no click
 * handler *at all* there and a jump to the VIP Room was a genuine page load — the very navigation
 * that can leave the Activity in the web layout. Binding as soon as the runtime settles closes that
 * hole structurally: no document the host keeps running can navigate the whole page from the nav,
 * whether or not a mode has been chosen yet.
 */
function bindAppEvents() {
  if (appEventsBound) {
    return;
  }

  appEventsBound = true;
  boardElement.addEventListener("click", handleBoardClick);
  controlDrawerToggle?.addEventListener("click", toggleControlsDrawer);
  controlDrawerBackdrop?.addEventListener("click", handleControlsPanelClick);
  difficultyControls.addEventListener("click", handleDifficultyClick);
  operatorControls.addEventListener("click", handleOperatorClick);
  entryModeControls.addEventListener("click", handleEntryModeClick);
  themeControls?.addEventListener("click", handleThemeClick);
  // The dream-room cards live in the lobby grid, not in `#theme-controls`, so they need the
  // same delegated handler bound to their own container.
  vvipRoomGrid?.addEventListener("click", handleThemeClick);
  openVvipRoomsButton?.addEventListener("click", handleOpenVvipRoomsClick);
  closeVvipRoomsButton?.addEventListener("click", handleCloseVvipRoomsClick);
  vvipRoomsView?.addEventListener("click", handleVvipRoomsViewClick);
  keypad.addEventListener("click", handleKeypadClick);
  arcadeToolbar?.addEventListener("click", handleArcadeToolbarClick);
  window.addEventListener("keydown", handleKeyboardInput);
  window.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") {
      return;
    }

    if (document.body.dataset.controlsOpen === "true") {
      closeControlsDrawer();
      return;
    }

    if (isVvipRoomsViewOpen()) {
      closeVvipRoomsView();
      return;
    }

    if (aiDifficultyModal && !aiDifficultyModal.classList.contains("hidden")) {
      closeAiDifficultyModal();
    }
  });
  window.addEventListener("storage", handleStorageSync);
  window.addEventListener("visibilitychange", () => {
    if (isRoomMultiplayerMode() && document.visibilityState === "visible") {
      void heartbeatRoom();
    }
  });
  window.addEventListener("beforeunload", releaseRoomSeatOnUnload);
  closeWinModalButton.addEventListener("click", handleWinModalClose);
  copyBattleReportButton?.addEventListener("click", () => {
    void handleCopyBattleReportClick();
  });
  winModal.addEventListener("click", handleWinModalClick);
  rankedProfileModal?.addEventListener("click", handleRankedProfileModalClick);
  openRoomHubButton?.addEventListener("click", handleOpenRoomHubClick);
  roomHubBackButton?.addEventListener("click", handleRoomHubBackClick);
  copyRoomLinkButton?.addEventListener("click", () => {
    void handleCopyRoomLinkClick();
  });
  copyRoomLinkInlineButton?.addEventListener("click", () => {
    void handleCopyRoomLinkClick();
  });
  roomHubEnterCreateButton?.addEventListener("click", handleRoomHubEnterCreateClick);
  roomJoinTabCodeButton?.addEventListener("click", () => setRoomHubJoinTab("code"));
  roomJoinTabLinkButton?.addEventListener("click", () => setRoomHubJoinTab("link"));
  roomJoinAutoButton?.addEventListener("click", handleRoomJoinAutoClick);
  roomHubVsBotButton?.addEventListener("click", handleRoomVsBotClick);
  aiDifficultyButtons.forEach((button) => button.addEventListener("click", handleAiDifficultyChoice));
  aiSetupPlayButton?.addEventListener("click", handleAiSetupConfirm);
  aiDifficultyCancelButton?.addEventListener("click", closeAiDifficultyModal);
  aiDifficultyModal?.addEventListener("click", handleAiDifficultyModalClick);
  applyAiSetupI18n();
  roomJoinByCodeButton?.addEventListener("click", handleRoomJoinByCodeClick);
  roomJoinByLinkButton?.addEventListener("click", handleRoomJoinByLinkClick);
  roomCreateButton?.addEventListener("click", handleRoomCreateClick);
  roomCreateLinkButton?.addEventListener("click", handleRoomCreateLinkClick);
  enterCreatedRoomButton?.addEventListener("click", handleEnterCreatedRoomClick);
  exitToModeSelectButton?.addEventListener("click", handleExitToModeSelectClick);
  rankedChangeNameButton?.addEventListener("click", handleRankedChangeNameClick);
  rankedProfileCancelButton?.addEventListener("click", handleRankedProfileCancelClick);
  rankedProfileSaveButton?.addEventListener("click", handleRankedProfileSaveClick);
  rankedPlayerNameInput?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      handleRankedProfileSaveClick();
    }
  });
  pageLinkButtons.forEach((link) => {
    link.addEventListener("click", handlePageLinkClick);
  });
  // The Home chip and the lobby it opens. The lobby is a view over the live board, so it is bound
  // with the rest of the shell and never triggers a page load — the delegated handler walks the
  // series → variant → mode path in place.
  //
  // Home always returns to the aggregator's three-in-one series picker, even from a short-path
  // launch (`/classic`, `/shape`, `/3d`) or a `?series=` parameter. Those launches set the series
  // lock, which lives in sessionStorage and would otherwise re-pin the lobby one level deeper, so
  // the click releases the lock on both the store and the URL before opening the lobby. Inside a
  // Discord embed the chip is never painted, so this can never release an Activity's lock.
  openUniverseHomeButton?.addEventListener("click", () => {
    removeSessionValue(LOCKED_SERIES_STORAGE_KEY);
    resetUniverseLockUrl();
    applyLockedSeriesSurface();
    openUniverseHome();
  });
  universeHome?.addEventListener("click", handleUniverseHomeClick);
  newPuzzleButton.addEventListener("click", handleNewPuzzleClick);
  startGameButton.addEventListener("click", handleStartGameClick);
  setControlsDrawerOpen(false);
}

function bootstrap() {
  updateSyncStatus(isRankedSoloMode() ? "Ranked" : isSinglePlayerMode() ? "Solo" : "Choose Room");
  loadState();
  updateRoomAssignment();
  loadVipThemePreference();
  ensureSession("easy");
  ensureSession("medium");
  ensureSession("hard");
  syncPageLinksWithRoom();

  if (operatorGroup) {
    operatorGroup.classList.add("hidden");
  }

  updateGameStateAfterBoardChange();
  renderControls();
  renderRoomHub();
  renderKeypad();
  renderBoard();
  if (isRankedSoloMode()) {
    void refreshRankedLeaderboard({ force: true });
  }
  timerIntervalId = window.setInterval(syncTimerDisplay, 1000);

  // Deep link straight from the lobby nav (`?rooms=vvip`). The board stays mounted underneath, so
  // opening the room lobby never resets the running game or drops the multiplayer connection.
  if (isVvipRoomsDeepLink()) {
    openVvipRoomsView();
  }
}

const RUNTIME_DEBUG_STORAGE_KEY = "discord-sudoku-runtime-debug-v1";

/**
 * The real Discord Activity cannot be reached by editing the address bar, so the panel also has an
 * in-session trigger (Ctrl/Cmd + Shift + D). That trigger is deliberately not persisted: a stray
 * keypress in production vanishes on the next page load instead of sticking to the player.
 */
let runtimeDebugShortcutActive = false;

/**
 * The runtime diagnostic panel is a debugging aid for the Discord host, where the real
 * `discordSdk.ready()` handshake cannot be reproduced locally. It is opt-in, hidden by default,
 * read-only (it never mutates `state`, the DOM surface or the SDK), and deliberately reports no
 * tokens, secrets, session identifiers or user profile data.
 *
 * Enable with `?runtime-debug=1` (also accepts `?runtimeDebug=1`); disable with `?runtime-debug=0`.
 * The flag is remembered in localStorage so it survives the full-page navigation between the
 * Lobby and VIP Room pages. Inside the Activity, Ctrl/Cmd + Shift + D opens the same panel for the
 * current page load only.
 */
function isRuntimeDebugEnabled() {
  const params = new URLSearchParams(window.location.search);
  const raw = params.get("runtime-debug") ?? params.get("runtimeDebug");

  if (raw === "1" || raw === "true") {
    try {
      window.localStorage.setItem(RUNTIME_DEBUG_STORAGE_KEY, "1");
    } catch (error) {
      /* storage may be unavailable; the panel still works for this page load */
    }
    return true;
  }

  if (raw === "0" || raw === "false") {
    try {
      window.localStorage.removeItem(RUNTIME_DEBUG_STORAGE_KEY);
    } catch (error) {
      /* ignore */
    }
    return false;
  }

  try {
    return window.localStorage.getItem(RUNTIME_DEBUG_STORAGE_KEY) === "1";
  } catch (error) {
    return false;
  }
}

function isRuntimeDebugActive() {
  return isRuntimeDebugEnabled() || runtimeDebugShortcutActive;
}

function readAssetBuildVersion(assetName) {
  const node = document.querySelector(`link[href*="${assetName}"], script[src*="${assetName}"]`);
  const url = node?.getAttribute("href") || node?.getAttribute("src") || "";
  const match = url.match(/[?&]v=([^&]+)/);
  return match ? decodeURIComponent(match[1]) : "(none)";
}

function readElementBox(selector) {
  const node = document.querySelector(selector);
  if (!node) {
    return "(not found)";
  }

  const box = node.getBoundingClientRect();
  return `${Math.round(box.width)} x ${Math.round(box.height)}`;
}

/**
 * Read-only snapshot for the real Discord host, where `discordSdk.ready()` cannot be reproduced
 * locally. Every field below answers one of the open questions about the three-column layout:
 *
 *   1. which document is on screen                  -> "page entry" + "page url origin"
 *   2. was it reached by a full-page navigation     -> "full-page navigation"
 *   3. when does `runtime.kind` become "discord"    -> runtime.kind + ready() handshake
 *   4. if it never does, which launch stage failed  -> SDK module load / library / constructor
 *   5. do Lobby / VIP / VVIP all run the SDK init   -> "page entry" + SDK module load
 *   6. which element does the three-column CSS need -> `body[data-runtime-kind]` + app-shell
 *   7. did the Discord host signals survive the jump -> the four "host signal" rows
 *   8. is the breakpoint iframe / viewport sized    -> viewport + media-query matches
 *   9. did it fall back because of height           -> "three-column gate" + board box
 *  10. is a stale cache or lost priority to blame   -> "build css / js"
 *  11. where did a room request stop                -> auth status / pending room intent /
 *                                                      room flow stage / room socket / room state
 *
 * It never mutates state, the DOM surface or the SDK, and reports no tokens, secrets, session
 * identifiers, query parameter values or user profile data: the host signals are reduced to
 * present / absent, the URL is reduced to its origin, the authorized identity to present / absent
 * and the room authorization session to its remaining life.
 */
function collectRuntimeDiagnostics() {
  const shell = document.querySelector(".app-shell");
  const shellStyle = shell ? window.getComputedStyle(shell) : null;
  const shellBox = shell ? shell.getBoundingClientRect() : null;
  const signals = getDiscordHostSignals();
  const hostname = window.location.hostname || "";
  const origin = `${window.location.protocol}//${hostname || "(none)"}`;
  const proxySuffix = /^[a-z0-9-]+\.discordsays\.com$/.test(hostname) ? "(Discord Activity proxy host)" : "(not a Discord proxy host)";
  const wideMatch = window.matchMedia("(min-width: 880px)").matches;
  const shortMatch = window.matchMedia("(max-height: 719px)").matches;
  const gridAreas = shellStyle ? shellStyle.gridTemplateAreas : "(not found)";
  const gridColumns = shellStyle ? shellStyle.gridTemplateColumns : "none";
  const gridColumnCount = gridColumns && gridColumns !== "none" ? gridColumns.trim().split(/\s+/).length : 0;
  const threeColumn = typeof gridAreas === "string" && gridAreas.includes("board") && gridAreas.indexOf("board") !== gridAreas.lastIndexOf("board");
  const auth = state.runtime.auth || getDefaultDiscordAuthState();
  const authSessionLeft = auth.status === "authenticated" && auth.expiresAt > Date.now()
    ? `${Math.round((auth.expiresAt - Date.now()) / 1000)}s`
    : "(none)";
  const seatCount = Object.values(state.roomSeats || {}).filter(Boolean).length;
  const roomPickerOpen = isUniverseRoomLobbyOpen();

  return [
    ["page entry", `${document.body?.dataset.pageLabel || "(none)"} / player=${document.body?.dataset.playerPage || "(none)"} / ${window.location.pathname}`],
    ["page url origin", `${origin} ${proxySuffix}`],
    ["full-page navigation", state.runtime.pageLoads > 1 ? `yes, document ${state.runtime.pageLoads} of this Activity session` : "no, first document of this Activity session"],
    ["runtime.kind", state.runtime.kind],
    ["activity session", state.runtime.activitySession],
    // The host id the session split is decided on, and whether it matched the stored one. Reported as
    // presence/mismatch only — the value itself is a host identifier and stays out of the panel.
    ["activity instance", state.runtime.activityInstanceId
      ? (state.runtime.activityInstanceMatched ? "matched the previous load" : "new (fresh launch)")
      : "(host did not supply one)"],
    ["SDK module load", state.runtime.sdkModule],
    ["SDK library", state.runtime.sdkLibrary],
    ["SDK constructor", state.runtime.sdkConstructor],
    ["ready() handshake", state.runtime.readyState],
    ["init failure", state.runtime.lastError || "none"],
    // Multiplayer chain. The Discord sign-in page, the socket handshake and the server's answer are
    // three different failures, and this is where they stay distinguishable. Nothing private is
    // reported: the identity is reduced to present / absent, the session to its remaining life.
    ["auth status", auth.status],
    ["auth identity", auth.userId ? "present (id hidden)" : "(none)"],
    ["auth session left", authSessionLeft],
    ["pending room intent", describeRoomActionIntent()],
    ["room flow stage", roomFlowStage],
    ["room socket", roomSocket ? (roomSocket.connected ? "connected" : "disconnected") : "(not created)"],
    // Which transport the socket actually settled on. polling-first is the shipping order, so this is
    // how a real host confirms whether it upgraded to websocket or stayed on long-polling.
    ["room socket transport", roomSocket?.io?.engine?.transport?.name || "(none)"],
    ["room state", state.roomId ? `${state.roomId} / ${state.gameMode || "(no mode)"} / seats=${seatCount}` : "(no room)"],
    ["room picker open", roomPickerOpen ? `yes (${state.roomHubView})` : `no (${state.roomHubView})`],
    ["room error", state.lastRoomError || "none"],
    ["host signal: hostname", signals.byHostname ? "present" : "absent"],
    ["host signal: query params", signals.byQueryParam ? "present" : "absent"],
    ["host signal: referrer", signals.byReferrer ? "present" : "absent"],
    ["host signal: sdk loader", signals.sdkLoaderStarted ? "present" : "absent"],
    ["body data-runtime-kind", document.body?.getAttribute("data-runtime-kind") || "(unset)"],
    ["viewport", `${window.innerWidth} x ${window.innerHeight}`],
    ["media: min-width 880px", wideMatch ? "matched" : "no"],
    ["media: max-height 719px", shortMatch ? "matched" : "no"],
    ["three-column gate", threeColumn ? "active" : "inactive"],
    ["app-shell box", shellBox ? `${Math.round(shellBox.width)} x ${Math.round(shellBox.height)}` : "(not found)"],
    ["grid-template-areas", gridAreas],
    ["grid-template-columns", shellStyle ? shellStyle.gridTemplateColumns : "(not found)"],
    ["grid column count", gridColumnCount ? String(gridColumnCount) : "(none)"],
    ["board box", readElementBox("#sudoku-board")],
    ["keypad box", readElementBox(".keypad-panel")],
    ["controls box", readElementBox(".controls-panel")],
    ["active theme", document.body?.dataset.vvipTheme || document.body?.dataset.vipTheme || "(none)"],
    ["build css / js", `${readAssetBuildVersion("styles.css")} / ${readAssetBuildVersion("app.js")}`],
  ];
}

function formatRuntimeDiagnostics() {
  return collectRuntimeDiagnostics()
    .map(([label, value]) => `${label}: ${value}`)
    .join("\n");
}

function setupRuntimeDiagnostics() {
  if (!isRuntimeDebugActive() || document.getElementById("runtime-diagnostics")) {
    return;
  }

  const style = document.createElement("style");
  style.textContent = `
    #runtime-diagnostics {
      position: fixed; right: 10px; bottom: 10px; z-index: 2147483000;
      width: min(340px, calc(100vw - 20px)); max-height: min(62dvh, 460px); overflow: auto;
      padding: 10px 12px 12px; border-radius: 12px;
      border: 1px solid rgba(120, 200, 255, 0.35);
      background: rgba(8, 14, 22, 0.94); color: #dbe9f5;
      font: 11px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace;
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.45);
    }
    #runtime-diagnostics h2 {
      margin: 0 0 6px; font-size: 11px; letter-spacing: 0.06em; text-transform: uppercase;
      color: #8fd0ff; display: flex; align-items: center; justify-content: space-between; gap: 8px;
    }
    #runtime-diagnostics dl { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 2px 8px; margin: 0; }
    #runtime-diagnostics dt { color: #8ba6bd; white-space: nowrap; }
    #runtime-diagnostics dd { margin: 0; word-break: break-word; color: #eaf4ff; }
    #runtime-diagnostics .rtd-actions { display: flex; gap: 6px; margin-top: 8px; }
    #runtime-diagnostics button {
      font: inherit; padding: 3px 8px; border-radius: 6px; cursor: pointer;
      border: 1px solid rgba(140, 200, 255, 0.4); background: rgba(30, 60, 90, 0.75); color: #eaf4ff;
    }
  `;
  document.head.appendChild(style);

  const panel = document.createElement("aside");
  panel.id = "runtime-diagnostics";
  panel.setAttribute("role", "region");
  panel.setAttribute("aria-label", "Runtime diagnostics");
  panel.innerHTML = [
    '<h2><span>Runtime diagnostics</span><button type="button" data-rtd-close aria-label="Close diagnostics">close</button></h2>',
    '<dl data-rtd-body></dl>',
    '<div class="rtd-actions"><button type="button" data-rtd-refresh>refresh</button><button type="button" data-rtd-copy>copy</button></div>',
  ].join("");
  document.body.appendChild(panel);

  const body = panel.querySelector("[data-rtd-body]");

  const render = () => {
    body.innerHTML = collectRuntimeDiagnostics()
      .map(([label, value]) => `<dt>${label}</dt><dd>${String(value)}</dd>`)
      .join("");
  };

  const closePanel = () => {
    runtimeDebugShortcutActive = false;
    panel.remove();
  };

  panel.querySelector("[data-rtd-close]")?.addEventListener("click", closePanel);
  panel.setAttribute("data-rtd-shortcut", runtimeDebugShortcutActive ? "1" : "0");
  panel.querySelector("[data-rtd-refresh]")?.addEventListener("click", render);
  // The panel lives inside the Activity iframe, where copying is far easier than transcribing it.
  panel.querySelector("[data-rtd-copy]")?.addEventListener("click", (event) => {
    const button = event.currentTarget;
    const text = formatRuntimeDiagnostics();

    const done = () => {
      button.textContent = "copied";
      window.setTimeout(() => {
        button.textContent = "copy";
      }, 1600);
    };

    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(done, () => {
        button.textContent = "copy failed";
      });
      return;
    }

    window.prompt("Runtime diagnostics", text);
  });
  render();

  // Cheap and read-only: the surface can change after a slow handshake or a viewport resize.
  window.setInterval(render, 2000);
}

/**
 * Open or close the panel from the developer shortcut. Bound here rather than inside `bootstrap()`
 * because the first Lobby visit opens the mode picker and never runs `bootstrap()`, and because the
 * panel is most useful exactly when the normal startup path is what is failing.
 *
 * Ctrl/Cmd + Shift + D is unbound in the desktop Discord client and in the browsers it embeds, and
 * it is a three-key chord with no on-screen affordance, so a player never trips over it.
 */
function toggleRuntimeDiagnostics() {
  if (document.getElementById("runtime-diagnostics")) {
    runtimeDebugShortcutActive = false;
    document.getElementById("runtime-diagnostics").remove();
    return;
  }

  runtimeDebugShortcutActive = true;
  setupRuntimeDiagnostics();
}

/**
 * Second trigger for the same panel: five quick taps anywhere that is not already a control.
 *
 * Inside a Discord Activity the iframe only receives keydown once it holds focus, which the mode
 * picker can keep away on the first Lobby, and a touch screen has no chord at all. A rapid burst on
 * a non-interactive area has no other meaning on any page, and the board, keypad and every button
 * are excluded, so solving play can never open the panel by accident.
 */
const DIAGNOSTICS_TAP_COUNT = 5;
const DIAGNOSTICS_TAP_WINDOW_MS = 1600;
const DIAGNOSTICS_TAP_IGNORE = "button, a, input, select, textarea, [role='button'], [contenteditable='true']";
let diagnosticsTapCount = 0;
let diagnosticsTapStartedAt = 0;

window.addEventListener("click", (event) => {
  const target = event.target instanceof Element ? event.target : null;

  if (!target || target.closest(DIAGNOSTICS_TAP_IGNORE)) {
    diagnosticsTapCount = 0;
    return;
  }

  const now = Date.now();

  if (now - diagnosticsTapStartedAt > DIAGNOSTICS_TAP_WINDOW_MS) {
    diagnosticsTapCount = 0;
    diagnosticsTapStartedAt = now;
  }

  diagnosticsTapCount += 1;

  if (diagnosticsTapCount < DIAGNOSTICS_TAP_COUNT) {
    return;
  }

  diagnosticsTapCount = 0;
  toggleRuntimeDiagnostics();
});

window.addEventListener("keydown", (event) => {
  const isShortcutChord = (event.ctrlKey || event.metaKey) && event.shiftKey && !event.altKey;
  if (!isShortcutChord || event.key.toLowerCase() !== "d") {
    return;
  }

  event.preventDefault();
  toggleRuntimeDiagnostics();
});

// Installed synchronously, before `initRuntimeEnvironment()` starts the SDK race, so no nav-chip
// click can ever fall through to a full-page load while the view handlers are still unbound.
document.addEventListener("click", guardActivityNavClick, true);

// The isolation gate is installed in the capture phase for the same reason: it has to be live from
// the first paint, before the runtime — and therefore `data-runtime-kind` — is decided. It reads
// `isDiscordMode()` at click time, so it is inert on the open web.
document.addEventListener("click", guardDiscordEmbedNavigation, true);

// Resolved once at boot as well, so the series the build is locked to — from the URL parameter, the
// Application id or the embed itself — is stamped on the document before the first paint can offer
// the doors to the other series.
applyLockedSeriesSurface();

// The reusable surface the sibling Sudoku Activities (the future Shape / Dimension builds) call:
// one frozen namespace so those builds can import the isolation decision, the series lock and the
// marker writer without copying the detector's internals.
window.SUDOKU_DISCORD_ISOLATION = Object.freeze({
  isDiscordMode,
  isDiscordEmbed,
  getLockedSeriesId,
  applyDiscordEmbedIsolation,
  applyLockedSeriesSurface,
  DISCORD_EMBED_STORAGE_KEY,
  LOCKED_SERIES_STORAGE_KEY,
});

recordActivityPageLoad();

modeOptionButtons.forEach((button) => {
  button.addEventListener("click", handleModeOptionClick);
});

if (!guardVipEntry()) {
  setupRuntimeDiagnostics();
  initRuntimeEnvironment();
}
