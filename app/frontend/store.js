/* Persistence. In the desktop shell, load_state/save_state (s8, Rust) write data/state.json atomically
   (temp file + flush + MoveFileEx). In a plain browser preview it falls back to localStorage. */
(function (root) {
  'use strict';
  const KEY = 'windowseat-desktop-state';
  class Store {
    constructor(backend, core) {
      this.backend = backend; this.core = core;
      this.floor = 0; this.readOnly = false;
      this.writing = null; this.queued = null;
    }
    static detect(win, core) {
      const invoke = win.__TAURI__?.core?.invoke;
      if (invoke) return new Store({ load: () => invoke('load_state'), save: value => invoke('save_state', { value }) }, core);
      const ls = win.localStorage;
      return new Store({
        load: async () => { const s = ls && ls.getItem(KEY); return s ? JSON.parse(s) : {}; },
        save: async value => { if (ls) ls.setItem(KEY, JSON.stringify(value)); },
      }, core);
    }
    // Returns {state, ok}. On a read/parse error the stored file is never overwritten in this run.
    async load() {
      try {
        const state = this.core.sanitize(await this.backend.load());
        this.floor = state.focus.minutes;
        return { state, ok: true };
      } catch (_) {
        this.readOnly = true;
        return { state: this.core.defaults(), ok: false };
      }
    }
    // Writes are serialized; while one is in flight only the newest pending snapshot is kept.
    save(state) {
      if (this.readOnly) return Promise.resolve(false);
      const snapshot = this.core.monotonic(JSON.parse(JSON.stringify(state)), this.floor);
      this.floor = snapshot.focus.minutes;
      if (this.writing) { this.queued = snapshot; return this.writing; }
      const run = async value => {
        let ok = true;
        try { await this.backend.save(value); } catch (_) { ok = false; }
        if (this.queued) { const v = this.queued; this.queued = null; return run(v); }
        return ok;
      };
      this.writing = run(snapshot).finally(() => { this.writing = null; });
      return this.writing;
    }
  }
  root.WindowseatStore = Store;
})(globalThis);
