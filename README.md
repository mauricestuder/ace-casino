# 🎰 Golden Ace Casino

A comic-style casino you play in your browser, with **play money only**.

▶️ **Play it here: https://mauricestuder.github.io/golden-ace-casino/**

## Games
- 🂡 **Blackjack**: 1–8 decks, a card counting tutorial and practice mode, keyboard controls
- 🎡 **European Roulette**: a bouncing ball and every classic bet
- ♠ **Texas Hold'em**: you against 3 computer players
- 🃏 **Video Poker**: Jacks or Better, 9/6
- 🎴 **Baccarat**: Punto Banco with side bets
- 🎰 **Lucky Sevens Slots**: 5 reels, 10 paylines, keyboard controls
- 🚌 **Ride the Bus**
- 🎟️ **Scratch Cards**: 6 different tickets

You start with $1,000 of play money. If you run out, you can reset to $1,000. Your balance is saved in your browser. There's also a dark mode 🌙.

## Play offline
Download `index.html` and open it in any browser. It's a single file with everything built in, so it doesn't need internet.

## For developers
- The source is in `src/`. `node build.js` builds `index.html`.
- Tests: `node test/engine.test.js` (game maths) and `node test/ui.test.js` (browser test, needs Playwright).
- Fonts: [Bangers](https://fonts.google.com/specimen/Bangers) and [Comic Neue](https://fonts.google.com/specimen/Comic+Neue), both under the SIL Open Font License.

*Play money only: nothing here can be won, lost or paid out in real money.*
