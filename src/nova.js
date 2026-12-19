/* ============================================================
   NOVA ORIGINALS — the page (lobby, 7 originals + Blackjack and Baccarat)
   Uses Core.Wallet, so the balance is shared with Ace Casino.
   ============================================================ */
(function () {
  'use strict';
  const N = Nova, W = Core.Wallet, fmt = Core.fmt, START = Core.START;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const sleep = ms => new Promise(res => setTimeout(res, ms));
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------------- icons ---------------- */
  const LOGO = Logos.nova;
  const ICON = { // small outline icons (nav + panel titles)
    mines: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 3h12l4 6-10 12L2 9z"/><path d="M2 9h20M12 21 8 9l4-6 4 6z"/></svg>',
    plinko: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="4" r="2"/><circle cx="8" cy="10" r="2"/><circle cx="16" cy="10" r="2"/><circle cx="4" cy="16" r="2"/><circle cx="12" cy="16" r="2"/><circle cx="20" cy="16" r="2"/><rect x="2" y="20" width="20" height="2.5" rx="1"/></svg>',
    crash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21c6 0 11-4 15-13"/><path d="M14 6l5-2-1 5"/><path d="M3 3v18h18"/></svg>',
    dice: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8" cy="8" r="1.4" fill="currentColor"/><circle cx="16" cy="16" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/></svg>',
    limbo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/></svg>',
    towers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="5" y="15" width="14" height="6" rx="1"/><rect x="7" y="9" width="10" height="6" rx="1"/><rect x="9" y="3" width="6" height="6" rx="1"/></svg>',
    coinflip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><ellipse cx="12" cy="12" rx="6" ry="9"/><path d="M12 3c4 0 8 4 8 9s-4 9-8 9"/></svg>',
    blackjack: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="5" width="11" height="16" rx="2" transform="rotate(-10 8.5 13)"/><rect x="10" y="3" width="11" height="16" rx="2" transform="rotate(8 15.5 11)"/><path d="M15.6 8.2l1.6 2.4-1.9 2.2-1.6-2.4z" fill="currentColor" stroke="none"/></svg>',
    baccarat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="2" y="5" width="9" height="14" rx="2"/><rect x="13" y="5" width="9" height="14" rx="2"/><path d="M5 10h3v4H5zM16 10h3v4h-3z" fill="currentColor" stroke="none"/></svg>'
  };
  const ART = { // big colourful pictures for the lobby cards
    mines: '<svg viewBox="0 0 100 100"><polygon points="22,30 78,30 94,48 50,92 6,48" fill="#4ade80"/><polygon points="22,30 78,30 94,48 6,48" fill="#86efac"/><polygon points="36,30 64,30 72,48 28,48" fill="#bbf7d0"/><polygon points="28,48 72,48 50,92" fill="#22c55e"/><polygon points="6,48 28,48 50,92" fill="#16a34a"/></svg>',
    plinko: '<svg viewBox="0 0 100 100">' + [[50, 18], [36, 38], [64, 38], [22, 58], [50, 58], [78, 58], [8, 78], [36, 78], [64, 78], [92, 78]].map(p => '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="5" fill="#fbcfe8"/>').join('') + '<circle cx="57" cy="47" r="9" fill="#fde047" stroke="#f59e0b" stroke-width="3"/></svg>',
    crash: '<svg viewBox="0 0 100 100"><path d="M6 92C40 90 66 70 84 24" fill="none" stroke="#fed7aa" stroke-width="6" stroke-linecap="round"/><path d="M6 92C40 90 66 70 84 24L94 92Z" fill="#fb923c" opacity=".35"/><g transform="translate(84 22) rotate(38)"><path d="M0-16C7-9 7 4 4 10H-4C-7 4-7-9 0-16Z" fill="#fff"/><circle cy="-4" r="3" fill="#38bdf8"/><path d="M-4 10L-9 16L-4 13ZM4 10L9 16L4 13Z" fill="#f43f5e"/><path d="M-3 12L0 22L3 12Z" fill="#fde047"/></g></svg>',
    dice: '<svg viewBox="0 0 100 100"><rect x="14" y="14" width="72" height="72" rx="16" fill="#ecfeff" transform="rotate(-12 50 50)"/><g transform="rotate(-12 50 50)" fill="#0e7490"><circle cx="32" cy="32" r="7"/><circle cx="68" cy="32" r="7"/><circle cx="50" cy="50" r="7"/><circle cx="32" cy="68" r="7"/><circle cx="68" cy="68" r="7"/></g></svg>',
    limbo: '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#ede9fe"/><circle cx="50" cy="50" r="28" fill="#a78bfa"/><circle cx="50" cy="50" r="16" fill="#ede9fe"/><circle cx="50" cy="50" r="6" fill="#7c3aed"/><path d="M50 50L88 12" stroke="#fde047" stroke-width="5" stroke-linecap="round"/><path d="M88 12l-14 2 12 12z" fill="#fde047"/></svg>',
    towers: '<svg viewBox="0 0 100 100"><rect x="14" y="66" width="72" height="22" rx="5" fill="#fde68a"/><rect x="24" y="42" width="52" height="22" rx="5" fill="#fcd34d"/><rect x="34" y="18" width="32" height="22" rx="5" fill="#fbbf24"/><polygon points="50,2 56,14 44,14" fill="#fff"/></svg>',
    coinflip: '<svg viewBox="0 0 100 100"><ellipse cx="50" cy="52" rx="34" ry="38" fill="#a16207"/><ellipse cx="46" cy="50" rx="34" ry="38" fill="#fde047"/><ellipse cx="46" cy="50" rx="25" ry="29" fill="none" stroke="#ca8a04" stroke-width="4"/><path d="M46 30l6 13 14 1-11 9 4 14-13-8-13 8 4-14-11-9 14-1z" fill="#ca8a04"/></svg>',
    blackjack: '<svg viewBox="0 0 100 100"><g transform="rotate(-14 38 56)"><rect x="12" y="22" width="48" height="68" rx="7" fill="#fff"/><text x="19" y="40" font-size="15" font-weight="900" fill="#111" font-family="system-ui,Arial">A</text><path d="M36 46c7 9 14 13 14 20a7 7 0 0 1-12 5l2 8h-8l2-8a7 7 0 0 1-12-5c0-7 7-11 14-20z" fill="#111"/></g><g transform="rotate(12 64 50)"><rect x="40" y="16" width="48" height="68" rx="7" fill="#fff"/><text x="47" y="34" font-size="15" font-weight="900" fill="#e11d48" font-family="system-ui,Arial">K</text><path d="M64 70c-10-8-16-13-16-20a8 8 0 0 1 16-3 8 8 0 0 1 16 3c0 7-6 12-16 20z" fill="#e11d48"/></g></svg>',
    baccarat: '<svg viewBox="0 0 100 100"><g transform="rotate(-10 34 52)"><rect x="10" y="20" width="46" height="66" rx="7" fill="#fff"/><text x="17" y="38" font-size="15" font-weight="900" fill="#e11d48" font-family="system-ui,Arial">9</text><path d="M33 44l12 14-12 14-12-14z" fill="#e11d48"/></g><g transform="rotate(10 66 52)"><rect x="44" y="20" width="46" height="66" rx="7" fill="#fff"/><text x="51" y="38" font-size="15" font-weight="900" fill="#111" font-family="system-ui,Arial">8</text><circle cx="67" cy="52" r="6" fill="#111"/><circle cx="61" cy="62" r="6" fill="#111"/><circle cx="73" cy="62" r="6" fill="#111"/><path d="M65 62h4l2 10h-8z" fill="#111"/></g></svg>'
  };
  const GEM = '<svg viewBox="0 0 100 100"><polygon points="22,30 78,30 94,48 50,92 6,48" fill="#22c55e"/><polygon points="22,30 78,30 94,48 6,48" fill="#86efac"/><polygon points="36,30 64,30 72,48 28,48" fill="#dcfce7"/><polygon points="6,48 28,48 50,92" fill="#16a34a"/></svg>';
  const BOMB = '<svg viewBox="0 0 100 100"><g stroke="#fca5a5" stroke-width="7" stroke-linecap="round"><path d="M50 8v14M50 78v14M8 50h14M78 50h14M20 20l10 10M70 70l10 10M80 20 70 30M30 70 20 80"/></g><circle cx="50" cy="50" r="27" fill="#ef4444"/><circle cx="41" cy="41" r="8" fill="#fecaca"/></svg>';
  const STAR = '<svg viewBox="0 0 100 100"><path d="M50 6C54 36 64 46 94 50C64 54 54 64 50 94C46 64 36 54 6 50C36 46 46 36 50 6Z" fill="currentColor"/></svg>';
  const MOON = '<svg viewBox="0 0 100 100"><path d="M62 10A42 42 0 1 0 90 66 34 34 0 1 1 62 10Z" fill="currentColor"/></svg>';

  const GAMES = [
    { id: 'mines', title: 'Mines', desc: 'Find the gems, dodge the mines. Cash out whenever you like.', g: 'linear-gradient(160deg,#2563eb,#172554)', glow: 'rgba(37,99,235,.6)', mod: Mines },
    { id: 'plinko', title: 'Plinko', desc: 'Drop balls through the pegs. Up to 1,100×.', g: 'linear-gradient(160deg,#db2777,#4a0d2e)', glow: 'rgba(219,39,119,.6)', mod: Plinko },
    { id: 'crash', title: 'Crash', desc: 'The rocket climbs… cash out before it crashes!', g: 'linear-gradient(160deg,#ea580c,#431407)', glow: 'rgba(234,88,12,.6)', mod: Crash },
    { id: 'dice', title: 'Dice', desc: 'Roll over or under. You choose the odds.', g: 'linear-gradient(160deg,#0891b2,#083344)', glow: 'rgba(8,145,178,.6)', mod: Dice },
    { id: 'limbo', title: 'Limbo', desc: 'Pick a target multiplier, up to 10,000×.', g: 'linear-gradient(160deg,#7c3aed,#2e1065)', glow: 'rgba(124,58,237,.6)', mod: Limbo },
    { id: 'towers', title: 'Towers', desc: 'Climb 8 floors. Every floor raises the prize.', g: 'linear-gradient(160deg,#d97706,#451a03)', glow: 'rgba(217,119,6,.6)', mod: Towers },
    { id: 'coinflip', title: 'Coinflip', desc: 'Heads or tails. Double your bet (1.98×).', g: 'linear-gradient(160deg,#4f46e5,#1e1b4b)', glow: 'rgba(79,70,229,.6)', mod: Coinflip },
    { id: 'blackjack', table: true, tag: 'PAYS 3:2', title: 'Blackjack', desc: 'Beat the dealer to 21. Double, split, surrender.', g: 'linear-gradient(160deg,#0d9488,#042f2e)', glow: 'rgba(13,148,136,.6)', mod: Blackjack },
    { id: 'baccarat', table: true, tag: '8 DECKS', title: 'Baccarat', desc: 'Player or Banker: whose hand gets closest to 9?', g: 'linear-gradient(160deg,#be123c,#4c0519)', glow: 'rgba(190,18,60,.6)', mod: Baccarat }
  ];

  /* ---------------- toast, modal ---------------- */
  let toastTimer = null;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600); }
  let modalDismissible = true;
  function showModal(o) {
    const bg = $('#modal-bg'); modalDismissible = o.dismissible !== false;
    bg.innerHTML = '<div class="modal" role="dialog"><h2></h2><div class="mbody"></div><div class="buttons"></div></div>';
    $('h2', bg).textContent = o.title || ''; $('.mbody', bg).innerHTML = o.html || '';
    (o.buttons || [{ label: 'Close' }]).forEach(b => {
      const el = document.createElement('button'); el.className = 'nv-btn ' + (b.cls || ''); el.textContent = b.label;
      el.onclick = () => { if (b.onClick && b.onClick() === false) return; closeModal(true); };
      $('.buttons', bg).appendChild(el);
    });
    bg.classList.add('show');
  }
  function closeModal(force) { if (!force && !modalDismissible) return; $('#modal-bg').classList.remove('show'); $('#modal-bg').innerHTML = ''; scheduleBrokeCheck(); }

  /* ---------------- balance ---------------- */
  let upShown = false;
  function renderBalance() {
    if (!W.s) return;
    $('#bal').textContent = fmt(W.s.balance);
    $('.nv-bal').classList.toggle('big', W.s.balance >= 10000000); // $100,000+: less room in the phone top bar
    const onTable = W.inPlayTotal() + W.s.poker;
    $('#onTable').textContent = onTable > 0 ? '+ ' + fmt(onTable) + ' in play' : '';
    const up = W.upDown(), el = $('#upDown');
    const txt = up > 0 ? '▲ ' + fmt(up) + ' up' : up < 0 ? '▼ ' + fmt(-up) + ' down' : '● even';
    if (el.textContent !== txt) {
      el.innerHTML = up > 0 ? '▲ ' + fmt(up) + '<span class="ud-w"> up</span>' : up < 0 ? '▼ ' + fmt(-up) + '<span class="ud-w"> down</span>' : '● even'; // same text as txt; the word is hidden on phones
      el.className = 'updown ' + (up > 0 ? 'up' : up < 0 ? 'down' : 'even');
      el.title = 'Wins minus losses (free bonuses do not count)';
      if (upShown) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
      upShown = true;
    }
    if (App.current && App.current.mod.refresh) App.current.mod.refresh();
  }
  let brokeTimer = null;
  function scheduleBrokeCheck() { clearTimeout(brokeTimer); brokeTimer = setTimeout(checkBroke, 1400); }
  function checkBroke() {
    if (!W.isBroke()) { brokeShown = false; return; }
    if ($('#modal-bg').classList.contains('show') || (brokeShown && W.bonusLeft() > 0)) return;
    const left = W.bonusLeft();
    brokeShown = true;
    if (left === 0) showModal({
      title: 'You are out of money!', dismissible: false,
      html: '<p>Your balance is ' + fmt(W.s.balance) + ', which is not enough for a bet.</p><p>Good news: your free <b>' + fmt(Core.BONUS) + '</b> bonus is ready.</p>',
      buttons: [{ label: '🎁 Collect ' + fmt(Core.BONUS), cls: 'green', onClick: () => { claimBonus(); } }]
    });
    else showModal({
      title: 'You are out of money!',
      html: '<p>Your balance is ' + fmt(W.s.balance) + ', which is not enough for a bet.</p><p>Your next free <b>' + fmt(Core.BONUS) + '</b> is ready in <b class="bonus-cd">' + Core.fmtLeft(left) + '</b>. Come back then and collect it with the 🎁 button at the top.</p>',
      buttons: [{ label: 'OK' }]
    });
  }
  let brokeShown = false;

  /* ---------------- free bonus: $2,500 every 4 hours ---------------- */
  let bonusWasReady = null;
  function renderBonus() {
    const btn = $('#bonusBtn'); if (!btn || !W.s) return;
    const left = W.bonusLeft(), ready = left === 0;
    $('#bonusTx').textContent = ready ? 'Collect ' + fmt(Core.BONUS) : Core.fmtLeft(left);
    btn.classList.toggle('ready', ready);
    btn.title = ready ? 'Your free ' + fmt(Core.BONUS) + ' bonus is ready' : 'Next free ' + fmt(Core.BONUS) + ' in ' + Core.fmtLeftWords(left);
    $$('.bonus-cd').forEach(e => { e.textContent = Core.fmtLeft(left); });
    if (ready && bonusWasReady === false && W.isBroke()) {
      if ($('#modal-bg').classList.contains('show') && $('.bonus-cd')) closeModal(true);
      brokeShown = false; checkBroke();
    }
    bonusWasReady = ready;
  }
  function claimBonus() {
    if (W.claimBonus()) toast('🎁 ' + fmt(Core.BONUS) + ' collected! The next one is ready in 4 hours.');
    else toast('Next free ' + fmt(Core.BONUS) + ' in ' + Core.fmtLeftWords(W.bonusLeft()) + '.');
    renderBonus();
  }
  W.onChange = () => { renderBalance(); renderBonus(); scheduleBrokeCheck(); };
  W.onMessage = toast;

  /* ---------------- bet amount (shared by all NOVA games, remembered) ---------------- */
  const BET_KEY = 'goldenAceCasino.novaBet';
  let betC = 100;
  try { const b = +localStorage.getItem(BET_KEY); if (b >= N.MIN_BET && b <= N.MAX_BET && b === Math.round(b)) betC = b; } catch (e) { /* default $1 */ }
  function betField() {
    return '<div class="field lockable"><div class="lbl"><span>Bet amount</span><span class="muted">$0.10 – $10,000</span></div>' +
      '<div class="nv-input"><span>$</span><input class="bet-in" inputmode="decimal" autocomplete="off" aria-label="Bet amount" value="' + (betC / 100).toFixed(2) + '">' +
      '<button class="q" data-q="half" title="Half">½</button><button class="q" data-q="dbl" title="Double">2×</button><button class="q" data-q="max" title="Your whole balance (up to $10,000)">Max</button></div></div>';
  }
  let onBetChange = null;
  function setBet(c, quiet) {
    c = Math.round(c);
    if (c < N.MIN_BET) { c = N.MIN_BET; if (!quiet) toast('The smallest bet is $0.10.'); }
    if (c > N.MAX_BET) { c = N.MAX_BET; if (!quiet) toast('The biggest bet is $10,000.'); }
    betC = c; try { localStorage.setItem(BET_KEY, String(c)); } catch (e) { /* not saved */ }
    $$('.bet-in').forEach(i => { i.value = (c / 100).toFixed(2); });
    if (onBetChange) onBetChange();
  }
  function readInput() { // take what was typed in the box (also when Bet is pressed straight after typing)
    const i = $('.bet-in'); if (!i) return;
    const v = parseFloat(String(i.value).replace(/[$,\s]/g, ''));
    if (!isFinite(v) || v <= 0) { toast('Type a bet amount, like 5 or 2.50'); setBet(betC, true); return; }
    if (Math.round(v * 100) !== betC) setBet(Math.round(v * 100)); else i.value = (betC / 100).toFixed(2);
  }
  function bindBet(root) {
    const i = $('.bet-in', root);
    i.addEventListener('change', readInput);
    i.addEventListener('keydown', e => { if (e.key === 'Enter') i.blur(); });
    $$('[data-q]', root).forEach(b => b.onclick = () => {
      readInput(); W.sync();
      if (b.dataset.q === 'half') setBet(Math.max(N.MIN_BET, Math.floor(betC / 2)), true);
      else if (b.dataset.q === 'dbl') setBet(Math.min(N.MAX_BET, betC * 2));
      else setBet(Math.max(N.MIN_BET, Math.min(N.MAX_BET, W.s.balance)), true);
    });
  }
  function readBet() { // the bet to place now, or 0 (with a message) if it can't be placed
    readInput(); W.sync();
    if (betC > W.s.balance) { toast('Not enough money: lower your bet (balance ' + fmt(W.s.balance) + ').'); return 0; }
    return betC;
  }
  function lock(root, on) {
    root.classList.toggle('locked', on);
    $$('.lockable input, .lockable select, .lockable button', root).forEach(e => { e.disabled = on; });
  }
  function layout(id, panel, stage) {
    const g = GAMES.find(x => x.id === id);
    return '<div class="nv-game"><aside class="nv-panel"><div class="nv-head"><h2>' + ICON[id] + g.title + '</h2><button class="nv-rules" data-rules>How to play</button></div>' +
      betField() + panel + '</aside><section class="nv-stage"><div class="hist"></div>' + stage + '</section></div>';
  }
  function addHist(root, text, win) {
    const h = $('.hist', root); if (!h) return;
    const s = document.createElement('span'); s.className = win ? 'w' : 'l'; s.textContent = text;
    h.appendChild(s); while (h.children.length > 8) h.removeChild(h.firstChild);
  }
  function setMsg(root, html, cls) { const m = $('.result-msg', root); if (m) { m.innerHTML = html; m.className = 'result-msg ' + (cls || ''); } }
  function m4Of(t100) { return t100 * 100; }
  const pct = x => x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%';
  function parseNum(v) { return parseFloat(String(v).replace(/[×x%,\s]/gi, '')); }

  /* =========================================================
     DICE
     ========================================================= */
  function Dice() {
    let root = null, t100 = 5000, over = false, busy = false;
    const clampT = v => Math.max(N.DICE_MIN, Math.min(N.DICE_MAX, Math.round(v)));
    function canLeave() { return busy ? 'Wait for the roll.' : null; }
    function mount(el) {
      root = el;
      el.innerHTML = layout('dice',
        '<div class="field"><div class="lbl"><span>Profit on win</span></div><div class="nv-input"><span>$</span><input class="profit" readonly tabindex="-1"></div></div>' +
        '<button class="nv-play" data-play>Roll</button><div class="result-msg"></div>',
        '<div class="dice-wrap"><div class="dice-scale"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span></div>' +
        '<div class="dice-bar"><div class="dice-track"><div class="g"></div><div class="dice-marker"><div>50.00</div></div></div>' +
        '<input type="range" min="0" max="10000" step="1" aria-label="Target"></div></div>' +
        '<div class="stats3"><div class="box"><div class="lbl">Multiplier</div><div class="val"><input class="mult" inputmode="decimal"></div></div>' +
        '<div class="box"><div class="lbl tgt-lbl">Roll under</div><div class="val"><input class="tgt" inputmode="decimal"><button class="nv-sub" data-flip style="padding:3px 8px;margin-left:6px" title="Switch between roll under and roll over">⇄</button></div></div>' +
        '<div class="box"><div class="lbl">Win chance</div><div class="val"><input class="chance" inputmode="decimal"></div></div></div>');
      bindBet(el); onBetChange = update;
      const range = $('input[type=range]', el);
      range.addEventListener('input', () => { if (busy) return; t100 = clampT(+range.value); update(); });
      $('[data-flip]', el).onclick = () => { if (busy) return; over = !over; t100 = clampT(9999 - t100); update(); };
      $('.tgt', el).addEventListener('change', e => { const v = parseNum(e.target.value); if (isFinite(v)) t100 = clampT(v * 100); update(); });
      $('.chance', el).addEventListener('change', e => { const v = parseNum(e.target.value); if (isFinite(v)) t100 = clampT(over ? 9999 - v * 100 : v * 100); update(); });
      $('.mult', el).addEventListener('change', e => { const v = parseNum(e.target.value); if (isFinite(v) && v > 0) { const c = 99 / v; t100 = clampT(over ? 9999 - c * 100 : c * 100); } update(); });
      $$('.stats3 input', el).forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') i.blur(); }));
      $('[data-play]', el).onclick = roll;
      update();
    }
    function update() {
      if (!root) return;
      const wins = N.diceWins(t100, over), m4 = N.diceM4(t100, over);
      $('input[type=range]', root).value = t100;
      const g = $('.dice-track .g', root);
      if (over) { g.style.left = (t100 / 100) + '%'; g.style.width = (100 - t100 / 100) + '%'; } else { g.style.left = '0'; g.style.width = (t100 / 100) + '%'; }
      $('.tgt-lbl', root).textContent = over ? 'Roll over' : 'Roll under';
      $('.tgt', root).value = (t100 / 100).toFixed(2);
      $('.chance', root).value = pct(wins / 100);
      $('.mult', root).value = (Math.floor(m4 / 100) / 100).toFixed(2) + '×';
      $('.profit', root).value = (Math.max(0, N.pay(betC, m4) - betC) / 100).toFixed(2);
      $('[data-play]', root).disabled = busy;
      $$('input[type=range], .stats3 input, [data-flip]', root).forEach(e => { e.disabled = busy; });
    }
    async function roll() {
      if (busy) return;
      const bet = readBet(); if (!bet) return;
      const m4 = N.diceM4(t100, over), t = t100, o = over;
      if (!W.take('dice', bet)) return;
      const r = N.diceRoll(), win = N.diceWin(r, t, o), ret = win ? N.pay(bet, m4) : 0;
      W.decide('dice', ret);
      busy = true; lock(root, true); update();
      const mk = $('.dice-marker', root);
      mk.className = 'dice-marker show'; mk.style.left = (r / 100) + '%';
      $('div', mk).textContent = (r / 100).toFixed(2);
      await sleep(480);
      if (!root) { W.settle('dice', ret); busy = false; return; }
      mk.classList.add(win ? 'w' : 'l');
      const net = W.settle('dice', ret);
      setMsg(root, win ? 'Rolled ' + (r / 100).toFixed(2) + ': you win ' + fmt(ret) + ' (+' + fmt(net) + ')' : 'Rolled ' + (r / 100).toFixed(2) + ': you lose ' + fmt(bet), win ? 'w' : 'l');
      addHist(root, (r / 100).toFixed(2), win);
      busy = false; lock(root, false); update();
    }
    return { mount, canLeave, unmount() { root = null; }, debug: () => ({ t100, over, busy }) };
  }

  /* =========================================================
     LIMBO
     ========================================================= */
  function Limbo() {
    let root = null, t100 = 200, busy = false;
    function canLeave() { return busy ? 'Wait for the result.' : null; }
    function mount(el) {
      root = el;
      el.innerHTML = layout('limbo',
        '<div class="field lockable"><div class="lbl"><span>Target multiplier</span><span class="muted">1.01× – 10,000×</span></div><div class="nv-input"><input class="tgt" inputmode="decimal"><span style="padding-right:12px">×</span></div></div>' +
        '<div class="field"><div class="lbl"><span>Win chance</span><span class="chance"></span></div><div class="lbl"><span>Profit on win</span><span class="profit"></span></div></div>' +
        '<button class="nv-play" data-play>Bet</button><div class="result-msg"></div>',
        '<div class="limbo-num">1.00×</div><div class="limbo-target"></div>');
      bindBet(el); onBetChange = update;
      const ti = $('.tgt', el);
      ti.addEventListener('change', () => {
        const v = parseNum(ti.value);
        if (!isFinite(v)) toast('Type a target like 2 or 3.5');
        else { const n = Math.round(v * 100); if (n < 101) toast('The lowest target is 1.01×.'); if (n > N.MAX_POINT) toast('The highest target is 10,000×.'); t100 = Math.max(101, Math.min(N.MAX_POINT, n)); }
        update();
      });
      ti.addEventListener('keydown', e => { if (e.key === 'Enter') ti.blur(); });
      $('[data-play]', el).onclick = play;
      update();
    }
    function update() {
      if (!root) return;
      $('.tgt', root).value = (t100 / 100).toFixed(2);
      $('.chance', root).textContent = pct(N.pointChance(t100) * 100);
      $('.profit', root).textContent = fmt(Math.max(0, N.pay(betC, m4Of(t100)) - betC));
      $('.limbo-target', root).textContent = 'Target: ' + N.m4Text(m4Of(t100));
      $('[data-play]', root).disabled = busy;
    }
    async function play() {
      if (busy) return;
      const bet = readBet(); if (!bet) return;
      const t = t100;
      if (!W.take('limbo', bet)) return;
      const p = N.point100(), win = p >= t, ret = win ? N.pay(bet, m4Of(t)) : 0;
      W.decide('limbo', ret);
      busy = true; lock(root, true); update();
      const num = $('.limbo-num', root); num.className = 'limbo-num';
      const t0 = performance.now(), D = 520, lnP = Math.log(p / 100);
      await new Promise(res => {
        const step = (now) => {
          if (!root) return res();
          const k = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - k, 3);
          const v = k >= 1 ? p : Math.max(100, Math.floor(100 * Math.exp(lnP * e)));
          num.textContent = (v / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '×';
          if (k < 1) requestAnimationFrame(step); else res();
        };
        requestAnimationFrame(step);
      });
      const net = W.settle('limbo', ret);
      if (!root) { busy = false; return; }
      num.classList.add(win ? 'w' : 'l');
      setMsg(root, win ? 'You win ' + fmt(ret) + ' (+' + fmt(net) + ')' : 'Below your target: you lose ' + fmt(bet), win ? 'w' : 'l');
      addHist(root, N.m4Text(p * 100), win);
      busy = false; lock(root, false); update();
    }
    return { mount, canLeave, unmount() { root = null; } };
  }

  /* =========================================================
     COINFLIP
     ========================================================= */
  function Coinflip() {
    let root = null, side = 'heads', busy = false, rot = 0;
    function canLeave() { return busy ? 'Wait for the coin to land.' : null; }
    function mount(el) {
      root = el; rot = 0;
      el.innerHTML = layout('coinflip',
        '<div class="field lockable"><div class="lbl"><span>Pick a side</span></div><div class="coin-pick"><button data-side="heads"><i style="background:#f6c445"></i>Heads</button><button data-side="tails"><i style="background:#a5b4fc"></i>Tails</button></div></div>' +
        '<div class="field"><div class="lbl"><span>Pays</span><span>1.98×</span></div><div class="lbl"><span>Profit on win</span><span class="profit"></span></div></div>' +
        '<button class="nv-play" data-play>Flip</button><div class="result-msg"></div>',
        '<div class="coin-scene"><div class="coin3d"><div class="face heads">' + STAR + '</div><div class="face tails">' + MOON + '</div></div></div><div class="coin-shadow"></div>');
      bindBet(el); onBetChange = update;
      $$('[data-side]', el).forEach(b => b.onclick = () => { if (!busy) { side = b.dataset.side; update(); } });
      $('[data-play]', el).onclick = flip;
      update();
    }
    function update() {
      if (!root) return;
      $$('[data-side]', root).forEach(b => b.classList.toggle('on', b.dataset.side === side));
      $('.profit', root).textContent = fmt(N.pay(betC, N.COIN_M4) - betC);
      $('[data-play]', root).disabled = busy;
    }
    async function flip() {
      if (busy) return;
      const bet = readBet(); if (!bet) return;
      const pick = side;
      if (!W.take('coin', bet)) return;
      const res = N.coinFlip(), win = res === pick, ret = win ? N.pay(bet, N.COIN_M4) : 0;
      W.decide('coin', ret);
      busy = true; lock(root, true); update();
      const coin = $('.coin3d', root);
      const want = res === 'heads' ? 0 : 180, cur = ((rot % 360) + 360) % 360;
      rot = rot + 360 * 5 + ((want - cur + 360) % 360);
      coin.style.transition = 'transform 1.25s cubic-bezier(.25,.9,.3,1)';
      coin.style.transform = 'translateY(0) rotateY(' + rot + 'deg)';
      coin.animate([{ translate: '0 0' }, { translate: '0 -70px' }, { translate: '0 0' }], { duration: 1250, easing: 'ease-out' });
      await sleep(1300);
      const net = W.settle('coin', ret);
      if (!root) { busy = false; return; }
      setMsg(root, (res === 'heads' ? 'Heads' : 'Tails') + '! ' + (win ? 'You win ' + fmt(ret) + ' (+' + fmt(net) + ')' : 'You lose ' + fmt(bet)), win ? 'w' : 'l');
      addHist(root, res === 'heads' ? 'H' : 'T', win);
      busy = false; lock(root, false); update();
    }
    return { mount, canLeave, unmount() { root = null; } };
  }

  /* =========================================================
     MINES
     ========================================================= */
  function Mines() {
    let root = null, mines = 3, phase = 'idle', bombs = new Set(), opened = new Set(), picks = 0, bet = 0, hit = -1;
    const cashValue = () => N.pay(bet, N.minesM4(mines, picks));
    function canLeave() { return phase === 'play' ? 'Cash out first (or keep picking).' : null; }
    function mount(el) {
      root = el;
      let opts = ''; for (let m = 1; m <= 24; m++) opts += '<option value="' + m + '"' + (m === mines ? ' selected' : '') + '>' + m + '</option>';
      el.innerHTML = layout('mines',
        '<div class="field lockable"><div class="lbl"><span>Mines</span><span class="muted">1 – 24</span></div><div class="nv-input"><select class="mines-sel" aria-label="Number of mines">' + opts + '</select></div></div>' +
        '<div class="field"><div class="lbl"><span>Gems left</span><span class="gems"></span></div><div class="lbl"><span>Next gem</span><span class="next"></span></div></div>' +
        '<button class="nv-play" data-play>Bet</button><button class="nv-sub" data-random>Pick a random tile</button><div class="result-msg"></div>',
        '<div class="mines-grid">' + Array.from({ length: 25 }, (_, i) => '<button class="tile" data-i="' + i + '" aria-label="Tile ' + (i + 1) + '"></button>').join('') + '</div>');
      bindBet(el); onBetChange = render;
      $('.mines-sel', el).onchange = e => { mines = +e.target.value; render(); };
      $('[data-play]', el).onclick = () => phase === 'play' ? cashOut() : start();
      $('[data-random]', el).onclick = () => { if (phase !== 'play') return; const free = []; for (let i = 0; i < 25; i++) if (!opened.has(i)) free.push(i); pickTile(free[N.randInt(free.length)]); };
      $('.mines-grid', el).onclick = e => { const t = e.target.closest('.tile'); if (t) pickTile(+t.dataset.i); };
      render();
    }
    function start() {
      const b = readBet(); if (!b) return;
      if (!W.take('mines', b)) return;
      bet = b; bombs = new Set(N.placeMines(mines)); opened = new Set(); picks = 0; hit = -1; phase = 'play';
      setMsg(root, 'Pick tiles. Each gem raises your prize.', '');
      render();
    }
    function pickTile(i) {
      if (phase !== 'play') { if (phase !== 'play' && root) toast('Press Bet to start a game.'); return; }
      if (opened.has(i)) return;
      opened.add(i);
      if (bombs.has(i)) {
        hit = i; phase = 'over'; W.decide('mines', 0); W.settle('mines', 0);
        setMsg(root, 'Boom! You hit a mine and lose ' + fmt(bet) + '.', 'l'); addHist(root, '0.00×', false);
      } else {
        picks++; W.decide('mines', cashValue());
        if (picks === 25 - mines) { render(); return cashOut(); }
      }
      render();
    }
    function cashOut() {
      if (phase !== 'play' || picks === 0) return;
      const v = cashValue(), m4 = N.minesM4(mines, picks);
      phase = 'over'; const net = W.settle('mines', v);
      setMsg(root, 'Cashed out ' + fmt(v) + ' at ' + N.m4Text(m4) + ' (' + (net >= 0 ? '+' : '−') + fmt(Math.abs(net)) + ')', net >= 0 ? 'w' : 'l');
      addHist(root, N.m4Text(m4), true);
      render();
    }
    function render() {
      if (!root) return;
      lock(root, phase === 'play');
      const showAll = phase === 'over';
      $$('.tile', root).forEach(t => {
        const i = +t.dataset.i, isOpen = opened.has(i), bomb = bombs.has(i);
        t.className = 'tile'; t.innerHTML = ''; t.disabled = phase !== 'play' || isOpen;
        if (isOpen || (showAll && bombs.size)) {
          t.classList.add('open', bomb ? 'boom' : 'gem'); t.innerHTML = bomb ? BOMB : GEM;
          if (!isOpen) t.classList.add('ghost');
          if (bomb && i !== hit) t.classList.remove('boom');
        }
        if (phase === 'idle') t.disabled = false; // clicking before a game shows a tip
      });
      $('.gems', root).textContent = (25 - mines - (phase === 'idle' ? 0 : picks));
      $('.next', root).textContent = picks < 25 - mines ? N.m4Text(N.minesM4(mines, (phase === 'play' ? picks : 0) + 1)) : '—';
      const pb = $('[data-play]', root);
      if (phase === 'play') { pb.className = 'nv-play cash'; pb.disabled = picks === 0; pb.textContent = picks === 0 ? 'Pick a tile first' : 'Cash out ' + fmt(cashValue()) + ' (' + N.m4Text(N.minesM4(mines, picks)) + ')'; }
      else { pb.className = 'nv-play'; pb.disabled = false; pb.textContent = 'Bet'; }
      $('[data-random]', root).disabled = phase !== 'play';
    }
    return { mount, canLeave, refresh: () => { if (root && phase !== 'play') render(); }, unmount() { root = null; }, debug: () => ({ phase, bombs: [...bombs], picks, mines }) };
  }

  /* =========================================================
     TOWERS
     ========================================================= */
  function Towers() {
    let root = null, level = 'medium', phase = 'idle', bombs = [], picks = [], floor = 0, bet = 0, hitAt = null;
    const cashValue = () => N.pay(bet, N.towerM4(level, floor));
    function canLeave() { return phase === 'play' ? 'Cash out first (or keep climbing).' : null; }
    function mount(el) {
      root = el;
      el.innerHTML = layout('towers',
        '<div class="field lockable"><div class="lbl"><span>Difficulty</span></div><div class="seg">' + Object.keys(N.TOWER_LEVELS).map(k => '<button data-level="' + k + '">' + N.TOWER_LEVELS[k].label + '</button>').join('') + '</div></div>' +
        '<div class="nv-note diff-note"></div>' +
        '<button class="nv-play" data-play>Bet</button><button class="nv-sub" data-random>Pick a random tile</button><div class="result-msg"></div>',
        '<div class="tower"></div>');
      bindBet(el); onBetChange = render;
      $$('[data-level]', el).forEach(b => b.onclick = () => { if (phase !== 'play') { level = b.dataset.level; if (phase === 'over') { phase = 'idle'; picks = []; bombs = []; floor = 0; } render(); } });
      $('[data-play]', el).onclick = () => phase === 'play' ? cashOut() : start();
      $('[data-random]', el).onclick = () => { if (phase === 'play') pick(N.randInt(N.TOWER_LEVELS[level].tiles)); };
      $('.tower', el).onclick = e => { const t = e.target.closest('.tile'); if (!t) return; if (phase !== 'play') return toast('Press Bet to start climbing.'); if (+t.dataset.f === floor) pick(+t.dataset.c); };
      render();
    }
    function start() {
      const b = readBet(); if (!b) return;
      if (!W.take('towers', b)) return;
      bet = b; bombs = N.towerBombs(level); picks = []; floor = 0; hitAt = null; phase = 'play';
      setMsg(root, 'Start at the bottom: pick one tile on each floor.', '');
      render();
    }
    function pick(c) {
      if (phase !== 'play') return;
      picks[floor] = c;
      if (bombs[floor].includes(c)) {
        hitAt = floor; phase = 'over'; W.decide('towers', 0); W.settle('towers', 0);
        setMsg(root, 'Boom! You lose ' + fmt(bet) + '.', 'l'); addHist(root, '0.00×', false);
      } else {
        floor++; W.decide('towers', cashValue());
        if (floor === N.TOWER_FLOORS) { render(); return cashOut(); }
      }
      render();
    }
    function cashOut() {
      if (phase !== 'play' || floor === 0) return;
      const v = cashValue(), m4 = N.towerM4(level, floor);
      phase = 'over'; const net = W.settle('towers', v);
      setMsg(root, (floor === N.TOWER_FLOORS ? 'Top of the tower! ' : '') + 'Cashed out ' + fmt(v) + ' at ' + N.m4Text(m4) + ' (' + (net >= 0 ? '+' : '−') + fmt(Math.abs(net)) + ')', net >= 0 ? 'w' : 'l');
      addHist(root, N.m4Text(m4), true);
      render();
    }
    function render() {
      if (!root) return;
      lock(root, phase === 'play');
      const L = N.TOWER_LEVELS[level];
      $$('[data-level]', root).forEach(b => b.classList.toggle('on', b.dataset.level === level));
      $('.diff-note', root).innerHTML = '<b>' + L.tiles + ' tiles</b> per floor, <b>' + L.bombs + ' bomb' + (L.bombs > 1 ? 's' : '') + '</b>. Top floor pays <b>' + N.m4Text(N.towerM4(level, N.TOWER_FLOORS)) + '</b>.';
      let h = '';
      for (let f = 0; f < N.TOWER_FLOORS; f++) {
        const active = phase === 'play' && f === floor, done = phase !== 'idle' && f < floor && !(hitAt === f);
        h += '<div class="tower-row' + (active ? ' active' : '') + (done ? ' done' : '') + '"><div class="mult">' + N.m4Text(N.towerM4(level, f + 1)) + '</div><div class="cells">';
        for (let c = 0; c < L.tiles; c++) {
          const chosen = picks[f] === c && (f < floor || hitAt === f), isBomb = bombs[f] && bombs[f].includes(c);
          const reveal = chosen || (phase === 'over' && bombs[f]);
          let cls = 'tile', inner = '';
          if (reveal) { cls += ' open ' + (isBomb ? (chosen ? 'boom' : '') : 'gem'); inner = isBomb ? BOMB : GEM; if (!chosen) cls += ' ghost'; }
          h += '<button class="' + cls + '" data-f="' + f + '" data-c="' + c + '"' + (active && !reveal ? '' : (phase === 'idle' ? '' : ' disabled')) + '>' + inner + '</button>';
        }
        h += '</div></div>';
      }
      $('.tower', root).innerHTML = h;
      const pb = $('[data-play]', root);
      if (phase === 'play') { pb.className = 'nv-play cash'; pb.disabled = floor === 0; pb.textContent = floor === 0 ? 'Pick a tile first' : 'Cash out ' + fmt(cashValue()) + ' (' + N.m4Text(N.towerM4(level, floor)) + ')'; }
      else { pb.className = 'nv-play'; pb.disabled = false; pb.textContent = 'Bet'; }
      $('[data-random]', root).disabled = phase !== 'play';
    }
    return { mount, canLeave, refresh: () => { if (root && phase !== 'play') render(); }, unmount() { root = null; }, debug: () => ({ phase, bombs, floor, level }) };
  }

  /* =========================================================
     PLINKO
     ========================================================= */
  function slotColor(m) { return m >= 100 ? '#ff3b5c' : m >= 10 ? '#ff5f3d' : m >= 3 ? '#ff8a33' : m >= 1.5 ? '#ffb02e' : m >= 1 ? '#ffd04a' : '#ffe58a'; }
  function Plinko() {
    let root = null, risk = 'medium', rows = 12, balls = [], raf = 0, cv = null, ctx = null, geo = null, lit = new Map(), onResize = null;
    const MAX_BALLS = 25;
    function canLeave() { return balls.length ? 'Wait for the balls to land.' : null; }
    function mount(el) {
      root = el;
      let ro = ''; for (let r = 8; r <= 16; r++) ro += '<option value="' + r + '"' + (r === rows ? ' selected' : '') + '>' + r + '</option>';
      el.innerHTML = layout('plinko',
        '<div class="field opt"><div class="lbl"><span>Risk</span></div><div class="seg">' + ['low', 'medium', 'high'].map(k => '<button data-risk="' + k + '">' + k[0].toUpperCase() + k.slice(1) + '</button>').join('') + '</div></div>' +
        '<div class="field opt"><div class="lbl"><span>Rows</span></div><div class="nv-input"><select class="rows-sel" aria-label="Rows">' + ro + '</select></div></div>' +
        '<button class="nv-play" data-play>Drop ball</button><div class="nv-note">You can drop more balls while others are still falling. Risk and rows can be changed when all balls have landed.</div><div class="result-msg"></div>',
        '<div class="plinko-wrap"><canvas></canvas><div class="slots"></div></div><div class="plinko-last"></div>');
      bindBet(el); onBetChange = null;
      cv = $('canvas', el); ctx = cv.getContext('2d');
      $$('[data-risk]', el).forEach(b => b.onclick = () => { if (balls.length) return toast('Wait for the balls to land.'); risk = b.dataset.risk; build(); });
      $('.rows-sel', el).onchange = e => { if (balls.length) { e.target.value = rows; return toast('Wait for the balls to land.'); } rows = +e.target.value; build(); };
      $('[data-play]', el).onclick = drop;
      onResize = () => { size(); draw(); };
      window.addEventListener('resize', onResize);
      build();
    }
    function build() {
      if (!root) return;
      $$('[data-risk]', root).forEach(b => b.classList.toggle('on', b.dataset.risk === risk));
      $('.rows-sel', root).value = rows;
      const tbl = N.PLINKO[risk][rows], sl = $('.slots', root);
      sl.style.gridTemplateColumns = 'repeat(' + (rows + 1) + ', 1fr)';
      sl.style.width = (100 * (rows + 1) / (rows + 2)) + '%';
      sl.innerHTML = tbl.map((m, k) => '<div data-k="' + k + '" style="background:' + slotColor(m) + '">' + (m >= 1000 ? (m / 1000) + 'K' : m) + '×</div>').join('');
      size(); draw();
    }
    function size() {
      const w = Math.max(240, $('.plinko-wrap', root).clientWidth), s = w / (rows + 2), top = s * 0.8, rowH = s * 0.92;
      const h = top + (rows - 1) * rowH + s * 0.75, dpr = window.devicePixelRatio || 1;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      geo = { w, h, s, top, rowH, pegR: Math.max(2, s * 0.1), ballR: Math.max(3.5, s * 0.21) };
    }
    const pegX = (r, i) => geo.w / 2 + (i - (r + 2) / 2) * geo.s;
    const pegY = r => geo.top + r * geo.rowH;
    // where the ball is at "stop" n: 0 = above the board, 1..rows = on top of a peg in row n-1, rows+1 = in the slot
    function stopPos(n, rights) {
      if (n === 0) return [geo.w / 2, -geo.ballR];
      if (n <= rows) { const r = n - 1; return [geo.w / 2 + (rights - r / 2) * geo.s, pegY(r) - geo.pegR - geo.ballR]; }
      return [geo.w / 2 + (rights - rows / 2) * geo.s, geo.h + geo.ballR];
    }
    function drop() {
      if (balls.length >= MAX_BALLS) return toast('Let some balls land first.');
      const bet = readBet(); if (!bet) return;
      if (!W.take('plinko', bet)) return;
      const path = N.plinkoPath(rows), slot = path.reduce((a, b) => a + b, 0);
      const m4 = N.plinkoM4(risk, rows, slot), ret = N.pay(bet, m4);
      W.sync(); W.decide('plinko', (W.s.pending.plinko || 0) + ret); // decided now: a reload can't undo it
      const cum = [0]; for (let i = 0; i < rows; i++) cum.push(cum[i] + path[i]);
      balls.push({ bet, ret, m4, slot, cum, seg: 0, t: 0, last: performance.now(), rows, risk });
      $$('.opt', root).forEach(o => o.classList.add('locked'));
      if (!raf) raf = requestAnimationFrame(loop);
    }
    function loop(now) {
      raf = 0; if (!root) return;
      for (let b = balls.length - 1; b >= 0; b--) {
        const ball = balls[b], dt = Math.min(0.05, (now - ball.last) / 1000); ball.last = now;
        const segDur = ball.seg === 0 ? 0.2 : 0.115;
        ball.t += dt / segDur;
        while (ball.t >= 1) {
          ball.t -= 1; ball.seg++;
          if (ball.seg <= rows) lit.set((ball.seg - 1) + ':' + (ball.cum[ball.seg - 1] + 1), now);
          if (ball.seg > rows) { land(ball); balls.splice(b, 1); break; }
        }
      }
      draw(now);
      for (const [k, t] of lit) if (now - t > 250) lit.delete(k);
      if (balls.length || lit.size) raf = requestAnimationFrame(loop);
      else $$('.opt', root).forEach(o => o.classList.remove('locked'));
    }
    function land(ball) {
      const net = W.settlePart('plinko', ball.bet, ball.ret);
      if (!root) return;
      const sd = $('.slots [data-k="' + ball.slot + '"]', root);
      if (sd) { sd.classList.remove('hit'); void sd.offsetWidth; sd.classList.add('hit'); }
      const m = ball.m4 / 10000, last = $('.plinko-last', root);
      const s = document.createElement('span'); s.style.background = slotColor(m); s.textContent = m + '×';
      last.prepend(s); while (last.children.length > 6) last.removeChild(last.lastChild);
      addHist(root, m + '×', ball.ret >= ball.bet);
      setMsg(root, 'Landed on ' + m + '×: ' + fmt(ball.ret) + ' (' + (net >= 0 ? '+' : '−') + fmt(Math.abs(net)) + ')', net >= 0 ? 'w' : 'l');
    }
    function draw(now) {
      if (!ctx || !geo) return;
      now = now || performance.now();
      ctx.clearRect(0, 0, geo.w, geo.h);
      for (let r = 0; r < rows; r++) for (let i = 0; i < r + 3; i++) {
        const t = lit.get(r + ':' + i), glow = t ? Math.max(0, 1 - (now - t) / 250) : 0;
        ctx.beginPath(); ctx.arc(pegX(r, i), pegY(r), geo.pegR * (1 + glow * 0.6), 0, Math.PI * 2);
        ctx.fillStyle = glow ? 'rgba(255,' + Math.round(220 - 90 * glow) + ',' + Math.round(240 - 120 * glow) + ',1)' : '#cdd3e6';
        if (glow) { ctx.shadowColor = '#f472b6'; ctx.shadowBlur = 12 * glow; } else ctx.shadowBlur = 0;
        ctx.fill();
      }
      ctx.shadowBlur = 0;
      for (const b of balls) {
        const a = stopPos(b.seg, b.cum[Math.max(0, b.seg - 1)] || 0), z = stopPos(b.seg + 1, b.cum[b.seg] || 0);
        const t = b.t, hop = b.seg === 0 ? 0 : geo.rowH * 0.45;
        const x = a[0] + (z[0] - a[0]) * t, y = a[1] + (z[1] - a[1]) * t * t - hop * 4 * t * (1 - t) * 0.5;
        const g = ctx.createRadialGradient(x - geo.ballR * .35, y - geo.ballR * .35, 1, x, y, geo.ballR);
        g.addColorStop(0, '#fff1f7'); g.addColorStop(.45, '#f472b6'); g.addColorStop(1, '#be185d');
        ctx.beginPath(); ctx.arc(x, y, geo.ballR, 0, Math.PI * 2); ctx.fillStyle = g; ctx.shadowColor = 'rgba(244,114,182,.8)'; ctx.shadowBlur = 10; ctx.fill(); ctx.shadowBlur = 0;
      }
    }
    return {
      mount, canLeave,
      unmount() { if (raf) cancelAnimationFrame(raf); raf = 0; if (onResize) window.removeEventListener('resize', onResize); onResize = null; root = null; },
      debug: () => ({ balls: balls.length, rows, risk })
    };
  }

  /* =========================================================
     CRASH
     ========================================================= */
  function Crash() {
    const K = 0.12; // speed: 2× after 5.8 s, 10× after 19 s
    const m100At = t => Math.floor(100 * Math.exp(K * t) + 1e-9);
    let root = null, phase = 'idle', point = 0, bet = 0, auto100 = 0, autoText = '', cashed = 0, t0 = 0, raf = 0, endT = 0, cv = null, ctx = null, onResize = null;
    function canLeave() { return phase === 'run' && !cashed ? 'Cash out or wait for the crash first.' : null; }
    function mount(el) {
      root = el;
      el.innerHTML = layout('crash',
        '<div class="field lockable"><div class="lbl"><span>Auto cash out</span><span class="muted">optional</span></div><div class="nv-input"><input class="auto" inputmode="decimal" placeholder="Off (e.g. 2.00)"><span style="padding-right:12px">×</span></div></div>' +
        '<button class="nv-play" data-play>Bet</button><div class="nv-note">Press <b>Cash out</b> while the multiplier climbs. If it crashes first, the bet is lost.</div><div class="result-msg"></div>',
        '<div class="crash-box"><canvas></canvas><div class="crash-mult"><b>1.00×</b><small>Place a bet to launch</small></div></div>');
      bindBet(el); onBetChange = render;
      const ai = $('.auto', el); ai.value = autoText;
      ai.addEventListener('change', () => {
        const v = parseNum(ai.value);
        if (ai.value.trim() === '' || !isFinite(v) || v === 0) { auto100 = 0; ai.value = ''; }
        else { auto100 = Math.max(101, Math.min(N.MAX_POINT, Math.round(v * 100))); if (Math.round(v * 100) < 101) toast('The lowest auto cash out is 1.01×.'); ai.value = (auto100 / 100).toFixed(2); }
        autoText = ai.value;
      });
      ai.addEventListener('keydown', e => { if (e.key === 'Enter') ai.blur(); });
      $('[data-play]', el).onclick = () => phase === 'run' ? manualCash() : start();
      cv = $('canvas', el); ctx = cv.getContext('2d');
      onResize = () => { size(); draw(); }; window.addEventListener('resize', onResize);
      size(); render(); draw();
      if (phase === 'run') raf = requestAnimationFrame(frame);
    }
    function size() { const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1; cv.width = Math.max(1, Math.round(r.width * dpr)); cv.height = Math.max(1, Math.round(r.height * dpr)); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
    function start() {
      const ai = $('.auto', root); if (ai) ai.dispatchEvent(new Event('change'));
      const b = readBet(); if (!b) return;
      if (!W.take('crash', b)) return;
      bet = b; point = N.point100(); cashed = 0;
      W.decide('crash', auto100 && auto100 <= point ? N.pay(bet, auto100 * 100) : 0); // a reload counts as "no cash out" (or the auto cash out)
      phase = 'run'; t0 = performance.now();
      setMsg(root, '', ''); render();
      raf = requestAnimationFrame(frame);
    }
    function cashAt(m) { cashed = m; const ret = N.pay(bet, m * 100), net = W.settle('crash', ret); setMsg(root, 'Cashed out at ' + N.m4Text(m * 100) + ': ' + fmt(ret) + ' (+' + fmt(net) + ')', 'w'); render(); }
    function manualCash() {
      if (phase !== 'run' || cashed) return;
      const m = m100At((performance.now() - t0) / 1000);
      if (m >= point) return; // too late: it has crashed (shown on the next frame)
      cashAt(m);
    }
    function frame(now) {
      raf = 0; if (!root || phase !== 'run') return;
      const m = m100At((now - t0) / 1000);
      if (auto100 && !cashed && Math.min(m, point) >= auto100) cashAt(auto100);
      if (m >= point) {
        phase = 'end'; endT = (now - t0) / 1000;
        if (!cashed) { W.settle('crash', 0); setMsg(root, 'Crashed at ' + N.m4Text(point * 100) + '. You lose ' + fmt(bet) + '.', 'l'); }
        addHist(root, N.m4Text(point * 100), !!cashed);
        render(); draw(); return;
      }
      draw(m); render(m);
      raf = requestAnimationFrame(frame);
    }
    function render(mNow) {
      if (!root) return;
      lock(root, phase === 'run');
      const pb = $('[data-play]', root), box = $('.crash-mult', root);
      const m = phase === 'run' ? (mNow || m100At((performance.now() - t0) / 1000)) : phase === 'end' ? point : 100;
      $('b', box).textContent = N.m4Text(Math.min(m, point || m) * 100);
      box.className = 'crash-mult' + (phase === 'end' ? ' crashed' : '') + (cashed ? ' cashed' : '');
      $('small', box).textContent = phase === 'end' ? 'Crashed' + (cashed ? ' · you cashed out at ' + N.m4Text(cashed * 100) : '') : cashed ? 'Cashed out at ' + N.m4Text(cashed * 100) : phase === 'run' ? 'Climbing…' : 'Place a bet to launch';
      if (phase === 'run' && !cashed) { pb.className = 'nv-play cash'; pb.disabled = false; pb.textContent = 'Cash out ' + fmt(N.pay(bet, Math.min(m, point) * 100)); }
      else if (phase === 'run') { pb.className = 'nv-play'; pb.disabled = true; pb.textContent = 'Cashed out ✓'; }
      else { pb.className = 'nv-play'; pb.disabled = false; pb.textContent = 'Bet'; }
    }
    function draw(mNow) {
      if (!ctx) return;
      const r = cv.getBoundingClientRect(), w = r.width, h = r.height; if (!w) return;
      ctx.clearRect(0, 0, w, h);
      const t = phase === 'run' ? (performance.now() - t0) / 1000 : phase === 'end' ? endT : 0;
      const tMax = Math.max(8, t * 1.15), mNowV = phase === 'idle' ? 1 : Math.exp(K * t), yMax = Math.max(2, mNowV * 1.25);
      const pad = 40, X = s => pad + (s / tMax) * (w - pad - 16), Y = v => h - pad - ((v - 1) / (yMax - 1)) * (h - pad - 16);
      ctx.strokeStyle = 'rgba(255,255,255,.06)'; ctx.fillStyle = '#5d6580'; ctx.font = '600 11px system-ui, sans-serif'; ctx.lineWidth = 1;
      const yStep = yMax <= 3 ? 0.5 : yMax <= 10 ? 2 : Math.pow(10, Math.floor(Math.log10(yMax))) / (yMax / Math.pow(10, Math.floor(Math.log10(yMax))) < 3 ? 2 : 1);
      for (let v = 1; v <= yMax; v += yStep) { ctx.beginPath(); ctx.moveTo(pad, Y(v)); ctx.lineTo(w - 8, Y(v)); ctx.stroke(); ctx.fillText(v.toFixed(v < 10 ? 1 : 0) + '×', 4, Y(v) + 4); }
      const xStep = tMax <= 12 ? 2 : tMax <= 40 ? 5 : 10;
      for (let s = xStep; s <= tMax; s += xStep) ctx.fillText(s + 's', X(s) - 6, h - pad + 18);
      if (phase === 'idle') return;
      const col = phase === 'end' && !cashed ? '#ef4444' : phase === 'end' ? '#f59e0b' : '#a78bfa';
      ctx.beginPath(); ctx.moveTo(X(0), Y(1));
      const n = 80; for (let i = 1; i <= n; i++) { const s = t * i / n; ctx.lineTo(X(s), Y(Math.exp(K * s))); }
      ctx.lineWidth = 4; ctx.strokeStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 14; ctx.stroke(); ctx.shadowBlur = 0;
      ctx.lineTo(X(t), Y(1)); ctx.closePath();
      const gr = ctx.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, col + '55'); gr.addColorStop(1, col + '00'); ctx.fillStyle = gr; ctx.fill();
      const ex = X(t), ey = Y(Math.exp(K * t));
      ctx.beginPath(); ctx.arc(ex, ey, phase === 'end' && !cashed ? 9 : 7, 0, Math.PI * 2); ctx.fillStyle = phase === 'end' && !cashed ? '#fecaca' : '#fff'; ctx.fill();
    }
    return {
      mount, canLeave,
      unmount() { if (raf) cancelAnimationFrame(raf); raf = 0; if (onResize) window.removeEventListener('resize', onResize); onResize = null; root = null; ctx = null; },
      debug: () => ({ phase, point, cashed, auto100 })
    };
  }

  /* =========================================================
     PLAYING CARDS (Blackjack + Baccarat)
     ========================================================= */
  const E = Engine;
  const CARD_BACK = '<svg viewBox="0 0 100 100"><path d="M50 14C53 38 62 47 86 50C62 53 53 62 50 86C47 62 38 53 14 50C38 47 47 38 50 14Z" fill="rgba(255,255,255,.85)"/></svg>';
  // c: card {r, s}; o: { hidden, deal (seconds delay, or false), flip }
  function cardHTML(c, o) {
    o = o || {};
    const anim = o.flip ? ' flip' : (o.deal !== false && o.deal !== undefined ? ' deal' : '');
    const style = anim === ' deal' && o.deal ? ' style="animation-delay:' + o.deal.toFixed(2) + 's"' : '';
    if (o.hidden) return '<div class="pc back' + anim + '"' + style + ' aria-label="Face-down card">' + CARD_BACK + '</div>';
    const R = E.RANK_LABEL[c.r], S = E.SUITS[c.s];
    return '<div class="pc' + (E.isRed(c) ? ' red' : '') + anim + '"' + style + ' aria-label="' + E.RANK_NAME[c.r] + ' of ' + E.SUIT_NAMES[c.s] + '">' +
      '<span class="cr">' + R + '<i>' + S + '</i></span><span class="cs">' + S + '</span><span class="cr bot">' + R + '<i>' + S + '</i></span></div>';
  }
  // a card animates the first time it is drawn on screen only
  function showTable(root) {
    if (!root || !matchMedia('(max-width: 900px)').matches) return;
    const st = $('.nv-stage', root), top = st.getBoundingClientRect().top + window.scrollY - $('.nv-top').offsetHeight - 4;
    if (Math.abs(window.scrollY - top) > 8) window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }
  function dealOnce(c, delay) { if (c._seen) return false; c._seen = true; return delay || 0; }
  // keyboard shortcuts for the table games (not while typing or while a window is open)
  function keyOk(e, root) {
    if (e.ctrlKey || e.metaKey || e.altKey || $('#modal-bg').classList.contains('show')) return false;
    const t = e.target, tag = t && t.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return false;
    if ((e.key === ' ' || e.key === 'Enter') && (tag === 'BUTTON' || tag === 'A')) {
      if (e.key === 'Enter' && root.contains(t)) return false; // Enter presses the focused button of the game
      t.blur(); // Space always deals, even right after clicking a menu button or a bet spot
    }
    return true;
  }

  /* =========================================================
     BLACKJACK — same tested rules engine as Ace Casino:
     6 decks, dealer stands on all 17s, blackjack pays 3:2, double on any 2 cards,
     double after split, split up to 4 hands, split aces get one card, late surrender, insurance 2:1.
     ========================================================= */
  function Blackjack() {
    let root = null, shoe = new E.Shoe(6, 0.75), round = null, phase = 'idle', busy = false;
    let dealerShown = 2, holeHidden = true, holeFlip = false, settled = true;
    const inRound = () => busy || phase === 'insurance' || phase === 'player';
    function canLeave() { return inRound() ? 'Finish the hand first.' : null; }

    // What the round would pay if every unfinished hand stood now (insurance declined).
    // It is saved, so leaving or reloading in the middle of a hand counts as standing:
    // the dealer then plays with exactly the cards that are next in the shoe.
    function standValue() {
      const s2 = Object.assign(Object.create(Object.getPrototypeOf(shoe)), shoe);
      const r2 = Object.assign(Object.create(Object.getPrototypeOf(round)), round, {
        shoe: s2, hands: round.hands.map(h => Object.assign({}, h, { cards: h.cards.slice() })), dealer: round.dealer.slice(), log: []
      });
      if (r2.phase === 'insurance') r2.insurance(false);
      while (r2.phase === 'player') r2.stand();
      return r2.totalReturn;
    }

    function mount(el) {
      root = el;
      el.innerHTML = layout('blackjack',
        '<div class="tbl-controls"><div class="result-msg"></div><button class="nv-play" data-play>Deal <kbd>Space</kbd></button>' +
        '<div class="bj-actions">' +
        '<button class="act" data-a="hit">Hit <kbd>H</kbd></button><button class="act" data-a="stand">Stand <kbd>S</kbd></button>' +
        '<button class="act" data-a="double">Double <kbd>D</kbd></button><button class="act" data-a="split">Split <kbd>P</kbd></button></div>' +
        '<button class="nv-sub" data-a="surrender">Surrender: get half back <kbd>R</kbd></button>' +
        '<div class="bj-ins" hidden><p>The dealer shows an <b>Ace</b>. Take insurance for <b class="ic"></b>? It pays 2 to 1 if the dealer has Blackjack.</p>' +
        '<div class="two"><button class="nv-sub" data-ins="1">Yes <kbd>Y</kbd></button><button class="nv-sub" data-ins="0">No <kbd>N</kbd></button></div></div></div>' +
        '<div class="nv-note shoe-note"></div>',
        '<div class="felt bj-felt"><div class="bj-side"><div class="bj-lbl">Dealer <span class="tot d-tot"></span></div><div class="cards d-cards"></div></div>' +
        '<div class="felt-arc"><b>Blackjack pays 3 to 2</b><span>Dealer stands on all 17s · Insurance pays 2 to 1</span></div>' +
        '<div class="bj-hands"></div></div>');
      bindBet(el); onBetChange = null;
      $('[data-play]', el).onclick = deal;
      $$('[data-a]', el).forEach(b => b.onclick = () => act(b.dataset.a));
      $$('[data-ins]', el).forEach(b => b.onclick = () => insure(b.dataset.ins === '1'));
      document.addEventListener('keydown', onKey);
      render();
    }
    function unmount() { root = null; document.removeEventListener('keydown', onKey); }
    function onKey(e) {
      if (!root || !keyOk(e, root)) return;
      const k = e.key.toLowerCase();
      const map = { h: 'hit', s: 'stand', d: 'double', p: 'split', r: 'surrender' };
      if ((k === ' ' || k === 'enter') && !inRound()) { e.preventDefault(); deal(); }
      else if (map[k] && phase === 'player' && !busy) { e.preventDefault(); act(map[k]); }
      else if ((k === 'y' || k === 'n') && phase === 'insurance') { e.preventDefault(); insure(k === 'y'); }
    }

    function deal() {
      if (inRound()) return;
      const bet = readBet(); if (!bet) return;
      let shuffled = false;
      if (shoe.needsShuffle()) { shoe.shuffle(); shuffled = true; }
      if (!W.take('nbj', bet)) return;
      round = new E.BlackjackRound(shoe, bet); round.start();
      // the real dealing order: player, dealer, player, dealer (face down)
      round.hands[0].cards[0]._dly = 0; round.dealer[0]._dly = 0.16; round.hands[0].cards[1]._dly = 0.32; round.dealer[1]._dly = 0.48;
      dealerShown = 2; holeHidden = true; holeFlip = false; settled = false; showTable(root);
      setMsg(root, shuffled ? 'New shoe: the 6 decks were shuffled.' : '', '');
      after(true);
    }
    function act(a) {
      if (busy || phase !== 'player' || !round) return;
      const h = round.current();
      const can = { hit: round.canHit(), stand: true, double: round.canDouble(), split: round.canSplit(), surrender: round.canSurrender() }[a];
      if (!can) return;
      if (a === 'double' || a === 'split') {
        W.sync();
        if (W.s.balance < h.bet) return toast('Not enough money to ' + a + ': it needs another ' + fmt(h.bet) + '.');
        if (!W.take('nbj', h.bet)) return;
      }
      round[a]();
      after(false);
    }
    function insure(take) {
      if (busy || phase !== 'insurance' || !round) return;
      if (take) {
        const cost = round.insuranceCost(); W.sync();
        if (cost > W.s.balance) return toast('Not enough money for insurance (' + fmt(cost) + ').');
        if (!W.take('nbj', cost)) return;
      }
      round.insurance(take);
      if (take && round.phase !== 'done') toast('The dealer does not have Blackjack: the insurance is lost.');
      after(false);
    }
    function after(first) {
      if (round.phase === 'done') { W.decide('nbj', round.totalReturn); finish(first); }
      else { W.decide('nbj', standValue()); phase = round.phase; render(); }
    }
    async function finish(first) {
      busy = true; phase = 'dealer'; render();
      await sleep(first ? 950 : 380);
      holeHidden = false; holeFlip = true; render(); holeFlip = false;
      while (dealerShown < round.dealer.length) { await sleep(620); dealerShown++; render(); }
      await sleep(dealerShown > 2 ? 420 : 300);
      const r = round, net = W.settle('nbj', r.totalReturn);
      phase = 'done'; busy = false; settled = true;
      if (!root) return;
      const word = { blackjack: 'Blackjack', win: 'Win', push: 'Push', lose: 'Lose', bust: 'Bust', surrender: 'Surrender' };
      let msg;
      if (r.hands.length === 1) {
        const o = r.results[0].outcome;
        msg = o === 'blackjack' ? 'Blackjack! You win ' + fmt(r.results[0].ret - r.results[0].bet) + '.' :
          o === 'win' ? (bjTotal(r.dealer) > 21 ? 'Dealer busts! ' : '') + 'You win ' + fmt(r.results[0].ret - r.results[0].bet) + '.' :
          o === 'push' ? 'Push: your bet is returned.' :
          o === 'surrender' ? 'You surrendered and got ' + fmt(r.results[0].ret) + ' back.' :
          o === 'bust' ? 'Bust! You lose ' + fmt(r.results[0].bet) + '.' : (r.dealerHasBJ ? 'Dealer has Blackjack. ' : '') + 'Dealer wins: you lose ' + fmt(r.results[0].bet) + '.';
      } else msg = r.results.map((x, i) => 'Hand ' + (i + 1) + ': ' + word[x.outcome]).join(' · ') + '.';
      if (r.insuranceBet) msg += r.insuranceReturn ? ' Insurance pays ' + fmt(r.insuranceReturn) + '.' : ' Insurance lost.';
      if (r.hands.length > 1 || r.insuranceBet) msg += ' (' + (net > 0 ? '+' : net < 0 ? '−' : '±') + fmt(Math.abs(net)) + ')';
      setMsg(root, msg, net > 0 ? 'w' : net < 0 ? 'l' : '');
      addHist(root, net > 0 ? '+' + fmt(net) : net < 0 ? '−' + fmt(-net) : 'Push', net >= 0);
      render();
    }
    const bjTotal = cards => E.bjTotal(cards).total;
    function totalText(cards, natural) {
      if (natural) return 'Blackjack';
      const t = E.bjTotal(cards);
      if (t.total > 21) return t.total + ' Bust';
      return t.soft && t.total < 21 ? (t.total - 10) + ' / ' + t.total : String(t.total);
    }
    function render() {
      if (!root) return;
      lock(root, inRound());
      const play = $('[data-play]', root);
      play.disabled = inRound(); play.style.display = inRound() ? 'none' : '';
      const ins = $('.bj-ins', root); ins.hidden = phase !== 'insurance';
      if (round) $('.ic', ins).textContent = fmt(round.insuranceCost());
      const can = phase === 'player' && !busy && round;
      $('.bj-actions', root).style.display = inRound() && phase !== 'insurance' ? '' : 'none';
      $('[data-a="surrender"]', root).style.display = inRound() && phase !== 'insurance' ? '' : 'none';
      $$('[data-a]', root).forEach(b => {
        const a = b.dataset.a;
        b.disabled = !can || !{ hit: round.canHit(), stand: true, double: round.canDouble(), split: round.canSplit(), surrender: round.canSurrender() }[a];
      });
      $('.shoe-note', root).textContent = 'Shoe: 6 decks, ' + shoe.remaining() + ' cards left. Shuffled when the cut card comes out.';
      // dealer
      const dc = $('.d-cards', root), dt = $('.d-tot', root);
      if (!round) { dc.innerHTML = '<div class="pc slot"></div><div class="pc slot"></div>'; dt.textContent = ''; dt.className = 'tot d-tot'; }
      else {
        const shown = round.dealer.slice(0, dealerShown);
        dc.innerHTML = shown.map((c, i) => {
          if (i === 1 && holeHidden) { const d = round._holeSeen ? false : c._dly; round._holeSeen = true; return cardHTML(c, { hidden: true, deal: d }); }
          if (i === 1 && holeFlip) return cardHTML(c, { flip: true });
          if (i === 1) return cardHTML(c, { deal: false });
          return cardHTML(c, { deal: dealOnce(c, c._dly) });
        }).join('');
        const vis = holeHidden ? [round.dealer[0]] : shown;
        const nat = !holeHidden && E.bjIsNatural(round.dealer);
        dt.textContent = totalText(vis, nat);
        dt.className = 'tot d-tot' + (bjTotal(vis) > 21 ? ' bust' : nat ? ' bj' : '');
      }
      // player hands
      const hs = $('.bj-hands', root);
      if (!round) { hs.innerHTML = '<div class="bj-hand"><div class="cards"><div class="pc slot"></div><div class="pc slot"></div></div><div class="bj-lbl">Place your bet and press Deal</div></div>'; return; }
      hs.innerHTML = round.hands.map((h, i) => {
        const nat = E.bjIsNatural(h.cards) && !h.fromSplit, t = bjTotal(h.cards);
        const active = phase === 'player' && i === round.active && round.hands.length > 1;
        const res = settled && round.results ? round.results[i] : null;
        let tag = '';
        if (res) {
          const o = res.outcome, good = o === 'win' || o === 'blackjack';
          tag = '<span class="res ' + (good ? 'w' : o === 'push' ? 'p' : 'l') + '">' + (good ? '+' + fmt(res.ret - res.bet) : o === 'push' ? 'Push' : o === 'surrender' ? '−' + fmt(res.bet - res.ret) : '−' + fmt(res.bet)) + '</span>';
        }
        return '<div class="bj-hand' + (active ? ' active' : '') + (res && (res.outcome === 'lose' || res.outcome === 'bust') ? ' lost' : '') + '">' +
          '<div class="cards">' + h.cards.map(c => cardHTML(c, { deal: dealOnce(c, c._dly) })).join('') + '</div>' +
          '<div class="bj-lbl"><span class="tot' + (t > 21 ? ' bust' : nat ? ' bj' : '') + '">' + totalText(h.cards, nat) + '</span>' +
          '<span class="stake">' + fmt(h.bet) + (h.doubled ? ' · doubled' : '') + '</span>' + tag + '</div></div>';
      }).join('');
    }
    return {
      mount, unmount, canLeave, refresh: () => { if (root && !busy) render(); },
      debug: () => ({ phase, busy, hands: round && round.hands.map(h => ({ cards: h.cards.map(c => c.r), bet: h.bet, done: h.done })), dealer: round && round.dealer.map(c => c.r), active: round && round.active, total: round && round.totalReturn, standValue: round && round.phase !== 'done' ? standValue() : null }),
      _round: () => round, _shoe: () => shoe
    };
  }

  /* =========================================================
     BACCARAT (Punto Banco) — 8 decks, standard drawing rules (same tested engine as Ace Casino).
     ========================================================= */
  function Baccarat() {
    const SPOTS = { player: 'Player', banker: 'Banker', tie: 'Tie', ppair: 'Player Pair', bpair: 'Banker Pair' };
    const PAYS = { player: '1 to 1', banker: '0.95 to 1', tie: '8 to 1', ppair: '11 to 1', bpair: '11 to 1' };
    let root = null, shoe = new E.Shoe(8, 0.8), bets = {}, shownBets = null, last = null, busy = false, res = null, shownP = 0, shownB = 0, won = null, road = [];
    const total = () => Object.values(bets).reduce((a, b) => a + b, 0);
    function canLeave() { return busy ? 'Wait for the cards.' : null; }
    function giveBack() { const t = total(); if (t > 0) W.refund('nbac', t); bets = {}; }
    function mount(el) {
      root = el;
      el.innerHTML = layout('baccarat',
        '<div class="nv-note">Tap a spot on the table to put your bet amount on it. Tap again to add more. <b>Clear bets</b> takes them back (on a computer you can also right-click one spot).</div>' +
        '<div class="field"><div class="lbl"><span>Total bet</span><span class="tb"></span></div></div>' +
        '<div class="tbl-controls"><div class="result-msg"></div><button class="nv-play" data-play>Deal <kbd>Space</kbd></button>' +
        '<div class="two"><button class="nv-sub" data-clear>Clear bets</button><button class="nv-sub" data-rebet>Rebet</button></div></div>' +
        '<div class="nv-note shoe-note"></div>',
        '<div class="felt bac-felt"><div class="bac-hands">' +
        '<div class="bac-side p"><div class="bac-lbl">Player <b class="pt"></b></div><div class="cards p-cards"></div></div>' +
        '<div class="bac-side b"><div class="bac-lbl">Banker <b class="bt"></b></div><div class="cards b-cards"></div></div></div>' +
        '<div class="bac-spots">' + Object.keys(SPOTS).map(k => '<button class="spot ' + k + '" data-spot="' + k + '"><b>' + SPOTS[k] + '</b><small>pays ' + PAYS[k] + '</small><span class="chip"></span></button>').join('') + '</div>' +
        '<div class="bac-road-wrap"><div class="bac-road"></div><div class="bac-count"></div></div></div>');
      bindBet(el); onBetChange = null;
      $$('[data-spot]', el).forEach(b => {
        b.onclick = () => place(b.dataset.spot);
        b.oncontextmenu = e => { e.preventDefault(); remove(b.dataset.spot); };
      });
      $('[data-play]', el).onclick = deal;
      $('[data-clear]', el).onclick = () => { if (busy) return; giveBack(); render(); };
      $('[data-rebet]', el).onclick = rebet;
      document.addEventListener('keydown', onKey);
      render();
    }
    function unmount() { if (!busy) giveBack(); root = null; document.removeEventListener('keydown', onKey); }
    function onKey(e) { if (root && keyOk(e, root) && (e.key === ' ' || e.key === 'Enter') && !busy) { e.preventDefault(); deal(); } }
    function freshTable() { if (res) { res = null; won = null; shownBets = null; setMsg(root, '', ''); } }
    function place(spot) {
      if (busy) return;
      readInput(); W.sync();
      freshTable();
      const cur = bets[spot] || 0;
      let add = betC;
      if (cur + add > N.MAX_BET) { add = N.MAX_BET - cur; toast('The most on one spot is ' + fmt(N.MAX_BET) + '.'); }
      if (add <= 0) return render();
      if (add > W.s.balance) { toast('Not enough money: your balance is ' + fmt(W.s.balance) + '.'); return render(); }
      if (!W.take('nbac', add)) return render();
      bets[spot] = cur + add; render();
    }
    function remove(spot) { if (busy || !bets[spot]) return; W.refund('nbac', bets[spot]); delete bets[spot]; render(); }
    function rebet() {
      if (busy) return;
      if (!last) return toast('No bets to repeat yet.');
      freshTable();
      const need = Object.values(last).reduce((a, b) => a + b, 0);
      W.sync();
      if (need > W.s.balance + total()) return toast('Not enough money to repeat ' + fmt(need) + '.');
      giveBack();
      if (!W.take('nbac', need)) return render();
      bets = Object.assign({}, last); render();
    }
    async function deal() {
      if (busy) return;
      const t = total();
      if (!t) return toast(last ? 'Put a bet on the table first (or press Rebet).' : 'Click Player, Banker or Tie on the table to place a bet first.');
      let shuffled = false;
      if (shoe.needsShuffle()) { shoe.shuffle(); shuffled = true; }
      res = E.playBaccarat(() => shoe.draw());
      let ret = 0; for (const k in bets) ret += E.baccaratReturn(k, bets[k], res);
      W.decide('nbac', ret); // the result is known now: a reload pays it out
      last = Object.assign({}, bets); won = null; shownP = 0; shownB = 0;
      busy = true; setMsg(root, shuffled ? 'New shoe: the 8 decks were shuffled.' : '', ''); render(); showTable(root);
      const steps = [['p', 0], ['b', 0], ['p', 1], ['b', 1]];
      for (const [s] of steps) { await sleep(430); if (s === 'p') shownP++; else shownB++; render(); }
      if (res.player.length > 2) { await sleep(800); shownP++; render(); }
      if (res.banker.length > 2) { await sleep(800); shownB++; render(); }
      await sleep(450);
      const placed = bets, net = W.settle('nbac', ret);
      won = res.winner; shownBets = placed; bets = {}; busy = false;
      road.push(res.winner); if (road.length > 60) road.shift();
      if (!root) return;
      const head = res.winner === 'tie' ? 'Tie, ' + res.pTotal + ' to ' + res.bTotal + '.' : (res.winner === 'player' ? 'Player' : 'Banker') + ' wins ' + Math.max(res.pTotal, res.bTotal) + ' to ' + Math.min(res.pTotal, res.bTotal) + (res.natural ? ' (natural)' : '') + '.';
      const onlyPB = Object.keys(placed).every(k => k === 'player' || k === 'banker');
      const tail = net > 0 ? ' You win ' + fmt(ret) + ' (+' + fmt(net) + ')' : net < 0 ? (ret > 0 ? ' You get ' + fmt(ret) + ' back (−' + fmt(-net) + ')' : ' You lose ' + fmt(-net)) : (res.winner === 'tie' && onlyPB ? ' Your bet is returned.' : ' You break even.');
      setMsg(root, head + tail, net > 0 ? 'w' : net < 0 ? 'l' : '');
      render();
    }
    function render() {
      if (!root) return;
      lock(root, busy);
      const t = total();
      $('.tb', root).textContent = fmt(t);
      $('[data-play]', root).disabled = busy;
      $('[data-clear]', root).disabled = busy || !t;
      $('[data-rebet]', root).disabled = busy || !last;
      $$('[data-spot]', root).forEach(b => {
        const k = b.dataset.spot, amt = bets[k] || (shownBets && !busy && !total() ? shownBets[k] || 0 : 0);
        b.disabled = busy;
        const winSpot = won && ((k === won) || (k === 'ppair' && res && res.player[0].r === res.player[1].r) || (k === 'bpair' && res && res.banker[0].r === res.banker[1].r));
        b.classList.toggle('won', !!winSpot);
        b.classList.toggle('has', amt > 0);
        $('.chip', b).textContent = amt ? fmt(amt) : '';
      });
      $('.shoe-note', root).textContent = 'Shoe: 8 decks, ' + shoe.remaining() + ' cards left.';
      const pc = $('.p-cards', root), bc = $('.b-cards', root);
      if (!res) {
        pc.innerHTML = bc.innerHTML = '<div class="pc slot"></div><div class="pc slot"></div>';
        $('.pt', root).textContent = $('.bt', root).textContent = '';
      } else {
        const P = res.player.slice(0, shownP), B = res.banker.slice(0, shownB);
        pc.innerHTML = P.map((c, i) => cardHTML(c, { deal: dealOnce(c, 0) }).replace('class="pc', 'class="pc' + (i === 2 ? ' third' : ''))).join('');
        bc.innerHTML = B.map((c, i) => cardHTML(c, { deal: dealOnce(c, 0) }).replace('class="pc', 'class="pc' + (i === 2 ? ' third' : ''))).join('');
        $('.pt', root).textContent = P.length ? E.bacTotal(P) : '';
        $('.bt', root).textContent = B.length ? E.bacTotal(B) : '';
      }
      $('.bac-side.p', root).classList.toggle('won', won === 'player');
      $('.bac-side.b', root).classList.toggle('won', won === 'banker');
      $$('.bac-side', root).forEach(s => s.classList.toggle('tie', won === 'tie'));
      // bead road: the results of this session, column by column (6 per column)
      const L = { player: 'P', banker: 'B', tie: 'T' }, shownRoad = road.slice(-48);
      $('.bac-road', root).innerHTML = Array.from({ length: 48 }, (_, i) => { const r = shownRoad[i]; return '<span' + (r ? ' class="' + r + '"' : '') + '>' + (r ? L[r] : '') + '</span>'; }).join('');
      const cnt = w => road.filter(x => x === w).length;
      $('.bac-count', root).innerHTML = '<span class="player">Player ' + cnt('player') + '</span><span class="banker">Banker ' + cnt('banker') + '</span><span class="tie">Tie ' + cnt('tie') + '</span>';
    }
    return {
      _shoe: () => shoe, mount, unmount, canLeave, refresh: () => { if (root && !busy) render(); }, beforeLeave: () => { if (!busy) giveBack(); },
      debug: () => ({ busy, bets: Object.assign({}, bets), res: res && { p: res.player.map(c => c.r), b: res.banker.map(c => c.r), winner: res.winner, pt: res.pTotal, bt: res.bTotal }, road: road.slice() })
    };
  }

  /* =========================================================
     RULES
     ========================================================= */
  const RTP = '<p class="muted">Like the "originals" on online casinos, this game pays back about 99% of what is bet over a long time (1% house edge). Results come from your browser\'s secure random numbers.</p>';
  const RULES = {
    mines: '<p>The board has 25 tiles. Some hide <b>mines</b>, the rest hide <b>gems</b>.</p><ul><li>Choose how many mines (1–24) and your bet, then press <b>Bet</b>.</li><li>Click tiles. Every gem raises the multiplier.</li><li>Press <b>Cash out</b> whenever you like to take your bet × the multiplier.</li><li>Hit a mine and you lose the bet.</li></ul><p>More mines = riskier, but the multiplier grows much faster. With 3 mines, the first gem pays 1.12×; with 24 mines, one gem pays 24.75×.</p><p>Leaving the page mid-game counts as cashing out.</p>' + RTP,
    plinko: '<p>Drop a ball from the top. At every peg it bounces left or right (50/50) and lands in a slot at the bottom. You win your bet × the slot\'s multiplier.</p><ul><li><b>Rows</b> (8–16): more rows = bigger edge multipliers, but harder to reach.</li><li><b>Risk</b>: Low keeps results close to your bet, High has tiny middle slots and huge edges (up to 1,100×).</li><li>Most balls land in the middle, so the middle slots are the most common.</li></ul>' + RTP,
    crash: '<p>Press <b>Bet</b> and a rocket launches. The multiplier climbs from 1.00× and keeps going up… until it crashes at a random moment.</p><ul><li>Press <b>Cash out</b> before the crash to win your bet × the multiplier at that moment.</li><li>If it crashes first, the bet is lost.</li><li><b>Auto cash out</b>: type a multiplier (like 2.00) and you are cashed out automatically when it gets there.</li><li>About 1 in 100 rounds crash at 1.00× straight away.</li></ul><p>The chance of reaching a multiplier is 99% ÷ that multiplier: 2× is reached 49.5% of the time, 10× 9.9% of the time. The highest point is 10,000×.</p><p>Leaving or reloading the page during a round counts as no cash out (unless your auto cash out was reached).</p>' + RTP,
    dice: '<p>A number from <b>0.00 to 99.99</b> is rolled.</p><ul><li><b>Roll under</b>: you win if the roll is lower than your target.</li><li><b>Roll over</b>: you win if the roll is higher than your target. Switch with ⇄.</li><li>Drag the slider, or type the target, the win chance or the multiplier.</li></ul><p>Multiplier = 99 ÷ win chance. So a 50% chance pays 1.98×, a 10% chance pays 9.9×, a 90% chance pays 1.1×.</p>' + RTP,
    limbo: '<p>Pick a <b>target multiplier</b> (1.01× – 10,000×) and press Bet. A random multiplier is drawn.</p><ul><li>If it is <b>equal to or higher</b> than your target, you win bet × target.</li><li>Otherwise you lose the bet.</li></ul><p>Win chance = 99% ÷ target. A 2× target wins 49.5% of the time, a 100× target wins 0.99% of the time.</p>' + RTP,
    towers: '<p>Climb a tower of 8 floors. Each floor has a row of tiles; some hide <b>bombs</b>.</p><ul><li>Press <b>Bet</b>, then pick one tile on the bottom floor. Safe? You move up a floor and the multiplier grows.</li><li>Press <b>Cash out</b> any time after the first floor.</li><li>Pick a bomb and you lose the bet.</li></ul><table><tr><th>Difficulty</th><th>Tiles / bombs</th><th>Top floor pays</th></tr>' + Object.keys(N.TOWER_LEVELS).map(k => { const L = N.TOWER_LEVELS[k]; return '<tr><td>' + L.label + '</td><td>' + L.tiles + ' / ' + L.bombs + '</td><td>' + N.m4Text(N.towerM4(k, 8)) + '</td></tr>'; }).join('') + '</table><p>Leaving the page mid-climb counts as cashing out.</p>' + RTP,
    coinflip: '<p>Pick <b>Heads</b> (★) or <b>Tails</b> (☾) and flip. If the coin lands on your side, you win 1.98× your bet. Each side has exactly a 50% chance.</p>' + RTP,
    blackjack: '<p>Get closer to <b>21</b> than the dealer without going over.</p>' +
      '<h3>Card values</h3><ul><li>2–10 count as their number. J, Q and K count as 10.</li><li>An Ace counts as 11 or 1, whichever is better. A hand with an Ace counted as 11 is <b>soft</b> (shown as "7 / 17").</li></ul>' +
      '<h3>How a round goes</h3><ul><li>Set your bet and press <b>Deal</b>. You get two cards face up, the dealer one face up and one face down.</li>' +
      '<li><b>Hit</b>: take another card. <b>Stand</b>: keep your hand.</li><li><b>Double</b>: double your bet on your first two cards and get exactly one more card.</li>' +
      '<li><b>Split</b>: two cards of the same value become two hands, each with its own bet (up to 4 hands). Split Aces get one card each.</li>' +
      '<li><b>Surrender</b>: give up your first two cards and get half your bet back.</li>' +
      '<li>If the dealer shows an Ace or a 10-value card, the dealer checks for Blackjack first. If the dealer has it, the round ends right away and you only lose your first bet.</li>' +
      '<li>The dealer draws until 17 or more and stands on all 17s (also soft 17).</li></ul>' +
      '<h3>Payouts</h3><table><tr><th>Result</th><th>Pays</th></tr><tr><td>Blackjack (Ace + 10-value card as your first two cards)</td><td>3 to 2</td></tr><tr><td>Win</td><td>1 to 1</td></tr><tr><td>Insurance (when the dealer has Blackjack)</td><td>2 to 1</td></tr><tr><td>Tie (push)</td><td>Bet returned</td></tr></table>' +
      '<p>An Ace and a 10 after a split counts as 21, not Blackjack.</p>' +
      '<h3>Keyboard</h3><p><b>Space</b> deal · <b>H</b> hit · <b>S</b> stand · <b>D</b> double · <b>P</b> split · <b>R</b> surrender · <b>Y</b>/<b>N</b> insurance.</p>' +
      '<p>Leaving or reloading the page in the middle of a hand counts as <b>standing</b> on every unfinished hand.</p>' +
      '<p class="muted">6 decks, shuffled when the cut card comes out (about ¾ through the shoe). With perfect basic strategy the house edge is about 0.4%, so the game pays back about 99.6%. Cards come from your browser\'s secure random numbers.</p>',
    baccarat: '<p>Two hands are dealt: <b>Player</b> and <b>Banker</b>. You bet on which one ends closer to <b>9</b>. You don\'t make any choices during the hand: the drawing rules are fixed.</p>' +
      '<h3>Card values</h3><ul><li>Ace = 1, 2–9 = their number, 10/J/Q/K = 0.</li><li>Only the last digit of the total counts: 7 + 8 = 15 → <b>5</b>.</li></ul>' +
      '<h3>Drawing rules</h3><ul><li>If either hand has 8 or 9 with its first two cards (a <b>natural</b>), both stand.</li><li>Player draws a third card on 0–5 and stands on 6–7.</li>' +
      '<li>If Player stood, Banker draws on 0–5. If Player drew, Banker follows the standard table (for example, Banker on 3 draws unless Player\'s third card was an 8).</li></ul>' +
      '<h3>Payouts</h3><table><tr><th>Bet</th><th>Pays</th><th>Payback</th></tr><tr><td>Player</td><td>1 to 1</td><td>98.76%</td></tr><tr><td>Banker</td><td>0.95 to 1 (5% commission)</td><td>98.94%</td></tr><tr><td>Tie</td><td>8 to 1</td><td>85.64%</td></tr><tr><td>Player Pair / Banker Pair (first two cards are a pair)</td><td>11 to 1</td><td>89.64%</td></tr></table>' +
      '<p>On a <b>tie</b>, Player and Banker bets are returned.</p>' +
      '<h3>Playing</h3><p>Click or tap spots on the table to put your bet amount on them (you can bet on several). <b>Clear bets</b> takes them back; on a computer, right-click one spot to take just that one back. <b>Space</b> deals. <b>Rebet</b> repeats your last bets.</p>' +
      '<p class="muted">8 decks, shuffled when about 80% have been used. Once the cards are dealt, the result is final: reloading the page pays it out.</p>'
  };
  function showRules(id) { const g = GAMES.find(x => x.id === id); showModal({ title: 'How to play: ' + g.title, html: RULES[id] }); }

  /* =========================================================
     APP
     ========================================================= */
  const App = {
    current: null, mods: {},
    show(id, noHash) {
      if (this.current) {
        const why = this.current.mod.canLeave && this.current.mod.canLeave();
        if (why) { toast(why); return false; }
        if (this.current.mod.unmount) this.current.mod.unmount();
      }
      onBetChange = null;
      const main = $('main'); main.innerHTML = ''; window.scrollTo(0, 0);
      const g = GAMES.find(x => x.id === id);
      $$('.nv-nav button').forEach(b => b.classList.toggle('on', !!g && b.dataset.game === id));
      if (!noHash) try { history.replaceState(null, '', g ? '#' + id : location.pathname + location.search); } catch (e) { /* file:// in some browsers */ }
      if (!g) { this.current = null; this.lobby(); return true; }
      if (!this.mods[id]) this.mods[id] = g.mod();
      this.current = { id, mod: this.mods[id] };
      const el = document.createElement('div'); main.appendChild(el);
      this.mods[id].mount(el);
      $('[data-rules]', el).onclick = () => showRules(id);
      return true;
    },
    lobby() {
      $('main').innerHTML =
        '<div class="nv-hero"><div class="big-logo">' + LOGO.replace('nvLogoG', 'nvLogoG2').replace(/url\(#nvLogoG\)/g, 'url(#nvLogoG2)') + '</div><div><h1>NOVA</h1><div class="sub">ORIGINALS</div>' +
        '<p>Fast, simple originals with a 99% payback, plus Blackjack and Baccarat tables. Same play-money balance as Ace Casino.</p>' +
        '<div class="pills"><span>⚡ ' + GAMES.length + ' games</span><span>🎯 99% RTP originals</span><span>🔒 Works offline</span></div></div></div>' +
        '<h2 class="nv-section">Originals</h2><div class="nv-cards">' + GAMES.filter(g => !g.table).map(card).join('') + '</div>' +
        '<h2 class="nv-section" style="margin-top:26px">Table games</h2><div class="nv-cards">' + GAMES.filter(g => g.table).map(card).join('') +
        '<a class="nv-card golden" href="index.html" data-golden><span class="rtp">CLASSIC</span><div class="art">' + ACE_MINI + '</div><h3>Ace Casino</h3><p>Blackjack, roulette, poker, slots & more. Same balance.</p></a>' +
        '</div>';
      $$('.nv-card[data-game]').forEach(c => c.onclick = () => this.show(c.dataset.game));
      function card(g) { return '<div class="nv-card" data-game="' + g.id + '" style="--g:' + g.g + ';--glow:' + g.glow + '"><span class="rtp">' + (g.tag || '99% RTP') + '</span><div class="art">' + ART[g.id] + '</div><h3>' + g.title + '</h3><p>' + esc(g.desc) + '</p></div>'; }
      const ga = $('[data-golden]'); if (ga) ga.onclick = goGolden;
    }
  };
  const ACE_MINI = Logos.golden;

  function goGolden(e) {
    const why = App.current && App.current.mod.canLeave && App.current.mod.canLeave();
    if (why) { if (e) e.preventDefault(); toast(why); return; }
    if (App.current && App.current.mod.beforeLeave) App.current.mod.beforeLeave(); // chips on the baccarat table go back to the balance
    Core.leaveTab();
  }
  function showStats() {
    W.sync(); const s = W.s.stats, u = W.upDown();
    showModal({
      title: 'Your stats', html: '<table>' +
        '<tr><td>Balance</td><td><b>' + fmt(W.s.balance) + '</b></td></tr>' +
        '<tr><td>' + (u >= 0 ? 'You\'re up' : 'You\'re down') + ' (wins minus losses)</td><td><b style="color:' + (u > 0 ? '#4ade80' : u < 0 ? '#f87171' : 'inherit') + '">' + (u > 0 ? '+' : u < 0 ? '−' : '') + fmt(Math.abs(u)) + '</b></td></tr>' +
        '<tr><td>Highest balance</td><td>' + fmt(s.peak) + '</td></tr>' +
        '<tr><td>Rounds played</td><td>' + s.rounds.toLocaleString('en-US') + '</td></tr>' +
        '<tr><td>Total bet</td><td>' + fmt(s.wagered) + '</td></tr>' +
        '<tr><td>Total paid back to you</td><td>' + fmt(s.returned) + '</td></tr>' +
        '<tr><td>Biggest single win</td><td>' + fmt(s.biggestWin) + '</td></tr>' +
        '<tr><td>Free bonuses collected</td><td>' + s.bonuses + ' (' + fmt(s.bonusTotal) + ')</td></tr>' +
        '<tr><td>Next bonus</td><td>' + (W.bonusLeft() ? 'in ' + Core.fmtLeftWords(W.bonusLeft()) : 'ready now 🎁') + '</td></tr></table>' +
        '<p class="muted">These stats include both casinos (NOVA and Ace Casino).</p>'
    });
  }
  function init() {
    const back = W.load();
    $('#nvHome').insertAdjacentHTML('afterbegin', LOGO);
    $('#nvNav').innerHTML = GAMES.map((g, i) => (g.table && !GAMES[i - 1].table ? '<i class="nv-sep"></i>' : '') + '<button data-game="' + g.id + '">' + ICON[g.id] + g.title + '</button>').join('');
    $$('#nvNav button').forEach(b => b.onclick = () => App.show(b.dataset.game));
    $('#nvHome').onclick = e => { e.preventDefault(); App.show(null); };
    $('#toGolden').onclick = goGolden;
    $('#statsBtn').onclick = showStats;
    $('#bonusBtn').onclick = claimBonus;
    $('#modal-bg').addEventListener('click', e => { if (e.target.id === 'modal-bg') closeModal(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(false); });
    renderBalance(); renderBonus(); setInterval(renderBonus, 1000);
    const h = (location.hash || '').slice(1);
    App.show(GAMES.some(g => g.id === h) ? h : null, true);
    window.addEventListener('hashchange', () => { // links like nova.html#plinko, and the Back button
      const id = (location.hash || '').slice(1), want = GAMES.some(g => g.id === id) ? id : null;
      if ((App.current ? App.current.id : null) !== want) App.show(want, true);
    });
    if (back.paid > 0 || back.refunded > 0) toast('Welcome! ' + (back.refunded > 0 ? fmt(back.refunded) + ' from an unfinished round was returned. ' : '') + (back.paid > 0 ? fmt(back.paid) + ' from a finished round was paid out.' : ''));
    checkBroke();
  }
  window.NovaApp = { App, Wallet: W, fmt, setBet, get bet() { return betC; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
