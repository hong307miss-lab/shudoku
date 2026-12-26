// Kali's Sudoku Universe — variant registry.
//
// One lightweight, dependency-free description of what the Universe lobby can offer: three series,
// the variants that belong to each, and the four play modes Classic already runs. It is deliberately
// pure data plus a handful of lookups — no engine, no board, no rules. The game itself still lives
// in app.js; this file only says which series/variant/mode ids exist, what they are called, and
// whether a variant is actually playable yet.
//
// Two mode lists are kept apart on purpose:
//   - `supportedModes` is the product design intent (what we plan to support one day).
//   - `availableModes` is what is implemented AND verified today, i.e. what a player may enter.
// They must never be conflated: a planned mode has to stay unreachable until its rules are proven.
(function (global) {
  "use strict";

  // The four modes Classic ships today. `modeId` matches the runtime ids app.js already uses
  // (`state.gameMode`), so the lobby hands the exact same value to the existing game logic and no
  // second mode vocabulary is introduced. "Solo" is the player-facing name of runtime mode "single".
  var MODES = [
    {
      modeId: "single",
      displayName: "Solo",
      description: "Solve puzzles at your own pace.",
      iconKey: "mode-solo",
    },
    {
      modeId: "ranked",
      displayName: "Ranked",
      description: "Beat the clock. Climb the ranks.",
      iconKey: "mode-ranked",
    },
    {
      modeId: "coop",
      displayName: "Co-op",
      description: "Solve one puzzle together.",
      iconKey: "mode-coop",
    },
    {
      modeId: "versus",
      displayName: "Versus",
      description: "Compete for the highest score.",
      iconKey: "mode-versus",
    },
  ];

  // The three first-level series shown on the home screen.
  // The one-line copy is player-facing and short; whether a series is playable is stated by the
  // card's action word and by each variant's own status, never by promotional filler here.
  var SERIES = [
    {
      seriesId: "classic",
      displayName: "Classic Sudoku",
      tagline: "The 9×9 you already know",
      description: "The classic 9×9 board with four ways to play.",
      iconKey: "series-classic",
      accent: "cyan",
    },
    {
      seriesId: "shape",
      displayName: "Shape Sudoku",
      tagline: "Shapes that change the rules.",
      description: "Original board shapes — butterflies and more — where the geometry, not a 3×3 box, decides every clue.",
      iconKey: "series-shape",
      accent: "amethyst",
    },
    {
      seriesId: "dimension",
      displayName: "Dimension Sudoku",
      tagline: "Logic with an extra dimension",
      description: "Spatial, multi-layer puzzles that read across more than one grid.",
      iconKey: "series-dimension",
      accent: "jade",
    },
  ];

  // The board sizes the Classic variant ships. A size is deliberately *not* its own variant: the
  // variant is "Classic Sudoku", the size is one board parameter below it, and all four modes run on
  // every size. `boardSize` is the exact value the runtime already uses (`state.boardSize`) and the
  // one the room server keeps a room on, so the lobby hands over a number, never a second vocabulary.
  // Order is largest first, so the default 9×9 leads and the rows below it are the shorter games.
  var CLASSIC_BOARD_SIZES = [
    {
      boardSize: 9,
      displayName: "9×9",
      tagline: "The full grid",
    },
    {
      boardSize: 6,
      displayName: "6×6",
      tagline: "A quicker grid",
    },
    {
      boardSize: 4,
      displayName: "4×4",
      tagline: "The lightning grid",
    },
  ];

  // Every variant that is either implemented or on the drawing board. Only `implementationStatus
  // === "available"` may be entered from the lobby; everything else is a catalogue entry that shows
  // its own status.
  var VARIANTS = [
    {
      seriesId: "classic",
      variantId: "classic-9x9",
      displayName: "Classic 9×9",
      description: "The implemented nine-by-nine grid. Every mode below is live today.",
      iconKey: "series-classic",
      ruleVersion: "1.0.0",
      implementationStatus: "available",
      supportedModes: ["single", "ranked", "coop", "versus"],
      availableModes: ["single", "ranked", "coop", "versus"],
      requirements: [],
    },
    {
      // The one Shape variant that ships today. Its *difficulties* are a second axis below the
      // variant, and from the V3 regrade each entry is a TIER (`difficultyId` is the tier id the
      // card opens). The game's own regrade layer (solver/difficulty-regrade.js) resolves that tier
      // to the permanent STREAM KEY the board, its save, its score and its rule version are stored
      // under, so a card never addresses a stream directly and no record is ever re-keyed.
      //
      // The tiers are Beginner | Easy | Medium | Hard | Hell:
      //   - Beginner -> `easy`    the 12-cell teaching board (reachable, but not a ranked tier);
      //   - Easy     -> `medium`  the 16-cell board;
      //   - Medium   -> `hard` (20-cell) or `hell` (24-cell), ONE fixed board per calendar day, so
      //                          every player on the same day opens the same board and puzzle;
      //   - Hard     -> `hard-ef` the 24-cell board plus the Balance (E) and Triad (F) families;
      //   - Hell     -> `hell-efg` the 28-cell board plus the cross-wing veins (D) and E/F/G.
      // A display name is a layer over a stream key: relabelling a level never reinterprets a
      // published puzzle or a stored player record.
      //
      // It is listed first on purpose: the Shape series opens on the entry a player can actually
      // play, and every entry below it is a catalogue card that states its own status.
      seriesId: "shape",
      variantId: "butterfly",
      displayName: "Shape Shift",
      description: "Fill each wing, then fold so mirrored pairs sum to the fold number.",
      // The series' headline entry: the catalogue gives it the louder tile and the corner flag.
      featured: true,
      iconKey: "var-butterfly",
      ruleVersion: "shape-shift-easy-rules-v3",
      implementationStatus: "available",
      supportedModes: ["single"],
      availableModes: ["single"],
      difficulties: [
        { difficultyId: "beginner", displayName: "Beginner", status: "available" },
        { difficultyId: "easy", displayName: "Easy", status: "available" },
        { difficultyId: "medium", displayName: "Medium", status: "available" },
        { difficultyId: "hard", displayName: "Hard", status: "available" },
        { difficultyId: "hell", displayName: "Hell", status: "available" },
      ],
      requirements: [],
    },
    {
      // The second shipped Shape game. It is a DISTINCT variant with its own route, its own game
      // state, its own rule version, its own saves and its own 400-day daily bank — it is entered
      // through its own five levels, never as another difficulty inside Shape Shift's registry.
      // Its rules are A (same layer), B (same petal), C (same diameter) and Echo (matching branches
      // echo their rises and falls); see shape-sudoku/shape-echo/.
      seriesId: "shape",
      variantId: "shape-echo",
      displayName: "Shape Echo",
      description: "A six-petal snowflake whose branches echo each other's rises and falls.",
      iconKey: "var-echo",
      ruleVersion: "shape-echo-rules-v1",
      implementationStatus: "available",
      supportedModes: ["single"],
      availableModes: ["single"],
      difficulties: [
        { difficultyId: "beginner", displayName: "Beginner", status: "available" },
        { difficultyId: "easy", displayName: "Easy", status: "available" },
        { difficultyId: "medium", displayName: "Medium", status: "available" },
        { difficultyId: "hard", displayName: "Hard", status: "available" },
        { difficultyId: "hell", displayName: "Hell", status: "available" },
      ],
      requirements: [],
    },
    {
      // Catalogue-only Shape entries. They are named so the series reads as a roadmap, never as a
      // promise: `implementationStatus: "planned"` keeps them locked in the lobby and no code path
      // may enter them. Nothing here describes rules that exist yet.
      seriesId: "shape",
      variantId: "shape-path",
      displayName: "Shape Path",
      description: "Solve by following one continuous path.",
      iconKey: "var-path",
      ruleVersion: "0.0.0-draft",
      implementationStatus: "planned",
      supportedModes: ["single"],
      availableModes: [],
      requirements: ["rule-definition", "generator", "unique-solution", "interaction-tests"],
    },
    {
      seriesId: "shape",
      variantId: "irregular-regions",
      displayName: "Irregular Regions",
      description: "A 9×9 board with hand-shaped regions.",
      iconKey: "var-irregular",
      ruleVersion: "0.0.0-draft",
      implementationStatus: "planned",
      supportedModes: ["single"],
      availableModes: [],
      requirements: [
        "rule-definition",
        "generator",
        "unique-solution",
        "difficulty-analysis",
        "interaction-tests",
        "browser-mobile-verification",
      ],
    },
    {
      seriesId: "shape",
      variantId: "snowflake",
      displayName: "Snowflake",
      description: "Six-fold symmetry with branching regions.",
      iconKey: "var-snowflake",
      ruleVersion: "0.0.0-draft",
      implementationStatus: "planned",
      supportedModes: ["single"],
      availableModes: [],
      requirements: ["rule-definition", "generator", "unique-solution", "interaction-tests"],
    },
    {
      seriesId: "shape",
      variantId: "diamond",
      displayName: "Diamond",
      description: "A rotated layout with diagonal balance.",
      iconKey: "var-diamond",
      ruleVersion: "0.0.0-draft",
      implementationStatus: "planned",
      supportedModes: ["single"],
      availableModes: [],
      requirements: ["rule-definition", "generator", "unique-solution", "interaction-tests"],
    },
    {
      seriesId: "shape",
      variantId: "star",
      displayName: "Star",
      description: "Pointed regions radiating from the center.",
      iconKey: "var-star",
      ruleVersion: "0.0.0-draft",
      implementationStatus: "planned",
      supportedModes: ["single"],
      availableModes: [],
      requirements: ["rule-definition", "generator", "unique-solution", "interaction-tests"],
    },
    {
      seriesId: "shape",
      variantId: "maze",
      displayName: "Maze",
      description: "A winding corridor of connected regions.",
      iconKey: "var-maze",
      ruleVersion: "0.0.0-draft",
      implementationStatus: "planned",
      supportedModes: ["single"],
      availableModes: [],
      requirements: ["rule-definition", "generator", "unique-solution", "interaction-tests"],
    },
    {
      seriesId: "shape",
      variantId: "honeycomb",
      displayName: "Honeycomb",
      description: "Hexagonal cells grouped into six-sided regions.",
      iconKey: "var-honeycomb",
      ruleVersion: "0.0.0-draft",
      implementationStatus: "planned",
      supportedModes: ["single"],
      availableModes: [],
      requirements: [
        "rule-definition",
        "cell-topology",
        "generator",
        "unique-solution",
        "interaction-tests",
      ],
    },
    {
      seriesId: "dimension",
      variantId: "voxel",
      displayName: "Voxel Sudoku",
      description:
        "The first spatial track: a 3×3×3 stack of 3×3 grids under one all-different constraint per axis.",
      iconKey: "var-voxel",
      ruleVersion: "0.0.0-draft",
      implementationStatus: "research",
      supportedModes: ["single"],
      availableModes: [],
      requirements: [
        "rule-definition",
        "generator",
        "unique-solution",
        "interaction-tests",
        "mode-compat",
        "browser-mobile-verification",
      ],
    },
    {
      seriesId: "dimension",
      variantId: "projection",
      displayName: "Projection Sudoku",
      description: "A spatial puzzle whose constraints are read from its two-dimensional projections.",
      iconKey: "var-projection",
      ruleVersion: "0.0.0-draft",
      implementationStatus: "planned",
      supportedModes: ["single"],
      availableModes: [],
      requirements: ["rule-definition", "projection-model", "information-analysis", "unique-solution"],
    },
    {
      seriesId: "dimension",
      variantId: "hollow",
      displayName: "Hollow Sudoku",
      description: "A shell-shaped layout whose empty core is itself part of the constraint.",
      iconKey: "var-hollow",
      ruleVersion: "0.0.0-draft",
      implementationStatus: "planned",
      supportedModes: ["single"],
      availableModes: [],
      requirements: ["rule-definition", "generator", "unique-solution", "interaction-tests"],
    },
    {
      seriesId: "dimension",
      variantId: "cube",
      displayName: "Cube Sudoku",
      description: "A cube net whose faces share rows across the folds.",
      iconKey: "var-cube",
      ruleVersion: "0.0.0-draft",
      implementationStatus: "planned",
      supportedModes: ["single"],
      availableModes: [],
      requirements: ["rule-definition", "generator", "unique-solution", "rotation-interaction"],
    },
    {
      seriesId: "dimension",
      variantId: "hyper",
      displayName: "Hyper Sudoku",
      description: "Nested frames that impose additional all-different windows on the grid.",
      iconKey: "var-hyper",
      ruleVersion: "0.0.0-draft",
      implementationStatus: "planned",
      supportedModes: ["single"],
      availableModes: [],
      requirements: ["rule-definition", "generator", "unique-solution", "interaction-tests"],
    },
    {
      seriesId: "dimension",
      variantId: "quantum",
      displayName: "Quantum / Multi-State Sudoku",
      description: "Cells that hold more than one candidate state until the board resolves them.",
      iconKey: "var-quantum",
      ruleVersion: "0.0.0-draft",
      implementationStatus: "planned",
      supportedModes: ["single"],
      availableModes: [],
      requirements: ["rule-definition", "state-model", "generator", "unique-solution", "interaction-tests"],
    },
  ];

  // One shared stroke-icon language. Every icon is a 24×24 outline drawn from the same primitives so
  // the series, the modes and the catalogue read as one family.
  function icon(inner) {
    return (
      '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor"' +
      ' stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"' +
      ' aria-hidden="true" focusable="false">' +
      inner +
      "</svg>"
    );
  }

  var ICONS = {
    "series-classic": icon(
      '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/>',
    ),
    "series-shape": icon(
      '<path d="M3 9l4-5 5 3 5-3 4 5"/><path d="M3 15l4 5 5-3 5 3 4-5"/><path d="M12 7v10"/>',
    ),
    "series-dimension": icon(
      '<path d="M12 2l8 4.5v9L12 20l-8-4.5v-9L12 2z"/><path d="M4 6.5l8 4.5 8-4.5"/><path d="M12 11v9"/>',
    ),
    "mode-solo": icon('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="12" cy="12" r="2.6"/>'),
    "mode-ranked": icon(
      '<path d="M4 20h16"/><rect x="9" y="8" width="6" height="8" rx="1"/><rect x="3" y="12.5" width="5" height="3.5" rx="1"/><rect x="16" y="10.5" width="5" height="5.5" rx="1"/>',
    ),
    "mode-coop": icon(
      '<circle cx="9" cy="9" r="3"/><circle cx="16" cy="15" r="3"/><path d="M3 20c0-3 3-5 6-5"/><path d="M21 20c0-2-2-3.4-4-3.6"/>',
    ),
    "mode-versus": icon(
      '<path d="M4 4l6 6"/><path d="M14 14l6 6"/><path d="M20 4l-6 6"/><path d="M10 14l-6 6"/>',
    ),
    "var-irregular": icon('<path d="M4 4h7l-1 6 5 2v8H4z"/><path d="M11 4h9v7l-5 1-3-2z"/>'),
    "var-butterfly": icon(
      '<path d="M12 12c-2-4-8-5-8-1s6 5 8 1z"/><path d="M12 12c2-4 8-5 8-1s-6 5-8 1z"/><path d="M12 4v16"/>',
    ),
    "var-snowflake": icon('<path d="M12 2v20M4 6l16 12M20 6L4 18"/><path d="M9 4l3 3 3-3M9 20l3-3 3 3"/>'),
    "var-diamond": icon('<path d="M12 3l7 9-7 9-7-9 7-9z"/><path d="M5 12h14"/>'),
    "var-star": icon(
      '<path d="M12 3l2.6 5.6 6.1.7-4.5 4.1 1.2 6L12 16.9 6.6 19.4l1.2-6L3.3 9.3l6.1-.7L12 3z"/>',
    ),
    "var-maze": icon('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 3v10h10v8"/><path d="M21 11h-8"/>'),
    "var-honeycomb": icon('<path d="M8 4l5 3v6l-5 3-5-3V7z"/><path d="M16 8l5 3v6l-5 3-5-3v-3"/>'),
    // Shape Echo's mark: a six-petal snowflake. Three arms through the centre open the six petals
    // and a branch pair on the vertical arm makes it read as a crystal rather than a plain star.
    "var-echo": icon(
      '<path d="M12 2.5v19M3.6 7l16.8 10M20.4 7L3.6 17"/>' +
        '<path d="M9.4 4.2l2.6 2.6 2.6-2.6M9.4 19.8l2.6-2.6 2.6 2.6"/>',
    ),
    "var-path": icon(
      '<circle cx="5" cy="19" r="1.6"/><circle cx="12" cy="5" r="1.6"/><path d="M5 19V9l7-3v10l7-3v7"/>',
    ),
    "var-voxel": icon(
      '<rect x="9" y="3" width="6" height="6" rx="1"/><rect x="3" y="12" width="6" height="6" rx="1"/><rect x="15" y="12" width="6" height="6" rx="1"/><path d="M12 9v3M6 12h12"/>',
    ),
    "var-projection": icon(
      '<rect x="3" y="6" width="8" height="8" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="6" rx="1"/><path d="M11 10l3-3M11 12l3 2"/>',
    ),
    "var-hollow": icon('<rect x="3" y="3" width="18" height="18" rx="2"/><rect x="8" y="8" width="8" height="8" rx="1"/>'),
    "var-cube": icon('<path d="M12 2l8 4.5v9L12 20l-8-4.5v-9L12 2z"/><path d="M4 6.5l8 4.5 8-4.5M12 11v9"/>'),
    "var-hyper": icon('<rect x="3" y="3" width="14" height="14" rx="1.5"/><path d="M7 7h14v14H7z"/>'),
    "var-quantum": icon(
      '<circle cx="12" cy="12" r="3"/><ellipse cx="12" cy="12" rx="10" ry="4"/><ellipse cx="12" cy="12" rx="4" ry="10"/>',
    ),
  };

  var FALLBACK_ICON = "series-classic";

  // The larger "play graphic" that opens each series card. Same stroke language as the icons above,
  // but drawn at 96×96 so the shape of a series reads at a glance. They are pure decoration — a
  // sketch of what the series looks like, never a claim that a variant is ready to play.
  function art(inner) {
    return (
      '<svg viewBox="0 0 96 96" width="96" height="96" fill="none" stroke="currentColor"' +
      ' stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"' +
      ' aria-hidden="true" focusable="false">' +
      inner +
      "</svg>"
    );
  }

  var SERIES_ART = {
    // A clean number grid: a 3×3 box board with a few held digits.
    classic: art(
      '<rect x="10" y="10" width="76" height="76" rx="10"/>' +
        '<path d="M35.3 10v76M60.7 10v76M10 35.3h76M10 60.7h76"/>' +
        '<path stroke-width="1" opacity="0.4" d="M22 10v76M48 10v76M74 10v76M10 22h76M10 48h76M10 74h76"/>' +
        '<g fill="currentColor" stroke="none" font-size="11" font-weight="600" text-anchor="middle" dominant-baseline="central">' +
        '<text x="22.7" y="22.7">5</text><text x="48" y="22.7">3</text><text x="73.3" y="22.7">8</text>' +
        '<text x="22.7" y="48">6</text><text x="48" y="48">7</text><text x="73.3" y="48">2</text>' +
        '<text x="22.7" y="73.3">9</text><text x="48" y="73.3">1</text><text x="73.3" y="73.3">4</text>' +
        "</g>",
    ),
    // A board whose regions step out of the regular grid: two jogged dividers split it into
    // jigsaw-shaped areas.
    shape: art(
      '<rect x="10" y="10" width="76" height="76" rx="10"/>' +
        '<path d="M10 40h18v14h20V40h38"/>' +
        '<path d="M40 10v16h14v22H40v38"/>',
    ),
    // A stack of spatial cells: an isometric cube whose faces are subdivided into a grid.
    dimension: art(
      '<path d="M48 12L80 29V63L48 80 16 63V29Z"/>' +
        '<path d="M16 29l32 17 32-17M48 46v34"/>' +
        '<path stroke-width="1" opacity="0.5" d="M64 20.5L32 37.5M32 20.5L64 37.5M32 37.5V71.5M16 46l32 17M64 37.5V71.5M48 63l32-17"/>',
    ),
  };

  var registry = {
    modes: MODES,
    series: SERIES,
    variants: VARIANTS,
    classicBoardSizes: CLASSIC_BOARD_SIZES,

    getSeries: function (seriesId) {
      return SERIES.find(function (entry) {
        return entry.seriesId === seriesId;
      }) || null;
    },

    getVariant: function (seriesId, variantId) {
      return VARIANTS.find(function (entry) {
        return entry.seriesId === seriesId && entry.variantId === variantId;
      }) || null;
    },

    getVariantsForSeries: function (seriesId) {
      return VARIANTS.filter(function (entry) {
        return entry.seriesId === seriesId;
      });
    },

    getMode: function (modeId) {
      return MODES.find(function (entry) {
        return entry.modeId === modeId;
      }) || null;
    },

    getIconSvg: function (iconKey) {
      return ICONS[iconKey] || ICONS[FALLBACK_ICON];
    },

    getSeriesArtSvg: function (seriesId) {
      return SERIES_ART[seriesId] || SERIES_ART.classic;
    },
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = registry;
  }
  if (global) {
    global.SUDOKU_VARIANTS = registry;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
