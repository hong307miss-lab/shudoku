const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { URL } = require("node:url");
const { Server } = require("socket.io");
const { SOCKET_IO_PATH, attachRoomSocketHandlers, getRoomServiceHealth } = require("./room-service");
const { exchangeDiscordAuthorizationCode, getDiscordAuthConfiguration } = require("./discord-auth");
const { getLeaderboardHealth, getRankedLeaderboard, submitRankedTime } = require("./leaderboard-service");
const dailyDate = require("./api/daily-date");
const shapeEchoDaily = require("./api/shape-echo-daily");

const HOST = process.env.HOST || "0.0.0.0";
const PORT = Number(process.env.PORT) || 3000;
const STATIC_ROOT = __dirname;

const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  // The Discord Activity SDK ships as an ES module. Browsers enforce a JavaScript
  // MIME type for module imports, so `.mjs` cannot fall back to octet-stream.
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
};

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Length": Buffer.byteLength(body),
    ...extraHeaders,
  });
  res.end(body);
}

function sendText(res, statusCode, message) {
  res.writeHead(statusCode, {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(message);
}

function getApiCorsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];

    req.on("data", (chunk) => {
      chunks.push(chunk);
    });

    req.on("end", () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch (error) {
        reject(new Error("Invalid JSON body."));
      }
    });

    req.on("error", (error) => {
      reject(error);
    });
  });
}

// Shape Echo's frozen banks live on the server and are read by the read-only endpoint below. They
// must never be downloadable raw: the prefix is refused before the static handler can see it, so a
// player can never lift a full answer key or the list of future puzzles out of the front end.
const SHAPE_ECHO_PRIVATE_PREFIX = "/shape-sudoku/shape-echo/data/";

function maybeServeStatic(res, pathname) {
  if (pathname.startsWith(SHAPE_ECHO_PRIVATE_PREFIX)) {
    // Treated as "handled": answering 404 here stops the index.html fallback from turning a data
    // probe into a 200 HTML page.
    sendJson(res, 404, { ok: false, error: "Not found." });
    return true;
  }

  const safePath = pathname === "/" ? "/index.html" : pathname;
  const filePath = path.join(STATIC_ROOT, safePath);
  const normalizedRoot = path.resolve(STATIC_ROOT);
  const normalizedPath = path.resolve(filePath);

  if (!normalizedPath.startsWith(normalizedRoot)) {
    sendText(res, 403, "Forbidden");
    return true;
  }

  if (!fs.existsSync(normalizedPath) || fs.statSync(normalizedPath).isDirectory()) {
    return false;
  }

  const ext = path.extname(normalizedPath).toLowerCase();
  const shouldBypassCache = ext === ".html" || ext === ".js" || ext === ".css" || ext === ".mjs";
  const headers = {
    "Content-Type": contentTypes[ext] || "application/octet-stream",
    "Cache-Control": shouldBypassCache ? "no-store" : "public, max-age=3600",
  };

  if (shouldBypassCache) {
    headers.Pragma = "no-cache";
    headers.Expires = "0";
  }

  res.writeHead(200, headers);
  fs.createReadStream(normalizedPath).pipe(res);
  return true;
}

// The three series also answer on a short path of their own, so one game can be linked or mapped as
// a Discord Activity URL directly: `/classic`, `/shape` and `/3d`, with `/dimension` accepted as the
// registry's own name for the third one.
//
// They are *mounted*, never redirected: the address bar keeps the short path, and a request whose
// first segment is an alias is served from the root as if that segment were not there. That covers
// both spellings of the entry document (`/classic` and `/classic/`) and every relative URL a browser
// or app.js resolves against the trailing-slash form (`/classic/styles.css`, `/classic/app.js`,
// `/classic/assets/...`, `/classic/api/...`). A redirect would instead hand the host a fresh
// navigation and drop the Discord launch parameters (`frame_id`, `instance_id`, …) on the query.
const SERIES_PATH_PREFIXES = new Set(["classic", "shape", "3d", "dimension"]);

function stripSeriesPathPrefix(pathname) {
  const segments = pathname.split("/");

  // Segment 0 is the empty string in front of an absolute path, so the alias sits at index 1.
  if (segments.length > 1 && SERIES_PATH_PREFIXES.has(segments[1].toLowerCase())) {
    return `/${segments.slice(2).join("/")}`;
  }

  return pathname;
}

const server = http.createServer((req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    const pathname = stripSeriesPathPrefix(url.pathname);
    const corsHeaders = getApiCorsHeaders();

    if (pathname.startsWith(SOCKET_IO_PATH)) {
      return;
    }

    if (pathname.startsWith("/api/") && req.method === "OPTIONS") {
      sendJson(res, 200, { ok: true }, corsHeaders);
      return;
    }

    if (req.method === "GET" && pathname === "/api/health") {
      sendJson(res, 200, {
        ...getRoomServiceHealth(),
        leaderboard: getLeaderboardHealth(),
        discordAuth: getDiscordAuthConfiguration(),
      }, corsHeaders);
      return;
    }

    if (req.method === "GET" && pathname === "/api/daily-date") {
      // A read-only date, nothing more: the Shape Shift daily challenge uses it so every player
      // shares one Asia/Tokyo day. It never touches the multiplayer protocol or a puzzle.
      sendJson(res, 200, {
        ok: true,
        timeZone: dailyDate.DAILY_TIME_ZONE,
        dateKey: dailyDate.todayKey(dailyDate.DAILY_TIME_ZONE),
      }, corsHeaders);
      return;
    }

    if (req.method === "GET" && pathname === "/api/shape-echo/meta") {
      sendJson(res, 200, shapeEchoDaily.meta(), corsHeaders);
      return;
    }

    if (req.method === "GET" && pathname === "/api/shape-echo/daily") {
      // The read-only daily: one already-published puzzle for one tier, day and sub-level. It never
      // returns a future puzzle and never touches the multiplayer protocol.
      const result = shapeEchoDaily.daily(
        url.searchParams.get("tier"),
        url.searchParams.get("date"),
        url.searchParams.get("level"),
      );
      sendJson(res, result.status, result.body, corsHeaders);
      return;
    }

    if (req.method === "GET" && pathname === "/api/shape-echo/freeplay") {
      const result = shapeEchoDaily.freeplay(
        url.searchParams.get("tier"),
        Number(url.searchParams.get("index")),
        url.searchParams.get("level"),
      );
      sendJson(res, result.status, result.body, corsHeaders);
      return;
    }

    if (req.method === "POST" && pathname === "/api/discord/auth") {
      readJsonBody(req)
        .then(async (payload) => {
          const result = await exchangeDiscordAuthorizationCode(payload.code);
          sendJson(res, 200, { ok: true, ...result }, corsHeaders);
        })
        .catch((error) => {
          sendJson(res, 400, { ok: false, error: error.message || "Discord authorization failed." }, corsHeaders);
        });
      return;
    }

    if (req.method === "GET" && pathname === "/api/ranked-leaderboard") {
      sendJson(res, 200, {
        ok: true,
        ...getRankedLeaderboard({
          difficulty: url.searchParams.get("difficulty"),
          puzzleId: url.searchParams.get("puzzleId"),
          playerName: url.searchParams.get("playerName"),
          elapsedSeconds: url.searchParams.get("elapsedSeconds"),
        }),
      }, corsHeaders);
      return;
    }

    if (req.method === "POST" && pathname === "/api/ranked-leaderboard") {
      readJsonBody(req)
        .then((payload) => {
          const result = submitRankedTime(payload);
          sendJson(res, 200, { ok: true, ...result }, corsHeaders);
        })
        .catch((error) => {
          sendJson(res, 400, { ok: false, error: error.message || "Failed to submit leaderboard score." }, corsHeaders);
        });
      return;
    }

    if (req.method === "GET" && maybeServeStatic(res, pathname)) {
      return;
    }

    if (req.method === "GET" && maybeServeStatic(res, "/index.html")) {
      return;
    }

    sendJson(res, 404, { ok: false, error: "Not found." });
  } catch (error) {
    console.error(error);
    sendJson(res, 500, { ok: false, error: error.message || "Unexpected server error." });
  }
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

server.listen(PORT, HOST, () => {
  console.log(`Sudoku room server listening on http://${HOST}:${PORT}`);
});
