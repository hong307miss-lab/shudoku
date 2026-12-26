window.SUDOKU_CONTENT = {
  puzzlePolicy: {
    standardDailyCount: 3,
    vipReservedDailyCount: 10,
  },
  // The original 9×9 banks. `puzzleBank` stays the flat, size-9 form the app has always read, so no
  // existing lookup has to change shape.
  puzzleBank: {
    easy: Array.isArray(window.SUDOKU_PUZZLE_BANK_EASY) ? window.SUDOKU_PUZZLE_BANK_EASY : [],
    medium: Array.isArray(window.SUDOKU_PUZZLE_BANK_MEDIUM) ? window.SUDOKU_PUZZLE_BANK_MEDIUM : [],
    hard: Array.isArray(window.SUDOKU_PUZZLE_BANK_HARD) ? window.SUDOKU_PUZZLE_BANK_HARD : [],
  },
  // Size-specific Classic banks added later. Each entry mirrors `puzzleBank` (`{ easy, medium, hard }`)
  // and is `null` when that board's script has not been loaded, which lets every consumer fall back to
  // 9×9 instead of assuming a bank exists.
  boardSizeBanks: {
    4: window.SUDOKU_PUZZLE_BANK_4 || null,
    6: window.SUDOKU_PUZZLE_BANK_6 || null,
  },
  vipThemes: [
    { id: "retro", label: "Wood", bundle: "base-room", skinCssPath: "./skins/retro/skin.css", decorPath: "./skins/retro/decor.html" },
    { id: "tech", label: "Metal", bundle: "base-room", skinCssPath: "./skins/metal/skin.css", decorPath: "./skins/metal/decor.html" },
    { id: "hacker", label: "Hacker", bundle: "base-room", skinCssPath: "./skins/hacker/skin.css", decorPath: "./skins/hacker/decor.html" },
    { id: "lolita", label: "Lolita", bundle: "base-room", skinCssPath: "./skins/lolita/skin.css", decorPath: "./skins/lolita/decor.html" },
    { id: "forest", label: "Forest", bundle: "base-room", skinCssPath: "./skins/forest/skin.css", decorPath: "./skins/forest/decor.html" },
    { id: "ocean", label: "Ocean", bundle: "base-room", skinCssPath: "./skins/ocean/skin.css", decorPath: "./skins/ocean/decor.html" },
  ],
};
