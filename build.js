// Builds two self-contained offline files (the GitHub Pages site):
//   index.html = Golden Ace Casino,  nova.html = NOVA Originals.  They share one balance (src/core.js).
const fs = require('fs'), path = require('path');
const src = f => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
// Fonts are embedded (base64) so the page looks the same everywhere and needs no internet.
// Bangers is a free font (SIL Open Font License).
const font = (family, file, weight) => "@font-face{font-family:'" + family + "';font-weight:" + weight + ";font-display:block;src:url(data:font/woff2;base64," +
  fs.readFileSync(path.join(__dirname, 'src', 'fonts', file)).toString('base64') + ") format('woff2')}";
const Logos = require('./src/logos.js');
const favicon = svg => '<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,' + encodeURIComponent(svg) + '">';
const fonts = [font('Bangers', 'bangers.woff2', 400)].join('\n'); // body text uses the device's own clean system font
const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Golden Ace Casino</title>
${favicon(Logos.golden)}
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
  <a class="btn small nova-btn" id="novaBtn" href="nova.html" title="Our sister casino: Mines, Plinko, Crash and more (same balance)">✦ NOVA</a>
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
${src('logos.js')}
${src('core.js')}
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

const nova = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0b0e17">
<title>NOVA Originals</title>
${favicon(Logos.nova)}
<style>
${src('nova.css')}
</style>
</head>
<body>
<header class="nv-top">
  <a class="nv-logo" id="nvHome" href="#" title="NOVA lobby"><span class="nv-word"><b>NOVA</b><small>ORIGINALS</small></span></a>
  <nav class="nv-nav" id="nvNav" aria-label="Games"></nav>
  <span class="spacer"></span>
  <div class="nv-bal" title="Your balance (shared with Golden Ace Casino)"><span class="coin">$</span><b id="bal">$0</b><small id="onTable"></small><span id="upDown" class="updown even"></span></div>
  <button class="nv-btn" id="statsBtn" title="Your stats">📊<span class="tx">Stats</span></button>
  <button class="nv-btn" id="resetBtn" title="Start over with $1,000">↺<span class="tx">Reset</span></button>
  <a class="nv-btn nv-switch" id="toGolden" href="index.html" title="Back to Golden Ace Casino (same balance)">♠<span class="tx">Golden Ace</span></a>
</header>
<main></main>
<footer>Play money only: nothing here can be won, lost or paid out in real money. Balance shared with Golden Ace Casino and saved in this browser.</footer>
<div id="modal-bg"></div>
<div id="toast"></div>
<script>
${src('logos.js')}
${src('core.js')}
${src('nova-engine.js')}
</script>
<script>
${src('nova.js')}
</script>
</body>
</html>
`;
fs.writeFileSync(path.join(__dirname, 'nova.html'), nova);
console.log('built nova.html', (nova.length / 1024).toFixed(1) + ' KB');
