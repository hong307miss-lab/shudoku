// The one clock Shape Shift's daily challenge follows.
//
// "Today" for the butterfly is the Asia/Tokyo calendar day, and a challenge day has to be the same
// for every player. The device clock can be wrong or deliberately moved, so the client prefers this
// answer and only falls back to its own clock when the request fails. It is deliberately minimal: a
// read-only date, no puzzle, no room id, nothing that could reach the multiplayer protocol.
//
// The date boundary itself is not re-implemented here. It is the same `todayKey("Asia/Tokyo")` the
// game already uses, so the server and the client can never disagree about when a new day opens.
const { todayKey } = require("../shape-sudoku/shape-shift-easy/ui/game-state.js");

const DAILY_TIME_ZONE = "Asia/Tokyo";

module.exports = (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({
    ok: true,
    timeZone: DAILY_TIME_ZONE,
    dateKey: todayKey(DAILY_TIME_ZONE),
  });
};

module.exports.DAILY_TIME_ZONE = DAILY_TIME_ZONE;
module.exports.todayKey = todayKey;
