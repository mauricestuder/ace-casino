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
    const r = await page.evaluate(() => { const w = NovaApp.Wallet; w.sync(); const s = w.s; return { lhs: s.balance + w.inPlayTotal() + s.poker, rhs: 100000 + s.stats.returned - s.stats.wagered + s.stats.bonusTotal, badge: document.querySelector('#upDown').textContent, bal: document.querySelector('#bal').textContent, f: NovaApp.fmt(s.balance) }; });
    ok(r.lhs === r.rhs, 'money adds up after ' + label + ' (' + r.lhs + ' vs ' + r.rhs + ')');
    ok(r.bal === r.f, 'balance shown after ' + label + ': ' + r.bal);
  };
  const W = () => page.evaluate(() => { NovaApp.Wallet.sync(); return JSON.parse(JSON.stringify(NovaApp.Wallet.s)); });
  const setBet = c => page.evaluate(c => NovaApp.setBet(c, true), c);
  const open = async id => { await page.click('#nvNav button[data-game="' + id + '"]'); await sleep(150); };

  ok(await page.locator('.nv-card[data-game]').count() === 9, 'NOVA lobby shows 9 games (7 originals + Blackjack and Baccarat)');
  ok(await page.locator('.nv-logo svg').count() === 1 && await page.locator('.nv-hero svg').count() === 1, 'NOVA logo in the top bar and the lobby');
  ok(await page.textContent('#bal') === '$1,000', 'starts with $1,000');
  await page.screenshot({ path: SHOTS + '/nova-lobby.png' });

  // rules for every game
  for (const id of ['mines', 'plinko', 'crash', 'dice', 'limbo', 'towers', 'coinflip', 'blackjack', 'baccarat']) {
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

  /* ---------------- BLACKJACK ---------------- */
  const bj = () => page.evaluate(() => NovaApp.App.mods.blackjack.debug());
  const bjWait = async () => { for (let k = 0; k < 200; k++) { const d = await bj(); if (!d.busy && d.phase !== 'dealer') return d; await sleep(50); } return bj(); };
  // put chosen cards on top of the shoe (ranks; 14 = Ace), then ordinary cards after them
  const rig = (mod, ranks) => page.evaluate(({ mod, ranks }) => {
    const s = NovaApp.App.mods[mod]._shoe();
    s.cards = ranks.map((r, i) => ({ r, s: i % 4 })).concat(Array.from({ length: 200 }, (_, i) => ({ r: 2 + (i % 13), s: i % 4 })));
    s.pos = 0; s.cut = s.cards.length - 20;
  }, { mod, ranks });
  await open('blackjack'); await setBet(1000);
  { // natural blackjack pays 3 to 2
    const b0 = (await W()).balance; await rig('blackjack', [14, 9, 13, 7]);
    await page.click('[data-play]'); await bjWait();
    ok((await W()).balance === b0 + 1500, 'blackjack: A+K pays 3 to 2 ($10 bet wins $15)');
    ok(/Blackjack! You win \$15/.test(await page.textContent('.result-msg')), 'blackjack: message says Blackjack! You win $15');
  }
  { // split 8s, double the first hand to 21, stand the second on 10; dealer 16 draws 9 and busts
    const b0 = (await W()).balance; await rig('blackjack', [8, 6, 8, 10, 3, 2, 10, 9]);
    await page.click('[data-play]'); await bjWait();
    ok(!(await page.isDisabled('[data-a="split"]')), 'blackjack: split offered on 8, 8');
    await page.click('[data-a="split"]'); let d = await bj();
    ok(d.hands.length === 2 && d.hands[0].cards.join() === '8,3' && d.hands[1].cards.join() === '8,2', 'blackjack: split into 8,3 and 8,2');
    ok((await W()).inPlay.nbj === 2000, 'blackjack: split takes a second $10');
    await page.keyboard.press('d'); d = await bj();
    ok(d.hands[0].bet === 2000 && d.hands[0].cards.join() === '8,3,10' && d.active === 1, 'blackjack: D key doubles the first hand (8,3,10 = 21) and moves on');
    await page.keyboard.press('s'); await bjWait();
    const w = await W(); ok(w.balance === b0 + 3000 && !w.inPlay.nbj, 'blackjack: dealer busts, both hands win: +$30 (got ' + (w.balance - b0) + ')');
    ok(await page.locator('.bj-hand').count() === 2 && await page.locator('.res.w').count() === 2, 'blackjack: both hands show their win');
  }
  { // insurance: dealer has blackjack, the insured hand breaks even
    const b0 = (await W()).balance; await rig('blackjack', [10, 14, 9, 13]);
    await page.click('[data-play]'); await sleep(200);
    ok((await bj()).phase === 'insurance' && await page.isVisible('.bj-ins'), 'blackjack: insurance offered when the dealer shows an Ace');
    await page.keyboard.press('y'); await bjWait();
    const w = await W(); ok(w.balance === b0 && !w.inPlay.nbj, 'blackjack: insurance $5 pays $15, hand loses $10: even (got ' + (w.balance - b0) + ')');
  }
  { // surrender gives half back
    const b0 = (await W()).balance; await rig('blackjack', [10, 10, 6, 7]);
    await page.click('[data-play]'); await bjWait(); await page.click('[data-a="surrender"]'); await bjWait();
    ok((await W()).balance === b0 - 500, 'blackjack: surrender loses half ($5)');
  }
  { // dealer peeks: dealer blackjack with a 10 up ends the round at once, only the first bet is lost
    const b0 = (await W()).balance; await rig('blackjack', [9, 10, 9, 14]);
    await page.click('[data-play]'); await bjWait();
    ok((await W()).balance === b0 - 1000 && (await bj()).phase === 'done', 'blackjack: dealer blackjack (10 up) wins right away');
  }
  { // leaving / reloading in the middle of a hand counts as standing
    await rig('blackjack', [10, 10, 8, 7, 5]);
    const b0 = (await W()).balance; await page.click('[data-play]'); await bjWait();
    const d = await bj(); ok(d.standValue === 2000 && (await W()).pending.nbj === 2000, 'blackjack: 18 vs dealer 17: a reload now would pay $20 (pending ' + (await W()).pending.nbj + ')');
    ok(await page.evaluate(() => NovaApp.App.show(null)) === false, 'blackjack: cannot leave mid-hand');
    await page.reload(); await sleep(400);
    ok((await W()).balance === b0 + 1000, 'blackjack: reload mid-hand = stand: won $10');
    await inv('blackjack reload');
  }
  { // many random rounds with simple play: the money must always add up
    await page.reload(); await sleep(300); await open('blackjack'); await setBet(500);
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press('Space'); let d = await bjWait();
      for (let g = 0; g < 12 && (d.phase === 'player' || d.phase === 'insurance'); g++) {
        if (d.phase === 'insurance') await page.keyboard.press(i % 2 ? 'y' : 'n');
        else {
          const h = d.hands[d.active], t = await page.evaluate(c => Engine.bjTotal(c.map(r => ({ r, s: 0 }))).total, h.cards);
          const can = async a => !(await page.isDisabled('[data-a="' + a + '"]'));
          if (await can('split') && i % 3 === 0) await page.click('[data-a="split"]');
          else if (t >= 9 && t <= 11 && await can('double')) await page.click('[data-a="double"]');
          else if (t < 17) await page.click('[data-a="hit"]'); else await page.click('[data-a="stand"]');
        }
        d = await bjWait();
      }
      const w = await W(); if (w.inPlay.nbj) ok(false, 'blackjack round ' + i + ' left money in play');
    }
    await inv('25 blackjack rounds');
    await page.screenshot({ path: SHOTS + '/nova-blackjack.png' });
  }

  /* ---------------- BACCARAT ---------------- */
  await open('baccarat'); await setBet(1000);
  const bac = () => page.evaluate(() => NovaApp.App.mods.baccarat.debug());
  const bacWait = async () => { await sleep(100); for (let k = 0; k < 200 && (await bac()).busy; k++) await sleep(50); };
  { // banker natural 9 vs player 0: banker pays 0.95 to 1
    const b0 = (await W()).balance; await rig('baccarat', [10, 9, 13, 13]);
    await page.click('[data-spot="banker"]'); ok((await W()).inPlay.nbac === 1000, 'baccarat: clicking Banker puts $10 on it');
    await page.click('[data-play]'); await bacWait();
    const d = await bac(); ok(d.res.winner === 'banker' && d.res.bt === 9 && d.res.pt === 0, 'baccarat: banker natural 9 beats 0');
    ok((await W()).balance === b0 + 950, 'baccarat: banker win pays $9.50 on $10 (5% commission)');
  }
  { // tie: player/banker bets returned, tie pays 8 to 1; pair 8-8 pays 11 to 1
    const b0 = (await W()).balance; await rig('baccarat', [8, 6, 8, 10]); // player 8+8=6, banker 6+10=6, both stand
    for (const s of ['player', 'banker', 'tie', 'ppair', 'bpair']) await page.click('[data-spot="' + s + '"]');
    ok((await W()).inPlay.nbac === 5000, 'baccarat: bets on 5 spots ($50)');
    await page.click('[data-play]'); await bacWait();
    const d = await bac(); ok(d.res.winner === 'tie' && d.res.pt === 6 && d.res.bt === 6, 'baccarat: 6–6 tie');
    // returned: player 10 + banker 10 + tie 90 + player pair 120 + banker pair 0 = 230
    ok((await W()).balance === b0 + 18000, 'baccarat: tie + pair pay right: +$180 (got ' + ((await W()).balance - b0) + ')');
  }
  { // third-card rules: player 0+3=3 draws (an 8), banker 3 does NOT draw on a player 8
    await rig('baccarat', [10, 2, 3, 1, 8, 5]);
    await page.click('[data-rebet]'); await page.click('[data-play]'); await bacWait();
    const d = await bac(); ok(d.res.p.length === 3 && d.res.b.length === 2 && d.res.pt === 1 && d.res.bt === 3, 'baccarat: banker on 3 stands when the player\'s third card is an 8');
    await inv('baccarat');
  }
  { // clear, rebet, reload after the deal pays out
    await page.click('[data-spot="player"]'); await page.click('[data-clear]');
    ok(!(await W()).inPlay.nbac, 'baccarat: Clear bets gives the money back');
    await page.click('[data-spot="player"]'); const b0 = (await W()).balance;
    await page.click('[data-play]'); await sleep(150);
    const want = (await W()).pending.nbac; ok(typeof want === 'number', 'baccarat: result saved as soon as the cards are dealt');
    await page.reload(); await sleep(400);
    ok((await W()).balance === b0 + want, 'baccarat: reload during the deal pays the result');
    await inv('baccarat reload');
    await open('baccarat'); await page.click('[data-spot="tie"]'); await open('dice');
    ok(!(await W()).inPlay.nbac, 'baccarat: chips go back to the balance when you leave the table');
    await open('baccarat');
    for (let i = 0; i < 8; i++) { await page.click('[data-spot="' + ['player', 'banker'][i % 2] + '"]'); await page.keyboard.press('Space'); await bacWait(); }
    ok(await page.locator('.bac-road span.player, .bac-road span.banker, .bac-road span.tie').count() >= 8, 'baccarat: results appear on the bead road');
    await inv('8 baccarat rounds');
    await page.screenshot({ path: SHOTS + '/nova-baccarat.png' });
  }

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
  for (const g of ['blackjack', 'baccarat']) {
    await page.goto(NOVA + '#' + g); await page.reload(); await sleep(300);
    if (g === 'blackjack') { await page.click('[data-play]'); await sleep(1600); } else { await page.click('[data-spot="banker"]'); await page.click('[data-play]'); await sleep(4500); }
    const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(o <= 0, 'phone: ' + g + ' fits the screen (' + o + ')');
    await page.screenshot({ path: SHOTS + '/nova-phone-' + g + '.png' });
    if (g === 'blackjack') { for (let k = 0; k < 10 && (await bj()).phase === 'player'; k++) { await page.click('[data-a="stand"]'); await sleep(200); } await bjWait(); }
  }

  // free bonus (no reset)
  await page.setViewportSize({ width: 1280, height: 900 }); await page.goto(NOVA); await sleep(300);
  ok(await page.locator('#resetBtn').count() === 0, 'no reset button in NOVA');
  { const s0 = await W(); const ready = s0.bonusAt <= Date.now();
    ok(ready, 'bonus ready (not collected yet in these tests)');
    await page.click('#bonusBtn'); await sleep(150);
    ok((await W()).balance === s0.balance + 250000, 'NOVA: collecting adds $2,500');
    ok(/^[34]:\d\d:\d\d$/.test(await page.textContent('#bonusTx')), 'NOVA: countdown ' + await page.textContent('#bonusTx'));
    await page.click('#bonusBtn'); await sleep(150);
    ok((await W()).balance === s0.balance + 250000, 'NOVA: cannot collect twice');
    await inv('bonus');
    const p2 = await ctx.newPage(); await p2.goto(GOLD); await sleep(300);
    ok(/^🎁 [34]:\d\d:\d\d$/.test((await p2.textContent('#bonusBtn')).trim()), 'Ace Casino knows the bonus was collected in NOVA');
    await p2.close();
    await page.evaluate(() => { const w = NovaApp.Wallet; w.sync(); w.s.bonusAt = Date.now() + 3600e3; w.s.stats.wagered += w.s.balance - 5; w.s.balance = 5; w.changed(); });
    await page.waitForSelector('#modal-bg.show', { timeout: 4000 });
    ok(/ready in/.test(await page.textContent('.modal')), 'NOVA broke message shows the countdown');
    await page.screenshot({ path: SHOTS + '/nova-broke.png' });
    await page.keyboard.press('Escape'); await sleep(200);
    await page.evaluate(() => { const w = NovaApp.Wallet; w.sync(); w.s.bonusAt = Date.now() - 1; w.save(); });
    await page.waitForSelector('#modal-bg.show', { timeout: 4000 });
    await page.click('.modal .buttons .nv-btn'); await sleep(150);
    ok((await W()).balance === 250005, 'NOVA: broke, then collect gives $2,500');
    await inv('broke bonus'); }
  await page.setViewportSize({ width: 375, height: 667 }); await sleep(200);
  { const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const rows = await page.evaluate(() => { const t = [...document.querySelectorAll('.nv-top > *:not(nav)')].map(e => e.getBoundingClientRect()).filter(r => r.height > 0).map(r => r.top + r.height / 2); return Math.max(...t) - Math.min(...t) < 8 ? 1 : 2; });
    ok(o <= 0 && rows === 1, 'phone: header with the bonus button fits on one row (' + o + ', ' + rows + ' rows)'); }
  await page.screenshot({ path: SHOTS + '/nova-phone-bonus.png' });

  ok(errors.length === 0, 'no page errors ' + errors.join(' | '));
  ok(requests.length === 0, 'no internet requests ' + requests.join(' '));
  await browser.close();
  console.log(fails ? fails + ' FAILED' : 'ALL NOVA TESTS PASSED');
  process.exit(fails ? 1 : 0);
})();
