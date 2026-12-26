const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");

const { Server } = require("socket.io");
const { io: createClient } = require("socket.io-client");

const {
  SOCKET_IO_PATH,
  attachRoomSocketHandlers,
  resetRoomServiceState,
  runArcadeBotTick,
  runQuickMatchAiFill,
} = require("./room-service");
const { resolveAuthoritativeSelection } = require("./room-round-engine");

function createSelection(overrides = {}) {
  return {
    ...resolveAuthoritativeSelection({
      difficulty: "easy",
      puzzleIndex: 0,
    }),
    ...overrides,
  };
}

// The same selection, resolved against one of the smaller boards. The puzzle id is size-prefixed
// (`b4-` / `b6-`), which is what the ready-check and the round engine key off.
function createSelectionForSize(boardSize, overrides = {}) {
  return {
    ...resolveAuthoritativeSelection({
      difficulty: "easy",
      puzzleIndex: 0,
      boardSize,
    }),
    ...overrides,
  };
}

function createBotRoomPayload(baseUrl, clientId, boardSize, overrides = {}) {
  return {
    clientId,
    joinedAt: 1,
    page: "index",
    displayName: "Solo Human",
    autoRoomName: true,
    matchMode: "versus",
    boardSize,
    bot: true,
    host: baseUrl.replace(/^https?:\/\//, ""),
    forwardedProto: "http",
    ...overrides,
  };
}

function waitForConnect(socket) {
  return new Promise((resolve, reject) => {
    if (socket.connected) {
      resolve();
      return;
    }

    const cleanup = () => {
      socket.off("connect", handleConnect);
      socket.off("connect_error", handleError);
    };

    const handleConnect = () => {
      cleanup();
      resolve();
    };

    const handleError = (error) => {
      cleanup();
      reject(error);
    };

    socket.on("connect", handleConnect);
    socket.on("connect_error", handleError);
  });
}

function emitAck(socket, eventName, payload) {
  return new Promise((resolve, reject) => {
    socket.emit(eventName, payload, (response = {}) => {
      if (!response.ok) {
        reject(new Error(response.error || `${eventName} failed.`));
        return;
      }

      resolve(response.snapshot || response);
    });
  });
}

function emitRawAck(socket, eventName, payload) {
  return new Promise((resolve) => {
    socket.emit(eventName, payload, (response = {}) => {
      resolve(response);
    });
  });
}

function getRoom(roomId) {
  return globalThis.__SUDOKU_ROOM_SERVICE_STATE__.rooms.get(roomId);
}

// The bot otherwise mutates the room on its own paced clock (see `ARCADE_BOT_TICK_MS`). Tests drive
// it by hand so a turn is deterministic and nothing races the assertions.
function pauseBotClock(room) {
  if (room && room.botTimer) {
    clearInterval(room.botTimer);
    room.botTimer = null;
  }
}

async function createTestHarness(t) {
  resetRoomServiceState();

  const server = http.createServer((_req, res) => {
    res.writeHead(404);
    res.end();
  });

  const io = new Server(server, {
    path: SOCKET_IO_PATH,
    cors: {
      origin: true,
      credentials: true,
    },
    serveClient: false,
  });

  attachRoomSocketHandlers(io);

  await new Promise((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });

  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  const baseUrl = `http://127.0.0.1:${port}`;
  const cleanupSockets = [];

  t.after(async () => {
    await Promise.all(
      cleanupSockets.map((socket) => new Promise((resolve) => {
        if (!socket.connected) {
          resolve();
          return;
        }

        socket.once("disconnect", resolve);
        socket.disconnect();
      })),
    );

    await new Promise((resolve) => io.close(resolve));

    if (server.listening) {
      await new Promise((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error);
            return;
          }

          resolve();
        });
      });
    }

    resetRoomServiceState();
  });

  function makeClient() {
    const socket = createClient(baseUrl, {
      path: SOCKET_IO_PATH,
      transports: ["websocket"],
      forceNew: true,
    });
    cleanupSockets.push(socket);
    return socket;
  }

  return { baseUrl, makeClient };
}

test("a Versus room opened against the AI seats Kali AI and starts once the human readies", async (t) => {
  const harness = await createTestHarness(t);
  const human = harness.makeClient();
  await waitForConnect(human);

  const created = await emitAck(human, "room:create", {
    clientId: "client-solo-1",
    joinedAt: 1,
    page: "index",
    displayName: "Solo Human",
    autoRoomName: true,
    matchMode: "versus",
    bot: true,
    host: harness.baseUrl.replace(/^https?:\/\//, ""),
    forwardedProto: "http",
  });

  const roomId = created.room.roomId;
  assert.equal(created.room.matchMode, "versus");
  assert.equal(created.room.botSeat, "B");

  const botEntry = created.roster.find((entry) => entry.isBot);
  const humanEntry = created.roster.find((entry) => !entry.isBot);
  assert.ok(botEntry, "the AI opponent is listed in the roster");
  assert.equal(botEntry.displayName, "Kali AI");
  assert.equal(botEntry.operator, "B");
  assert.equal(humanEntry.operator, "A");

  pauseBotClock(getRoom(roomId));

  const ready = await emitAck(human, "room:set_ready", {
    clientId: "client-solo-1",
    joinedAt: 1,
    page: "index",
    selection: createSelection(),
  });

  assert.ok(ready.roundState, "the AI auto-readies so a single press of Ready starts the round");
  assert.equal(ready.roundState.matchMode, "versus");
  assert.equal(ready.roundState.arcade.A.energy, 0);
  assert.equal(ready.roundState.arcade.B.energy, 0);
  assert.ok(ready.roundState.arcadeRules);
});

test("the AI fills squares, banks energy and turns a tool on the human, all server-authoritative", async (t) => {
  const harness = await createTestHarness(t);
  const human = harness.makeClient();
  await waitForConnect(human);

  const created = await emitAck(human, "room:create", {
    clientId: "client-solo-2",
    joinedAt: 1,
    page: "index",
    displayName: "Solo Human",
    autoRoomName: true,
    matchMode: "versus",
    bot: true,
    host: harness.baseUrl.replace(/^https?:\/\//, ""),
    forwardedProto: "http",
  });

  const roomId = created.room.roomId;
  await emitAck(human, "room:set_ready", {
    clientId: "client-solo-2",
    joinedAt: 1,
    page: "index",
    selection: createSelection(),
  });

  const room = getRoom(roomId);
  pauseBotClock(room);
  const botSeat = room.botSeat;
  const humanSeat = botSeat === "A" ? "B" : "A";

  // `force` skips the adaptive pacing gate (the AI now waits out the opening pause and the player's
  // measured pace) so the test can drive deterministic turns without waiting on the wall clock.
  for (let tick = 0; tick < 4; tick += 1) {
    runArcadeBotTick(room, { force: true });
  }

  assert.ok(room.roundState.scores[botSeat] > 0, "the AI claimed at least one square");

  const castSomething = room.roundState.arcade[humanSeat].attack
    || room.roundState.arcade[botSeat].shield;
  assert.ok(castSomething, "with energy banked the AI spends a tool on the human");

  if (room.roundState.arcade[humanSeat].attack) {
    const attack = room.roundState.arcade[humanSeat].attack;
    assert.ok(attack.expiresAt > attack.startedAt);
    assert.ok(["ink_bomb", "earthquake", "freeze_lock"].includes(attack.kind));
  }
});

test("a Versus room carries the board size it was created on into the round and its Arcade rules", async (t) => {
  const harness = await createTestHarness(t);
  const human = harness.makeClient();
  await waitForConnect(human);

  const created = await emitAck(human, "room:create", createBotRoomPayload(harness.baseUrl, "client-size-6", 6));

  assert.equal(created.room.boardSize, 6, "the room holds the size the player asked for");
  pauseBotClock(getRoom(created.room.roomId));

  const selection = createSelectionForSize(6);
  // The puzzle id carries the size, and the session key stays the plain `difficulty:puzzleId` string
  // every ready-check already compares.
  assert.equal(selection.boardSize, 6);
  assert.match(selection.puzzleId, /^b6-/);

  const ready = await emitAck(human, "room:set_ready", {
    clientId: "client-size-6",
    joinedAt: 1,
    page: "index",
    selection,
  });

  assert.ok(ready.roundState, "the AI auto-readies against the same 6×6 selection");
  assert.equal(ready.roundState.boardSize, 6);
  assert.equal(ready.roundState.cells.length, 36, "a 6×6 round is a 36-cell board");
  // 6×6 keeps the 9×9 cadence: a new energy every third consecutive first-try square.
  assert.equal(ready.roundState.arcadeRules.comboPerEnergy, 3);
});

test("a 4×4 lightning room pays energy every second square so a short round still has a duel", async (t) => {
  const harness = await createTestHarness(t);
  const human = harness.makeClient();
  await waitForConnect(human);

  const created = await emitAck(human, "room:create", createBotRoomPayload(harness.baseUrl, "client-size-4", 4));

  assert.equal(created.room.boardSize, 4);
  pauseBotClock(getRoom(created.room.roomId));

  const selection = createSelectionForSize(4);
  assert.equal(selection.boardSize, 4);
  assert.match(selection.puzzleId, /^b4-/);

  const ready = await emitAck(human, "room:set_ready", {
    clientId: "client-size-4",
    joinedAt: 1,
    page: "index",
    selection,
  });

  assert.ok(ready.roundState);
  assert.equal(ready.roundState.boardSize, 4);
  assert.equal(ready.roundState.cells.length, 16, "a 4×4 round is a 16-cell board");
  // The 16-cell board pays twice as fast, which is what lets a very short round reach a power-up.
  assert.equal(ready.roundState.arcadeRules.comboPerEnergy, 2);
});

test("the human casts an earned tool through room:arcade_cast and the server owns the clock", async (t) => {
  const harness = await createTestHarness(t);
  const human = harness.makeClient();
  await waitForConnect(human);

  const created = await emitAck(human, "room:create", {
    clientId: "client-solo-3",
    joinedAt: 1,
    page: "index",
    displayName: "Solo Human",
    autoRoomName: true,
    matchMode: "versus",
    bot: true,
    host: harness.baseUrl.replace(/^https?:\/\//, ""),
    forwardedProto: "http",
  });

  const roomId = created.room.roomId;
  await emitAck(human, "room:set_ready", {
    clientId: "client-solo-3",
    joinedAt: 1,
    page: "index",
    selection: createSelection(),
  });

  const room = getRoom(roomId);
  pauseBotClock(room);
  const humanSeat = room.botSeat === "A" ? "B" : "A";
  const botSeat = room.botSeat;
  const roundId = room.roundState.roundId;

  // Grant the resource the server would have paid out over a combo, then cast through the socket.
  room.roundState.arcade[humanSeat].energy = 1;

  const cast = await emitRawAck(human, "room:arcade_cast", {
    clientId: "client-solo-3",
    joinedAt: 1,
    page: "index",
    requestId: "req-cast-human-1",
    roundId,
    tool: "ink_bomb",
    clientSeq: 1,
  });

  assert.equal(cast.ok, true);
  assert.equal(cast.tool, "ink_bomb");
  assert.equal(cast.snapshot.roundState.arcade[humanSeat].energy, 0);
  assert.ok(cast.snapshot.roundState.arcade[humanSeat].cooldownRemainingMs > 0);
  assert.equal(cast.snapshot.roundState.arcade[botSeat].attack.kind, "ink_bomb");

  // The cooldown the server stamped refuses an immediate second strike.
  const second = await emitRawAck(human, "room:arcade_cast", {
    clientId: "client-solo-3",
    joinedAt: 1,
    page: "index",
    requestId: "req-cast-human-2",
    roundId,
    tool: "earthquake",
    clientSeq: 2,
  });

  assert.equal(second.ok, false);
  assert.match(second.error, /energy|cooling down/i);
});

test("arcade tools are refused in a Classic co-op room", async (t) => {
  const harness = await createTestHarness(t);
  const clientA = harness.makeClient();
  const clientB = harness.makeClient();
  await Promise.all([waitForConnect(clientA), waitForConnect(clientB)]);

  const created = await emitAck(clientA, "room:create", {
    clientId: "client-coop-1",
    joinedAt: 1,
    page: "index",
    displayName: "Player A",
    autoRoomName: true,
    matchMode: "coop",
    host: harness.baseUrl.replace(/^https?:\/\//, ""),
    forwardedProto: "http",
  });

  const roomId = created.room.roomId;
  const selection = createSelection();

  await emitAck(clientB, "room:join", {
    clientId: "client-coop-2",
    joinedAt: 2,
    page: "player-b",
    displayName: "Player B",
    roomId,
  });

  await emitAck(clientA, "room:set_ready", {
    clientId: "client-coop-1",
    joinedAt: 1,
    page: "index",
    selection,
  });

  const ready = await emitAck(clientB, "room:set_ready", {
    clientId: "client-coop-2",
    joinedAt: 2,
    page: "player-b",
    selection,
  });

  const response = await emitRawAck(clientA, "room:arcade_cast", {
    clientId: "client-coop-1",
    joinedAt: 1,
    page: "index",
    requestId: "req-cast-coop-1",
    roundId: ready.roundState.roundId,
    tool: "ink_bomb",
    clientSeq: 1,
  });

  assert.equal(response.ok, false);
  assert.match(response.error, /Versus mode/);
});

test("a plain two-human Versus room stays bot-free", async (t) => {
  const harness = await createTestHarness(t);
  const clientA = harness.makeClient();
  const clientB = harness.makeClient();
  await Promise.all([waitForConnect(clientA), waitForConnect(clientB)]);

  const created = await emitAck(clientA, "room:create", {
    clientId: "client-vs-1",
    joinedAt: 1,
    page: "index",
    displayName: "Player A",
    autoRoomName: true,
    matchMode: "versus",
    host: harness.baseUrl.replace(/^https?:\/\//, ""),
    forwardedProto: "http",
  });

  assert.equal(created.room.botSeat, null);
  assert.equal(created.roster.some((entry) => entry.isBot), false);

  const joined = await emitAck(clientB, "room:join", {
    clientId: "client-vs-2",
    joinedAt: 2,
    page: "player-b",
    displayName: "Player B",
    roomId: created.room.roomId,
  });

  assert.equal(joined.playerCount, 2);
  assert.equal(joined.roster.some((entry) => entry.isBot), false);
});

test("leaving the AI room tears it down instead of letting the bot keep it alive", async (t) => {
  const harness = await createTestHarness(t);
  const human = harness.makeClient();
  await waitForConnect(human);

  const created = await emitAck(human, "room:create", {
    clientId: "client-solo-4",
    joinedAt: 1,
    page: "index",
    displayName: "Solo Human",
    autoRoomName: true,
    matchMode: "versus",
    bot: true,
    host: harness.baseUrl.replace(/^https?:\/\//, ""),
    forwardedProto: "http",
  });

  const roomId = created.room.roomId;
  assert.ok(getRoom(roomId));

  await emitAck(human, "room:leave", { clientId: "client-solo-4" });

  assert.equal(getRoom(roomId), undefined);
});

test("a Versus Quick Match room arms a 10s AI fill and hands the empty seat to Kali AI", async (t) => {
  const harness = await createTestHarness(t);
  const human = harness.makeClient();
  await waitForConnect(human);

  const joined = await emitAck(human, "room:auto_join", {
    clientId: "web-quick-ai-01",
    matchMode: "versus",
    runtimeKind: "web",
  });

  const roomId = joined.room.roomId;
  assert.equal(joined.room.kind, "quick-match");
  assert.equal(joined.room.matchMode, "versus");
  // The countdown is armed but no bot is seated yet: the room advertises a remaining duration.
  assert.ok(joined.room.matchAiFillRemainingMs > 0, "the AI fill countdown must be armed");
  assert.ok(joined.room.matchAiFillRemainingMs <= 10_000);
  assert.equal(joined.room.botSeat, null);
  assert.equal(joined.roster.length, 1);

  // Fire the countdown: the resident AI takes the empty seat and the countdown clears.
  const room = getRoom(roomId);
  const seat = runQuickMatchAiFill(roomId);
  pauseBotClock(room);

  assert.equal(seat, "B");
  assert.equal(room.botEnabled, true, "the AI becomes the resident opponent");
  assert.equal(room.matchAiFillAt, 0);

  const snapshot = await emitAck(human, "room:ping", { clientId: "web-quick-ai-01" });
  const botEntry = snapshot.roster.find((entry) => entry.isBot);
  assert.ok(botEntry, "the AI opponent is listed in the roster");
  assert.equal(botEntry.displayName, "Kali AI");
  assert.equal(botEntry.operator, "B");
  assert.equal(snapshot.playerCount, 2);
  assert.equal(snapshot.room.matchAiFillRemainingMs, 0, "a seated opponent clears the countdown");
});

test("a second human cancels the Quick Match AI fill before it fires", async (t) => {
  const harness = await createTestHarness(t);
  const clientA = harness.makeClient();
  const clientB = harness.makeClient();
  await Promise.all([waitForConnect(clientA), waitForConnect(clientB)]);

  const first = await emitAck(clientA, "room:auto_join", {
    clientId: "web-fill-a-0001",
    matchMode: "versus",
    runtimeKind: "web",
  });
  assert.ok(first.room.matchAiFillRemainingMs > 0, "the waiting room arms the countdown");

  const second = await emitAck(clientB, "room:auto_join", {
    clientId: "web-fill-b-0002",
    matchMode: "versus",
    runtimeKind: "web",
  });

  assert.equal(second.room.roomId, first.room.roomId, "the two humans share one quick-match room");
  assert.equal(second.roster.length, 2);
  assert.equal(second.room.matchAiFillRemainingMs, 0, "a present opponent disarms the AI fill");
  // A late timer is a no-op rather than a surprise third seat.
  assert.equal(runQuickMatchAiFill(first.room.roomId), null);
  assert.equal(getRoom(first.room.roomId).botSeat, null);
});

test("a Co-op Quick Match room never arms the AI fill, which is a Versus promise", async (t) => {
  const harness = await createTestHarness(t);
  const human = harness.makeClient();
  await waitForConnect(human);

  const joined = await emitAck(human, "room:auto_join", {
    clientId: "web-coop-fill-01",
    matchMode: "coop",
    runtimeKind: "web",
  });

  assert.equal(joined.room.kind, "quick-match");
  assert.equal(joined.room.matchMode, "coop");
  assert.equal(joined.room.matchAiFillRemainingMs, 0, "Co-op must not promise an AI opponent");
  assert.equal(runQuickMatchAiFill(joined.room.roomId), null);
  assert.equal(getRoom(joined.room.roomId).botSeat, null);
});

test("a VS AI room carries the chosen difficulty band and the board size into the round", async (t) => {
  const harness = await createTestHarness(t);
  const human = harness.makeClient();
  await waitForConnect(human);

  const created = await emitAck(
    human,
    "room:create",
    createBotRoomPayload(harness.baseUrl, "client-difficulty-1", 9, { botDifficulty: "challenge" }),
  );
  pauseBotClock(getRoom(created.room.roomId));

  assert.equal(created.room.botSeat !== null, true, "the AI is seated in a bot room");
  assert.equal(created.room.botDifficulty, "challenge", "the room echoes the chosen difficulty band");

  const ready = await emitAck(human, "room:set_ready", {
    clientId: "client-difficulty-1",
    joinedAt: 1,
    page: "index",
    selection: createSelection(),
  });
  assert.equal(ready.roundState.boardSize, 9, "the 9×9 size rides into the round");

  // An unknown band must never leak through: it falls back to the product default.
  const other = harness.makeClient();
  await waitForConnect(other);
  const bogus = await emitAck(
    other,
    "room:create",
    createBotRoomPayload(harness.baseUrl, "client-difficulty-2", 6, { botDifficulty: "insane" }),
  );
  pauseBotClock(getRoom(bogus.room.roomId));
  assert.equal(getRoom(bogus.room.roomId).botDifficulty, "balanced", "an unknown band falls back to Balanced");
  assert.equal(bogus.room.boardSize, 6);
});

test("the AI waits out the opening pause, then paces itself inside the difficulty rails", async (t) => {
  const harness = await createTestHarness(t);
  const human = harness.makeClient();
  await waitForConnect(human);

  const created = await emitAck(
    human,
    "room:create",
    createBotRoomPayload(harness.baseUrl, "client-pacing-1", 9),
  );
  pauseBotClock(getRoom(created.room.roomId));

  await emitAck(human, "room:set_ready", {
    clientId: "client-pacing-1",
    joinedAt: 1,
    page: "index",
    selection: createSelection(),
  });

  const room = getRoom(created.room.roomId);
  const botSeat = room.botSeat;

  // The opening pause is armed with the round, so the AI is due in the future rather than now.
  assert.ok(room.botPacing.nextBotMoveAt > Date.now(), "the AI's first beat is scheduled ahead of the round start");

  // A live tick before that deadline must not move the AI: the board is never raced before it is read.
  runArcadeBotTick(room, { now: Date.now() });
  assert.equal(room.roundState.scores[botSeat], 0, "no AI move before the opening pause elapses");

  // Pin randomness so the difficulty ratio is the band's midpoint, jitter is neutral and the
  // occasional pause never fires; the resulting delay is then a pure function of the inputs.
  const originalRandom = Math.random;
  Math.random = () => 0.5;

  try {
    const due = room.botPacing.nextBotMoveAt;
    runArcadeBotTick(room, { force: true, now: due });
    assert.ok(room.roundState.scores[botSeat] > 0, "the AI moves once the opening pause elapses");

    const scheduledInterval = (ema) => {
      room.botPacing.intervalEma = ema;
      const now = 1_000_000_000;
      runArcadeBotTick(room, { force: true, now });
      return room.botPacing.nextBotMoveAt - now;
    };

    // Balanced midpoint ratio is 1.0, so the AI's beat mirrors the player's measured interval.
    assert.equal(scheduledInterval(6000), 6000, "balanced matches the player's pace");

    // The rails hold no matter how fast or slow the measured pace is: the AI can never sprint past
    // the floor, and a very slow player never stalls the room past the ceiling.
    assert.equal(scheduledInterval(100), 1400, "a very fast player is met with the 1.4s floor");
    assert.equal(scheduledInterval(100000), 22000, "a very slow player does not stall past the ceiling");
  } finally {
    Math.random = originalRandom;
  }
});

test("the player's measured pace pulls the AI toward a faster or slower rhythm", async (t) => {
  const harness = await createTestHarness(t);
  const human = harness.makeClient();
  await waitForConnect(human);

  const created = await emitAck(
    human,
    "room:create",
    createBotRoomPayload(harness.baseUrl, "client-pacing-2", 9),
  );
  pauseBotClock(getRoom(created.room.roomId));

  await emitAck(human, "room:set_ready", {
    clientId: "client-pacing-2",
    joinedAt: 1,
    page: "index",
    selection: createSelection(),
  });

  const room = getRoom(created.room.roomId);
  const originalRandom = Math.random;
  Math.random = () => 0.5;

  try {
    const scheduledInterval = (ema) => {
      room.botPacing.intervalEma = ema;
      const now = 1_000_000_000;
      runArcadeBotTick(room, { force: true, now });
      return room.botPacing.nextBotMoveAt - now;
    };

    const fast = scheduledInterval(3000);
    const slow = scheduledInterval(9000);
    assert.ok(fast < slow, "a faster measured pace yields a shorter AI beat");
    assert.equal(slow - fast, 6000, "the beat scales linearly with the measured pace");
  } finally {
    Math.random = originalRandom;
  }
});
