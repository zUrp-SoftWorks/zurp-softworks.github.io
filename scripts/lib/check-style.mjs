// What the CSS of dist/ must keep of the charter, whatever the drawing becomes: its colours, its fonts, no word
// of its own; and each page its stylesheets. Read without a browser (cascade.mjs, html.mjs); no measure of the
// drawing is held here nor in the other guards of the styles, on purpose: the charter will move. The others:
// the motion (check-motion.mjs), the contrast and the focus (check-contrast.mjs), the bar (check-bar.mjs), the
// boxes and the shelves (check-shelves.mjs), what one clicks (check-clicks.mjs), the links, the tables and the
// frames (check-parts.mjs), the width of the texts (check-reflow.mjs), the files of the fonts
// (check-fonts.mjs). Pure checks, called by scripts/check-dist.mjs and tested by test/style.test.mjs.
//
// ITS OWN STYLESHEETS (sheetProblems): a page links stylesheets of dist/, those that hold the style of its
// components among them. Every other check reads it with those it links, and no other.
// THE PALETTE (paletteProblems): the seven colours of src/lib/palette.mjs, each a custom property of
// :root at its exact value; no other colour is written in the CSS but inside a `color-mix()` that takes
// one of the seven, or a colour derived from them, with another or with black or white — a shade.
// --phosphor, the green, colours only what is on a screen: every rule that uses it styles `.screen`.
// THE FONTS (fontProblems): every font-family is one of the three variables of :root, each holding its
// family. Their files, and what a page asks for: check-fonts.mjs.
// NO TEXT IN THE CSS (generatedTextProblems): `content` writes no word: the texts are in content/.

import { PALETTE } from '../../src/lib/palette.mjs';
import { colourLiterals, cssRules, parseColour, splitTop } from './cascade.mjs';
import { descendants, inlineStyles, linkedSheets, treeOf } from './html.mjs';

/** The three families of the charter, by their variable, the style and the weights the site serves of each. */
export const FONTS = Object.freeze({
  '--font-title': { family: 'Barlow Condensed', style: 'italic', weights: ['800'] },
  '--font-text': { family: 'Archivo', style: 'normal', weights: ['400 700'] },
  '--font-mono': { family: 'IBM Plex Mono', style: 'normal', weights: ['400', '600'] },
});

// Properties whose values hold names that are not colours (a family, an animation, a grid area…).
const NO_COLOUR = /^(font-family|font|content|quotes|grid-.*|grid|animation.*|transition.*|will-change|counter-.*|list-style-type|container.*)$/i;
const SHADES = /^(black|white|#000|#000000|#fff|#ffffff|transparent)$/i;
/** The mark Astro gives the elements of a component, and the rules of its <style>. */
const SCOPES = /\bdata-astro-cid-[\w-]+/g;

/**
 * @param {string} html
 * @param {string} where
 * @param {Map<string, string>} sheets every stylesheet of dist/, by its address
 * @returns {string[]}
 */
export function sheetProblems(html, where, sheets) {
  const linked = linkedSheets(html);
  if (!linked.length) return [`${where}: links no stylesheet: a reader sees it without its style`];
  const styled = new Set(`${linked.map((href) => sheets.get(href) ?? '').join('\n')}\n${inlineStyles(html)}`.match(SCOPES));
  const written = new Set([...sheets.values()].join('\n').match(SCOPES));
  const bare = [...new Set(descendants(treeOf(html)).flatMap((n) => Object.keys(n.attrs).join(' ').match(SCOPES) ?? []))].filter((scope) => written.has(scope) && !styled.has(scope));
  return [
    ...linked.filter((href) => !sheets.has(href)).map((href) => `${where}: the stylesheet ${href} is not a file of dist/`),
    ...bare.map((scope) => `${where}: does not link the stylesheet of its elements [${scope}]`),
  ];
}

/** What the rules `:root` among `rules` give each property: the last, one written `!important` before the others. */
const onRoot = (rules) => {
  const all = rules.filter((r) => r.selectors.includes(':root')).flatMap((r) => r.declarations);
  return new Map([...all.filter((d) => !d.important), ...all.filter((d) => d.important)].map((d) => [d.property, d.value]));
};

/** @returns {string[]} */
export function paletteProblems(css, where) {
  const problems = [];
  const root = onRoot(cssRules(css).filter((r) => r.at.length === 0));
  for (const [name, hex] of Object.entries(PALETTE)) {
    const value = root.get(`--${name}`);
    const [got, want] = [parseColour(value ?? ''), parseColour(hex)];
    if (!got || ['r', 'g', 'b', 'a'].some((k) => got[k] !== want[k])) problems.push(`${where}: --${name} is ${value ?? 'not declared'} on :root, the charter's is ${hex} (src/lib/palette.mjs)`);
  }
  for (const r of cssRules(css)) {
    const rule = r.selectors.join(', ');
    for (const { property, value } of r.declarations) {
      if (NO_COLOUR.test(property)) continue;
      if (property.startsWith('--') && Object.hasOwn(PALETTE, property.slice(2)) && rule === ':root' && r.at.length === 0) continue;
      for (const text of colourLiterals(value)) {
        const mix = text.match(/^color-mix\(([\s\S]*)\)$/i);
        const parts = mix ? splitTop(mix[1], ',').slice(1).map((c) => c.replace(/\s[\d.]+%$/, '').trim()) : [];
        const derived = parts.some((c) => /^var\(--[\w-]+\)$/.test(c)) && parts.every((c) => /^var\(--[\w-]+\)$/.test(c) || SHADES.test(c));
        if (!derived) problems.push(`${where}: \`${rule}\` writes the colour ${text} (${property}): a colour is one of the charter's variables, or a color-mix() of them (with black or white for a shade)`);
      }
      if (/var\(--phosphor\)/.test(value) && !r.selectors.every((s) => /\.screen(?![-\w])/.test(s))) problems.push(`${where}: \`${rule}\` uses --phosphor (${property}): the green is for what is on a screen (.screen), nothing else`);
    }
  }
  return problems;
}

/** @returns {string[]} */
export function fontProblems(css, where) {
  const problems = [];
  const rules = cssRules(css);
  const root = onRoot(rules);
  for (const [variable, { family }] of Object.entries(FONTS)) {
    const first = splitTop(root.get(variable) ?? '', ',')[0]?.replace(/["']/g, '');
    if (first !== family) problems.push(`${where}: ${variable} begins with ${JSON.stringify(first ?? null)} on :root, expected ${family}`);
  }
  for (const r of rules) {
    for (const { property, value } of r.declarations) {
      if (property === 'font' && !/^(inherit|initial|unset)$/i.test(value)) problems.push(`${where}: \`${r.selectors.join(', ')}\` writes the shorthand font: ${value}, whose family is not read: font-family, one of ${Object.keys(FONTS).join(', ')}`);
      if (property !== 'font-family' || /^inherit$/i.test(value)) continue;
      if (!Object.keys(FONTS).some((v) => value === `var(${v})`)) problems.push(`${where}: \`${r.selectors.join(', ')}\` is set in ${value}, none of the charter's three families (${Object.keys(FONTS).join(', ')})`);
    }
  }
  return problems;
}

/** @returns {string[]} */
export function generatedTextProblems(css, where) {
  return cssRules(css).flatMap((r) =>
    r.declarations.filter((d) => d.property === 'content' && /["'][^"']*[\p{L}\p{N}][^"']*["']/u.test(d.value)).map((d) => `${where}: \`${r.selectors.join(', ')}\` writes the text ${d.value} in the CSS: the texts are in content/`),
  );
}
