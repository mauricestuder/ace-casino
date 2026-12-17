/* ============================================================
   CASINO ENGINE — pure game logic (no DOM). Money is in CENTS.
   ============================================================ */
const Engine = (function () {
  'use strict';

  /* ---------- Random numbers (crypto, unbiased) ---------- */
  const cryptoObj = (typeof globalThis !== 'undefined' && globalThis.crypto) ? globalThis.crypto : null;
  const buf = new Uint32Array(1);
  function rand32() {
    if (cryptoObj && cryptoObj.getRandomValues) { cryptoObj.getRandomValues(buf); return buf[0]; }
    return Math.floor(Math.random() * 0x100000000);
  }
  function randInt(n) { // integer in [0, n)
    if (!(n >= 1)) throw new Error('randInt needs n >= 1');
    const limit = 0x100000000 - (0x100000000 % n);
    let x;
    do { x = rand32(); } while (x >= limit);
    return x % n;
  }
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = randInt(i + 1);
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* ---------- Cards ---------- */
  // rank: 2..14 (11=J, 12=Q, 13=K, 14=A); suit: 0=♠ 1=♥ 2=♦ 3=♣
  const SUITS = ['♠', '♥', '♦', '♣'];
  const SUIT_NAMES = ['Spades', 'Hearts', 'Diamonds', 'Clubs'];
  const RANK_LABEL = { 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
  const RANK_NAME = { 2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven', 8: 'Eight', 9: 'Nine', 10: 'Ten', 11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace' };
  const RANK_PLURAL = { 2: 'Twos', 3: 'Threes', 4: 'Fours', 5: 'Fives', 6: 'Sixes', 7: 'Sevens', 8: 'Eights', 9: 'Nines', 10: 'Tens', 11: 'Jacks', 12: 'Queens', 13: 'Kings', 14: 'Aces' };
  function isRed(card) { return card.s === 1 || card.s === 2; }
  function makeDeck(decks) {
    const d = [];
    for (let k = 0; k < (decks || 1); k++)
      for (let s = 0; s < 4; s++)
        for (let r = 2; r <= 14; r++) d.push({ r, s });
    return d;
  }

  class Shoe {
    constructor(decks, penetration) {
      this.decks = decks; this.penetration = penetration; this.shuffle();
    }
    shuffle() {
      this.cards = shuffle(makeDeck(this.decks)); this.pos = 0;
      this.cut = Math.floor(this.cards.length * this.penetration);
      this.justShuffled = true;
    }
    needsShuffle() { return this.pos >= this.cut; }
    draw() {
      if (this.pos >= this.cards.length) this.shuffle(); // safety; never expected with a cut card
      return this.cards[this.pos++];
    }
    remaining() { return this.cards.length - this.pos; }
  }

  /* ============================================================
     BLACKJACK — 6 decks, dealer stands on soft 17, BJ pays 3:2,
     double any 2 cards, double after split, split to 4 hands,
     split aces get one card each (no re-split of aces),
     late surrender, insurance 2:1, dealer peeks for blackjack.
     ============================================================ */
  // Hi-Lo card counting value: 2–6 = +1, 7–9 = 0, 10/J/Q/K/A = −1
  function hiLo(c) { return c.r <= 6 ? 1 : c.r <= 9 ? 0 : -1; }
  function bjCardValue(r) { return r === 14 ? 11 : (r >= 10 ? 10 : r); }
  function bjTotal(cards) {
    let total = 0, aces = 0;
    for (const c of cards) { total += bjCardValue(c.r); if (c.r === 14) aces++; }
    while (total > 21 && aces > 0) { total -= 10; aces--; }
    return { total, soft: aces > 0 };
  }
  function bjIsNatural(cards) { return cards.length === 2 && bjTotal(cards).total === 21; }

  class BlackjackRound {
    // shoe: Shoe; bet: cents. The caller (UI) handles money: it must take
    // extra stakes before calling double()/split()/insurance(true).
    constructor(shoe, bet) {
      this.shoe = shoe; this.baseBet = bet;
      this.hands = []; this.dealer = []; this.active = 0;
      this.insuranceBet = 0; this.phase = 'init'; this.log = [];
    }
    start() {
      const p = [this.shoe.draw()], d = [this.shoe.draw()];
      p.push(this.shoe.draw()); d.push(this.shoe.draw());
      this.hands = [{ cards: p, bet: this.baseBet, doubled: false, fromSplit: false, splitAces: false, done: false, surrendered: false }];
      this.dealer = d;
      if (this.dealer[0].r === 14) { this.phase = 'insurance'; return; }
      this._peek();
    }
    dealerUp() { return this.dealer[0]; }
    insuranceCost() { return Math.floor(this.baseBet / 2); }
    insurance(take) {
      if (this.phase !== 'insurance') throw new Error('not insurance phase');
      this.insuranceBet = take ? this.insuranceCost() : 0;
      this._peek();
    }
    _peek() {
      const up = this.dealer[0];
      const dealerBJ = bjIsNatural(this.dealer);
      if ((up.r === 14 || bjCardValue(up.r) === 10) && dealerBJ) { this.phase = 'done'; this.dealerHasBJ = true; return this._finish(); }
      this.dealerHasBJ = false;
      if (bjIsNatural(this.hands[0].cards)) { this.hands[0].done = true; this.phase = 'done'; return this._finish(); }
      this.phase = 'player';
    }
    current() { return this.hands[this.active]; }
    canHit() { const h = this.current(); return this.phase === 'player' && !h.done; }
    canDouble() { const h = this.current(); return this.phase === 'player' && h.cards.length === 2 && !h.splitAces && !h.done; }
    canSplit() {
      const h = this.current();
      return this.phase === 'player' && h.cards.length === 2 && this.hands.length < 4 && !h.splitAces &&
        bjCardValue(h.cards[0].r) === bjCardValue(h.cards[1].r) &&
        !(h.cards[0].r === 14 && h.fromSplit); // no re-splitting aces
    }
    canSurrender() { const h = this.current(); return this.phase === 'player' && this.hands.length === 1 && h.cards.length === 2; }
    hit() {
      if (!this.canHit()) throw new Error('cannot hit');
      const h = this.current(); h.cards.push(this.shoe.draw());
      const t = bjTotal(h.cards).total;
      if (t >= 21) { h.done = true; this._next(); }
    }
    stand() { if (this.phase !== 'player') throw new Error('cannot stand'); this.current().done = true; this._next(); }
    double() {
      if (!this.canDouble()) throw new Error('cannot double');
      const h = this.current(); h.bet *= 2; h.doubled = true; h.cards.push(this.shoe.draw()); h.done = true; this._next();
    }
    surrender() {
      if (!this.canSurrender()) throw new Error('cannot surrender');
      const h = this.current(); h.surrendered = true; h.done = true; this._next();
    }
    split() {
      if (!this.canSplit()) throw new Error('cannot split');
      const h = this.current();
      const aces = h.cards[0].r === 14;
      const second = h.cards.pop();
      const nh = { cards: [second], bet: h.bet, doubled: false, fromSplit: true, splitAces: aces, done: false, surrendered: false };
      h.fromSplit = true; h.splitAces = aces;
      this.hands.splice(this.active + 1, 0, nh);
      h.cards.push(this.shoe.draw());
      nh.cards.push(this.shoe.draw());
      if (aces) { h.done = true; nh.done = true; this._next(); return; }
      if (bjTotal(h.cards).total === 21) { h.done = true; this._next(); }
    }
    _next() {
      while (this.active < this.hands.length && this.hands[this.active].done) this.active++;
      if (this.active < this.hands.length) {
        // a hand created by a split gets its 2nd card already; auto-stand on 21
        const h = this.hands[this.active];
        if (bjTotal(h.cards).total === 21) { h.done = true; return this._next(); }
        return;
      }
      this.active = this.hands.length - 1;
      this._dealerPlay();
    }
    _dealerPlay() {
      this.phase = 'dealer';
      const live = this.hands.some(h => !h.surrendered && bjTotal(h.cards).total <= 21);
      if (live) {
        while (bjTotal(this.dealer).total < 17) this.dealer.push(this.shoe.draw());
      }
      this.phase = 'done';
      this._finish();
    }
    _finish() {
      const d = bjTotal(this.dealer).total;
      const dealerBJ = bjIsNatural(this.dealer);
      let totalReturn = 0, totalStaked = this.insuranceBet;
      this.results = this.hands.map(h => {
        totalStaked += h.bet;
        const t = bjTotal(h.cards).total;
        const natural = bjIsNatural(h.cards) && !h.fromSplit;
        let outcome, ret;
        if (h.surrendered) { outcome = 'surrender'; ret = h.bet / 2; }
        else if (dealerBJ) { if (natural) { outcome = 'push'; ret = h.bet; } else { outcome = 'lose'; ret = 0; } }
        else if (natural) { outcome = 'blackjack'; ret = h.bet + h.bet * 3 / 2; }
        else if (t > 21) { outcome = 'bust'; ret = 0; }
        else if (d > 21) { outcome = 'win'; ret = h.bet * 2; }
        else if (t > d) { outcome = 'win'; ret = h.bet * 2; }
        else if (t === d) { outcome = 'push'; ret = h.bet; }
        else { outcome = 'lose'; ret = 0; }
        ret = Math.floor(ret);
        totalReturn += ret;
        return { outcome, ret, total: t, bet: h.bet };
      });
      this.insuranceReturn = 0;
      if (this.insuranceBet > 0) this.insuranceReturn = dealerBJ ? this.insuranceBet * 3 : 0;
      totalReturn += this.insuranceReturn;
      this.totalReturn = totalReturn; this.totalStaked = totalStaked;
      this.phase = 'done';
    }
  }

  /* ============================================================
     BACCARAT (Punto Banco) — 8 decks, standard tableau.
     ============================================================ */
  function bacValue(r) { return r === 14 ? 1 : (r >= 10 ? 0 : r); }
  function bacTotal(cards) { return cards.reduce((s, c) => s + bacValue(c.r), 0) % 10; }
  // Banker draw rule when the player has drawn a third card of value p3.
  function bankerDraws(bTotal, p3) {
    if (p3 === null) return bTotal <= 5;
    if (bTotal <= 2) return true;
    if (bTotal === 3) return p3 !== 8;
    if (bTotal === 4) return p3 >= 2 && p3 <= 7;
    if (bTotal === 5) return p3 >= 4 && p3 <= 7;
    if (bTotal === 6) return p3 === 6 || p3 === 7;
    return false;
  }
  function playBaccarat(drawFn) {
    const P = [drawFn()], B = [drawFn()];
    P.push(drawFn()); B.push(drawFn());
    let pt = bacTotal(P), bt = bacTotal(B);
    const natural = pt >= 8 || bt >= 8;
    let p3 = null;
    if (!natural) {
      if (pt <= 5) { const c = drawFn(); P.push(c); p3 = bacValue(c.r); }
      if (bankerDraws(bacTotal(B), p3)) B.push(drawFn());
      pt = bacTotal(P); bt = bacTotal(B);
    }
    const winner = pt > bt ? 'player' : (bt > pt ? 'banker' : 'tie');
    return { player: P, banker: B, pTotal: pt, bTotal: bt, winner, natural };
  }
  // Returns total amount returned (stake included) for a bet.
  const BAC_PAYS = { player: 'Player 1:1', banker: 'Banker 0.95:1 (5% commission)', tie: 'Tie 8:1', ppair: 'Player Pair 11:1', bpair: 'Banker Pair 11:1' };
  function baccaratReturn(type, stake, res) {
    switch (type) {
      case 'player': return res.winner === 'player' ? stake * 2 : (res.winner === 'tie' ? stake : 0);
      case 'banker': return res.winner === 'banker' ? stake + Math.floor(stake * 95 / 100) : (res.winner === 'tie' ? stake : 0);
      case 'tie': return res.winner === 'tie' ? stake * 9 : 0;
      case 'ppair': return res.player[0].r === res.player[1].r ? stake * 12 : 0;
      case 'bpair': return res.banker[0].r === res.banker[1].r ? stake * 12 : 0;
    }
    throw new Error('bad bet');
  }

  /* ============================================================
     ROULETTE — European single zero.
     ============================================================ */
  const WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
  const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
  function rouColor(n) { return n === 0 ? 'green' : (REDS.has(n) ? 'red' : 'black'); }
  function rouPayout(count) { // "x to 1"
    const table = { 1: 35, 2: 17, 3: 11, 4: 8, 6: 5, 12: 2, 18: 1 };
    if (!(count in table)) throw new Error('invalid roulette bet size ' + count);
    return table[count];
  }
  function rouSpin() { return WHEEL[randInt(37)]; }

  // All legal roulette bets on the standard layout. Each: {id, nums[], label}
  function rouAllBets() {
    const bets = [];
    const add = (nums, label) => { nums = nums.slice().sort((a, b) => a - b); bets.push({ id: nums.join('-'), nums, label }); };
    for (let n = 0; n <= 36; n++) add([n], 'Straight ' + n);
    // splits
    for (let n = 1; n <= 36; n++) {
      if (n + 3 <= 36) add([n, n + 3], 'Split ' + n + '/' + (n + 3));
      if (n % 3 !== 0) add([n, n + 1], 'Split ' + n + '/' + (n + 1));
    }
    add([0, 1], 'Split 0/1'); add([0, 2], 'Split 0/2'); add([0, 3], 'Split 0/3');
    // streets, trios
    for (let n = 1; n <= 34; n += 3) add([n, n + 1, n + 2], 'Street ' + n + '-' + (n + 2));
    add([0, 1, 2], 'Trio 0/1/2'); add([0, 2, 3], 'Trio 0/2/3');
    // corners
    for (let n = 1; n <= 32; n++) if (n % 3 !== 0) add([n, n + 1, n + 3, n + 4], 'Corner ' + n + '/' + (n + 1) + '/' + (n + 3) + '/' + (n + 4));
    add([0, 1, 2, 3], 'First Four 0/1/2/3');
    // six lines
    for (let n = 1; n <= 31; n += 3) add([n, n + 1, n + 2, n + 3, n + 4, n + 5], 'Six Line ' + n + '-' + (n + 5));
    const range = (a, b) => { const r = []; for (let i = a; i <= b; i++) r.push(i); return r; };
    add(range(1, 12), 'Dozen 1st 12'); add(range(13, 24), 'Dozen 2nd 12'); add(range(25, 36), 'Dozen 3rd 12');
    add(range(1, 36).filter(n => n % 3 === 1), 'Column 1'); add(range(1, 36).filter(n => n % 3 === 2), 'Column 2'); add(range(1, 36).filter(n => n % 3 === 0), 'Column 3');
    add(range(1, 18), 'Low 1-18'); add(range(19, 36), 'High 19-36');
    add(range(1, 36).filter(n => n % 2 === 0), 'Even'); add(range(1, 36).filter(n => n % 2 === 1), 'Odd');
    add(range(1, 36).filter(n => REDS.has(n)), 'Red'); add(range(1, 36).filter(n => !REDS.has(n)), 'Black');
    return bets;
  }
  function rouReturn(nums, stake, result) { return nums.includes(result) ? stake * (rouPayout(nums.length) + 1) : 0; }

  /* ============================================================
     POKER HAND EVALUATION (best 5 of 5–7 cards)
     Score = category * 16^5 + tiebreak ranks (higher is better)
     ============================================================ */
  const HAND_NAMES = ['High Card', 'One Pair', 'Two Pair', 'Three of a Kind', 'Straight', 'Flush', 'Full House', 'Four of a Kind', 'Straight Flush'];
  function enc(cat, ks) { let v = cat; for (let i = 0; i < 5; i++) v = v * 16 + (ks[i] || 0); return v; }
  function straightHigh(rankMask) { // rankMask bit r set for rank r (2..14); ace also counts as 1
    let m = rankMask; if (m & (1 << 14)) m |= 2;
    for (let hi = 14; hi >= 5; hi--) {
      const need = (0x1F << (hi - 4));
      if ((m & need) === need) return hi;
    }
    return 0;
  }
  function evaluate(cards) {
    const cnt = new Array(15).fill(0), suitMask = [0, 0, 0, 0], suitCnt = [0, 0, 0, 0];
    let mask = 0;
    for (const c of cards) { cnt[c.r]++; suitMask[c.s] |= (1 << c.r); suitCnt[c.s]++; mask |= (1 << c.r); }
    let flushSuit = -1;
    for (let s = 0; s < 4; s++) if (suitCnt[s] >= 5) flushSuit = s;
    if (flushSuit >= 0) {
      const sh = straightHigh(suitMask[flushSuit]);
      if (sh) return { score: enc(8, [sh]), cat: 8, ranks: [sh] };
    }
    const quads = [], trips = [], pairs = [], singles = [];
    for (let r = 14; r >= 2; r--) {
      if (cnt[r] === 4) quads.push(r); else if (cnt[r] === 3) trips.push(r);
      else if (cnt[r] === 2) pairs.push(r); else if (cnt[r] === 1) singles.push(r);
    }
    if (quads.length) {
      const q = quads[0];
      let k = 0; for (let r = 14; r >= 2; r--) if (r !== q && cnt[r] > 0) { k = r; break; }
      return { score: enc(7, [q, k]), cat: 7, ranks: [q, k] };
    }
    if (trips.length && (trips.length >= 2 || pairs.length)) {
      const t = trips[0];
      const p = Math.max(trips.length >= 2 ? trips[1] : 0, pairs.length ? pairs[0] : 0);
      return { score: enc(6, [t, p]), cat: 6, ranks: [t, p] };
    }
    if (flushSuit >= 0) {
      const ks = []; for (let r = 14; r >= 2 && ks.length < 5; r--) if (suitMask[flushSuit] & (1 << r)) ks.push(r);
      return { score: enc(5, ks), cat: 5, ranks: ks };
    }
    const sh = straightHigh(mask);
    if (sh) return { score: enc(4, [sh]), cat: 4, ranks: [sh] };
    const kick = (excl, n) => { const k = []; for (let r = 14; r >= 2 && k.length < n; r--) if (cnt[r] > 0 && !excl.includes(r)) k.push(r); return k; };
    if (trips.length) { const t = trips[0]; const ks = [t].concat(kick([t], 2)); return { score: enc(3, ks), cat: 3, ranks: ks }; }
    if (pairs.length >= 2) { const a = pairs[0], b = pairs[1]; const ks = [a, b].concat(kick([a, b], 1)); return { score: enc(2, ks), cat: 2, ranks: ks }; }
    if (pairs.length === 1) { const a = pairs[0]; const ks = [a].concat(kick([a], 3)); return { score: enc(1, ks), cat: 1, ranks: ks }; }
    const ks = kick([], 5);
    return { score: enc(0, ks), cat: 0, ranks: ks };
  }
  function handName(ev) {
    const r = ev.ranks;
    switch (ev.cat) {
      case 8: return r[0] === 14 ? 'Royal Flush' : 'Straight Flush, ' + RANK_NAME[r[0]] + ' high';
      case 7: return 'Four of a Kind, ' + RANK_PLURAL[r[0]];
      case 6: return 'Full House, ' + RANK_PLURAL[r[0]] + ' full of ' + RANK_PLURAL[r[1]];
      case 5: return 'Flush, ' + RANK_NAME[r[0]] + ' high';
      case 4: return 'Straight, ' + RANK_NAME[r[0]] + ' high';
      case 3: return 'Three of a Kind, ' + RANK_PLURAL[r[0]];
      case 2: return 'Two Pair, ' + RANK_PLURAL[r[0]] + ' and ' + RANK_PLURAL[r[1]];
      case 1: return 'Pair of ' + RANK_PLURAL[r[0]];
      default: return RANK_NAME[r[0]] + ' high';
    }
  }

  /* ---------- Video Poker: Jacks or Better (9/6 full pay) ---------- */
  const VP_TABLE = [
    { key: 'royal', name: 'Royal Flush', pays: [250, 500, 750, 1000, 4000] },
    { key: 'sf', name: 'Straight Flush', pays: [50, 100, 150, 200, 250] },
    { key: 'quads', name: 'Four of a Kind', pays: [25, 50, 75, 100, 125] },
    { key: 'fh', name: 'Full House', pays: [9, 18, 27, 36, 45] },
    { key: 'flush', name: 'Flush', pays: [6, 12, 18, 24, 30] },
    { key: 'straight', name: 'Straight', pays: [4, 8, 12, 16, 20] },
    { key: 'trips', name: 'Three of a Kind', pays: [3, 6, 9, 12, 15] },
    { key: 'twopair', name: 'Two Pair', pays: [2, 4, 6, 8, 10] },
    { key: 'jacks', name: 'Jacks or Better', pays: [1, 2, 3, 4, 5] }
  ];
  function vpClassify(cards) { // returns key or null
    const ev = evaluate(cards);
    switch (ev.cat) {
      case 8: return ev.ranks[0] === 14 ? 'royal' : 'sf';
      case 7: return 'quads';
      case 6: return 'fh';
      case 5: return 'flush';
      case 4: return 'straight';
      case 3: return 'trips';
      case 2: return 'twopair';
      case 1: return ev.ranks[0] >= 11 ? 'jacks' : null;
      default: return null;
    }
  }
  function vpCoinsWon(key, coins) { // coins 1..5 -> coins returned
    if (!key) return 0;
    const row = VP_TABLE.find(x => x.key === key);
    return row.pays[coins - 1];
  }

  /* ============================================================
     TEXAS HOLD'EM — side pots and showdown
     ============================================================ */
  // players: [{contrib, folded}], scores: array (null for folded) -> list of pots
  // Each pot: {amount, eligible:[idx]}
  function buildPots(players) {
    const levels = [...new Set(players.map(p => p.contrib).filter(c => c > 0))].sort((a, b) => a - b);
    const pots = []; let prev = 0;
    for (const lvl of levels) {
      let amount = 0; const eligible = [];
      players.forEach((p, i) => {
        amount += Math.max(0, Math.min(p.contrib, lvl) - prev);
        if (!p.folded && p.contrib >= lvl) eligible.push(i);
      });
      if (amount > 0) {
        if (eligible.length === 0) { // only folded money above everyone: give to last pot
          if (pots.length) pots[pots.length - 1].amount += amount;
          else pots.push({ amount, eligible: players.map((p, i) => i).filter(i => !players[i].folded) });
        } else if (pots.length && sameSet(pots[pots.length - 1].eligible, eligible)) {
          pots[pots.length - 1].amount += amount;
        } else pots.push({ amount, eligible });
      }
      prev = lvl;
    }
    return pots;
  }
  function sameSet(a, b) { return a.length === b.length && a.every((x, i) => x === b[i]); }
  // Distribute pots. scores[i] = hand score (bigger better) for non-folded.
  // unit = smallest chip (cents). oddOrder = seat indices in order starting left of button.
  function awardPots(pots, scores, unit, oddOrder) {
    const won = {};
    const detail = [];
    for (const pot of pots) {
      let best = -1, winners = [];
      for (const i of pot.eligible) {
        if (scores[i] > best) { best = scores[i]; winners = [i]; }
        else if (scores[i] === best) winners.push(i);
      }
      const units = Math.floor(pot.amount / unit);
      const leftoverCents = pot.amount - units * unit;
      const share = Math.floor(units / winners.length);
      let rem = units - share * winners.length;
      const ordered = oddOrder.filter(i => winners.includes(i));
      for (const w of winners) won[w] = (won[w] || 0) + share * unit;
      for (const w of ordered) { if (rem <= 0) break; won[w] += unit; rem--; }
      if (leftoverCents) won[ordered[0]] += leftoverCents;
      detail.push({ amount: pot.amount, winners: winners.slice(), eligible: pot.eligible.slice() });
    }
    return { won, detail };
  }

  // Monte Carlo equity of `hole` vs `nOpp` random hands given `board`.
  function equity(hole, board, nOpp, iters) {
    const used = new Set(hole.concat(board).map(c => c.r * 4 + c.s));
    const deck = [];
    for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++) if (!used.has(r * 4 + s)) deck.push({ r, s });
    let score = 0;
    const need = 5 - board.length;
    for (let it = 0; it < iters; it++) {
      // partial shuffle
      const take = need + 2 * nOpp;
      for (let i = 0; i < take; i++) { const j = i + randInt(deck.length - i); const t = deck[i]; deck[i] = deck[j]; deck[j] = t; }
      const full = board.concat(deck.slice(0, need));
      const mine = evaluate(hole.concat(full)).score;
      let bestOpp = -1, ties = 0;
      let lost = false;
      for (let o = 0; o < nOpp; o++) {
        const os = evaluate([deck[need + 2 * o], deck[need + 2 * o + 1]].concat(full)).score;
        if (os > mine) { lost = true; break; }
        if (os === mine) ties++;
        if (os > bestOpp) bestOpp = os;
      }
      if (!lost) score += ties ? 1 / (ties + 1) : 1;
    }
    return score / iters;
  }

  /* ---------- Hold'em hand state machine (No-Limit) ----------
     seats: [{name, stack, isHuman}] (all with stack >= bigBlind)
     Amounts in cents. Drives betting; UI asks whose turn, legal actions.
  */
  class HoldemHand {
    constructor(seats, button, sb, bb, deck) {
      this.n = seats.length; this.sb = sb; this.bb = bb; this.button = button;
      this.deck = deck || shuffle(makeDeck(1)); this.dp = 0;
      this.board = []; this.street = 0; // 0 preflop,1 flop,2 turn,3 river,4 showdown
      this.p = seats.map((s, i) => ({ seat: i, name: s.name, stack: s.stack, startStack: s.stack, bet: 0, contrib: 0, folded: false, allIn: false, acted: false, toAct: false, hole: [], lastAction: '' }));
      this.log = []; this.finished = false;
    }
    next(i) { return (i + 1) % this.n; }
    start() {
      for (let k = 0; k < 2; k++) for (let i = 1; i <= this.n; i++) this.p[(this.button + i) % this.n].hole.push(this.deck[this.dp++]);
      const sbI = this.n === 2 ? this.button : this.next(this.button);
      const bbI = this.next(sbI);
      this.sbI = sbI; this.bbI = bbI;
      this._post(sbI, this.sb, 'SB'); this._post(bbI, this.bb, 'BB');
      this.currentBet = this.bb; this.minRaise = this.bb;
      for (const q of this.p) { q.toAct = !q.allIn; q.acted = false; }
      this.turn = this.next(bbI);
      this._advanceTurn(true);
    }
    _post(i, amt, label) {
      const q = this.p[i]; const a = Math.min(amt, q.stack);
      q.stack -= a; q.bet += a; q.contrib += a; if (q.stack === 0) q.allIn = true;
      q.lastAction = label + ' ' + a;
      this.log.push({ seat: i, action: label.toLowerCase(), amount: a });
    }
    activeCount() { return this.p.filter(q => !q.folded).length; }
    canActCount() { return this.p.filter(q => !q.folded && !q.allIn).length; }
    pot() { return this.p.reduce((s, q) => s + q.contrib, 0); }
    legal() { // for player whose turn it is
      const q = this.p[this.turn];
      const toCall = Math.min(this.currentBet - q.bet, q.stack);
      const maxTo = q.bet + q.stack; // all-in total bet
      const canRaise = !q.acted && maxTo > this.currentBet && this.p.some((o, i) => i !== this.turn && !o.folded && !o.allIn);
      let minTo = this.currentBet + this.minRaise; if (minTo > maxTo) minTo = maxTo;
      return { toCall, canCheck: toCall === 0, canRaise, minTo, maxTo, currentBet: this.currentBet };
    }
    act(action, amountTo) { // action: fold|check|call|raise (amountTo = total bet this street)
      if (this.finished) throw new Error('hand finished');
      const i = this.turn, q = this.p[i], L = this.legal();
      const contribBefore = q.contrib;
      if (action === 'fold') { q.folded = true; q.lastAction = 'Fold'; }
      else if (action === 'check') { if (!L.canCheck) throw new Error('cannot check'); q.lastAction = 'Check'; }
      else if (action === 'call') {
        if (L.toCall <= 0) throw new Error('nothing to call');
        q.stack -= L.toCall; q.bet += L.toCall; q.contrib += L.toCall; if (q.stack === 0) q.allIn = true;
        q.lastAction = q.allIn ? 'All-in' : 'Call';
      } else if (action === 'raise') {
        if (!L.canRaise) throw new Error('cannot raise');
        amountTo = Math.round(amountTo);
        if (amountTo > L.maxTo) amountTo = L.maxTo;
        if (amountTo < L.minTo) throw new Error('raise too small');
        const add = amountTo - q.bet;
        const raiseSize = amountTo - this.currentBet;
        q.stack -= add; q.bet = amountTo; q.contrib += add; if (q.stack === 0) q.allIn = true;
        const full = raiseSize >= this.minRaise;
        const wasBet = this.currentBet === 0;
        this.currentBet = amountTo;
        if (full) {
          this.minRaise = raiseSize;
          for (const o of this.p) if (o !== q && !o.folded && !o.allIn) { o.acted = false; o.toAct = true; }
        } else {
          for (const o of this.p) if (o !== q && !o.folded && !o.allIn && o.bet < this.currentBet) o.toAct = true;
        }
        q.lastAction = q.allIn ? 'All-in' : (wasBet ? 'Bet' : 'Raise');
      } else throw new Error('bad action');
      q.acted = true; q.toAct = false;
      this.lastAct = { seat: i, label: q.lastAction, bet: q.bet, delta: q.contrib - contribBefore };
      this.log.push({ seat: i, action, amount: q.bet, street: this.street });
      this.turn = this.next(i);
      this._advanceTurn(false);
    }
    _advanceTurn() {
      if (this.activeCount() === 1) return this._finishHand();
      // find next player needing action
      for (let k = 0; k < this.n; k++) {
        const j = (this.turn + k) % this.n, o = this.p[j];
        if (!o.folded && !o.allIn && (o.toAct || o.bet < this.currentBet)) {
          // a player alone (everyone else all-in) who already matched needs no action
          this.turn = j; return;
        }
      }
      this._endStreet();
    }
    _endStreet() {
      for (const q of this.p) { q.bet = 0; q.acted = false; q.toAct = false; }
      this.currentBet = 0; this.minRaise = this.bb;
      if (this.street === 3) return this._finishHand();
      this.street++;
      this.dp++; // burn
      if (this.street === 1) { this.board.push(this.deck[this.dp++], this.deck[this.dp++], this.deck[this.dp++]); }
      else this.board.push(this.deck[this.dp++]);
      if (this.canActCount() <= 1) { this.allInRunout = true; return this._endStreet(); }
      for (const q of this.p) { if (!q.folded && !q.allIn) { q.toAct = true; q.lastAction = ''; } }
      this.turn = this.next(this.button);
      this._advanceTurn();
    }
    _finishHand() {
      this.finished = true; this.street = 4;
      const contenders = this.p.filter(q => !q.folded);
      const scores = this.p.map(q => null);
      this.showdown = contenders.length > 1;
      for (const q of contenders) {
        if (this.showdown) { const ev = evaluate(q.hole.concat(this.board)); q.eval = ev; scores[q.seat] = ev.score; }
        else scores[q.seat] = 0;
      }
      const pots = buildPots(this.p);
      const order = []; for (let k = 1; k <= this.n; k++) order.push((this.button + k) % this.n);
      const res = awardPots(pots, scores, 100, order);
      this.pots = pots; this.potDetail = res.detail; this.won = res.won;
      for (const q of this.p) q.stack += (res.won[q.seat] || 0);
    }
    toCallFor(i) { const q = this.p[i]; return Math.min(this.currentBet - q.bet, q.stack); }
  }

  /* ---------- Bot decision ---------- */
  // style: {tight: 0..1, aggr: 0..1, bluff: 0..1}
  function botDecide(hand, style) {
    const i = hand.turn, q = hand.p[i], L = hand.legal();
    const opps = hand.p.filter(o => !o.folded && o !== q).length;
    const eq = equity(q.hole, hand.board, Math.max(1, opps), hand.street === 0 ? 350 : 450);
    const fair = 1 / (opps + 1);
    const strength = eq / fair; // 1 = average hand
    const pot = hand.pot();
    const potOdds = L.toCall > 0 ? L.toCall / (pot + L.toCall) : 0;
    const r = Math.random();
    const bb = hand.bb;
    const roundTo = (x) => Math.max(bb, Math.round(x / 100) * 100);
    const raiseTo = (mult) => {
      let target;
      if (hand.street === 0) target = Math.max(hand.currentBet * (2.5 + mult), 3 * bb);
      else target = hand.currentBet + Math.max(bb, (pot + L.toCall) * (0.45 + 0.4 * mult));
      target = roundTo(target);
      if (target < L.minTo) target = L.minTo;
      if (target > L.maxTo) target = L.maxTo;
      // if nearly all-in, just go all-in
      if (L.maxTo - target < bb * 2) target = L.maxTo;
      return target;
    };
    const tightAdj = 0.85 + style.tight * 0.35;
    const raiseBar = (hand.street === 0 ? 1.55 : 1.45) * tightAdj;
    const callMargin = 0.02 + style.tight * 0.06;
    // Strong: raise (sometimes slowplay)
    if (L.canRaise && strength >= raiseBar && r < 0.55 + style.aggr * 0.4) {
      const big = strength > raiseBar * 1.35 ? 1 : 0;
      return { action: 'raise', amount: raiseTo(big ? 0.9 : 0.3 * Math.random()) };
    }
    // Bluff / semi-bluff when checked to
    if (L.canCheck) {
      if (L.canRaise && r < style.bluff * 0.25 && hand.street > 0) return { action: 'raise', amount: raiseTo(0.1) };
      if (L.canRaise && strength > 1.15 * tightAdj && r < 0.35 + style.aggr * 0.3) return { action: 'raise', amount: raiseTo(0) };
      return { action: 'check' };
    }
    // Facing a bet
    const committed = L.toCall >= q.stack;
    let need = potOdds + callMargin;
    if (committed) need += 0.05 + style.tight * 0.05;
    if (hand.street === 0 && L.toCall <= bb && strength > 0.8 / tightAdj) return { action: 'call' };
    if (eq >= need) return { action: 'call' };
    if (L.canRaise && r < style.bluff * 0.06) return { action: 'raise', amount: raiseTo(0.2) };
    return { action: 'fold' };
  }

  /* ============================================================
     SLOT MACHINE — 5 reels x 3 rows, 10 fixed paylines
     ============================================================ */
  // Symbols: 0 cherry,1 lemon,2 orange,3 grapes,4 bell,5 melon,6 seven,7 wild star,8 scatter diamond
  const SLOT_SYMBOLS = [
    { key: 'cherry', glyph: '🍒' }, { key: 'lemon', glyph: '🍋' }, { key: 'orange', glyph: '🍊' },
    { key: 'grapes', glyph: '🍇' }, { key: 'bell', glyph: '🔔' }, { key: 'melon', glyph: '🍉' },
    { key: 'seven', glyph: '7' }, { key: 'wild', glyph: 'WILD' }, { key: 'scatter', glyph: '💎' }
  ];
  const WILD = 7, SCATTER = 8;
  // line pays (multiplier of line bet) for 3,4,5 in a row from the left
  const SLOT_PAYS = {
    0: [8, 30, 100], 1: [8, 25, 100], 2: [12, 40, 125], 3: [15, 50, 150],
    4: [25, 80, 250], 5: [30, 125, 400], 6: [60, 250, 1250], 7: [80, 400, 2500]
  };
  // scatter pays (multiplier of TOTAL bet) for 3,4,5 anywhere
  const SCATTER_PAYS = { 3: 5, 4: 20, 5: 200 };
  const PAYLINES = [
    [1, 1, 1, 1, 1], [0, 0, 0, 0, 0], [2, 2, 2, 2, 2], [0, 1, 2, 1, 0], [2, 1, 0, 1, 2],
    [0, 0, 1, 2, 2], [2, 2, 1, 0, 0], [1, 0, 0, 0, 1], [1, 2, 2, 2, 1], [0, 1, 0, 1, 0]
  ];
  function buildStrip(counts) {
    // spread symbols evenly through the strip
    const items = [];
    counts.forEach((c, sym) => { for (let k = 0; k < c; k++) items.push({ sym, key: (k + 0.5) / c + sym * 1e-3 }); });
    items.sort((a, b) => a.key - b.key);
    return items.map(x => x.sym);
  }
  //           cherry lemon orange grapes bell melon seven wild scatter
  const REEL_COUNTS = [
    [6, 6, 5, 4, 3, 2, 2, 1, 1],
    [6, 6, 5, 4, 3, 2, 2, 1, 1],
    [6, 6, 5, 4, 3, 2, 2, 1, 1],
    [6, 6, 5, 4, 3, 2, 2, 1, 1],
    [6, 6, 5, 4, 3, 2, 2, 1, 1]
  ];
  const REELS = REEL_COUNTS.map(buildStrip);
  function slotWindow(stops) { // returns grid[reel][row]
    return stops.map((st, r) => { const s = REELS[r]; return [s[st % s.length], s[(st + 1) % s.length], s[(st + 2) % s.length]]; });
  }
  function slotSpinStops() { return REELS.map(s => randInt(s.length)); }
  function lineWin(syms) { // syms: 5 symbols along line -> {mult, sym, count}
    // wild-only run
    let w = 0; while (w < 5 && syms[w] === WILD) w++;
    const wildPay = w >= 3 ? SLOT_PAYS[WILD][w - 3] : 0;
    // first non-wild symbol
    let best = { mult: wildPay, sym: WILD, count: w };
    if (w < 5) {
      const target = syms[w];
      if (target !== SCATTER) {
        let c = w; while (c < 5 && (syms[c] === target || syms[c] === WILD)) c++;
        if (c >= 3) { const m = SLOT_PAYS[target][c - 3]; if (m > best.mult) best = { mult: m, sym: target, count: c }; }
      }
    }
    if (best.mult === 0) return null;
    return best;
  }
  function slotEvaluate(grid, totalBet) { // totalBet cents, 10 lines
    const lineBet = totalBet / 10;
    const wins = []; let total = 0;
    PAYLINES.forEach((line, li) => {
      const syms = line.map((row, reel) => grid[reel][row]);
      const lw = lineWin(syms);
      if (lw) { const amt = lw.mult * lineBet; wins.push({ line: li, sym: lw.sym, count: lw.count, amount: amt, mult: lw.mult }); total += amt; }
    });
    let scat = 0; const scatPos = [];
    grid.forEach((col, reel) => col.forEach((s, row) => { if (s === SCATTER) { scat++; scatPos.push([reel, row]); } }));
    let scatterWin = 0;
    if (scat >= 3) { scatterWin = SCATTER_PAYS[Math.min(scat, 5)] * totalBet; total += scatterWin; }
    return { wins, total: Math.round(total), scatter: scat, scatterWin, scatPos };
  }

  /* ============================================================
     RIDE THE BUS — 4 guesses, 5% house edge on every step.
     ============================================================ */
  const BUS_EDGE = 0.95;
  // known: cards already dealt this round (also removed from the deck)
  function busWinProb(step, guess, known) {
    const used = new Set(known.map(c => c.r * 4 + c.s));
    let win = 0, tot = 0;
    for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++) {
      if (used.has(r * 4 + s)) continue;
      tot++;
      if (busWins(step, guess, { r, s }, known)) win++;
    }
    return win / tot;
  }
  function busWins(step, guess, c, known) {
    switch (step) {
      case 0: return guess === 'red' ? isRed(c) : !isRed(c);
      case 1: return guess === 'higher' ? c.r > known[0].r : c.r < known[0].r;
      case 2: {
        const lo = Math.min(known[0].r, known[1].r), hi = Math.max(known[0].r, known[1].r);
        return guess === 'inside' ? (c.r > lo && c.r < hi) : (c.r < lo || c.r > hi);
      }
      case 3: return c.s === guess;
    }
    return false;
  }
  function busMultiplier(p) { // p = win probability; returns multiplier with 2 decimals
    if (p <= 0) return 0;
    return Math.max(1.01, Math.floor(BUS_EDGE / p * 100) / 100);
  }

  /* ---------------- KENO ----------------
     80 numbers, 20 are drawn. Pick 1-10 spots. Pays are "for 1" (total returned per $1 bet, stake included). */
  const KENO_PAYS = {
    1: { 1: 3.7 },
    2: { 2: 15 },
    3: { 2: 2, 3: 47 },
    4: { 2: 1, 3: 6, 4: 150 },
    5: { 3: 3, 4: 16, 5: 750 },
    6: { 3: 2, 4: 8, 5: 75, 6: 1600 },
    7: { 3: 1, 4: 4, 5: 20, 6: 350, 7: 5000 },
    8: { 4: 2, 5: 15, 6: 80, 7: 1500, 8: 10000 },
    9: { 4: 1, 5: 6, 6: 40, 7: 400, 8: 4000, 9: 10000 },
    10: { 0: 3, 5: 2, 6: 25, 7: 150, 8: 1000, 9: 5000, 10: 10000 }
  };
  function choose(n, k) { if (k < 0 || k > n) return 0; let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return r; }
  function kenoHitProb(spots, hits) { return choose(20, hits) * choose(60, spots - hits) / choose(80, spots); }
  function kenoRTP(spots) { let r = 0; const t = KENO_PAYS[spots]; for (const h in t) r += kenoHitProb(spots, +h) * t[h]; return r; }
  function kenoDraw() { // 20 different numbers from 1..80, in draw order
    const all = []; for (let i = 1; i <= 80; i++) all.push(i);
    for (let i = 0; i < 20; i++) { const j = i + randInt(80 - i); const t = all[i]; all[i] = all[j]; all[j] = t; }
    return all.slice(0, 20);
  }
  function kenoHits(picks, drawn) { const d = new Set(drawn); let h = 0; for (const p of picks) if (d.has(p)) h++; return h; }
  function kenoMultiplier(spots, hits) { const t = KENO_PAYS[spots]; return (t && t[hits]) || 0; }
  function kenoReturn(bet, picks, drawn) { return Math.round(bet * kenoMultiplier(picks.length, kenoHits(picks, drawn))); }

  /* ---------------- MONEY WHEEL (Big Six) ----------------
     54 equal segments: $1 x24, $2 x15, $5 x7, $10 x4, $20 x2, Joker x1, Casino logo x1. */
  const MW_SEGMENTS = ['joker', '1', '2', '5', '1', '2', '1', '10', '1', '2', '1', '5', '1', '2', '20', '1', '2', '1', '5', '1', '2', '1', '10', '2', '1', '5', '1',
    'logo', '2', '1', '2', '1', '10', '1', '2', '1', '5', '1', '2', '1', '20', '2', '1', '5', '1', '2', '1', '10', '1', '2', '1', '5', '2', '1'];
  const MW_PAYS = { '1': 1, '2': 2, '5': 5, '10': 10, '20': 20, joker: 40, logo: 40 }; // "to 1"
  const MW_TYPES = ['1', '2', '5', '10', '20', 'joker', 'logo'];
  function mwSpin() { return randInt(MW_SEGMENTS.length); } // index of the winning segment
  function mwReturn(type, bet, segIndex) { return MW_SEGMENTS[segIndex] === type ? bet * (MW_PAYS[type] + 1) : 0; }
  function mwEdge(type) { const n = MW_SEGMENTS.filter(s => s === type).length; return 1 - n * (MW_PAYS[type] + 1) / MW_SEGMENTS.length; }

  /* ---------------- SCRATCH CARDS ----------------
     Like real tickets, the prize is decided first (from a fixed prize table per 1,000,000 tickets),
     then the ticket is "printed" so that it shows exactly that prize. All amounts in cents. */
  const D = 100; // $1
  const SCRATCH = [
    { id: 'clover', name: 'Lucky Clover', price: 1 * D, kind: 'match3', color: '#22a35a',
      blurb: 'Match 3 amounts, win that amount.',
      amounts: [1, 2, 4, 10, 20, 50, 500].map(x => x * D),
      prizes: [[1 * D, 200000], [2 * D, 100000], [4 * D, 20000], [10 * D, 6667], [20 * D, 2500], [50 * D, 400], [500 * D, 20]] },
    { id: 'sevens', name: 'Hot 7s', price: 2 * D, kind: 'symbol', color: '#e62e2d',
      blurb: 'Find a 7, win the prize under it.', cells: 10, maxParts: 3,
      amounts: [2, 4, 5, 10, 20, 50, 100, 1000].map(x => x * D),
      prizes: [[2 * D, 170000], [4 * D, 80000], [5 * D, 40000], [10 * D, 22000], [20 * D, 6000], [50 * D, 1000], [100 * D, 300], [1000 * D, 15]] },
    { id: 'treasure', name: 'Treasure Hunt', price: 3 * D, kind: 'line', color: '#1e6fd9',
      blurb: '3 of the same treasure in a row, column or diagonal wins.',
      legend: [['🪙', 3 * D], ['💍', 6 * D], ['🗝️', 15 * D], ['👑', 30 * D], ['💎', 300 * D], ['🏆', 3000 * D]], filler: '☠️',
      prizes: [[3 * D, 200000], [6 * D, 100000], [15 * D, 30000], [30 * D, 6000], [300 * D, 400], [3000 * D, 6]] },
    { id: 'bj21', name: 'Blackjack 21', price: 5 * D, kind: 'hands', color: '#111',
      blurb: 'Beat the dealer\'s total in any hand, win that hand\'s prize.', cells: 4, maxParts: 3,
      amounts: [5, 10, 20, 25, 50, 100, 500, 5000].map(x => x * D),
      prizes: [[5 * D, 180000], [10 * D, 90000], [15 * D, 30000], [20 * D, 20000], [50 * D, 8000], [100 * D, 2500], [500 * D, 100], [5000 * D, 8]] },
    { id: 'numbers', name: 'Lucky Numbers', price: 10 * D, kind: 'numbers', color: '#9b4dff',
      blurb: 'Match any of your numbers to a winning number, win the prize.', winCount: 4, cells: 12, maxN: 40, maxParts: 3,
      amounts: [10, 20, 25, 50, 100, 200, 500, 1000, 20000].map(x => x * D),
      prizes: [[10 * D, 180000], [20 * D, 100000], [30 * D, 30000], [50 * D, 20000], [100 * D, 7000], [200 * D, 1500], [500 * D, 300], [1000 * D, 50], [20000 * D, 3]] },
    { id: 'gold', name: 'Gold Rush Millions', price: 20 * D, kind: 'numbers', color: '#ff8a1f', star: true,
      blurb: 'Match a winning number or find a 💰 to win. Top prize $100,000!', winCount: 5, cells: 20, maxN: 60, maxParts: 3,
      amounts: [20, 25, 40, 50, 100, 200, 500, 1000, 5000, 100000].map(x => x * D),
      prizes: [[20 * D, 200000], [40 * D, 100000], [50 * D, 40000], [100 * D, 20000], [200 * D, 6000], [500 * D, 1400], [1000 * D, 300], [5000 * D, 20], [100000 * D, 1]] }
  ];
  const SCRATCH_RUN = 1000000;
  function scratchStats(def) { // exact payback and overall odds of the prize table
    let paid = 0, wins = 0;
    for (const [p, n] of def.prizes) { paid += p * n; wins += n; }
    return { rtp: paid / (def.price * SCRATCH_RUN), oddsAny: SCRATCH_RUN / wins };
  }
  function pick(a) { return a[randInt(a.length)]; }
  function scratchSplits(def, prize) { // all ways to show the prize with 1..maxParts amounts (sorted, no duplicates)
    const A = def.amounts, max = def.maxParts || 1, out = [];
    (function rec(start, left, parts) {
      if (left === 0) { out.push(parts.slice()); return; }
      if (parts.length >= max) return;
      for (let i = start; i < A.length; i++) if (A[i] <= left) { parts.push(A[i]); rec(i, left - A[i], parts); parts.pop(); }
    })(0, prize, []);
    return out;
  }
  function samplePrize(def) {
    let r = randInt(SCRATCH_RUN);
    for (const [p, n] of def.prizes) { if (r < n) return p; r -= n; }
    return 0;
  }
  const SC_LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  const HOT_SYMS = ['🍒', '🔔', '🍋', '🍀', '⭐', '🍉'];
  function scratchPrint(def, prize) {
    const t = { id: def.id, prize };
    if (def.kind === 'match3') {
      const cells = [], cnt = new Map();
      if (prize) { for (let i = 0; i < 3; i++) cells.push(prize); cnt.set(prize, 3); }
      while (cells.length < 9) {
        const a = pick(def.amounts);
        if (a === prize || (cnt.get(a) || 0) >= 2) continue;
        cnt.set(a, (cnt.get(a) || 0) + 1); cells.push(a);
      }
      t.cells = shuffle(cells);
    } else if (def.kind === 'symbol') {
      const parts = prize ? pick(scratchSplits(def, prize)) : [];
      const cells = parts.map(a => ({ sym: '7', amt: a }));
      while (cells.length < def.cells) cells.push({ sym: pick(HOT_SYMS), amt: pick(def.amounts) });
      t.cells = shuffle(cells);
    } else if (def.kind === 'line') {
      const syms = def.legend.map(l => l[0]).concat(def.filler);
      const win = prize ? def.legend.find(l => l[1] === prize)[0] : null;
      for (;;) {
        const cells = [];
        for (let i = 0; i < 9; i++) cells.push(pick(syms));
        let line = null;
        if (win) { line = pick(SC_LINES); for (const i of line) cells[i] = win; }
        const full = SC_LINES.filter(L => cells[L[0]] === cells[L[1]] && cells[L[1]] === cells[L[2]]);
        if (full.length === (win ? 1 : 0)) { t.cells = cells; break; }
      }
    } else if (def.kind === 'hands') {
      const parts = prize ? pick(scratchSplits(def, prize)) : [];
      const cells = parts.map(a => { const dealer = 17 + randInt(4); return { you: dealer + 1 + randInt(21 - dealer), dealer, amt: a }; });
      while (cells.length < def.cells) { const you = 12 + randInt(9); const lo = Math.max(17, you + 1); cells.push({ you, dealer: lo + randInt(22 - lo), amt: pick(def.amounts) }); }
      t.cells = shuffle(cells);
    } else if (def.kind === 'numbers') {
      const nums = []; for (let i = 1; i <= def.maxN; i++) nums.push(i);
      const sh = shuffle(nums);
      t.win = sh.slice(0, def.winCount).sort((a, b) => a - b);
      const others = sh.slice(def.winCount);
      const parts = prize ? pick(scratchSplits(def, prize)) : [];
      const winPool = shuffle(t.win.slice());
      const cells = parts.map((a, i) => (def.star && randInt(3) === 0) ? { star: true, amt: a } : { num: winPool[i], amt: a });
      let o = 0;
      while (cells.length < def.cells) cells.push({ num: others[o++], amt: pick(def.amounts) });
      t.cells = shuffle(cells);
    }
    return t;
  }
  function scratchBuy(def) { return scratchPrint(def, samplePrize(def)); }
  // Works out the prize only from what the ticket shows, the way a player reads it.
  function scratchEvaluate(def, t) {
    let won = 0;
    if (def.kind === 'match3') {
      const cnt = new Map(); t.cells.forEach(a => cnt.set(a, (cnt.get(a) || 0) + 1));
      cnt.forEach((n, a) => { if (n >= 3) won += a; });
    } else if (def.kind === 'symbol') {
      t.cells.forEach(c => { if (c.sym === '7') won += c.amt; });
    } else if (def.kind === 'line') {
      for (const L of SC_LINES) {
        const s = t.cells[L[0]];
        if (s === t.cells[L[1]] && s === t.cells[L[2]]) { const l = def.legend.find(x => x[0] === s); if (l) won += l[1]; }
      }
    } else if (def.kind === 'hands') {
      t.cells.forEach(c => { if (c.you > c.dealer) won += c.amt; });
    } else if (def.kind === 'numbers') {
      t.cells.forEach(c => { if (c.star || t.win.indexOf(c.num) >= 0) won += c.amt; });
    }
    return won;
  }
  // Which cells are winning ones (for highlighting).
  function scratchWinningCells(def, t) {
    const w = new Set();
    if (def.kind === 'match3') { const cnt = new Map(); t.cells.forEach(a => cnt.set(a, (cnt.get(a) || 0) + 1)); t.cells.forEach((a, i) => { if (cnt.get(a) >= 3) w.add(i); }); }
    else if (def.kind === 'symbol') t.cells.forEach((c, i) => { if (c.sym === '7') w.add(i); });
    else if (def.kind === 'line') for (const L of SC_LINES) { const s = t.cells[L[0]]; if (s === t.cells[L[1]] && s === t.cells[L[2]] && def.legend.some(x => x[0] === s)) L.forEach(i => w.add(i)); }
    else if (def.kind === 'hands') t.cells.forEach((c, i) => { if (c.you > c.dealer) w.add(i); });
    else if (def.kind === 'numbers') t.cells.forEach((c, i) => { if (c.star || t.win.indexOf(c.num) >= 0) w.add(i); });
    return w;
  }

  return {
    randInt, shuffle, makeDeck, Shoe, SUITS, SUIT_NAMES, RANK_LABEL, RANK_NAME, isRed,
    bjCardValue, hiLo, bjTotal, bjIsNatural, BlackjackRound,
    bacValue, bacTotal, bankerDraws, playBaccarat, baccaratReturn, BAC_PAYS,
    WHEEL, REDS, rouColor, rouPayout, rouSpin, rouAllBets, rouReturn,
    evaluate, handName, HAND_NAMES, VP_TABLE, vpClassify, vpCoinsWon,
    buildPots, awardPots, equity, HoldemHand, botDecide,
    SLOT_SYMBOLS, SLOT_PAYS, SCATTER_PAYS, PAYLINES, REELS, WILD, SCATTER, slotWindow, slotSpinStops, slotEvaluate, lineWin,
    busWinProb, busWins, busMultiplier, BUS_EDGE,
    KENO_PAYS, kenoHitProb, kenoRTP, kenoDraw, kenoHits, kenoMultiplier, kenoReturn,
    MW_SEGMENTS, MW_PAYS, MW_TYPES, mwSpin, mwReturn, mwEdge,
    SCRATCH, SCRATCH_RUN, SC_LINES, scratchStats, scratchSplits, scratchPrint, scratchBuy, scratchEvaluate, scratchWinningCells
  };
})();
if (typeof module !== 'undefined') module.exports = Engine;
