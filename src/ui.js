/* ============================================================
   CASINO UI
   ============================================================ */
(function () {
  'use strict';
  const E = Engine;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const sleep = ms => new Promise(res => setTimeout(res, ms));
  function fmt(c) {
    const neg = c < 0; c = Math.abs(Math.round(c));
    const d = Math.floor(c / 100), ce = c % 100;
    let s = '$' + d.toLocaleString('en-US');
    if (ce) s += '.' + String(ce).padStart(2, '0');
    return (neg ? '-' : '') + s;
  }

  /* ---------------- Toast & modal ---------------- */
  let toastTimer = null;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  }
  let modalDismissible = true;
  function showModal(opts) {
    const bg = $('#modal-bg');
    modalDismissible = opts.dismissible !== false;
    const btns = (opts.buttons || [{ label: 'Close', cls: '' }]);
    bg.innerHTML = '<div class="modal" role="dialog"><h2></h2><div class="mbody"></div><div class="buttons"></div></div>';
    $('h2', bg).textContent = opts.title || '';
    $('.mbody', bg).innerHTML = opts.html || '';
    const bc = $('.buttons', bg);
    btns.forEach(b => {
      const el = document.createElement('button'); el.className = 'btn ' + (b.cls || ''); el.textContent = b.label;
      el.onclick = () => { if (b.onClick && b.onClick(bg) === false) return; closeModal(true); };
      bc.appendChild(el);
    });
    bg.classList.add('show');
    if (opts.onOpen) opts.onOpen(bg);
  }
  function closeModal(force) { if (!force && !modalDismissible) return; $('#modal-bg').classList.remove('show'); $('#modal-bg').innerHTML = ''; scheduleBrokeCheck(); }

  /* ---------------- Wallet (saved in this browser) ---------------- */
  const STORE_KEY = 'goldenAceCasino.v1';
  const START = 100000; // $1,000.00
  const Wallet = {
    s: null,
    fresh() { return { balance: START, inPlay: {}, pending: {}, poker: 0, stats: { rounds: 0, wagered: 0, returned: 0, biggestWin: 0, peak: START, resets: 0 } }; },
    load() {
      let s = null;
      try { s = JSON.parse(localStorage.getItem(STORE_KEY)); } catch (e) { s = null; }
      if (!s || typeof s.balance !== 'number' || !isFinite(s.balance) || s.balance < 0) s = this.fresh();
      // Unfinished rounds: if the result was already decided (e.g. the wheel was spinning, a scratch ticket was bought)
      // the round is finished and paid. Otherwise the bet is given back.
      s.stats = Object.assign(this.fresh().stats, s.stats || {});
      const pend = (s.pending && typeof s.pending === 'object') ? s.pending : {};
      let refunded = 0, paid = 0, settled = 0;
      if (s.inPlay) for (const k in s.inPlay) {
        const staked = Math.max(0, Math.round(s.inPlay[k] || 0));
        const ret = pend[k];
        if (typeof ret === 'number' && isFinite(ret) && ret >= 0) {
          paid += Math.round(ret); settled++;
          s.stats.rounds++; s.stats.wagered += staked; s.stats.returned += Math.round(ret);
          if (ret - staked > s.stats.biggestWin) s.stats.biggestWin = Math.round(ret - staked);
        } else refunded += staked;
      }
      refunded += Math.max(0, s.poker || 0);
      s.balance = Math.round(s.balance + refunded + paid); s.inPlay = {}; s.pending = {}; s.poker = 0;
      this.s = s; this.save();
      return { refunded, paid, settled };
    },
    save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(this.s)); } catch (e) { /* storage unavailable: keep in memory */ } },
    get balance() { return this.s.balance; },
    inPlayTotal() { let t = 0; for (const k in this.s.inPlay) t += this.s.inPlay[k] || 0; return t; },
    take(game, c) {
      c = Math.round(c); if (c <= 0) return true;
      if (c > this.s.balance) { toast('Not enough money for that.'); return false; }
      this.s.balance -= c; this.s.inPlay[game] = (this.s.inPlay[game] || 0) + c; this.changed(); return true;
    },
    refund(game, c) {
      c = Math.min(Math.round(c), this.s.inPlay[game] || 0); if (c <= 0) return;
      this.s.balance += c; this.s.inPlay[game] -= c; this.changed();
    },
    decide(game, ret) { // the result of the round is known (before the animation): saved so a page reload can't undo it
      this.s.pending[game] = Math.round(ret); this.save();
    },
    settle(game, ret) { // ends a round: returns net win/loss
      ret = Math.round(ret);
      delete this.s.pending[game];
      const staked = this.s.inPlay[game] || 0;
      this.s.inPlay[game] = 0; this.s.balance += ret;
      const st = this.s.stats; st.rounds++; st.wagered += staked; st.returned += ret;
      if (ret - staked > st.biggestWin) st.biggestWin = ret - staked;
      this.changed(); return ret - staked;
    },
    pokerBuyIn(c) { c = Math.round(c); if (c > this.s.balance) { toast('Not enough money for that.'); return false; } this.s.balance -= c; this.s.poker += c; this.changed(); return true; },
    pokerSync(stack) { this.s.poker = stack; this.changed(); },
    pokerHand(net, wagered) { const st = this.s.stats; st.rounds++; if (net > st.biggestWin) st.biggestWin = net; st.wagered += wagered; st.returned += wagered + net; this.changed(); },
    pokerCashOut() { this.s.balance += this.s.poker; this.s.poker = 0; this.changed(); },
    resetHooks: [],
    reset() { const r = this.s.stats.resets + 1; this.s = this.fresh(); this.s.stats.resets = r; this.resetHooks.forEach(f => f()); this.changed(); },
    isBroke() { return this.s.balance < 100 && this.inPlayTotal() === 0 && this.s.poker === 0; },
    changed() {
      const worth = this.s.balance + this.s.poker;
      if (worth > this.s.stats.peak) this.s.stats.peak = worth;
      this.save(); renderBalance(); scheduleBrokeCheck();
    }
  };
  function renderBalance() {
    const b = $('#bal'); if (!b || !Wallet.s) return;
    b.textContent = fmt(Wallet.s.balance);
    const onTable = Wallet.inPlayTotal() + Wallet.s.poker;
    $('#onTable').textContent = onTable > 0 ? '+ ' + fmt(onTable) + ' on the table' : '';
    // how much you're up or down since your $1,000 start (chips on a table still count as yours)
    const up = upDown(), el = $('#upDown');
    if (el) {
      const txt = up > 0 ? '▲ ' + fmt(up) + ' up' : up < 0 ? '▼ ' + fmt(-up) + ' down' : '● even';
      if (el.textContent !== txt) {
        el.textContent = txt; el.className = 'updown ' + (up > 0 ? 'up' : up < 0 ? 'down' : 'even');
        el.title = up > 0 ? 'You are ' + fmt(up) + ' ahead of your ' + fmt(START) + ' start' : up < 0 ? 'You are ' + fmt(-up) + ' behind your ' + fmt(START) + ' start' : 'You are exactly at your ' + fmt(START) + ' start';
        if (upShown) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
        upShown = true;
      }
    }
  }
  let upShown = false;
  function upDown() { return Wallet.s.balance + Wallet.inPlayTotal() + Wallet.s.poker - START; }
  let brokeTimer = null;
  function scheduleBrokeCheck() { clearTimeout(brokeTimer); brokeTimer = setTimeout(checkBroke, 1400); }
  function checkBroke() {
    if (!Wallet.isBroke() || $('#modal-bg').classList.contains('show')) return;
    showModal({
      title: 'You are out of money!', dismissible: false,
      html: '<p style="font-size:17px">Your balance is ' + fmt(Wallet.s.balance) + ' — not enough for the smallest bet ($1).</p><p>Good news: this is play money. The casino gives you a fresh <b>' + fmt(START) + '</b> to start again.</p>',
      buttons: [{ label: 'Reset to ' + fmt(START), cls: 'green', onClick: () => { Wallet.reset(); toast('Fresh start: ' + fmt(START)); App.refresh(); } }]
    });
  }

  /* ---------------- Shared helpers: chips & cards ---------------- */
  const CHIPS = [1, 5, 25, 100, 500, 1000];
  let selChip = 5;
  function chipLabel(v) { return v >= 1000 ? (v / 1000) + 'K' : String(v); }
  function chipTrayHTML() {
    return '<div class="chip-tray">' + CHIPS.map(v => '<div class="chip c' + v + (v === selChip ? ' sel' : '') + '" data-chip="' + v + '" title="$' + v + ' chip — drag it onto a bet, or tap it"><span>' + chipLabel(v) + '</span></div>').join('') + '</div>';
  }
  // Keyboard: press a game button by its data-act name (only if it is there and enabled)
  function pressAct(root, name) { const b = root && root.querySelector('[data-act="' + name + '"]'); if (!b || b.disabled) return false; b.click(); return true; }
  const kbd = (k) => '<kbd>' + k + '</kbd>';
  function chipColorFor(cents) { const d = cents / 100; let best = 1; for (const v of CHIPS) if (v <= d) best = v; return best; }
  function stackHTML(cents) { if (!cents) return ''; return '<div class="chip mini c' + chipColorFor(cents) + '"></div><div class="bet-amount">' + fmt(cents) + '</div>'; }
  function cardHTML(c, o) {
    o = o || {};
    const style = o.delay ? ' style="animation-delay:' + o.delay + 'ms"' : '';
    if (!c || o.back) return '<div class="card back ' + (o.anim || '') + '"' + style + '><div class="tl"></div><div class="mid"></div><div class="br"></div></div>';
    const r = E.RANK_LABEL[c.r], s = E.SUITS[c.s];
    return '<div class="card ' + (E.isRed(c) ? 'red ' : '') + (o.anim || '') + ' ' + (o.cls || '') + '"' + style + '><div class="tl">' + r + '<i>' + s + '</i></div><div class="mid">' + s + '</div><div class="br">' + r + '<i>' + s + '</i></div></div>';
  }
  function cardText(c) { return E.RANK_LABEL[c.r] + E.SUITS[c.s]; }
  function Anim() { const seen = new Set(); return { get(k, type) { if (seen.has(k)) return ''; seen.add(k); return type || 'deal'; }, reset() { seen.clear(); } }; }
  function gameHead(title, limits) {
    return '<div class="game-head"><h2>' + title + '</h2><span class="limits">' + limits + '</span><span class="spacer"></span><button class="btn dark small" data-act="rules">📖 How to play</button></div>';
  }
  function selectChip(root, v) {
    selChip = v;
    $$('[data-chip]', root).forEach(x => x.classList.toggle('sel', +x.dataset.chip === selChip));
  }
  // delegated click handling inside a game root
  function delegate(root, handlers) {
    root.onclick = (e) => {
      const chip = e.target.closest('[data-chip]');
      if (chip && root.contains(chip)) {
        selectChip(root, +chip.dataset.chip);
        // Games with a single betting spot (Blackjack, Ride the Bus): tapping a chip bets it straight away.
        const spots = $$(DROP_SEL, root);
        if (spots.length === 1) spots[0].click();
        return;
      }
      const b = e.target.closest('[data-act]');
      if (!b || !root.contains(b) || b.disabled) return;
      const fn = handlers[b.dataset.act];
      if (fn) fn(b, e);
    };
  }

  /* ---------------- Chip drag & drop ----------------
     Drag a chip from the tray onto a betting spot to bet it (same as selecting the chip and clicking the spot).
     Drag a chip stack off a betting spot to take that bet back: the spot receives an "unbet" event. */
  const DROP_SEL = '[data-act="bet"], [data-bet]';
  const Drag = (() => {
    let d = null, suppressClick = 0;
    function spotAt(root, x, y) {
      const el = document.elementFromPoint(x, y);
      const spot = el && el.closest(DROP_SEL);
      return spot && root.contains(spot) ? spot : null;
    }
    function place(x, y) { d.ghost.style.transform = 'translate(' + (x - d.half) + 'px,' + (y - d.half) + 'px) rotate(-12deg) scale(1.12)'; }
    function setHover(spot) {
      if (spot === d.hover) return;
      if (d.hover) d.hover.classList.remove('drop-hover');
      d.hover = spot;
      if (spot) { spot.classList.add('drop-hover'); spot.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); }
    }
    function makeGhost(v, size) {
      const g = document.createElement('div');
      g.className = 'chip ghost c' + v;
      g.innerHTML = '<span>' + chipLabel(v) + '</span>';
      g.style.width = g.style.height = size + 'px';
      document.body.appendChild(g);
      return g;
    }
    function dropGhost(g) { setTimeout(() => { if (g.parentNode) g.parentNode.removeChild(g); }, 240); }
    function down(e) {
      if (d || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const root = e.target.closest && e.target.closest('main');
      if (!root) return;
      const chip = e.target.closest('[data-chip]');
      if (chip) { d = { kind: 'chip', v: +chip.dataset.chip, from: chip, root, x0: e.clientX, y0: e.clientY, id: e.pointerId }; return; }
      const spot = e.target.closest(DROP_SEL);
      const stack = spot && $('.chip.mini', spot);
      if (stack) {
        const m = stack.className.match(/\bc(\d+)\b/);
        d = { kind: 'stack', v: m ? +m[1] : 5, from: spot, stack, root, x0: e.clientX, y0: e.clientY, id: e.pointerId };
      }
    }
    function move(e) {
      if (!d || e.pointerId !== d.id) return;
      if (!d.ghost) {
        if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 7) return;
        const size = d.kind === 'chip' ? d.from.offsetWidth : 46;
        d.half = size / 2;
        d.ghost = makeGhost(d.v, size);
        document.body.classList.add('dragging');
        if (d.kind === 'stack') d.stack.classList.add('chip-gone');
      }
      e.preventDefault();
      place(e.clientX, e.clientY);
      setHover(d.kind === 'chip' ? spotAt(d.root, e.clientX, e.clientY) : null);
    }
    function flyTo(ghost, el) {
      ghost.classList.add('fly');
      if (el && el.isConnected) {
        const r = el.getBoundingClientRect(), h = parseFloat(ghost.style.width) / 2;
        ghost.style.transform = 'translate(' + (r.left + r.width / 2 - h) + 'px,' + (r.top + r.height / 2 - h) + 'px) scale(.5)';
      }
      ghost.style.opacity = '0';
      dropGhost(ghost);
    }
    function up(e) {
      if (!d || e.pointerId !== d.id) return;
      const cur = d; d = null;
      document.body.classList.remove('dragging');
      if (!cur.ghost) return; // it was a tap: the normal click handler deals with it
      suppressClick = Date.now();
      if (cur.hover) cur.hover.classList.remove('drop-hover');
      if (cur.kind === 'chip') {
        const spot = e.type === 'pointerup' ? spotAt(cur.root, e.clientX, e.clientY) : null;
        if (spot) {
          selectChip(cur.root, cur.v);
          flyTo(cur.ghost, spot);
          spot.click(); // places the bet exactly like a click with this chip selected
        } else flyTo(cur.ghost, cur.from); // dropped somewhere else: the chip goes back to the tray
      } else {
        const r = cur.from.getBoundingClientRect();
        const outside = e.type === 'pointerup' && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom);
        if (outside) {
          cur.ghost.classList.add('fly'); cur.ghost.style.opacity = '0'; dropGhost(cur.ghost);
          cur.from.dispatchEvent(new CustomEvent('unbet', { bubbles: true }));
        } else { cur.stack.classList.remove('chip-gone'); flyTo(cur.ghost, cur.stack); }
      }
    }
    function init() {
      document.addEventListener('pointerdown', down);
      document.addEventListener('pointermove', move, { passive: false });
      document.addEventListener('pointerup', up);
      document.addEventListener('pointercancel', up);
      // the browser fires a click after a drag ends; ignore it so it does not count as an extra tap
      document.addEventListener('click', e => { if (Date.now() - suppressClick < 60 && e.isTrusted) { e.stopPropagation(); e.preventDefault(); } }, true);
      document.addEventListener('dragstart', e => { if (e.target.closest && e.target.closest('.chip')) e.preventDefault(); });
    }
    return { init };
  })();

  /* ---------------- Comic "POW!" burst ---------------- */
  function esc(t) { return String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  function pow(text, sub) {
    $$('.pow').forEach(x => x.parentNode.removeChild(x));
    const el = document.createElement('div'); el.className = 'pow';
    const pts = [], n = 22;
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, r = i % 2 ? 0.62 : 1; pts.push((200 + Math.cos(a) * 195 * r).toFixed(1) + ',' + (130 + Math.sin(a) * 125 * r).toFixed(1)); }
    const fs = text.length > 10 ? 44 : 58;
    el.innerHTML = '<svg viewBox="0 0 400 260"><polygon points="' + pts.join(' ') + '" fill="#ffd400" stroke="#111" stroke-width="6" stroke-linejoin="round"/>' +
      '<text x="200" y="' + (sub ? 132 : 148) + '" text-anchor="middle" font-family="Bangers, Impact, sans-serif" font-size="' + fs + '" letter-spacing="2" fill="#e62e2d" stroke="#111" stroke-width="2.5" paint-order="stroke">' + esc(text) + '</text>' +
      (sub ? '<text x="200" y="176" text-anchor="middle" font-family="Bangers, Impact, sans-serif" font-size="30" letter-spacing="1" fill="#fff" stroke="#111" stroke-width="2" paint-order="stroke">' + esc(sub) + '</text>' : '') + '</svg>';
    document.body.appendChild(el);
    setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 2000);
  }

  /* =========================================================
     BLACKJACK
     ========================================================= */
  const Blackjack = (() => {
    const MIN = 100, MAX = 500000;
    // Deck choice (saved in this browser). The cut card goes in earlier with fewer decks, like in real casinos.
    const DECK_KEY = 'goldenAceCasino.bjDecks', DECK_OPTS = [1, 2, 4, 6, 8], PEN = { 1: 0.6, 2: 0.7, 4: 0.75, 6: 0.75, 8: 0.75 };
    let decks = 6; try { const d = +localStorage.getItem(DECK_KEY); if (DECK_OPTS.includes(d)) decks = d; } catch (e) { /* default 6 */ }
    let shoe = new E.Shoe(decks, PEN[decks]);
    let showCount = false;
    try { showCount = localStorage.getItem(DECK_KEY + '.show') === '1'; } catch (e) { /* off */ }
    let root, bet = 0, lastBet = 0, round = null, phase = 'bet', holeHidden = true, dealerShown = 0, msg = '', msgCls = '', busy = false;
    Wallet.resetHooks.push(() => { bet = 0; }); // a reset clears bets on the table
    const anim = Anim();
    const initDelay = { 'h0-0': 0, d0: 220, 'h0-1': 440, d1: 660 };
    function canLeave() { return (phase === 'bet' || phase === 'result') && !busy ? null : 'Finish this hand first.'; }
    function totalText(cards) {
      const t = E.bjTotal(cards);
      if (cards.length === 2 && t.total === 21) return 'Blackjack';
      if (t.soft && t.total < 21) return (t.total - 10) + ' / ' + t.total;
      return String(t.total);
    }
    function addChip() {
      if (busy) return;
      if (phase === 'result') newBet();
      if (phase !== 'bet') return;
      const v = selChip * 100;
      if (bet + v > MAX) return toast('Table maximum is ' + fmt(MAX) + ' per hand.');
      if (!Wallet.take('bj', v)) return;
      bet += v; render();
    }
    function clearBet() { if (phase !== 'bet' || !bet) return; Wallet.refund('bj', bet); bet = 0; render(); }
    function newBet() { phase = 'bet'; round = null; msg = ''; render(); }
    function rebet() {
      if (busy) return;
      if (phase === 'result') { round = null; phase = 'bet'; }
      if (phase !== 'bet') return;
      if (bet) Wallet.refund('bj', bet), bet = 0;
      if (!Wallet.take('bj', lastBet)) { render(); return; }
      bet = lastBet; deal();
    }
    async function deal() {
      if (phase !== 'bet' || busy) return;
      if (bet < MIN) return toast('Place a bet first: drag a chip onto the betting circle (or tap a chip).');
      busy = true;
      if (shoe.needsShuffle()) { shoe.shuffle(); toast('The dealer shuffles a fresh ' + deckWord(decks) + ' shoe. The count starts again at 0.'); }
      anim.reset(); msg = ''; msgCls = ''; holeHidden = true; dealerShown = 2;
      round = new E.BlackjackRound(shoe, bet); lastBet = bet; bet = 0;
      round.start();
      phase = 'dealing'; render();
      await sleep(1100);
      busy = false;
      afterAction();
    }
    async function afterAction() {
      if (round.phase === 'insurance') { phase = 'insurance'; msg = 'The dealer shows an Ace. Do you want insurance?'; msgCls = 'push'; render(); return; }
      if (round.phase === 'player') { phase = 'player'; render(); return; }
      phase = 'reveal'; busy = true; render();
      await sleep(450);
      holeHidden = false; render(); await sleep(750);
      while (dealerShown < round.dealer.length) { dealerShown++; render(); await sleep(750); }
      const net = Wallet.settle('bj', round.totalReturn);
      const anyBJ = round.results.some(r => r.outcome === 'blackjack');
      let m;
      if (round.dealerHasBJ) m = 'Dealer has Blackjack. ';
      else m = '';
      if (round.insuranceBet) m += round.insuranceReturn ? 'Insurance pays 2:1. ' : '';
      if (net > 0) { m += (anyBJ ? 'Blackjack! ' : '') + 'You win ' + fmt(net) + '!'; msgCls = 'win'; }
      else if (net < 0) { m += 'You lose ' + fmt(-net) + '.'; msgCls = 'lose'; }
      else { m += 'Push — you get your money back.'; msgCls = 'push'; }
      msg = m; phase = 'result'; busy = false; render();
      if (net > 0 && anyBJ) pow('BLACKJACK!', '+' + fmt(net));
      else if (net >= 2 * lastBet && net > 0) pow('KA-CHING!', '+' + fmt(net));
    }
    function act(a) {
      if (phase !== 'player' || busy) return;
      const h = round.current();
      msg = ''; msgCls = '';
      if (a === 'double' && !round.canDouble()) return;
      if (a === 'split' && !round.canSplit()) return;
      if (a === 'surrender' && !round.canSurrender()) return;
      if ((a === 'double' || a === 'split') && !Wallet.take('bj', h.bet)) return;
      round[a]();
      afterAction();
    }
    function insurance(take) {
      if (phase !== 'insurance') return;
      if (take && !Wallet.take('bj', round.insuranceCost())) return;
      round.insurance(take);
      msg = ''; msgCls = '';
      if (round.phase === 'player' && take) { msg = 'The dealer does not have Blackjack — insurance lost.'; msgCls = 'lose'; }
      else if (round.phase === 'player') { msg = 'The dealer does not have Blackjack.'; msgCls = 'push'; }
      afterAction();
    }
    /* ---- card counting (Hi-Lo) ---- */
    function deckWord(n) { return n === 1 ? 'single-deck' : n + '-deck'; }
    // Running count of the cards you have SEEN: every dealt card, except dealer cards that are still face down or not shown yet.
    function runningCount() {
      let rc = 0;
      for (let i = 0; i < shoe.pos; i++) rc += E.hiLo(shoe.cards[i]);
      if (round) round.dealer.forEach((c, i) => { if (i >= dealerShown || (i === 1 && holeHidden)) rc -= E.hiLo(c); });
      return rc;
    }
    function unseenCards() {
      let n = shoe.remaining();
      if (round) round.dealer.forEach((c, i) => { if (i >= dealerShown || (i === 1 && holeHidden)) n++; });
      return n;
    }
    function trueCount() { return runningCount() / (unseenCards() / 52); }
    const signed = (x) => (x > 0 ? '+' : '') + x;
    function setDecks(n) {
      if (!DECK_OPTS.includes(n) || busy || (phase !== 'bet' && phase !== 'result') || n === decks) return;
      decks = n; shoe = new E.Shoe(decks, PEN[decks]);
      try { localStorage.setItem(DECK_KEY, String(n)); } catch (e) { /* not saved */ }
      if (phase === 'result') { round = null; phase = 'bet'; msg = ''; }
      toast('New ' + deckWord(n) + ' shoe, freshly shuffled. The count starts at 0.');
      render();
    }
    function toggleCount() { showCount = !showCount; try { localStorage.setItem(DECK_KEY + '.show', showCount ? '1' : '0'); } catch (e) { /* not saved */ } render(); }
    function quiz() {
      if (busy || phase === 'dealing') return;
      const rc = runningCount();
      showModal({
        title: '🧮 Check your count',
        html: '<p>What is the <b>running count</b> right now? (Hi-Lo: 2–6 = +1, 7–9 = 0, 10–A = −1.)</p>' +
          '<p><input class="count-in" type="number" inputmode="numeric" step="1" placeholder="e.g. 3 or -2" style="font-size:22px;width:160px;padding:6px 10px;border:3px solid #111;border-radius:8px"></p><div class="count-ans"></div>',
        buttons: [{ label: 'Check', cls: 'green', onClick: (bg) => {
          const box = $('.count-in', bg), ans = $('.count-ans', bg), v = box.value.trim();
          if (v === '' || !/^[-+−]?\d+$/.test(v)) { ans.innerHTML = '<p class="lose">Type a whole number, like 4 or -3.</p>'; return false; }
          const g = parseInt(v.replace('−', '-'), 10), tc = trueCount();
          ans.innerHTML = (g === rc ? '<p class="win" style="font-size:20px"><b>✅ Correct! The running count is ' + signed(rc) + '.</b></p>'
            : '<p class="lose" style="font-size:20px"><b>❌ Not quite: the running count is ' + signed(rc) + '</b> (you said ' + signed(g) + ').</p>') +
            '<p>Decks left: about ' + (unseenCards() / 52).toFixed(1) + ' → true count ≈ <b>' + signed(Math.round(tc * 10) / 10) + '</b>.</p>';
          return false;
        } }, { label: 'Close', cls: 'dark' }],
        onOpen: (bg) => { const i = $('.count-in', bg); if (i) { i.focus(); i.addEventListener('keydown', e => { if (e.key === 'Enter') $('.buttons .btn', bg).click(); }); } }
      });
    }
    function countBar() {
      const canDeck = !busy && (phase === 'bet' || phase === 'result');
      let h = '<div class="bj-count">' +
        '<span class="muted">Decks:</span>' + DECK_OPTS.map(n => '<button class="btn small ' + (n === decks ? '' : 'dark') + '" data-act="decks" data-d="' + n + '"' + (canDeck ? '' : ' disabled') + '>' + n + '</button>').join('') +
        '<span class="spacer"></span>' +
        '<button class="btn small dark" data-act="countHelp">🧮 Counting tutorial</button>' +
        '<button class="btn small dark" data-act="quiz"' + (busy || phase === 'dealing' ? ' disabled' : '') + '>Check my count</button>' +
        '<button class="btn small ' + (showCount ? '' : 'dark') + '" data-act="showCount">' + (showCount ? 'Hide count' : 'Show count') + '</button></div>';
      if (showCount) {
        if (phase === 'dealing') h += '<div class="bj-countshow muted">Counting the new cards…</div>';
        else {
          const rc = runningCount(), tc = trueCount(), tcR = Math.round(tc * 10) / 10;
          h += '<div class="bj-countshow">Running count <b>' + signed(rc) + '</b> · Decks left ≈ <b>' + (unseenCards() / 52).toFixed(1) + '</b> · True count <b class="' + (tc >= 2 ? 'win' : tc <= -1 ? 'lose' : '') + '">' + signed(tcR) + '</b>' +
            (phase === 'bet' || phase === 'result' ? ' · <span class="muted">' + (tc >= 2 ? 'Good for you: bet bigger' : tc < 1 ? 'Bet the minimum' : 'About even: small bet') + '</span>' : '') + '</div>';
        }
      }
      return h;
    }
    const OUT = { blackjack: ['BLACKJACK!', 'win'], win: ['WIN', 'win'], lose: ['LOSE', 'lose'], bust: ['BUST', 'lose'], push: ['PUSH', 'push'], surrender: ['SURRENDERED', 'push'] };
    function render() {
      if (!root) return;
      let dealerHTML = '', dTotal = '', handsHTML = '';
      if (round) {
        const shown = round.dealer.slice(0, dealerShown);
        dealerHTML = shown.map((c, i) => {
          const key = 'd' + i;
          if (i === 1 && holeHidden) return cardHTML(null, { back: true, anim: anim.get(key), delay: phase === 'dealing' ? initDelay[key] : 0 });
          let a = anim.get(key);
          if (i === 1 && !a) a = anim.get('d1-up', 'flip');
          return cardHTML(c, { anim: a, delay: phase === 'dealing' ? (initDelay[key] || 0) : 0 });
        }).join('');
        dTotal = holeHidden ? totalText([round.dealer[0]]) : totalText(shown);
        if (!holeHidden && shown.length === 2 && E.bjIsNatural(shown)) dTotal = 'Blackjack';
        const multi = round.hands.length > 1;
        handsHTML = round.hands.map((h, hi) => {
          const cards = h.cards.map((c, ci) => { const key = 'h' + hi + '-' + ci; return cardHTML(c, { anim: anim.get(key), delay: phase === 'dealing' ? (initDelay[key] || 0) : 0 }); }).join('');
          const active = phase === 'player' && hi === round.active;
          let out = '';
          if (phase === 'result' && round.results) { const r = round.results[hi]; const o = OUT[r.outcome]; out = '<span class="' + o[1] + '" style="color:' + (o[1] === 'win' ? '#ffd400' : o[1] === 'lose' ? '#ff7a7a' : '#fff') + '">' + o[0] + (r.ret > 0 ? ' · ' + fmt(r.ret) + ' back' : '') + '</span>'; }
          let tt = totalText(h.cards); if (h.fromSplit && tt === 'Blackjack') tt = '21';
          return '<div class="bj-hand' + (active && multi ? ' active' : '') + '"><div class="cards">' + cards + '</div>' +
            '<div class="bj-total">' + tt + '</div><div class="row center">' + stackHTML(h.bet) + (h.doubled ? ' <small class="muted">doubled</small>' : '') + '</div><div class="outcome">' + out + '</div></div>';
        }).join('');
      }
      const canDealerTotal = round && dealerShown > 0;
      let controls = '';
      if (phase === 'bet') {
        controls = chipTrayHTML() + '<div class="row center">' +
          '<button class="btn dark" data-act="clear"' + (bet ? '' : ' disabled') + '>Clear</button>' +
          (lastBet && !bet ? '<button class="btn dark" data-act="rebet">Rebet ' + fmt(lastBet) + '</button>' : '') +
          '<button class="btn big green" data-act="deal"' + (bet >= MIN ? '' : ' disabled') + '>Deal</button></div>';
      } else if (phase === 'insurance') {
        const cost = round.insuranceCost();
        controls = '<div class="row center"><button class="btn" data-act="insYes"' + (Wallet.balance >= cost ? '' : ' disabled') + '>Insure for ' + fmt(cost) + '</button><button class="btn dark" data-act="insNo">No insurance</button></div>';
      } else if (phase === 'player') {
        const h = round.current();
        const can$ = Wallet.balance >= h.bet;
        controls = '<div class="row center">' +
          '<button class="btn green big" data-act="hit">Hit</button>' +
          '<button class="btn red big" data-act="stand">Stand</button>' +
          '<button class="btn blue" data-act="double"' + (round.canDouble() && can$ ? '' : ' disabled') + '>Double (+' + fmt(h.bet) + ')</button>' +
          '<button class="btn blue" data-act="split"' + (round.canSplit() && can$ ? '' : ' disabled') + '>Split (+' + fmt(h.bet) + ')</button>' +
          '<button class="btn dark" data-act="surrender"' + (round.canSurrender() ? '' : ' disabled') + '>Surrender</button></div>' +
          (round.hands.length > 1 ? '<p class="muted" style="text-align:center">Playing hand ' + (round.active + 1) + ' of ' + round.hands.length + '</p>' : '');
      } else if (phase === 'result') {
        controls = '<div class="row center"><button class="btn big green" data-act="rebet"' + (Wallet.balance >= lastBet ? '' : ' disabled') + '>Rebet ' + fmt(lastBet) + ' & Deal</button><button class="btn dark" data-act="newbet">Change bet</button></div>';
      }
      const KEYS = {
        bet: kbd('1') + '–' + kbd('6') + ' add a chip ($1 · $5 · $25 · $100 · $500 · $1K) · ' + kbd('Space') + ' deal · ' + kbd('R') + ' rebet · ' + kbd('⌫') + ' clear',
        insurance: kbd('Y') + ' take insurance · ' + kbd('N') + ' no insurance',
        player: kbd('H') + ' hit · ' + kbd('S') + ' stand · ' + kbd('D') + ' double · ' + kbd('P') + ' split · ' + kbd('R') + ' surrender',
        result: kbd('Space') + ' rebet & deal · ' + kbd('1') + '–' + kbd('6') + ' start a new bet'
      };
      if (KEYS[phase]) controls += '<div class="kbd-hint">⌨️ ' + KEYS[phase] + '</div>';
      const showCircle = phase === 'bet';
      root.innerHTML = gameHead('Blackjack', 'Bets ' + fmt(MIN) + ' – ' + fmt(MAX) + ' · ' + decks + (decks === 1 ? ' deck' : ' decks')) +
        '<div class="table">' +
        '<div class="bj-zone"><div class="label">Dealer</div><div class="cards">' + dealerHTML + '</div>' +
        (canDealerTotal ? '<div class="bj-total">' + dTotal + '</div>' : '<div style="height:34px"></div>') + '</div>' +
        '<div class="bj-arc">BLACKJACK PAYS 3 TO 2 · DEALER STANDS ON ALL 17s · INSURANCE PAYS 2 TO 1</div>' +
        '<div class="msg ' + msgCls + '">' + msg + '</div>' +
        (showCircle ? '<div class="bet-circle" data-act="bet" title="Drop chips here">' + (bet ? stackHTML(bet) : '<span class="muted">BET</span>') + '</div><div class="drag-hint"><span>' + (bet ? 'Drag the stack off the circle to take it back' : 'Drag a chip onto the circle — or just tap a chip') + '</span></div>' : '<div class="bj-hands">' + handsHTML + '</div>') +
        '<div style="margin-top:12px">' + controls + '</div>' +
        '<div class="muted" style="text-align:right;font-size:12px;margin-top:6px">Cards left in shoe: ' + shoe.remaining() + ' of ' + (decks * 52) + '</div>' +
        countBar() +
        '</div>';
    }
    function mount(el) {
      root = el; render();
      root.addEventListener('unbet', clearBet);
      delegate(root, {
        rules: () => showRules('blackjack'), bet: addChip, clear: clearBet, deal: deal, rebet: rebet, newbet: newBet,
        hit: () => act('hit'), stand: () => act('stand'), double: () => act('double'), split: () => act('split'), surrender: () => act('surrender'),
        insYes: () => insurance(true), insNo: () => insurance(false),
        decks: (b) => setDecks(+b.dataset.d), showCount: toggleCount, quiz, countHelp: () => showRules('counting')
      });
    }
    // keyboard controls (only for the game itself, not the menus)
    function onKey(k) {
      if (!root) return false;
      const chipKeys = { '1': 1, '2': 5, '3': 25, '4': 100, '5': 500, '6': 1000 };
      if (chipKeys[k] && (phase === 'bet' || phase === 'result') && !busy) { selectChip(root, chipKeys[k]); addChip(); return true; }
      if (phase === 'bet') {
        if (k === ' ' || k === 'enter') return pressAct(root, 'deal');
        if (k === 'r') return pressAct(root, 'rebet');
        if (k === 'backspace' || k === 'delete') return pressAct(root, 'clear');
      } else if (phase === 'insurance') {
        if (k === 'y') return pressAct(root, 'insYes');
        if (k === 'n') return pressAct(root, 'insNo');
      } else if (phase === 'player') {
        const map = { h: 'hit', s: 'stand', d: 'double', p: 'split', r: 'surrender' };
        if (map[k]) return pressAct(root, map[k]);
      } else if (phase === 'result') {
        if (k === ' ' || k === 'enter' || k === 'r') return pressAct(root, 'rebet');
      }
      return false;
    }
    // read-only view for the automated tests
    const debug = { runningCount, trueCount, decks: () => decks, seen: () => { const out = []; for (let i = 0; i < shoe.pos; i++) out.push(shoe.cards[i]); return out; } };
    return { mount, canLeave, refresh: render, unmount() { root = null; }, debug, onKey };
  })();

  /* =========================================================
     ROULETTE (European)
     ========================================================= */
  const Roulette = (() => {
    const MAX_SPOT = 100000; // $1,000 per spot
    const BETS = {}; E.rouAllBets().forEach(b => BETS[b.id] = b);
    let root, bets = {}, undoStack = [], lastBets = null, spinning = false, history = [], wheelAngle = 0, lastResult = null, msg = '', msgCls = '', ballPos = null;
    let hlIdx = -1, glowRun = 0, popMsg = false, popHist = false;
    Wallet.resetHooks.push(() => { bets = {}; undoStack = []; });
    const U = 100 / 14, V = 100 / 5;
    function idOf(nums) { return nums.slice().sort((a, b) => a - b).join('-'); }
    function canLeave() { return spinning ? 'Wait for the ball to land.' : null; }
    function numPos(n) { const col = Math.ceil(n / 3); const row = 2 - ((n - 1) % 3); return { x: col * U, y: row * V }; }
    function boardHTML() {
      let h = '';
      // zero
      h += '<div class="rc green" data-bet="0" data-num="0" style="left:0;top:0;width:' + U + '%;height:' + (3 * V) + '%;border-radius:40% 0 0 40%">0</div>';
      for (let n = 1; n <= 36; n++) {
        const p = numPos(n);
        h += '<div class="rc ' + E.rouColor(n) + '" data-bet="' + n + '" data-num="' + n + '" style="left:' + p.x + '%;top:' + p.y + '%;width:' + U + '%;height:' + V + '%">' + n + '</div>';
      }
      const range = (a, b) => { const r = []; for (let i = a; i <= b; i++) r.push(i); return r; };
      const cols = [range(1, 36).filter(n => n % 3 === 0), range(1, 36).filter(n => n % 3 === 2), range(1, 36).filter(n => n % 3 === 1)];
      cols.forEach((nums, row) => { h += '<div class="rc out" data-bet="' + idOf(nums) + '" style="left:' + (13 * U) + '%;top:' + (row * V) + '%;width:' + U + '%;height:' + V + '%">2:1</div>'; });
      ['1st 12', '2nd 12', '3rd 12'].forEach((t, k) => { h += '<div class="rc out" data-bet="' + idOf(range(1 + 12 * k, 12 + 12 * k)) + '" style="left:' + (U + 4 * k * U) + '%;top:' + (3 * V) + '%;width:' + (4 * U) + '%;height:' + V + '%">' + t + '</div>'; });
      const outs = [['1–18', range(1, 18)], ['EVEN', range(1, 36).filter(n => n % 2 === 0)], ['<span style="color:#e62e2d;font-size:22px">◆</span>&nbsp;RED', range(1, 36).filter(n => E.REDS.has(n))],
        ['<span style="font-size:22px;color:#000;text-shadow:0 0 2px #fff">◆</span>&nbsp;BLACK', range(1, 36).filter(n => !E.REDS.has(n))], ['ODD', range(1, 36).filter(n => n % 2 === 1)], ['19–36', range(19, 36)]];
      outs.forEach(([t, nums], k) => { h += '<div class="rc out" data-bet="' + idOf(nums) + '" style="left:' + (U + 2 * k * U) + '%;top:' + (4 * V) + '%;width:' + (2 * U) + '%;height:' + V + '%">' + t + '</div>'; });
      // edge hotspots
      const hs = (cx, cy, nums, cls) => { const w = 0.4 * U, hh = 0.4 * V; return '<div class="hs ' + cls + '" data-bet="' + idOf(nums) + '" style="left:' + cx + '%;top:' + cy + '%;width:' + w + '%;height:' + hh + '%"></div>'; };
      for (let n = 1; n <= 36; n++) {
        const p = numPos(n);
        if (n <= 33) h += hs(p.x + U, p.y + V / 2, [n, n + 3], 'edge');                 // split right
        if (n % 3 !== 0) h += hs(p.x + U / 2, p.y, [n, n + 1], 'edge');                 // split up
        if (n % 3 !== 0 && n <= 32) h += hs(p.x + U, p.y, [n, n + 1, n + 3, n + 4], 'corner'); // corner
        if (n % 3 === 1) h += hs(p.x + U / 2, 3 * V, [n, n + 1, n + 2], 'edge');        // street
        if (n % 3 === 1 && n <= 31) h += hs(p.x + U, 3 * V, [n, n + 1, n + 2, n + 3, n + 4, n + 5], 'corner'); // six line
      }
      h += hs(U, numPos(1).y + V / 2, [0, 1], 'edge'); h += hs(U, numPos(2).y + V / 2, [0, 2], 'edge'); h += hs(U, numPos(3).y + V / 2, [0, 3], 'edge');
      h += hs(U, 2 * V, [0, 1, 2], 'corner'); h += hs(U, V, [0, 2, 3], 'corner'); h += hs(U, 3 * V, [0, 1, 2, 3], 'corner');
      return h;
    }
    function totalBet() { let t = 0; for (const k in bets) t += bets[k]; return t; }
    function place(id) {
      if (spinning) return;
      if (!BETS[id]) { console.error('unknown bet', id); return; }
      if (lastResult !== null && totalBet() === 0) clearWinner();
      const v = selChip * 100;
      if ((bets[id] || 0) + v > MAX_SPOT) return toast('Maximum ' + fmt(MAX_SPOT) + ' per betting spot.');
      if (!Wallet.take('rou', v)) return;
      bets[id] = (bets[id] || 0) + v; undoStack.push({ id, v });
      renderChips(); renderControls();
    }
    function removeSpot(id) {
      if (spinning || !bets[id]) return;
      Wallet.refund('rou', bets[id]); delete bets[id]; undoStack = undoStack.filter(u => u.id !== id);
      renderChips(); renderControls();
    }
    function undo() {
      if (spinning) return; const u = undoStack.pop(); if (!u) return;
      Wallet.refund('rou', u.v); bets[u.id] -= u.v; if (bets[u.id] <= 0) delete bets[u.id];
      renderChips(); renderControls();
    }
    function clearAll() { if (spinning) return; const t = totalBet(); if (t) Wallet.refund('rou', t); bets = {}; undoStack = []; renderChips(); renderControls(); }
    function rebet() {
      if (spinning || !lastBets) return;
      clearAll(); clearWinner();
      let t = 0; for (const k in lastBets) t += lastBets[k];
      if (!Wallet.take('rou', t)) return;
      bets = Object.assign({}, lastBets); undoStack = Object.keys(bets).map(id => ({ id, v: bets[id] }));
      renderChips(); renderControls();
    }
    function doubleBets() {
      if (spinning) return; const t = totalBet(); if (!t) return;
      for (const k in bets) if (bets[k] * 2 > MAX_SPOT) return toast('That would go over ' + fmt(MAX_SPOT) + ' on a spot.');
      if (!Wallet.take('rou', t)) return;
      for (const k in bets) { undoStack.push({ id: k, v: bets[k] }); bets[k] *= 2; }
      renderChips(); renderControls();
    }
    function clearWinner() { $$('.rc.winner', root).forEach(x => x.classList.remove('winner')); }
    async function spin() {
      if (spinning) return;
      const t = totalBet(); if (!t) return toast('Place at least one bet first.');
      spinning = true; clearWinner(); hlIdx = -1; glowRun++; msg = 'No more bets!'; msgCls = 'nomore'; popMsg = true; renderControls();
      const result = E.rouSpin();
      { let r0 = 0; for (const id in bets) r0 += E.rouReturn(BETS[id].nums, bets[id], result); Wallet.decide('rou', r0); }
      await animateWheel(result);
      // settle
      let ret = 0; const winIds = [];
      for (const id in bets) { const r = E.rouReturn(BETS[id].nums, bets[id], result); ret += r; if (r > 0) winIds.push(id); }
      const net = Wallet.settle('rou', ret);
      lastResult = result; history.unshift(result); if (history.length > 18) history.pop();
      const color = E.rouColor(result);
      const cell = $('[data-num="' + result + '"]', root); if (cell) cell.classList.add('winner');
      msg = '<span style="color:' + (color === 'red' ? '#ff5c5c' : color === 'green' ? '#5cff8a' : '#fff') + '">' + result + ' ' + color.toUpperCase() + '</span> — ' +
        (ret > 0 ? 'You win ' + fmt(ret) + (net > 0 ? ' (+' + fmt(net) + ')' : net < 0 ? ' (net ' + fmt(net) + ')' : ' (even)') : 'You lose ' + fmt(t));
      msgCls = net > 0 ? 'win' : (net < 0 ? 'lose' : 'push'); popMsg = true; popHist = true;
      glow(E.WHEEL.indexOf(result));
      if (net >= 1000 && net >= 5 * t) pow('JACKPOT!', '+' + fmt(net));
      else if (net > 0) pow(result + ' ' + color.toUpperCase() + '!', '+' + fmt(net));
      lastBets = Object.assign({}, bets);
      // show winning chips briefly, then clear
      renderControls();
      await sweepLosers(winIds);
      const keep = {}; winIds.forEach(id => keep[id] = bets[id]); bets = keep; renderChips(true);
      await sleep(1600);
      bets = {}; undoStack = []; spinning = false;
      renderChips(); renderControls();
    }
    /* ---- wheel drawing ---- */
    let ctx, cv;
    const STEP = Math.PI * 2 / 37;
    function drawWheel(angle, ball, hl, trail) {
      if (!ctx) return;
      // Comic style: flat colours, thick black outlines. Geometry (pocket ring 180–250, ball track) is unchanged.
      const W = cv.width, cx = W / 2, cy = W / 2, INK = '#111';
      ctx.clearRect(0, 0, W, W);
      const pt = (r, a) => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
      const circle = (r, fill, lw) => { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (lw) { ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.stroke(); } };
      // outer rim with comic dots
      circle(292, '#e62e2d', 8);
      ctx.fillStyle = '#ffd400';
      for (let k = 0; k < 24; k++) { const [x, y] = pt(277, k * Math.PI / 12); ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.stroke(); }
      circle(262, '#fff6dc', 6);
      // 8 diamond deflectors on the ball track (fixed, they do not turn with the wheel)
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4 + Math.PI / 8;
        ctx.save(); ctx.translate(...pt(256, a)); ctx.rotate(a);
        ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(9, 0); ctx.lineTo(0, 6); ctx.lineTo(-9, 0); ctx.closePath();
        ctx.fillStyle = '#ffd400'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.stroke(); ctx.restore();
      }
      // pockets
      for (let i = 0; i < 37; i++) {
        const n = E.WHEEL[i], a = angle + i * STEP;
        const a0 = a - STEP / 2 - Math.PI / 2, a1 = a + STEP / 2 - Math.PI / 2;
        ctx.beginPath(); ctx.arc(cx, cy, 250, a0, a1); ctx.arc(cx, cy, 180, a1, a0, true); ctx.closePath();
        const col = E.rouColor(n); ctx.fillStyle = col === 'red' ? '#e62e2d' : col === 'green' ? '#22a35a' : '#1a1a1a'; ctx.fill();
        ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
        const [tx, ty] = pt(229, a);
        ctx.save(); ctx.translate(tx, ty); ctx.rotate(a);
        ctx.font = '24px Bangers, Impact, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.strokeText(String(n), 0, 1);
        ctx.fillStyle = '#fff'; ctx.fillText(String(n), 0, 1); ctx.restore();
      }
      // winning pocket glow
      if (hl && hl.idx >= 0) {
        const a = angle + hl.idx * STEP, a0 = a - STEP / 2 - Math.PI / 2, a1 = a + STEP / 2 - Math.PI / 2;
        ctx.beginPath(); ctx.arc(cx, cy, 252, a0, a1); ctx.arc(cx, cy, 178, a1, a0, true); ctx.closePath();
        ctx.fillStyle = 'rgba(255,212,0,' + (0.25 + 0.45 * hl.k) + ')'; ctx.fill();
        ctx.lineWidth = 5 + 4 * hl.k; ctx.strokeStyle = '#ffd400'; ctx.stroke();
      }
      circle(250, null, 5); circle(208, null, 3);
      // cone
      circle(180, '#ffd400', 6);
      ctx.fillStyle = 'rgba(0,0,0,.12)';
      for (let r = 30; r < 175; r += 16) for (let k = 0; k < Math.floor(r / 6); k++) { const [x, y] = pt(r, k * 2 * Math.PI / Math.floor(r / 6) + r); ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill(); }
      // turret
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(angle);
      for (let k = 0; k < 4; k++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath(); ctx.rect(-7, -112, 14, 112); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 3.5; ctx.strokeStyle = INK; ctx.stroke();
        ctx.beginPath(); ctx.arc(0, -112, 13, 0, Math.PI * 2); ctx.fillStyle = '#e62e2d'; ctx.fill(); ctx.stroke();
      }
      ctx.restore();
      circle(36, '#e62e2d', 5); circle(14, '#fff', 3);
      // motion trail
      if (trail) trail.forEach((b, i) => {
        const [x, y] = pt(b.r, b.a); ctx.beginPath(); ctx.arc(x, y, 10 - (trail.length - i), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,' + (0.12 + 0.12 * i) + ')'; ctx.fill();
      });
      // ball
      if (ball) {
        const [bx, by] = pt(ball.r, ball.a), lift = ball.lift || 0, br = 10 + lift * 3;
        ctx.beginPath(); ctx.arc(bx + 3 + lift * 7, by + 3 + lift * 7, 10, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0,0,0,' + (0.45 - lift * 0.2) + ')'; ctx.fill();
        ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
        ctx.beginPath(); ctx.arc(bx - 3, by - 3, 3, 0, Math.PI * 2); ctx.fillStyle = '#cfe8ff'; ctx.fill();
      }
    }
    const mod = (x) => ((x % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const restBall = () => ballPos ? { a: wheelAngle + ballPos.rel, r: 194 } : null;
    function thud(big) { if (!cv) return; cv.classList.remove('thud', 'thud-big'); void cv.offsetWidth; cv.classList.add(big ? 'thud-big' : 'thud'); }
    // Bounce paths: pocket offsets from the winning pocket, ending in it (the ball moves against the wheel, so it mostly comes from + side)
    const HOPS = [[4, 2, 0], [5, 3, 1, 0], [3, 1, -1, 0], [6, 4, 1, 2, 0], [2, 0, -1, 0], [5, 2, 1, 0], [4, 1, -1, 1, 0], [7, 4, 2, 0]];
    const HOP_H = [34, 22, 13, 7, 3];
    function animateWheel(result) {
      return new Promise(resolve => {
        const idx = E.WHEEL.indexOf(result), target = idx * STEP;
        const DUR = 7500, T_RIM = 0.42, T_CLACK = 0.49, T_LAND = 0.57, T_REST = 0.9;
        const w0 = wheelAngle, wTravel = Math.PI * 2 * (1.7 + Math.random() * 0.5);
        const easeOut = (t) => 1 - Math.pow(1 - t, 3);
        const rel0 = Math.random() * Math.PI * 2 - w0;
        const path = HOPS[E.randInt(HOPS.length)];
        // first landing pocket, plus 4+ backwards laps around the wheel while on the rim
        const D = mod(rel0 - (target + path[0] * STEP)) + Math.PI * 2 * 4;
        const relLand = rel0 - D;
        const nH = path.length - 1, hs = HOP_H.slice(0, nH), wsum = hs.reduce((a, h) => a + Math.sqrt(h), 0);
        const hopEnd = []; let acc = T_LAND; hs.forEach(h => { acc += (T_REST - T_LAND) * Math.sqrt(h) / wsum; hopEnd.push(acc); });
        const trail = []; let hops = 0, clacked = false, landed = false;
        const t0 = performance.now();
        function ballAt(t) {
          if (t < T_LAND) {
            const u = t / T_LAND, rel = rel0 - D * (u + 0.8 * u * (1 - u)); // slows down, still rolling when it lands
            let r;
            if (t < T_RIM) r = 276 + Math.sin(t * 60) * 0.8;
            else if (t < T_CLACK) { const k = (t - T_RIM) / (T_CLACK - T_RIM); r = 276 - 20 * k * k; }      // spirals down to a deflector
            else { const k = (t - T_CLACK) / (T_LAND - T_CLACK); r = 256 + 18 * Math.sin(k * Math.PI * 0.55) - 80 * k * k; if (r < 194) r = 194; } // kicked up, then falls in
            const lift = t >= T_CLACK ? Math.max(0, Math.sin(((t - T_CLACK) / (T_LAND - T_CLACK)) * Math.PI)) * 0.6 : 0;
            return { rel, r, lift };
          }
          if (t < T_REST) {
            let h = 0; while (h < nH - 1 && t > hopEnd[h]) h++;
            const start = h === 0 ? T_LAND : hopEnd[h - 1], u = Math.min(1, (t - start) / (hopEnd[h] - start));
            const o = path[h] + (path[h + 1] - path[h]) * u;
            const arc = 4 * u * (1 - u);
            return { rel: relLand + (o - path[0]) * STEP, r: 194 + HOP_H[h] * arc, lift: arc * HOP_H[h] / 34, hop: h };
          }
          const v = (t - T_REST) / (1 - T_REST);
          return { rel: relLand - path[0] * STEP + STEP * 0.12 * Math.sin(v * Math.PI * 3) * (1 - v) * (1 - v), r: 194, lift: 0 }; // rocks, then sits still
        }
        function frame(now) {
          if (!ctx) { wheelAngle = mod(w0 + wTravel); ballPos = { rel: target }; return resolve(); }
          const t = Math.min(1, (now - t0) / DUR);
          const wa = w0 + wTravel * easeOut(t), b = ballAt(t);
          if (!clacked && t >= T_CLACK) { clacked = true; thud(false); }
          if (!landed && t >= T_LAND) { landed = true; thud(true); }
          if (b.hop !== undefined && b.hop > hops) { hops = b.hop; if (hops < 3) thud(false); }
          const ball = { a: wa + b.rel, r: b.r, lift: b.lift };
          drawWheel(wa, ball, null, t < T_LAND ? trail : null);
          trail.push({ a: ball.a, r: ball.r }); if (trail.length > 5) trail.shift();
          if (t < 1) requestAnimationFrame(frame);
          else {
            wheelAngle = mod(wa); ballPos = { rel: mod(b.rel) };
            cv.dataset.ball = E.WHEEL[Math.round(mod(ball.a - wa) / STEP) % 37]; // pocket the ball is drawn in
            resolve();
          }
        }
        requestAnimationFrame(frame);
      });
    }
    // pulse the winning pocket, then leave it lit until the next spin
    function glow(i) {
      hlIdx = i; const run = ++glowRun, t0 = performance.now();
      function f(now) {
        if (run !== glowRun || !ctx) return;
        const e = now - t0, k = e < 2400 ? 0.5 + 0.5 * Math.sin(e / 120) : 1;
        drawWheel(wheelAngle, restBall(), { idx: i, k });
        if (e < 2400) requestAnimationFrame(f);
      }
      requestAnimationFrame(f);
    }
    // losing chips fly off the table before the winners get paid
    function sweepLosers(winIds) {
      if (!root) return Promise.resolve();
      let any = false;
      $$('[data-bet]', root).forEach(el => { const c = $('.chip.mini', el); if (c && !winIds.includes(el.dataset.bet)) { c.classList.add('sweep'); any = true; } });
      winIds.forEach(id => { const el = $('[data-bet="' + id + '"] .chip.mini', root); if (el) el.classList.add('paid'); });
      return any ? sleep(550) : Promise.resolve();
    }
    function renderChips(winning) {
      if (!root) return;
      $$('[data-bet]', root).forEach(el => {
        const id = el.dataset.bet, amt = bets[id];
        let c = $('.chip.mini', el);
        if (!amt) { if (c) c.remove(); return; }
        const fresh = !c, grew = c && +c.dataset.amt < amt;
        if (!c) { c = document.createElement('div'); el.appendChild(c); }
        c.className = 'chip mini c' + chipColorFor(amt) + (fresh && !winning ? ' drop' : '') + (winning ? ' paid' : '');
        if (grew) { void c.offsetWidth; c.classList.add('bump'); }
        c.dataset.amt = amt;
        c.innerHTML = '<span>' + fmt(amt).replace('$', '') + '</span>';
        c.style.boxShadow = winning ? '0 0 0 3px #ffd400, 2px 2px 0 3px #111' : '';
        if (!el.classList.contains('hs')) { c.style.position = 'absolute'; }
      });
    }
    function renderControls() {
      if (!root) return;
      const t = totalBet();
      $('.rou-ctrl', root).innerHTML =
        '<div class="row center">' +
        '<button class="btn dark small" data-act="undo"' + (!spinning && undoStack.length ? '' : ' disabled') + '>↶ Undo</button>' +
        '<button class="btn dark small" data-act="clear"' + (!spinning && t ? '' : ' disabled') + '>Clear</button>' +
        '<button class="btn dark small" data-act="double"' + (!spinning && t ? '' : ' disabled') + '>×2 Double</button>' +
        '<button class="btn dark small" data-act="rebet"' + (!spinning && lastBets && !t ? '' : ' disabled') + '>Rebet</button>' +
        '<button class="btn big green" data-act="spin"' + (!spinning && t ? '' : ' disabled') + '>SPIN</button>' +
        '</div><div class="muted" style="text-align:center;margin-top:6px">Total bet: <b style="color:#fff">' + fmt(t) + '</b></div>';
      $('.rou-msgline', root).innerHTML = '<div class="rou-result msg ' + msgCls + (popMsg ? ' popin' : '') + '">' + msg + '</div>';
      $('.rou-history', root).innerHTML = history.map((n, i) => '<span class="' + E.rouColor(n) + (i === 0 && popHist ? ' popin' : '') + '">' + n + '</span>').join('');
      popMsg = false; popHist = false;
    }
    function mount(el) {
      root = el;
      root.innerHTML = gameHead('European Roulette', 'Single zero · ' + fmt(100) + ' – ' + fmt(MAX_SPOT) + ' per spot') +
        '<div class="table"><div class="rou-wrap">' +
        '<div class="rou-wheel"><canvas width="600" height="600"></canvas><div class="label" style="margin-top:6px">Last numbers</div><div class="rou-history"></div></div>' +
        '<div class="rou-board-wrap"><div class="rou-board">' + boardHTML() + '</div>' +
        '<p class="muted" style="font-size:13px;margin:8px 0 0">Drag a chip onto a number, a line between numbers (split), a corner or an outside bet — or pick a chip and click the spot. Drag a bet off the table (or right-click it) to take it back.</p>' +
        '</div></div>' +
        '<div class="rou-msgline"></div>' + chipTrayHTML() + '<div class="rou-ctrl"></div></div>';
      cv = $('canvas', root); ctx = cv.getContext('2d');
      drawWheel(wheelAngle, restBall(), { idx: hlIdx, k: 1 });
      // redraw once the embedded comic font is ready, so the wheel numbers use it
      if (document.fonts) document.fonts.load('24px Bangers').then(() => { if (!spinning && ctx) drawWheel(wheelAngle, restBall(), { idx: hlIdx, k: 1 }); }, () => {});
      const board = $('.rou-board', root);
      board.addEventListener('mouseover', e => {
        const t = e.target.closest('[data-bet]'); $$('.rc.hover', board).forEach(x => x.classList.remove('hover'));
        if (!t) return; const b = BETS[t.dataset.bet]; if (!b) return;
        b.nums.forEach(n => { const c = $('[data-num="' + n + '"]', board); if (c) c.classList.add('hover'); });
        if (t.classList.contains('out')) t.classList.add('hover');
      });
      board.addEventListener('mouseleave', () => $$('.rc.hover', board).forEach(x => x.classList.remove('hover')));
      board.addEventListener('click', e => { const t = e.target.closest('[data-bet]'); if (t) place(t.dataset.bet); });
      board.addEventListener('contextmenu', e => { const t = e.target.closest('[data-bet]'); if (t) { e.preventDefault(); removeSpot(t.dataset.bet); } });
      board.addEventListener('unbet', e => { const t = e.target.closest('[data-bet]'); if (t) removeSpot(t.dataset.bet); });
      delegate(root, { rules: () => showRules('roulette'), undo, clear: clearAll, double: doubleBets, rebet, spin });
      renderChips(); renderControls();
      if (lastResult !== null && !Object.keys(bets).length) { const c = $('[data-num="' + lastResult + '"]', root); if (c) c.classList.add('winner'); }
    }
    return { mount, canLeave, refresh() { if (root) renderControls(); }, unmount() { root = null; ctx = null; } };
  })();

  /* =========================================================
     BACCARAT (Punto Banco)
     ========================================================= */
  const Baccarat = (() => {
    const LIMIT = { player: 500000, banker: 500000, tie: 100000, ppair: 100000, bpair: 100000 };
    const shoe = new E.Shoe(8, 0.85);
    let root, bets = {}, lastBets = null, phase = 'bet', res = null, shownP = 0, shownB = 0, msg = '', msgCls = '', road = [], busy = false;
    Wallet.resetHooks.push(() => { bets = {}; });
    const anim = Anim();
    function canLeave() { return busy ? 'Wait for this hand to finish.' : null; }
    function total() { let t = 0; for (const k in bets) t += bets[k]; return t; }
    function place(type) {
      if (busy) return;
      if (phase === 'result') { phase = 'bet'; res = null; msg = ''; }
      const v = selChip * 100;
      if ((bets[type] || 0) + v > LIMIT[type]) return toast('Maximum on this spot is ' + fmt(LIMIT[type]) + '.');
      if (!Wallet.take('bac', v)) return;
      bets[type] = (bets[type] || 0) + v; render();
    }
    function clear() { if (busy || phase !== 'bet') return; const t = total(); if (t) Wallet.refund('bac', t); bets = {}; render(); }
    function removeBet(type) { if (busy || phase !== 'bet' || !bets[type]) return; Wallet.refund('bac', bets[type]); delete bets[type]; render(); }
    function rebet() {
      if (busy || !lastBets) return;
      if (phase === 'result') { phase = 'bet'; res = null; msg = ''; }
      clear(); let t = 0; for (const k in lastBets) t += lastBets[k];
      if (!Wallet.take('bac', t)) return render();
      bets = Object.assign({}, lastBets); deal();
    }
    async function deal() {
      if (busy) return;
      if (phase === 'result') { phase = 'bet'; }
      if (!total()) return toast('Drag a chip onto Player, Banker or Tie first.');
      busy = true; anim.reset();
      if (shoe.needsShuffle()) { shoe.shuffle(); toast('New 8-deck shoe shuffled.'); }
      res = E.playBaccarat(() => shoe.draw());
      { let r0 = 0; for (const k in bets) r0 += E.baccaratReturn(k, bets[k], res); Wallet.decide('bac', r0); }
      phase = 'dealing'; shownP = 0; shownB = 0; msg = ''; msgCls = ''; render();
      const order = [['P', 1], ['B', 1], ['P', 2], ['B', 2]];
      for (const [w, n] of order) { if (w === 'P') shownP = n; else shownB = n; render(); await sleep(520); }
      await sleep(400);
      if (res.player.length === 3) { shownP = 3; render(); await sleep(800); }
      if (res.banker.length === 3) { shownB = 3; render(); await sleep(800); }
      let ret = 0;
      for (const k in bets) ret += E.baccaratReturn(k, bets[k], res);
      const net = Wallet.settle('bac', ret);
      const w = res.winner;
      msg = (res.natural ? 'Natural! ' : '') + (w === 'tie' ? 'Tie ' + res.pTotal + ' – ' + res.bTotal : (w === 'player' ? 'Player' : 'Banker') + ' wins ' + Math.max(res.pTotal, res.bTotal) + ' to ' + Math.min(res.pTotal, res.bTotal)) +
        ' · ' + (net > 0 ? 'You win ' + fmt(net) : net < 0 ? 'You lose ' + fmt(-net) : 'Your bets are returned');
      msgCls = net > 0 ? 'win' : net < 0 ? 'lose' : 'push';
      road.push(w === 'player' ? 'P' : w === 'banker' ? 'B' : 'T'); if (road.length > 72) road.shift();
      lastBets = Object.assign({}, bets); bets = {};
      phase = 'result'; busy = false; render();
      if (net > 0 && (w === 'tie' || res.natural)) pow(w === 'tie' ? 'TIE!' : 'NATURAL ' + Math.max(res.pTotal, res.bTotal) + '!', '+' + fmt(net));
      else if (net > 0) pow((w === 'player' ? 'PLAYER' : 'BANKER') + ' WINS!', '+' + fmt(net));
    }
    function spot(type, title, pays) {
      const won = phase === 'result' && res && (E.baccaratReturn(type, 100, res) > 100);
      const b = bets[type] || (phase === 'result' && lastBets ? 0 : 0);
      return '<div class="bac-spot ' + type + (won ? ' won' : '') + '" data-act="bet" data-type="' + type + '"><b>' + title + '</b><small>' + pays + '</small><div class="row center">' + stackHTML(b) + '</div></div>';
    }
    function render() {
      if (!root) return;
      const P = res ? res.player.slice(0, shownP) : [], B = res ? res.banker.slice(0, shownB) : [];
      const pc = P.map((c, i) => cardHTML(c, { anim: anim.get('p' + i), cls: i === 2 ? '' : '' })).join('');
      const bc = B.map((c, i) => cardHTML(c, { anim: anim.get('b' + i) })).join('');
      const t = total();
      root.innerHTML = gameHead('Baccarat', 'Punto Banco · 8 decks · Player/Banker up to ' + fmt(500000)) +
        '<div class="table">' +
        '<div class="bac-hands"><div class="ph"><h3>PLAYER</h3><div class="cards">' + pc + '</div><div class="bac-total">' + (P.length ? E.bacTotal(P) : '') + '</div></div>' +
        '<div class="bh"><h3>BANKER</h3><div class="cards">' + bc + '</div><div class="bac-total">' + (B.length ? E.bacTotal(B) : '') + '</div></div></div>' +
        '<div class="msg ' + msgCls + '">' + msg + '</div>' +
        '<div class="bac-spots">' + spot('ppair', 'P PAIR', 'pays 11:1') + spot('tie', 'TIE', 'pays 8:1') + spot('bpair', 'B PAIR', 'pays 11:1') + '</div>' +
        '<div class="bac-spots" style="grid-template-columns:1fr 1fr">' + spot('player', 'PLAYER', 'pays 1:1') + spot('banker', 'BANKER', 'pays 0.95:1 (5% commission)') + '</div>' +
        chipTrayHTML() +
        '<div class="row center"><button class="btn dark" data-act="clear"' + (!busy && t && phase === 'bet' ? '' : ' disabled') + '>Clear</button>' +
        '<button class="btn dark" data-act="rebet"' + (!busy && lastBets && !t ? '' : ' disabled') + '>Rebet & Deal</button>' +
        '<button class="btn big green" data-act="deal"' + (!busy && t ? '' : ' disabled') + '>Deal</button></div>' +
        '<div class="muted" style="text-align:center;margin:6px 0">Total bet: <b style="color:#fff">' + fmt(t) + '</b></div>' +
        '<div class="label" style="margin-top:8px">Bead road (P = Player, B = Banker, T = Tie)</div><div class="road">' + road.map(r => '<span class="' + r + '">' + r + '</span>').join('') + '</div>' +
        '</div>';
    }
    function mount(el) {
      root = el; render();
      root.addEventListener('unbet', e => { const t = e.target.closest('[data-type]'); if (t) removeBet(t.dataset.type); });
      delegate(root, { rules: () => showRules('baccarat'), bet: (b) => place(b.dataset.type), clear, rebet, deal });
    }
    return { mount, canLeave, refresh: render, unmount() { root = null; } };
  })();

  /* =========================================================
     VIDEO POKER — Jacks or Better 9/6
     ========================================================= */
  const VideoPoker = (() => {
    const DENOMS = [100, 500, 2500];
    let root, denom = 100, coins = 5, phase = 'idle', deck = [], hand = [], held = [false, false, false, false, false], lastKey = null, lastWin = 0, drawn = 0, status = 'PRESS DEAL', busy = false;
    const anim = Anim();
    function canLeave() { return phase === 'dealt' || busy ? 'Finish this hand first (press DRAW).' : null; }
    function betOne() { if (phase === 'dealt' || busy) return; coins = coins % 5 + 1; render(); }
    function setDenom(d) { if (phase === 'dealt' || busy) return; denom = d; render(); }
    async function deal() {
      if (phase === 'dealt' || busy) return;
      if (!Wallet.take('vp', coins * denom)) return;
      busy = true; anim.reset();
      deck = E.shuffle(E.makeDeck(1)); hand = deck.slice(0, 5); drawn = 5; held = [false, false, false, false, false];
      phase = 'dealt'; lastWin = 0;
      const k = E.vpClassify(hand); lastKey = k;
      status = k ? VPname(k) + ' — hold cards, then DRAW' : 'Click cards to HOLD, then DRAW';
      render(); await sleep(400); busy = false; render();
    }
    function VPname(k) { return E.VP_TABLE.find(r => r.key === k).name; }
    function betMax() { if (phase === 'dealt' || busy) return; coins = 5; deal(); }
    function toggle(i) { if (phase !== 'dealt' || busy) return; held[i] = !held[i]; render(); }
    async function draw() {
      if (phase !== 'dealt' || busy) return;
      busy = true;
      for (let i = 0; i < 5; i++) if (!held[i]) hand[i] = deck[drawn++];
      const k = E.vpClassify(hand); lastKey = k;
      const won = E.vpCoinsWon(k, coins) * denom;
      Wallet.settle('vp', won);
      lastWin = won; phase = 'over';
      status = k ? VPname(k).toUpperCase() + '!  WIN ' + fmt(won) : 'GAME OVER';
      render(); busy = false;
      if (won >= 25 * coins * denom) pow(VPname(k).toUpperCase() + '!', '+' + fmt(won));
    }
    function render() {
      if (!root) return;
      const pay = '<table class="vp-pay">' + E.VP_TABLE.map(r => '<tr class="' + (lastKey === r.key && (phase === 'over' || phase === 'dealt') ? 'hit' : '') + '"><td>' + r.name.toUpperCase() + '</td>' +
        r.pays.map((p, i) => '<td class="' + (i + 1 === coins ? 'on' : '') + '">' + p + '</td>').join('') + '</tr>').join('') + '</table>';
      const cards = [0, 1, 2, 3, 4].map(i => {
        const c = hand[i];
        const body = c ? cardHTML(c, { anim: anim.get('c' + i + ':' + c.r + '-' + c.s, 'flip') }) : cardHTML(null, { back: true });
        return '<div class="vp-card" data-act="hold" data-i="' + i + '"><div class="held">' + (held[i] && phase === 'dealt' ? 'HELD' : '') + '</div>' + body + '</div>';
      }).join('');
      const dealt = phase === 'dealt';
      root.innerHTML = gameHead('Video Poker', 'Jacks or Better · 9/6 full pay') +
        '<div class="vp-machine">' + pay +
        '<div class="vp-cards">' + cards + '</div>' +
        '<div class="vp-status">' + status + '</div>' +
        '<div class="vp-bar"><span>WIN ' + fmt(lastWin) + '</span><span>BET ' + coins + ' × ' + fmt(denom) + ' = ' + fmt(coins * denom) + '</span><span>CREDIT ' + fmt(Wallet.balance) + '</span></div>' +
        '<div class="row center" style="margin-top:10px">' +
        '<span class="muted">Coin value:</span>' + DENOMS.map(d => '<button class="btn small ' + (d === denom ? '' : 'dark') + '" data-act="denom" data-d="' + d + '"' + (dealt ? ' disabled' : '') + '>' + fmt(d) + '</button>').join('') +
        '<span style="width:16px"></span>' +
        '<button class="btn dark" data-act="betone"' + (dealt || busy ? ' disabled' : '') + '>BET ONE</button>' +
        '<button class="btn dark" data-act="betmax"' + (dealt || busy ? ' disabled' : '') + '>BET MAX</button>' +
        (dealt ? '<button class="btn big red" data-act="draw"' + (busy ? ' disabled' : '') + '>DRAW</button>' : '<button class="btn big green" data-act="deal"' + (busy ? ' disabled' : '') + '>DEAL</button>') +
        '</div></div>';
    }
    function mount(el) {
      root = el; render();
      delegate(root, { rules: () => showRules('videopoker'), betone: betOne, betmax: betMax, deal, draw, hold: (b) => toggle(+b.dataset.i), denom: (b) => setDenom(+b.dataset.d) });
    }
    return { mount, canLeave, refresh: render, unmount() { root = null; } };
  })();

  /* =========================================================
     SLOTS
     ========================================================= */
  const Slots = (() => {
    const BETS = [100, 200, 500, 1000, 2500, 5000, 10000];
    let root, betI = 0, spinning = false, grid = null, lastRes = null, msg = 'Good luck!';
    function canLeave() { return spinning ? 'Wait for the reels to stop.' : null; }
    function symHTML(s) { const S = E.SLOT_SYMBOLS[s]; return '<div class="sym s' + s + '">' + (s === E.WILD ? '<span>WILD</span>' : S.glyph) + '</div>'; }
    function initialGrid() { return E.slotWindow(E.slotSpinStops()); }
    function setStrip(reelEl, syms) { $('.strip', reelEl).innerHTML = syms.map(symHTML).join(''); }
    async function spin() {
      if (spinning) return;
      const bet = BETS[betI];
      if (!Wallet.take('slots', bet)) return;
      spinning = true; lastRes = null; msg = 'Spinning…'; clearWins(); renderInfo();
      const stops = E.slotSpinStops();
      const newGrid = E.slotWindow(stops);
      const res = E.slotEvaluate(newGrid, bet);
      Wallet.decide('slots', res.total);
      const reels = $$('.reel', root);
      const symH = reels[0].clientHeight / 3;
      const promises = reels.map((reelEl, r) => new Promise(resolve => {
        const strip = $('.strip', reelEl);
        const N = 16 + r * 6;
        const filler = []; const src = E.REELS[r];
        for (let k = 0; k < N; k++) filler.push(src[E.randInt(src.length)]);
        const syms = newGrid[r].concat(filler, grid[r]);
        strip.innerHTML = syms.map(symHTML).join('');
        strip.style.transition = 'none';
        strip.style.transform = 'translateY(' + (-(N + 3) * symH) + 'px)';
        void strip.offsetHeight;
        const dur = 900 + r * 380;
        strip.style.transition = 'transform ' + dur + 'ms cubic-bezier(.2,.65,.3,1.04)';
        strip.style.transform = 'translateY(0px)';
        setTimeout(() => { strip.style.transition = 'none'; setStrip(reelEl, newGrid[r]); strip.style.transform = 'translateY(0px)'; resolve(); }, dur + 40);
      }));
      await Promise.all(promises);
      grid = newGrid; lastRes = res;
      Wallet.settle('slots', res.total);
      if (res.total > 0) {
        const big = res.total >= bet * 20;
        if (big) pow('BIG WIN!', fmt(res.total)); else if (res.total >= bet * 5) pow('NICE!', fmt(res.total));
        msg = (big ? '🎉 BIG WIN! ' : 'WIN ') + fmt(res.total);
        showWins(res);
      } else msg = 'No win — try again!';
      spinning = false; renderInfo();
    }
    function clearWins() { if (!root) return; $$('.sym.win', root).forEach(s => s.classList.remove('win')); $('.lines-svg', root).innerHTML = ''; $('.win-list', root).innerHTML = ''; }
    function showWins(res) {
      const reels = $$('.reel', root);
      const wrap = $('.reels-wrap', root).getBoundingClientRect();
      const svg = $('.lines-svg', root);
      const colors = ['#ffeb3b', '#00e5ff', '#ff4081', '#76ff03', '#ff9100', '#e040fb', '#18ffff', '#ffd740', '#69f0ae', '#ff5252'];
      let lines = '';
      const center = (reel, row) => { const r = reels[reel].getBoundingClientRect(); return [r.left - wrap.left - 8 + r.width / 2, r.top - wrap.top - 8 + r.height * (row + 0.5) / 3]; };
      res.wins.forEach(w => {
        const line = E.PAYLINES[w.line];
        for (let k = 0; k < w.count; k++) $$('.sym', reels[k])[line[k]].classList.add('win');
        const pts = line.map((row, reel) => center(reel, row).join(',')).join(' ');
        lines += '<polyline points="' + pts + '" fill="none" stroke="#111" stroke-width="10" stroke-linejoin="round" stroke-linecap="round"/><polyline points="' + pts + '" fill="none" stroke="' + colors[w.line] + '" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>';
      });
      res.scatPos.forEach(([reel, row]) => { if (res.scatter >= 3) $$('.sym', reels[reel])[row].classList.add('win'); });
      svg.innerHTML = lines;
      const items = res.wins.map(w => 'Line ' + (w.line + 1) + ': ' + w.count + '× ' + (w.sym === E.WILD ? 'WILD' : E.SLOT_SYMBOLS[w.sym].glyph) + ' = ' + fmt(w.amount));
      if (res.scatterWin) items.push(res.scatter + '× 💎 scatter = ' + fmt(res.scatterWin));
      $('.win-list', root).textContent = items.join('  ·  ');
    }
    function renderInfo() {
      if (!root) return;
      const bet = BETS[betI];
      $('.slot-info', root).innerHTML =
        '<div class="lcd"><small>BET (10 LINES)</small>' + fmt(bet) + '</div>' +
        '<div class="row"><button class="btn dark" data-act="less"' + (spinning || betI === 0 ? ' disabled' : '') + '>−</button>' +
        '<button class="btn big red" data-act="spin"' + (spinning ? ' disabled' : '') + '>SPIN</button>' +
        '<button class="btn dark" data-act="more"' + (spinning || betI === BETS.length - 1 ? ' disabled' : '') + '>+</button></div>' +
        '<div class="lcd"><small>LAST WIN</small>' + fmt(lastRes ? lastRes.total : 0) + '</div>' +
        '<div class="kbd-hint" style="flex-basis:100%">⌨️ ' + kbd('Space') + ' spin · ' + kbd('↑') + ' ' + kbd('↓') + ' change bet</div>';
      $('.slot-msg', root).textContent = msg;
      $('.slot-msg', root).className = 'msg slot-msg ' + (lastRes && lastRes.total > 0 ? 'win' : '');
    }
    function mount(el) {
      root = el;
      if (!grid) grid = initialGrid();
      root.innerHTML = gameHead('Lucky Sevens Slots', '5 reels · 10 paylines · ' + fmt(BETS[0]) + ' – ' + fmt(BETS[BETS.length - 1]) + ' per spin') +
        '<div class="slot-machine"><div class="slot-title">★ LUCKY SEVENS ★</div>' +
        '<div class="reels-wrap"><div class="reels">' + [0, 1, 2, 3, 4].map(r => '<div class="reel"><div class="strip">' + grid[r].map(symHTML).join('') + '</div></div>').join('') + '</div>' +
        '<svg class="lines-svg" width="100%" height="100%"></svg></div>' +
        '<div class="msg slot-msg"></div><div class="win-list muted" style="text-align:center;font-size:13px;min-height:18px"></div>' +
        '<div class="slot-info"></div>' +
        '<p class="muted" style="text-align:center;font-size:12px;margin:10px 0 0">Wins pay left to right on 10 lines. ⭐WILD replaces any symbol except 💎. 3+ 💎 anywhere pay a scatter prize.</p></div>';
      delegate(root, {
        rules: () => showRules('slots'), spin,
        less: () => { if (!spinning && betI > 0) { betI--; renderInfo(); } },
        more: () => { if (!spinning && betI < BETS.length - 1) { betI++; renderInfo(); } }
      });
      renderInfo();
    }
    function onKey(k) {
      if (!root) return false;
      if (k === ' ' || k === 'enter') return pressAct(root, 'spin');
      if (k === 'arrowup' || k === '+' || k === '=') return pressAct(root, 'more');
      if (k === 'arrowdown' || k === '-') return pressAct(root, 'less');
      return false;
    }
    return { onKey, mount, canLeave, refresh() { if (root) renderInfo(); }, unmount() { root = null; } };
  })();

  /* =========================================================
     RIDE THE BUS
     ========================================================= */
  const Bus = (() => {
    const MAX = 100000;
    const STEPS = ['Red or Black?', 'Higher or Lower?', 'Inside or Outside?', 'Which suit?'];
    let root, stake = 0, lastStake = 0, phase = 'bet', deck = [], cards = [], step = 0, pot = 0, msg = '', msgCls = '', busy = false;
    Wallet.resetHooks.push(() => { stake = 0; });
    const anim = Anim();
    function canLeave() { return phase === 'play' ? 'Finish the ride first (cash out or keep guessing).' : null; }
    function addChip() {
      if (phase === 'play' || busy) return;
      if (phase === 'over') { phase = 'bet'; cards = []; msg = ''; }
      const v = selChip * 100;
      if (stake + v > MAX) return toast('Maximum stake is ' + fmt(MAX) + '.');
      if (!Wallet.take('bus', v)) return;
      stake += v; render();
    }
    function clear() { if (phase !== 'bet' || !stake) return; Wallet.refund('bus', stake); stake = 0; render(); }
    function start() {
      if (phase === 'over') { phase = 'bet'; cards = []; }
      if (phase !== 'bet') return;
      if (!stake) return toast('Drag a chip onto the STAKE circle first (or tap a chip).');
      deck = E.shuffle(E.makeDeck(1)); cards = []; step = 0; pot = stake; lastStake = stake; stake = 0;
      anim.reset(); phase = 'play'; msg = 'Step 1: will the card be red or black?'; msgCls = ''; render();
    }
    function again() {
      if (phase === 'play' || busy) return;
      if (phase === 'over') { phase = 'bet'; cards = []; msg = ''; }
      if (stake) { Wallet.refund('bus', stake); stake = 0; }
      if (!Wallet.take('bus', lastStake)) return render();
      stake = lastStake; start();
    }
    function options() {
      switch (step) {
        case 0: return [['red', '♥ Red'], ['black', '♠ Black']];
        case 1: return [['higher', '▲ Higher'], ['lower', '▼ Lower']];
        case 2: return [['inside', '⇥ Inside'], ['outside', '⇤ Outside']];
        case 3: return [[0, '♠ Spades'], [1, '♥ Hearts'], [2, '♦ Diamonds'], [3, '♣ Clubs']];
      }
      return [];
    }
    async function guess(g) {
      if (phase !== 'play' || busy) return;
      const p = E.busWinProb(step, g, cards);
      if (p <= 0) return;
      const m100 = Math.round(E.busMultiplier(p) * 100);
      busy = true;
      const card = deck[cards.length];
      const win = E.busWins(step, g, card, cards);
      cards.push(card);
      if (win) {
        pot = Math.floor(pot * m100 / 100);
        step++;
        if (step === 4) {
          const net = Wallet.settle('bus', pot);
          msg = 'You rode the whole bus! You win ' + fmt(pot) + ' (+' + fmt(net) + ')'; msgCls = 'win'; phase = 'over'; pow('BUS RIDER!', '+' + fmt(net));
        } else { msg = 'Correct! Pot is now ' + fmt(pot) + '. Cash out or keep going.'; msgCls = 'win'; }
      } else {
        Wallet.settle('bus', 0);
        msg = 'Wrong — the card was ' + cardText(card) + '. You lose ' + fmt(lastStake) + '.'; msgCls = 'lose'; phase = 'over'; pot = 0;
      }
      render(); await sleep(350); busy = false; render();
    }
    function cashOut() {
      if (phase !== 'play' || step === 0 || busy) return;
      const net = Wallet.settle('bus', pot);
      msg = 'You got off the bus with ' + fmt(pot) + ' (+' + fmt(net) + ')'; msgCls = 'win'; phase = 'over'; render();
    }
    function render() {
      if (!root) return;
      const steps = STEPS.map((t, i) => {
        const c = cards[i];
        return '<div class="bus-step' + (phase === 'play' && i === step ? ' current' : '') + '"><span class="label">' + (i + 1) + '. ' + t + '</span>' +
          (c ? '<div class="cards">' + cardHTML(c, { anim: anim.get('c' + i, 'flip') }) + '</div>' : '<div class="cards"><div class="bus-slot"></div></div>') + '</div>';
      }).join('');
      let controls = '';
      if (phase === 'play') {
        controls = '<div class="bus-choices">' + options().map(([g, label]) => {
          const p = E.busWinProb(step, g, cards), m = E.busMultiplier(p);
          const after = Math.floor(pot * Math.round(m * 100) / 100);
          return '<button class="btn ' + (step === 0 ? (g === 'red' ? 'red' : 'dark') : step === 3 ? ((g === 1 || g === 2) ? 'red' : 'dark') : 'blue') + '" data-act="guess" data-g="' + g + '"' + (p <= 0 || busy ? ' disabled' : '') + '>' + label +
            '<small>' + (p > 0 ? '×' + m.toFixed(2) + ' → ' + fmt(after) + ' · ' + Math.round(p * 100) + '% chance' : 'impossible') + '</small></button>';
        }).join('') + '</div>' +
          '<div class="row center"><button class="btn green big" data-act="cash"' + (step > 0 && !busy ? '' : ' disabled') + '>Cash out ' + (step > 0 ? fmt(pot) : '') + '</button></div>';
      } else {
        controls = chipTrayHTML() + '<div class="row center">' +
          '<div class="bet-circle" data-act="bet" style="width:90px;height:90px;margin:0">' + (stake ? stackHTML(stake) : '<span class="muted">STAKE</span>') + '</div>' +
          '<button class="btn dark" data-act="clear"' + (stake && phase === 'bet' ? '' : ' disabled') + '>Clear</button>' +
          (lastStake && !stake ? '<button class="btn dark" data-act="again"' + (Wallet.balance >= lastStake ? '' : ' disabled') + '>Ride again ' + fmt(lastStake) + '</button>' : '') +
          '<button class="btn big green" data-act="start"' + (stake ? '' : ' disabled') + '>Get on the bus</button></div>';
      }
      root.innerHTML = gameHead('Ride the Bus', 'House special · stake ' + fmt(100) + ' – ' + fmt(MAX)) +
        '<div class="table">' +
        '<div class="bus-pot">' + (phase === 'play' ? 'Pot: ' + fmt(pot) : '&nbsp;') + '</div>' +
        '<div class="bus-steps">' + steps + '</div>' +
        '<div class="msg ' + msgCls + '">' + msg + '</div>' + controls +
        '<p class="muted" style="text-align:center;font-size:12px">The payout for each guess depends on the cards that are left. Equal ranks lose on Higher/Lower and Inside/Outside. Aces are high.</p>' +
        '</div>';
    }
    function mount(el) {
      root = el; render();
      root.addEventListener('unbet', clear);
      delegate(root, { rules: () => showRules('bus'), bet: addChip, clear, start, again, cash: cashOut, guess: (b) => { const g = b.dataset.g; guess(/^\d$/.test(g) ? +g : g); } });
    }
    return { mount, canLeave, refresh: render, unmount() { root = null; } };
  })();

  /* =========================================================
     TEXAS HOLD'EM vs 3 bots (No-Limit $5/$10)
     ========================================================= */
  const Poker = (() => {
    const SB = 500, BB = 1000, MIN_BUY = 10000, MAX_BUY = 100000;
    const NAMES = ['Lena', 'Marco', 'Yuki', 'Diego', 'Sofia', 'Kofi', 'Anya', 'Felix', 'Priya', 'Oscar', 'Mei', 'Tomás', 'Nora', 'Ravi', 'Elif', 'Jonas', 'Amara', 'Luca'];
    const SEAT_POS = [[50, 84], [10, 46], [50, 13], [90, 46]];
    const BET_POS = [[50, 63], [25, 46], [50, 33], [75, 46]];
    const BTN_POS = [[38, 72], [18, 33], [62, 23], [82, 59]];
    let root, seated = false, players = [], button = 0, hand = null, running = false, humanResolve = null, boardShown = 0, log = [], revealAll = false, buyIn = 50000, resultText = '', resultCls = '';
    Wallet.resetHooks.push(() => { seated = false; hand = null; players = []; });
    const anim = Anim();
    function canLeave() { return running ? 'Finish the hand first.' : null; }
    function newBot() {
      const used = new Set(players.map(p => p.name));
      const free = NAMES.filter(n => !used.has(n));
      const name = free[E.randInt(free.length)];
      return { name, stack: (50 + E.randInt(101)) * BB, human: false, style: { tight: Math.random(), aggr: Math.random(), bluff: Math.random() } };
    }
    function addLog(t) { log.push(t); if (log.length > 120) log.shift(); }
    function sit() {
      const amt = Math.round(buyIn / 100) * 100;
      if (amt < MIN_BUY || amt > MAX_BUY) return toast('Buy-in must be between ' + fmt(MIN_BUY) + ' and ' + fmt(MAX_BUY) + '.');
      if (!Wallet.pokerBuyIn(amt)) return;
      players = [{ name: 'You', stack: amt, human: true }];
      for (let i = 0; i < 3; i++) players.push(newBot());
      button = E.randInt(4); seated = true; log = []; hand = null; resultText = '';
      addLog('You sit down with ' + fmt(amt) + '. Blinds are $5/$10.');
      players.slice(1).forEach(p => addLog(p.name + ' is at the table with ' + fmt(p.stack) + '.'));
      render();
    }
    function leave() {
      if (running || !seated) return;
      const st = players[0].stack;
      Wallet.pokerSync(st); Wallet.pokerCashOut();
      seated = false; hand = null; players = [];
      toast('You leave the table with ' + fmt(st) + '.');
      render();
    }
    function topUp() {
      if (running || !seated) return;
      const room = MAX_BUY - players[0].stack;
      const maxAdd = Math.min(room, Math.floor(Wallet.balance / 100) * 100);
      if (room <= 0) return toast('Your stack is already at the table maximum (' + fmt(MAX_BUY) + ').');
      if (maxAdd < 100) return toast('Not enough money in your balance.');
      let val = maxAdd;
      showModal({
        title: 'Top up your stack',
        html: '<p>Current stack: <b>' + fmt(players[0].stack) + '</b> (max ' + fmt(MAX_BUY) + ').</p><input type="range" id="tu" min="100" max="' + maxAdd + '" step="100" value="' + maxAdd + '" style="width:100%"><p style="font-size:20px;text-align:center">Add <b id="tuv">' + fmt(maxAdd) + '</b></p>',
        onOpen: (bg) => { const r = $('#tu', bg); r.oninput = () => { val = +r.value; $('#tuv', bg).textContent = fmt(val); }; },
        buttons: [{ label: 'Cancel', cls: 'dark' }, {
          label: 'Add chips', cls: 'green', onClick: () => {
            if (!Wallet.pokerBuyIn(val)) return;
            players[0].stack += val; Wallet.pokerSync(players[0].stack); addLog('You add ' + fmt(val) + ' to your stack.'); render();
          }
        }]
      });
    }
    function describe(la) { // la = hand.lastAct
      const you = la.seat === 0, s = you ? '' : 's';
      switch (la.label) {
        case 'Fold': return 'fold' + s;
        case 'Check': return 'check' + s;
        case 'Call': return 'call' + s + ' ' + fmt(la.delta);
        case 'Bet': return 'bet' + s + ' ' + fmt(la.bet);
        case 'Raise': return 'raise' + s + ' to ' + fmt(la.bet);
        case 'All-in': return (you ? 'go' : 'goes') + ' all-in (' + fmt(la.bet) + ')';
      }
      return la.label;
    }
    async function syncBoard() {
      while (hand && boardShown < hand.board.length) {
        const prev = boardShown;
        boardShown = boardShown === 0 ? 3 : boardShown + 1;
        const name = boardShown === 3 ? 'Flop' : boardShown === 4 ? 'Turn' : 'River';
        addLog('— ' + name + ': ' + hand.board.slice(prev, boardShown).map(cardText).join(' ') + ' —');
        render(); await sleep(850);
      }
    }
    async function playHand() {
      if (running || !seated) return;
      if (players[0].stack < BB) return toast('Your stack is below the big blind. Top up or leave.');
      running = true; anim.reset(); boardShown = 0; revealAll = false; resultText = ''; resultCls = '';
      const startStacks = players.map(p => p.stack);
      hand = new E.HoldemHand(players.map(p => ({ name: p.name, stack: p.stack })), button, SB, BB);
      hand.start();
      addLog('━━ New hand · ' + players[button].name + ' has the dealer button ━━');
      addLog(players[hand.sbI].name + ' posts small blind $5, ' + players[hand.bbI].name + ' posts big blind $10.');
      addLog('Your cards: ' + hand.p[0].hole.map(cardText).join(' '));
      render(); await sleep(900);
      while (!hand.finished) {
        const t = hand.turn;
        let d;
        if (t === 0) {
          d = await new Promise(res => { humanResolve = res; render(); });
          humanResolve = null;
        } else {
          render();
          await sleep(hand.p[0].folded ? 450 : 700 + Math.random() * 700);
          try { d = E.botDecide(hand, players[t].style); } catch (e) { console.error(e); d = null; }
        }
        try { hand.act(d.action, d.amount); }
        catch (e) {
          console.error('illegal action', d, e);
          hand.act(hand.legal().canCheck ? 'check' : 'fold');
        }
        addLog((t === 0 ? 'You ' : players[t].name + ' ') + describe(hand.lastAct));
        render();
        if (hand.finished && hand.showdown && boardShown < hand.board.length) { revealAll = true; render(); await sleep(900); }
        await syncBoard();
      }
      // showdown & results
      revealAll = hand.showdown;
      const lines = [];
      if (!hand.showdown) {
        const w = hand.p.findIndex(q => !q.folded);
        lines.push(players[w].name + (w === 0 ? ' win ' : ' wins ') + 'the pot of ' + fmt(hand.won[w]) + ' — everyone else folded');
      } else hand.potDetail.forEach((pd, k) => {
        const share = pd.winners.length > 1 ? ' (split)' : '';
        if (pd.eligible.length === 1) { lines.push(players[pd.winners[0]].name + (pd.winners[0] === 0 ? ' get ' : ' gets ') + fmt(pd.amount) + ' back (uncalled)'); return; }
        const who = pd.winners.map(w => players[w].name).join(' & ');
        const how = hand.showdown ? ' with ' + E.handName(hand.p[pd.winners[0]].eval) : '';
        lines.push(who + (pd.winners.length === 1 && pd.winners[0] === 0 ? ' win ' : ' wins ') + fmt(pd.amount) + (hand.potDetail.length > 1 && k > 0 ? ' side pot' : '') + share + how);
      });
      if (hand.showdown) hand.p.forEach((q, i) => { if (!q.folded) addLog(players[i].name + (i === 0 ? ' show ' : ' shows ') + q.hole.map(cardText).join(' ') + ' — ' + E.handName(q.eval)); });
      lines.forEach(l => addLog('➜ ' + l));
      for (let i = 0; i < 4; i++) players[i].stack = hand.p[i].stack;
      const net = players[0].stack - startStacks[0];
      Wallet.pokerHand(net, hand.p[0].contrib);
      Wallet.pokerSync(players[0].stack);
      resultText = lines.filter(l => !/uncalled/.test(l)).join(' · ') || lines.join(' · ');
      resultCls = net > 0 ? 'win' : net < 0 ? 'lose' : 'push';
      if (net >= 20 * BB) pow('YOU WIN!', '+' + fmt(net));
      button = (button + 1) % 4;
      // Clean-up runs before `running` is cleared, with no await in between, so the
      // player cannot leave or start the next hand while seats are being changed.
      // bots that are (nearly) broke leave; new ones sit down
      for (let i = 1; i < 4; i++) {
        if (players[i].stack < BB) {
          addLog(players[i].name + ' leaves the table.');
          const nb = newBot(); players[i] = nb; addLog(nb.name + ' sits down with ' + fmt(nb.stack) + '.');
        }
      }
      if (players[0].stack === 0) {
        addLog('You are out of chips.');
        Wallet.pokerSync(0); Wallet.pokerCashOut(); seated = false; hand = null;
        toast('You lost your whole stack. Buy in again to keep playing.');
      }
      running = false;
      render();
    }
    function humanAct(action, amount) { if (!humanResolve) return; const r = humanResolve; humanResolve = null; r({ action, amount }); }
    function raiseValue() { const inp = $('#pkAmt', root); return inp ? Math.round(+inp.value) * 100 : 0; }
    function setRaise(cents) {
      const L = hand.legal();
      let v = Math.max(L.minTo, Math.min(L.maxTo, Math.round(cents / 100) * 100));
      const r = $('#pkRange', root), i = $('#pkAmt', root);
      if (r) r.value = v / 100; if (i) i.value = v / 100;
      updateRaiseLabel();
    }
    function updateRaiseLabel() {
      const b = $('[data-act="raise"]', root); if (!b || !hand) return;
      const L = hand.legal(); let v = raiseValue();
      v = Math.max(L.minTo, Math.min(L.maxTo, v));
      b.textContent = (v >= L.maxTo ? 'All-in ' : (L.currentBet === 0 ? 'Bet ' : 'Raise to ')) + fmt(v);
    }
    function seatHTML(i) {
      const p = players[i];
      const q = hand ? hand.p[i] : null;
      const stack = q ? q.stack : p.stack;
      const folded = q && q.folded;
      let cards = '';
      if (q && q.hole.length && !folded) {
        const show = i === 0 || revealAll;
        cards = q.hole.map((c, k) => show ? cardHTML(c, { anim: anim.get('s' + i + 'c' + k + (i === 0 ? '' : 'up'), i === 0 ? 'deal' : 'flip') }) : cardHTML(null, { back: true, anim: anim.get('s' + i + 'c' + k) })).join('');
      }
      const isTurn = hand && !hand.finished && hand.turn === i && running;
      const hn = hand && hand.finished && hand.showdown && !folded && q.eval ? E.handName(q.eval) : '';
      const net = hand && hand.finished ? (hand.won[i] || 0) - q.contrib : 0;
      const won = net > 0;
      const act = q ? (hand.finished ? (net > 0 ? '<span style="color:#137a3f">+' + fmt(net) + '</span>' : '') : q.lastAction) : '';
      const pos = SEAT_POS[i];
      return '<div class="pk-seat' + (isTurn ? ' turn' : '') + (folded ? ' folded' : '') + (won ? ' winner' : '') + '" style="left:' + pos[0] + '%;top:' + pos[1] + '%">' +
        '<div class="small-cards"><div class="cards">' + cards + '</div></div>' +
        '<div class="plate"><div class="name">' + p.name + (q && q.allIn && !hand.finished ? ' <small style="color:var(--red)">ALL-IN</small>' : '') + '</div><div class="stack">' + fmt(stack) + '</div><div class="act">' + act + '</div><div class="hn">' + hn + '</div></div></div>';
    }
    function controlsHTML() {
      if (!seated) return '';
      if (humanResolve && hand && hand.turn === 0) {
        const L = hand.legal(), q = hand.p[0];
        let h = '<button class="btn red" data-act="fold">Fold</button>';
        if (L.canCheck) h += '<button class="btn green" data-act="check">Check</button>';
        else h += '<button class="btn green" data-act="call">' + (L.toCall >= q.stack ? 'Call all-in ' : 'Call ') + fmt(L.toCall) + '</button>';
        if (L.canRaise) {
          const def = L.minTo;
          h += '<span class="row" style="gap:6px;background:rgba(0,0,0,.35);padding:6px 10px;border-radius:10px">' +
            '<input type="range" id="pkRange" min="' + L.minTo / 100 + '" max="' + L.maxTo / 100 + '" step="1" value="' + def / 100 + '">' +
            '$<input type="number" id="pkAmt" min="' + L.minTo / 100 + '" max="' + L.maxTo / 100 + '" step="1" value="' + def / 100 + '">' +
            '<button class="btn small dark" data-act="pmin">Min</button><button class="btn small dark" data-act="phalf">½ Pot</button><button class="btn small dark" data-act="ppot">Pot</button><button class="btn small dark" data-act="pall">All-in</button>' +
            '<button class="btn blue" data-act="raise">Raise</button></span>';
        }
        return h;
      }
      if (running) return '<span class="muted">' + (hand && hand.p[0].folded ? 'You folded — waiting for the hand to finish…' : 'Waiting for ' + (hand ? players[hand.turn].name : '') + '…') + '</span>';
      const low = players[0].stack < BB;
      return '<button class="btn big green" data-act="next"' + (low ? ' disabled' : '') + '>' + (hand ? 'Deal next hand' : 'Deal first hand') + '</button>' +
        '<button class="btn dark" data-act="topup">Top up</button><button class="btn dark" data-act="leave">Leave table (cash out ' + fmt(players[0].stack) + ')</button>' +
        (low ? '<div class="msg lose" style="width:100%">Your stack is below the big blind ($10). Top up or leave the table.</div>' : '');
    }
    function render() {
      if (!root) return;
      if (!seated) {
        const maxB = Math.min(MAX_BUY, Math.floor(Wallet.balance / 100) * 100);
        const can = maxB >= MIN_BUY;
        if (buyIn > maxB) buyIn = maxB; if (buyIn < MIN_BUY) buyIn = MIN_BUY;
        root.innerHTML = gameHead("Texas Hold'em", 'No-Limit · Blinds $5/$10 · 3 computer players') +
          '<div class="table" style="text-align:center;padding:40px 20px">' +
          '<h2 style="font-family:var(--comic);font-weight:400;font-size:42px;letter-spacing:2px;color:var(--yellow);text-shadow:var(--outline),4px 4px 0 var(--ink);margin-top:0">Take a seat</h2>' +
          '<p>You play against 3 computer players. Each has their own style — some are careful, some bluff a lot.</p>' +
          (can ? '<p>Choose your buy-in (' + fmt(MIN_BUY) + ' – ' + fmt(maxB) + '):</p><input type="range" id="buy" min="' + MIN_BUY / 100 + '" max="' + maxB / 100 + '" step="10" value="' + buyIn / 100 + '" style="width:min(400px,90%)">' +
            '<p style="font-family:var(--comic);font-size:38px;letter-spacing:1px;color:var(--yellow);text-shadow:var(--outline),3px 3px 0 var(--ink)" id="buyv">' + fmt(buyIn) + '</p><button class="btn big green" data-act="sit">Sit down</button>'
            : '<p class="msg lose">You need at least ' + fmt(MIN_BUY) + ' to buy in. Your balance is ' + fmt(Wallet.balance) + '.</p>') +
          '</div>';
        const r = $('#buy', root);
        if (r) r.oninput = () => { buyIn = +r.value * 100; $('#buyv', root).textContent = fmt(buyIn); };
        return;
      }
      let center = '', bets = '';
      if (hand) {
        const board = hand.board.slice(0, boardShown).map((c, k) => cardHTML(c, { anim: anim.get('b' + k) })).join('');
        const potNow = hand.finished ? 0 : hand.pot();
        center = '<div class="pk-pot">' + (potNow ? 'Pot: ' + fmt(potNow) : '&nbsp;') + '</div><div class="cards" style="min-width:380px">' + board + '</div>';
        if (!hand.finished) hand.p.forEach((q, i) => { if (q.bet > 0) bets += '<div class="pk-bet" style="left:' + BET_POS[i][0] + '%;top:' + BET_POS[i][1] + '%">' + stackHTML(q.bet) + '</div>'; });
      } else center = '<div class="pk-pot">No-Limit Hold\'em · $5/$10</div>';
      const bp = BTN_POS[hand && !hand.finished ? hand.button : button];
      root.innerHTML = gameHead("Texas Hold'em", 'No-Limit · Blinds $5/$10 · Max buy-in ' + fmt(MAX_BUY)) +
        '<div class="table pk-table"><div class="pk-center">' + center + '</div>' + bets +
        [0, 1, 2, 3].map(seatHTML).join('') +
        '<div class="dealer-btn" style="left:' + bp[0] + '%;top:' + bp[1] + '%">D</div></div>' +
        '<div class="msg ' + resultCls + '">' + (running ? '' : resultText) + '</div>' +
        '<div class="pk-controls">' + controlsHTML() + '</div>' +
        '<div class="pk-log">' + log.slice(-60).map(l => '<div>' + l + '</div>').join('') + '</div>';
      const lg = $('.pk-log', root); if (lg) lg.scrollTop = lg.scrollHeight;
      const rr = $('#pkRange', root), ai = $('#pkAmt', root);
      if (rr && ai) { rr.oninput = () => { ai.value = rr.value; updateRaiseLabel(); }; ai.oninput = () => { rr.value = ai.value; updateRaiseLabel(); }; updateRaiseLabel(); }
    }
    function potRaise(frac) {
      const L = hand.legal(); const pot = hand.pot();
      setRaise(L.currentBet + (pot + L.toCall) * frac);
    }
    function mount(el) {
      root = el; render();
      delegate(root, {
        rules: () => showRules('poker'), sit, leave, topup: topUp, next: playHand,
        fold: () => humanAct('fold'), check: () => humanAct('check'), call: () => humanAct('call'),
        raise: () => { const L = hand.legal(); let v = Math.round(raiseValue() / 100) * 100; v = Math.max(L.minTo, Math.min(L.maxTo, v)); humanAct('raise', v); },
        pmin: () => setRaise(hand.legal().minTo), phalf: () => potRaise(0.5), ppot: () => potRaise(1), pall: () => setRaise(hand.legal().maxTo)
      });
    }
    function unmount() { if (seated && !running) leave(); root = null; }
    return { mount, canLeave, refresh: render, unmount };
  })();

  /* =========================================================
     KENO
     ========================================================= */
  const Keno = (() => {
    const BETS = [100, 200, 500, 1000, 2500, 5000, 10000];
    let root, betI = 0, picks = [], drawn = [], shown = 0, playing = false, lastWin = null, lastHits = null, msg = '', msgCls = '';
    function canLeave() { return playing ? 'Wait for the draw to finish.' : null; }
    function clearDraw() { drawn = []; shown = 0; lastWin = null; lastHits = null; msg = ''; msgCls = ''; }
    function toggle(n) {
      if (playing) return;
      if (drawn.length) clearDraw();
      const i = picks.indexOf(n);
      if (i >= 0) picks.splice(i, 1);
      else { if (picks.length >= 10) { toast('You can pick at most 10 numbers.'); return; } picks.push(n); }
      render();
    }
    function quickPick() {
      if (playing) return;
      clearDraw();
      const n = picks.length || 10;
      picks = E.shuffle(Array.from({ length: 80 }, (_, i) => i + 1)).slice(0, n);
      render();
    }
    function clearPicks() { if (playing) return; clearDraw(); picks = []; render(); }
    async function play() {
      if (playing) return;
      if (!picks.length) return toast('Pick 1 to 10 numbers first (or press Quick pick).');
      const bet = BETS[betI];
      if (!Wallet.take('keno', bet)) return;
      playing = true; clearDraw();
      drawn = E.kenoDraw();
      const ret = E.kenoReturn(bet, picks, drawn);
      Wallet.decide('keno', ret);
      msg = 'Drawing 20 balls…'; render();
      for (let i = 0; i < 20; i++) {
        await sleep(170);
        shown = i + 1; if (root) updateDraw();
      }
      await sleep(250);
      lastHits = E.kenoHits(picks, drawn); lastWin = ret;
      const net = Wallet.settle('keno', ret);
      msg = 'You caught ' + lastHits + ' of ' + picks.length + ' — ' + (ret > 0 ? 'you win ' + fmt(ret) + '!' : 'no win this time.');
      msgCls = net > 0 ? 'win' : ret > 0 ? 'push' : 'lose';
      playing = false; render();
      if (ret >= bet * 100) pow('KENO JACKPOT!', '+' + fmt(net));
      else if (ret >= bet * 10) pow('KENO!', fmt(ret));
    }
    function payRows() {
      const n = picks.length, bet = BETS[betI];
      if (!n) return '<tr><td colspan="3">Pick 1 to 10 numbers to see what they pay.</td></tr>';
      const t = E.KENO_PAYS[n];
      return Object.keys(t).map(Number).sort((a, b) => b - a).map(h =>
        '<tr class="' + (lastHits === h && !playing ? 'hit' : '') + '"><td>Catch ' + h + '</td><td>' + t[h] + '×</td><td>' + fmt(Math.round(bet * t[h])) + '</td></tr>').join('');
    }
    function cellCls(n) {
      const d = drawn.slice(0, shown).indexOf(n) >= 0, p = picks.indexOf(n) >= 0;
      return 'k-cell' + (p ? ' pick' : '') + (d ? (p ? ' hit' : ' drawn') : '');
    }
    function updateDraw() { // during the draw: only touch what changed, so earlier balls don't animate again
      const n = drawn[shown - 1];
      const c = $('[data-n="' + n + '"]', root);
      if (c) { c.className = cellCls(n) + ' just'; }
      const hits = E.kenoHits(picks, drawn.slice(0, shown));
      $('.k-balls', root).innerHTML = ballsHTML();
      $('.k-count', root).textContent = 'Ball ' + shown + ' of 20 · Caught: ' + hits;
    }
    function ballsHTML() { return drawn.slice(0, shown).map(n => '<span class="k-ball' + (picks.indexOf(n) >= 0 ? ' hit' : '') + '">' + n + '</span>').join(''); }
    function render() {
      if (!root) return;
      const bet = BETS[betI];
      let board = '';
      for (let n = 1; n <= 80; n++) board += '<div class="' + cellCls(n) + '" data-act="pick" data-n="' + n + '">' + n + '</div>';
      const hits = drawn.length ? E.kenoHits(picks, drawn.slice(0, shown)) : 0;
      root.innerHTML = gameHead('Keno', 'Pick 1–10 of 80 numbers · 20 are drawn · ' + fmt(BETS[0]) + ' – ' + fmt(BETS[BETS.length - 1])) +
        '<div class="keno">' +
        '<div class="k-left"><div class="k-board">' + board + '</div>' +
        '<div class="k-count">' + (drawn.length ? 'Ball ' + shown + ' of 20 · Caught: ' + hits : 'Your picks: ' + picks.length + ' / 10') + '</div>' +
        '<div class="k-balls">' + ballsHTML() + '</div></div>' +
        '<div class="k-side">' +
        '<div class="label">Paytable · ' + (picks.length || '–') + ' spot' + (picks.length === 1 ? '' : 's') + '</div>' +
        '<table class="vp-pay k-pay"><tr><th>Catch</th><th>Pays</th><th>You get</th></tr>' + payRows() + '</table>' +
        '<div class="row center" style="margin-top:12px">' +
        '<button class="btn dark" data-act="less"' + (playing || betI === 0 ? ' disabled' : '') + '>−</button>' +
        '<div class="lcd"><small>BET</small>' + fmt(bet) + '</div>' +
        '<button class="btn dark" data-act="more"' + (playing || betI === BETS.length - 1 ? ' disabled' : '') + '>+</button></div>' +
        '<div class="row center"><button class="btn dark" data-act="quick"' + (playing ? ' disabled' : '') + '>🎲 Quick pick</button>' +
        '<button class="btn dark" data-act="clearpicks"' + (playing || !picks.length ? ' disabled' : '') + '>Clear</button></div>' +
        '<div class="row center"><button class="btn big red" data-act="play"' + (playing || !picks.length ? ' disabled' : '') + '>' + (drawn.length && !playing ? 'Play again' : 'Play') + '</button></div>' +
        '<div class="msg ' + msgCls + '">' + msg + '</div>' +
        '</div></div>';
    }
    function mount(el) {
      root = el; render();
      delegate(root, {
        rules: () => showRules('keno'), pick: b => toggle(+b.dataset.n), quick: quickPick, clearpicks: clearPicks, play,
        less: () => { if (!playing && betI > 0) { betI--; render(); } },
        more: () => { if (!playing && betI < BETS.length - 1) { betI++; render(); } }
      });
    }
    return { mount, canLeave, refresh: render, unmount() { root = null; } };
  })();

  /* =========================================================
     MONEY WHEEL (Big Six)
     ========================================================= */
  const MoneyWheel = (() => {
    const LIMIT = { '1': 200000, '2': 100000, '5': 100000, '10': 50000, '20': 50000, joker: 25000, logo: 25000 };
    const LOOK = {
      '1': { fill: '#ffd400', text: '#111', label: '$1' }, '2': { fill: '#1e6fd9', text: '#fff', label: '$2' },
      '5': { fill: '#9b4dff', text: '#fff', label: '$5' }, '10': { fill: '#22a35a', text: '#fff', label: '$10' },
      '20': { fill: '#ff8a1f', text: '#111', label: '$20' }, joker: { fill: '#e62e2d', text: '#fff', label: 'JOKER' },
      logo: { fill: '#111', text: '#ffd400', label: 'ACE' }
    };
    const N = E.MW_SEGMENTS.length, SEG = 360 / N;
    Wallet.resetHooks.push(() => { bets = {}; });
    let root, bets = {}, lastBets = null, spinning = false, angle = 0, result = null, history = [], msg = '', msgCls = '';
    function canLeave() { return spinning ? 'Wait for the wheel to stop.' : null; }
    function total() { let t = 0; for (const k in bets) t += bets[k]; return t; }
    function newRound() { if (result !== null) { result = null; msg = ''; msgCls = ''; } }
    function place(type) {
      if (spinning) return;
      newRound();
      const v = selChip * 100;
      if ((bets[type] || 0) + v > LIMIT[type]) return toast('Maximum on ' + LOOK[type].label + ' is ' + fmt(LIMIT[type]) + '.');
      if (!Wallet.take('mw', v)) return;
      bets[type] = (bets[type] || 0) + v; render();
    }
    function removeBet(type) { if (spinning || !bets[type]) return; Wallet.refund('mw', bets[type]); delete bets[type]; render(); }
    function clear() { if (spinning) return; const t = total(); if (t) Wallet.refund('mw', t); bets = {}; render(); }
    function rebet() {
      if (spinning || !lastBets) return;
      newRound(); clear();
      let t = 0; for (const k in lastBets) t += lastBets[k];
      if (!Wallet.take('mw', t)) return render();
      bets = Object.assign({}, lastBets); spin();
    }
    async function spin() {
      if (spinning) return;
      const t = total(); if (!t) return toast('Drag a chip onto $1, $2, $5, $10, $20, Joker or Ace first.');
      spinning = true; newRound();
      const seg = E.mwSpin();
      let ret = 0; for (const k in bets) ret += E.mwReturn(k, bets[k], seg);
      Wallet.decide('mw', ret);
      msg = 'The wheel is spinning…'; msgCls = ''; render();
      // Segment i is drawn centred at i*SEG degrees clockwise from the top; the pointer is at the top.
      const off = (Math.random() - 0.5) * 0.7 * SEG;
      const target = -(seg * SEG + off);
      const delta = ((target - angle) % 360 + 360) % 360;
      angle = angle + 360 * 4 + delta;
      const w = $('.mw-wheel', root);
      w.style.transition = 'transform 6s cubic-bezier(.12,.62,.12,1)';
      w.style.transform = 'rotate(' + angle + 'deg)';
      await sleep(6150);
      angle = ((angle % 360) + 360) % 360;
      const net = Wallet.settle('mw', ret);
      const type = E.MW_SEGMENTS[seg];
      result = type; history.unshift(type); if (history.length > 16) history.pop();
      msg = LOOK[type].label + ' wins (pays ' + E.MW_PAYS[type] + ' to 1) · ' + (net > 0 ? 'You win ' + fmt(net) + '!' : net < 0 ? 'You lose ' + fmt(-net) + '.' : 'You break even.');
      msgCls = net > 0 ? 'win' : net < 0 ? 'lose' : 'push';
      lastBets = Object.assign({}, bets); bets = {};
      spinning = false;
      if (root) { const w2 = $('.mw-wheel', root); w2.style.transition = 'none'; w2.style.transform = 'rotate(' + angle + 'deg)'; }
      render();
      if (net > 0 && (type === 'joker' || type === 'logo')) pow(LOOK[type].label + '!', '+' + fmt(net));
      else if (net > 0 && ret >= 10 * t) pow('BIG WIN!', '+' + fmt(net));
      else if (net > 0) pow(LOOK[type].label + ' WINS!', '+' + fmt(net));
    }
    function drawWheel(cv) {
      const ctx = cv.getContext('2d'), S = cv.width, c = S / 2, R = S / 2 - 6;
      ctx.clearRect(0, 0, S, S);
      ctx.lineJoin = 'round';
      // outer rim
      ctx.beginPath(); ctx.arc(c, c, R, 0, Math.PI * 2); ctx.fillStyle = '#e62e2d'; ctx.fill(); ctx.lineWidth = 8; ctx.strokeStyle = '#111'; ctx.stroke();
      const r1 = R * 0.9, r0 = R * 0.3;
      for (let i = 0; i < N; i++) {
        const type = E.MW_SEGMENTS[i], L = LOOK[type];
        const a0 = (i * SEG - SEG / 2 - 90) * Math.PI / 180, a1 = (i * SEG + SEG / 2 - 90) * Math.PI / 180;
        ctx.beginPath(); ctx.moveTo(c, c); ctx.arc(c, c, r1, a0, a1); ctx.closePath();
        ctx.fillStyle = L.fill; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#111'; ctx.stroke();
        // text, reading from the rim towards the centre
        const am = (i * SEG - 90) * Math.PI / 180;
        ctx.save(); ctx.translate(c + Math.cos(am) * r1 * 0.8, c + Math.sin(am) * r1 * 0.8); ctx.rotate(am + Math.PI / 2);
        ctx.fillStyle = L.text; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const big = type === 'joker' || type === 'logo';
        ctx.font = (big ? 15 : 20) * S / 520 + 'px Bangers, Impact, sans-serif';
        if (big) {
          ctx.font = 22 * S / 520 + 'px sans-serif'; ctx.fillText(type === 'joker' ? '🃏' : '♠', 0, -2);
          ctx.font = 13 * S / 520 + 'px Bangers, Impact, sans-serif';
          L.label.split('').forEach((ch, k) => ctx.fillText(ch, 0, 22 * S / 520 + k * 13 * S / 520));
        } else {
          ctx.fillText(L.label, 0, 0);
        }
        ctx.restore();
        // pegs on the rim
        const ap = (i * SEG + SEG / 2 - 90) * Math.PI / 180;
        ctx.beginPath(); ctx.arc(c + Math.cos(ap) * (R * 0.95), c + Math.sin(ap) * (R * 0.95), 5 * S / 520, 0, Math.PI * 2);
        ctx.fillStyle = '#ffd400'; ctx.fill(); ctx.lineWidth = 2; ctx.stroke();
      }
      // hub
      ctx.beginPath(); ctx.arc(c, c, r0, 0, Math.PI * 2); ctx.fillStyle = '#ffd400'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = '#111'; ctx.stroke();
      ctx.fillStyle = '#e62e2d'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 40 * S / 520 + 'px Bangers, Impact, sans-serif'; ctx.lineWidth = 5; ctx.strokeStyle = '#111';
      ctx.strokeText('BIG SIX', c, c); ctx.fillText('BIG SIX', c, c);
    }
    function spotHTML(type) {
      const L = LOOK[type], won = result === type;
      return '<div class="mw-spot' + (won ? ' won' : '') + '" data-act="bet" data-type="' + type + '" style="--seg:' + L.fill + ';--segtext:' + L.text + '">' +
        '<b>' + (type === 'joker' ? '🃏 ' : type === 'logo' ? '♠ ' : '') + L.label + '</b><small>pays ' + E.MW_PAYS[type] + ':1</small>' +
        '<div class="row center">' + stackHTML(bets[type] || 0) + '</div></div>';
    }
    function render() {
      if (!root) return;
      const t = total();
      $('.mw-controls', root).innerHTML =
        '<div class="msg ' + msgCls + '">' + msg + '</div>' +
        '<div class="mw-spots">' + E.MW_TYPES.map(spotHTML).join('') + '</div>' +
        chipTrayHTML() +
        '<div class="row center"><button class="btn dark" data-act="clear"' + (!spinning && t ? '' : ' disabled') + '>Clear</button>' +
        '<button class="btn dark" data-act="rebet"' + (!spinning && lastBets && !t ? '' : ' disabled') + '>Rebet & Spin</button>' +
        '<button class="btn big green" data-act="spin"' + (!spinning && t ? '' : ' disabled') + '>Spin</button></div>' +
        '<div class="muted" style="text-align:center;margin:6px 0">Total bet: <b style="color:#fff">' + fmt(t) + '</b></div>' +
        '<div class="label" style="margin-top:6px">Last results</div><div class="mw-hist">' +
        (history.length ? history.map(h => '<span style="background:' + LOOK[h].fill + ';color:' + LOOK[h].text + '">' + LOOK[h].label + '</span>').join('') : '<i class="muted">none yet</i>') + '</div>';
    }
    function mount(el) {
      root = el;
      root.innerHTML = gameHead('Money Wheel', 'Big Six · 54 segments · ' + fmt(100) + ' – ' + fmt(200000) + ' per spot') +
        '<div class="table mw-table"><div class="mw-wheel-wrap"><div class="mw-pointer"></div>' +
        '<canvas class="mw-wheel" width="520" height="520" style="transform:rotate(' + angle + 'deg)"></canvas></div>' +
        '<div class="mw-controls"></div></div>';
      const cv = $('.mw-wheel', root);
      drawWheel(cv);
      if (document.fonts && document.fonts.load) document.fonts.load('20px Bangers').then(() => { if (root && cv.isConnected) drawWheel(cv); });
      render();
      root.addEventListener('unbet', e => { const s = e.target.closest('[data-type]'); if (s) removeBet(s.dataset.type); });
      delegate(root, { rules: () => showRules('wheel'), bet: b => place(b.dataset.type), clear, rebet, spin });
    }
    return { mount, canLeave, refresh: render, unmount() { root = null; } };
  })();

  /* =========================================================
     SCRATCH CARDS
     ========================================================= */
  const Scratch = (() => {
    let root, ticket = null, last = null, onResize = null;
    Wallet.resetHooks.push(() => { ticket = null; last = null; });
    function canLeave() { return null; } // an unfinished ticket stays: come back and finish scratching it later
    const amt = c => fmt(c);
    function topPrize(def) { return def.prizes[def.prizes.length - 1][0]; }
    function buy(id) {
      if (ticket && !ticket.done) return toast('Finish scratching your ticket first (or press Reveal all).');
      const def = E.SCRATCH.find(d => d.id === id);
      if (!Wallet.take('scratch', def.price)) return;
      const t = E.scratchBuy(def);
      Wallet.decide('scratch', t.prize);
      ticket = { def, t, open: new Set(), done: false };
      render();
    }
    function regions() { // ids of all scratch spots of the ticket
      const ids = [];
      if (ticket.def.kind === 'numbers') ticket.t.win.forEach((_, i) => ids.push('w' + i));
      ticket.t.cells.forEach((_, i) => ids.push('c' + i));
      return ids;
    }
    function finish() {
      if (!ticket || ticket.done) return;
      ticket.done = true;
      const { def, t } = ticket;
      const net = Wallet.settle('scratch', t.prize);
      last = { name: def.name, prize: t.prize, price: def.price };
      const win = E.scratchWinningCells(def, t);
      win.forEach(i => { const c = $('[data-r="c' + i + '"]', root); if (c) c.classList.add('winner'); });
      renderBar();
      if (t.prize >= def.price * 20) pow('BIG WIN!', fmt(t.prize));
      else if (net > 0) pow('WINNER!', fmt(t.prize));
    }
    function revealAll() {
      if (!ticket || ticket.done) return;
      regions().forEach(id => ticket.open.add(id));
      const cv = $('.sc-cover', root); if (cv) cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
      $$('.sc-spot', root).forEach(x => x.classList.add('open'));
      finish();
    }
    /* ---- the scratch-off coating ---- */
    let cv = null, ctx = null, scratching = null, sinceCheck = 0, touched = false;
    function rectOf(id) { // spot rectangle in canvas pixels
      const el = $('[data-r="' + id + '"]', root); if (!el) return null;
      const z = cv.getBoundingClientRect(), r = el.getBoundingClientRect();
      const sx = cv.width / z.width, sy = cv.height / z.height;
      return { x: (r.left - z.left) * sx, y: (r.top - z.top) * sy, w: r.width * sx, h: r.height * sy };
    }
    function paintCover() {
      const zone = $('.sc-zone', root); if (!zone) return;
      cv = $('.sc-cover', root); ctx = cv.getContext('2d');
      const z = zone.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
      cv.width = Math.max(1, Math.round(z.width * dpr)); cv.height = Math.max(1, Math.round(z.height * dpr));
      ctx.globalCompositeOperation = 'source-over';
      regions().forEach(id => {
        if (ticket.open.has(id)) return;
        const r = rectOf(id); if (!r) return;
        const g = ctx.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h);
        g.addColorStop(0, '#d9d9d9'); g.addColorStop(0.5, '#a9a9a9'); g.addColorStop(1, '#cfcfcf');
        ctx.fillStyle = g; ctx.fillRect(r.x, r.y, r.w, r.h);
        ctx.lineWidth = 2 * dpr; ctx.strokeStyle = '#111'; ctx.strokeRect(r.x + dpr, r.y + dpr, r.w - 2 * dpr, r.h - 2 * dpr);
        ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = Math.min(r.h * 0.55, 30 * dpr) + 'px Bangers, Impact, sans-serif';
        ctx.fillText(id[0] === 'w' ? '?' : '$', r.x + r.w / 2, r.y + r.h / 2 + dpr);
      });
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    }
    function toCanvas(e) { const z = cv.getBoundingClientRect(); return { x: (e.clientX - z.left) * cv.width / z.width, y: (e.clientY - z.top) * cv.height / z.height }; }
    function stroke(a, b) {
      const dpr = cv.width / cv.getBoundingClientRect().width;
      ctx.lineWidth = 34 * dpr;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x + 0.01, b.y); ctx.stroke();
    }
    function checkSpots() {
      if (!ticket || ticket.done) return;
      for (const id of regions()) {
        if (ticket.open.has(id)) continue;
        const r = rectOf(id); if (!r || r.w < 2 || r.h < 2) continue;
        const x = Math.max(0, Math.floor(r.x)), y = Math.max(0, Math.floor(r.y));
        const w = Math.min(cv.width - x, Math.floor(r.w)), h = Math.min(cv.height - y, Math.floor(r.h));
        if (w < 1 || h < 1) continue;
        const data = ctx.getImageData(x, y, w, h).data;
        let clear = 0, tot = 0;
        for (let i = 3; i < data.length; i += 4 * 3) { tot++; if (data[i] < 60) clear++; }
        if (clear / tot > 0.5) {
          ticket.open.add(id);
          ctx.clearRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4);
          const el = $('[data-r="' + id + '"]', root); if (el) el.classList.add('open');
        }
      }
      if (regions().every(id => ticket.open.has(id))) finish();
    }
    function initScratch() {
      paintCover();
      cv.addEventListener('pointerdown', e => {
        if (!ticket || ticket.done) return;
        e.preventDefault();
        try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        const p = toCanvas(e); scratching = { id: e.pointerId, p }; touched = true; stroke(p, p);
      });
      cv.addEventListener('pointermove', e => {
        if (!scratching || e.pointerId !== scratching.id) return;
        e.preventDefault();
        const p = toCanvas(e); stroke(scratching.p, p); scratching.p = p;
        if (++sinceCheck >= 8) { sinceCheck = 0; checkSpots(); }
      });
      const end = e => { if (!scratching || e.pointerId !== scratching.id) return; scratching = null; sinceCheck = 0; checkSpots(); };
      cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    }
    /* ---- ticket faces ---- */
    function spot(id, inner, cls) { return '<div class="sc-spot ' + (cls || '') + (ticket.open.has(id) ? ' open' : '') + '" data-r="' + id + '">' + inner + '</div>'; }
    function faceHTML() {
      const { def, t } = ticket;
      const cells = t.cells;
      if (def.kind === 'match3') return '<div class="sc-grid g3">' + cells.map((a, i) => spot('c' + i, '<b>' + amt(a) + '</b>')).join('') + '</div>';
      if (def.kind === 'symbol') return '<div class="sc-grid g5">' + cells.map((c, i) => spot('c' + i, '<span class="sym' + (c.sym === '7' ? ' seven' : '') + '">' + c.sym + '</span><small>' + amt(c.amt) + '</small>')).join('') + '</div>';
      if (def.kind === 'line') return '<div class="sc-grid g3 big">' + cells.map((s, i) => spot('c' + i, '<span class="sym">' + s + '</span>')).join('') + '</div>';
      if (def.kind === 'hands') return '<div class="sc-grid g2">' + cells.map((c, i) => spot('c' + i, '<div class="hand"><span>YOU <b>' + c.you + '</b></span><span>DEALER <b>' + c.dealer + '</b></span></div><small>' + amt(c.amt) + '</small>')).join('') + '</div>';
      if (def.kind === 'numbers') return '<div class="label sc-sub">Winning numbers</div><div class="sc-grid sc-win" style="grid-template-columns:repeat(' + t.win.length + ',1fr)">' + t.win.map((n, i) => spot('w' + i, '<b>' + n + '</b>', 'winnum')).join('') + '</div>' +
        '<div class="label sc-sub">Your numbers</div><div class="sc-grid ' + (cells.length > 12 ? 'g5' : 'g4') + '">' + cells.map((c, i) => spot('c' + i, (c.star ? '<span class="sym">💰</span>' : '<b>' + c.num + '</b>') + '<small>' + amt(c.amt) + '</small>')).join('') + '</div>';
      return '';
    }
    function legendHTML(def) {
      if (def.kind === 'line') return '<div class="sc-legend">' + def.legend.map(l => '<span>' + l[0] + l[0] + l[0] + ' = ' + amt(l[1]) + '</span>').join('') + '<span>' + def.filler + ' = nothing</span></div>';
      return '';
    }
    function renderBar() {
      const bar = $('.sc-bar', root); if (!bar || !ticket) return;
      const { def, t } = ticket;
      if (!ticket.done) {
        bar.innerHTML = '<div class="msg">Scratch the silver spots with your mouse or finger!</div><div class="row center">' +
          '<button class="btn dark" data-act="revealall">Reveal all</button></div>';
      } else {
        bar.innerHTML = '<div class="msg ' + (t.prize > 0 ? 'win' : 'lose') + '">' + (t.prize > 0 ? 'WINNER! This ticket pays ' + fmt(t.prize) + '!' : 'Not a winner. Better luck next time!') + '</div>' +
          '<div class="row center"><button class="btn dark" data-act="shop">Choose another ticket</button>' +
          '<button class="btn big green" data-act="buy" data-id="' + def.id + '">Buy another ' + def.name + ' (' + fmt(def.price) + ')</button></div>';
      }
    }
    function shopHTML() {
      return '<p class="sc-intro">Pick a ticket, buy it, then scratch off the silver to see if you won. Prizes are paid as soon as the whole ticket is scratched.</p>' +
        (last ? '<div class="msg ' + (last.prize > 0 ? 'win' : 'lose') + '" style="margin-bottom:12px">Last ticket (' + last.name + '): ' + (last.prize > 0 ? 'won ' + fmt(last.prize) : 'no win') + '</div>' : '') +
        '<div class="sc-shop">' + E.SCRATCH.map(def => {
          const st = E.scratchStats(def);
          return '<div class="sc-card" style="--tc:' + def.color + '"><div class="sc-price">' + fmt(def.price) + '</div><h3>' + def.name + '</h3><p>' + def.blurb + '</p>' +
            '<div class="sc-facts"><span>Top prize <b>' + fmt(topPrize(def)) + '</b></span><span>Odds of any win: <b>1 in ' + st.oddsAny.toFixed(2) + '</b></span></div>' +
            '<button class="btn red" data-act="buy" data-id="' + def.id + '">Buy for ' + fmt(def.price) + '</button></div>';
        }).join('') + '</div>';
    }
    function render() {
      if (!root) return;
      if (onResize) { window.removeEventListener('resize', onResize); onResize = null; }
      const head = gameHead('Scratch Cards', '6 different tickets · ' + fmt(E.SCRATCH[0].price) + ' – ' + fmt(E.SCRATCH[E.SCRATCH.length - 1].price));
      if (!ticket || (ticket.done && root.dataset.view === 'shop')) {
        root.innerHTML = head + shopHTML(); return;
      }
      const { def } = ticket;
      root.innerHTML = head +
        '<div class="sc-ticket" style="--tc:' + def.color + '"><div class="sc-top"><span class="sc-name">' + def.name + '</span><span class="sc-tprice">' + fmt(def.price) + '</span></div>' +
        '<div class="sc-how">' + def.blurb + '</div>' + legendHTML(def) +
        '<div class="sc-zone">' + faceHTML() + '<canvas class="sc-cover"></canvas></div>' +
        '<div class="sc-fine">Top prize ' + fmt(topPrize(def)) + ' · Odds of winning any prize: 1 in ' + E.scratchStats(def).oddsAny.toFixed(2) + '</div></div>' +
        '<div class="sc-bar"></div>';
      renderBar();
      if (ticket.done) {
        E.scratchWinningCells(def, ticket.t).forEach(i => { const c = $('[data-r="c' + i + '"]', root); if (c) c.classList.add('winner'); });
        $$('.sc-spot', root).forEach(x => x.classList.add('open'));
        $('.sc-cover', root).style.display = 'none';
        return;
      }
      touched = false;
      initScratch();
      onResize = () => { if (root && ticket && !ticket.done) paintCover(); };
      window.addEventListener('resize', onResize);
      if (document.fonts && document.fonts.load) document.fonts.load('20px Bangers').then(() => { if (root && ticket && !ticket.done && cv && cv.isConnected && !touched && ticket.open.size === 0) paintCover(); });
    }
    function mount(el) {
      root = el; root.dataset.view = ticket && !ticket.done ? 'ticket' : 'shop'; render();
      delegate(root, {
        rules: () => showRules('scratch'),
        buy: b => { root.dataset.view = 'ticket'; buy(b.dataset.id); },
        shop: () => { root.dataset.view = 'shop'; render(); },
        revealall: revealAll
      });
    }
    return { mount, canLeave, refresh: render, unmount() { if (onResize) window.removeEventListener('resize', onResize); onResize = null; scratching = null; root = null; } };
  })();

  /* =========================================================
     RULES / HOW TO PLAY
     ========================================================= */
  const RULES = {
    counting: {
      title: '🧮 Card counting tutorial (Hi-Lo)', html: `
<p>Card counting is a way to keep track of which cards are left in the shoe. It doesn't tell you the next card. It tells you when the <b>remaining</b> cards are good for you, so you can bet more then and less the rest of the time. It's done only in your head, with no tricks.</p>
<h3>1. Why it works</h3>
<ul><li><b>Lots of 10s and Aces left = good for you.</b> You get more Blackjacks (paid 3:2), your doubles on 10 and 11 win more often, and the dealer, who must hit 12–16, busts more.</li>
<li><b>Lots of small cards (2–6) left = good for the dealer.</b> The dealer rarely busts.</li>
<li>So every small card that comes out makes the rest of the shoe a bit better for you, and every big card makes it a bit worse.</li></ul>
<h3>2. The Hi-Lo values</h3>
<table><tr><th>Cards</th><th>Count</th></tr><tr><td>2, 3, 4, 5, 6</td><td><b>+1</b></td></tr><tr><td>7, 8, 9</td><td><b>0</b></td></tr><tr><td>10, J, Q, K, A</td><td><b>−1</b></td></tr></table>
<p>There are 5 "+1" ranks and 5 "−1" ranks, so a full deck adds up to exactly <b>0</b>.</p>
<h3>3. The running count</h3>
<p>Start at <b>0</b> after every shuffle. Add the value of <b>every card you see</b>: your cards, the dealer's cards and the dealer's hole card once it's turned over.</p>
<p><b>Example:</b> you get 5 and K (+1 −1 = 0), the dealer shows 4 (+1) → running count <b>+1</b>. You hit and get a 3 (+1) → <b>+2</b>. The dealer turns over a 6 (+1) and draws a 9 (0) → <b>+3</b>.</p>
<p><b>Trick:</b> cancel pairs. A 5 and a Q together are 0, so you can skip them and only count what's left over.</p>
<h3>4. The true count</h3>
<p>A running count of +6 is huge with 1 deck left, but small with 6 decks left. So divide by the number of decks still in the shoe:</p>
<p style="text-align:center;font-size:20px"><b>True count = running count ÷ decks left</b></p>
<p><b>Example:</b> running count +6 with about 3 decks left → true count <b>+2</b>. Running count +6 with 1.5 decks left → <b>+4</b>.</p>
<p>To guess how many decks are left, look at the "Cards left in shoe" number under the table (52 cards = 1 deck). In a real casino you look at the discard tray. With a single deck the true count is about the same as the running count early on, and bigger than it later in the deck.</p>
<h3>5. How to bet with the count</h3>
<p>Each +1 of true count adds roughly 0.5% to your advantage. You start at about −0.4% with 6 decks, so you're about even at a true count of +1. A simple plan (1 unit = your minimum bet, for example $5):</p>
<table><tr><th>True count</th><th>Bet</th></tr><tr><td>+1 or lower</td><td>1 unit (minimum)</td></tr><tr><td>+2</td><td>2 units</td></tr><tr><td>+3</td><td>3 units</td></tr><tr><td>+4</td><td>4 units</td></tr><tr><td>+5 or more</td><td>5 units or more</td></tr></table>
<p><b>Important:</b> even with a perfect count you only win about 1% of what you bet in the long run, so you still lose lots of hands. Keep your units small compared to your bankroll, or you can go broke before the advantage shows.</p>
<h3>6. Playing changes (the most useful ones)</h3>
<p>Use normal basic strategy, except:</p>
<ul><li><b>Insurance:</b> take it only when the true count is <b>+3 or more</b>. Otherwise always say no.</li>
<li><b>16 vs dealer 10:</b> stand if the running count is above 0. Hit otherwise.</li>
<li><b>15 vs dealer 10:</b> stand at true count +4 or more.</li>
<li><b>12 vs dealer 3:</b> stand at +2 or more. <b>12 vs dealer 2:</b> stand at +3 or more.</li>
<li><b>10 vs dealer 10:</b> double at +4 or more.</li></ul>
<h3>7. Practice here</h3>
<ol><li>Pick the number of decks with the <b>Decks</b> buttons under the table. Start with <b>1 deck</b>: it's easier, and the count swings the most.</li>
<li>Count every card as it's dealt. Play with small bets while you learn.</li>
<li>Press <b>Check my count</b> any time to test yourself.</li>
<li>Stuck? <b>Show count</b> shows the running count, the decks left and the true count. Turn it off again when you want a real challenge.</li>
<li>Pro drill: when you get good, try 6 or 8 decks, where you have to work out the true count.</li></ol>
<h3>Is it allowed?</h3>
<p>Counting in your head isn't cheating, but real casinos don't like it. They use many decks, shuffle early, or ask counters to leave. Using any device to count is illegal in many places. Real casinos are 18+ only. Here it's play money, so practise as much as you like!</p>` },
    blackjack: {
      title: 'Blackjack — How to play', html: `
<p><b>Goal:</b> beat the dealer. Get a hand closer to 21 than the dealer's hand, without going over 21.</p>
<h3>Card values</h3>
<ul><li>2–10 count as their number.</li><li>J, Q and K count as 10.</li><li>An Ace counts as 11 or 1, whichever is better. A hand with an Ace counted as 11 is called <b>soft</b> (shown as e.g. "7 / 17").</li></ul>
<h3>How a round works</h3>
<ol><li>Drag a chip onto the betting circle (or just tap a chip to add it). Add as many chips as you like, then click <b>Deal</b>. To take your bet back, drag the stack off the circle or click <b>Clear</b>.</li>
<li>You get 2 cards face up. The dealer gets one card face up and one face down (the "hole card").</li>
<li>If the dealer shows an Ace or a 10-value card, the dealer secretly checks for Blackjack. If the dealer has it, the round ends right away and you only lose your original bet.</li>
<li>You play your hand: <b>Hit</b> (take a card), <b>Stand</b> (stop), <b>Double</b>, <b>Split</b> or <b>Surrender</b>.</li>
<li>If you go over 21 you <b>bust</b> and lose, even if the dealer busts later.</li>
<li>Then the dealer plays: the dealer must hit on 16 or less and must stand on 17 or more — including soft 17.</li></ol>
<h3>Your options</h3>
<ul><li><b>Double down:</b> double your bet on your first two cards and get exactly one more card.</li>
<li><b>Split:</b> two cards of the same value (like 8-8 or K-Q) can be split into two hands. You place a second bet of the same size. You can split up to 4 hands. Doubling after a split is allowed.</li>
<li><b>Split Aces</b> get only one card each, and Ace + 10 after a split counts as 21, not Blackjack.</li>
<li><b>Surrender:</b> give up your first two cards and get half your bet back (only as your first decision).</li>
<li><b>Insurance:</b> when the dealer shows an Ace you may bet half your bet that the dealer has Blackjack. It pays 2:1. (Experts usually say no.)</li></ul>
<h3>Payouts</h3>
<table><tr><th>Result</th><th>Pays</th></tr><tr><td>Blackjack (Ace + 10-value card as first two cards)</td><td>3 to 2 ($10 bet wins $15)</td></tr><tr><td>Normal win</td><td>1 to 1</td></tr><tr><td>Insurance</td><td>2 to 1</td></tr><tr><td>Tie ("push")</td><td>Your bet is returned</td></tr></table>
<h3>Table rules</h3><p>You choose how many decks are in the shoe: 1, 2, 4, 6 (default) or 8. Change it with the <b>Decks</b> buttons under the table, between hands. Changing it brings a freshly shuffled shoe. The shoe is reshuffled when the cut card comes out: after about 60% of a single deck, 70% of 2 decks and 75% of 4, 6 or 8 decks. Bets $1 – $5,000. With 6 decks the house edge with perfect basic strategy is about 0.4%. Fewer decks are better for you: with 1 deck it is close to zero. (Real casinos often pay only 6:5 for Blackjack on single-deck games to make up for that. Here it is always 3:2.)</p>
<p>Want to try counting cards? Click <b>🧮 Counting tutorial</b> under the table.</p>
<h3>Keyboard</h3>
<table><tr><th>Key</th><th>What it does</th></tr><tr><td>1 – 6</td><td>Add a $1 / $5 / $25 / $100 / $500 / $1K chip</td></tr><tr><td>Space or Enter</td><td>Deal (or Rebet &amp; Deal after a hand)</td></tr><tr><td>Backspace</td><td>Clear your bet</td></tr><tr><td>H · S · D · P</td><td>Hit · Stand · Double · Split</td></tr><tr><td>R</td><td>Surrender while playing a hand, Rebet before one</td></tr><tr><td>Y · N</td><td>Take / refuse insurance</td></tr></table>
<h3>Basic strategy tips</h3>
<ul><li>Always split Aces and 8s. Never split 10s or 5s.</li><li>Stand on hard 17 or more. Hit hard 12–16 when the dealer shows 7 or higher.</li><li>Double 11 against anything except an Ace, and 10 against 2–9.</li><li>Stand on hard 12–16 when the dealer shows 2–6 (but hit 12 against 2 or 3).</li></ul>` },
    roulette: {
      title: 'European Roulette — How to play', html: `
<p>The wheel has 37 pockets: <b>0</b> (green) and <b>1–36</b> (18 red, 18 black). Bet on where the ball will land.</p>
<h3>How to bet</h3>
<ol><li>Drag a chip from the tray onto the layout: a number, the line between two numbers, the corner of four numbers, or an outside box. (You can also tap a chip to pick it, then click spots.) The numbers a spot covers light up.</li><li>Click <b>SPIN</b>. To take a bet back, drag it off the layout, right-click it, or use <b>Undo</b>/<b>Clear</b>.</li></ol>
<h3>Bets and payouts</h3>
<table><tr><th>Bet</th><th>Covers</th><th>Pays</th></tr>
<tr><td>Straight (one number, incl. 0)</td><td>1</td><td>35 to 1</td></tr>
<tr><td>Split (line between 2 numbers)</td><td>2</td><td>17 to 1</td></tr>
<tr><td>Street (bottom edge of a column of 3)</td><td>3</td><td>11 to 1</td></tr>
<tr><td>Trio (0-1-2 or 0-2-3)</td><td>3</td><td>11 to 1</td></tr>
<tr><td>Corner (where 4 numbers meet)</td><td>4</td><td>8 to 1</td></tr>
<tr><td>First Four (0-1-2-3)</td><td>4</td><td>8 to 1</td></tr>
<tr><td>Six Line (two streets)</td><td>6</td><td>5 to 1</td></tr>
<tr><td>Dozen (1st/2nd/3rd 12) or Column (2:1)</td><td>12</td><td>2 to 1</td></tr>
<tr><td>Red/Black, Even/Odd, 1–18/19–36</td><td>18</td><td>1 to 1</td></tr></table>
<p>"35 to 1" means a $1 bet wins $35 and you keep your $1. When <b>0</b> comes up, all outside bets (red/black, even/odd, dozens, …) lose.</p>
<h3>Odds</h3><p>Every bet has the same house edge: 2.7% (1/37). Limits: $1 – $1,000 per spot.</p>` },
    baccarat: {
      title: 'Baccarat — How to play', html: `
<p>Two hands are dealt: <b>Player</b> and <b>Banker</b>. You don't play a hand yourself — you just bet on which hand will be closer to <b>9</b>. All drawing is automatic.</p>
<h3>Card values</h3>
<ul><li>Ace = 1, 2–9 = their number, 10/J/Q/K = 0.</li><li>Only the last digit of the total counts: 7 + 8 = 15 → <b>5</b>.</li></ul>
<h3>Bets and payouts</h3>
<table><tr><th>Bet</th><th>Pays</th><th>House edge</th></tr>
<tr><td>Player</td><td>1 to 1</td><td>1.24%</td></tr>
<tr><td>Banker</td><td>0.95 to 1 (5% commission is taken from wins)</td><td>1.06%</td></tr>
<tr><td>Tie</td><td>8 to 1</td><td>14.4%</td></tr>
<tr><td>Player Pair / Banker Pair (first two cards same rank)</td><td>11 to 1</td><td>≈10.4%</td></tr></table>
<p>If the hand is a tie, Player and Banker bets are returned (push).</p>
<h3>Drawing rules (done automatically)</h3>
<ul><li>If either hand has 8 or 9 with the first two cards (a <b>natural</b>), both stand.</li>
<li><b>Player</b> draws a third card on 0–5 and stands on 6–7.</li>
<li>If the Player stood, the <b>Banker</b> draws on 0–5 and stands on 6–7.</li>
<li>If the Player drew a third card, the Banker follows this table:</li></ul>
<table><tr><th>Banker total</th><th>Banker draws if Player's 3rd card is…</th></tr>
<tr><td>0, 1, 2</td><td>always draws</td></tr><tr><td>3</td><td>anything except 8</td></tr><tr><td>4</td><td>2–7</td></tr><tr><td>5</td><td>4–7</td></tr><tr><td>6</td><td>6–7</td></tr><tr><td>7</td><td>stands</td></tr></table>
<p>8 decks are used. The bead road shows the history of results.</p>` },
    videopoker: {
      title: 'Video Poker (Jacks or Better) — How to play', html: `
<ol><li>Choose a coin value ($1, $5 or $25) and how many coins to bet (1–5) with <b>BET ONE</b>. <b>BET MAX</b> bets 5 coins and deals at once.</li>
<li>Press <b>DEAL</b>: you get 5 cards.</li>
<li>Click the cards you want to keep — they show <b>HELD</b>.</li>
<li>Press <b>DRAW</b>: the other cards are replaced from the same deck.</li>
<li>Your final hand is paid by the paytable.</li></ol>
<h3>Paytable (coins returned per hand)</h3>
<table><tr><th>Hand</th><th>1</th><th>2</th><th>3</th><th>4</th><th>5 coins</th></tr>
${E.VP_TABLE.map(r => '<tr><td>' + r.name + '</td>' + r.pays.map(p => '<td>' + p + '</td>').join('') + '</tr>').join('')}</table>
<p>"Jacks or Better" means a pair of Jacks, Queens, Kings or Aces. A pair of 10s or lower pays nothing. A pair of Jacks gives your bet back. Betting 5 coins pays 4000 for a Royal Flush instead of 1250 — that's why players bet max.</p>
<h3>Hand ranks</h3><p>Royal Flush (A-K-Q-J-10 same suit) › Straight Flush › Four of a Kind › Full House › Flush › Straight › Three of a Kind › Two Pair › Jacks or Better.</p>
<h3>Tips</h3><ul><li>Always keep any paying hand, except: break up a pair to go for a Royal when you hold 4 cards of a Royal Flush.</li><li>Keep a low pair rather than drawing 5 new cards.</li><li>With nothing, keep high cards (J, Q, K, A), at most 2 of different suits.</li></ul>
<p>With perfect play this 9/6 machine pays back 99.54%.</p>` },
    slots: {
      title: 'Lucky Sevens Slots — How to play', html: `
<p>Choose your bet with <b>−</b> and <b>+</b> and press <b>SPIN</b>. Keyboard: <b>Space</b> or <b>Enter</b> spins, <b>↑</b> / <b>↓</b> change the bet. Your bet is split equally over <b>10 paylines</b> (a $1 spin = 10¢ per line).</p>
<h3>Line pays (× line bet)</h3><p>Matching symbols must start on the <b>leftmost reel</b> and go left to right without a gap.</p>
<table><tr><th>Symbol</th><th>3 in a row</th><th>4 in a row</th><th>5 in a row</th></tr>
${[7, 6, 5, 4, 3, 2, 0, 1].map(s => '<tr><td style="font-size:20px">' + (s === E.WILD ? '⭐ WILD' : (s === 6 ? '<b style="color:#e62e2d">7</b>' : E.SLOT_SYMBOLS[s].glyph)) + '</td>' + E.SLOT_PAYS[s].map(p => '<td>' + p + '×</td>').join('') + '</tr>').join('')}</table>
<h3>Special symbols</h3>
<ul><li><b>WILD</b> replaces any symbol except 💎. Each line pays only its best win.</li>
<li><b>💎 Scatter</b> pays anywhere on the screen, multiplied by your <b>total</b> bet: 3 💎 = ${E.SCATTER_PAYS[3]}×, 4 💎 = ${E.SCATTER_PAYS[4]}×, 5 💎 = ${E.SCATTER_PAYS[5]}×. Scatter wins are added to line wins.</li></ul>
<h3>The 10 paylines</h3>
<ol><li>Middle row</li><li>Top row</li><li>Bottom row</li><li>V shape (top – middle – bottom – middle – top)</li><li>Upside-down V</li><li>Top, top, middle, bottom, bottom</li><li>Bottom, bottom, middle, top, top</li><li>Middle, top, top, top, middle</li><li>Middle, bottom, bottom, bottom, middle</li><li>Zig-zag top/middle</li></ol>
<p>Return to player (RTP): <b>95.86%</b>, calculated exactly over all 24,300,000 reel positions. About 1 spin in 3 wins something (often less than your bet).</p>` },
    bus: {
      title: 'Ride the Bus — How to play', html: `
<p>A house special, based on the famous card game. Put down a stake and make up to <b>4 guesses</b> with one shuffled 52-card deck. Every correct guess multiplies your pot. One wrong guess and you lose your stake.</p>
<h3>The 4 steps</h3>
<ol><li><b>Red or Black?</b> Guess the colour of card 1.</li>
<li><b>Higher or Lower?</b> Will card 2 be higher or lower than card 1? (Same rank = you lose.)</li>
<li><b>Inside or Outside?</b> Will card 3 be between cards 1 and 2, or outside them? (Same rank as either = you lose.)</li>
<li><b>Which suit?</b> Guess the suit of card 4: ♠ ♥ ♦ ♣.</li></ol>
<p>Aces are <b>high</b> (2 is lowest, Ace is highest).</p>
<h3>Payouts</h3>
<p>Each button shows its multiplier and your real chance of winning, calculated from the cards still in the deck. For example Red/Black pays ×1.90, a suit guess about ×3.80. Risky guesses pay more, safe guesses pay less.</p>
<p>After each correct guess you can <b>cash out</b> and take the pot, or keep riding. After step 4 the pot is paid automatically.</p>
<p>The house edge is 5% on most guesses (never less than 3%) — so in the long run the house wins, like every casino game.</p>` },
    keno: {
      title: 'Keno — How to play', html: `
<p>Keno is a lottery game. There are <b>80 numbers</b>. You pick between <b>1 and 10</b> of them (these are your "spots"). Then <b>20 numbers are drawn</b> at random. The more of your numbers are drawn ("caught"), the more you win.</p>
<ol><li>Click numbers on the board to pick them (click again to un-pick). <b>Quick pick</b> chooses random numbers for you: as many as you have picked now, or 10 if you have none.</li>
<li>Choose your bet with <b>−</b> and <b>+</b> ($1 – $100).</li>
<li>Press <b>Play</b>. 20 balls are drawn. Your caught numbers turn red.</li>
<li>You are paid from the paytable for the number of spots you picked. Press <b>Play again</b> to play the same numbers.</li></ol>
<h3>Paytable (× your bet, your bet included)</h3>
<table><tr><th>Spots</th><th>Pays</th><th>Payback</th></tr>
${Object.keys(E.KENO_PAYS).map(s => '<tr><td>' + s + '</td><td>' + Object.keys(E.KENO_PAYS[s]).map(Number).sort((a, b) => b - a).map(h => 'catch ' + h + ' = ' + E.KENO_PAYS[s][h] + '×').join(', ') + '</td><td>' + (E.kenoRTP(+s) * 100).toFixed(1) + '%</td></tr>').join('')}</table>
<p>Example: you pick 5 numbers and bet $2. If 4 of them are drawn you get 16 × $2 = <b>$32</b>.</p>
<p>With 10 spots, catching <b>0</b> also pays (3×): it is very hard to miss all 10!</p>
<p>Payback is calculated exactly. On average Keno returns about 90–94% of what is bet (the house edge is 6–10%).</p>` },
    wheel: {
      title: 'Money Wheel — How to play', html: `
<p>Also called the <b>Big Six wheel</b>. A big wheel with <b>54 segments</b> is spun. Bet on the segment you think will stop at the pointer at the top.</p>
<ol><li>Drag chips onto <b>$1, $2, $5, $10, $20, Joker</b> or <b>Ace</b> (or tap a chip, then click a spot). You can bet on several spots. Drag a stack off a spot to take it back.</li>
<li>Press <b>Spin</b>. When the wheel stops, the segment under the pointer wins.</li></ol>
<h3>The wheel and payouts</h3>
<table><tr><th>Spot</th><th>Segments</th><th>Pays</th><th>House edge</th></tr>
${E.MW_TYPES.map(t => '<tr><td>' + (t === 'joker' ? '🃏 Joker' : t === 'logo' ? '♠ Ace (casino logo)' : '$' + t) + '</td><td>' + E.MW_SEGMENTS.filter(x => x === t).length + ' of 54</td><td>' + E.MW_PAYS[t] + ' to 1</td><td>' + (E.mwEdge(t) * 100).toFixed(1) + '%</td></tr>').join('')}</table>
<p>"Pays 5 to 1" means a $1 bet on $5 gives you $5 profit plus your $1 back. Losing bets are taken.</p>
<p>The safest bet is $1 (wins 4 out of 9 spins). The Joker and Ace pay the most but only win 1 time in 54.</p>` },
    scratch: {
      title: 'Scratch Cards — How to play', html: `
<p>Buy a ticket, then scratch off the silver spots with your mouse or finger (click/touch and rub). A spot opens when about half of it is scratched. <b>Reveal all</b> opens everything at once. When the whole ticket is open, any prize is paid to your balance.</p>
<p>Just like real lottery tickets, each ticket is "printed" in advance from a fixed list of prizes: scratching does not change what is under the silver. If you leave a ticket, it waits for you; if you close the page, its prize is paid out automatically.</p>
<h3>The 6 tickets</h3>
<ul>
<li><b>Lucky Clover ($1):</b> 9 amounts. Find the <b>same amount 3 times</b> and win it.</li>
<li><b>Hot 7s ($2):</b> 10 spots. Every <b>7</b> wins the prize shown under it. More than one 7 = you win all of them.</li>
<li><b>Treasure Hunt ($3):</b> a 3×3 grid. <b>3 of the same treasure in a line</b> (row, column or diagonal) wins the prize in the legend. ☠️ never wins.</li>
<li><b>Blackjack 21 ($5):</b> 4 hands. In each hand, if <b>YOU beat the DEALER</b> (higher total, ties lose), you win that hand's prize.</li>
<li><b>Lucky Numbers ($10):</b> 4 winning numbers and 12 of your numbers. Each of your numbers that <b>matches a winning number</b> wins the prize under it.</li>
<li><b>Gold Rush Millions ($20):</b> 5 winning numbers and 20 of your numbers. Match a winning number, or find a <b>💰</b>, to win the prize under it. Top prize $100,000.</li></ul>
<h3>Odds and payback</h3>
<table><tr><th>Ticket</th><th>Top prize</th><th>Any prize</th><th>Payback</th></tr>
${E.SCRATCH.map(d => { const st = E.scratchStats(d); return '<tr><td>' + d.name + ' (' + fmt(d.price) + ')</td><td>' + fmt(d.prizes[d.prizes.length - 1][0]) + '</td><td>1 in ' + st.oddsAny.toFixed(2) + '</td><td>' + (st.rtp * 100).toFixed(1) + '%</td></tr>'; }).join('')}</table>
<p>Many "wins" only give your money back (for example winning $1 on a $1 ticket). Like real lottery tickets, scratch cards pay back only about 63–72% on average, less than most casino games.</p>
<h3>All prizes</h3>
${E.SCRATCH.map(d => '<p><b>' + d.name + ':</b> ' + d.prizes.slice().reverse().map(([p, n]) => fmt(p) + ' (1 in ' + Math.round(E.SCRATCH_RUN / n).toLocaleString('en-US') + ')').join(', ') + '</p>').join('')}` },
    poker: {
      title: "Texas Hold'em — How to play", html: `
<p>You play No-Limit Texas Hold'em against 3 computer players. Win chips by having the best 5-card hand at the end, or by making everyone else fold.</p>
<h3>A hand step by step</h3>
<ol><li><b>Blinds:</b> the two players left of the dealer button (D) post forced bets: small blind $5 and big blind $10.</li>
<li><b>Pre-flop:</b> everyone gets 2 secret cards. Betting starts left of the big blind.</li>
<li><b>Flop:</b> 3 shared cards are dealt face up. Another betting round.</li>
<li><b>Turn:</b> a 4th shared card. Betting round.</li>
<li><b>River:</b> a 5th shared card. Last betting round.</li>
<li><b>Showdown:</b> the remaining players show their cards. The best 5-card hand made from your 2 cards and the 5 shared cards wins the pot.</li></ol>
<p>The button moves one seat to the left after every hand.</p>
<h3>Actions</h3>
<ul><li><b>Check:</b> pass without betting (only if nobody has bet).</li><li><b>Bet / Raise:</b> put in more chips. A raise must be at least as big as the last bet or raise. "No-Limit" means you may bet all your chips.</li>
<li><b>Call:</b> match the current bet.</li><li><b>Fold:</b> give up your hand.</li>
<li><b>All-in:</b> if you can't match a bet you can still call with all your chips. You can then only win the part of the pot you matched (extra chips go to a <b>side pot</b>).</li></ul>
<h3>Hand rankings (best to worst)</h3>
<table><tr><th>Hand</th><th>Example</th></tr>
<tr><td>Royal Flush</td><td>A♠ K♠ Q♠ J♠ 10♠</td></tr><tr><td>Straight Flush</td><td>9♥ 8♥ 7♥ 6♥ 5♥</td></tr><tr><td>Four of a Kind</td><td>K K K K + any</td></tr>
<tr><td>Full House</td><td>Q Q Q 7 7</td></tr><tr><td>Flush (5 of one suit)</td><td>A♦ J♦ 8♦ 6♦ 2♦</td></tr><tr><td>Straight (5 in a row)</td><td>10 9 8 7 6 (A-2-3-4-5 counts too)</td></tr>
<tr><td>Three of a Kind</td><td>8 8 8 + 2 others</td></tr><tr><td>Two Pair</td><td>J J 4 4 + 1</td></tr><tr><td>One Pair</td><td>A A + 3 others</td></tr><tr><td>High Card</td><td>nothing of the above</td></tr></table>
<p>Ties are broken by the next-highest cards (kickers). Equal hands split the pot.</p>
<h3>Table rules</h3>
<ul><li>Buy-in $100 – $1,000. You can top up between hands (up to $1,000) or leave and take your chips back to your balance.</li><li>There is no rake (the casino takes nothing from pots).</li><li>When a computer player runs out of chips, a new one sits down.</li></ul>
<h3>Tips</h3><ul><li>Play fewer hands, but play strong ones (big pairs, A-K, A-Q) aggressively.</li><li>Position matters: acting last (on the button) is an advantage.</li><li>Compare the price of a call to the size of the pot before chasing a draw.</li></ul>` }
  };
  function showRules(id) { const r = RULES[id]; showModal({ title: r.title, html: r.html }); }

  /* =========================================================
     APP / LOBBY
     ========================================================= */
  const GAMES = [
    { id: 'blackjack', mod: Blackjack, icon: '🂡', title: 'Blackjack', desc: 'Beat the dealer to 21. 3:2 blackjack, double, split, surrender, insurance.', tag: 'Cards' },
    { id: 'roulette', mod: Roulette, icon: '🎡', title: 'European Roulette', desc: 'Single-zero wheel with every classic bet: numbers, splits, corners, red/black…', tag: 'Table' },
    { id: 'poker', mod: Poker, icon: '♠', title: "Texas Hold'em", desc: 'No-Limit poker against 3 computer players with different styles.', tag: 'Poker' },
    { id: 'videopoker', mod: VideoPoker, icon: '🃏', title: 'Video Poker', desc: 'Jacks or Better, 9/6 full-pay machine. Hold, draw, win.', tag: 'Machine' },
    { id: 'baccarat', mod: Baccarat, icon: '🎴', title: 'Baccarat', desc: 'Player or Banker? Punto Banco with real drawing rules and side bets.', tag: 'Cards' },
    { id: 'slots', mod: Slots, icon: '🎰', title: 'Lucky Sevens Slots', desc: '5 reels, 10 paylines, wilds and diamond scatters. 95.9% RTP.', tag: 'Machine' },
    { id: 'bus', mod: Bus, icon: '🚌', title: 'Ride the Bus', desc: 'House special: 4 card guesses, the pot grows each step. Cash out any time.', tag: 'Special' },
    { id: 'scratch', mod: Scratch, icon: '🎟️', title: 'Scratch Cards', desc: '6 different tickets from $1 to $20. Scratch with your mouse or finger!', tag: 'Instant' }
  ];
  // Shelved games: the code above still works, they are just not shown in the lobby.
  // To bring one back, move its line into GAMES.
  const SHELVED = [
    { id: 'keno', mod: Keno, icon: '🎱', title: 'Keno', desc: 'Pick up to 10 of 80 numbers, 20 balls are drawn. Catch 10 of 10 for 10,000×!', tag: 'Lottery' },
    { id: 'wheel', mod: MoneyWheel, icon: '🎪', title: 'Money Wheel', desc: 'The Big Six wheel: bet on $1, $2, $5, $10, $20, Joker or Ace and spin.', tag: 'Wheel' }
  ];
  const App = {
    current: null,
    show(id) {
      if (this.current) {
        const reason = this.current.mod.canLeave && this.current.mod.canLeave();
        if (reason) { toast(reason); return false; }
        if (this.current.mod.unmount) this.current.mod.unmount();
      }
      const main = $('main');
      main.innerHTML = '';
      window.scrollTo(0, 0);
      if (!id) { this.current = null; this.lobby(); return true; }
      const g = GAMES.find(x => x.id === id) || SHELVED.find(x => x.id === id); // shelved games are only reachable from code (tests)
      if (!g) { this.current = null; this.lobby(); return true; }
      this.current = g;
      const el = document.createElement('div'); main.appendChild(el);
      g.mod.mount(el);
      return true;
    },
    lobby() {
      $('main').innerHTML = '<div class="lobby-title"><h1>Golden Ace Casino</h1><p>Choose a game. Every game has a 📖 <b>How to play</b> button.</p></div>' +
        '<div class="games">' + GAMES.map(g => '<div class="game-tile" data-game="' + g.id + '"><span class="tag">' + g.tag + '</span><div class="icon">' + g.icon + '</div><h3>' + g.title + '</h3><p>' + g.desc + '</p></div>').join('') + '</div>';
      $$('.game-tile').forEach(t => t.onclick = () => this.show(t.dataset.game));
    },
    refresh() { if (this.current && this.current.mod.refresh) this.current.mod.refresh(); renderBalance(); }
  };
  function showStats() {
    const s = Wallet.s.stats;
    showModal({
      title: 'Your stats', html: '<table>' +
        '<tr><td>Balance</td><td><b>' + fmt(Wallet.s.balance) + '</b></td></tr>' +
        (() => { const u = upDown(); return '<tr><td>' + (u >= 0 ? 'You\'re up' : 'You\'re down') + ' (since your ' + fmt(START) + ' start)</td><td><b style="color:' + (u > 0 ? '#1f9d55' : u < 0 ? 'var(--red)' : 'inherit') + '">' + (u > 0 ? '+' : u < 0 ? '−' : '') + fmt(Math.abs(u)) + '</b></td></tr>'; })() +
        (Wallet.s.poker ? '<tr><td>Chips at the poker table</td><td>' + fmt(Wallet.s.poker) + '</td></tr>' : '') +
        '<tr><td>Highest balance</td><td>' + fmt(s.peak) + '</td></tr>' +
        '<tr><td>Rounds played</td><td>' + s.rounds.toLocaleString('en-US') + '</td></tr>' +
        '<tr><td>Total bet</td><td>' + fmt(s.wagered) + '</td></tr>' +
        '<tr><td>Total paid back to you</td><td>' + fmt(s.returned) + '</td></tr>' +
        '<tr><td>Biggest single win</td><td>' + fmt(s.biggestWin) + '</td></tr>' +
        '<tr><td>Times reset</td><td>' + s.resets + '</td></tr></table>' +
        '<p class="muted">Every casino game has a house edge, so over many rounds the casino wins. That is why real casinos make money!</p>'
    });
  }
  function confirmReset() {
    const busy = (App.current && App.current.mod.canLeave && App.current.mod.canLeave());
    if (busy) return toast(busy);
    showModal({
      title: 'Start over?', html: '<p>This sets your balance back to <b>' + fmt(START) + '</b>. Bets that are on the table now are cleared.</p>',
      buttons: [{ label: 'Cancel', cls: 'dark' }, {
        label: 'Reset to ' + fmt(START), cls: 'red', onClick: () => {
          if (App.current) { if (App.current.mod.unmount) App.current.mod.unmount(); App.current = null; }
          Wallet.reset(); toast('Balance reset to ' + fmt(START)); App.lobby();
        }
      }]
    });
  }

  function init() {
    const back = Wallet.load();
    renderBalance();
    $('#homeBtn').onclick = () => App.show(null);
    $('.logo').onclick = () => App.show(null);
    $('#statsBtn').onclick = showStats;
    // light / dark mode (saved in this browser)
    const themeBtn = $('#themeBtn');
    const showTheme = () => { const d = document.documentElement.dataset.theme === 'dark'; themeBtn.textContent = d ? '☀️ Light' : '🌙 Dark'; };
    themeBtn.onclick = () => {
      const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = t; showTheme();
      try { localStorage.setItem('goldenAceCasino.theme', t); } catch (e) { /* not saved */ }
    };
    showTheme();
    $('#resetBtn').onclick = confirmReset;
    $('#modal-bg').addEventListener('click', e => { if (e.target.id === 'modal-bg') closeModal(false); });
    Drag.init();
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(false); });
    // game keys go to the open game (Blackjack and Slots have them); ignored while a pop-up is open or you are typing
    document.addEventListener('keydown', e => {
      const g = App.current;
      if (!g || !g.mod.onKey || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if ($('#modal-bg').classList.contains('show') || (e.target.closest && e.target.closest('input, textarea, select'))) return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key.toLowerCase();
      if (g.mod.onKey(k)) {
        e.preventDefault();
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); // so Space can't also click a focused button
      }
    });
    App.lobby();
    if (back.paid > 0 || back.refunded > 0) toast('Welcome back! ' + (back.refunded > 0 ? fmt(back.refunded) + ' from an unfinished round was returned to you. ' : '') + (back.paid > 0 ? fmt(back.paid) + ' won in a round that had already finished was paid out.' : ''));
    else if (back.settled > 0) toast('Welcome back! A round you left had already been decided (no win) and was settled.');
    checkBroke();
  }
  // expose for tests
  window.Casino = { Wallet, App, fmt, pow, bj: Blackjack.debug };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
