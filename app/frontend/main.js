'use strict';
/* Windowseat Desktop v0.1 UI. Every control gives visible feedback; no network access. */
(async function () {
  const C = WindowseatCore, I = WindowseatI18n, Shell = WindowseatShell;
  const $ = id => document.getElementById(id);
  const win = $('win');
  const store = WindowseatStore.detect(window, C);
  const audio = new WindowseatAudio();
  const now = () => performance.now();

  const loaded = await store.load();
  let state = loaded.state;
  if (!state.lang) state.lang = I.detect(navigator.language);
  const timer = new C.FocusTimer(state.timerMode);
  let soundOn = false, drawer = null, toastTimer = 0, saveTimer = 0;
  let shownItems = new Set(C.unlockedItems(state.focus.minutes).map(i => i.id));
  const tr = (key, vars) => I.t(state.lang, key, vars);

  function saveNow() {
    clearTimeout(saveTimer); saveTimer = 0;
    return store.save(state).then(ok => { if (!ok && !store.readOnly) toast(tr('saveFail'), 4000); return ok; });
  }
  function saveSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 400); }

  function toast(text, ms = 2500) {
    const el = $('toast'); el.textContent = text; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), ms);
  }

  /* ---------- timer & focus credit ---------- */
  function credit(seconds) {
    if (!(seconds > 0)) return;
    const r = C.addFocus(state, seconds);
    state = r.state;
    if (r.gained > 0) {
      saveNow();
      renderSill();
      if (r.unlocked.length) toast(tr('unlocked', { m: r.unlocked[r.unlocked.length - 1].minutes, item: r.unlocked.map(i => tr('item_' + i.id)).join('、') }));
      renderDock();
      if (drawer === 'sill') renderDrawer();
    }
  }
  function tick() {
    const r = timer.tick(now());
    credit(r.credit);
    if (r.finished) {
      timer.reset();
      saveNow();
      audio.chime().catch(() => {});
      toast(tr('pomodoroDone'), 4000);
    }
    renderTimer();
  }
  setInterval(tick, 250);

  $('timer').addEventListener('click', () => {
    if (timer.running) { credit(timer.pause(now()).credit); saveNow(); }
    else timer.start(now());
    renderTimer();
  });
  $('reset').addEventListener('click', () => {
    if (timer.running) credit(timer.pause(now()).credit);
    timer.reset(); saveNow(); renderTimer();
  });
  $('mode').addEventListener('click', () => {
    if (!timer.setMode(timer.mode === 'pomodoro' ? 'stopwatch' : 'pomodoro')) { toast(tr('modeLocked')); return; }
    state.timerMode = timer.mode; saveSoon(); renderTimer();
  });

  /* ---------- sound: one master switch + per-track volume/mute ---------- */
  const audible = () => C.TRACKS.some(id => !state.mix[id].muted && state.mix[id].volume > 0);
  function applyMix() {
    for (const id of C.TRACKS) { audio.setVolume(id, state.mix[id].volume); audio.setMuted(id, !soundOn || state.mix[id].muted); }
  }
  async function ensureSound() {
    if (soundOn) return true;
    try { await audio.start(); } catch (_) { toast(tr('audioFail'), 3500); return false; }
    soundOn = true; return true;
  }
  $('sound').addEventListener('click', async () => {
    if (soundOn) soundOn = false;
    else {
      if (!audible()) state.mix.rain = { volume: state.mix.rain.volume || 0.5, muted: false };
      await ensureSound();
    }
    applyMix(); renderSound(); saveSoon();
  });
  // Keeps the master button honest: "on" only while something can actually be heard.
  function afterMixChange() {
    if (soundOn && !audible()) soundOn = false;
    applyMix(); renderSound(); saveSoon();
  }

  /* ---------- rendering ---------- */
  function renderTimer() {
    $('clock').textContent = C.formatClock(timer.display);
    const t = $('timer');
    t.textContent = timer.running ? tr('pause') : timer.pristine ? tr('start') : tr('resume');
    t.classList.toggle('running', timer.running);
    $('reset').hidden = timer.pristine;
    const m = state.focus.minutes;
    $('meta').textContent = win.classList.contains('mini') ? tr('miniTotal', { m }) : tr(timer.running ? 'focusing' : timer.pristine ? 'idle' : 'paused', { m });
    const mode = $('mode');
    mode.textContent = tr(timer.mode === 'pomodoro' ? 'modePomodoro' : 'modeStopwatch');
    mode.title = timer.running ? tr('modeLocked') : tr('modeHint');
  }
  function renderSound() {
    const b = $('sound'); b.setAttribute('aria-pressed', String(soundOn));
    b.title = tr(soundOn ? 'soundOn' : 'soundOff'); b.setAttribute('aria-label', b.title);
    if (drawer === 'sound') renderDrawer();
  }
  function renderScene() {
    const scene = C.SCENES.find(s => s.id === state.scene);
    for (const s of C.SCENES) win.classList.toggle('scene-' + s.id, s === scene);
    win.classList.toggle('tone-dark', scene.tone === 'dark'); win.classList.toggle('tone-light', scene.tone === 'light');
  }
  function renderSill() {
    const layer = $('sill'), mini = win.classList.contains('mini');
    const list = mini ? C.miniItems(state.focus.minutes).map(x => ({ ...x.item, left: x.left, bottom: 4, height: Math.round(x.item.height * 0.62) }))
      : C.unlockedItems(state.focus.minutes);
    layer.replaceChildren(...list.map(item => {
      const img = document.createElement('img');
      img.className = 'sill-item'; img.src = item.file; img.alt = ''; img.draggable = false;
      Object.assign(img.style, { left: item.left + '%', bottom: item.bottom + '%', height: item.height + 'px', zIndex: String(item.z) });
      if (!shownItems.has(item.id)) img.classList.add('new');
      return img;
    }));
    shownItems = new Set(C.unlockedItems(state.focus.minutes).map(i => i.id));
  }
  function renderDock() {
    const filled = state.todos.filter(t => t.text.trim()), done = filled.filter(t => t.done).length;
    const labels = {
      todo: filled.length ? `${tr('tabTodo')} ${done}/${filled.length}` : tr('tabTodo'),
      sound: tr('tabSound'),
      sill: `${tr('tabSill')} ${C.unlockedItems(state.focus.minutes).length}/${C.ITEMS.length}`,
      scene: tr('tabScene'),
    };
    for (const b of document.querySelectorAll('.dock-tab[data-tab]')) { b.textContent = labels[b.dataset.tab]; b.setAttribute('aria-pressed', String(drawer === b.dataset.tab)); }
    const lang = $('lang'); lang.textContent = tr('langLabel'); lang.title = I.ORDER.map(l => I.STRINGS[l].langName).join(' / ');
  }
  function renderStatic() {
    document.documentElement.lang = { zh: 'zh-CN', en: 'en', ja: 'ja' }[state.lang];
    $('title').textContent = tr('title');
    const mini = win.classList.contains('mini');
    const tip = (id, key) => { $(id).title = tr(key); $(id).setAttribute('aria-label', tr(key)); };
    tip('top', state.window.top ? 'pin' : 'unpin'); $('top').setAttribute('aria-pressed', String(state.window.top));
    tip('mini', mini ? 'restore' : 'mini'); $('mini').setAttribute('aria-pressed', String(mini));
    tip('opacity-btn', 'opacity'); $('opacity').setAttribute('aria-label', tr('opacity'));
    tip('close', 'close'); tip('drawer-x', 'closeHint');
    renderTimer(); renderSound(); renderDock();
  }
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function renderDrawer() {
    const box = $('drawer'), body = $('drawer-body'), head = $('drawer-title');
    box.hidden = !drawer; win.classList.toggle('drawer-open', Boolean(drawer)); renderDock();
    if (!drawer) return;
    if (drawer === 'todo') {
      head.textContent = tr('todoHead');
      body.replaceChildren(...state.todos.map((todo, i) => {
        const row = el('div', 'todo-row' + (todo.done ? ' done' : ''));
        const dot = el('button', 'todo-dot'); dot.type = 'button';
        const input = el('input'); input.type = 'text'; input.maxLength = C.TODO_MAX; input.value = todo.text; input.placeholder = tr('todoPlaceholder');
        const syncDot = () => {
          const has = state.todos[i].text.trim() !== '';
          dot.classList.toggle('placeholder', !has); dot.disabled = !has; dot.tabIndex = has ? 0 : -1;
          dot.setAttribute('aria-pressed', String(state.todos[i].done));
          dot.title = tr(state.todos[i].done ? 'todoUncheck' : 'todoCheck'); dot.setAttribute('aria-label', dot.title);
          row.classList.toggle('done', state.todos[i].done);
        };
        dot.addEventListener('click', () => { state.todos[i].done = !state.todos[i].done; syncDot(); renderDock(); saveNow(); });
        input.addEventListener('input', () => {
          state.todos[i].text = input.value.slice(0, C.TODO_MAX);
          if (!state.todos[i].text.trim()) state.todos[i].done = false;
          syncDot(); renderDock(); saveSoon();
        });
        input.addEventListener('keydown', e => { if (e.key === 'Enter') { input.blur(); saveNow(); } });
        syncDot(); row.append(dot, input); return row;
      }));
    } else if (drawer === 'sound') {
      head.textContent = tr(soundOn ? 'soundHeadOn' : 'soundHeadOff');
      body.replaceChildren(...C.TRACKS.map(id => {
        const row = el('div', 'mix-row'), name = tr('track_' + id), m = state.mix[id];
        const mute = el('button'); mute.type = 'button'; mute.setAttribute('aria-pressed', String(m.muted));
        mute.title = tr(m.muted ? 'trackUnmute' : 'trackMute', { name }); mute.setAttribute('aria-label', mute.title);
        mute.innerHTML = m.muted ? '<svg viewBox="0 0 16 16"><path d="M3 6h2.5L9 3v10l-3.5-3H3zM11 6l3 4M14 6l-3 4"/></svg>' : '<svg viewBox="0 0 16 16"><path d="M3 6h2.5L9 3v10l-3.5-3H3zM11.5 5.5a3.5 3.5 0 0 1 0 5"/></svg>';
        const slider = el('input'); slider.type = 'range'; slider.min = '0'; slider.max = '100'; slider.value = String(Math.round(m.volume * 100)); slider.setAttribute('aria-label', name);
        mute.addEventListener('click', async () => {
          state.mix[id].muted = !state.mix[id].muted;
          if (!state.mix[id].muted) { if (!state.mix[id].volume) state.mix[id].volume = 0.5; await ensureSound(); }
          afterMixChange();
        });
        slider.addEventListener('input', async () => {
          state.mix[id].volume = Number(slider.value) / 100;
          if (state.mix[id].volume > 0) {
            const wasMuted = state.mix[id].muted; state.mix[id].muted = false;
            if (!soundOn) { await ensureSound(); afterMixChange(); return; }
            if (wasMuted) { afterMixChange(); return; }
          }
          // plain volume drag: update audio and the header text without rebuilding the slider under the pointer
          if (soundOn && !audible()) soundOn = false;
          applyMix(); $('sound').setAttribute('aria-pressed', String(soundOn)); head.textContent = tr(soundOn ? 'soundHeadOn' : 'soundHeadOff'); saveSoon();
        });
        row.append(el('span', null, name), mute, slider); return row;
      }));
    } else if (drawer === 'sill') {
      head.textContent = tr('sillHead');
      const m = state.focus.minutes, grid = el('div', 'sill-grid');
      grid.append(...C.ITEMS.map(item => {
        const open = item.minutes <= m, cell = el('div', 'sill-cell' + (open ? '' : ' locked'));
        const img = el('img'); img.src = item.file; img.alt = ''; img.draggable = false;
        const text = el('div'); text.append(el('b', null, tr('item_' + item.id)), el('i', null, open ? `${item.minutes} min` : tr('sillNeed', { m: item.minutes - m })));
        cell.title = tr('item_' + item.id); cell.append(img, text); return cell;
      }));
      body.replaceChildren(grid);
    } else if (drawer === 'scene') {
      head.textContent = tr('sceneHead');
      const grid = el('div', 'scene-grid');
      grid.append(...C.SCENES.map(scene => {
        const b = el('button', 'scene-btn'); b.type = 'button'; b.setAttribute('aria-pressed', String(state.scene === scene.id));
        const img = el('img'); img.src = scene.file; img.alt = ''; img.draggable = false;
        b.append(img, el('span', null, tr('scene_' + scene.id)));
        b.addEventListener('click', () => { state.scene = scene.id; renderScene(); renderDrawer(); saveSoon(); });
        return b;
      }));
      body.replaceChildren(grid);
    }
  }
  function openDrawer(name) { drawer = drawer === name ? null : name; renderDrawer(); }
  for (const b of document.querySelectorAll('.dock-tab[data-tab]')) b.addEventListener('click', () => openDrawer(b.dataset.tab));
  $('drawer-x').addEventListener('click', () => openDrawer(null));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && drawer) openDrawer(null); });
  $('lang').addEventListener('click', () => { state.lang = I.next(state.lang); renderStatic(); renderDrawer(); saveSoon(); });

  /* ---------- window shell (s8 IPC) ---------- */
  for (const n of document.querySelectorAll('.shell-only')) n.hidden = !Shell.available;
  async function setMini(on) {
    if (!(await Shell.control('mini', on ? 1 : 0))) { toast(tr('windowFail')); return; }
    if (on) drawer = null;
    win.classList.toggle('mini', on); state.window.mini = on;
    renderStatic(); renderDrawer(); renderSill(); saveSoon();
  }
  $('mini').addEventListener('click', () => setMini(!win.classList.contains('mini')));
  $('top').addEventListener('click', async () => {
    const on = !state.window.top;
    if (!(await Shell.control('top', on ? 1 : 0))) { toast(tr('windowFail')); return; }
    state.window.top = on; renderStatic(); toast(tr(on ? 'pin' : 'unpin'), 1500); saveSoon();
  });
  const opacity = $('opacity');
  opacity.value = String(Math.round(state.window.opacity * 100));
  $('opacity-btn').addEventListener('click', () => { const w = $('opacity-wrap'); w.classList.toggle('open'); $('opacity-btn').setAttribute('aria-expanded', String(w.classList.contains('open'))); });
  opacity.addEventListener('input', async () => {
    const v = Number(opacity.value) / 100;
    if (await Shell.control('opacity', v)) { state.window.opacity = v; saveSoon(); } else toast(tr('windowFail'));
  });
  $('close').addEventListener('click', async () => {
    if (timer.running) credit(timer.pause(now()).credit);
    await saveNow();
    if (!(await Shell.control('close', 0))) toast(tr('windowFail'));
  });
  // Drag from any empty area; a click outside an open drawer closes it instead.
  win.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.target.closest('button, input, .drawer')) return;
    if (drawer) { openDrawer(null); return; }
    if (Shell.available) Shell.control('drag', 0);
  });
  // Keep partial-minute progress if the window is hidden or the app exits.
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
  window.addEventListener('beforeunload', () => { if (timer.running) credit(timer.pause(now()).credit); store.save(state); });

  /* ---------- start ---------- */
  renderScene(); applyMix();
  if (state.window.mini) { if (await Shell.control('mini', 1)) win.classList.add('mini'); else state.window.mini = false; }
  if (Shell.available) {
    if (!state.window.top) await Shell.control('top', 0);
    if (state.window.opacity < 1) await Shell.control('opacity', state.window.opacity);
  }
  renderStatic(); renderSill(); renderDrawer();
  if (!loaded.ok) toast(tr('loadFail'), 6000);
  window.__windowseat = { get state() { return state; }, timer, store };
})();
