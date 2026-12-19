/* ============================================================
   SHARED CORE: money formatting + the wallet.
   Used by both casinos (Ace and NOVA), so they share one balance.
   All money is in whole cents.
   ============================================================ */
const Core = (function () {
  'use strict';
  function fmt(c) {
    const neg = c < 0; c = Math.abs(Math.round(c));
    const d = Math.floor(c / 100), ce = c % 100;
    let s = '$' + d.toLocaleString('en-US');
    if (ce) s += '.' + String(ce).padStart(2, '0');
    return (neg ? '-' : '') + s;
  }

  const STORE_KEY = 'goldenAceCasino.v1';
  const TABS_KEY = 'goldenAceCasino.tabs';
  const START = 100000; // $1,000.00
  const BONUS = 250000; // $2,500.00 free money...
  const BONUS_MS = 4 * 60 * 60 * 1000; // ...that can be collected every 4 hours
  const TAB_ID = Math.random().toString(36).slice(2) + Date.now().toString(36);

  /* ---- Open pages (tabs) ----
     Both casinos can be open at the same time in different tabs. Each open page writes a heartbeat.
     On start-up, unfinished rounds are only settled when no other page is open (the other page may still be playing them). */
  function readTabs() { try { const t = JSON.parse(localStorage.getItem(TABS_KEY)); return t && typeof t === 'object' ? t : {}; } catch (e) { return {}; } }
  let gone = false; // set when this page is being left for the other casino
  function beat() {
    if (gone) return;
    try {
      const t = readTabs(), now = Date.now();
      for (const k in t) if (now - t[k] > 8000) delete t[k];
      t[TAB_ID] = now; localStorage.setItem(TABS_KEY, JSON.stringify(t));
    } catch (e) { /* storage unavailable */ }
  }
  function otherTabsOpen() { const t = readTabs(), now = Date.now(); for (const k in t) if (k !== TAB_ID && now - t[k] < 6000) return true; return false; }
  function leave() { gone = true; try { const t = readTabs(); delete t[TAB_ID]; localStorage.setItem(TABS_KEY, JSON.stringify(t)); } catch (e) { /* ignore */ } }

  function valid(s) { return s && typeof s === 'object' && typeof s.balance === 'number' && isFinite(s.balance) && s.balance >= 0; }

  const Wallet = {
    s: null,
    mine: new Set(),        // game keys this page has put money on (the others belong to another open tab)
    onChange: null,         // set by the page: redraw the balance etc.
    onMessage: null,        // set by the page: show a short message
    fresh() { return { balance: START, inPlay: {}, pending: {}, poker: 0, bonusAt: 0, stats: { rounds: 0, wagered: 0, returned: 0, biggestWin: 0, peak: START, resets: 0, bonuses: 0, bonusTotal: 0 } }; },
    norm(s) {
      s.stats = Object.assign(this.fresh().stats, s.stats || {});
      if (!s.inPlay || typeof s.inPlay !== 'object') s.inPlay = {};
      if (!s.pending || typeof s.pending !== 'object') s.pending = {};
      if (typeof s.poker !== 'number' || !isFinite(s.poker) || s.poker < 0) s.poker = 0;
      if (typeof s.bonusAt !== 'number' || !isFinite(s.bonusAt) || s.bonusAt < 0) s.bonusAt = 0; // old saves: the first bonus is ready now
      return s;
    },
    load() {
      let s = null;
      try { s = JSON.parse(localStorage.getItem(STORE_KEY)); } catch (e) { s = null; }
      if (!valid(s)) s = this.fresh();
      this.norm(s);
      let refunded = 0, paid = 0, settled = 0;
      if (!otherTabsOpen()) {
        // Unfinished rounds: if the result was already decided (e.g. the wheel was spinning, a ball was dropped)
        // the round is finished and paid. Otherwise the bet is given back.
        const pend = s.pending;
        for (const k in s.inPlay) {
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
      }
      this.s = s; this.save();
      beat(); setInterval(beat, 2000);
      window.addEventListener('pagehide', leave);
      window.addEventListener('pageshow', e => { if (e.persisted) { gone = false; beat(); this.sync(); if (this.onChange) this.onChange(); } }); // came back with the Back button
      // another tab changed the money: pick up its numbers
      window.addEventListener('storage', e => { if (e.key === STORE_KEY) { this.sync(); if (this.onChange) this.onChange(); } });
      return { refunded, paid, settled };
    },
    // re-read the saved wallet before every change, so two open tabs never overwrite each other's money
    sync() { let s = null; try { s = JSON.parse(localStorage.getItem(STORE_KEY)); } catch (e) { s = null; } if (valid(s)) this.s = this.norm(s); },
    save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(this.s)); } catch (e) { /* storage unavailable: keep in memory */ } },
    get balance() { return this.s.balance; },
    inPlayTotal() { let t = 0; for (const k in this.s.inPlay) t += this.s.inPlay[k] || 0; return t; },
    otherInPlay() { let t = 0; for (const k in this.s.inPlay) if (!this.mine.has(k)) t += this.s.inPlay[k] || 0; return t; },
    msg(m) { if (this.onMessage) this.onMessage(m); },
    take(game, c) {
      this.sync();
      c = Math.round(c); if (c <= 0) return true;
      if (c > this.s.balance) { this.msg('Not enough money for that.'); return false; }
      this.mine.add(game);
      this.s.balance -= c; this.s.inPlay[game] = (this.s.inPlay[game] || 0) + c; this.changed(); return true;
    },
    refund(game, c) {
      this.sync();
      c = Math.min(Math.round(c), this.s.inPlay[game] || 0); if (c <= 0) return;
      this.s.balance += c; this.s.inPlay[game] -= c; this.changed();
    },
    decide(game, ret) { // the result of the round is known (before the animation): saved so a page reload can't undo it
      this.sync(); this.s.pending[game] = Math.round(ret); this.save();
    },
    settle(game, ret) { // ends a round: returns net win/loss
      this.sync();
      ret = Math.round(ret);
      delete this.s.pending[game];
      const staked = this.s.inPlay[game] || 0;
      this.s.inPlay[game] = 0; this.s.balance += ret;
      this.count(staked, ret);
      this.changed(); return ret - staked;
    },
    // ends one of several rounds that run at the same time in one game (e.g. Plinko balls still falling)
    settlePart(game, staked, ret) {
      this.sync();
      staked = Math.min(Math.round(staked), this.s.inPlay[game] || 0); ret = Math.round(ret);
      this.s.inPlay[game] = (this.s.inPlay[game] || 0) - staked; this.s.balance += ret;
      if (typeof this.s.pending[game] === 'number') { this.s.pending[game] -= ret; if (this.s.inPlay[game] <= 0 || this.s.pending[game] < 0) delete this.s.pending[game]; }
      this.count(staked, ret);
      this.changed(); return ret - staked;
    },
    count(staked, ret) {
      const st = this.s.stats; st.rounds++; st.wagered += staked; st.returned += ret;
      if (ret - staked > st.biggestWin) st.biggestWin = ret - staked;
    },
    pokerBuyIn(c) { this.sync(); c = Math.round(c); if (c > this.s.balance) { this.msg('Not enough money for that.'); return false; } this.s.balance -= c; this.s.poker += c; this.changed(); return true; },
    pokerSync(stack) { this.sync(); this.s.poker = stack; this.changed(); },
    pokerHand(net, wagered) { this.sync(); const st = this.s.stats; st.rounds++; if (net > st.biggestWin) st.biggestWin = net; st.wagered += wagered; st.returned += wagered + net; this.changed(); },
    pokerCashOut() { this.sync(); this.s.balance += this.s.poker; this.s.poker = 0; this.changed(); },
    /* ---- the free bonus: no reset, you collect $2,500 every 4 hours ---- */
    bonusLeft() { // milliseconds until the next bonus can be collected (0 = ready)
      const now = Date.now();
      if (this.s.bonusAt - now > BONUS_MS) { // the device clock was turned back: never wait more than 4 hours
        this.sync(); this.s.bonusAt = now + BONUS_MS; this.save();
      }
      return Math.max(0, this.s.bonusAt - now);
    },
    claimBonus() {
      this.sync();
      if (this.bonusLeft() > 0) return false; // already collected (maybe in another tab)
      this.s.balance += BONUS; this.s.bonusAt = Date.now() + BONUS_MS;
      this.s.stats.bonuses++; this.s.stats.bonusTotal += BONUS;
      this.changed(); return true;
    },
    isBroke() { return this.s.balance < 100 && this.inPlayTotal() === 0 && this.s.poker === 0; },
    upDown() { return this.s.balance + this.inPlayTotal() + this.s.poker - START - this.s.stats.bonusTotal; }, // wins minus losses (bonuses don't count)
    changed() {
      const worth = this.s.balance + this.s.poker;
      if (worth > this.s.stats.peak) this.s.stats.peak = worth;
      this.save(); if (this.onChange) this.onChange();
    }
  };

  // 3:59:07 style countdown
  function fmtLeft(ms) { const t = Math.ceil(ms / 1000), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, sec = t % 60; return h + ':' + String(m).padStart(2, '0') + ':' + String(sec).padStart(2, '0'); }
  // 3h 59m style
  function fmtLeftWords(ms) { const t = Math.ceil(ms / 60000), h = Math.floor(t / 60), m = t % 60; return h ? h + 'h ' + m + 'm' : m + ' min'; }

  return { fmt, START, BONUS, BONUS_MS, STORE_KEY, Wallet, otherTabsOpen, leaveTab: leave, fmtLeft, fmtLeftWords };
})();
