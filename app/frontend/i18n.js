/* UI strings. One word per concept in every language: 窗台 / Windowsill / 窓辺 is the collection. */
(function (root) {
  'use strict';
  const STRINGS = {
    zh: {
      langLabel: '中', langName: '中文',
      title: '窗边小桌',
      pin: '置顶（已开）', unpin: '置顶（已关）', mini: '缩成迷你窗', restore: '恢复标准窗', opacity: '透明度', close: '关闭',
      start: '开始', pause: '暂停', resume: '继续', reset: '重置',
      modePomodoro: '番茄 25 分', modeStopwatch: '正计时',
      modeHint: '点这里切换番茄钟 / 正计时（从 0 往上数）',
      modeLocked: '先暂停，再切换计时方式',
      idle: '累计专注 {m} 分钟', focusing: '专注中 · 累计 {m} 分钟', paused: '已暂停 · 累计 {m} 分钟',
      miniTotal: '累计 {m} 分钟',
      pomodoroDone: '这个番茄完成了，起来走走吧',
      unlocked: '已专注 {m} 分钟 · 窗台新添「{item}」',
      soundOn: '关掉全部声音', soundOff: '打开声音',
      tabTodo: '待办', tabSound: '声音', tabSill: '窗台', tabScene: '窗景',
      todoHead: '今天的 3 件小事', todoPlaceholder: '写一件小事，回车保存', todoCheck: '标记完成', todoUncheck: '标记未完成',
      closeHint: '收起（Esc）',
      soundHeadOff: '声音现在是关的：点 ♪ 或拖任意滑块就会出声',
      soundHeadOn: '每种声音都能单独静音',
      track_rain: '雨声', track_fire: '壁炉', track_cafe: '咖啡馆', track_keyboard: '键盘', track_pages: '翻书',
      trackMute: '静音{name}', trackUnmute: '恢复{name}',
      sillHead: '专注分钟只增不减 · 中断不清零', sillNeed: '差 {m} 分钟',
      sceneHead: '三间窗景随时切换',
      'scene_rainy-dusk': '蓝调雨夜', 'scene_morning-greenhouse': '晨光温室', 'scene_lantern-night': '灯笼和室',
      item_mug: '热拿铁杯', item_notebook: '摊开的手账', item_succulent: '陶盆多肉', 'item_pen-cup': '陶瓷笔筒', item_lamp: '复古黄铜台灯',
      item_books: '叠放的旧书', item_fern: '玻璃瓶蕨叶', item_musicbox: '木质小收音机', item_cat: '打盹的三花猫',
      audioFail: '声音没能打开，再点一次试试',
      windowFail: '窗口操作没成功，再试一次',
      saveFail: '存档没写进去，进度先留在这次运行里',
      loadFail: '旧存档读不出来，为保护它这次不写盘',
    },
    en: {
      langLabel: 'EN', langName: 'English',
      title: 'Windowseat',
      pin: 'Always on top (on)', unpin: 'Always on top (off)', mini: 'Shrink to mini window', restore: 'Back to standard window', opacity: 'Opacity', close: 'Close',
      start: 'Start', pause: 'Pause', resume: 'Resume', reset: 'Reset',
      modePomodoro: 'Pomodoro 25m', modeStopwatch: 'Stopwatch',
      modeHint: 'Switch between a 25-minute pomodoro and a stopwatch that counts up from 0',
      modeLocked: 'Pause first, then switch the timer',
      idle: '{m} min focused in total', focusing: 'Focusing · {m} min total', paused: 'Paused · {m} min total',
      miniTotal: '{m} min total',
      pomodoroDone: 'Pomodoro done. Stand up and stretch.',
      unlocked: '{m} min focused · new on the windowsill: {item}',
      soundOn: 'Turn all sound off', soundOff: 'Turn sound on',
      tabTodo: 'To-do', tabSound: 'Sound', tabSill: 'Windowsill', tabScene: 'View',
      todoHead: '3 small things for today', todoPlaceholder: 'One small thing, press Enter', todoCheck: 'Mark done', todoUncheck: 'Mark not done',
      closeHint: 'Close panel (Esc)',
      soundHeadOff: 'Sound is off. Press ♪ or move a slider.',
      soundHeadOn: 'Each sound can be muted on its own.',
      track_rain: 'Rain', track_fire: 'Fireplace', track_cafe: 'Café', track_keyboard: 'Keyboard', track_pages: 'Pages',
      trackMute: 'Mute {name}', trackUnmute: 'Unmute {name}',
      sillHead: 'Minutes only go up; stopping never resets them.', sillNeed: '{m} min left',
      sceneHead: 'Switch views any time',
      'scene_rainy-dusk': 'Rainy Dusk', 'scene_morning-greenhouse': 'Morning Greenhouse', 'scene_lantern-night': 'Lantern Night',
      item_mug: 'Warm Latte', item_notebook: 'Open Notebook', item_succulent: 'Terracotta Succulent', 'item_pen-cup': 'Ceramic Pen Cup', item_lamp: 'Brass Desk Lamp',
      item_books: 'Vintage Books', item_fern: 'Glass Bottle Fern', item_musicbox: 'Wooden Music Box', item_cat: 'Napping Calico Cat',
      audioFail: 'Sound could not start. Please try once more.',
      windowFail: 'That window action did not work. Please try again.',
      saveFail: 'Could not save. Progress is kept for this session.',
      loadFail: 'Your saved file could not be read, so it is left untouched this session.',
    },
    ja: {
      langLabel: '日', langName: '日本語',
      title: '窓辺の机',
      pin: '最前面に固定（オン）', unpin: '最前面に固定（オフ）', mini: 'ミニ窓にする', restore: '通常の窓に戻す', opacity: '透明度', close: '閉じる',
      start: '開始', pause: '一時停止', resume: '再開', reset: 'リセット',
      modePomodoro: 'ポモドーロ 25分', modeStopwatch: 'ストップウォッチ',
      modeHint: '25 分のポモドーロと、0 から数えるストップウォッチを切り替えます',
      modeLocked: '一時停止してから切り替えてください',
      idle: '集中した時間 合計 {m} 分', focusing: '集中中 · 合計 {m} 分', paused: '一時停止中 · 合計 {m} 分',
      miniTotal: '合計 {m} 分',
      pomodoroDone: 'ポモドーロ完了。少し体を伸ばしましょう。',
      unlocked: '集中 {m} 分 · 窓辺に「{item}」が加わりました',
      soundOn: 'すべての音を消す', soundOff: '音を出す',
      tabTodo: 'やること', tabSound: '音', tabSill: '窓辺', tabScene: '景色',
      todoHead: '今日の小さなこと 3 つ', todoPlaceholder: '1 つ書いて Enter で保存', todoCheck: '完了にする', todoUncheck: '未完了に戻す',
      closeHint: '閉じる（Esc）',
      soundHeadOff: 'いまは無音です。♪ かスライダーで音が出ます。',
      soundHeadOn: '音ごとに個別にミュートできます。',
      track_rain: '雨', track_fire: '暖炉', track_cafe: 'カフェ', track_keyboard: 'キーボード', track_pages: 'ページ',
      trackMute: '{name}をミュート', trackUnmute: '{name}のミュートを解除',
      sillHead: '集中した分は減らず、中断してもリセットされません。', sillNeed: 'あと{m}分',
      sceneHead: '景色はいつでも切り替えられます',
      'scene_rainy-dusk': '雨の夕暮れ', 'scene_morning-greenhouse': '朝の温室', 'scene_lantern-night': '提灯の夜',
      item_mug: 'ホットラテ', item_notebook: '開いたノート', item_succulent: '多肉植物の鉢', 'item_pen-cup': '陶器のペン立て', item_lamp: '真鍮のデスクランプ',
      item_books: '重ねた古本', item_fern: 'ガラス瓶のシダ', item_musicbox: '木製の小さなラジオ', item_cat: '昼寝する三毛猫',
      audioFail: '音を出せませんでした。もう一度押してください。',
      windowFail: '窓の操作がうまくいきませんでした。もう一度お試しください。',
      saveFail: '保存できませんでした。進み具合はこの起動中だけ保持されます。',
      loadFail: '保存ファイルを読めなかったため、今回は書き込まずに残しています。',
    },
  };
  const ORDER = ['zh', 'en', 'ja'];
  function detect(navLang) {
    const l = String(navLang || '').toLowerCase();
    if (l.startsWith('zh')) return 'zh';
    if (l.startsWith('ja')) return 'ja';
    return 'en';
  }
  function t(lang, key, vars) {
    const table = STRINGS[lang] || STRINGS.en;
    let s = table[key] ?? STRINGS.en[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.split('{' + k + '}').join(String(v));
    return s;
  }
  const next = lang => ORDER[(ORDER.indexOf(lang) + 1) % ORDER.length];
  root.WindowseatI18n = { STRINGS, ORDER, detect, t, next };
})(globalThis);
