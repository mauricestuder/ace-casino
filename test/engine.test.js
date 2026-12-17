// Run: node test/engine.test.js
const E = require('../src/engine.js');
let fails = 0, passes = 0;
function ok(cond, msg) { if (cond) passes++; else { fails++; console.log('FAIL:', msg); } }
function eq(a, b, msg) { ok(a === b, msg + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'); }
const C = (str) => str.split(' ').map(t => { // e.g. "As Kd 10h"
  const s = 'shdc'.indexOf(t.slice(-1)); const rr = t.slice(0, -1);
  const r = { J: 11, Q: 12, K: 13, A: 14 }[rr] || parseInt(rr, 10);
  return { r, s: [0, 1, 2, 3][s] };
});
function riggedShoe(cards) { let i = 0; return { draw: () => { if (i >= cards.length) throw new Error('rigged shoe empty'); return cards[i++]; } }; }
const t0 = Date.now();

/* ---------- 1. Poker evaluator vs independent brute force ---------- */
function brute5(cards) { // independent: returns [cat, tiebreak...]
  const rs = cards.map(c => c.r).sort((a, b) => b - a);
  const flush = cards.every(c => c.s === cards[0].s);
  const uniq = [...new Set(rs)];
  let straight = 0;
  if (uniq.length === 5) {
    if (rs[0] - rs[4] === 4) straight = rs[0];
    else if (rs.join() === '14,5,4,3,2') straight = 5;
  }
  const groups = {}; rs.forEach(r => groups[r] = (groups[r] || 0) + 1);
  const g = Object.entries(groups).map(([r, c]) => [c, +r]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  const pattern = g.map(x => x[0]).join('');
  const ranksByGroup = g.map(x => x[1]);
  if (straight && flush) return [8, straight];
  if (pattern === '41') return [7, ...ranksByGroup];
  if (pattern === '32') return [6, ...ranksByGroup];
  if (flush) return [5, ...rs];
  if (straight) return [4, straight];
  if (pattern === '311') return [3, ...ranksByGroup];
  if (pattern === '221') return [2, ...ranksByGroup];
  if (pattern === '2111') return [1, ...ranksByGroup];
  return [0, ...rs];
}
function cmpArr(a, b) { for (let i = 0; i < Math.max(a.length, b.length); i++) { const x = a[i] || 0, y = b[i] || 0; if (x !== y) return x - y; } return 0; }
function bestBrute(cards) {
  let best = null;
  const n = cards.length;
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++) for (let d = c + 1; d < n; d++) for (let e = d + 1; e < n; e++) {
    const v = brute5([cards[a], cards[b], cards[c], cards[d], cards[e]]);
    if (!best || cmpArr(v, best) > 0) best = v;
  }
  return best;
}
{
  let mismatch = 0;
  for (let t = 0; t < 30000; t++) {
    const deck = E.shuffle(E.makeDeck(1));
    const h1 = deck.slice(0, 7), h2 = deck.slice(7, 14);
    const e1 = E.evaluate(h1), e2 = E.evaluate(h2);
    const b1 = bestBrute(h1), b2 = bestBrute(h2);
    if (e1.cat !== b1[0]) mismatch++;
    const engineCmp = Math.sign(e1.score - e2.score), bruteCmp = Math.sign(cmpArr(b1, b2));
    if (engineCmp !== bruteCmp) { mismatch++; if (mismatch < 5) console.log('cmp mismatch', h1, h2, e1, e2, b1, b2); }
  }
  eq(mismatch, 0, '7-card evaluator matches brute force on 30000 random pairs');
  // tricky hands
  eq(E.evaluate(C('As 2d 3c 4h 5s Kd Kh')).cat, 4, 'wheel straight beats pair');
  eq(E.evaluate(C('As 2d 3c 4h 5s Kd Kh')).ranks[0], 5, 'wheel is 5-high');
  eq(E.handName(E.evaluate(C('As Ks Qs Js 10s 2d 3c'))), 'Royal Flush', 'royal name');
  eq(E.evaluate(C('Ks Kd Kc Qs Qd Qc 2h')).ranks.join(), '13,12', 'two trips => full house K over Q');
  eq(E.evaluate(C('9s 9d 8c 8s 7d 7c Ah')).ranks.join(), '9,8,14', 'three pairs: best two + kicker A');
  eq(E.evaluate(C('2s 3s 4s 5s 6s 7s 8d')).ranks[0], 7, 'straight flush picks highest');
  ok(E.evaluate(C('As Ad Ah Ac Ks Qs Js')).cat === 7, 'quads beats flush-draw');
}

/* ---------- 2. All 2,598,960 5-card hands ---------- */
{
  const deck = E.makeDeck(1);
  const counts = new Array(9).fill(0); let royal = 0, jacksPair = 0;
  const vp = {};
  for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) for (let c = b + 1; c < 52; c++) for (let d = c + 1; d < 52; d++) for (let e = d + 1; e < 52; e++) {
    const h = [deck[a], deck[b], deck[c], deck[d], deck[e]];
    const k = E.vpClassify(h); vp[k] = (vp[k] || 0) + 1;
  }
  eq(vp.royal, 4, 'royal flush count'); eq(vp.sf, 36, 'straight flush count'); eq(vp.quads, 624, 'quads count');
  eq(vp.fh, 3744, 'full house count'); eq(vp.flush, 5108, 'flush count'); eq(vp.straight, 10200, 'straight count');
  eq(vp.trips, 54912, 'trips count'); eq(vp.twopair, 123552, 'two pair count'); eq(vp.jacks, 337920, 'jacks-or-better pairs count');
  eq(vp.null, 2598960 - 4 - 36 - 624 - 3744 - 5108 - 10200 - 54912 - 123552 - 337920, 'non-paying count');
  eq(E.vpCoinsWon('royal', 5), 4000, 'royal 5 coins = 4000');
  eq(E.vpCoinsWon('fh', 1), 9, '9/6 full house'); eq(E.vpCoinsWon('flush', 3), 18, '9/6 flush 3 coins');
  eq(E.vpCoinsWon(null, 5), 0, 'no win');
  eq(E.vpClassify(C('10s 10d 4c 5h 9s')), null, 'pair of tens does not pay');
  eq(E.vpClassify(C('Js Jd 4c 5h 9s')), 'jacks', 'pair of jacks pays');
}

/* ---------- 3. Blackjack ---------- */
{
  const T = (s) => E.bjTotal(C(s));
  eq(T('As 6d').total, 17, 'A6 = 17'); ok(T('As 6d').soft, 'A6 soft');
  eq(T('As 6d 10c').total, 17, 'A6T hard 17'); ok(!T('As 6d 10c').soft, 'A6T is hard');
  eq(T('As Ad').total, 12, 'AA = 12'); eq(T('As Ad 9c').total, 21, 'AA9 = 21'); eq(T('Ks Qd 2c').total, 22, 'KQ2 bust');

  // player BJ vs dealer no BJ: player A K, dealer 9 7  (deal order p,d,p,d)
  let r = new E.BlackjackRound(riggedShoe(C('As 9d Kc 7h')), 1000); r.start();
  eq(r.phase, 'done', 'player BJ ends round'); eq(r.totalReturn, 2500, 'BJ pays 3:2 ($10 -> $25 back)');
  // dealer BJ with 10 up: player 10 9, dealer K A
  r = new E.BlackjackRound(riggedShoe(C('10s Kd 9c Ah')), 1000); r.start();
  eq(r.phase, 'done', 'dealer BJ (10 up) ends'); eq(r.totalReturn, 0, 'lose to dealer BJ');
  // both BJ -> push
  r = new E.BlackjackRound(riggedShoe(C('As Kd Kc Ah')), 1000); r.start();
  eq(r.phase, 'done', 'both BJ (10 up) done'); eq(r.totalReturn, 1000, 'BJ vs BJ push');
  // ace up: insurance phase, dealer has BJ, insurance taken
  r = new E.BlackjackRound(riggedShoe(C('10s Ad 9c Kh')), 1000); r.start();
  eq(r.phase, 'insurance', 'ace up -> insurance'); r.insurance(true);
  eq(r.insuranceBet, 500, 'insurance = half bet'); eq(r.totalReturn, 1500, 'insurance 2:1 covers main bet loss');
  // ace up, no dealer BJ, insurance lost, player stands 19 vs dealer A7=18 stands (S17 doesn't apply, 18)
  r = new E.BlackjackRound(riggedShoe(C('10s Ad 9c 7h')), 1000); r.start(); r.insurance(true);
  eq(r.phase, 'player', 'no dealer BJ -> play'); r.stand();
  eq(r.results[0].outcome, 'win', '19 beats 18'); eq(r.totalReturn, 2000, 'win pays 1:1, insurance lost');
  // dealer soft 17 stands (S17): player 10 7, dealer A 6
  r = new E.BlackjackRound(riggedShoe(C('10s 6d 7c Ah')), 1000); r.start(); r.stand();
  eq(E.bjTotal(r.dealer).total, 17, 'dealer stands on soft 17'); eq(r.dealer.length, 2, 'dealer drew no card'); eq(r.totalReturn, 1000, '17 vs 17 push');
  // dealer draws to 16: player 10 8, dealer 10 6 then 5 -> 21
  r = new E.BlackjackRound(riggedShoe(C('10s 10d 8c 6h 5s')), 1000); r.start(); r.stand();
  eq(E.bjTotal(r.dealer).total, 21, 'dealer hits 16'); eq(r.totalReturn, 0, '18 loses to 21');
  // double: player 6 5 -> double gets 10 = 21; dealer 10 7
  r = new E.BlackjackRound(riggedShoe(C('6s 10d 5c 7h 10s')), 1000); r.start(); r.double();
  eq(r.hands[0].bet, 2000, 'double doubles bet'); eq(r.totalReturn, 4000, 'double win pays 2x doubled');
  // bust: player 10 6 hits K -> bust; dealer should not draw
  r = new E.BlackjackRound(riggedShoe(C('10s 10d 6c 6h Ks')), 1000); r.start(); r.hit();
  eq(r.phase, 'done', 'bust ends'); eq(r.dealer.length, 2, 'dealer does not draw when player busts'); eq(r.totalReturn, 0, 'bust loses');
  // surrender
  r = new E.BlackjackRound(riggedShoe(C('10s 10d 6c 7h')), 1000); r.start(); r.surrender();
  eq(r.totalReturn, 500, 'surrender returns half');
  // split 8s: player 8 8, dealer 10 7; hand1 gets 3 (11) double -> 10 = 21; hand2 gets K (18) stand
  r = new E.BlackjackRound(riggedShoe(C('8s 10d 8c 7h 3s Kd 10h')), 1000); r.start();
  ok(r.canSplit(), 'can split 8s'); r.split();
  eq(r.hands.length, 2, 'two hands'); eq(r.hands[0].cards.length, 2, 'hand 1 has 2 cards');
  ok(r.canDouble(), 'double after split'); r.double();
  eq(r.active, 1, 'moved to hand 2'); r.stand();
  eq(r.results[0].outcome, 'win', 'hand1 21 wins'); eq(r.results[1].outcome, 'win', 'hand2 18 beats 17');
  eq(r.totalReturn, 4000 + 2000, 'split payouts');
  // split aces: one card each, A+K after split is 21 not blackjack (pays 1:1)
  r = new E.BlackjackRound(riggedShoe(C('As 10d Ac 9h Kd 5s')), 1000); r.start(); r.split();
  eq(r.phase, 'done', 'split aces auto-stand'); eq(r.results[0].outcome, 'win', 'A+K after split = win'); eq(r.results[0].ret, 2000, 'pays 1:1, not 3:2');
  eq(r.results[1].outcome, 'lose', 'A+5=16 loses to 19');
  // 10-value split allowed (K + Q)
  r = new E.BlackjackRound(riggedShoe(C('Ks 9d Qc 7h')), 1000); r.start(); ok(r.canSplit(), 'K/Q can split'); ok(r.canSurrender(), 'can surrender first 2');

  // Basic strategy simulation -> house edge ~0.4-0.6% for these rules
  const shoe = new E.Shoe(6, 0.75);
  const up = (r) => E.bjCardValue(r) === 11 ? 11 : E.bjCardValue(r);
  function strat(round) {
    const h = round.current(); const t = E.bjTotal(h.cards); const d = up(round.dealerUp().r);
    if (round.canSplit()) {
      const v = E.bjCardValue(h.cards[0].r);
      const sp = { 11: true, 8: true, 10: false, 5: false, 9: d !== 7 && d !== 10 && d !== 11, 7: d <= 7, 6: d <= 6, 4: d === 5 || d === 6, 3: d <= 7, 2: d <= 7 }[v];
      if (sp) return 'split';
    }
    if (round.canSurrender()) {
      if (!t.soft && t.total === 16 && d >= 9) return 'surrender';
      if (!t.soft && t.total === 15 && d === 10) return 'surrender';
    }
    if (t.soft) {
      const x = t.total;
      if (x >= 20) return 'stand';
      if (x === 19) return (d === 6 && round.canDouble()) ? 'double' : 'stand';
      if (x === 18) { if (d >= 2 && d <= 6 && round.canDouble()) return 'double'; if (d <= 8) return 'stand'; return 'hit'; }
      if (x === 17) return (d >= 3 && d <= 6 && round.canDouble()) ? 'double' : 'hit';
      if (x === 15 || x === 16) return (d >= 4 && d <= 6 && round.canDouble()) ? 'double' : 'hit';
      if (x === 13 || x === 14) return (d >= 5 && d <= 6 && round.canDouble()) ? 'double' : 'hit';
      return 'hit';
    }
    const x = t.total;
    if (x >= 17) return 'stand';
    if (x >= 13) return d <= 6 ? 'stand' : 'hit';
    if (x === 12) return (d >= 4 && d <= 6) ? 'stand' : 'hit';
    if (x === 11) return round.canDouble() ? 'double' : 'hit';
    if (x === 10) return (d <= 9 && round.canDouble()) ? 'double' : 'hit';
    if (x === 9) return (d >= 3 && d <= 6 && round.canDouble()) ? 'double' : 'hit';
    return 'hit';
  }
  let staked = 0, returned = 0; const N = 1500000;
  for (let i = 0; i < N; i++) {
    if (shoe.needsShuffle()) shoe.shuffle();
    const rd = new E.BlackjackRound(shoe, 1000); rd.start();
    if (rd.phase === 'insurance') rd.insurance(false);
    let guard = 0;
    while (rd.phase === 'player') {
      if (++guard > 50) throw new Error('loop');
      const a = strat(rd); rd[a]();
    }
    staked += rd.totalStaked; returned += rd.totalReturn;
  }
  const edge = (staked - returned) / (N * 1000) * 100; // per initial bet
  console.log('  blackjack house edge (basic strategy, ' + N + ' rounds): ' + edge.toFixed(3) + '%');
  ok(edge > 0.1 && edge < 0.9, 'blackjack edge within expected range (~0.4%)');
}

/* ---------- 4. Baccarat ---------- */
{
  // tableau checks
  eq(E.bankerDraws(5, null), true, 'banker 5 draws when player stood'); eq(E.bankerDraws(6, null), false, 'banker 6 stands when player stood');
  eq(E.bankerDraws(3, 8), false, 'banker 3 vs 8 stands'); eq(E.bankerDraws(3, 9), true, 'banker 3 vs 9 draws');
  eq(E.bankerDraws(4, 1), false, 'banker 4 vs A stands'); eq(E.bankerDraws(4, 2), true, 'banker 4 vs 2 draws'); eq(E.bankerDraws(4, 8), false, 'banker 4 vs 8 stands');
  eq(E.bankerDraws(5, 3), false, 'banker 5 vs 3 stands'); eq(E.bankerDraws(5, 4), true, 'banker 5 vs 4 draws'); eq(E.bankerDraws(5, 7), true, 'banker 5 vs 7 draws');
  eq(E.bankerDraws(6, 5), false, 'banker 6 vs 5 stands'); eq(E.bankerDraws(6, 6), true, 'banker 6 vs 6 draws'); eq(E.bankerDraws(7, 6), false, 'banker 7 stands');
  eq(E.bankerDraws(0, 0), true, 'banker 0 draws'); eq(E.bankerDraws(2, 8), true, 'banker 2 draws vs 8');
  eq(E.bacTotal(C('Ks 5d')), 5, 'K5 = 5'); eq(E.bacTotal(C('9s 8d')), 7, '98 = 7'); eq(E.bacTotal(C('As 10d')), 1, 'A10 = 1');
  // natural stops drawing: P: 4 4 (8) B: 2 2
  let draw = (arr) => { let i = 0; return () => arr[i++]; };
  let res = E.playBaccarat(draw(C('4s 2d 4c 2h 9s')));
  eq(res.player.length, 2, 'natural: player no draw'); eq(res.banker.length, 2, 'natural: banker no draw'); eq(res.winner, 'player', 'natural 8 wins');
  // player 6 stands, banker 3 draws (player stood rule) P: 3 3, B: 2 A, banker draws 5 -> 8
  res = E.playBaccarat(draw(C('3s 2d 3c Ah 5s')));
  eq(res.player.length, 2, 'player 6 stands'); eq(res.banker.length, 3, 'banker 3 draws when player stood'); eq(res.bTotal, 8, 'banker 8'); eq(res.winner, 'banker', 'banker wins');
  // player draws 8, banker 3 stands: P 2 3 (5) -> draws 8 = 3; B 2 A=3 stands -> tie 3-3
  res = E.playBaccarat(draw(C('2s 2d 3c Ah 8s')));
  eq(res.player.length, 3, 'player 5 draws'); eq(res.banker.length, 2, 'banker 3 stands on player 8'); eq(res.winner, 'tie', 'tie');
  eq(E.baccaratReturn('player', 1000, res), 1000, 'player bet pushes on tie'); eq(E.baccaratReturn('banker', 1000, res), 1000, 'banker pushes on tie');
  eq(E.baccaratReturn('tie', 1000, res), 9000, 'tie pays 8:1');
  eq(E.baccaratReturn('banker', 2000, { winner: 'banker', player: C('2s 3d'), banker: C('4s 5d') }), 3900, 'banker 0.95:1');
  eq(E.baccaratReturn('ppair', 1000, { winner: 'banker', player: C('2s 2d'), banker: C('4s 5d') }), 12000, 'pair 11:1');
  // simulation probabilities
  const shoe = new E.Shoe(8, 0.8); const n = { player: 0, banker: 0, tie: 0 }; const N = 2000000;
  let ret = { player: 0, banker: 0, tie: 0, ppair: 0 };
  for (let i = 0; i < N; i++) {
    if (shoe.needsShuffle()) shoe.shuffle();
    const r = E.playBaccarat(() => shoe.draw()); n[r.winner]++;
    for (const k in ret) ret[k] += E.baccaratReturn(k, 100, r);
  }
  const pct = k => n[k] / N * 100;
  console.log('  baccarat: banker ' + pct('banker').toFixed(2) + '% player ' + pct('player').toFixed(2) + '% tie ' + pct('tie').toFixed(2) + '%');
  console.log('  baccarat edges: ' + Object.keys(ret).map(k => k + ' ' + (100 - ret[k] / N).toFixed(2) + '%').join(', '));
  ok(Math.abs(pct('banker') - 45.86) < 0.15, 'banker ~45.86%'); ok(Math.abs(pct('player') - 44.62) < 0.15, 'player ~44.62%'); ok(Math.abs(pct('tie') - 9.52) < 0.1, 'tie ~9.52%');
}

/* ---------- 5. Roulette ---------- */
{
  eq(E.WHEEL.length, 37, 'wheel has 37 pockets'); eq(new Set(E.WHEEL).size, 37, 'all pockets unique');
  eq(E.REDS.size, 18, '18 reds');
  const bets = E.rouAllBets();
  const by = {}; bets.forEach(b => { const k = b.nums.length; by[k] = (by[k] || 0) + 1; });
  eq(by[1], 37, '37 straight bets'); eq(by[2], 60, '60 splits (57 + 3 zero splits)'); eq(by[3], 14, '12 streets + 2 trios');
  eq(by[4], 23, '22 corners + first four'); eq(by[6], 11, '11 six lines'); eq(by[12], 6, 'dozens + columns'); eq(by[18], 6, 'even-money bets');
  eq(new Set(bets.map(b => b.id)).size, bets.length, 'bet ids unique');
  // layout geometry validity: numbers in a split/corner must be adjacent on the layout
  const pos = n => n === 0 ? null : { col: Math.ceil(n / 3), row: (n - 1) % 3 };
  let bad = 0;
  for (const b of bets) {
    if (b.nums.length === 2 && !b.nums.includes(0)) { const [a, c] = b.nums.map(pos); if (Math.abs(a.col - c.col) + Math.abs(a.row - c.row) !== 1) bad++; }
    if (b.nums.length === 4 && !b.nums.includes(0)) { const ps = b.nums.map(pos); const cols = new Set(ps.map(p => p.col)), rows = new Set(ps.map(p => p.row)); if (cols.size !== 2 || rows.size !== 2) bad++; }
    const ev = b.nums.length * (E.rouPayout(b.nums.length) + 1) / 37;
    if (Math.abs(ev - 36 / 37) > 1e-12) bad++;
  }
  eq(bad, 0, 'every roulette bet is geometrically valid and returns 36/37');
  eq(E.rouReturn([17], 1000, 17), 36000, 'straight pays 35:1');
  eq(E.rouReturn(bets.find(b => b.label === 'Red').nums, 1000, 0), 0, 'red loses on zero');
  eq(E.rouColor(0), 'green', '0 green'); eq(E.rouColor(32), 'red', '32 red'); eq(E.rouColor(26), 'black', '26 black');
  // wheel colours alternate red/black after zero
  let alt = true; for (let i = 1; i < 37; i++) if (E.rouColor(E.WHEEL[i]) !== (i % 2 ? 'red' : 'black')) alt = false;
  ok(alt, 'wheel colours alternate');
  const freq = new Array(37).fill(0); for (let i = 0; i < 370000; i++) freq[E.rouSpin()]++;
  ok(Math.min(...freq) > 9000 && Math.max(...freq) < 11000, 'spins uniform');
}

/* ---------- 6. Hold'em pots & full random games ---------- */
{
  // side pots: A all-in 100, B all-in 300, C calls 300, D folded after 50
  let pots = E.buildPots([{ contrib: 100 }, { contrib: 300 }, { contrib: 300 }, { contrib: 50, folded: true }]);
  eq(pots.length, 2, 'two pots'); eq(pots[0].amount, 350, 'main pot = 4*... (100*3 + 50)'); eq(pots[0].eligible.join(), '0,1,2', 'main eligible');
  eq(pots[1].amount, 400, 'side pot'); eq(pots[1].eligible.join(), '1,2', 'side eligible');
  // A best hand wins main only; B and C tie side -> split
  let aw = E.awardPots(pots, [10, 5, 5, null], 100, [1, 2, 3, 0]);
  eq(aw.won[0], 350, 'A wins main'); eq(aw.won[1], 200, 'B half side'); eq(aw.won[2], 200, 'C half side');
  // uncalled bet returns
  pots = E.buildPots([{ contrib: 1000 }, { contrib: 400, folded: true }, { contrib: 2500 }, { contrib: 0, folded: true }]);
  aw = E.awardPots(pots, [3, null, 1, null], 100, [0, 1, 2, 3]);
  eq(aw.won[0], 2400, 'A wins what he matched'); eq(aw.won[2], 1500, 'uncalled 1500 back to C');
  // odd chip goes to first winner left of button
  pots = [{ amount: 500, eligible: [0, 2] }];
  aw = E.awardPots(pots, [7, null, 7, null], 100, [2, 3, 0, 1]);
  eq(aw.won[2], 300, 'odd chip to first left of button'); eq(aw.won[0], 200, 'other gets 200');

  // random full games: chip conservation, legality
  let errors = 0, hands = 0, showdowns = 0, sidePotHands = 0;
  const styles = [{ tight: 0.2, aggr: 0.8, bluff: 0.6 }, { tight: 0.7, aggr: 0.4, bluff: 0.2 }, { tight: 0.5, aggr: 0.5, bluff: 0.4 }, { tight: 0.9, aggr: 0.9, bluff: 0.1 }];
  for (let g = 0; g < 1500; g++) {
    const stacks = [0, 1, 2, 3].map(() => (100 + E.randInt(1900)) * 100);
    const seats = stacks.map((s, i) => ({ name: 'P' + i, stack: s }));
    const total = stacks.reduce((a, b) => a + b, 0);
    try {
      const h = new E.HoldemHand(seats, g % 4, 500, 1000); h.start();
      let guard = 0;
      while (!h.finished) {
        if (++guard > 200) throw new Error('too many actions');
        const useRandom = Math.random() < 0.3;
        let d;
        if (useRandom) {
          const L = h.legal(); const opts = [];
          if (L.canCheck) opts.push({ action: 'check' }); else opts.push({ action: 'call' }, { action: 'fold' });
          if (L.canRaise) opts.push({ action: 'raise', amount: L.minTo + E.randInt(Math.max(1, (L.maxTo - L.minTo) / 100 + 1)) * 100 });
          d = opts[E.randInt(opts.length)];
          if (d.amount > L.maxTo) d.amount = L.maxTo;
        } else d = E.botDecide(h, styles[h.turn]);
        h.act(d.action, d.amount);
        // invariants
        const sum = h.p.reduce((a, q) => a + q.stack + q.contrib, 0);
        if (!h.finished && sum !== total) throw new Error('chips not conserved mid-hand');
        if (h.p.some(q => q.stack < 0)) throw new Error('negative stack');
      }
      hands++; if (h.showdown) showdowns++; if (h.pots.length > 1) sidePotHands++;
      const after = h.p.reduce((a, q) => a + q.stack, 0);
      if (after !== total) throw new Error('chips not conserved after: ' + after + ' vs ' + total);
      if (h.showdown && h.board.length !== 5) throw new Error('showdown without 5 board cards');
      // the best hand among non-folded must win at least the main pot share
      if (h.showdown) {
        const live = h.p.filter(q => !q.folded);
        const best = Math.max(...live.map(q => q.eval.score));
        const mainW = h.potDetail[0].winners;
        const mainBest = Math.max(...h.potDetail[0].eligible.map(i => h.p[i].eval.score));
        if (!mainW.every(i => h.p[i].eval.score === mainBest)) throw new Error('main pot to wrong player');
      }
    } catch (e) { errors++; if (errors < 4) console.log('holdem error:', e.message); }
  }
  eq(errors, 0, 'random holdem hands run without rule errors');
  console.log('  holdem: ' + hands + ' hands, ' + showdowns + ' showdowns, ' + sidePotHands + ' with side pots');
  ok(sidePotHands > 10, 'side pots were exercised');

  // min-raise rule: BB 10, raise to 30 (raise of 20), next min raise to 50
  const h = new E.HoldemHand([0, 1, 2, 3].map(i => ({ name: 'x', stack: 100000 })), 0, 500, 1000); h.start();
  eq(h.turn, 3, 'UTG acts first preflop (button 0, SB 1, BB 2)');
  h.act('raise', 3000); eq(h.legal().minTo, 5000, 'min re-raise = last raise size');
  h.act('call'); h.act('call'); // button, SB
  eq(h.turn, 2, 'BB acts'); ok(h.legal().canRaise, 'BB can raise'); h.act('call');
  eq(h.street, 1, 'flop dealt'); eq(h.board.length, 3, '3 board cards'); eq(h.turn, 1, 'SB first postflop');
  h.act('check'); h.act('check'); h.act('check'); h.act('check');
  eq(h.street, 2, 'turn after checks');
  // short all-in does not reopen raising
  const h2 = new E.HoldemHand([{ name: 'a', stack: 100000 }, { name: 'b', stack: 100000 }, { name: 'c', stack: 100000 }, { name: 'd', stack: 4500 }], 0, 500, 1000); h2.start();
  // UTG = seat 3 (d, 45). d calls 10. button(0) raises to 30. SB(1) calls. BB(2) calls. d all-in 45 (raise of 15 < 20, incomplete)
  h2.act('call'); h2.act('raise', 3000); h2.act('call'); h2.act('call');
  eq(h2.turn, 3, 'd to act'); h2.act('raise', 4500);
  eq(h2.turn, 0, 'button must respond'); ok(!h2.legal().canRaise, 'incomplete all-in raise does not reopen raising'); eq(h2.legal().toCall, 1500, 'must call 15');
}

/* ---------- 7. Slots exact RTP ---------- */
{
  const R = E.REELS; let total = 0, combos = 0, hits = 0;
  const L = R.map(r => r.length);
  // exact enumeration of all stop combinations
  const stops = [0, 0, 0, 0, 0];
  for (stops[0] = 0; stops[0] < L[0]; stops[0]++) for (stops[1] = 0; stops[1] < L[1]; stops[1]++) for (stops[2] = 0; stops[2] < L[2]; stops[2]++)
    for (stops[3] = 0; stops[3] < L[3]; stops[3]++) for (stops[4] = 0; stops[4] < L[4]; stops[4]++) {
      const res = E.slotEvaluate(E.slotWindow(stops), 1000);
      total += res.total; combos++; if (res.total > 0) hits++;
    }
  const rtp = total / (combos * 1000) * 100;
  console.log('  slots: RTP ' + rtp.toFixed(3) + '%, hit rate ' + (hits / combos * 100).toFixed(1) + '% over ' + combos + ' combos');
  global.SLOT_RTP = rtp;
  ok(rtp > 93 && rtp < 97.5, 'slot RTP between 93% and 97.5%');
  // line logic
  const W = E.WILD, S = E.SCATTER;
  eq(E.lineWin([0, 0, 0, 1, 1]).mult, 8, '3 cherries');
  eq(E.lineWin([W, 0, 0, 0, 1]).count, 4, 'wild extends cherries to 4');
  eq(E.lineWin([W, W, W, 0, 0]).mult, 100, 'WWW + cc: wild 3 (80) vs cherry 5 (100) -> 100');
  eq(E.lineWin([W, W, W, W, W]).mult, 2500, '5 wilds');
  eq(E.lineWin([0, 1, 0, 0, 0]), null, 'must start from left');
  eq(E.lineWin([S, S, S, 0, 0]), null, 'scatters do not pay on lines');
  eq(E.lineWin([W, W, S, 0, 0]), null, 'scatter breaks a wild line');
}

/* ---------- 8. Ride the bus ---------- */
{
  eq(E.busWinProb(0, 'red', []), 0.5, 'red = 1/2');
  const k1 = C('2s');
  eq(E.busWinProb(1, 'higher', k1), 48 / 51, 'higher than 2'); eq(E.busWinProb(1, 'lower', k1), 0, 'lower than 2 impossible');
  const k2 = C('5s 6d');
  eq(E.busWinProb(2, 'inside', k2), 0, 'nothing between 5 and 6');
  eq(E.busWinProb(2, 'outside', k2), 44 / 50, 'outside 5-6: all but 3 fives & 3 sixes');
  eq(E.busWinProb(3, 0, C('2s 3s 4s')), 10 / 49, 'spades with 3 gone');
  eq(E.busMultiplier(0.5), 1.9, 'red/black pays 1.90x'); eq(E.busMultiplier(0.25), 3.8, 'suit 3.80x');
  eq(E.busMultiplier(48 / 51), 1.01, 'min multiplier 1.01');
  // EV per guess never exceeds 0.961
  let worst = 0;
  for (let t = 0; t < 20000; t++) {
    const d = E.shuffle(E.makeDeck(1)); const k = d.slice(0, 3);
    const guesses = [[0, 'red'], [0, 'black'], [1, 'higher'], [1, 'lower'], [2, 'inside'], [2, 'outside'], [3, 0], [3, 1], [3, 2], [3, 3]];
    for (const [step, g] of guesses) {
      const p = E.busWinProb(step, g, k.slice(0, step)); const m = E.busMultiplier(p);
      worst = Math.max(worst, p * m);
    }
  }
  ok(worst <= 0.97, 'Ride the Bus never gives player an edge (max EV ' + worst.toFixed(4) + ')');
}

/* ---------- Keno ---------- */
{
  // hypergeometric probabilities sum to 1 and match a brute-force simulation
  for (let s = 1; s <= 10; s++) { let t = 0; for (let h = 0; h <= s; h++) t += E.kenoHitProb(s, h); ok(Math.abs(t - 1) < 1e-12, 'keno probs sum to 1 for ' + s + ' spots'); }
  for (let s = 1; s <= 10; s++) { const r = E.kenoRTP(s); ok(r > 0.89 && r < 0.95, 'keno RTP ' + s + ' spots = ' + (r * 100).toFixed(2) + '% (between 89 and 95)'); }
  // exact value check: 1 spot catches with p = 20/80
  ok(Math.abs(E.kenoHitProb(1, 1) - 0.25) < 1e-12, 'keno 1-spot hit chance is 1/4');
  ok(Math.abs(E.kenoHitProb(2, 2) - (20 * 19) / (80 * 79)) < 1e-12, 'keno 2-spot catch-2 chance');
  let bad = 0; const cnt = {};
  for (let i = 0; i < 20000; i++) {
    const d = E.kenoDraw();
    if (d.length !== 20 || new Set(d).size !== 20 || d.some(n => n < 1 || n > 80 || n !== Math.floor(n))) bad++;
    d.forEach(n => cnt[n] = (cnt[n] || 0) + 1);
  }
  eq(bad, 0, 'keno draws are always 20 different numbers 1-80');
  const exp = 20000 * 20 / 80; let maxDev = 0; for (let n = 1; n <= 80; n++) maxDev = Math.max(maxDev, Math.abs((cnt[n] || 0) - exp) / exp);
  ok(maxDev < 0.06, 'keno numbers are drawn evenly (max deviation ' + (maxDev * 100).toFixed(1) + '%)');
  eq(E.kenoHits([1, 2, 3], [3, 4, 5, 1]), 2, 'keno hit count');
  eq(E.kenoReturn(200, [5, 9, 12, 40, 77], [5, 9, 12, 40, 1, 2, 3, 4, 6, 7, 8, 10, 11, 13, 14, 15, 16, 17, 18, 19]), 200 * 16, 'keno: 5 spots, catch 4, $2 bet pays $32');
  eq(E.kenoReturn(100, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30]), 300, 'keno: 10 spots, catch 0 pays 3x');
  eq(E.kenoReturn(100, [1, 2, 3, 4], [1, 2, 3, 4, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30]), 15000, 'keno: 4 of 4 pays 150x');
  eq(E.kenoReturn(100, [1], [2, 3, 4, 5, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30]), 0, 'keno: miss pays 0');
  eq(E.kenoReturn(100, [1], [1, 3, 4, 5, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30]), 370, 'keno: 1 spot hit pays 3.7x');
}

/* ---------- Money wheel ---------- */
{
  eq(E.MW_SEGMENTS.length, 54, 'money wheel has 54 segments');
  const want = { '1': 24, '2': 15, '5': 7, '10': 4, '20': 2, joker: 1, logo: 1 };
  for (const t in want) eq(E.MW_SEGMENTS.filter(x => x === t).length, want[t], 'money wheel ' + t + ' segments');
  let adj = 0; for (let i = 0; i < 54; i++) if (E.MW_SEGMENTS[i] === E.MW_SEGMENTS[(i + 1) % 54]) adj++;
  eq(adj, 0, 'no two neighbouring segments are the same');
  const edges = { '1': 1 / 9, '2': 1 / 6, '5': 2 / 9, '10': 5 / 27, '20': 2 / 9, joker: 13 / 54, logo: 13 / 54 };
  for (const t in edges) ok(Math.abs(E.mwEdge(t) - edges[t]) < 1e-12, 'money wheel house edge on ' + t + ' = ' + (edges[t] * 100).toFixed(2) + '%');
  const i5 = E.MW_SEGMENTS.indexOf('5'), ij = E.MW_SEGMENTS.indexOf('joker');
  eq(E.mwReturn('5', 1000, i5), 6000, 'money wheel $5 pays 5:1');
  eq(E.mwReturn('joker', 1000, ij), 41000, 'money wheel joker pays 40:1');
  eq(E.mwReturn('1', 1000, ij), 0, 'money wheel losing bet pays 0');
  const c = new Array(54).fill(0); for (let i = 0; i < 108000; i++) c[E.mwSpin()]++;
  ok(c.every(x => Math.abs(x - 2000) < 260), 'money wheel spins are even over all 54 segments');
}

/* ---------- Scratch cards ---------- */
{
  eq(E.SCRATCH.length, 6, '6 scratch tickets');
  for (const def of E.SCRATCH) {
    const st = E.scratchStats(def);
    ok(st.rtp > 0.6 && st.rtp < 0.75, def.name + ' payback ' + (st.rtp * 100).toFixed(2) + '% is realistic (60-75%)');
    let tickets = 0; for (const [, n] of def.prizes) tickets += n;
    ok(tickets < E.SCRATCH_RUN, def.name + ' prize table fits in the print run');
    // every prize can be printed
    for (const [p] of def.prizes) {
      if (def.kind === 'match3') ok(def.amounts.indexOf(p) >= 0, def.name + ' can show ' + p);
      else if (def.kind === 'line') ok(def.legend.some(l => l[1] === p), def.name + ' legend has ' + p);
      else ok(E.scratchSplits(def, p).length > 0, def.name + ' can show prize ' + p);
    }
    // printed tickets always show exactly their prize (read independently from the ticket face)
    let bad = 0, badShape = 0, won = 0, paid = 0;
    const N = 40000;
    for (let i = 0; i < N; i++) {
      const forced = i < def.prizes.length * 300 ? def.prizes[i % def.prizes.length][0] : (i < def.prizes.length * 400 ? 0 : null);
      const t = forced === null ? E.scratchBuy(def) : E.scratchPrint(def, forced);
      if (E.scratchEvaluate(def, t) !== t.prize) bad++;
      const wc = E.scratchWinningCells(def, t);
      if ((t.prize > 0) !== (wc.size > 0)) badShape++;
      if (def.kind === 'match3' && t.cells.length !== 9) badShape++;
      if (def.kind === 'line' && t.cells.length !== 9) badShape++;
      if ((def.kind === 'symbol' || def.kind === 'hands' || def.kind === 'numbers') && t.cells.length !== def.cells) badShape++;
      if (def.kind === 'numbers') {
        const nums = t.cells.filter(c => !c.star).map(c => c.num);
        if (new Set(nums).size !== nums.length || new Set(t.win).size !== t.win.length) badShape++;
        if (!def.star && t.cells.some(c => c.star)) badShape++;
        if (nums.concat(t.win).some(n => n < 1 || n > def.maxN)) badShape++;
      }
      if (def.kind === 'hands' && t.cells.some(c => c.you < 4 || c.you > 21 || c.dealer < 17 || c.dealer > 21 || c.you === c.dealer)) badShape++;
      if (forced === null) { if (t.prize) won++; paid += t.prize; }
    }
    eq(bad, 0, def.name + ': every ticket shows exactly its prize');
    eq(badShape, 0, def.name + ': ticket layout is valid');
    const M = N - def.prizes.length * 400;
    ok(Math.abs(won / M - 1 / st.oddsAny) < 0.02, def.name + ' simulated win rate ' + (won / M).toFixed(3) + ' ≈ ' + (1 / st.oddsAny).toFixed(3));
  }
  // a hand-made example of each kind
  const byId = id => E.SCRATCH.find(d => d.id === id);
  eq(E.scratchEvaluate(byId('clover'), { cells: [100, 200, 100, 400, 100, 200, 1000, 2000, 5000] }), 100, 'clover: three $1 wins $1');
  eq(E.scratchEvaluate(byId('sevens'), { cells: [{ sym: '7', amt: 500 }, { sym: '🍒', amt: 100000 }, { sym: '7', amt: 200 }] }), 700, 'hot 7s adds all 7s');
  eq(E.scratchEvaluate(byId('treasure'), { cells: ['👑', '👑', '👑', '🪙', '☠️', '💍', '💎', '🪙', '💍'] }), 3000, 'treasure: a row of crowns wins $30');
  eq(E.scratchEvaluate(byId('treasure'), { cells: ['☠️', '🪙', '💍', '☠️', '💍', '🪙', '☠️', '🪙', '👑'] }), 0, 'treasure: a column of skulls wins nothing');
  eq(E.scratchEvaluate(byId('bj21'), { cells: [{ you: 20, dealer: 19, amt: 1000 }, { you: 18, dealer: 18, amt: 5000 }, { you: 17, dealer: 21, amt: 500 }] }), 1000, 'blackjack 21: only beating the dealer wins, ties lose');
  eq(E.scratchEvaluate(byId('gold'), { win: [3, 9], cells: [{ num: 9, amt: 2000 }, { star: true, amt: 4000 }, { num: 4, amt: 999 }] }), 6000, 'gold rush: match + money bag');
}

/* ---- Hi-Lo counting ---- */
{
  eq(E.makeDeck(1).reduce((a, c) => a + E.hiLo(c), 0), 0, 'hi-lo: a full deck counts to 0');
  eq(E.makeDeck(6).reduce((a, c) => a + E.hiLo(c), 0), 0, 'hi-lo: a full 6-deck shoe counts to 0');
  eq([2, 3, 4, 5, 6].map(r => E.hiLo({ r, s: 0 })).join(','), '1,1,1,1,1', 'hi-lo: 2-6 are +1');
  eq([7, 8, 9].map(r => E.hiLo({ r, s: 0 })).join(','), '0,0,0', 'hi-lo: 7-9 are 0');
  eq([10, 11, 12, 13, 14].map(r => E.hiLo({ r, s: 0 })).join(','), '-1,-1,-1,-1,-1', 'hi-lo: 10-A are -1');
  for (const d of [1, 2, 4, 6, 8]) { const sh = new E.Shoe(d, 0.75); eq(sh.remaining(), d * 52, 'shoe with ' + d + ' deck(s) has ' + d * 52 + ' cards'); }
}

console.log('\n' + passes + ' passed, ' + fails + ' failed  (' + ((Date.now() - t0) / 1000).toFixed(1) + 's)');
process.exit(fails ? 1 : 0);
