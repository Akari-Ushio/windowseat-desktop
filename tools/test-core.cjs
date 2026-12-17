'use strict';
// Offline tests for the pure rules (core.js), strings (i18n.js) and persistence queue (store.js).
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const dir = path.join(__dirname, '../app/frontend');
const ctx = vm.createContext({ console });
for (const f of ['core.js', 'i18n.js', 'store.js']) vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx, { filename: f });
const J = x => JSON.parse(JSON.stringify(x)), deq = (a, b, m) => assert.deepStrictEqual(J(a), J(b), m);
const C = ctx.WindowseatCore, I = ctx.WindowseatI18n, Store = ctx.WindowseatStore;

// Assets referenced by the rules all exist in the frontend bundle.
for (const x of [...C.SCENES, ...C.ITEMS]) assert.ok(fs.existsSync(path.join(dir, x.file)), x.file);
deq(C.ITEMS.map(i => i.minutes), [0, 15, 30, 60, 100, 150, 210, 300, 420]);

// Focus credit: whole minutes accumulate, partial seconds carry, nothing ever decreases.
let s = C.defaults();
let r = C.addFocus(s, 59.5); assert.strictEqual(r.state.focus.minutes, 0); assert.strictEqual(r.gained, 0);
r = C.addFocus(r.state, 0.5); assert.strictEqual(r.state.focus.minutes, 1); assert.strictEqual(r.state.focus.carry, 0);
r = C.addFocus(r.state, 14 * 60); assert.strictEqual(r.state.focus.minutes, 15);
deq(r.unlocked.map(i => i.id), ['notebook']);
r = C.addFocus(r.state, -500); assert.strictEqual(r.state.focus.minutes, 15, 'negative credit ignored');
r = C.addFocus(r.state, NaN); assert.strictEqual(r.state.focus.minutes, 15);
r = C.addFocus(C.sanitize({ focus: { minutes: 29, carry: 59.9999 } }), 0.01);
assert.strictEqual(r.state.focus.minutes, 30); assert.ok(r.state.focus.carry < 60);
deq(r.unlocked.map(i => i.id), ['succulent']);
const big = C.addFocus(C.defaults(), 500 * 60);
assert.strictEqual(big.unlocked.length, 8, 'mug is unlocked from the start, the other 8 by 500 min');
assert.strictEqual(C.monotonic(C.defaults(), 42).focus.minutes, 42);

// Timer: pomodoro stops at 25:00 credited; pause keeps elapsed; sleep gaps capped.
const t = new C.FocusTimer('pomodoro');
assert.strictEqual(C.formatClock(t.display), '25:00'); assert.ok(t.pristine);
t.start(0); let k = t.tick(1000); assert.strictEqual(k.credit, 1); assert.strictEqual(C.formatClock(t.display), '24:59');
k = t.pause(2500); assert.strictEqual(k.credit, 1.5); assert.ok(!t.running);
assert.strictEqual(t.tick(99999).credit, 0, 'paused timer credits nothing');
assert.strictEqual(t.setMode('stopwatch'), true); assert.strictEqual(C.formatClock(t.display), '00:00');
t.start(0); assert.strictEqual(t.setMode('pomodoro'), false, 'cannot switch while running');
k = t.tick(10 * 3600 * 1000); assert.strictEqual(k.credit, C.MAX_TICK_SECONDS, 'suspend gap capped');
t.reset(); t.setMode('pomodoro'); t.start(0);
let credited = 0; for (let ms = 60000; ms <= 26 * 60000; ms += 60000) { const x = t.tick(ms); credited += x.credit; if (x.finished) { assert.strictEqual(ms, 25 * 60000); break; } }
assert.strictEqual(credited, 1500); assert.ok(!t.running);
assert.strictEqual(C.formatClock(3725), '1:02:05');

// Sanitize: garbage in, valid state out; done needs text; todo text capped.
const g = C.sanitize({ focus: { minutes: -3, carry: 'x' }, todos: [{ text: 'a'.repeat(99), done: true }, { text: '  ', done: true }, null], scene: 'nope', lang: 'fr', timerMode: 'x', mix: { rain: { volume: 9, muted: 1 } }, window: { opacity: 0.01, top: false } });
assert.strictEqual(g.focus.minutes, 0); assert.strictEqual(g.focus.carry, 0);
assert.strictEqual(g.todos[0].text.length, C.TODO_MAX); assert.strictEqual(g.todos[0].done, true); assert.strictEqual(g.todos[1].done, false);
assert.strictEqual(g.scene, 'rainy-dusk'); assert.strictEqual(g.lang, ''); assert.strictEqual(g.timerMode, 'pomodoro');
deq(JSON.parse(JSON.stringify(g.mix.rain)), { volume: 1, muted: true });
assert.strictEqual(g.window.opacity, 0.3); assert.strictEqual(g.window.top, false);
deq(JSON.parse(JSON.stringify(C.sanitize({}))), JSON.parse(JSON.stringify(C.defaults())));

// Mini mode: at most 4, priority cat/lamp/mug/succulent, backfilled, ordered left to right.
deq(C.miniItems(0).map(x => x.item.id), ['mug']);
deq(C.miniItems(60).map(x => x.item.id), ['succulent', 'mug', 'notebook', 'pen-cup'].sort((a, b) => C.ITEMS.find(i => i.id === a).left - C.ITEMS.find(i => i.id === b).left));
deq(C.miniItems(999).map(x => x.item.id), ['succulent', 'mug', 'cat', 'lamp']);

// i18n: every language has every key, placeholders intact.
const keys = Object.keys(I.STRINGS.zh);
for (const l of I.ORDER) {
  deq(Object.keys(I.STRINGS[l]).sort(), keys.slice().sort(), l + ' key set');
  for (const key of keys) for (const ph of (I.STRINGS.zh[key].match(/\{\w+\}/g) || [])) assert.ok(I.STRINGS[l][key].includes(ph), `${l}.${key} keeps ${ph}`);
}
for (const id of C.TRACKS) assert.ok(I.STRINGS.zh['track_' + id]);
for (const x of [...C.SCENES, ...C.ITEMS]) assert.ok(I.STRINGS.zh[(x.tone ? 'scene_' : 'item_') + x.id], x.id);
assert.strictEqual(I.detect('zh-CN'), 'zh'); assert.strictEqual(I.detect('ja-JP'), 'ja'); assert.strictEqual(I.detect('de'), 'en');
assert.strictEqual(I.t('en', 'unlocked', { m: 15, item: 'X' }), '15 min focused · new on the windowsill: X');

(async () => {
  // Store: serialized writes, newest snapshot wins, total never lowered, unreadable file never overwritten.
  const writes = []; let release;
  const slow = new Store({ load: async () => ({ focus: { minutes: 50 } }), save: v => new Promise(res => { writes.push(v); release = res; }) }, C);
  const loaded = await slow.load(); assert.strictEqual(loaded.ok, true); assert.strictEqual(loaded.state.focus.minutes, 50);
  const a = slow.save(C.addFocus(loaded.state, 60).state);
  slow.save(C.addFocus(loaded.state, 120).state);
  const c = slow.save(C.defaults()); // stale copy with 0 minutes
  assert.strictEqual(writes.length, 1); release(); await new Promise(r => setImmediate(r));
  assert.strictEqual(writes.length, 2, 'only the newest queued snapshot is written');
  assert.strictEqual(writes[1].focus.minutes, 52, 'stale lower total is lifted to the floor');
  release(); assert.strictEqual(await a, true); assert.strictEqual(await c, true);
  let saved = 0;
  const broken = new Store({ load: async () => { throw new Error('bad json'); }, save: async () => { saved++; } }, C);
  const b = await broken.load(); assert.strictEqual(b.ok, false);
  assert.strictEqual(await broken.save(b.state), false); assert.strictEqual(saved, 0);
  const failing = new Store({ load: async () => ({}), save: async () => { throw new Error('disk'); } }, C);
  await failing.load(); assert.strictEqual(await failing.save(C.defaults()), false);
  console.log('core/i18n/store: all offline checks OK');
})().catch(e => { console.error(e); process.exitCode = 1; });
