// What one must be able to see, read from a page and its CSS (page-style.mjs) and from the images laid under
// its texts (matter.mjs): every text, and the element the keyboard is on. Pure checks, called by
// scripts/check-dist.mjs and tested by test/style.test.mjs and test/header.test.mjs.
//
// THE CONTRAST (contrastCheck): every element of a page with a text of its own, at rest, under the
// pointer and focused, at every width the CSS tells apart: 4.5:1 at least against its ground — the
// nearest opaque background of itself and its ancestors, with all that is laid on it: every colour of a
// gradient, every pixel of an image (matter.mjs), those of the pseudo-elements too, each at its darkest
// and its lightest —, with no exception for a large text. An opacity, a filter, a blend, a mask, an
// image that is not a file of dist/, an element laid by its position inside the ground of a text cannot
// be read, and fails. The shadows are not read: none is to fall on a text (src/styles/shelf.css).
// One fade is read by its two ends, the header's of the home page (src/lib/header-fade.mjs): the full
// header at rest, as the page is served, and the bar once shown. Between them, nothing is judged. The bar
// alone may be laid over the texts of the page: it hides what it covers (barProblems).
// THE FOCUS (focusCheck): every link and button the keyboard may reach has, focused, a solid outline of
// 2 px at least, off its edge, at 3:1 at least against the ground around it. The link laid over a box is
// out of its reach, and hidden from a screen reader: it alone is left out.

import { colourLiterals, contrast, hexOf, readColour } from './cascade.mjs';
import { descendants, nameOf, pathOf, treeOf } from './html.mjs';
import { PLAIN, STATES, UNREADABLE, kept, reader, readingsFor, withBarShown } from './page-style.mjs';

export const TEXT_CONTRAST = 4.5;
export const RING_CONTRAST = 3;
export const RING_WIDTH = 2;
const BLACK = { r: 0, g: 0, b: 0, a: 1 };

/** The least contrast of `colour` on `ground`, and the colour it has it on; none at all when the ground may be that colour. */
function leastContrast(colour, { lo, hi }) {
  const [onLo, onHi] = [contrast(colour, lo), contrast(colour, hi)];
  // The contrast with black grows with the light of a colour: is the text's between the two ends?
  const light = (c) => contrast(BLACK, c);
  if (light(lo) <= light(colour) && light(colour) <= light(hi)) return { ratio: 1, on: [...new Set([lo, hi].map(hexOf))].join(' to ') };
  return onLo < onHi ? { ratio: onLo, on: hexOf(lo) } : { ratio: onHi, on: hexOf(hi) };
}

/**
 * The problems of the contrast of a page's texts, and how many were read.
 * @param {string} html
 * @param {string} css
 * @param {string} where
 * @param {Map<string, Function>} [matters] the images of the CSS (matter.mjs, mattersOf); one that is not there cannot be read
 * @returns {{ problems: string[], texts: number, lowest: number }}
 */
export function contrastCheck(html, css, where, matters = new Map()) {
  const { cascade, textColour, grounds, fadedIn } = reader(css, matters);
  const nodes = descendants(withBarShown(html)).filter((n) => n.text && !['script', 'style'].includes(n.tag) && pathOf(n).some((p) => p.tag === 'body'));
  const paths = new Map(nodes.map((n) => [n, pathOf(n)]));
  /** What of `n` makes the texts in it something else than their colours. */
  const altered = kept((n, view, states) =>
    UNREADABLE.map((property) => [property, cascade(n, [property], view, states)])
      .filter(([, d]) => d && !PLAIN.test(d.value) && !fadedIn(n, d, view, states))
      .map(([property, d]) => `${property}: ${d.value} on ${nameOf(n)}: its contrast cannot be read`),
  );
  const found = new Set();
  let lowest = Infinity;
  for (const [view, own] of readingsFor(css, nodes, cascade)) {
    for (const [state, states] of Object.entries(STATES)) {
      for (const node of own) {
        const say = (text) => found.add(`${where}: « ${node.text.slice(0, 40)} » (${nameOf(node)}), ${state}: ${text}`);
        for (const n of paths.get(node)) altered(n, view, states).forEach(say);
        const { text, colour } = textColour(node, view, states);
        const { ground, why } = grounds(node, view, states);
        if (!colour || colour.a !== 1) {
          say(`its colour (${text}) cannot be read, or is translucent`);
          continue;
        }
        if (why) {
          say(`its ground cannot be read: ${why}`);
          continue;
        }
        const { ratio, on } = leastContrast(colour, ground);
        lowest = Math.min(lowest, ratio);
        if (ratio < TEXT_CONTRAST) say(`${hexOf(colour)} on ${on}, ${ratio.toFixed(2)}:1, expected ${TEXT_CONTRAST}:1 at least`);
      }
    }
  }
  return { problems: [...found], texts: nodes.length, lowest };
}

/** The problems of the focus of a page's links and buttons; `matters`: contrastCheck's. @returns {{ problems: string[], elements: number }} */
export function focusCheck(html, css, where, matters = new Map()) {
  const { cascade, resolved, grounds } = reader(css, matters);
  const forPointer = (n) => 'data-box-link' in n.attrs && n.attrs.tabindex === '-1' && n.attrs['aria-hidden'] === 'true';
  const nodes = descendants(treeOf(html)).filter((n) => !forPointer(n)).filter((n) => (n.tag === 'a' && 'href' in n.attrs) || ['button', 'input', 'select', 'textarea', 'summary'].includes(n.tag) || 'tabindex' in n.attrs);
  const states = STATES.focused;
  const found = new Set();
  for (const [view, own] of readingsFor(css, nodes, cascade)) {
    for (const node of own) {
      const at = `${where}: the focus of ${nameOf(node)} « ${descendants(node).concat(node).map((n) => n.text).join(' ').trim().slice(0, 40)} »`;
      const line = cascade(node, ['outline'], view, states);
      const value = line ? resolved(node, line.value, view, states) : '';
      const px = value.match(/(?:^|\s)([\d.]+)px(?=\s|$)/);
      const colour = colourLiterals(value).map(readColour)[0];
      const overridden = ['outline-width', 'outline-style', 'outline-color'].find((p) => {
        const d = cascade(node, [p, 'outline'], view, states);
        return d && d.property === p;
      });
      if (!px || parseFloat(px[1]) < RING_WIDTH || !/\bsolid\b/.test(value) || !colour || colour.a !== 1 || overridden) {
        found.add(`${at}: outline: ${value || 'none of the site\'s'}${overridden ? ` (${overridden} written over it)` : ''}, expected a solid line of ${RING_WIDTH} px at least in one colour`);
        continue;
      }
      const offset = parseFloat(cascade(node, ['outline-offset'], view, states)?.value ?? '0');
      if (!(offset >= 0)) found.add(`${at}: outline-offset: ${offset}: the ring lies on the element, its contrast is not read there`);
      const { ground, why } = grounds(node.parent, view, []);
      if (why) {
        found.add(`${at}: the ground around it cannot be read: ${why}`);
        continue;
      }
      const { ratio, on } = leastContrast(colour, ground);
      if (ratio < RING_CONTRAST) found.add(`${at}: its ring ${hexOf(colour)} on ${on}, ${ratio.toFixed(2)}:1, expected ${RING_CONTRAST}:1 at least`);
    }
  }
  return { problems: [...found], elements: nodes.length };
}
