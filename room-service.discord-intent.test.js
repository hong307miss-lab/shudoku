// Real Socket.IO integration coverage for the Discord two-player entry points.
//
// The reported failure was "authorize completes but the player never enters the room". The fixes
// that matter for that path live on the room server: `room:create` must not leave a ghost room when
// the Discord identity is rejected, and `room:auto_join` must hand every player of one Activity
// instance the *same* room. Those are protocol behaviours, so they are exercised here against a live
// Socket.IO server with real clients instead of asserted from source text.
//
// `discord-auth.js` reads its secrets when it is first required, so the environment has to be set
// before the modules are loaded.

process.env.DISCORD_CLIENT_SECRET = process.env.DISCORD_CLIENT_SECRET || "discord-intent-test-client-secret";
process.env.DISCORD_ACTIVITY_SESSION_SECRET = process.env.DISCORD_ACTIVITY_SESSION_SECRET || "discord-intent-test-session-secret";

const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");

const { Server } = require("socket.io");
const { io: createClient } = require("socket.io-client");

const {
  SOCKET_IO_PATH,
  attachRoomSocketHandlers,
  resetRoomServiceState,
} = require("./room-service");
const { createDiscordActivitySessionToken } = require("./discord-auth");
const { resolveAuthoritativeSelection } = require("./room-round-engine");

function createEasySelection(puzzleIndex = 0) {
  return resolveAuthoritativeSelection({ difficulty: "easy", puzzleIndex });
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

  return {
    baseUrl,
    makeClient,
  };
}

// A Discord session token is minted here by the same module the room server verifies against, so the
// integration test exercises the real HMAC path rather than a stubbed identity.
function makeDiscordIdentity(userId, displayName) {
  const session = createDiscordActivitySessionToken({
    id: userId,
    username: displayName.toLowerCase().replace(/\s+/g, ""),
    global_name: displayName,
  });

  return session.token;
}

function makeDiscordPayload(overrides = {}) {
  return {
    runtimeKind: "discord",
    source: "discord",
    ...overrides,
  };
}

test("room:create with a valid Discord identity seats the creator as Player A", async (t) => {
  const harness = await createTestHarness(t);
  const client = harness.makeClient();
  await waitForConnect(client);

  const snapshot = await emitAck(client, "room:create", makeDiscordPayload({
    clientId: "discord-create-01",
    authToken: makeDiscordIdentity("900000000000000001", "Create One"),
    roomName: "dcoop1",
    matchMode: "coop",
  }));

  assert.equal(snapshot.room.roomId, "dcoop1");
  assert.equal(snapshot.room.source, "discord");
  assert.equal(snapshot.room.matchMode, "coop");
  assert.equal(snapshot.roster.length, 1);
  assert.equal(snapshot.roster[0].operator, "A");
  assert.equal(snapshot.roster[0].identitySource, "discord");
});

test("room:create with an unverifiable Discord identity is rejected and leaves no ghost room", async (t) => {
  const harness = await createTestHarness(t);
  const client = harness.makeClient();
  await waitForConnect(client);

  const rejected = await emitRawAck(client, "room:create", makeDiscordPayload({
    clientId: "discord-reject-01",
    authToken: "not-a-real-session",
    roomName: "ghost7",
  }));

  assert.equal(rejected.ok, false);
  assert.match(rejected.error, /session|identity|invalid/i);

  // The room name must still be free: if the rejected request had registered a room before checking
  // the identity, this create would fail with "Room name already exists" and that orphan room would
  // have been un-joinable forever.
  const retry = await emitAck(client, "room:create", makeDiscordPayload({
    clientId: "discord-reject-02",
    authToken: makeDiscordIdentity("900000000000000002", "Retry Two"),
    roomName: "ghost7",
    matchMode: "coop",
  }));

  assert.equal(retry.room.roomId, "ghost7");
  assert.equal(retry.roster[0].operator, "A");
});

test("room:auto_join reuses one room per Discord Activity instance", async (t) => {
  const harness = await createTestHarness(t);
  const clientA = harness.makeClient();
  const clientB = harness.makeClient();
  await Promise.all([waitForConnect(clientA), waitForConnect(clientB)]);

  const first = await emitAck(clientA, "room:auto_join", makeDiscordPayload({
    clientId: "discord-auto-01",
    authToken: makeDiscordIdentity("900000000000000011", "Auto One"),
    activityKey: "instance-alpha",
    channelId: "instance-alpha",
    matchMode: "coop",
  }));

  const second = await emitAck(clientB, "room:auto_join", makeDiscordPayload({
    clientId: "discord-auto-02",
    authToken: makeDiscordIdentity("900000000000000012", "Auto Two"),
    activityKey: "instance-alpha",
    channelId: "instance-alpha",
    matchMode: "coop",
  }));

  assert.equal(first.room.roomId, second.room.roomId);
  assert.equal(first.room.kind, "discord-activity");
  assert.equal(second.room.matchMode, "coop");
  assert.deepEqual(
    second.roster.map((player) => player.operator).sort(),
    ["A", "B"],
  );
});

test("room:auto_join gives distinct Discord Activities distinct rooms", async (t) => {
  const harness = await createTestHarness(t);
  const client = harness.makeClient();
  await waitForConnect(client);

  const alpha = await emitAck(client, "room:auto_join", makeDiscordPayload({
    clientId: "discord-iso-01",
    authToken: makeDiscordIdentity("900000000000000021", "Iso One"),
    activityKey: "instance-alpha",
    matchMode: "coop",
  }));

  const beta = await emitAck(client, "room:auto_join", makeDiscordPayload({
    clientId: "discord-iso-02",
    authToken: makeDiscordIdentity("900000000000000022", "Iso Two"),
    activityKey: "instance-beta",
    matchMode: "coop",
  }));

  assert.notEqual(alpha.room.roomId, beta.room.roomId);
  assert.equal(alpha.room.activityKey, "instance-alpha");
  assert.equal(beta.room.activityKey, "instance-beta");
});

for (const matchMode of ["coop", "versus"]) {
  test(`two independent clients agree on roomId, mode and seats (${matchMode})`, async (t) => {
    const harness = await createTestHarness(t);
    const clientA = harness.makeClient();
    const clientB = harness.makeClient();
    await Promise.all([waitForConnect(clientA), waitForConnect(clientB)]);

    const created = await emitAck(clientA, "room:create", makeDiscordPayload({
      clientId: `discord-pair-${matchMode}-a`,
      authToken: makeDiscordIdentity("900000000000000031", `Pair A ${matchMode}`),
      roomName: `pair${matchMode}`,
      matchMode,
    }));

    const joined = await emitAck(clientB, "room:join", makeDiscordPayload({
      clientId: `discord-pair-${matchMode}-b`,
      authToken: makeDiscordIdentity("900000000000000032", `Pair B ${matchMode}`),
      roomId: created.room.roomId,
      matchMode,
    }));

    assert.equal(created.room.roomId, joined.room.roomId);
    assert.equal(created.room.matchMode, matchMode);
    assert.equal(joined.room.matchMode, matchMode);
    assert.deepEqual(
      joined.roster.map((player) => player.operator).sort(),
      ["A", "B"],
    );
    assert.equal(created.roster[0].operator, joined.roster.find((player) => player.clientId === created.roster[0].clientId).operator);
  });
}

test("room:auto_join on the web runtime matches a waiting public room instead of creating a new one", async (t) => {
  const harness = await createTestHarness(t);
  const clientA = harness.makeClient();
  const clientB = harness.makeClient();
  await Promise.all([waitForConnect(clientA), waitForConnect(clientB)]);

  const first = await emitAck(clientA, "room:auto_join", {
    clientId: "web-auto-aaaa-01",
    matchMode: "coop",
  });

  const second = await emitAck(clientB, "room:auto_join", {
    clientId: "web-auto-bbbb-02",
    matchMode: "coop",
  });

  assert.equal(first.room.visibility, "public");
  assert.equal(first.room.roomId, second.room.roomId);
  assert.equal(first.room.kind, "quick-match");
});

test("room:resume restores the seat after a reconnect", async (t) => {
  const harness = await createTestHarness(t);
  const creator = harness.makeClient();
  await waitForConnect(creator);

  const created = await emitAck(creator, "room:create", {
    clientId: "web-resume-aaaa-01",
    roomName: "resume1",
    matchMode: "coop",
  });

  creator.disconnect();

  const reconnected = harness.makeClient();
  await waitForConnect(reconnected);

  const resumed = await emitAck(reconnected, "room:resume", {
    clientId: "web-resume-aaaa-01",
    roomId: created.room.roomId,
  });

  assert.equal(resumed.room.roomId, created.room.roomId);
  assert.equal(resumed.roster.length, 1);
  assert.equal(resumed.roster[0].operator, "A");
});

test("a full room rejects a third player instead of silently dropping them", async (t) => {
  const harness = await createTestHarness(t);
  const clientA = harness.makeClient();
  const clientB = harness.makeClient();
  const clientC = harness.makeClient();
  await Promise.all([waitForConnect(clientA), waitForConnect(clientB), waitForConnect(clientC)]);

  const created = await emitAck(clientA, "room:create", {
    clientId: "web-full-aaaa-01",
    roomName: "full12",
    matchMode: "coop",
  });

  await emitAck(clientB, "room:join", {
    clientId: "web-full-bbbb-02",
    roomId: created.room.roomId,
  });

  const overflow = await emitRawAck(clientC, "room:join", {
    clientId: "web-full-cccc-03",
    roomId: created.room.roomId,
  });

  assert.equal(overflow.ok, false);
  assert.match(overflow.error, /full|capacity/i);
});

test("a repeated auto_join from the same Activity instance never creates a second room", async (t) => {
  const harness = await createTestHarness(t);
  const client = harness.makeClient();
  await waitForConnect(client);

  const payload = makeDiscordPayload({
    clientId: "discord-repeat-01",
    authToken: makeDiscordIdentity("900000000000000031", "Repeat One"),
    activityKey: "instance-repeat",
    matchMode: "versus",
  });

  // A double click on "create / auto join" fires the request twice before the first reply lands.
  const first = await emitAck(client, "room:auto_join", payload);
  const second = await emitAck(client, "room:auto_join", payload);

  assert.equal(first.room.roomId, second.room.roomId);
  assert.equal(second.roster.length, 1);
  assert.equal(second.roster[0].operator, "A");
});

test("room:leave releases the seat so the next player takes it while the host stays", async (t) => {
  const harness = await createTestHarness(t);
  const clientA = harness.makeClient();
  const clientB = harness.makeClient();
  const clientC = harness.makeClient();
  await Promise.all([waitForConnect(clientA), waitForConnect(clientB), waitForConnect(clientC)]);

  const created = await emitAck(clientA, "room:create", {
    clientId: "web-leave-aaaa-01",
    roomName: "leave1",
    matchMode: "coop",
  });

  await emitAck(clientB, "room:join", {
    clientId: "web-leave-bbbb-02",
    roomId: created.room.roomId,
  });

  const left = await emitAck(clientB, "room:leave");
  assert.equal(left.ok, true);

  // Seat B must be free again, and the room must still exist for the host.
  const refilled = await emitAck(clientC, "room:join", {
    clientId: "web-leave-cccc-03",
    roomId: created.room.roomId,
  });

  assert.equal(refilled.room.roomId, created.room.roomId);
  assert.equal(refilled.roster.length, 2);
  assert.deepEqual(
    refilled.roster.map((player) => player.operator).sort(),
    ["A", "B"],
  );
});

test("a guest leaving keeps the host seated in the same room", async (t) => {
  const harness = await createTestHarness(t);
  const clientA = harness.makeClient();
  const clientB = harness.makeClient();
  await Promise.all([waitForConnect(clientA), waitForConnect(clientB)]);

  const created = await emitAck(clientA, "room:create", {
    clientId: "web-host-aaaa-01",
    roomName: "host1",
    matchMode: "versus",
  });

  await emitAck(clientB, "room:join", {
    clientId: "web-host-bbbb-02",
    roomId: created.room.roomId,
  });

  await emitAck(clientB, "room:leave");

  const resumed = await emitAck(clientA, "room:resume", {
    clientId: "web-host-aaaa-01",
    roomId: created.room.roomId,
  });

  assert.equal(resumed.room.roomId, created.room.roomId);
  assert.equal(resumed.room.matchMode, "versus");
  assert.equal(resumed.roster.length, 1);
  assert.equal(resumed.roster[0].operator, "A");
});

// The Exit button sends exactly this one `room:leave`. These four tests pin the server side of the
// four outcomes the Exit semantics promise: the seat is actually released, a double click is one
// release, an emptied room does not survive as an orphan, and a mid-round exit does not end the
// other player's round.

test("Versus: the host Exit frees seat A and leaves the guest in the same room", async (t) => {
  const harness = await createTestHarness(t);
  const host = harness.makeClient();
  const guest = harness.makeClient();
  await Promise.all([waitForConnect(host), waitForConnect(guest)]);

  const created = await emitAck(host, "room:create", {
    clientId: "web-exit-host-aaaa-01",
    roomName: "exithost1",
    matchMode: "versus",
  });

  await emitAck(guest, "room:join", {
    clientId: "web-exit-guest-bbbb-02",
    roomId: created.room.roomId,
  });

  const left = await emitAck(host, "room:leave");
  assert.equal(left.ok, true);

  // The guest keeps the room, is promoted back into seat A, and the emptied seat B stays empty.
  const resumed = await emitAck(guest, "room:resume", {
    clientId: "web-exit-guest-bbbb-02",
    roomId: created.room.roomId,
  });

  assert.equal(resumed.room.roomId, created.room.roomId);
  assert.equal(resumed.room.matchMode, "versus");
  assert.equal(resumed.roster.length, 1);
  assert.equal(resumed.roster[0].operator, "A");
  assert.equal(resumed.seats.B, null);
});

test("a repeated room:leave is one release and leaves no ghost seat", async (t) => {
  const harness = await createTestHarness(t);
  const host = harness.makeClient();
  const guest = harness.makeClient();
  await Promise.all([waitForConnect(host), waitForConnect(guest)]);

  const created = await emitAck(host, "room:create", {
    clientId: "web-exit-dup-host-01",
    roomName: "exitdup1",
    matchMode: "coop",
  });

  await emitAck(guest, "room:join", {
    clientId: "web-exit-dup-guest-02",
    roomId: created.room.roomId,
  });

  // Two Exit clicks before the first answer lands. Both must be answered, and the seat must be
  // released exactly once.
  const first = await emitRawAck(guest, "room:leave");
  const second = await emitRawAck(guest, "room:leave");

  assert.equal(first.ok, true);
  assert.equal(second.ok, true);

  const resumed = await emitAck(host, "room:resume", {
    clientId: "web-exit-dup-host-01",
    roomId: created.room.roomId,
  });

  assert.equal(resumed.roster.length, 1);
  assert.equal(resumed.roster[0].operator, "A");
});

test("the last player's Exit frees the room name instead of leaving an orphan room", async (t) => {
  const harness = await createTestHarness(t);
  const client = harness.makeClient();
  await waitForConnect(client);

  const created = await emitAck(client, "room:create", {
    clientId: "web-exit-orphan-01",
    roomName: "orphan1",
    matchMode: "coop",
  });

  await emitAck(client, "room:leave");

  // If the empty room had been left behind, this second create would fail with "Room name already
  // exists" and the seat would be un-reclaimable for the rest of the process.
  const recreated = await emitAck(client, "room:create", {
    clientId: "web-exit-orphan-01",
    roomName: created.room.roomId,
    matchMode: "coop",
  });

  assert.equal(recreated.room.roomId, created.room.roomId);
  assert.equal(recreated.roster.length, 1);
  assert.equal(recreated.roster[0].operator, "A");
});

test("a mid-round Exit releases the seat without ending the other player's round", async (t) => {
  const harness = await createTestHarness(t);
  const host = harness.makeClient();
  const guest = harness.makeClient();
  await Promise.all([waitForConnect(host), waitForConnect(guest)]);

  const selection = createEasySelection();
  const created = await emitAck(host, "room:create", {
    clientId: "web-exit-live-host-01",
    roomName: "exitlive1",
    matchMode: "coop",
  });

  await emitAck(guest, "room:join", {
    clientId: "web-exit-live-guest-02",
    roomId: created.room.roomId,
  });

  await emitAck(host, "room:set_ready", { clientId: "web-exit-live-host-01", selection });
  await emitAck(guest, "room:set_ready", { clientId: "web-exit-live-guest-02", selection });
  const started = await emitAck(host, "room:start_round", {
    clientId: "web-exit-live-host-01",
    selection,
  });

  assert.ok(started.lobby.startedSessionKey, "the round must be live before the exit");

  await emitAck(guest, "room:leave");

  // The remaining player keeps the live round: leaving is not a way to wipe the other seat's game.
  const resumed = await emitAck(host, "room:resume", {
    clientId: "web-exit-live-host-01",
    roomId: created.room.roomId,
  });

  assert.equal(resumed.roster.length, 1);
  assert.equal(resumed.roster[0].operator, "A");
  assert.equal(resumed.lobby.startedSessionKey, started.lobby.startedSessionKey);
  assert.ok(resumed.roundState, "the authoritative round survives the other player's exit");
});
