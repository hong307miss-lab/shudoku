const crypto = require("node:crypto");
const { URL } = require("node:url");
const boardSpec = require("./board-spec.js");
const { verifyDiscordActivitySessionToken } = require("./discord-auth");
const {
  ROUND_PROTOCOL_VERSION,
  castAuthoritativeArcadeTool,
  chooseBotArcadeTool,
  chooseBotSudokuMove,
  createAuthoritativeRoundState,
  resolveAuthoritativeSelection,
  setAuthoritativeRestartVote,
  submitAuthoritativeCell,
  toPublicRoundState,
  undoAuthoritativeCell,
} = require("./room-round-engine");

const BOT_SOCKET_PREFIX = "bot:";

const ROOM_REJOIN_GRACE_MS = 15_000;
const ROOM_CAPACITY = 2;
const SOCKET_IO_PATH = "/api/socket-io.js";
const BOT_DISPLAY_NAME = "Kali AI";
// The AI opponent acts on the same authoritative engine a human socket does. This clock only
// *checks* whether the AI's next scheduled beat is due: the schedule itself is derived from the
// human's measured solving pace and the chosen difficulty, so the tick is deliberately fast while
// the AI's actual moves stay paced by the player. A fixed sub-second beat here is exactly what made
// the old AI outrun the human.
const ARCADE_BOT_TICK_MS = 250;

// How the three VS AI difficulties map onto the player's own correct-fill speed. The band is the
// AI's speed *relative to the human*: 1.0 means the AI fills a square in the same time the player
// does, 0.85 means it is slower (the player is handed more room), 1.2 means it is faster.
const BOT_DIFFICULTY_PROFILES = Object.freeze({
  casual: { minRatio: 0.75, maxRatio: 0.9 },
  balanced: { minRatio: 0.9, maxRatio: 1.1 },
  challenge: { minRatio: 1.1, maxRatio: 1.25 },
});
const DEFAULT_BOT_DIFFICULTY = "balanced";

// Until the player has produced real samples, the AI assumes a conservative "a human needs this long
// per square" tempo, keyed by board side. The bigger the board the more reading each square costs, so
// the seed grows with it — and a generous seed on 9×9 is what buys a fresh player time to look.
const BOT_INITIAL_INTERVAL_BY_SIZE = Object.freeze({ 4: 3400, 6: 5000, 9: 7000 });

// The opening pause before the AI's very first move, so the board is never raced before it is read.
const BOT_OPENING_DELAY_BY_SIZE = Object.freeze({ 4: 3600, 6: 5600, 9: 7600 });

// Hard rails on the AI's per-move interval. The floor sits above any human's real solving speed, so
// even Challenge can never sprint away; the ceiling stops a very slow player's room from stalling.
const BOT_MIN_INTERVAL_MS = 1400;
const BOT_MAX_INTERVAL_MS = 22000;
// Natural thinking variance: every beat wobbles a little, and now and then the AI pauses longer, the
// way a person looks up and re-reads the board.
const BOT_INTERVAL_JITTER = 0.22;
const BOT_OCCASIONAL_PAUSE_CHANCE = 0.14;
const BOT_OCCASIONAL_PAUSE_FACTOR = 1.9;
// Exponential moving average over the player's correct-fill gaps. 0.35 tracks a change of pace within
// a few squares without lurching on a single fast or slow entry.
const BOT_EMA_ALPHA = 0.35;
// A gap shorter than this is a double-tap, not solving; a gap longer than the away threshold is the
// player stepping away or backgrounding the tab. Neither is folded into the speed estimate.
const BOT_MIN_INTERVAL_SAMPLE_MS = 700;
const BOT_AWAY_GAP_MS = 12000;

// How long a Versus quick-match room waits for a second human before the resident AI takes the empty
// seat. Ten seconds is enough for two friends who tap Quick Match a few beats apart to be paired, and
// short enough that a lone player is not left staring at an empty room.
const QUICK_MATCH_AI_FILL_MS = 10_000;

function getRoomServiceState() {
  if (!globalThis.__SUDOKU_ROOM_SERVICE_STATE__) {
    globalThis.__SUDOKU_ROOM_SERVICE_STATE__ = {
      rooms: new Map(),
      socketRoomIndex: new Map(),
      io: null,
    };
  }

  return globalThis.__SUDOKU_ROOM_SERVICE_STATE__;
}

function hashPassword(password) {
  return crypto.createHash("sha256").update(String(password)).digest("hex");
}

function sanitizeString(value, maxLength) {
  return String(value || "").trim().replace(/\s+/g, " ").slice(0, maxLength);
}

function sanitizeRoomName(value) {
  return sanitizeString(value, 48);
}

function sanitizeManualRoomName(value) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[a-z0-9][a-z0-9_-]{0,23}$/i.test(normalized) ? normalized : "";
}

function sanitizePage(value) {
  return sanitizeString(value, 32);
}

function sanitizeReadySelection(selection) {
  if (!selection || typeof selection !== "object") {
    return null;
  }

  const puzzleIndex = Number(selection.puzzleIndex);
  const resolved = resolveAuthoritativeSelection({
    difficulty: sanitizeString(selection.difficulty || "", 16).toLowerCase(),
    puzzleId: sanitizeString(selection.puzzleId || "", 64),
    puzzleIndex,
    // A queued puzzle id already names its board size (`b4-…`, `b6-…`), and the client's
    // rematch-after-completion path only sends the id, so the id is the fallback whenever the
    // explicit size is missing or unrecognised. Without it the rematch would silently resolve to the
    // 9×9 bank and start the wrong board.
    boardSize: sanitizeBoardSize(selection.boardSize || boardSpec.boardSizeFromPuzzleId(selection.puzzleId)),
  });

  if (!resolved) {
    return null;
  }

  return resolved;
}

// Any size the shared spec does not list falls back to 9×9, so an unknown or missing value can never
// strand a room on a board no bank can serve.
function sanitizeBoardSize(value) {
  return boardSpec.resolveBoardSize(value);
}

function sanitizeMatchMode(value) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[a-z0-9_-]{1,32}$/.test(normalized) ? normalized : "coop";
}

function sanitizeClientId(value) {
  const normalized = String(value || "").trim();
  return /^[a-z0-9-]{8,128}$/i.test(normalized) ? normalized : "";
}

function sanitizeGenericRoomId(value) {
  const normalized = String(value || "").trim();
  return /^[a-z0-9_-]{1,64}$/i.test(normalized) ? normalized : "";
}

function sanitizeIdentityKey(value) {
  const normalized = String(value || "").trim();
  return /^[a-z0-9:_-]{1,128}$/i.test(normalized) ? normalized : "";
}

function sanitizeForwardedProto(value) {
  const normalized = String(value || "").trim().toLowerCase();
  return normalized === "https" || normalized === "http" ? normalized : "";
}

function getAbsoluteInviteUrl(req, roomId, password) {
  const host = req.headers.host || "localhost";
  const protocol = req.headers["x-forwarded-proto"] || "http";
  const inviteUrl = new URL(`${protocol}://${host}/index.html`);
  inviteUrl.searchParams.set("roomId", roomId);

  if (password) {
    inviteUrl.searchParams.set("password", password);
  }

  return inviteUrl.toString();
}

function generateInviteRoomName() {
  const letters = "abcdefghijklmnopqrstuvwxyz";
  const { rooms } = getRoomServiceState();

  for (let attempt = 0; attempt < 5000; attempt += 1) {
    const candidate = `${letters[Math.floor(Math.random() * letters.length)]}${Math.floor(1 + Math.random() * 99)}`;

    if (!rooms.has(candidate)) {
      return candidate;
    }
  }

  throw new Error("Unable to create a unique room name right now.");
}

function getRoomPlayerCount(room) {
  return [...room.players.values()].filter((player) => !player.pendingDisconnect).length;
}

function getRoomHumanCount(room) {
  return [...room.players.values()].filter((player) => !player.pendingDisconnect && !player.isBot).length;
}

function createArcadeBotPlayer(room) {
  const now = Date.now();
  const id = `${BOT_SOCKET_PREFIX}${room.roomId}`;

  return {
    socketId: id,
    clientId: id,
    identityKey: `bot:${room.roomId}`,
    identitySource: "bot",
    authUserId: "",
    joinedAt: now,
    lastSeenAt: now,
    page: "",
    displayName: BOT_DISPLAY_NAME,
    avatarUrl: "",
    operator: null,
    pendingDisconnect: false,
    isBot: true,
  };
}

function sanitizeBotDifficulty(value) {
  const normalized = String(value || "").trim().toLowerCase();
  return BOT_DIFFICULTY_PROFILES[normalized] ? normalized : DEFAULT_BOT_DIFFICULTY;
}

// The per-room memory the adaptive AI reads: how fast the human is solving (an EMA of the gaps
// between their correct fills), and when the AI is next allowed to move. It lives on the room rather
// than the round so a restart keeps the learned pace and only re-arms the opening pause.
function createBotPacingState() {
  return {
    intervalEma: 0,
    samples: 0,
    lastHumanCorrectAt: 0,
    lastBotMoveAt: 0,
    nextBotMoveAt: 0,
  };
}

function getBotFallbackInterval(boardSize) {
  return BOT_INITIAL_INTERVAL_BY_SIZE[boardSize] || BOT_INITIAL_INTERVAL_BY_SIZE[9];
}

// Arms the opening read-the-board pause for a bot room. Called when the round goes active (and again
// after a restart), so the AI never fires before the player has had a look. The human's fill-gap
// estimate is kept, but the "last correct fill" stamp is cleared so a gap measured across two rounds
// never pollutes the average.
function initBotPacingForRound(room, now = Date.now()) {
  if (!room || !room.botSeat) {
    return;
  }

  const boardSize = boardSpec.resolveBoardSize(room.boardSize);
  const opening = BOT_OPENING_DELAY_BY_SIZE[boardSize] || BOT_OPENING_DELAY_BY_SIZE[9];
  const pacing = room.botPacing || (room.botPacing = createBotPacingState());

  pacing.lastHumanCorrectAt = 0;
  pacing.lastBotMoveAt = 0;
  pacing.nextBotMoveAt = now + Math.round(opening * (0.9 + Math.random() * 0.3));
}

// Folds one correct human fill into the rolling speed estimate. Short double-taps and long away-gaps
// (stepping away, a backgrounded tab, a phone lock) are dropped rather than averaged in, so the AI
// tracks the player's true solving tempo and nothing else.
function recordHumanFillPace(room, now = Date.now()) {
  const pacing = room.botPacing || (room.botPacing = createBotPacingState());
  const last = pacing.lastHumanCorrectAt;
  pacing.lastHumanCorrectAt = now;

  if (!last) {
    return;
  }

  const gap = now - last;

  if (gap < BOT_MIN_INTERVAL_SAMPLE_MS || gap > BOT_AWAY_GAP_MS) {
    return;
  }

  pacing.intervalEma = pacing.intervalEma > 0
    ? Math.round(BOT_EMA_ALPHA * gap + (1 - BOT_EMA_ALPHA) * pacing.intervalEma)
    : gap;
  pacing.samples = Math.min(pacing.samples + 1, 999);
}

// Turns the player's measured pace and the chosen difficulty into the AI's next beat. The AI's speed
// is a ratio inside the difficulty band applied to the human's interval, then softened by natural
// thinking variance and clamped to the rails above. No result is ever read from the board's future:
// the AI only ever reacts to how fast the human has already been playing.
function computeBotMoveDelay(room, boardSize = boardSpec.resolveBoardSize(room?.boardSize)) {
  const difficulty = BOT_DIFFICULTY_PROFILES[room?.botDifficulty]
    || BOT_DIFFICULTY_PROFILES[DEFAULT_BOT_DIFFICULTY];
  const pacing = room?.botPacing || createBotPacingState();
  const humanInterval = pacing.intervalEma > 0 ? pacing.intervalEma : getBotFallbackInterval(boardSize);
  const ratio = difficulty.minRatio + Math.random() * (difficulty.maxRatio - difficulty.minRatio);
  let delay = humanInterval / ratio;

  delay *= 1 + (Math.random() * 2 - 1) * BOT_INTERVAL_JITTER;

  if (Math.random() < BOT_OCCASIONAL_PAUSE_CHANCE) {
    delay *= BOT_OCCASIONAL_PAUSE_FACTOR;
  }

  return Math.min(BOT_MAX_INTERVAL_MS, Math.max(BOT_MIN_INTERVAL_MS, Math.round(delay)));
}

function stopArcadeBotTimer(room) {
  if (room && room.botTimer) {
    clearInterval(room.botTimer);
    room.botTimer = null;
  }
}

function startArcadeBotTimer(room) {
  stopArcadeBotTimer(room);
  room.botTimer = setInterval(() => {
    try {
      runArcadeBotTick(room);
    } catch (_error) {
      // One bad tick must never take the room down; the next tick simply tries again.
    }
  }, ARCADE_BOT_TICK_MS);

  if (typeof room.botTimer.unref === "function") {
    room.botTimer.unref();
  }
}

// The bot is a synthetic player, not a socket. Seating it as a normal player keeps seat assignment,
// capacity, ready-check and round-start identical to a two-human room, so nothing downstream needs a
// special case.
function maybeAttachArcadeBot(room) {
  if (!room || room.matchMode !== "versus" || !room.botEnabled || room.botSeat) {
    return null;
  }

  if (getRoomPlayerCount(room) >= ROOM_CAPACITY) {
    return null;
  }

  const botPlayer = createArcadeBotPlayer(room);
  room.players.set(botPlayer.socketId, botPlayer);
  assignRoomSeats(room);
  room.botPlayerId = botPlayer.socketId;
  room.botSeat = botPlayer.operator;
  startArcadeBotTimer(room);
  return room.botSeat;
}

// The bot mirrors whatever the human ready-checks, so pressing Ready against the AI starts the round
// the same way two humans do.
function syncArcadeBotReady(room) {
  if (!room || !room.botSeat) {
    return;
  }

  const humanSeat = room.botSeat === "A" ? "B" : "A";
  const humanReady = room.readyBy ? room.readyBy[humanSeat] : null;

  if (humanReady) {
    room.readyBy[room.botSeat] = { ...humanReady };
  }
}

function stopQuickMatchAiFill(room) {
  if (room && room.matchFillTimer) {
    clearTimeout(room.matchFillTimer);
    room.matchFillTimer = null;
  }
}

// Disarms the pending AI fill and forgets its deadline, so the next snapshot no longer advertises a
// countdown.
function cancelQuickMatchAiFill(room) {
  stopQuickMatchAiFill(room);

  if (room) {
    room.matchAiFillAt = 0;
  }
}

// Seats the AI opponent the fill countdown promised. Only a quick-match Versus room with exactly one
// human still waiting qualifies; anything else — a second human arrived, the room is gone — is a
// no-op, so a late timer can never drop a bot into a full or finished room.
function applyQuickMatchAiFill(room) {
  if (!room || getRoomHumanCount(room) !== 1 || room.botSeat) {
    return null;
  }

  // The AI is now the resident opponent, so no later auto-match may drop a human into this room.
  room.botEnabled = true;
  const seat = maybeAttachArcadeBot(room);
  room.matchAiFillAt = 0;
  emitRoomSnapshot(room);
  return seat;
}

// Arms the one-shot fill countdown for a Versus quick-match room that is still down to one human.
// Co-op and Discord Activity rooms are never filled: the promise is a Versus quick-match only.
function scheduleQuickMatchAiFill(room) {
  if (!room || room.kind !== "quick-match" || room.matchMode !== "versus") {
    return;
  }

  if (room.botSeat || room.matchFillTimer || getRoomHumanCount(room) !== 1) {
    return;
  }

  room.matchAiFillAt = Date.now() + QUICK_MATCH_AI_FILL_MS;
  room.matchFillTimer = setTimeout(() => {
    room.matchFillTimer = null;

    if (getRoomServiceState().rooms.has(room.roomId)) {
      applyQuickMatchAiFill(room);
    }
  }, QUICK_MATCH_AI_FILL_MS);

  if (typeof room.matchFillTimer.unref === "function") {
    room.matchFillTimer.unref();
  }
}

// Reconciles the fill countdown with the room's current population after a join: a room that filled
// up — or already has its AI — disarms, and a lone human leaves the countdown armed.
function syncQuickMatchAiFill(room) {
  if (!room || room.kind !== "quick-match" || room.matchMode !== "versus") {
    return;
  }

  if (room.botSeat || getRoomHumanCount(room) >= ROOM_CAPACITY) {
    cancelQuickMatchAiFill(room);
    return;
  }

  scheduleQuickMatchAiFill(room);
}

// Exposed so integration tests can fire the countdown on demand instead of sleeping on the clock.
function runQuickMatchAiFill(roomId) {
  return applyQuickMatchAiFill(getRoomServiceState().rooms.get(roomId));
}

function nextBotRequestId(room, tag) {
  room.botRequestSeq += 1;
  return `bot-${tag}-${room.roomId}-${room.botRequestSeq}`;
}

// Stamps the room's cross-round win history onto the round's frozen match summary. The engine owns
// everything the round can know about itself, but "this win ended a three-game streak" can only be
// answered by the room, so the answer is written once, right after the round completes, and travels
// to the client with the very next snapshot.
function recordRoomMatchOutcome(room) {
  const summary = room.roundState?.matchSummary;

  if (!summary) {
    return;
  }

  // Already stamped: the summary is frozen at completion, so a second pass would double-count.
  if (summary.winStreak > 0 || summary.streakBroken > 0) {
    return;
  }

  const winner = summary.winner === "A" || summary.winner === "B" ? summary.winner : "";

  // A tie, or the co-op board the two players solved together, leaves both streaks alone.
  if (!winner) {
    return;
  }

  const loser = winner === "A" ? "B" : "A";
  const streaks = room.winStreaks || { A: 0, B: 0 };
  const brokenStreak = Math.max(0, Number(streaks[loser] || 0));

  summary.streakBroken = brokenStreak;
  summary.winStreak = Number(streaks[winner] || 0) + 1;
  room.winStreaks = {
    A: winner === "A" ? summary.winStreak : 0,
    B: winner === "B" ? summary.winStreak : 0,
  };
}

function runArcadeBotTick(room, options = {}) {
  if (!room || room.matchMode !== "versus" || !room.botSeat) {
    return;
  }

  let roundState = room.roundState;

  if (!roundState || roundState.status !== "active") {
    return;
  }

  const now = Number.isFinite(options.now) ? Number(options.now) : Date.now();
  const pacing = room.botPacing || (room.botPacing = createBotPacingState());

  // A brand-new round (or one whose timer never armed) gets its opening pause here, so the first
  // move is always gated even if the room was created before the round existed.
  if (!pacing.nextBotMoveAt) {
    initBotPacingForRound(room, now);
  }

  // Still reading the board, or simply not due yet. `force` lets the integration tests drive one
  // deterministic turn without waiting on the wall clock.
  if (options.force !== true && now < pacing.nextBotMoveAt) {
    return;
  }

  const seat = room.botSeat;
  let changed = false;

  const move = chooseBotSudokuMove(roundState, seat, { now });

  if (move) {
    try {
      const submitted = submitAuthoritativeCell(roundState, {
        player: seat,
        requestId: nextBotRequestId(room, "cell"),
        roundId: roundState.roundId,
        cellIndex: move.cellIndex,
        digit: move.digit,
        action: "set",
        receivedAt: now,
      });
      roundState = submitted.roundState;
      changed = true;
    } catch (_error) {
      // The human claimed the square a beat earlier. Nothing to do.
    }
  }

  // The AI reaches for a power-up on the same paced beat a human would, never between moves, so it
  // cannot machine-gun tools the way the old fixed tick allowed.
  const tool = chooseBotArcadeTool(roundState, seat, { now });

  if (tool) {
    try {
      const casted = castAuthoritativeArcadeTool(roundState, {
        player: seat,
        requestId: nextBotRequestId(room, "tool"),
        roundId: roundState.roundId,
        tool,
        receivedAt: now,
      });
      roundState = casted.roundState;
      changed = true;
    } catch (_error) {
      // Out of energy or on cooldown; try again on the next beat.
    }
  }

  // Schedule the next beat from the player's live pace, so a faster human pulls a faster AI and a
  // slower one is met with patience. This is the one place the adaptive tempo is advanced.
  pacing.lastBotMoveAt = now;
  pacing.nextBotMoveAt = now + computeBotMoveDelay(room);

  if (changed) {
    room.roundState = roundState;
    recordRoomMatchOutcome(room);
    room.revision += 1;
    emitRoomSnapshot(room);
  }
}

function normalizeRoomReadyState(room) {
  if (!room.readyBy || typeof room.readyBy !== "object") {
    room.readyBy = { A: null, B: null };
  }

  room.readyBy.A = sanitizeReadySelection(room.readyBy.A);
  room.readyBy.B = sanitizeReadySelection(room.readyBy.B);
  room.startedSessionKey = typeof room.startedSessionKey === "string" && room.startedSessionKey
    ? room.startedSessionKey.slice(0, 96)
    : null;
}

function assignRoomSeats(room) {
  const activePlayers = [...room.players.values()]
    .filter((player) => !player.pendingDisconnect)
    .sort((left, right) => {
      if (left.joinedAt !== right.joinedAt) {
        return left.joinedAt - right.joinedAt;
      }

      return left.socketId.localeCompare(right.socketId);
    });

  room.seats = { A: null, B: null };

  activePlayers.forEach((player, index) => {
    const operator = index === 0 ? "A" : index === 1 ? "B" : null;
    player.operator = operator;

    if (operator) {
      room.seats[operator] = {
        clientId: player.clientId,
        identityKey: player.identityKey,
        identitySource: player.identitySource,
        authUserId: player.authUserId,
        joinedAt: player.joinedAt,
        lastSeenAt: player.lastSeenAt,
        page: player.page,
        displayName: player.displayName,
        avatarUrl: player.avatarUrl,
      };
    }
  });

  return activePlayers;
}

function buildRoomSnapshot(room, viewerSeat = null) {
  const activePlayers = assignRoomSeats(room);
  normalizeRoomReadyState(room);
  const viewer = viewerSeat === "A" || viewerSeat === "B" ? viewerSeat : null;

  return {
    protocolVersion: ROUND_PROTOCOL_VERSION,
    room: {
      roomId: room.roomId,
      roomCode: room.roomId,
      roomName: room.roomName,
      kind: room.kind,
      source: room.source,
      visibility: room.visibility,
      matchMode: room.matchMode,
      boardSize: room.roundState?.boardSize || room.boardSize || boardSpec.DEFAULT_BOARD_SIZE,
      maxPlayers: room.maxPlayers,
      botSeat: room.botSeat || null,
      // The difficulty band the resident AI is playing in, echoed to the client so both seats can
      // render which of the three was picked. Null for a room with no AI.
      botDifficulty: room.botSeat ? room.botDifficulty : null,
      // The countdown a client paints while it waits for the AI to take an empty Versus seat. It is
      // sent as a *remaining* duration rather than a wall-clock deadline so a client whose clock is
      // skewed from the server still counts down correctly.
      matchAiFillRemainingMs: room.matchAiFillAt ? Math.max(0, room.matchAiFillAt - Date.now()) : 0,
      hasPassword: Boolean(room.passwordHash),
      createdAt: room.createdAt,
      updatedAt: room.updatedAt,
      inviteUrl: room.inviteUrl,
      channelId: room.channelId || "",
      instanceId: room.instanceId || "",
      activityKey: room.activityKey || "",
    },
    lobby: {
      readyBy: room.readyBy,
      startedSessionKey: room.startedSessionKey,
    },
    revision: room.revision,
    sharedState: room.sharedState,
    roundState: room.roundState ? toPublicRoundState(room.roundState, Date.now(), viewer) : null,
    seats: room.seats,
    roster: activePlayers.map((player) => ({
      clientId: player.clientId,
      identityKey: player.identityKey,
      identitySource: player.identitySource,
      authUserId: player.authUserId,
      joinedAt: player.joinedAt,
      lastSeenAt: player.lastSeenAt,
      page: player.page,
      displayName: player.displayName,
      avatarUrl: player.avatarUrl,
      operator: player.operator,
      isBot: player.isBot === true,
    })),
    playerCount: activePlayers.filter((player) => player.operator).length,
  };
}

function emitRoomSnapshot(room, eventName = "room:snapshot") {
  const { io } = getRoomServiceState();

  room.updatedAt = Date.now();

  if (!io) {
    return;
  }

  const roomSockets = io.sockets?.adapter?.rooms?.get(room.roomId);

  if (!roomSockets || roomSockets.size === 0) {
    io.to(room.roomId).emit(eventName, buildRoomSnapshot(room));
    return;
  }

  roomSockets.forEach((socketId) => {
    const socket = io.sockets.sockets.get(socketId);

    if (!socket) {
      return;
    }

    const player = getSocketPlayer(room, socket);
    socket.emit(eventName, buildRoomSnapshot(room, player ? player.operator : null));
  });
}

function createRoom(options) {
  const { rooms } = getRoomServiceState();
  const room = {
    roomId: options.roomId,
    roomName: sanitizeRoomName(options.roomName || ""),
    kind: options.kind || "manual",
    source: options.source || "web",
    visibility: options.visibility || "private",
    matchMode: sanitizeMatchMode(options.matchMode),
    // The Classic board size the room plays on. It is chosen when the room is created and travels all
    // the way to the authoritative round, so both seats always resolve the same bank.
    boardSize: sanitizeBoardSize(options.boardSize),
    // A Versus room can be opened against the resident AI so a single player (and the Y8 review
    // pass) still gets a real opponent. The bot is a synthetic player, not a socket.
    botEnabled: options.bot === true,
    botSeat: null,
    botPlayerId: "",
    botTimer: null,
    botRequestSeq: 0,
    // Which of the three VS AI difficulty bands the resident AI plays in, and the per-room adaptive
    // state it reads (the player's measured pace plus the AI's next scheduled beat). Both are only
    // ever consulted for a bot room, so a two-human Versus match is unaffected.
    botDifficulty: sanitizeBotDifficulty(options.botDifficulty),
    botPacing: createBotPacingState(),
    // The pending "no human showed up" timer of a Versus quick-match room. Null unless one is armed.
    matchFillTimer: null,
    matchAiFillAt: 0,
    channelId: options.channelId || "",
    instanceId: options.instanceId || "",
    activityKey: options.activityKey || "",
    passwordHash: options.passwordHash || "",
    inviteUrl: options.inviteUrl || "",
    maxPlayers: Number(options.maxPlayers) > 0 ? Number(options.maxPlayers) : ROOM_CAPACITY,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    revision: 0,
    sharedState: null,
    roundState: null,
    // How many rounds in a row each seat has won in this room. It lives on the room rather than on
    // the round because it has to survive a restart, and it is what the settlement popup's "ended a
    // 3-win streak" line and the Boss Slayer badge are measured against.
    winStreaks: { A: 0, B: 0 },
    seats: { A: null, B: null },
    readyBy: { A: null, B: null },
    startedSessionKey: null,
    players: new Map(),
  };

  rooms.set(room.roomId, room);
  return room;
}

function generateDiscordActivityRoomId() {
  const { rooms } = getRoomServiceState();

  for (let attempt = 0; attempt < 5000; attempt += 1) {
    const candidate = `d-${crypto.randomBytes(5).toString("hex")}`;

    if (!rooms.has(candidate)) {
      return candidate;
    }
  }

  throw new Error("Unable to create a Discord activity room right now.");
}

function findDiscordActivityRoom(activityKey) {
  const { rooms } = getRoomServiceState();
  let candidate = null;

  rooms.forEach((room) => {
    if (candidate || room.kind !== "discord-activity") {
      return;
    }

    if (room.activityKey !== activityKey) {
      return;
    }

    candidate = room;
  });

  return candidate;
}

function getOrCreateDiscordActivityRoom(req, options = {}) {
  const activityKey = sanitizeGenericRoomId(options.activityKey || options.instanceId || options.channelId);

  if (!activityKey) {
    throw new Error("Discord activity context is missing. Join from the same Discord Activity instance.");
  }

  const existingRoom = findDiscordActivityRoom(activityKey);

  if (existingRoom) {
    return existingRoom;
  }

  const room = createRoom({
    roomId: generateDiscordActivityRoomId(),
    roomName: "",
    kind: "discord-activity",
    source: "discord",
    visibility: "discord-activity",
    matchMode: options.matchMode || "coop",
    boardSize: options.boardSize,
    bot: options.bot === true,
    botDifficulty: options.botDifficulty,
    channelId: sanitizeGenericRoomId(options.channelId),
    instanceId: sanitizeGenericRoomId(options.instanceId),
    activityKey,
    inviteUrl: "",
  });

  room.inviteUrl = getAbsoluteInviteUrl(req, room.roomId, "");
  return room;
}

function createManualRoom(req, options) {
  const { rooms } = getRoomServiceState();
  const requestedRoomName = sanitizeManualRoomName(options.roomName || "");
  const shouldAutoGenerateRoomName = options.autoRoomName === true;
  const roomId = requestedRoomName || (shouldAutoGenerateRoomName ? generateInviteRoomName() : "");
  const password = sanitizeString(options.password || "", 32);

  if (!requestedRoomName && !shouldAutoGenerateRoomName) {
    throw new Error("Room name is required. Use letters and numbers, like 7, a7, or b12.");
  }

  if (options.roomName && !requestedRoomName) {
    throw new Error("Room name is invalid. Use letters and numbers, like 7, a7, or b12.");
  }

  if (rooms.has(roomId)) {
    throw new Error("Room name already exists. Try a single digit or a letter+digit name like 7, a7, or b12.");
  }

  return createRoom({
    roomId,
    roomName: roomId,
    kind: "manual",
    source: options.source || "web",
    visibility: "private",
    matchMode: options.matchMode || "coop",
    boardSize: options.boardSize,
    bot: options.bot === true,
    botDifficulty: options.botDifficulty,
    passwordHash: password ? hashPassword(password) : "",
    inviteUrl: getAbsoluteInviteUrl(req, roomId, password),
  });
}

function createQuickMatchRoom(req, options = {}) {
  const room = createManualRoom(req, {
    roomName: "",
    password: "",
    source: "web",
    matchMode: options.matchMode || "coop",
    boardSize: options.boardSize,
    bot: options.bot === true,
    botDifficulty: options.botDifficulty,
    autoRoomName: true,
  });

  room.kind = "quick-match";
  room.visibility = "public";
  return room;
}

function findWebAutoMatchRoom(matchMode = "coop", boardSize = boardSpec.DEFAULT_BOARD_SIZE) {
  const { rooms } = getRoomServiceState();
  let candidate = null;
  const normalizedMatchMode = sanitizeMatchMode(matchMode);
  const normalizedBoardSize = sanitizeBoardSize(boardSize);

  rooms.forEach((room) => {
    if (candidate) {
      return;
    }

    if (room.visibility !== "public" || room.passwordHash || room.botEnabled) {
      return;
    }

    if (room.matchMode !== normalizedMatchMode) {
      return;
    }

    // A public room only ever pairs players who asked for the same board, so an auto-match on 4×4
    // never drops a player into a 9×9 room that happens to be open.
    if (sanitizeBoardSize(room.boardSize) !== normalizedBoardSize) {
      return;
    }

    if (getRoomPlayerCount(room) >= ROOM_CAPACITY) {
      return;
    }

    candidate = room;
  });

  return candidate;
}

function requireManualRoom(roomId) {
  const { rooms } = getRoomServiceState();
  const sanitizedRoomId = sanitizeManualRoomName(roomId);

  if (!sanitizedRoomId) {
    throw new Error("Room name is required. Use letters and numbers, like 7, a7, or b12.");
  }

  const room = rooms.get(sanitizedRoomId);

  if (!room) {
    throw new Error("Room not found.");
  }

  return room;
}

function validateRoomPassword(room, password) {
  const normalizedPassword = sanitizeString(password || "", 32);

  if (room.passwordHash && room.passwordHash !== hashPassword(normalizedPassword)) {
    throw new Error("Wrong room password.");
  }
}

function destroyRoom(roomId) {
  const { rooms, io } = getRoomServiceState();
  const room = rooms.get(roomId);

  if (!room) {
    return;
  }

  stopArcadeBotTimer(room);
  stopQuickMatchAiFill(room);

  if (io) {
    io.to(roomId).emit("room:destroyed", { roomId });
  }

  rooms.delete(roomId);
}

function scheduleRoomCleanup(roomId) {
  const { rooms } = getRoomServiceState();
  const room = rooms.get(roomId);

  if (!room || getRoomHumanCount(room) > 0) {
    return;
  }

  destroyRoom(roomId);
}

function getSocketPlayer(room, socket) {
  return room.players.get(socket.id) || null;
}

function assertRoomCapacity(room, socket) {
  const existingPlayer = getSocketPlayer(room, socket);

  if (existingPlayer) {
    return;
  }

  const activePlayers = [...room.players.values()].filter((player) => !player.pendingDisconnect);

  if (activePlayers.length >= room.maxPlayers) {
    throw new Error("Room is full.");
  }
}

function removeSocketFromRoom(socket) {
  const { rooms, socketRoomIndex } = getRoomServiceState();
  const currentRoomId = socketRoomIndex.get(socket.id);

  if (!currentRoomId) {
    return;
  }

  const room = rooms.get(currentRoomId);
  socketRoomIndex.delete(socket.id);
  socket.leave(currentRoomId);

  if (!room) {
    return;
  }

  const player = getSocketPlayer(room, socket);

  if (player) {
    if (!room.startedSessionKey && player.operator && room.readyBy?.[player.operator]) {
      room.readyBy[player.operator] = null;
    }

    room.players.delete(socket.id);
  }

  assignRoomSeats(room);

  // Only a resident human keeps a room alive; a bot left alone is torn down with it.
  if (getRoomHumanCount(room) === 0) {
    scheduleRoomCleanup(currentRoomId);
    return;
  }

  emitRoomSnapshot(room);
}

function getVerifiedPlayerIdentity(payload = {}, room = null) {
  const clientId = sanitizeClientId(payload.clientId);

  if (!clientId) {
    throw new Error("A valid clientId is required.");
  }

  const requiresDiscordIdentity = Boolean(
    payload.runtimeKind === "discord"
    || payload.source === "discord"
    || payload.authToken
    || room?.source === "discord"
    || room?.kind === "discord-activity",
  );

  if (!requiresDiscordIdentity) {
    return {
      clientId,
      identityKey: `web:${clientId}`,
      identitySource: "web",
      authUserId: "",
      displayName: sanitizeString(payload.displayName || "", 48),
      avatarUrl: "",
    };
  }

  const session = verifyDiscordActivitySessionToken(payload.authToken);

  return {
    clientId,
    identityKey: `discord:${session.userId}`,
    identitySource: "discord",
    authUserId: session.userId,
    displayName: sanitizeString(session.displayName || session.username || payload.displayName || "", 48),
    avatarUrl: sanitizeString(session.avatarUrl || "", 256),
  };
}

function upsertPlayerInRoom(room, socket, payload = {}, verifiedIdentity = null) {
  const { socketRoomIndex } = getRoomServiceState();
  const existing = getSocketPlayer(room, socket);
  const now = Date.now();
  const identity = verifiedIdentity || getVerifiedPlayerIdentity(payload, room);
  const player = existing || {
    socketId: socket.id,
    clientId: identity.clientId || socket.data.clientId || socket.id,
    identityKey: identity.identityKey,
    identitySource: identity.identitySource,
    authUserId: identity.authUserId,
    joinedAt: Number(payload.joinedAt) > 0 ? Number(payload.joinedAt) : now,
    lastSeenAt: now,
    page: sanitizePage(payload.page || ""),
    displayName: identity.displayName,
    avatarUrl: identity.avatarUrl,
    operator: null,
    pendingDisconnect: false,
  };

  player.clientId = identity.clientId || player.clientId;
  player.identityKey = identity.identityKey || player.identityKey;
  player.identitySource = identity.identitySource || player.identitySource;
  player.authUserId = identity.authUserId || player.authUserId || "";
  player.lastSeenAt = now;
  player.page = sanitizePage(payload.page || player.page || "");
  player.displayName = sanitizeString(identity.displayName || player.displayName || "", 48);
  player.avatarUrl = sanitizeString(identity.avatarUrl || player.avatarUrl || "", 256);
  player.pendingDisconnect = false;

  room.players.set(socket.id, player);
  socketRoomIndex.set(socket.id, room.roomId);
  socket.join(room.roomId);
  return player;
}

function joinRoom(socket, room, payload = {}) {
  const { socketRoomIndex } = getRoomServiceState();
  const currentRoomId = socketRoomIndex.get(socket.id);
  const identity = getVerifiedPlayerIdentity(payload, room);
  const identityKey = sanitizeIdentityKey(identity.identityKey) || sanitizeClientId(payload.clientId) || socket.data.clientId || "";

  if (currentRoomId && currentRoomId !== room.roomId) {
    removeSocketFromRoom(socket);
  }

  if (identityKey) {
    room.players.forEach((player, socketId) => {
      if (socketId !== socket.id && player.identityKey === identityKey) {
        room.players.delete(socketId);
        socketRoomIndex.delete(socketId);
      }
    });
  }

  assertRoomCapacity(room, socket);
  socket.data.clientId = identity.clientId;
  socket.data.identityKey = identity.identityKey;
  const joinedPlayer = upsertPlayerInRoom(room, socket, payload, identity);
  maybeAttachArcadeBot(room);
  syncQuickMatchAiFill(room);
  emitRoomSnapshot(room);
  return buildRoomSnapshot(room, joinedPlayer ? joinedPlayer.operator : null);
}

function getRoomPlayerByOperator(room, operator) {
  return [...room.players.values()].find((player) => !player.pendingDisconnect && player.operator === operator) || null;
}

function getActiveRoomActivityMetadata(payload = {}, room = null) {
  const activityKey = sanitizeGenericRoomId(payload.activityKey || room?.activityKey || payload.instanceId || payload.channelId);
  return {
    activityKey,
    channelId: sanitizeGenericRoomId(payload.channelId || room?.channelId),
    instanceId: sanitizeGenericRoomId(payload.instanceId || room?.instanceId),
  };
}

function setPlayerReadySelection(room, socket, selection) {
  normalizeRoomReadyState(room);
  assignRoomSeats(room);
  const player = getSocketPlayer(room, socket);

  if (!player || (player.operator !== "A" && player.operator !== "B")) {
    throw new Error("Join the room as Player A or Player B before changing ready status.");
  }

  room.readyBy[player.operator] = sanitizeReadySelection(selection);
  syncArcadeBotReady(room);
  const matchedSelection = (
    getRoomPlayerCount(room) >= ROOM_CAPACITY
    && room.readyBy.A
    && room.readyBy.B
    && room.readyBy.A.sessionKey === room.readyBy.B.sessionKey
  ) ? room.readyBy.A : null;

  if (matchedSelection) {
    ensureAuthoritativeRoomRound(room, matchedSelection);
  } else {
    room.startedSessionKey = null;
  }

  emitRoomSnapshot(room);
  return buildRoomSnapshot(room, player.operator);
}

function ensureAuthoritativeRoomRound(room, selection) {
  const normalizedSelection = sanitizeReadySelection(selection);

  if (!normalizedSelection) {
    throw new Error("Choose a valid puzzle before starting the round.");
  }

  if (
    room.roundState
    && room.roundState.status === "active"
    && room.roundState.sessionKey === normalizedSelection.sessionKey
  ) {
    room.startedSessionKey = normalizedSelection.sessionKey;
    return room.roundState;
  }

  if (room.roundState && room.roundState.status === "active") {
    throw new Error("A room round is already active.");
  }

  room.startedSessionKey = normalizedSelection.sessionKey;
  room.roundState = createAuthoritativeRoundState({
    matchMode: room.matchMode,
    selection: normalizedSelection,
  });
  // A fresh round restarts the AI's opening pause from zero, so the player always gets to read a new
  // board before the opponent starts filling it.
  initBotPacingForRound(room);
  return room.roundState;
}

function startRoomRound(room, socket, selection) {
  normalizeRoomReadyState(room);
  assignRoomSeats(room);
  const player = getSocketPlayer(room, socket);

  if (!player || (player.operator !== "A" && player.operator !== "B")) {
    throw new Error("Join the room as Player A or Player B before starting the round.");
  }

  const normalizedSelection = sanitizeReadySelection(selection);

  if (!normalizedSelection) {
    throw new Error("Choose a valid puzzle before starting the round.");
  }

  if (getRoomPlayerCount(room) < ROOM_CAPACITY) {
    throw new Error("Both players must join before the round can start.");
  }

  if (!room.readyBy.A || !room.readyBy.B) {
    throw new Error("Both players must press Ready before the round can start.");
  }

  if (room.readyBy.A.sessionKey !== room.readyBy.B.sessionKey) {
    throw new Error("Both players must confirm the same puzzle before the round can start.");
  }

  if (room.readyBy.A.sessionKey !== normalizedSelection.sessionKey) {
    throw new Error("Your current puzzle does not match the ready-checked room puzzle.");
  }

  ensureAuthoritativeRoomRound(room, normalizedSelection);
  emitRoomSnapshot(room);
  return buildRoomSnapshot(room, player.operator);
}

function resetRoomServiceState() {
  const { rooms } = getRoomServiceState();

  rooms.forEach((room) => {
    stopArcadeBotTimer(room);
    stopQuickMatchAiFill(room);
  });

  globalThis.__SUDOKU_ROOM_SERVICE_STATE__ = {
    rooms: new Map(),
    socketRoomIndex: new Map(),
    io: null,
  };
}

function attachRoomSocketHandlers(io) {
  const serviceState = getRoomServiceState();
  serviceState.io = io;

  if (io.__sudokuRoomHandlersAttached) {
    return;
  }

  io.__sudokuRoomHandlersAttached = true;

  io.on("connection", (socket) => {
    socket.data.clientId = "";
    socket.data.identityKey = "";

    function getInviteRequestHeaders(payload = {}) {
      return {
        host: payload.host || socket.handshake.headers.host || "localhost",
        "x-forwarded-proto": sanitizeForwardedProto(payload.forwardedProto) || socket.handshake.headers["x-forwarded-proto"] || "http",
      };
    }

    socket.on("room:create", (payload = {}, callback = () => {}) => {
      try {
        // Verify identity *before* the room exists. `joinRoom()` verifies it again, but by then the
        // room has already been registered, so a rejected identity used to leave an orphan room
        // behind — a ghost room nothing could join and no player was ever in.
        getVerifiedPlayerIdentity(payload);
        const reqLike = { headers: getInviteRequestHeaders(payload) };
        const room = createManualRoom(reqLike, {
          roomName: payload.roomName || "",
          autoRoomName: payload.autoRoomName === true,
          password: payload.password || "",
          source: payload.source === "discord" ? "discord" : "web",
          matchMode: payload.matchMode || "coop",
          boardSize: payload.boardSize,
          bot: payload.bot === true,
          botDifficulty: payload.botDifficulty,
        });
        const snapshot = joinRoom(socket, room, payload);
        callback({ ok: true, snapshot });
      } catch (error) {
        callback({ ok: false, error: error.message || "Failed to create room." });
      }
    });

    socket.on("room:auto_join", (payload = {}, callback = () => {}) => {
      try {
        const reqLike = { headers: getInviteRequestHeaders(payload) };
        const wantsBot = payload.bot === true;
        const requestedBoardSize = sanitizeBoardSize(payload.boardSize);
        let room;

        if (payload.runtimeKind === "discord") {
          const activity = getActiveRoomActivityMetadata(payload);
          room = getOrCreateDiscordActivityRoom(reqLike, {
            activityKey: activity.activityKey,
            channelId: activity.channelId,
            instanceId: activity.instanceId,
            matchMode: payload.matchMode || "coop",
            boardSize: requestedBoardSize,
            bot: wantsBot,
            botDifficulty: payload.botDifficulty,
          });
        } else if (wantsBot) {
          // A solo-vs-AI match never shares a public room: the AI takes the second seat, so the room
          // is created fresh and kept to the one human who asked for it.
          room = createQuickMatchRoom(reqLike, {
            matchMode: payload.matchMode || "coop",
            boardSize: requestedBoardSize,
            bot: true,
            botDifficulty: payload.botDifficulty,
          });
        } else {
          room = findWebAutoMatchRoom(payload.matchMode || "coop", requestedBoardSize);

          if (!room) {
            room = createQuickMatchRoom(reqLike, {
              matchMode: payload.matchMode || "coop",
              boardSize: requestedBoardSize,
            });
          }
        }

        const snapshot = joinRoom(socket, room, payload);
        callback({ ok: true, snapshot });
      } catch (error) {
        callback({ ok: false, error: error.message || "Auto join failed." });
      }
    });

    socket.on("room:join", (payload = {}, callback = () => {}) => {
      try {
        const room = requireManualRoom(payload.roomId || payload.roomCode);
        validateRoomPassword(room, payload.password);
        const snapshot = joinRoom(socket, room, payload);
        callback({ ok: true, snapshot });
      } catch (error) {
        callback({ ok: false, error: error.message || "Join room failed." });
      }
    });

    socket.on("room:resume", (payload = {}, callback = () => {}) => {
      try {
        const { rooms } = getRoomServiceState();
        const roomId = sanitizeGenericRoomId(payload.roomId || payload.roomCode);

        if (!roomId || !rooms.has(roomId)) {
          throw new Error("Room not found.");
        }

        const room = rooms.get(roomId);
        validateRoomPassword(room, payload.password);
        const snapshot = joinRoom(socket, room, payload);
        callback({ ok: true, snapshot });
      } catch (error) {
        callback({ ok: false, error: error.message || "Resume room failed." });
      }
    });

    socket.on("room:ping", (payload = {}, callback = () => {}) => {
      try {
        const { rooms, socketRoomIndex } = getRoomServiceState();
        const roomId = socketRoomIndex.get(socket.id);

        if (!roomId || !rooms.has(roomId)) {
          throw new Error("Room not found.");
        }

        const room = rooms.get(roomId);
        const player = upsertPlayerInRoom(room, socket, payload);
        const snapshot = buildRoomSnapshot(room, player ? player.operator : null);
        callback({ ok: true, snapshot });
      } catch (error) {
        callback({ ok: false, error: error.message || "Ping failed." });
      }
    });

    socket.on("room:state_sync", (payload = {}, callback = () => {}) => {
      try {
        const { rooms, socketRoomIndex } = getRoomServiceState();
        const roomId = socketRoomIndex.get(socket.id);

        if (!roomId || !rooms.has(roomId)) {
          throw new Error("Room not found.");
        }

        const room = rooms.get(roomId);
        const player = upsertPlayerInRoom(room, socket, payload);
        const viewer = player ? player.operator : null;

        if (room.roundState) {
          callback({
            ok: false,
            error: `This multiplayer round uses protocol v${ROUND_PROTOCOL_VERSION}. Refresh to continue.`,
            snapshot: buildRoomSnapshot(room, viewer),
          });
          return;
        }

        const baseRevision = Number(payload.baseRevision);

        if (Number.isFinite(baseRevision) && baseRevision < room.revision) {
          callback({
            ok: false,
            error: "Revision mismatch.",
            snapshot: buildRoomSnapshot(room, viewer),
          });
          return;
        }

        const nextSharedState = payload.sharedState && typeof payload.sharedState === "object"
          ? payload.sharedState
          : room.sharedState;

        if (nextSharedState && typeof nextSharedState === "object") {
          nextSharedState.gameStart = {
            readyBy: room.readyBy,
            startedSessionKey: room.startedSessionKey,
          };
        }

        room.sharedState = nextSharedState;
        room.revision += 1;
        emitRoomSnapshot(room);
        callback({ ok: true, snapshot: buildRoomSnapshot(room, viewer) });
      } catch (error) {
        callback({ ok: false, error: error.message || "State sync failed." });
      }
    });

    socket.on("room:cell_submit", (payload = {}, callback = () => {}) => {
      try {
        const { rooms, socketRoomIndex } = getRoomServiceState();
        const roomId = socketRoomIndex.get(socket.id);

        if (!roomId || !rooms.has(roomId)) {
          throw new Error("Room not found.");
        }

        const room = rooms.get(roomId);
        const player = upsertPlayerInRoom(room, socket, payload);

        if (!room.roundState) {
          throw new Error("Round is not active.");
        }

        if (!player || (player.operator !== "A" && player.operator !== "B")) {
          throw new Error("Join the room as Player A or Player B before submitting.");
        }

        const result = submitAuthoritativeCell(room.roundState, {
          player: player.operator,
          requestId: payload.requestId,
          roundId: payload.roundId,
          cellIndex: payload.cellIndex,
          digit: payload.digit,
          action: payload.action,
          clientSeq: payload.clientSeq,
          baseRoundRevision: payload.baseRoundRevision,
          observedCellVersion: payload.observedCellVersion,
          observedCellLocked: payload.observedCellLocked,
          receivedAt: Date.now(),
        });

        room.roundState = result.roundState;
        // Feed the adaptive AI: a correct human fill in a bot room is one more sample of the player's
        // real solving pace. A two-human room never has a botSeat, so nothing is recorded for it.
        if (room.botSeat && result.accepted && !result.duplicate) {
          const filledIndex = Number(payload.cellIndex);
          const submittedCell = Number.isInteger(filledIndex) ? result.roundState.cells[filledIndex] : null;
          const isCorrectFill = Boolean(
            submittedCell
            && submittedCell.value
            && submittedCell.lastCommitBy === player.operator
            && submittedCell.value === result.roundState.solution[filledIndex],
          );

          if (isCorrectFill) {
            recordHumanFillPace(room);
          }
        }
        recordRoomMatchOutcome(room);
        room.revision += 1;
        emitRoomSnapshot(room);
        callback({
          ok: true,
          duplicate: result.duplicate,
          snapshot: buildRoomSnapshot(room, player.operator),
        });
      } catch (error) {
        const { rooms, socketRoomIndex } = getRoomServiceState();
        const roomId = socketRoomIndex.get(socket.id);
        const room = roomId && rooms.has(roomId) ? rooms.get(roomId) : null;
        const viewer = room ? getSocketPlayer(room, socket) : null;

        callback({
          ok: false,
          error: error.message || "Cell submission failed.",
          snapshot: room ? buildRoomSnapshot(room, viewer ? viewer.operator : null) : undefined,
        });
      }
    });

    socket.on("room:arcade_cast", (payload = {}, callback = () => {}) => {
      try {
        const { rooms, socketRoomIndex } = getRoomServiceState();
        const roomId = socketRoomIndex.get(socket.id);

        if (!roomId || !rooms.has(roomId)) {
          throw new Error("Room not found.");
        }

        const room = rooms.get(roomId);
        const player = upsertPlayerInRoom(room, socket, payload);

        if (!room.roundState) {
          throw new Error("Round is not active.");
        }

        if (!player || (player.operator !== "A" && player.operator !== "B")) {
          throw new Error("Join the room as Player A or Player B before casting.");
        }

        const result = castAuthoritativeArcadeTool(room.roundState, {
          player: player.operator,
          requestId: payload.requestId,
          roundId: payload.roundId,
          tool: payload.tool,
          clientSeq: payload.clientSeq,
          receivedAt: Date.now(),
        });

        room.roundState = result.roundState;
        room.revision += 1;
        emitRoomSnapshot(room);
        callback({
          ok: true,
          duplicate: result.duplicate,
          blocked: result.blocked,
          reason: result.reason,
          tool: result.tool,
          snapshot: buildRoomSnapshot(room, player.operator),
        });
      } catch (error) {
        const { rooms, socketRoomIndex } = getRoomServiceState();
        const roomId = socketRoomIndex.get(socket.id);
        const room = roomId && rooms.has(roomId) ? rooms.get(roomId) : null;
        const viewer = room ? getSocketPlayer(room, socket) : null;

        callback({
          ok: false,
          error: error.message || "Arcade cast failed.",
          snapshot: room ? buildRoomSnapshot(room, viewer ? viewer.operator : null) : undefined,
        });
      }
    });

    socket.on("room:cell_undo", (payload = {}, callback = () => {}) => {
      try {
        const { rooms, socketRoomIndex } = getRoomServiceState();
        const roomId = socketRoomIndex.get(socket.id);

        if (!roomId || !rooms.has(roomId)) {
          throw new Error("Room not found.");
        }

        const room = rooms.get(roomId);
        const player = upsertPlayerInRoom(room, socket, payload);

        if (!room.roundState) {
          throw new Error("Round is not active.");
        }

        if (!player || (player.operator !== "A" && player.operator !== "B")) {
          throw new Error("Join the room as Player A or Player B before undoing.");
        }

        const result = undoAuthoritativeCell(room.roundState, {
          player: player.operator,
          requestId: payload.requestId,
          roundId: payload.roundId,
          clientSeq: payload.clientSeq,
          receivedAt: Date.now(),
        });

        room.roundState = result.roundState;
        recordRoomMatchOutcome(room);
        room.revision += 1;
        emitRoomSnapshot(room);
        callback({
          ok: true,
          duplicate: result.duplicate,
          undone: result.undone,
          snapshot: buildRoomSnapshot(room, player.operator),
        });
      } catch (error) {
        const { rooms, socketRoomIndex } = getRoomServiceState();
        const roomId = socketRoomIndex.get(socket.id);
        const room = roomId && rooms.has(roomId) ? rooms.get(roomId) : null;
        const viewer = room ? getSocketPlayer(room, socket) : null;

        callback({
          ok: false,
          error: error.message || "Undo failed.",
          snapshot: room ? buildRoomSnapshot(room, viewer ? viewer.operator : null) : undefined,
        });
      }
    });

    socket.on("room:restart_vote", (payload = {}, callback = () => {}) => {
      try {
        const { rooms, socketRoomIndex } = getRoomServiceState();
        const roomId = socketRoomIndex.get(socket.id);

        if (!roomId || !rooms.has(roomId)) {
          throw new Error("Room not found.");
        }

        const room = rooms.get(roomId);
        const player = upsertPlayerInRoom(room, socket, payload);

        if (!room.roundState) {
          throw new Error("Round is not active.");
        }

        if (!player || (player.operator !== "A" && player.operator !== "B")) {
          throw new Error("Join the room as Player A or Player B before restarting.");
        }

        const result = setAuthoritativeRestartVote(room.roundState, {
          player: player.operator,
          requestId: payload.requestId,
          roundId: payload.roundId,
          vote: payload.vote !== false,
          clientSeq: payload.clientSeq,
          receivedAt: Date.now(),
        });

        room.roundState = result.roundState;
        // A restart raises a fresh board, so the AI's opening pause is armed again from zero.
        if (result.restarted) {
          initBotPacingForRound(room);
        }
        room.revision += 1;
        emitRoomSnapshot(room);
        callback({
          ok: true,
          duplicate: result.duplicate,
          restarted: result.restarted,
          snapshot: buildRoomSnapshot(room, player.operator),
        });
      } catch (error) {
        const { rooms, socketRoomIndex } = getRoomServiceState();
        const roomId = socketRoomIndex.get(socket.id);
        const room = roomId && rooms.has(roomId) ? rooms.get(roomId) : null;
        const viewer = room ? getSocketPlayer(room, socket) : null;

        callback({
          ok: false,
          error: error.message || "Restart vote failed.",
          snapshot: room ? buildRoomSnapshot(room, viewer ? viewer.operator : null) : undefined,
        });
      }
    });

    socket.on("room:set_ready", (payload = {}, callback = () => {}) => {
      try {
        const { rooms, socketRoomIndex } = getRoomServiceState();
        const roomId = socketRoomIndex.get(socket.id);

        if (!roomId || !rooms.has(roomId)) {
          throw new Error("Room not found.");
        }

        const room = rooms.get(roomId);
        upsertPlayerInRoom(room, socket, payload);
        const snapshot = setPlayerReadySelection(room, socket, payload.selection || null);
        callback({ ok: true, snapshot });
      } catch (error) {
        callback({ ok: false, error: error.message || "Ready update failed." });
      }
    });

    socket.on("room:start_round", (payload = {}, callback = () => {}) => {
      try {
        const { rooms, socketRoomIndex } = getRoomServiceState();
        const roomId = socketRoomIndex.get(socket.id);

        if (!roomId || !rooms.has(roomId)) {
          throw new Error("Room not found.");
        }

        const room = rooms.get(roomId);
        upsertPlayerInRoom(room, socket, payload);
        const snapshot = startRoomRound(room, socket, payload.selection);
        callback({ ok: true, snapshot });
      } catch (error) {
        callback({ ok: false, error: error.message || "Start round failed." });
      }
    });

    socket.on("room:leave", (_payload = {}, callback = () => {}) => {
      try {
        removeSocketFromRoom(socket);
        callback({ ok: true });
      } catch (error) {
        callback({ ok: false, error: error.message || "Leave room failed." });
      }
    });

    socket.on("disconnect", () => {
      const { rooms, socketRoomIndex } = getRoomServiceState();
      const roomId = socketRoomIndex.get(socket.id);

      if (!roomId || !rooms.has(roomId)) {
        socketRoomIndex.delete(socket.id);
        return;
      }

      const room = rooms.get(roomId);
      const player = getSocketPlayer(room, socket);

      if (!player) {
        socketRoomIndex.delete(socket.id);
        return;
      }

      player.pendingDisconnect = true;

      setTimeout(() => {
        const { rooms: latestRooms } = getRoomServiceState();
        const activeRoom = latestRooms.get(roomId);
        const activePlayer = activeRoom?.players.get(socket.id);

        if (!activeRoom || !activePlayer || !activePlayer.pendingDisconnect) {
          return;
        }

        removeSocketFromRoom(socket);
      }, ROOM_REJOIN_GRACE_MS);
    });
  });
}

function getRoomServiceHealth() {
  const { rooms, io } = getRoomServiceState();

  return {
    ok: true,
    protocolVersion: ROUND_PROTOCOL_VERSION,
    rooms: rooms.size,
    sockets: io?.engine?.clientsCount || 0,
  };
}

module.exports = {
  SOCKET_IO_PATH,
  attachRoomSocketHandlers,
  getRoomServiceHealth,
  resetRoomServiceState,
  // Exposed so integration tests can drive one deterministic AI turn instead of sleeping on the
  // wall-clock interval.
  runArcadeBotTick,
  // Exposed so integration tests can fire the Quick Match fill countdown on demand instead of
  // sleeping the full ten seconds.
  runQuickMatchAiFill,
};
