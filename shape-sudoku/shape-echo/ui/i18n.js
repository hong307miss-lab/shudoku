'use strict';

/**
 * Shape Echo — the interface language pack (Simplified Chinese / Japanese / English).
 *
 * One flat key -> string catalogue per language, plus a resolver that decides which language the
 * screen speaks. The resolver never mixes languages: it picks EXACTLY ONE of zh-CN / ja / en and
 * every visible string on the screen then comes from that one catalogue, so a half-translated screen
 * (Chinese label + English rule, or the reverse) is impossible.
 *
 * Resolution order (first hit wins):
 *   1. the player's explicit choice, persisted in settings       -> user choice
 *   2. the Discord client's locale, when the host exposes it     -> Discord locale
 *   3. the browser language (`navigator.languages` / `language`) -> browser locale
 *   4. English                                                    -> fallback
 *
 * Any tag is normalised to one of the three: `zh*` -> zh-CN, `ja*` -> ja, `en*` -> en; an unknown
 * tag falls through to the next source rather than to a guess.
 *
 * `t(key, vars)` interpolates `{name}` placeholders. A missing key falls back to English and then to
 * the key itself, so a gap can never blank a label.
 */
(function (global) {
  'use strict';

  const CATALOG = {
    'zh-CN': {
      'brand.sub': '六瓣雪花',
      'tier.aria': '难度',
      'level.aria': '难度等级',
      'level.head': '难度等级',
      'level.n': 'Level {n}',
      'level.1.desc': '最简单（已知数字最多）',
      'level.2.desc': '中等（已知数字适中）',
      'level.3.desc': '最难（已知数字最少）',
      'level.order': '由易到难：Level 1 → Level 3',
      'level.done': '今日已完成',
      'mode.daily': 'Daily',
      'mode.free': 'Free Play',
      'sound': '声音',
      'sound.title': '声音开关',
      'back': '返回',
      'return.playground': '返回 Playground',
      'nav.shape': '形状',
      'nav.shape.title': '返回 Shape Sudoku 形状选择',
      'nav.universe': '主页',
      'nav.universe.title': '返回 Sudoku Universe 主页',
      'flake.aria': '六瓣雪花棋盘',
      'keypad.aria': '输入数字',
      'tool.notes': 'Notes',
      'tool.notes.title': '笔记（N）',
      'tool.erase': '擦除',
      'tool.erase.title': '擦除（退格）',
      'tool.undo': '撤销',
      'tool.undo.title': '撤销（Z）',
      'tool.hint': '提示',
      'tool.hint.title': '分层提示（H）',
      'tool.restart': '重来',
      'tool.restart.title': '重来（R）',
      'tool.check': '检查',
      'key.full': '数字 {n} 已填满（本盘最多 {max} 个）',
      'lang.title': '界面语言',
      'lang.aria': '界面语言',

      'status.filled': '已填 {filled}/{total} 格',
      'status.rules': '规则 A/B/C/D',
      'status.rules.nob': '规则 A/C/D',
      'status.free': 'Free Play',

      'region.n': '区域{n}',
      'legend.title': '关联高亮',
      'legend.sel': '选中',
      'legend.a': '主关系 · 同层',
      'legend.d': '次关系 · 区域',
      'legend.weak': '同瓣 / 同直径（弱提示）',
      'legend.weak.nob': '同直径（弱提示）',

      'rules.summary': '规则说明',
      'rules.a': '<b>规则 A · 同层不重复</b>：六瓣中同一个位置的六个格子，数字恰好是 1–6 各一次。',
      'rules.b': '<b>规则 B · 同瓣不重复</b>：同一瓣内所有格子数字互不相同。',
      'rules.c': '<b>规则 C · 直径不重复</b>：三条贯穿中心的主枝直径上，主干数字互不重复。',
      'rules.d': '<b>规则 D · 六区域</b>：每个彩色区域恰好六个格子，必须填入 1–6 各一次。相邻区域会共用格子，共用格同时受所有所属区域约束。',
      'rules.note': '点任意格子（含空格）只会点亮两层关系：蓝色描边＝主关系「同层」（该层 1–6 各一次），其中当前点击格最亮；紫色描边＝次关系「同区域」（一个格子可能同时属于两个区域，共用的两片都会亮）。同瓣、同直径与枝干只用当前格附近一小段细淡冰晶线提示，不会比蓝色更显眼；无关格子会轻微变暗。',

      'hint.stage': '第 {n}/3 层',
      'hint.more': '再点一次「提示」看下一层。',
      'hint.none': '没有可提示的空格了。',
      'hint.title1': '先看 {cell}',
      'hint.stage1.line1': '这一格的数字同时受同层（slot S{slot}）、同瓣（petal P{petal}）和第 {diam} 条主轴直径约束。',
      'hint.stage1.line1.nob': '这一格的数字同时受同层（slot S{slot}）和第 {diam} 条主轴直径约束。',
      'hint.stage1.regions': '它还落在{regions}里：每个区域都要填 1–6 各一次。',
      'hint.stage1.noregion': '它不在任何区域里，用规则 A / B / C 就能推进。',
      'hint.stage1.noregion.nob': '它不在任何区域里，用规则 A / C 就能推进。',
      'hint.stage1.hint': '先分别数一数这几个家族里已经出现的数字。',
      'hint.title2': '{cell} 的排除依据',
      'hint.stage2.slot': '同层 S{slot} 已有：{used} → 这些数字不能再出现。',
      'hint.stage2.petal': '同瓣 P{petal} 已有：{used} → 同瓣数字互不重复。',
      'hint.stage2.diam': '同直径已有：{used} → 一条直径上的主干数字互不重复。',
      'hint.stage2.region': '{region} 已有：{used} → 区域里六格要填 1–6 各一次。',
      'hint.stage2.none': '暂无',
      'hint.title3': '{cell} 的候选',
      'hint.stage3.cand': '综合 A / B / C / D，这一格只可能落在：{ {cand} }。',
      'hint.stage3.prune': '其中 {wrong} 都可以排除，剩下的就是答案。',
      'hint.stage3.one': '这里只剩一个候选，直接填它即可。',
      'hint.stage3.hint': '把答案填上后，再检查是否出现新的单一候选。',

      'confirm.mode': '当前棋盘还没完成，切换会放弃这局的进度。要继续吗？',
      'confirm.tier': '切换到 {tier} 会放弃当前进度。要继续吗？',
      'confirm.level': '切换到 Level {n} 会放弃当前进度。要继续吗？',

      'load.daily': '正在载入题目…',
      'load.dailyFail': '今日题目不可用。',
      'load.dailyFailReason': '今日题目不可用：{reason}',
      'load.netDaily': '网络错误：无法载入今日题目。',
      'load.freeFail': '无法载入 Free Play 题目。',
      'load.netFree': '网络错误：无法载入 Free Play 题目。',
      'load.metaFail': '无法读取 Shape Echo 元数据。',
      'load.netMeta': '网络错误：无法读取 Shape Echo 元数据。',

      'check.ok': '规则 A / B / C / D 全部满足，唯一解正确。',
      'check.conflict': '发现冲突：{n} 格违反规则 A / B / C / D。',
      'check.wrong': '填满了，但有 {n} 个数字不符合唯一解。',
      'check.partial': '已填 {filled}/{total}，暂未发现冲突。',

      'result.done': '完成 · {tier}',
      'result.mode': '模式',
      'result.mode.daily': 'Daily',
      'result.mode.free': 'Free Play',
      'result.time': '用时',
      'result.moves': '落子',
      'result.best': '最佳',
      'result.nextFree': 'Next Puzzle',
      'result.toFree': '再来一局 Free Play',
      'result.replay': '重玩本局',
      'result.close': '关闭',
      'advise.beginner': 'Medium 是真正的常规难度，建议接着挑战。',
      'advise.easy': 'Medium 引入重叠区域，建议接着挑战。',
    },

    'ja': {
      'brand.sub': '六花のスノーフレーク',
      'tier.aria': '難易度',
      'level.aria': '難易度レベル',
      'level.head': '難易度レベル',
      'level.n': 'Level {n}',
      'level.1.desc': 'やさしい（数字が多い）',
      'level.2.desc': 'ふつう（数字は中くらい）',
      'level.3.desc': '最難（数字が少ない）',
      'level.order': 'やさしい順：Level 1 → Level 3',
      'level.done': '本日クリア済み',
      'mode.daily': 'Daily',
      'mode.free': 'Free Play',
      'sound': 'サウンド',
      'sound.title': 'サウンド切替',
      'back': '戻る',
      'return.playground': 'Playground に戻る',
      'nav.shape': 'シェイプ',
      'nav.shape.title': 'Shape Sudoku の形状選択に戻る',
      'nav.universe': 'ホーム',
      'nav.universe.title': 'Sudoku Universe ホームに戻る',
      'flake.aria': '六花のスノーフレーク盤',
      'keypad.aria': '数字を入力',
      'tool.notes': 'Notes',
      'tool.notes.title': 'メモ（N）',
      'tool.erase': '消す',
      'tool.erase.title': '消す（Backspace）',
      'tool.undo': '元に戻す',
      'tool.undo.title': '元に戻す（Z）',
      'tool.hint': 'ヒント',
      'tool.hint.title': '段階ヒント（H）',
      'tool.restart': 'やり直す',
      'tool.restart.title': 'やり直す（R）',
      'tool.check': 'チェック',
      'key.full': '数字 {n} は使い切りました（最大 {max} 個）',
      'lang.title': '表示言語',
      'lang.aria': '表示言語',

      'status.filled': '{filled}/{total} マス入力済み',
      'status.rules': 'ルール A/B/C/D',
      'status.rules.nob': 'ルール A/C/D',
      'status.free': 'Free Play',

      'region.n': '領域{n}',
      'legend.title': 'ハイライト',
      'legend.sel': '選択中',
      'legend.a': '主関係 · 同層',
      'legend.d': '副関係 · 領域',
      'legend.weak': '花びら / 直径（弱いヒント）',
      'legend.weak.nob': '直径（弱いヒント）',

      'rules.summary': 'ルール説明',
      'rules.a': '<b>ルール A · 同層で重複なし</b>：六花の同じ位置にある6マスは 1–6 をちょうど一度ずつ。',
      'rules.b': '<b>ルール B · 同じ花びらで重複なし</b>：同じ花びらの中の数字はすべて異なります。',
      'rules.c': '<b>ルール C · 直径で重複なし</b>：中心を貫く3本の主枝の直径上で、幹の数字は重複しません。',
      'rules.d': '<b>ルール D · 六つの領域</b>：色のついた各領域はちょうど6マスで、1–6 をひとつずつ入れます。隣り合う領域はマスを共有し、共有マスは属するすべての領域の制約を受けます。',
      'rules.note': 'マス（空きマスも）を選ぶと関係は二層だけ表示されます：青い枠＝主関係「同層」（その層は 1–6 を一度ずつ）、選んだマスが最も明るく光ります。紫の枠＝副関係「同領域」（1マスが2つの領域に属することがあり、共有する両方が光ります）。同じ花びら・直径・枝は選んだマスの近くの短く細い淡い氷の線だけで示し、青より目立つことはありません。無関係なマスは少しだけ暗くなります。',

      'hint.stage': '第 {n}/3 段階',
      'hint.more': 'もう一度「ヒント」で次の段階へ。',
      'hint.none': 'ヒントできる空きマスがありません。',
      'hint.title1': 'まず {cell} を見ます',
      'hint.stage1.line1': 'このマスは同層（slot S{slot}）、同じ花びら（petal P{petal}）、そして {diam} 本目の直径に同時に属します。',
      'hint.stage1.line1.nob': 'このマスは同層（slot S{slot}）と {diam} 本目の直径に同時に属します。',
      'hint.stage1.regions': '{regions}にも属します。各領域には 1–6 をひとつずつ入れます。',
      'hint.stage1.noregion': 'このマスはどの領域にも属しません。ルール A / B / C で進めます。',
      'hint.stage1.noregion.nob': 'このマスはどの領域にも属しません。ルール A / C で進めます。',
      'hint.stage1.hint': 'まず各グループにもう出ている数字を数えましょう。',
      'hint.title2': '{cell} の絞り込み',
      'hint.stage2.slot': '同層 S{slot} には：{used} → これらはもう使えません。',
      'hint.stage2.petal': '同じ花びら P{petal} には：{used} → 花びら内は重複不可。',
      'hint.stage2.diam': '同じ直径には：{used} → 直径上の幹の数字は重複不可。',
      'hint.stage2.region': '{region} には：{used} → 領域の6マスは 1–6 をひとつずつ。',
      'hint.stage2.none': 'まだなし',
      'hint.title3': '{cell} の候補',
      'hint.stage3.cand': 'A / B / C / D を合わせると、このマスは { {cand} } のいずれかです。',
      'hint.stage3.prune': 'このうち {wrong} は除外でき、残りが答えです。',
      'hint.stage3.one': '候補がひとつだけ残りました。それを入れましょう。',
      'hint.stage3.hint': '入力したら、新たに候補がひとつになるマスがないか確認しましょう。',

      'confirm.mode': '盤面がまだ完成していません。切り替えるとこのプレイの進捗を破棄します。続けますか？',
      'confirm.tier': '{tier} に切り替えると現在の進捗を破棄します。続けますか？',
      'confirm.level': 'Level {n} に切り替えると現在の進捗を破棄します。続けますか？',

      'load.daily': '問題を読み込み中…',
      'load.dailyFail': '本日の問題は利用できません。',
      'load.dailyFailReason': '本日の問題は利用できません：{reason}',
      'load.netDaily': 'ネットワークエラー：本日の問題を読み込めません。',
      'load.freeFail': 'Free Play の問題を読み込めません。',
      'load.netFree': 'ネットワークエラー：Free Play の問題を読み込めません。',
      'load.metaFail': 'Shape Echo のメタデータを読み込めません。',
      'load.netMeta': 'ネットワークエラー：Shape Echo のメタデータを読み込めません。',

      'check.ok': 'ルール A / B / C / D をすべて満たし、一意解が正しいです。',
      'check.conflict': '衝突があります：{n} マスがルール A / B / C / D に違反。',
      'check.wrong': 'すべて埋まりましたが、{n} 個の数字が一意解と一致しません。',
      'check.partial': '{filled}/{total} 入力済み。今のところ衝突はありません。',

      'result.done': '完成 · {tier}',
      'result.mode': 'モード',
      'result.mode.daily': 'Daily',
      'result.mode.free': 'Free Play',
      'result.time': 'タイム',
      'result.moves': '手数',
      'result.best': 'ベスト',
      'result.nextFree': 'Next Puzzle',
      'result.toFree': 'Free Play をもう一局',
      'result.replay': 'この盤をやり直す',
      'result.close': '閉じる',
      'advise.beginner': 'Medium が本来の標準難易度です。続けて挑戦しましょう。',
      'advise.easy': 'Medium では領域が重なり始めます。続けて挑戦しましょう。',
    },

    'en': {
      'brand.sub': 'Six-arm snowflake',
      'tier.aria': 'Difficulty',
      'level.aria': 'Difficulty level',
      'level.head': 'Difficulty level',
      'level.n': 'Level {n}',
      'level.1.desc': 'Gentlest (most givens)',
      'level.2.desc': 'Middle (a moderate number of givens)',
      'level.3.desc': 'Hardest (fewest givens)',
      'level.order': 'Easiest first: Level 1 → Level 3',
      'level.done': 'Solved today',
      'mode.daily': 'Daily',
      'mode.free': 'Free Play',
      'sound': 'Sound',
      'sound.title': 'Toggle sound',
      'back': 'Back',
      'return.playground': 'Back to Playground',
      'nav.shape': 'Shape',
      'nav.shape.title': 'Back to Shape Sudoku',
      'nav.universe': 'Universe',
      'nav.universe.title': 'Back to Sudoku Universe',
      'flake.aria': 'Six-arm snowflake board',
      'keypad.aria': 'Enter a number',
      'tool.notes': 'Notes',
      'tool.notes.title': 'Notes (N)',
      'tool.erase': 'Erase',
      'tool.erase.title': 'Erase (Backspace)',
      'tool.undo': 'Undo',
      'tool.undo.title': 'Undo (Z)',
      'tool.hint': 'Hint',
      'tool.hint.title': 'Layered hint (H)',
      'tool.restart': 'Restart',
      'tool.restart.title': 'Restart (R)',
      'tool.check': 'Check',
      'key.full': 'All copies of {n} placed (max {max})',
      'lang.title': 'Interface language',
      'lang.aria': 'Interface language',

      'status.filled': '{filled}/{total} filled',
      'status.rules': 'Rules A/B/C/D',
      'status.rules.nob': 'Rules A/C/D',
      'status.free': 'Free Play',

      'region.n': 'Region {n}',
      'legend.title': 'Highlight',
      'legend.sel': 'Selected',
      'legend.a': 'main · layer',
      'legend.d': 'secondary · region',
      'legend.weak': 'petal / diameter (quiet)',
      'legend.weak.nob': 'diameter (quiet)',

      'rules.summary': 'Rules',
      'rules.a': '<b>Rule A · one per layer</b>: the six cells that share a position across the petals read 1–6 exactly once.',
      'rules.b': '<b>Rule B · one per petal</b>: within one petal every cell holds a different number.',
      'rules.c': '<b>Rule C · one per diameter</b>: along each of the three main-arm diameters the spine numbers never repeat.',
      'rules.d': '<b>Rule D · six regions</b>: every coloured region holds exactly six cells and must read 1–6 exactly once. Neighbouring regions share cells, and a shared cell is bound by every region it belongs to.',
      'rules.note': 'Selecting any cell (blank ones too) instantly lights its relations: same layer (A cyan), same petal (B gold), same diameter (C green), same region (D violet). When a cell holds several relations they show at once with different stroke styles and never cover one another; unrelated cells dim.',

      'hint.stage': 'layer {n}/3',
      'hint.more': 'Tap Hint again for the next layer.',
      'hint.none': 'No empty cell left to hint.',
      'hint.title1': 'Look at {cell}',
      'hint.stage1.line1': 'This cell sits in the same layer (slot S{slot}), the same petal (P{petal}) and the {diam}st/th main-arm diameter at once.',
      'hint.stage1.line1.nob': 'This cell sits in the same layer (slot S{slot}) and the {diam}st/th main-arm diameter at once.',
      'hint.stage1.regions': 'It also lies in {regions}: every region must read 1–6 exactly once.',
      'hint.stage1.noregion': 'It lies in no region, so rules A / B / C alone push it forward.',
      'hint.stage1.noregion.nob': 'It lies in no region, so rules A / C alone push it forward.',
      'hint.stage1.hint': 'First count the numbers already used in each of those families.',
      'hint.title2': 'Why {cell} is narrowed',
      'hint.stage2.slot': 'Same layer S{slot} already has: {used} → those are out.',
      'hint.stage2.petal': 'Same petal P{petal} already has: {used} → a petal never repeats.',
      'hint.stage2.diam': 'Same diameter already has: {used} → a diameter never repeats.',
      'hint.stage2.region': '{region} already has: {used} → a region reads 1–6 exactly once.',
      'hint.stage2.none': 'nothing yet',
      'hint.title3': 'Candidates of {cell}',
      'hint.stage3.cand': 'Putting A / B / C / D together, this cell can only be: { {cand} }.',
      'hint.stage3.prune': 'Of these, {wrong} are ruled out, and the rest is the answer.',
      'hint.stage3.one': 'Only one candidate is left — place it.',
      'hint.stage3.hint': 'After placing it, look again for a new single candidate.',

      'confirm.mode': 'The board is not finished; switching abandons this round. Continue?',
      'confirm.tier': 'Switching to {tier} abandons the current progress. Continue?',
      'confirm.level': 'Switching to Level {n} abandons the current progress. Continue?',

      'load.daily': 'Loading the puzzle…',
      'load.dailyFail': "Today's puzzle is unavailable.",
      'load.dailyFailReason': "Today's puzzle is unavailable: {reason}",
      'load.netDaily': "Network error: can't load today's puzzle.",
      'load.freeFail': "Can't load a Free Play puzzle.",
      'load.netFree': "Network error: can't load a Free Play puzzle.",
      'load.metaFail': "Can't read the Shape Echo metadata.",
      'load.netMeta': "Network error: can't read the Shape Echo metadata.",

      'check.ok': 'Rules A / B / C / D all hold and the unique answer is correct.',
      'check.conflict': 'Conflict: {n} cells break rules A / B / C / D.',
      'check.wrong': 'Filled, but {n} numbers do not match the unique answer.',
      'check.partial': '{filled}/{total} filled, no conflict so far.',

      'result.done': 'Solved · {tier}',
      'result.mode': 'Mode',
      'result.mode.daily': 'Daily',
      'result.mode.free': 'Free Play',
      'result.time': 'Time',
      'result.moves': 'Moves',
      'result.best': 'Best',
      'result.nextFree': 'Next Puzzle',
      'result.toFree': 'Play a Free Play puzzle',
      'result.replay': 'Replay this board',
      'result.close': 'Close',
      'advise.beginner': 'Medium is the real standard difficulty — try it next.',
      'advise.easy': 'Medium introduces overlapping regions — try it next.',
    },
  };

  const SUPPORTED = ['zh-CN', 'ja', 'en'];
  const FALLBACK = 'en';

  /** Normalise any BCP-47 tag to one of the three supported languages, or null. */
  function normalise(tag) {
    if (!tag) return null;
    const low = String(tag).toLowerCase();
    if (low.startsWith('zh')) return 'zh-CN';
    if (low.startsWith('ja')) return 'ja';
    if (low.startsWith('en')) return 'en';
    return null;
  }

  /**
   * Which language the screen should speak. `explicit` is the player's saved choice and wins; then
   * the Discord client's locale if the host exposes one; then the browser's own language list.
   */
  function detect(explicit) {
    const chosen = normalise(explicit);
    if (chosen) return chosen;

    const discord = global.ShapeEchoDiscordLocale
      || (global.ShapeEchoDiscord && global.ShapeEchoDiscord.locale)
      || (global.discordSdk && global.discordSdk.user && global.discordSdk.user.locale);
    const fromDiscord = normalise(discord);
    if (fromDiscord) return fromDiscord;

    const nav = global.navigator || {};
    const list = [].concat(nav.languages || [], nav.language || []);
    for (const tag of list) {
      const hit = normalise(tag);
      if (hit) return hit;
    }
    return FALLBACK;
  }

  let current = FALLBACK;
  let override = null;

  /** Translate `key`; `{{`-free `{name}` placeholders are filled from `vars`. */
  function t(key, vars) {
    const primary = CATALOG[override] || CATALOG[current] || CATALOG[FALLBACK];
    let text = primary[key];
    if (text == null) text = CATALOG[FALLBACK][key];
    if (text == null) text = key;
    if (vars) {
      for (const name of Object.keys(vars)) {
        text = text.split(`{${name}}`).join(String(vars[name]));
      }
    }
    return text;
  }

  /** Set the active language (from detect() or the player's switch). Returns the language used. */
  function setLocale(tag) {
    const hit = normalise(tag) || FALLBACK;
    current = hit;
    override = hit;
    if (global.document && global.document.documentElement) {
      global.document.documentElement.lang = hit;
    }
    return hit;
  }

  const locale = () => current;
  const supported = () => SUPPORTED.slice();
  /** The next language in the cycle — the language switch steps zh-CN -> ja -> en -> zh-CN. */
  const next = () => SUPPORTED[(SUPPORTED.indexOf(current) + 1) % SUPPORTED.length];

  global.ShapeEchoI18n = { t, setLocale, detect, locale, supported, next, normalise, SUPPORTED, CATALOG };
})(typeof window !== 'undefined' ? window : globalThis);
