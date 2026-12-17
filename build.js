// Builds one self-contained offline file: index.html (the GitHub Pages site)
const fs = require('fs'), path = require('path');
const src = f => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
// Fonts are embedded (base64) so the page looks the same everywhere and needs no internet.
// Bangers and Comic Neue are free fonts (SIL Open Font License).
const font = (family, file, weight) => "@font-face{font-family:'" + family + "';font-weight:" + weight + ";font-display:block;src:url(data:font/woff2;base64," +
  fs.readFileSync(path.join(__dirname, 'src', 'fonts', file)).toString('base64') + ") format('woff2')}";
const fonts = [font('Bangers', 'bangers.woff2', 400), font('Comic Neue', 'comicneue-400.woff2', 400), font('Comic Neue', 'comicneue-700.woff2', 700)].join('\n');
const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Golden Ace Casino</title>
<script>
// Pick the colour theme before the page is drawn (no flash): saved choice, else the device setting.
try { var t = localStorage.getItem('goldenAceCasino.theme'); if (t !== 'dark' && t !== 'light') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; document.documentElement.dataset.theme = t; } catch (e) { document.documentElement.dataset.theme = 'light'; }
</script>
<style>
${fonts}
${src('style.css')}
</style>
</head>
<body>
<header>
  <div class="logo" style="cursor:pointer" title="Back to lobby">GOLDEN ACE<span>!</span> <small>CASINO</small></div>
  <button class="btn dark small" id="homeBtn">🏠 Lobby</button>
  <span class="spacer"></span>
  <div class="balance-box"><span class="bal-label">Balance</span> <b id="bal">$0</b><small id="onTable"></small><span id="upDown" class="updown even"></span></div>
  <button class="btn dark small" id="themeBtn" title="Switch between light and dark mode">🌙 Dark</button>
  <button class="btn dark small" id="statsBtn">📊 Stats</button>
  <button class="btn dark small" id="resetBtn">↺ Reset</button>
</header>
<main></main>
<footer>Play money only — nothing here can be won, lost or paid out in real money. Your balance is saved in this browser.</footer>
<div id="modal-bg"></div>
<div id="toast"></div>
<script>
${src('engine.js')}
</script>
<script>
${src('ui.js')}
</script>
</body>
</html>
`;
fs.writeFileSync(path.join(__dirname, 'index.html'), html);
console.log('built index.html', (html.length / 1024).toFixed(1) + ' KB');
