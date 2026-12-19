'use strict';

/**
 * Stamp the V3 season start into `solver/difficulty-regrade.js` from the REAL deployment day.
 *
 * §8 of the round asks that the regrade go live "according to the actual deployment time", not on an
 * unverified hard-coded date and not from a URL parameter. This script is that single, auditable
 * switch: run it when the build is cut and it rewrites the one `REGRADE_SEASON_START` constant to the
 * day of the cut, in the Asia/Tokyo calendar. Nothing else in the file is touched, so the change is
 * a one-line, reviewable diff.
 *
 * Usage:
 *   node shape-sudoku/shape-shift-easy/reports/stamp-season.js            # stamp today (Asia/Tokyo)
 *   node shape-sudoku/shape-shift-easy/reports/stamp-season.js 2027-01-05 # stamp an explicit day
 *
 * Never called by the game or the browser - only by a human cutting a release.
 */

const fs = require('node:fs');
const path = require('node:path');

const TARGET = path.join(__dirname, '..', 'solver', 'difficulty-regrade.js');
const LINE = /^const REGRADE_SEASON_START = '(\d{4}-\d{2}-\d{2})';$/m;

/** Today's Asia/Tokyo calendar day, as YYYY-MM-DD. */
function todayInTokyo() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
}

function isValidDateKey(key) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(key))) return false;
  const [y, m, d] = key.split('-').map(Number);
  const probe = new Date(Date.UTC(y, m - 1, d));
  return probe.getUTCFullYear() === y && probe.getUTCMonth() === m - 1 && probe.getUTCDate() === d;
}

function stamp(dateKey) {
  if (!isValidDateKey(dateKey)) throw new Error(`Invalid date key: ${dateKey}`);
  const source = fs.readFileSync(TARGET, 'utf8');
  if (!LINE.test(source)) throw new Error('Could not find the REGRADE_SEASON_START line to stamp.');
  const before = LINE.exec(source)[1];
  const next = source.replace(LINE, `const REGRADE_SEASON_START = '${dateKey}';`);
  fs.writeFileSync(TARGET, next);
  return { from: before, to: dateKey, file: path.relative(process.cwd(), TARGET) };
}

if (require.main === module) {
  const requested = process.argv[2] || todayInTokyo();
  const result = stamp(requested);
  console.log(`season start stamped: ${result.from} -> ${result.to} (${result.file})`);
}

module.exports = { stamp, todayInTokyo, isValidDateKey, TARGET };
