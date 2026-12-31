// The bar of the header (src/components/SiteHeader.astro), and the colour a browser gives its own, read from a page and its CSS (page-style.mjs). Pure
// checks, called by scripts/check-dist.mjs and tested by test/header.test.mjs.
//
// THE BAR (barProblems): on top of the screen, above everything the page holds, on an opaque ground. On
// the home page it is fixed, and hidden as the page is served; on another page it is there from the
// start: no script brings it in.
// THE COLOUR OF THE BROWSER (themeProblems): a page names one, <meta name="theme-color">, written #rrggbb. It
// is the ground of its header, in each form the page has, to 1 per channel: the browser's bar and the
// header meet at the top of the screen.

import { colourLiterals, hexOf, readColour } from './cascade.mjs';
import { descendants, nameOf, pathOf, treeOf } from './html.mjs';
import { comesIn, isBar, reader, readingsFor, withBarShown } from './page-style.mjs';

/**
 * The problems of the bar of a page (THE BAR, above), at every width the CSS tells apart.
 * @returns {string[]}
 */
export function barProblems(html, css, where) {
  const { cascade, resolved } = reader(css, new Map());
  const served = descendants(treeOf(html));
  const shown = descendants(withBarShown(html));
  const at = served.findIndex(isBar);
  if (at < 0) return [`${where}: no bar [data-fascia="bar"]`];
  const fades = comesIn(served);
  const found = new Set();
  const others = served.filter((n) => !pathOf(n).some(isBar));
  for (const [view, own] of readingsFor(css, [served[at], ...others], cascade)) {
    const value = (n, ...properties) => {
      const d = cascade(n, properties, view);
      return d ? resolved(n, d.value, view, []) : '';
    };
    const [bar, over] = [served[at], shown[at]];
    const hidden = (n) => /^(hidden|collapse)$/i.test(value(n, 'visibility'));
    const position = value(bar, 'position');
    if (position !== (fades ? 'fixed' : 'sticky')) found.add(`${where}: the bar is ${position ? `position: ${position}` : 'not positioned'}, expected ${fades ? 'fixed' : 'sticky'}`);
    if (!/^0(px)?$/.test(value(bar, 'top', 'inset'))) found.add(`${where}: the bar is not at the top of the screen (top: ${value(bar, 'top', 'inset') || 'none'})`);
    if (fades && !hidden(bar)) found.add(`${where}: the bar is not hidden as the page is served (visibility): without JavaScript it stays over the full header`);
    if (hidden(over) || /^none$/i.test(value(over, 'display'))) found.add(`${where}: the bar never shows`);
    if (!fades && cascade(bar, ['opacity'], view)) found.add(`${where}: the bar fades (opacity: ${value(bar, 'opacity')}) on a page without the script of the fade`);
    const ground = colourLiterals(value(over, 'background-color', 'background')).map(readColour)[0];
    if (ground?.a !== 1) found.add(`${where}: the ground of the bar is not opaque: the page shows through it`);
    const level = Number(value(bar, 'z-index') || NaN);
    const above = own.filter((n) => n !== bar).find((n) => [null, 'before', 'after'].some((pseudo) => !(Number(cascade(n, ['z-index'], view, [], pseudo)?.value.replace('auto', '0') ?? 0) < level)));
    if (above) found.add(`${where}: the bar (z-index: ${value(bar, 'z-index') || 'none'}) is not above ${nameOf(above)}`);
  }
  return [...found];
}

/**
 * The problems of the colour a page gives the browser (THE COLOUR OF THE BROWSER, above), at every width the CSS tells apart.
 * @returns {string[]}
 */
export function themeProblems(html, css, where) {
  const nodes = descendants(withBarShown(html));
  const given = nodes.filter((n) => n.tag === 'meta' && n.attrs.name === 'theme-color').map((n) => n.attrs.content ?? '');
  if (given.length !== 1) return [`${where}: ${given.length} <meta name="theme-color">, expected one`];
  const [text] = given;
  if (!/^#[0-9a-f]{6}$/i.test(text)) return [`${where}: theme-color is "${text}", expected #rrggbb, which every browser reads`];
  const colour = readColour(text);
  const { cascade, grounds } = reader(css, new Map());
  const found = new Set();
  for (const [view, own] of readingsFor(css, nodes.filter((n) => n.attrs['data-fascia']), cascade)) {
    for (const n of own) {
      const name = isBar(n) ? 'the bar' : 'the full header';
      const { ground, why } = grounds(n, view, []);
      if (why) found.add(`${where}: the ground of ${name} cannot be read, nor theme-color compared with it: ${why}`);
      else if ([ground.lo, ground.hi].some((c) => ['r', 'g', 'b'].some((k) => Math.abs(Math.round(c[k]) - colour[k]) > 1))) found.add(`${where}: theme-color is ${text}, the ground of ${name} is ${[...new Set([ground.lo, ground.hi].map(hexOf))].join(' to ')}`);
    }
  }
  return [...found];
}
