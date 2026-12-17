/* ============================================================
   NOVA ORIGINALS — game maths (no drawing code here).
   Every game pays back 99% on average (1% house edge), like the "originals" on online casinos.
   Multipliers are whole numbers in 1/10,000ths (m4: 19800 = 1.98×) so payouts are exact.
   ============================================================ */
const Nova = (function () {
  'use strict';
  const cryptoObj = (typeof globalThis !== 'undefined' && globalThis.crypto) ? globalThis.crypto : null;
  const buf = new Uint32Array(1);
  function rand32() {
    if (cryptoObj && cryptoObj.getRandomValues) { cryptoObj.getRandomValues(buf); return buf[0]; }
    return Math.floor(Math.random() * 0x100000000);
  }
  function randInt(n) { // whole number in [0, n), unbiased
    if (!(n >= 1)) throw new Error('randInt needs n >= 1');
    const limit = 0x100000000 - (0x100000000 % n);
    let x; do { x = rand32(); } while (x >= limit);
    return x % n;
  }
  const P26 = 67108864; // 2^26
  function randUnit() { return (randInt(P26) * P26 + randInt(P26) + 1) / (P26 * P26); } // in (0, 1]
  function shuffleFirst(arr, k) { for (let i = 0; i < k; i++) { const j = i + randInt(arr.length - i); const t = arr[i]; arr[i] = arr[j]; arr[j] = t; } return arr; }

  // payout in cents for a bet (cents) and multiplier m4 — rounded down to the cent, exact (BigInt)
  function pay(bet, m4) { return Number(BigInt(Math.round(bet)) * BigInt(Math.round(m4)) / 10000n); }
  function m4Text(m4) { // 19800 -> "1.98×", 1234567 -> "123.45×"
    const x = Math.floor(m4 / 100) / 100;
    return x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '×';
  }

  const MIN_BET = 10;        // $0.10
  const MAX_BET = 1000000;   // $10,000

  /* ---------- Crash & Limbo: one random "point" ----------
     point = 0.99 / U (U uniform in (0,1]), rounded down to 0.01, at least 1.00×, at most 10,000×.
     The chance that the point reaches a target t is 0.99 / t, so a bet on t pays back 99%. */
  const MAX_POINT = 1000000; // 10,000.00× in hundredths
  function point100() { return Math.min(MAX_POINT, Math.max(100, Math.floor(99 / randUnit() + 1e-9))); }
  function pointChance(t100) { return Math.min(1, 99 / t100); } // chance that point >= t100 (below the 10,000× cap)

  /* ---------- Dice: roll 0.00 – 99.99 ---------- */
  // under T: win when roll < T  (T*100 winning rolls of 10,000)
  // over T:  win when roll > T  (9,999 - T*100 winning rolls)
  function diceWins(t100, over) { return over ? 9999 - t100 : t100; }
  function diceM4(t100, over) { return Math.floor(99000000 / diceWins(t100, over)); }
  function diceRoll() { return randInt(10000); } // in hundredths
  function diceWin(roll, t100, over) { return over ? roll > t100 : roll < t100; }
  const DICE_MIN = 200, DICE_MAX = 9800; // the target can be 2.00 – 98.00

  /* ---------- Coinflip ---------- */
  const COIN_M4 = 19800;
  function coinFlip() { return randInt(2) === 0 ? 'heads' : 'tails'; }

  /* ---------- Mines: 5×5 grid ---------- */
  const TILES = 25;
  function binom(n, k) { if (k < 0 || k > n) return 0n; let r = 1n; for (let i = 0; i < k; i++) r = r * BigInt(n - i) / BigInt(i + 1); return r; }
  // after `picks` safe tiles with `mines` mines: 0.99 × C(25, picks) / C(25 - mines, picks)
  function minesM4(mines, picks) { if (picks === 0) return 10000; return Number(99n * 100n * binom(TILES, picks) / binom(TILES - mines, picks)); }
  function placeMines(mines) { const a = []; for (let i = 0; i < TILES; i++) a.push(i); shuffleFirst(a, mines); return a.slice(0, mines).sort((x, y) => x - y); }

  /* ---------- Towers: 8 floors ---------- */
  const TOWER_FLOORS = 8;
  const TOWER_LEVELS = {
    easy: { label: 'Easy', tiles: 4, bombs: 1 },
    medium: { label: 'Medium', tiles: 3, bombs: 1 },
    hard: { label: 'Hard', tiles: 2, bombs: 1 },
    expert: { label: 'Expert', tiles: 3, bombs: 2 }
  };
  function towerM4(level, floors) {
    const L = TOWER_LEVELS[level]; if (floors === 0) return 10000;
    const safe = L.tiles - L.bombs;
    return Number(99n * 100n * BigInt(L.tiles) ** BigInt(floors) / BigInt(safe) ** BigInt(floors));
  }
  function towerBombs(level) { // for each floor: the list of bomb positions
    const L = TOWER_LEVELS[level], out = [];
    for (let f = 0; f < TOWER_FLOORS; f++) { const a = []; for (let i = 0; i < L.tiles; i++) a.push(i); shuffleFirst(a, L.bombs); out.push(a.slice(0, L.bombs).sort()); }
    return out;
  }

  /* ---------- Plinko ----------
     The ball falls through `rows` rows of pegs and goes left or right (50/50) at each one.
     The slot it lands in = how many times it went right. Each table pays back 98.6% – 99.0%. */
  const PLINKO = {
    low: {
      8: [4.2, 2.6, 1.4, 0.8, 0.5, 0.8, 1.4, 2.6, 4.2],
      9: [4.6, 2.8, 1.7, 1.1, 0.55, 0.55, 1.1, 1.7, 2.8, 4.6],
      10: [4.9, 3.1, 2.1, 1.2, 0.8, 0.5, 0.8, 1.2, 2.1, 3.1, 4.9],
      11: [5.3, 3.4, 2.1, 1.5, 1, 0.6, 0.6, 1, 1.5, 2.1, 3.4, 5.3],
      12: [6.1, 4.1, 2.6, 1.7, 1.2, 0.75, 0.5, 0.75, 1.2, 1.7, 2.6, 4.1, 6.1],
      13: [6.6, 4.4, 3, 2, 1.3, 0.95, 0.6, 0.6, 0.95, 1.3, 2, 3, 4.4, 6.6],
      14: [8.1, 5.4, 3.7, 2.5, 1.7, 1.05, 0.7, 0.5, 0.7, 1.05, 1.7, 2.5, 3.7, 5.4, 8.1],
      15: [7.8, 5.4, 3.8, 2.6, 1.85, 1.2, 0.9, 0.6, 0.6, 0.9, 1.2, 1.85, 2.6, 3.8, 5.4, 7.8],
      16: [9.7, 6.7, 4.6, 3.2, 2.3, 1.5, 1, 0.7, 0.5, 0.7, 1, 1.5, 2.3, 3.2, 4.6, 6.7, 9.7]
    },
    medium: {
      8: [9.5, 3.4, 1.4, 0.65, 0.4, 0.65, 1.4, 3.4, 9.5],
      9: [11, 4.3, 1.8, 0.9, 0.5, 0.5, 0.9, 1.8, 4.3, 11],
      10: [14, 5.9, 2.5, 1.2, 0.6, 0.4, 0.6, 1.2, 2.5, 5.9, 14],
      11: [18, 7.2, 3.1, 1.5, 0.8, 0.5, 0.5, 0.8, 1.5, 3.1, 7.2, 18],
      12: [25, 10, 4.3, 2, 1, 0.6, 0.4, 0.6, 1, 2, 4.3, 10, 25],
      13: [30, 12, 5.5, 2.6, 1.3, 0.7, 0.5, 0.5, 0.7, 1.3, 2.6, 5.5, 12, 30],
      14: [37, 16, 7.1, 3.3, 1.7, 0.9, 0.6, 0.4, 0.6, 0.9, 1.7, 3.3, 7.1, 16, 37],
      15: [42, 19, 8.5, 4.2, 2.1, 1.15, 0.7, 0.5, 0.5, 0.7, 1.15, 2.1, 4.2, 8.5, 19, 42],
      16: [61, 26, 12, 5.7, 2.9, 1.5, 0.9, 0.5, 0.4, 0.5, 0.9, 1.5, 2.9, 5.7, 12, 26, 61]
    },
    high: {
      8: [36, 4.8, 1, 0.3, 0.2, 0.3, 1, 4.8, 36],
      9: [57, 7.9, 1.6, 0.5, 0.2, 0.2, 0.5, 1.6, 7.9, 57],
      10: [87, 13, 2.6, 0.7, 0.3, 0.2, 0.3, 0.7, 2.6, 13, 87],
      11: [140, 22, 4.1, 1.1, 0.4, 0.2, 0.2, 0.4, 1.1, 4.1, 22, 140],
      12: [210, 32, 6.5, 1.7, 0.6, 0.3, 0.2, 0.3, 0.6, 1.7, 6.5, 32, 210],
      13: [330, 53, 10, 2.6, 0.9, 0.4, 0.2, 0.2, 0.4, 0.9, 2.6, 10, 53, 330],
      14: [490, 80, 16, 4.1, 1.3, 0.5, 0.3, 0.2, 0.3, 0.5, 1.3, 4.1, 16, 80, 490],
      15: [820, 140, 27, 6.5, 1.9, 0.7, 0.3, 0.2, 0.2, 0.3, 0.7, 1.9, 6.5, 27, 140, 820],
      16: [1100, 190, 39, 9.7, 2.8, 1, 0.5, 0.3, 0.2, 0.3, 0.5, 1, 2.8, 9.7, 39, 190, 1100]
    }
  };
  function plinkoPath(rows) { const p = []; for (let i = 0; i < rows; i++) p.push(randInt(2)); return p; }
  function plinkoM4(risk, rows, slot) { return Math.round(PLINKO[risk][rows][slot] * 10000); }

  return {
    randInt, randUnit, pay, m4Text, MIN_BET, MAX_BET,
    point100, pointChance, MAX_POINT,
    diceWins, diceM4, diceRoll, diceWin, DICE_MIN, DICE_MAX,
    COIN_M4, coinFlip,
    TILES, binom, minesM4, placeMines,
    TOWER_FLOORS, TOWER_LEVELS, towerM4, towerBombs,
    PLINKO, plinkoPath, plinkoM4
  };
})();
if (typeof module !== 'undefined') module.exports = Nova;
