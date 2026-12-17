// NOVA tests: node test/nova.test.js   (maths in Node + the page in Chromium)
const N = require('../src/nova-engine.js');
const { chromium } = require('playwright');
const path = require('path');
const SHOTS = process.env.SHOTS || '/tmp/claude-0/s/971241073249/scratchpad/shots';
require('fs').mkdirSync(SHOTS, { recursive: true });
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL:', m); } else console.log('ok -', m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- maths ---------- */
function binomP(n) { const p = []; let c = 1; for (let k = 0; k <= n; k++) { p.push(c / 2 ** n); c = c * (n - k) / (k + 1); } return p; }
for (const risk of ['low', 'medium', 'high']) for (let n = 8; n <= 16; n++) {
  const t = N.PLINKO[risk][n], p = binomP(n);
  const rtp = t.reduce((a, m, k) => a + m * p[k], 0);
  const sym = t.every((m, k) => m === t[n - k]);
  ok(t.length === n + 1 && sym && rtp >= 0.985 && rtp <= 0.9901, 'plinko ' + risk + ' ' + n + ' rows: ' + (rtp * 100).toFixed(2) + '% payback, symmetric');
}
// mines: exact payback of "cash out after k gems" = P(k safe) × multiplier ≈ 99% (rounded down)
for (const m of [1, 3, 5, 10, 24]) for (let k = 1; k <= 25 - m; k++) {
  const pSafe = Number(N.binom(25 - m, k)) / Number(N.binom(25, k)), r = pSafe * N.minesM4(m, k) / 10000;
  if (r > 0.99 + 1e-9 || r < 0.9899) { ok(false, 'mines ' + m + '/' + k + ' payback ' + r); }
}
ok(N.m4Text(N.minesM4(3, 1)) === '1.12×' && N.m4Text(N.minesM4(24, 1)) === '24.75×' && N.m4Text(N.minesM4(1, 24)) === '24.75×', 'mines multipliers 1.12× / 24.75×');
for (const lv in N.TOWER_LEVELS) for (let f = 1; f <= 8; f++) {
  const L = N.TOWER_LEVELS[lv], r = Math.pow((L.tiles - L.bombs) / L.tiles, f) * N.towerM4(lv, f) / 10000;
  if (r > 0.99 + 1e-9 || r < 0.9899) ok(false, 'towers ' + lv + ' ' + f + ' payback ' + r);
}
ok(true, 'mines and towers: every cash-out point pays back 98.99–99.00%');
for (const over of [false, true]) for (let t = N.DICE_MIN; t <= N.DICE_MAX; t += 7) {
  const r = N.diceWins(t, over) / 10000 * N.diceM4(t, over) / 10000;
  if (r > 0.99 + 1e-9 || r < 0.9899) ok(false, 'dice ' + t + ' ' + over + ' ' + r);
}
ok(N.diceM4(5000, false) === 19800 && N.diceM4(4999, true) === 19800, 'dice 50% chance pays 1.98× (under 50.00 and over 49.99)');
{ let c = 0, w = 0; for (let i = 0; i < 10000; i++) { const r = N.diceRoll(); if (r < 0 || r > 9999) c++; if (N.diceWin(r, 5000, false)) w++; } ok(c === 0 && w > 4700 && w < 5300, 'dice rolls in 0.00–99.99, about half under 50 (' + w + '/10000)'); }
{ // crash/limbo point: P(point >= 2×) ≈ 49.5%, >= 10× ≈ 9.9%, always 1.00–10,000
  let a = 0, b = 0, bad = 0, ones = 0; const R = 400000;
  for (let i = 0; i < R; i++) { const p = N.point100(); if (p < 100 || p > N.MAX_POINT || p !== Math.round(p)) bad++; if (p >= 200) a++; if (p >= 1000) b++; if (p === 100) ones++; }
  ok(bad === 0, 'crash points are whole hundredths between 1.00× and 10,000×');
  ok(Math.abs(a / R - 0.495) < 0.004, 'reaches 2×: ' + (a / R * 100).toFixed(2) + '% (expected 49.5%)');
  ok(Math.abs(b / R - 0.099) < 0.002, 'reaches 10×: ' + (b / R * 100).toFixed(2) + '% (expected 9.9%)');
  ok(Math.abs(ones / R - (1 - 99 / 101)) < 0.002, 'instant 1.00× crash: ' + (ones / R * 100).toFixed(2) + '% (expected 1.98%)');
}
{ const ms = N.placeMines(5); ok(ms.length === 5 && new Set(ms).size === 5 && ms.every(x => x >= 0 && x < 25), 'placeMines gives 5 different tiles'); }
{ const tb = N.towerBombs('expert'); ok(tb.length === 8 && tb.every(f => f.length === 2 && f[0] !== f[1] && f.every(x => x >= 0 && x < 3)), 'towers expert: 2 bombs of 3 on each of 8 floors'); }
ok(N.pay(1000, 19800) === 1980 && N.pay(10, 15000) === 15 && N.pay(1000000, 10000 * 10000) === 1e10, 'payouts are exact and rounded down');
{ let h = 0; for (let i = 0; i < 20000; i++) if (N.coinFlip() === 'heads') h++; ok(h > 9600 && h < 10400, 'coin is fair: ' + h + ' heads in 20000'); }

/* ---------- page ---------- */
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const errors = [], requests = [];
  page.on('pageerror', e => { errors.push('pageerror: ' + e.message); console.log('STACK', e.stack); });
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await ctx.route('**/*', r => { const u = r.request().url(); if (!u.startsWith('file://') && !u.startsWith('data:')) { requests.push(u); return r.abort(); } return r.continue(); });
  const NOVA = 'file://' + path.resolve(__dirname, '..', 'nova.html'), GOLD = 'file://' + path.resolve(__dirname, '..', 'index.html');
  await page.goto(NOVA); await page.evaluate(() => localStorage.clear()); await page.reload(); await sleep(300);
  const inv = async (label) => {
    const r = await page.evaluate(() => { const w = NovaApp.Wallet; w.sync(); const s = w.s; return { lhs: s.balance + w.inPlayTotal() + s.poker, rhs: 100000 + s.stats.returned - s.stats.wagered, badge: document.querySelector('#upDown').textContent, bal: document.querySelector('#bal').textContent, f: NovaApp.fmt(s.balance) }; });
    ok(r.lhs === r.rhs, 'money adds up after ' + label + ' (' + r.lhs + ' vs ' + r.rhs + ')');
    ok(r.bal === r.f, 'balance shown after ' + label + ': ' + r.bal);
  };
  const W = () => page.evaluate(() => { NovaApp.Wallet.sync(); return JSON.parse(JSON.stringify(NovaApp.Wallet.s)); });
  const setBet = c => page.evaluate(c => NovaApp.setBet(c, true), c);
  const open = async id => { await page.click('#nvNav button[data-game="' + id + '"]'); await sleep(150); };

  ok(await page.locator('.nv-card[data-game]').count() === 7, 'NOVA lobby shows 7 games');
  ok(await page.locator('.nv-logo svg').count() === 1 && await page.locator('.nv-hero svg').count() === 1, 'NOVA logo in the top bar and the lobby');
  ok(await page.textContent('#bal') === '$1,000', 'starts with $1,000');
  await page.screenshot({ path: SHOTS + '/nova-lobby.png' });

  // rules for every game
  for (const id of ['mines', 'plinko', 'crash', 'dice', 'limbo', 'towers', 'coinflip']) {
    await open(id); await page.click('[data-rules]'); await page.waitForSelector('#modal-bg.show');
    ok((await page.textContent('.modal')).length > 150, id + ': How to play opens'); await page.keyboard.press('Escape');
  }

  // DICE
  await open('dice'); await setBet(500);
  for (let i = 0; i < 6; i++) { await page.click('[data-play]'); await sleep(560); }
  ok((await page.locator('.hist span').count()) === 6, 'dice: 6 rolls in the history');
  await page.click('[data-flip]'); ok(/over/i.test(await page.textContent('.tgt-lbl')), 'dice: switch to roll over');
  await page.fill('.chance', '25'); await page.press('.chance', 'Enter'); await sleep(50);
  ok((await page.inputValue('.mult')) === '3.96×', 'dice: 25% chance shows 3.96× (got ' + await page.inputValue('.mult') + ')');
  await page.click('[data-play]'); await sleep(560);
  await page.screenshot({ path: SHOTS + '/nova-dice.png' }); await inv('dice');

  // LIMBO
  await open('limbo'); await page.fill('.tgt', '1.5'); await page.press('.tgt', 'Enter');
  ok(/66\.00%/.test(await page.textContent('.chance')), 'limbo: 1.5× target has 66.00% chance');
  for (let i = 0; i < 5; i++) { await page.click('[data-play]'); await sleep(600); }
  ok((await page.locator('.hist span').count()) === 5, 'limbo: 5 results');
  await page.screenshot({ path: SHOTS + '/nova-limbo.png' }); await inv('limbo');

  // COINFLIP
  await open('coinflip'); await page.click('[data-side="tails"]');
  for (let i = 0; i < 3; i++) { await page.click('[data-play]'); await sleep(1380); }
  ok((await page.locator('.hist span').count()) === 3, 'coinflip: 3 flips');
  await page.screenshot({ path: SHOTS + '/nova-coinflip.png' }); await inv('coinflip');

  // MINES: cash out after one gem, then hit a mine on purpose
  await open('mines'); await setBet(1000); await page.selectOption('.mines-sel', '3');
  { const b0 = (await W()).balance; await page.click('[data-play]');
    ok((await W()).balance === b0 - 1000, 'mines: bet taken');
    ok(await page.isDisabled('[data-play]'), 'mines: no cash out before a pick');
    ok(await page.evaluate(() => NovaApp.App.show(null)) === false, 'mines: cannot leave mid-game');
    const d = await page.evaluate(() => NovaApp.App.mods.mines.debug());
    const safe = [...Array(25).keys()].find(i => !d.bombs.includes(i));
    await page.click('.tile[data-i="' + safe + '"]');
    const w = await W(); ok(w.pending.mines === 1125, 'mines: after a gem (1.125×) a reload would pay $11.25 (pending ' + w.pending.mines + ')');
    ok(/Cash out \$11\.25/.test(await page.textContent('[data-play]')), 'mines: button shows Cash out $11.25');
    await page.click('[data-play]'); ok((await W()).balance === b0 + 125, 'mines: cashed out $11.25');
    await page.click('[data-play]'); const d2 = await page.evaluate(() => NovaApp.App.mods.mines.debug());
    await page.click('.tile[data-i="' + d2.bombs[0] + '"]');
    ok((await W()).balance === b0 + 125 - 1000, 'mines: hitting a mine loses the bet');
    ok(await page.locator('.tile.boom').count() === 1 && await page.locator('.tile.ghost').count() === 24, 'mines: board revealed after the loss (' + await page.locator('.tile.ghost').count() + ' dimmed)');
  }
  await page.screenshot({ path: SHOTS + '/nova-mines.png' }); await inv('mines');

  // TOWERS: climb two floors, cash out
  await open('towers'); await page.click('[data-level="hard"]'); await setBet(1000);
  { const b0 = (await W()).balance; await page.click('[data-play]');
    for (let f = 0; f < 2; f++) { const d = await page.evaluate(() => NovaApp.App.mods.towers.debug()); const c = [0, 1].find(x => !d.bombs[f].includes(x)); await page.click('.tile[data-f="' + f + '"][data-c="' + c + '"]'); }
    ok(/Cash out \$39\.60/.test(await page.textContent('[data-play]')), 'towers: hard, 2 floors = 3.96× ($39.60)');
    await page.click('[data-play]'); ok((await W()).balance === b0 + 2960, 'towers: cashed out $39.60');
  }
  await page.screenshot({ path: SHOTS + '/nova-towers.png' }); await inv('towers');

  // PLINKO: drop several balls at once
  await open('plinko'); await page.click('[data-risk="high"]'); await page.selectOption('.rows-sel', '16'); await setBet(100);
  for (let i = 0; i < 6; i++) { await page.click('[data-play]'); await sleep(90); }
  ok((await W()).inPlay.plinko === 600, 'plinko: 6 balls in the air ($6 in play)');
  ok(await page.evaluate(() => NovaApp.App.show(null)) === false, 'plinko: cannot leave while balls fall');
  await page.screenshot({ path: SHOTS + '/nova-plinko-mid.png' });
  await sleep(3200);
  { const w = await W(); ok(!w.inPlay.plinko && w.pending.plinko === undefined, 'plinko: all balls landed and paid'); }
  ok((await page.locator('.plinko-last span').count()) === 6, 'plinko: 6 results shown');
  await page.screenshot({ path: SHOTS + '/nova-plinko.png' }); await inv('plinko');

  // CRASH: auto cash out at 1.01 → either wins 1.01× or crashed at 1.00×
  await open('crash'); await setBet(1000); await page.fill('.auto', '1.01'); await page.press('.auto', 'Enter');
  for (let i = 0; i < 3; i++) {
    await page.click('[data-play]'); await sleep(100);
    for (let k = 0; k < 2000 && (await page.evaluate(() => NovaApp.App.mods.crash.debug().phase)) === 'run'; k++) await sleep(50);
    const d = await page.evaluate(() => NovaApp.App.mods.crash.debug());
    ok(d.phase === 'end' && (d.point === 100 ? d.cashed === 0 : d.cashed === 101), 'crash: auto cash out at 1.01× (point ' + d.point / 100 + '×)');
  }
  // manual cash out
  await page.fill('.auto', ''); await page.press('.auto', 'Enter');
  { let done = false;
    for (let tries = 0; tries < 6 && !done; tries++) {
      await page.click('[data-play]'); await sleep(900);
      const d = await page.evaluate(() => NovaApp.App.mods.crash.debug());
      if (d.phase === 'run') { await page.click('[data-play]'); const d2 = await page.evaluate(() => NovaApp.App.mods.crash.debug()); ok(d2.cashed >= 101, 'crash: manual cash out at ' + d2.cashed / 100 + '×'); done = true; }
      await page.screenshot({ path: SHOTS + '/nova-crash.png' });
      for (let k = 0; k < 2000 && (await page.evaluate(() => NovaApp.App.mods.crash.debug().phase)) === 'run'; k++) await sleep(50);
    }
  }
  await inv('crash');

  // reload during a crash round with no cash out = lost; balance + stats stay right
  { await page.click('[data-play]'); await sleep(50); await page.reload(); await sleep(400); await inv('reload mid-crash'); }

  // shared balance with Golden Ace
  { const b = (await W()).balance; await page.click('#toGolden'); await page.waitForSelector('.game-tile'); await sleep(300);
    const shown = await page.textContent('#bal'); ok(shown === await page.evaluate(b => Casino.fmt(b), b), 'Golden Ace shows the same balance: ' + shown);
    ok(await page.locator('header .logo svg').count() === 1 && await page.locator('.lobby-title svg').count() === 1, 'Golden Ace logo in the header and lobby');
    ok(await page.locator('.game-tile').count() === 8, 'Golden Ace lobby still shows 8 games');
    await page.screenshot({ path: SHOTS + '/golden-lobby.png' });
    await page.screenshot({ path: SHOTS + '/golden-lobby-full.png', fullPage: true });
    await page.click('#novaBtn'); await page.waitForSelector('.nv-card'); ok(await page.textContent('#bal') === shown, 'back in NOVA with the same balance'); }

  // two tabs open at once: both change the money, nothing is lost
  { const p2 = await ctx.newPage(); p2.on('pageerror', e => errors.push('p2: ' + e.message));
    await p2.goto(GOLD); await sleep(300);
    await open('dice'); await setBet(100);
    await page.click('[data-play]'); await sleep(600);
    await p2.evaluate(() => { const W = Casino.Wallet; W.take('slots', 200); W.settle('slots', 500); });
    await page.click('[data-play]'); await sleep(600);
    await inv('two tabs');
    const bal2 = await p2.evaluate(() => { Casino.Wallet.sync(); return Casino.Wallet.s.balance; }); const bal1 = (await W()).balance;
    ok(bal1 === bal2, 'both tabs agree on the balance'); await p2.close(); }

  // mobile layout
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto(NOVA + '#plinko'); await sleep(400);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok(overflow <= 0, 'phone: no sideways scrolling (' + overflow + ')');
  await page.screenshot({ path: SHOTS + '/nova-phone-plinko.png' });
  await page.goto(NOVA + '#mines'); await sleep(300); await page.screenshot({ path: SHOTS + '/nova-phone-mines.png' });

  ok(errors.length === 0, 'no page errors ' + errors.join(' | '));
  ok(requests.length === 0, 'no internet requests ' + requests.join(' '));
  await browser.close();
  console.log(fails ? fails + ' FAILED' : 'ALL NOVA TESTS PASSED');
  process.exit(fails ? 1 : 0);
})();
