# 🎰 Ace Casino

A comic-style casino you play in your browser, with **play money only**.

▶️ **Play it here: https://mauricestuder.github.io/ace-casino/**

## Games
- 🂡 **Blackjack**: 1–8 decks, a card counting tutorial and practice mode, keyboard controls
- 🎡 **European Roulette**: a bouncing ball and every classic bet
- ♠ **Texas Hold'em**: you against 3 computer players
- 🃏 **Video Poker**: Jacks or Better, 9/6
- 🎴 **Baccarat**: Punto Banco with side bets
- 🎰 **Lucky Sevens Slots**: 5 reels, 10 paylines, keyboard controls
- 🚌 **Ride the Bus**
- 🎟️ **Scratch Cards**: 6 different tickets

## ✦ NOVA Originals (sister casino)
A second casino with its own dark, modern look: **https://mauricestuder.github.io/ace-casino/nova.html**
- 💎 **Mines**, 🔻 **Plinko** (8–16 rows, 3 risk levels), 🚀 **Crash** (with auto cash out), 🎲 **Dice**, 🎯 **Limbo**, 🗼 **Towers**, 🪙 **Coinflip**
- 🃏 **Blackjack** (6 decks, pays 3:2, double, split, surrender, insurance, keyboard keys) and 🎴 **Baccarat** (Player, Banker, Tie and pair bets, bead road), in the same dark style.
- Every NOVA original pays back about 99% (1% house edge). Blackjack pays back about 99.6% with perfect strategy, Baccarat 98.9% on Banker.
- It shares the **same balance** as Ace Casino. Switch with the ✦ NOVA / ♠ Ace buttons.

You start with $1,000 of play money. There is no reset: every 4 hours you can collect a free $2,500 bonus with the 🎁 button at the top. Your balance is saved in your browser. There's also a dark mode 🌙.

## Play offline
Download `index.html` (Ace Casino) and `nova.html` (NOVA) and open them in any browser. Each is a single file with everything built in, so they don't need internet. Keep both files in the same folder so the switch buttons work.

## For developers
- The source is in `src/`. `node build.js` builds `index.html` and `nova.html`.
- `src/core.js` is the shared wallet, `src/logos.js` the two logos, `src/nova-engine.js` the NOVA maths. NOVA's Blackjack and Baccarat use the same tested rules engine as Ace Casino (`src/engine.js`).
- Tests: `node test/engine.test.js` (game maths), `node test/ui.test.js` (Ace Casino in a browser) and `node test/nova.test.js` (NOVA maths and browser test). The browser tests need Playwright.
- Font: [Bangers](https://fonts.google.com/specimen/Bangers) (SIL Open Font License) for titles. Other text uses the device's own system font.

*Play money only: nothing here can be won, lost or paid out in real money.*
