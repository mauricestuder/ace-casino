// Browser test: node test/ui.test.js  (uses pre-installed Playwright/Chromium)
const { chromium } = require('playwright');
const path = require('path');
const SHOTS = process.env.SHOTS || '/tmp/claude-0/s/971241073249/scratchpad/shots';
require('fs').mkdirSync(SHOTS, { recursive: true });
const URL = 'file://' + path.resolve(__dirname, '..', 'index.html');
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL:', m); } else console.log('ok -', m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const errors = [], requests = [];
  page.on('pageerror', e => { errors.push('pageerror: ' + e.message); console.log('STACK', e.stack); });
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await ctx.route('**/*', r => { const u = r.request().url(); if (!u.startsWith('file://')) { requests.push(u); return r.abort(); } return r.continue(); });
  await page.goto(URL);
  await page.evaluate(() => localStorage.clear()); await page.reload();
  const bal = () => page.evaluate(() => Casino.Wallet.s.balance);
  const invariant = async (label) => {
    const r = await page.evaluate(() => { const w = Casino.Wallet; const s = w.s; return { lhs: s.balance + w.inPlayTotal() + s.poker, rhs: 100000 + s.stats.returned - s.stats.wagered + s.stats.bonusTotal }; });
    ok(r.lhs === r.rhs, 'money invariant after ' + label + ' (' + r.lhs + ' vs ' + r.rhs + ')');
    const badge = await page.evaluate(() => { const s = Casino.Wallet.s, net = s.stats.returned - s.stats.wagered, f = Casino.fmt;
      return { shown: document.querySelector('#upDown').textContent, want: net > 0 ? '▲ ' + f(net) + ' up' : net < 0 ? '▼ ' + f(-net) + ' down' : '● even' }; });
    ok(badge.shown === badge.want, 'up/down badge after ' + label + ': "' + badge.shown + '"');
  };
  const act = async (name) => { const b = page.locator('main [data-act="' + name + '"]').first(); if (await b.count() && await b.isEnabled()) { await b.click(); return true; } return false; };
  const has = async (name) => { const b = page.locator('main [data-act="' + name + '"]'); return (await b.count()) > 0 && await b.first().isEnabled(); };
  const chip = (v) => page.click('main [data-chip="' + v + '"]');
  const mid = async (sel) => { const r = await page.locator(sel).first().boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const mouseDrag = async (a, z) => {
    await page.mouse.move(a[0], a[1]); await page.mouse.down();
    for (let i = 1; i <= 8; i++) await page.mouse.move(a[0] + (z[0] - a[0]) * i / 8, a[1] + (z[1] - a[1]) * i / 8);
    await page.mouse.up(); await sleep(150);
  };
  const dragChip = async (v, sel) => mouseDrag(await mid('main [data-chip="' + v + '"]'), await mid(sel));
  const dragOff = async (sel) => { const a = await mid(sel); await mouseDrag(a, [a[0] + 260, a[1] - 140]); };
  const lobby = async () => { await page.click('#homeBtn'); await page.waitForSelector('.game-tile'); };
  // random losses can leave the test player short: add play money while keeping the books balanced (counted as winnings)
  const topUp = async (min) => page.evaluate(m => { const W = Casino.Wallet; if (W.s.balance < m) { const add = m - W.s.balance; W.s.balance += add; W.s.stats.returned += add; W.changed(); } }, min);
  const SHELVED = ['keno', 'wheel']; // not in the lobby any more, but the code is kept and still tested
  const open = async (id) => { if (SHELVED.includes(id)) await page.evaluate(g => Casino.App.show(g), id); else await page.click('.game-tile[data-game="' + id + '"]'); await sleep(200); };

  ok(await page.locator('.game-tile').count() === 8, 'lobby shows 8 games');
  ok(await page.locator('.game-tile[data-game="keno"], .game-tile[data-game="wheel"]').count() === 0, 'Keno and Money Wheel are not in the lobby');
  ok(await page.textContent('#bal') === '$1,000', 'starts with $1,000');
  ok(/even/.test(await page.textContent('#upDown')), 'up/down badge starts at even');
  await page.screenshot({ path: SHOTS + '/lobby.png' });
  // dark mode switch: toggles, is remembered after reload, switches back
  const theme = () => page.evaluate(() => document.documentElement.dataset.theme);
  { const t0 = await theme(); await page.click('#themeBtn'); const t1 = await theme();
    ok(t0 !== t1 && ['light', 'dark'].includes(t1), 'theme button switches ' + t0 + ' → ' + t1);
    await page.reload(); await sleep(300); ok(await theme() === t1, 'theme choice is remembered after reload');
    ok(/Light|Dark/.test(await page.textContent('#themeBtn')), 'theme button label: ' + await page.textContent('#themeBtn'));
    await page.click('#themeBtn'); ok(await theme() === t0, 'theme switches back'); }

  // rules open for every game
  for (const id of ['blackjack', 'roulette', 'poker', 'videopoker', 'baccarat', 'slots', 'bus', 'keno', 'wheel', 'scratch']) {
    await open(id); await act('rules'); await page.waitForSelector('#modal-bg.show');
    const txt = await page.textContent('.modal'); ok(txt.length > 400, 'rules shown for ' + id);
    await page.click('.modal .buttons .btn'); await lobby();
  }

  /* ---- Blackjack ---- */
  await open('blackjack');
  for (let i = 0; i < 25; i++) {
    if (await has('newbet')) await act('newbet');
    { const v = i % 2 ? 5 : 25, b0 = await bal();
      if (i % 2) await chip(v); else await dragChip(v, 'main .bet-circle');
      if (i < 4) ok(b0 - await bal() === v * 100, 'blackjack ' + (i % 2 ? 'tap' : 'drag') + ' bets exactly $' + v);
      if (i === 2) { // drag the stack off the circle, then put it back
        await dragOff('main .bet-circle'); ok(await bal() === b0, 'blackjack drag-off returns the bet');
        await dragChip(v, 'main .bet-circle'); }
      if (i === 4) { await dragChip(100, 'main .bj-arc'); ok(b0 - await bal() === v * 100, 'chip dropped off the circle places nothing'); }
    }
    await act('deal');
    let guard = 0;
    while (guard++ < 40) {
      await sleep(250);
      if (await has('insNo')) { await act(Math.random() < 0.5 ? 'insYes' : 'insNo'); continue; }
      if (await has('hit')) {
        const r = Math.random(); let done = false;
        if (r < 0.15) done = await act('split'); else if (r < 0.3) done = await act('double'); else if (r < 0.36) done = await act('surrender');
        if (!done) await act(r < 0.6 ? 'hit' : 'stand');
        continue;
      }
      if (await has('newbet')) break;
    }
    if (i === 3) await page.screenshot({ path: SHOTS + '/blackjack.png' });
  }
  await invariant('25 blackjack hands');

  /* ---- Blackjack: keyboard ---- */
  if (await has('newbet')) await act('newbet');
  await page.mouse.click(5, 300);
  { const b0 = await bal();
    await page.keyboard.press('2'); ok(b0 - await bal() === 500, 'blackjack key 2 adds a $5 chip');
    await page.keyboard.press('Backspace'); ok(await bal() === b0, 'blackjack Backspace clears the bet');
    await page.keyboard.press('3'); await page.keyboard.press('1'); ok(b0 - await bal() === 2600, 'blackjack keys 3 + 1 bet $26');
    ok(await page.locator('.kbd-hint').count() === 1, 'blackjack shows the keyboard hint');
    // a pop-up blocks game keys
    await act('rules'); await page.waitForSelector('#modal-bg.show'); await page.keyboard.press('3'); ok(b0 - await bal() === 2600, 'keys do nothing while a pop-up is open');
    await page.keyboard.press('Escape'); await sleep(150);
    await page.keyboard.press('Space'); await sleep(1500);
    let played = 0, guard = 0;
    while (guard++ < 30) {
      if (await has('insNo')) { await page.keyboard.press('n'); await sleep(400); continue; }
      if (await has('hit')) { await page.keyboard.press(guard === 1 ? 'h' : 's'); played++; await sleep(500); continue; }
      if (await has('newbet')) break;
      await sleep(250);
    }
    ok(await has('newbet'), 'blackjack hand played with the keyboard (' + played + ' key actions)');
    await invariant('blackjack keyboard hand');
    const b1 = await bal(); await page.keyboard.press('Space'); await sleep(300);
    ok(b1 - await bal() === 2600 || await has('newbet'), 'Space after a hand rebets $26 and deals');
    guard = 0; while (guard++ < 30 && !(await has('newbet'))) { if (await has('insNo')) await page.keyboard.press('n'); else if (await has('hit')) await page.keyboard.press('s'); await sleep(400); }
    await invariant('blackjack keyboard rebet'); }

  /* ---- Blackjack: deck choice + card counting (checked against the cards on screen) ---- */
  if (await has('newbet')) await act('newbet');
  await page.click('main [data-act="decks"][data-d="1"]'); await sleep(200);
  ok(/1 deck\b/.test(await page.textContent('main .limits')), 'blackjack header says 1 deck');
  ok(/Cards left in shoe: 52 of 52/.test(await page.textContent('main .table')), 'single-deck shoe has 52 cards');
  await act('showCount'); await sleep(100);
  const screenCount = () => page.evaluate(() => {
    let c = 0; document.querySelectorAll('main .bj-zone .card:not(.back) .tl, main .bj-hands .card:not(.back) .tl').forEach(el => {
      const r = el.firstChild.textContent.trim(); c += ['2', '3', '4', '5', '6'].includes(r) ? 1 : ['10', 'J', 'Q', 'K', 'A'].includes(r) ? -1 : 0; });
    return { c, n: document.querySelectorAll('main .bj-zone .card, main .bj-hands .card').length };
  });
  const shownRC = async () => +(await page.textContent('main .bj-countshow b')).replace('+', '').replace('−', '-');
  const cardsLeft = async () => +(await page.textContent('main .table')).match(/Cards left in shoe: (\d+)/)[1];
  let acc = 0, countOk = 0, liveOk = 0, liveBad = 0;
  for (let h = 0; h < 14; h++) {
    if (await has('newbet')) await act('newbet');
    await chip(5); await act('deal');
    let guard = 0;
    while (guard++ < 40) {
      await sleep(250);
      if (await has('insNo')) { await act('insNo'); continue; }
      if (await has('hit')) {
        const sc = await screenCount(), left = await cardsLeft();
        const base = (left + sc.n === 52) ? 0 : acc; // sc.n includes the face-down hole card; a fresh shoe starts at 0
        if (await shownRC() === base + sc.c) liveOk++; else { liveBad++; console.log('live count mismatch', await shownRC(), base, sc); }
        await act(Math.random() < 0.4 ? 'hit' : 'stand'); continue;
      }
      if (await has('newbet')) break;
    }
    const sc = await screenCount(), left = await cardsLeft();
    if (left + sc.n === 52) acc = 0; // this hand came from a freshly shuffled deck
    acc += sc.c;
    if (await shownRC() === acc) countOk++; else console.log('count mismatch', await shownRC(), acc);
  }
  ok(countOk === 14, 'running count matches the cards seen on screen after every hand (' + countOk + '/14)');
  ok(liveOk > 0 && liveBad === 0, 'running count is right while the hole card is still hidden (' + liveOk + ' ok, ' + liveBad + ' wrong)');
  await act('quiz'); await page.fill('.count-in', String(acc)); await page.click('.modal .buttons .btn');
  ok(/Correct/.test(await page.textContent('.count-ans')), 'Check my count: right answer is accepted');
  await page.fill('.count-in', String(acc + 1)); await page.click('.modal .buttons .btn');
  ok(/Not quite/.test(await page.textContent('.count-ans')), 'Check my count: wrong answer is corrected');
  await page.click('.modal .buttons .btn.dark'); await sleep(150);
  await act('countHelp'); await page.waitForSelector('#modal-bg.show');
  ok(/True count = running count/.test(await page.textContent('.modal')), 'counting tutorial opens');
  await page.click('.modal .buttons .btn'); await sleep(150);
  if (await has('newbet')) await act('newbet');
  await page.click('main [data-act="decks"][data-d="8"]'); await sleep(200);
  ok(/Cards left in shoe: 416 of 416/.test(await page.textContent('main .table')) && await shownRC() === 0, '8-deck shoe: 416 cards, count back to 0');
  await page.reload(); await sleep(400); await open('blackjack');
  ok(/8 decks/.test(await page.textContent('main .limits')) && await page.locator('main .bj-countshow').count() === 1, 'deck choice and Show count are remembered after reload');
  await page.click('main [data-act="decks"][data-d="6"]'); await act('showCount');
  await invariant('counting practice');
  await lobby();

  /* ---- Roulette: board geometry ---- */
  await open('roulette');
  const geo = await page.evaluate(() => {
    const all = Engine.rouAllBets(); const ids = new Set(all.map(b => b.id));
    const els = Array.from(document.querySelectorAll('.rou-board [data-bet]'));
    const found = new Set(); const bad = [];
    const cellRect = n => document.querySelector('.rou-board [data-num="' + n + '"]').getBoundingClientRect();
    for (const el of els) {
      const id = el.dataset.bet; if (!ids.has(id)) { bad.push('unknown ' + id); continue; } found.add(id);
      if (!el.classList.contains('hs')) continue;
      const r = el.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const nums = id.split('-').map(Number);
      const dist = (rc) => Math.hypot(Math.max(rc.left - cx, 0, cx - rc.right), Math.max(rc.top - cy, 0, cy - rc.bottom));
      // streets / six lines sit on the outer edge of the layout, touching only their bottom-row numbers (like a real table)
      const edgeBet = !nums.includes(0) && (nums.length === 3 || nums.length === 6);
      for (let n = 0; n <= 36; n++) {
        const d = dist(cellRect(n)); const covered = nums.includes(n);
        const firstFour = id === '0-1-2-3'; // placed on the outer corner where 0 meets 1, as on a real table
        const mustTouch = covered && (firstFour ? (n === 0 || n === 1) : (!edgeBet || n % 3 === 1));
        if (mustTouch && d > 1.5) bad.push(id + ' far from ' + n);
        if (!covered && d < 1.5) bad.push(id + ' touches ' + n);
      }
    }
    return { total: all.length, found: found.size, bad };
  });
  ok(geo.bad.length === 0, 'every roulette hotspot sits exactly on the numbers it pays (' + geo.bad.slice(0, 5).join('; ') + ')');
  ok(geo.found === geo.total, 'all ' + geo.total + ' roulette bets can be placed on the board (found ' + geo.found + ')');
  // place bets and spin
  for (let s = 0; s < 3; s++) {
    await chip(5);
    await page.click('.rou-board [data-bet="17"]');
    await page.click('.rou-board [data-bet="' + (s === 0 ? '17-20' : '13-14-16-17') + '"]');
    await chip(25);
    await page.locator('.rou-board .rc.out', { hasText: 'RED' }).click();
    const before = await bal();
    await act('spin');
    await page.waitForFunction(() => !document.querySelector('[data-act="spin"]').disabled || document.querySelector('[data-act="rebet"]') && !document.querySelector('[data-act="rebet"]').disabled, null, { timeout: 15000 });
    await sleep(300);
    if (s === 0) await page.screenshot({ path: SHOTS + '/roulette.png' });
    const res = await page.textContent('.rou-result');
    ok(/\d+ (RED|BLACK|GREEN)/.test(res), 'roulette shows result: ' + res.slice(0, 50));
    const drawn = await page.evaluate(() => document.querySelector('.rou-wheel canvas').dataset.ball);
    ok(res.trim().startsWith(drawn + ' '), 'roulette ball is drawn in the winning pocket (' + drawn + ' / ' + res.slice(0, 12) + ')');
    await invariant('roulette spin ' + (s + 1));
  }
  // undo / clear refund
  const b0 = await bal(); await chip(100); await page.click('.rou-board [data-bet="0"]'); await act('undo');
  ok(await bal() === b0, 'roulette undo refunds');
  // drag & drop on the roulette layout
  await page.evaluate(() => window.scrollTo(0, 0));
  await dragChip(25, '.rou-board [data-num="17"]'); ok(b0 - await bal() === 2500, 'roulette drag onto 17 bets $25');
  await dragChip(5, '.rou-board [data-num="17"]'); ok(b0 - await bal() === 3000, 'roulette second drag adds $5 to the same spot');
  ok(/30/.test(await page.textContent('.rou-board [data-num="17"]')), 'roulette spot shows the $30 stack');
  await dragOff('.rou-board [data-num="17"]'); ok(await bal() === b0, 'roulette drag-off returns the whole spot');
  await invariant('roulette drag tests');
  await lobby();

  /* ---- Baccarat ---- */
  await open('baccarat');
  for (let i = 0; i < 8; i++) {
    await chip(25); await page.click('main [data-type="' + ['player', 'banker', 'tie', 'banker'][i % 4] + '"]');
    if (i % 3 === 0) { await chip(5); await page.click('main [data-type="ppair"]'); }
    await act('deal');
    await page.waitForFunction(() => document.querySelector('.msg').textContent.length > 3, null, { timeout: 10000 });
    const t = await page.evaluate(() => Array.from(document.querySelectorAll('.bac-total')).map(e => e.textContent));
    ok(t.every(x => /^\d$/.test(x)), 'baccarat totals shown ' + t.join('-'));
  }
  await page.screenshot({ path: SHOTS + '/baccarat.png' });
  { const b1 = await bal();
    await dragChip(25, 'main .bac-spot.banker'); await dragChip(5, 'main .bac-spot.tie');
    ok(b1 - await bal() === 3000, 'baccarat drag bets on banker and tie');
    await dragOff('main .bac-spot.tie'); ok(b1 - await bal() === 2500, 'baccarat drag-off returns only the tie bet');
    await act('clear'); ok(await bal() === b1, 'baccarat clear returns the rest'); }
  await invariant('8 baccarat hands');
  await lobby();

  /* ---- Video poker ---- */
  await open('videopoker');
  for (let i = 0; i < 12; i++) {
    await act(i % 2 ? 'betmax' : 'deal'); await sleep(500);
    for (let k = 0; k < 5; k++) if (Math.random() < 0.4) await page.click('main .vp-card[data-i="' + k + '"]');
    await act('draw'); await sleep(200);
    const st = await page.textContent('.vp-status'); ok(/GAME OVER|WIN \$/.test(st), 'video poker result: ' + st);
  }
  await page.screenshot({ path: SHOTS + '/videopoker.png' });
  await invariant('12 video poker hands');
  await lobby();

  /* ---- Slots ---- */
  await open('slots');
  await act('more');
  for (let i = 0; i < 10; i++) { await act('spin'); await page.waitForFunction(() => !document.querySelector('[data-act="spin"]').disabled, null, { timeout: 10000 }); }
  await page.screenshot({ path: SHOTS + '/slots.png' });
  await invariant('10 slot spins');
  // check the displayed grid matches what was evaluated
  const gridOk = await page.evaluate(() => document.querySelectorAll('.reel .strip .sym').length === 15);
  ok(gridOk, 'slot reels show exactly 3 symbols each after stopping');
  // keyboard
  { const lcd = () => page.textContent('.slot-info .lcd');
    await page.mouse.click(5, 300); // nothing focused
    const l0 = await lcd(); await page.keyboard.press('ArrowUp'); const l1 = await lcd(); await page.keyboard.press('ArrowDown');
    ok(l0 !== l1 && await lcd() === l0, 'slots: ↑ / ↓ change the bet (' + l0.replace(/\s+/g, ' ') + ' → ' + l1.replace(/\s+/g, ' ') + ')');
    const b0 = await bal(); await page.keyboard.press('Space'); await sleep(150);
    ok(await page.locator('[data-act="spin"][disabled]').count() === 1, 'slots: Space spins');
    await page.keyboard.press('Space'); await sleep(100); // pressing again while spinning does nothing
    await page.waitForFunction(() => !document.querySelector('[data-act="spin"]').disabled, null, { timeout: 10000 });
    const st = await page.evaluate(() => Casino.Wallet.s.stats.rounds);
    await page.keyboard.press('Enter'); await page.waitForFunction(() => !document.querySelector('[data-act="spin"]').disabled, null, { timeout: 10000 });
    ok(await page.evaluate(() => Casino.Wallet.s.stats.rounds) === st + 1, 'slots: Enter spins once');
    await invariant('slots keyboard'); }
  await lobby();

  /* ---- Ride the bus ---- */
  await open('bus');
  for (let i = 0; i < 10; i++) {
    if (await has('again')) await act('again'); else { const b0 = await bal(); await chip(5); if (i < 2) ok(b0 - await bal() === 500, 'bus tap bets $5'); await act('start'); }
    let guard = 0;
    while (guard++ < 6 && await page.locator('main [data-act="guess"]').count()) {
      if (guard > 2 && Math.random() < 0.4 && await has('cash')) { await act('cash'); break; }
      const btns = page.locator('main [data-act="guess"]:not([disabled])'); const n = await btns.count();
      await btns.nth(Math.floor(Math.random() * n)).click(); await sleep(450);
    }
    if (i === 1) await page.screenshot({ path: SHOTS + '/bus.png' });
  }
  await invariant('10 bus rides');
  await lobby();

  /* ---- Poker ---- */
  await open('poker');
  await page.screenshot({ path: SHOTS + '/poker-sit.png' });
  await act('sit'); let pokerLog = '';
  ok(await page.evaluate(() => Casino.Wallet.s.poker) === 50000, 'poker buy-in $500 moved to table');
  for (let h = 0; h < 6; h++) {
    if (!(await has('next'))) break;
    await act('next');
    let guard = 0;
    while (guard++ < 400) {
      await sleep(200);
      if (await has('check') || await has('call')) {
        const r = Math.random();
        if (r < 0.15 && await has('raise')) { await act(Math.random() < 0.5 ? 'phalf' : 'pmin'); await act('raise'); }
        else if (r < 0.25 && await has('call')) await act('fold');
        else if (!(await act('check'))) await act('call');
        continue;
      }
      if (await has('next') || await has('sit')) break;
    }
    if (h === 1) await page.screenshot({ path: SHOTS + '/poker.png' });
    if (await page.locator('.pk-log').count()) pokerLog += '\n' + await page.innerText('.pk-log') + '\n';
    await invariant('poker hand ' + (h + 1));
  }
  ok(/➜ .* wins? /.test(pokerLog), 'poker log shows winners');
  ok(!/\n(You|\w+) *\n/.test(pokerLog) && !/You (checks|calls|folds|shows)/.test(pokerLog), 'poker log has no blank actions or bad grammar');
  await page.screenshot({ path: SHOTS + '/poker-end.png' });
  await lobby(); // leaving cashes out
  ok(await page.evaluate(() => Casino.Wallet.s.poker) === 0, 'leaving poker returns chips to balance');
  await invariant('after leaving poker');

  /* ---- Keno ---- */
  await topUp(30000); await open('keno');
  for (const n of [7, 18, 33, 54, 80]) await page.click('main [data-n="' + n + '"]');
  ok(await page.locator('main .k-cell.pick').count() === 5, 'keno: 5 numbers picked');
  await page.click('main [data-n="18"]'); ok(await page.locator('main .k-cell.pick').count() === 4, 'keno: click again un-picks');
  await page.click('main [data-n="18"]');
  await act('more'); // $2
  for (let g = 0; g < 6; g++) {
    const b0 = await bal();
    await act('play');
    ok(b0 - await bal() === 200, 'keno game ' + (g + 1) + ': $2 taken');
    await page.waitForFunction(() => { const b = document.querySelector('main [data-act="play"]'); return b && !b.disabled; }, null, { timeout: 15000 });
    const r = await page.evaluate(() => {
      const picks = [...document.querySelectorAll('main .k-cell.pick')].map(e => +e.dataset.n);
      const hits = document.querySelectorAll('main .k-cell.hit').length;
      const drawn = document.querySelectorAll('main .k-cell.drawn, main .k-cell.hit').length;
      return { picks: picks.length, hits, drawn, mult: Engine.kenoMultiplier(picks.length, hits), balls: document.querySelectorAll('main .k-ball').length };
    });
    ok(r.drawn === 20 && r.balls === 20, 'keno game ' + (g + 1) + ': 20 balls drawn');
    ok(await bal() - b0 === Math.round(200 * r.mult) - 200, 'keno game ' + (g + 1) + ': caught ' + r.hits + '/5, paid ' + (200 * r.mult) + ' cents');
  }
  await act('clearpicks'); await act('quick');
  ok(await page.locator('main .k-cell.pick').count() === 10, 'keno: quick pick with nothing picked picks 10');
  await page.click('main .k-cell:not(.pick)'); ok(await page.locator('main .k-cell.pick').count() === 10, 'keno: an 11th pick is refused');
  await page.screenshot({ path: SHOTS + '/keno.png' });
  await invariant('6 keno games'); await lobby();

  /* ---- Money wheel ---- */
  await topUp(30000); await open('wheel');
  { const b0 = await bal();
    await dragChip(5, 'main .mw-spot[data-type="1"]'); ok(b0 - await bal() === 500, 'wheel: drag $5 onto $1');
    await chip(25); ok(b0 - await bal() === 500, 'wheel: tapping a chip only selects it (7 spots)');
    await page.click('main .mw-spot[data-type="joker"]'); ok(b0 - await bal() === 3000, 'wheel: click Joker bets $25');
    await dragOff('main .mw-spot[data-type="joker"] .chip.mini'); ok(b0 - await bal() === 500, 'wheel: drag-off returns the Joker bet');
    await page.click('main .mw-spot[data-type="joker"]');
    await page.click('main .mw-spot[data-type="10"]');
    ok(b0 - await bal() === 5500, 'wheel: $55 on 3 spots'); }
  for (let sp = 0; sp < 5; sp++) {
    const b0 = await bal();
    if (sp === 0) await act('spin'); else await act('rebet');
    const staked = await page.evaluate(() => Casino.Wallet.s.inPlay.mw);
    ok(staked === 5500, 'wheel spin ' + (sp + 1) + ': $55 in play');
    await page.waitForSelector('main .mw-spot.won', { timeout: 12000 });
    const r = await page.evaluate(() => {
      const type = document.querySelector('main .mw-spot.won').dataset.type;
      const m = /rotate\(([-\d.e]+)deg\)/.exec(document.querySelector('main .mw-wheel').style.transform);
      const a = ((+m[1] % 360) + 360) % 360, seg = 360 / 54;
      const idx = Math.round(((360 - a) % 360) / seg) % 54; // segment under the pointer at the top
      const off = Math.abs(((360 - a) % 360) - idx * seg);
      return { type, under: Engine.MW_SEGMENTS[idx], off: Math.min(off, 360 - off) / seg };
    });
    ok(r.type === r.under, 'wheel spin ' + (sp + 1) + ': the segment under the pointer (' + r.under + ') is the winner (' + r.type + ')');
    ok(r.off < 0.4, 'wheel spin ' + (sp + 1) + ': pointer is clearly inside the segment');
    const bets = { '1': 500, joker: 2500, '10': 2500 };
    const exp = bets[r.type] ? bets[r.type] * (Number({ '1': 1, '2': 2, '5': 5, '10': 10, '20': 20, joker: 40, logo: 40 }[r.type]) + 1) : 0;
    ok(await bal() - b0 === exp - (sp === 0 ? 0 : 5500), 'wheel spin ' + (sp + 1) + ': paid correctly for ' + r.type);
  }
  await page.screenshot({ path: SHOTS + '/wheel.png' });
  await invariant('5 wheel spins');
  // reload while the wheel is spinning: the decided result is paid, not refunded
  await topUp(20000);
  { const b0 = await bal(); await act('rebet'); await sleep(500);
    const pend = await page.evaluate(() => Casino.Wallet.s.pending.mw);
    ok(typeof pend === 'number', 'wheel: result is decided before the animation');
    await page.reload(); await sleep(300);
    ok(await bal() === b0 - 5500 + pend, 'wheel: reload during the spin pays the decided result');
    await invariant('reload during wheel spin'); }

  /* ---- Scratch cards ---- */
  await topUp(30000); await open('scratch');
  ok(await page.locator('main .sc-card').count() === 6, 'scratch: 6 different tickets for sale');
  await page.screenshot({ path: SHOTS + '/scratch-shop.png' });
  const scratchAll = async () => {
    const boxes = await page.locator('main .sc-spot').evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }));
    for (const [x, y, w, h] of boxes) {
      const vy = y + h / 2; if (vy < 0 || vy > 900) continue;
      await page.mouse.move(x + 4, y + h * 0.25); await page.mouse.down();
      for (let k = 0; k < 3; k++) { const yy = y + h * (0.2 + k * 0.3); await page.mouse.move(x + 4, yy, { steps: 2 }); await page.mouse.move(x + w - 4, yy, { steps: 6 }); }
      await page.mouse.up();
    }
  };
  for (const id of ['clover', 'sevens', 'treasure', 'bj21', 'numbers', 'gold']) {
    const b0 = await bal();
    await page.click('main .sc-card [data-id="' + id + '"], main .sc-bar [data-id="' + id + '"]').catch(async () => { await act('shop'); await page.click('main .sc-card [data-id="' + id + '"]'); });
    const price = await page.evaluate(i => Engine.SCRATCH.find(d => d.id === i).price, id);
    ok(b0 - await bal() === price, 'scratch ' + id + ': paid ' + price + ' cents');
    const prize = await page.evaluate(() => Casino.Wallet.s.pending.scratch);
    await page.waitForSelector('main canvas.sc-cover');
    if (id === 'clover' || id === 'treasure') {
      await page.evaluate(() => window.scrollTo(0, 0));
      await scratchAll(); await sleep(200);
      const open = await page.locator('main .sc-spot.open').count(), all = await page.locator('main .sc-spot').count();
      ok(open === all, 'scratch ' + id + ': scratching with the mouse opens every spot (' + open + '/' + all + ')');
      if (id === 'clover') await page.screenshot({ path: SHOTS + '/scratch-clover.png' });
    } else {
      await page.mouse.move(300, 300); // partial scratch on part of the ticket, then reveal the rest
      await act('revealall');
    }
    await page.waitForSelector('main .sc-bar [data-act="shop"]', { timeout: 3000 });
    ok(await bal() === b0 - price + prize, 'scratch ' + id + ': prize ' + prize + ' paid when the ticket is finished');
    const shown = await page.evaluate(i => { const w = document.querySelectorAll('main .sc-spot.winner').length; return w; }, id);
    ok((prize > 0) === (shown > 0), 'scratch ' + id + ': winning spots highlighted only on a winner');
    if (id === 'gold') await page.screenshot({ path: SHOTS + '/scratch-gold.png' });
    await act('shop');
  }
  await invariant('6 scratch tickets');
  // an unfinished ticket waits when you leave, and is paid out if the page is closed
  { const b0 = await bal();
    await page.click('main .sc-card [data-id="sevens"]');
    await lobby(); await open('scratch');
    ok(await page.locator('main canvas.sc-cover').count() === 1, 'scratch: unfinished ticket is still there when you come back');
    const prize = await page.evaluate(() => Casino.Wallet.s.pending.scratch);
    await page.reload(); await sleep(300);
    ok(await bal() === b0 - 200 + prize, 'scratch: closing the page pays out the unfinished ticket');
    await invariant('reload with unfinished scratch ticket'); }

  /* ---- free bonus instead of a reset ---- */
  await lobby();
  ok(await page.locator('#resetBtn').count() === 0, 'there is no reset button any more');
  ok(/Collect \$2,500/.test(await page.textContent('#bonusBtn')), 'first bonus is ready: ' + await page.textContent('#bonusBtn'));
  { const b0 = await bal(); await page.click('#bonusBtn'); await sleep(150);
    ok(await bal() === b0 + 250000, 'collecting the bonus adds $2,500');
    const t = (await page.textContent('#bonusBtn')).trim();
    ok(/^🎁 (4:00:00|3:59:\d\d)$/.test(t), 'button counts down from 4 hours: ' + t);
    await page.click('#bonusBtn'); await sleep(150);
    ok(await bal() === b0 + 250000, 'cannot collect again before 4 hours');
    await invariant('collecting the bonus');
    await page.evaluate(() => { const w = Casino.Wallet; w.s.bonusAt = Date.now() + 100 * 3600e3; w.save(); });
    ok(await page.evaluate(() => Casino.Wallet.bonusLeft()) <= 4 * 3600e3, 'turning the clock back never makes you wait more than 4 hours');
    await page.reload(); await sleep(300);
    ok(/^🎁 [34]:\d\d:\d\d$/.test((await page.textContent('#bonusBtn')).trim()), 'countdown survives a reload');
    await page.evaluate(() => { const w = Casino.Wallet; w.s.bonusAt = Date.now() - 1; w.save(); }); await sleep(1200);
    ok(/Collect/.test(await page.textContent('#bonusBtn')), 'bonus is ready again after 4 hours');
    const b1 = await bal(); await page.click('#bonusBtn'); await sleep(150);
    ok(await bal() === b1 + 250000, 'second bonus collected');
    ok(/2 \(\$5,000\)/.test(await (async () => { await page.click('#statsBtn'); const t = await page.textContent('.modal'); await page.keyboard.press('Escape'); return t; })()), 'stats list the bonuses collected');
    await invariant('second bonus'); }

  /* ---- reload refund ---- */
  await open('roulette'); const before = await bal();
  await chip(100); await page.click('.rou-board [data-bet="5"]');
  ok(await bal() === before - 10000, 'chip taken from balance');
  await page.reload(); await sleep(300);
  ok(await bal() === before, 'unfinished bet refunded after reload');

  /* ---- out of money: wait for the bonus ---- */
  await page.evaluate(() => { const w = Casino.Wallet; w.s.bonusAt = Date.now() + 2 * 3600e3; w.s.stats.wagered += w.s.balance - 50; w.s.balance = 50; w.changed(); });
  await page.waitForSelector('#modal-bg.show', { timeout: 4000 });
  { const t = await page.textContent('.modal');
    ok(/out of money/i.test(t) && /ready in/.test(t) && !/reset/i.test(t), 'broke message says when the next bonus is ready (no reset)'); }
  await page.screenshot({ path: SHOTS + '/broke-wait.png' });
  await page.keyboard.press('Escape'); await sleep(200);
  ok(await page.locator('#modal-bg.show').count() === 0, 'the waiting message can be closed');
  await sleep(1700);
  ok(await page.locator('#modal-bg.show').count() === 0, 'it does not keep popping up');
  ok(await bal() === 50, 'no free money while waiting');
  await page.evaluate(() => { const w = Casino.Wallet; w.s.bonusAt = Date.now() - 1; w.save(); });
  await page.waitForSelector('#modal-bg.show', { timeout: 4000 });
  ok(/Collect \$2,500/.test(await page.textContent('.modal')), 'when the bonus is ready, the broke message offers it');
  await page.keyboard.press('Escape'); await sleep(200);
  ok(await page.locator('#modal-bg.show').count() === 1, 'that message cannot be dismissed');
  await page.screenshot({ path: SHOTS + '/broke.png' });
  await page.click('.modal .buttons .btn');
  ok(await page.textContent('#bal') === '$2,500.50', 'collecting gives $2,500 (' + await page.textContent('#bal') + ')');
  await invariant('broke bonus');

  /* ---- mobile layout ---- */
  const m = await browser.newPage({ viewport: { width: 390, height: 844 } });
  m.on('pageerror', e => errors.push('mobile pageerror: ' + e.message));
  await m.goto(URL); await m.click('.game-tile[data-game="blackjack"]'); await m.screenshot({ path: SHOTS + '/mobile-bj.png' });
  await m.click('#homeBtn'); await m.click('.game-tile[data-game="slots"]'); await m.screenshot({ path: SHOTS + '/mobile-slots.png' });
  for (const g of ['keno', 'wheel']) { await m.click('#homeBtn'); await m.evaluate(id => Casino.App.show(id), g); await sleep(300); await m.screenshot({ path: SHOTS + '/mobile-' + g + '.png', fullPage: true }); }
  await m.click('#homeBtn'); await m.click('.game-tile[data-game="scratch"]'); await m.click('main .sc-card [data-id="numbers"]'); await sleep(300);
  { const bx = await m.locator('main .sc-spot').nth(5).boundingBox(); // touch-style scratch on a phone
    await m.mouse.move(bx.x + 3, bx.y + 5); await m.mouse.down();
    for (let k = 0; k < 3; k++) { await m.mouse.move(bx.x + 3, bx.y + bx.height * (0.2 + k * 0.3)); await m.mouse.move(bx.x + bx.width - 3, bx.y + bx.height * (0.2 + k * 0.3), { steps: 5 }); }
    await m.mouse.up(); await sleep(100);
    ok(await m.locator('main .sc-spot.open').count() === 1, 'mobile: scratching one spot opens just that spot'); }
  await m.screenshot({ path: SHOTS + '/mobile-scratch.png', fullPage: true });

  ok(errors.length === 0, 'no JavaScript errors (' + errors.slice(0, 5).join(' | ') + ')');
  ok(requests.length === 0, 'no network requests — fully offline (' + requests.slice(0, 3).join(', ') + ')');
  await browser.close();
  console.log(fails ? '\n' + fails + ' FAILED' : '\nALL UI TESTS PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
