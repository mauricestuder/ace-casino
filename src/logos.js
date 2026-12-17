/* The two casino logos (SVG), used in the pages and as browser-tab icons. */
const Logos = {
  // Golden Ace: comic ace card with a crown, on a yellow burst
  golden: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
    '<path d="M50 2l9 15 16-8 1 18 18 1-8 16 14 9-14 9 8 16-18 1-1 18-16-8-9 15-9-15-16 8-1-18-18-1 8-16L2 50l14-9-8-16 18-1 1-18 16 8z" fill="#ffd400" stroke="#111" stroke-width="3.5" stroke-linejoin="round"/>' +
    '<g transform="rotate(-9 50 54)"><rect x="29" y="27" width="42" height="56" rx="6" fill="#111"/><rect x="26" y="24" width="42" height="56" rx="6" fill="#fff" stroke="#111" stroke-width="4"/>' +
    '<text x="47" y="66" text-anchor="middle" font-family="Georgia, \'Times New Roman\', serif" font-size="34" font-weight="900" fill="#e62e2d" stroke="#111" stroke-width="1.5">A</text>' +
    '<text x="33" y="41" text-anchor="middle" font-size="13" fill="#111">\u2660</text>' +
    '<path d="M30 21l6 7 11-11 11 11 6-7-3 12H33z" fill="#ffd400" stroke="#111" stroke-width="3" stroke-linejoin="round"/>' +
    '<circle cx="30" cy="20" r="2.6" fill="#e62e2d" stroke="#111" stroke-width="1.5"/><circle cx="47" cy="15" r="2.6" fill="#e62e2d" stroke="#111" stroke-width="1.5"/><circle cx="64" cy="20" r="2.6" fill="#e62e2d" stroke="#111" stroke-width="1.5"/></g></svg>',
  // NOVA: neon four-point star
  nova: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs><linearGradient id="nvLogoG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c4b5fd"/><stop offset=".5" stop-color="#8b5cf6"/><stop offset="1" stop-color="#22d3ee"/></linearGradient></defs>' +
    '<circle cx="50" cy="50" r="30" fill="none" stroke="url(#nvLogoG)" stroke-width="4" opacity=".55"/>' +
    '<path d="M50 4C54 36 64 46 96 50C64 54 54 64 50 96C46 64 36 54 4 50C36 46 46 36 50 4Z" fill="url(#nvLogoG)"/>' +
    '<path d="M50 30C51.6 44 56 48.4 70 50C56 51.6 51.6 56 50 70C48.4 56 44 51.6 30 50C44 48.4 48.4 44 50 30Z" fill="#fff"/>' +
    '<path d="M82 14C82.8 19 85 21.2 90 22C85 22.8 82.8 25 82 30C81.2 25 79 22.8 74 22C79 21.2 81.2 19 82 14Z" fill="#67e8f9"/></svg>'
};
if (typeof module !== 'undefined') module.exports = Logos;
