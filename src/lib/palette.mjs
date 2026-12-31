// The seven colours of the charter « Computer Store, 1986 », for what the code draws (icons, cards,
// boxes, signature) and for the guard of the styles. src/styles/shop.css declares the same seven on
// :root for the pages; scripts/lib/check-style.mjs fails when the two differ.

export const PALETTE = Object.freeze({
  charcoal: '#22211f', // the ground
  smoked: '#383632', // furniture, shelves
  ivory: '#e8d8b5', // labels, texts
  yellow: '#f4bb19', // what is new
  orange: '#ed7517', // the main actions
  red: '#c51c24', // emphasis, as a solid area: too dark for small text on the charcoal
  phosphor: '#9ccb83', // what is on a screen, and nothing else
});

const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** `share` (0 to 1) of the colour `a` in `b`, both #rrggbb: a shade derived from the palette. */
export const mix = (a, b, share) => {
  const [x, y] = [channels(a), channels(b)];
  return `#${x.map((v, i) => Math.round(v * share + y[i] * (1 - share)).toString(16).padStart(2, '0')).join('')}`;
};
