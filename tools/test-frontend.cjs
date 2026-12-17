'use strict';
// End-to-end check of the s7 frontend in headless Chromium, served with the exact Tauri CSP.
// Run: NODE_PATH=<dir containing playwright> node tools/test-frontend.cjs [--shots]
const { chromium } = require('playwright');
const assert = require('assert'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), FRONT = path.join(ROOT, 'app/frontend');
const CSP = JSON.parse(fs.readFileSync(path.join(ROOT, 'app/src-tauri/tauri.conf.json'), 'utf8')).app.security.csp;
const SHOTS = process.argv.includes('--shots') ? path.join(ROOT, 'qa-shots/s7') : null;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp' };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function open(browser, { tauri = false, seed = null, viewport = { width: 320, height: 220 }, lang = 'zh-CN' } = {}) {
  const ctx = await browser.newContext({ viewport, locale: lang, deviceScaleFactor: 2 });
  const problems = [], external = [], ipc = [];
  await ctx.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.host !== 'app.local') { external.push(url.href); return route.abort(); }
    const file = path.join(FRONT, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
    if (!file.startsWith(FRONT) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: 'missing' });
    route.fulfill({ status: 200, body: fs.readFileSync(file), headers: { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'content-security-policy': CSP } });
  });
  if (seed) await ctx.addInitScript(s => localStorage.setItem('windowseat-desktop-state', s), JSON.stringify(seed));
  if (tauri) {
    await ctx.exposeBinding('__ipc', (_, name, args) => { ipc.push([name, args]); });
    await ctx.addInitScript(initial => {
      let disk = initial;
      window.__TAURI__ = { core: { invoke: async (name, args) => {
        await window.__ipc(name, JSON.parse(JSON.stringify(args || {})));
        if (name === 'load_state') return disk ? JSON.parse(disk) : {};
        if (name === 'save_state') { disk = JSON.stringify(args.value); window.__disk = disk; return null; }
        if (name === 'window_control') return null;
        throw new Error('unknown');
      } } };
    }, seed ? JSON.stringify(seed) : null);
  }
  const page = await ctx.newPage();
  page.on('console', m => { if (['error', 'warning'].includes(m.type())) problems.push(m.text()); });
  page.on('pageerror', e => problems.push(String(e)));
  await page.goto('http://app.local/index.html');
  await page.waitForFunction(() => window.__windowseat);
  return { ctx, page, problems, external, ipc };
}
const text = (page, sel) => page.locator(sel).innerText();
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };

(async () => {
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const results = [];
  const ok = msg => { results.push(msg); };

  // 1. Browser preview, fresh state, Chinese.
  let { ctx, page, problems, external } = await open(browser);
  assert.strictEqual(await text(page, '#clock'), '25:00');
  assert.strictEqual(await text(page, '#timer'), '开始');
  assert.match(await text(page, '#meta'), /累计专注 0 分钟/);
  assert.strictEqual(await page.locator('.sill-item').count(), 1, 'mug unlocked from the start');
  assert.strictEqual(await page.locator('#top').isHidden(), true, 'shell-only buttons hidden outside desktop shell');
  await shot(page, '01-standard-start');
  ok('fresh start: 25:00 / 开始 / 1 item / shell buttons hidden in browser');

  await page.click('#timer'); await sleep(1300);
  assert.strictEqual(await text(page, '#timer'), '暂停');
  assert.notStrictEqual(await text(page, '#clock'), '25:00', 'clock moves after start');
  assert.match(await text(page, '#meta'), /专注中/);
  await page.click('#mode');
  await page.waitForSelector('.toast.show'); assert.match(await text(page, '#toast'), /先暂停/);
  ok('start: clock counts down; mode switch while running shows a hint');
  await page.click('#timer'); assert.strictEqual(await text(page, '#timer'), '继续'); assert.match(await text(page, '#meta'), /已暂停/);
  assert.strictEqual(await page.locator('#reset').isVisible(), true);
  await page.click('#reset'); assert.strictEqual(await text(page, '#clock'), '25:00'); assert.strictEqual(await page.locator('#reset').isHidden(), true);
  await page.click('#mode'); assert.strictEqual(await text(page, '#clock'), '00:00'); assert.match(await text(page, '#mode'), /正计时/);
  await page.click('#timer'); await sleep(1800); assert.notStrictEqual(await text(page, '#clock'), '00:00'); await page.click('#timer');
  const carry = await page.evaluate(() => window.__windowseat.state.focus.carry);
  assert.ok(carry >= 2, 'partial seconds carried after pause: ' + carry);
  ok(`pause/resume/reset/stopwatch work; ${carry.toFixed(1)}s carried, not lost`);

  // Todos
  await page.click('[data-tab=todo]'); assert.strictEqual(await page.locator('#drawer').isVisible(), true);
  assert.strictEqual(await page.locator('.todo-dot.placeholder').count(), 3, 'empty rows have no clickable check');
  const inputs = page.locator('.todo-row input');
  await inputs.nth(0).fill('整理实验数据表'); await inputs.nth(0).press('Enter');
  await inputs.nth(1).fill('写完第三章草稿');
  await page.locator('.todo-dot').nth(0).click();
  assert.strictEqual(await page.locator('.todo-row.done').count(), 1);
  assert.match(await text(page, '[data-tab=todo]'), /待办 1\/2/);
  assert.strictEqual(await inputs.nth(0).inputValue(), '整理实验数据表');
  await shot(page, '02-todo');
  await page.keyboard.press('Escape'); assert.strictEqual(await page.locator('#drawer').isHidden(), true);
  ok('todo: type + Enter saves, check strikes through, dock shows 1/2, Esc closes');

  // Sound
  await page.click('[data-tab=sound]');
  assert.match(await text(page, '#drawer-title'), /声音现在是关的/);
  assert.strictEqual(await page.locator('.mix-row').count(), 5);
  await page.locator('.mix-row input').nth(1).fill('60');
  assert.strictEqual(await page.locator('#sound').getAttribute('aria-pressed'), 'true', 'moving a slider turns sound on');
  assert.match(await text(page, '#drawer-title'), /单独静音/);
  await shot(page, '03-sound');
  await page.click('#sound'); assert.strictEqual(await page.locator('#sound').getAttribute('aria-pressed'), 'false');
  assert.match(await text(page, '#drawer-title'), /声音现在是关的/, 'header follows master switch');
  await page.click('#sound'); assert.strictEqual(await page.locator('#sound').getAttribute('aria-pressed'), 'true');
  for (let i = 0; i < 5; i++) { const b = page.locator('.mix-row button').nth(i); if (await b.getAttribute('aria-pressed') === 'false') await b.click(); }
  assert.strictEqual(await page.locator('#sound').getAttribute('aria-pressed'), 'false', 'all tracks muted -> master shows off, never on-but-silent');
  await page.click('#sound');
  assert.strictEqual(await page.locator('#sound').getAttribute('aria-pressed'), 'true');
  assert.strictEqual(await page.evaluate(() => window.__windowseat.state.mix.rain.muted), false, 'master on with nothing audible restores rain');
  ok('sound: slider starts sound, master one-click mute, header text always matches, no on-but-silent state');

  // Sill & scenes
  await page.click('[data-tab=sill]');
  assert.strictEqual(await page.locator('.sill-cell').count(), 9);
  assert.strictEqual(await page.locator('.sill-cell.locked').count(), 8);
  assert.match(await text(page, '#drawer-title'), /只增不减/);
  assert.match(await page.locator('.sill-cell').nth(1).innerText(), /差 15 分钟/);
  await shot(page, '04-sill');
  await page.click('[data-tab=scene]');
  await page.locator('.scene-btn').nth(1).click();
  assert.ok(await page.locator('#win.scene-morning-greenhouse.tone-light').count());
  await shot(page, '05-scene');
  await page.mouse.click(160, 60); // empty area above the drawer? drawer covers it; click the sill zone instead
  if (await page.locator('#drawer').isVisible()) await page.mouse.click(300, 150);
  ok('windowsill grid 1/9 with remaining minutes; scene switch to light tone');

  // Language cycle
  await page.click('#lang'); assert.strictEqual(await text(page, '#timer'), 'Resume'); assert.match(await text(page, '[data-tab=sill]'), /Windowsill 1\/9/);
  await shot(page, '06-english');
  await page.click('#lang'); assert.strictEqual(await text(page, '#timer'), '再開');
  await page.click('#lang'); assert.strictEqual(await text(page, '#timer'), '继续');
  ok('language: 中 -> EN -> 日 -> 中');

  // Mini (browser simulates by CSS)
  await page.setViewportSize({ width: 220, height: 120 });
  await page.click('#mini');
  assert.ok(await page.locator('#win.mini').count()); assert.strictEqual(await page.locator('.dock').isHidden(), true);
  assert.match(await text(page, '#meta'), /^累计 0 分钟$/);
  await page.hover('#win'); await shot(page, '07-mini');
  await page.click('#mini'); await page.setViewportSize({ width: 320, height: 220 });
  assert.strictEqual(await page.locator('.dock').isVisible(), true);
  ok('mini mode toggles and back');

  // Persistence across reload
  await page.waitForTimeout(600);
  await page.reload(); await page.waitForFunction(() => window.__windowseat);
  const st = await page.evaluate(() => window.__windowseat.state);
  assert.strictEqual(st.todos[0].text, '整理实验数据表'); assert.strictEqual(st.todos[0].done, true);
  assert.strictEqual(st.scene, 'morning-greenhouse'); assert.strictEqual(st.timerMode, 'stopwatch');
  assert.ok(st.focus.carry >= 2);
  assert.strictEqual(await page.locator('#sound').getAttribute('aria-pressed'), 'false', 'sound starts off after restart (no autoplay)');
  ok('reload keeps todos, scene, timer mode, carried seconds');
  assert.deepStrictEqual(external, [], 'no external requests'); assert.deepStrictEqual(problems, [], 'no console errors / CSP violations');
  await ctx.close();

  // 2. Unlock: 14 min 59 s banked, one more second unlocks the notebook with a toast; minutes survive interruption.
  ({ ctx, page, problems, external } = await open(browser, { seed: { focus: { minutes: 14, carry: 59.2 } } }));
  await page.click('#timer'); await page.waitForSelector('.toast.show', { timeout: 4000 });
  assert.match(await text(page, '#toast'), /已专注 15 分钟 · 窗台新添「摊开的手账」/);
  assert.strictEqual(await page.locator('.sill-item').count(), 2);
  assert.strictEqual(await page.locator('.sill-item.new').count(), 1);
  await shot(page, '08-unlock');
  await page.click('#reset');
  assert.match(await text(page, '#meta'), /累计专注 15 分钟/, 'reset does not lower the total');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('windowseat-desktop-state')).focus.minutes);
  assert.strictEqual(saved, 15);
  ok('unlock at 15 min: toast + rise animation, saved immediately; reset keeps 15');
  assert.deepStrictEqual(problems, []); await ctx.close();

  // 3. Full collection in all three scenes + mini, English.
  for (const scene of ['rainy-dusk', 'lantern-night']) {
    ({ ctx, page, problems } = await open(browser, { seed: { focus: { minutes: 420 }, scene, lang: 'en' } }));
    assert.strictEqual(await page.locator('.sill-item').count(), 9);
    await shot(page, '09-full-' + scene); assert.deepStrictEqual(problems, []); await ctx.close();
  }

  // 4. Desktop shell (mocked Tauri IPC): load/save via IPC, window buttons call window_control, mini restored.
  let ipc;
  ({ ctx, page, problems, ipc } = await open(browser, { tauri: true, seed: { focus: { minutes: 120 }, window: { mini: true, top: false, opacity: 0.8 } }, viewport: { width: 220, height: 120 } }));
  assert.ok(await page.locator('#win.mini').count(), 'mini restored on start');
  assert.deepStrictEqual(ipc.slice(0, 4).map(c => c[0] + ':' + (c[1].action || '')), ['load_state:', 'window_control:mini', 'window_control:top', 'window_control:opacity']);
  assert.strictEqual(await page.locator('.sill-item').count(), 4, 'mini shows at most 4 items');
  await shot(page, '10-mini-shell');
  await page.hover('#win'); await page.click('#mini');
  await page.setViewportSize({ width: 320, height: 220 });
  assert.strictEqual(await page.locator('#top').isVisible(), true);
  await page.click('#top'); assert.strictEqual(await page.locator('#top').getAttribute('aria-pressed'), 'true');
  // s9 guard: the collapsed opacity slider must not hit-test over #mini nor expand on hover and push it away.
  // Only real WebView2 reproduced the original bug (headless Chromium passes either way); see acceptance.md.
  const miniBox = await page.locator('#mini').boundingBox();
  await page.mouse.move(miniBox.x + miniBox.width / 2, miniBox.y + miniBox.height / 2); await sleep(300);
  assert.deepStrictEqual(await page.locator('#mini').boundingBox(), miniBox, 'mini button stays put under the cursor');
  assert.ok(await page.evaluate(([x, y]) => document.getElementById('mini').contains(document.elementFromPoint(x, y)), [miniBox.x + miniBox.width / 2, miniBox.y + miniBox.height / 2]), 'mini button is what the cursor hits');
  await page.click('#opacity-btn'); await page.locator('#opacity').fill('70');
  await page.mouse.move(150, 100); await page.mouse.down(); await page.mouse.up();
  await page.click('#close'); await sleep(300);
  const actions = ipc.filter(c => c[0] === 'window_control').map(c => c[1].action + '=' + c[1].value);
  for (const a of ['mini=0', 'top=1', 'opacity=0.7', 'drag=0', 'close=0']) assert.ok(actions.includes(a), a + ' in ' + actions);
  const disk = JSON.parse(await page.evaluate(() => window.__disk));
  assert.strictEqual(disk.window.mini, false); assert.strictEqual(disk.window.top, true); assert.strictEqual(disk.window.opacity, 0.7); assert.strictEqual(disk.focus.minutes, 120);
  assert.ok(ipc.findIndex(c => c[0] === 'save_state') < ipc.findIndex(c => c[1].action === 'close'), 'state saved before close');
  ok('desktop shell: state via load_state/save_state, window_control mini/top/opacity/drag/close, saved before close');
  assert.deepStrictEqual(problems, []); await ctx.close();

  // 5. Unreadable save file is never overwritten.
  ({ ctx, page, problems, ipc } = await open(browser, { tauri: true }));
  await ctx.close();
  {
    const c2 = await browser.newContext({ viewport: { width: 320, height: 220 }, locale: 'zh-CN' });
    const calls = [];
    await c2.route('**/*', route => { const u = new URL(route.request().url()); const f = path.join(FRONT, u.pathname); route.fulfill({ status: 200, body: fs.readFileSync(f), headers: { 'content-type': TYPES[path.extname(f)], 'content-security-policy': CSP } }); });
    await c2.exposeBinding('__ipc', (_, n) => calls.push(n));
    await c2.addInitScript(() => { window.__TAURI__ = { core: { invoke: async n => { await window.__ipc(n); if (n === 'load_state') throw 'expected value at line 1'; return null; } } }; });
    const p2 = await c2.newPage(); await p2.goto('http://app.local/index.html'); await p2.waitForFunction(() => window.__windowseat);
    await p2.waitForSelector('.toast.show'); assert.match(await p2.locator('#toast').innerText(), /旧存档读不出来/);
    await p2.click('#timer'); await sleep(500); await p2.click('#timer'); await p2.click('[data-tab=scene]'); await p2.locator('.scene-btn').nth(2).click(); await sleep(600);
    assert.ok(!calls.includes('save_state'), 'no save_state after a failed load');
    await c2.close();
    ok('unreadable save file: user is told, file is never overwritten');
  }

  await browser.close();
  for (const r of results) console.log('OK  ' + r);
  console.log(`frontend e2e: ${results.length} groups passed${SHOTS ? '; screenshots in qa-shots/s7/' : ''}`);
})().catch(e => { console.error(e); process.exit(1); });
