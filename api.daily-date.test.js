const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = __dirname;
const readFile = (relative) => fs.readFileSync(path.join(ROOT, relative), "utf8");

const dailyDate = require("./api/daily-date");

test("the daily date is the Asia/Tokyo calendar day, not the device day", () => {
  // 2026-12-07T14:59:59Z is 2026-12-07 23:59:59 in Tokyo; one second later the Tokyo day rolls over
  // even though the device is still on the 7th. This is the boundary every player shares.
  assert.equal(dailyDate.todayKey("Asia/Tokyo", new Date("2026-12-07T14:59:59Z")), "2026-12-07");
  assert.equal(dailyDate.todayKey("Asia/Tokyo", new Date("2026-12-07T15:00:00Z")), "2026-12-08");

  // Two reads at the same instant agree, so a refresh can never open a second day.
  const now = new Date("2026-06-01T03:00:00Z");
  assert.equal(dailyDate.todayKey("Asia/Tokyo", now), dailyDate.todayKey("Asia/Tokyo", now));
  assert.match(dailyDate.todayKey("Asia/Tokyo", now), /^\d{4}-\d{2}-\d{2}$/);
});

test("the endpoint answers with the shared day and nothing else", () => {
  const captured = {};
  const res = {
    setHeader(name, value) { captured[name] = value; },
    status(code) { captured.status = code; return this; },
    json(payload) { captured.body = payload; },
  };

  dailyDate({ method: "GET" }, res);

  assert.equal(captured.status, 200);
  assert.equal(captured["Cache-Control"], "no-store");
  assert.equal(captured.body.ok, true);
  assert.equal(captured.body.timeZone, "Asia/Tokyo");
  assert.match(captured.body.dateKey, /^\d{4}-\d{2}-\d{2}$/);
  // Read-only date: no puzzle, no room, no player identity may leak through this endpoint.
  assert.deepEqual(Object.keys(captured.body).sort(), ["dateKey", "ok", "timeZone"]);
});

test("the room server serves the same read-only day at GET /api/daily-date", () => {
  const serverSource = readFile("server.js");

  assert.match(serverSource, /req\.method === "GET" && pathname === "\/api\/daily-date"/);

  // The route body must not reach the multiplayer runtime in any way.
  const route = serverSource.slice(
    serverSource.indexOf('"/api/daily-date"'),
    serverSource.indexOf('"/api/discord/auth"'),
  );
  assert.match(route, /dailyDate\.todayKey\(dailyDate\.DAILY_TIME_ZONE\)/);
  assert.doesNotMatch(route, /room|socket/i);
});

test("the client prefers the server's day and falls back to its own clock", () => {
  const appSource = readFile("app.js");
  const fetchSource = appSource.slice(
    appSource.indexOf("function fetchShapeShiftDailyDate("),
    appSource.indexOf("function openShapeShiftDifficulty("),
  );

  assert.match(fetchSource, /\/api\/daily-date/);
  assert.match(fetchSource, /payload\.dateKey/);
  // A failed request must resolve to the cached value (null while there is none) so the butterfly
  // keeps its own local clock instead of being blocked behind the network.
  assert.match(fetchSource, /\.catch\(\(\) => shapeShiftServerDate\)/);
});
