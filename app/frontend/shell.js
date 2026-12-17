'use strict';
/* Thin wrapper over the s8 window_control IPC. Outside the desktop shell (browser preview) only
   mini mode is simulated in CSS; the other window buttons are hidden so nothing is a dead click. */
(function (root) {
  const invoke = root.__TAURI__?.core?.invoke;
  const available = typeof invoke === 'function';
  async function control(action, value) {
    if (!available) return action === 'mini';
    try { await invoke('window_control', { action, value }); return true; } catch (_) { return false; }
  }
  root.WindowseatShell = { available, control };
})(globalThis);
