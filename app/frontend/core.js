/* Windowseat Desktop pure state rules. No DOM, no network; tested by tools/test-core.cjs. */
(function (root) {
  'use strict';
  const VERSION = 1;
  const TRACKS = ['rain', 'fire', 'cafe', 'keyboard', 'pages'];
  const POMODORO_SECONDS = 25 * 60;
  // Ticks longer than this are treated as sleep/suspend and only this much is credited.
  const MAX_TICK_SECONDS = 120;
  const TODO_MAX = 40;
  const SCENES = Object.freeze([
    { id: 'rainy-dusk', file: 'assets/scene-rainy-dusk.webp', tone: 'dark' },
    { id: 'morning-greenhouse', file: 'assets/scene-morning-greenhouse.webp', tone: 'light' },
    { id: 'lantern-night', file: 'assets/scene-lantern-night.webp', tone: 'dark' },
  ]);
  // Unlock minutes and 320x220 placement from visual-spec.md section 3 (s6).
  const ITEMS = Object.freeze([
    { id: 'mug', file: 'assets/item-01-mug.webp', minutes: 0, left: 24, bottom: 9, height: 35, z: 6 },
    { id: 'notebook', file: 'assets/item-02-notebook.webp', minutes: 15, left: 41, bottom: 8, height: 26, z: 7 },
    { id: 'succulent', file: 'assets/item-03-succulent.webp', minutes: 30, left: 8, bottom: 10, height: 38, z: 5 },
    { id: 'pen-cup', file: 'assets/item-04-pen-cup.webp', minutes: 60, left: 17, bottom: 17, height: 46, z: 1 },
    { id: 'lamp', file: 'assets/item-05-lamp.webp', minutes: 100, left: 90, bottom: 16, height: 80, z: 4 },
    { id: 'books', file: 'assets/item-06-books.webp', minutes: 150, left: 52, bottom: 18, height: 32, z: 3 },
    { id: 'fern', file: 'assets/item-07-fern.webp', minutes: 210, left: 32, bottom: 18, height: 56, z: 2 },
    { id: 'musicbox', file: 'assets/item-08-musicbox.webp', minutes: 300, left: 61, bottom: 10, height: 34, z: 8 },
    { id: 'cat', file: 'assets/item-09-cat.webp', minutes: 420, left: 80, bottom: 8, height: 50, z: 9 },
  ]);
  const MINI_PRIORITY = ['cat', 'lamp', 'mug', 'succulent'];
  const MINI_SLOTS = [12, 34, 62, 86];

  const int = (v, min = 0) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n >= min ? n : min; };
  const unit = (v, fallback) => { const n = Number(v); return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : fallback; };

  function defaults() {
    return {
      version: VERSION,
      focus: { minutes: 0, carry: 0 },
      todos: [0, 1, 2].map(() => ({ text: '', done: false })),
      scene: SCENES[0].id,
      lang: '',
      timerMode: 'pomodoro',
      mix: Object.fromEntries(TRACKS.map(id => [id, { volume: id === 'rain' ? 0.5 : 0, muted: false }])),
      window: { mini: false, top: true, opacity: 1 },
    };
  }

  // Accepts anything (missing file -> {}, older/garbled values) and returns a complete valid state.
  function sanitize(raw) {
    const s = defaults();
    if (!raw || typeof raw !== 'object') return s;
    if (raw.focus && typeof raw.focus === 'object') {
      s.focus.minutes = int(raw.focus.minutes);
      const c = Number(raw.focus.carry);
      s.focus.carry = Number.isFinite(c) ? Math.max(0, Math.min(59.999, c)) : 0;
    }
    if (Array.isArray(raw.todos)) {
      for (let i = 0; i < 3; i++) {
        const t = raw.todos[i];
        if (t && typeof t === 'object') s.todos[i] = { text: String(t.text ?? '').slice(0, TODO_MAX), done: Boolean(t.done) && String(t.text ?? '').trim() !== '' };
      }
    }
    if (SCENES.some(x => x.id === raw.scene)) s.scene = raw.scene;
    if (['zh', 'en', 'ja'].includes(raw.lang)) s.lang = raw.lang;
    if (['pomodoro', 'stopwatch'].includes(raw.timerMode)) s.timerMode = raw.timerMode;
    if (raw.mix && typeof raw.mix === 'object') {
      for (const id of TRACKS) {
        const m = raw.mix[id];
        if (m && typeof m === 'object') s.mix[id] = { volume: unit(m.volume, s.mix[id].volume), muted: Boolean(m.muted) };
      }
    }
    if (raw.window && typeof raw.window === 'object') {
      s.window.mini = Boolean(raw.window.mini);
      s.window.top = raw.window.top !== false;
      const o = Number(raw.window.opacity);
      s.window.opacity = Number.isFinite(o) ? Math.max(0.3, Math.min(1, o)) : 1;
    }
    return s;
  }

  // Credits focused seconds. Minutes only ever go up; leftover seconds carry to the next session.
  function addFocus(state, seconds) {
    const before = state.focus.minutes;
    const add = Math.max(0, Number(seconds) || 0);
    const total = state.focus.carry + add;
    const minutes = before + Math.floor(total / 60);
    const next = { ...state, focus: { minutes, carry: Math.floor((total % 60) * 1000) / 1000 } };
    return { state: next, gained: minutes - before, unlocked: ITEMS.filter(i => i.minutes > before && i.minutes <= minutes) };
  }

  // Never let a save lower the stored total (e.g. a stale in-memory copy).
  function monotonic(next, floorMinutes) {
    if (next.focus.minutes >= floorMinutes) return next;
    return { ...next, focus: { minutes: floorMinutes, carry: next.focus.carry } };
  }

  const unlockedItems = minutes => ITEMS.filter(i => i.minutes <= minutes);
  const nextItem = minutes => ITEMS.find(i => i.minutes > minutes) || null;

  function miniItems(minutes) {
    const have = unlockedItems(minutes);
    const pick = MINI_PRIORITY.map(id => have.find(i => i.id === id)).filter(Boolean);
    for (const i of have) if (pick.length < 4 && !pick.includes(i)) pick.push(i);
    return pick.slice(0, 4).sort((a, b) => a.left - b.left).map((item, n) => ({ item, left: MINI_SLOTS[n] }));
  }

  function formatClock(seconds) {
    const s = Math.max(0, Math.floor(seconds));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    const mm = String(m).padStart(2, '0'), ss = String(r).padStart(2, '0');
    return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
  }

  /* Timer: elapsed time is measured with a monotonic clock supplied by the caller (ms). */
  class FocusTimer {
    constructor(mode = 'pomodoro') { this.mode = mode; this.elapsed = 0; this.running = false; this.last = 0; }
    get remaining() { return Math.max(0, POMODORO_SECONDS - this.elapsed); }
    get display() { return this.mode === 'pomodoro' ? Math.ceil(this.remaining) : Math.floor(this.elapsed); }
    get pristine() { return !this.running && this.elapsed === 0; }
    start(now) { if (!this.running) { this.running = true; this.last = now; } }
    // Returns {credit, finished}: seconds to credit since the previous tick.
    tick(now) {
      if (!this.running) return { credit: 0, finished: false };
      let delta = Math.max(0, (now - this.last) / 1000);
      this.last = now;
      if (delta > MAX_TICK_SECONDS) delta = MAX_TICK_SECONDS;
      if (this.mode === 'pomodoro') delta = Math.min(delta, this.remaining);
      this.elapsed += delta;
      const finished = this.mode === 'pomodoro' && this.remaining <= 0;
      if (finished) this.running = false;
      return { credit: delta, finished };
    }
    pause(now) { const r = this.tick(now); this.running = false; return r; }
    reset() { this.elapsed = 0; this.running = false; }
    setMode(mode) { if (this.running) return false; this.mode = mode; this.reset(); return true; }
  }

  root.WindowseatCore = { VERSION, TRACKS, SCENES, ITEMS, POMODORO_SECONDS, MAX_TICK_SECONDS, TODO_MAX, defaults, sanitize, addFocus, monotonic, unlockedItems, nextItem, miniItems, formatClock, FocusTimer };
})(globalThis);
