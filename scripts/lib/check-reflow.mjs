// No text widens a page past a 320 px screen, read without a browser from the page (html.mjs) and its CSS
// (cascade.mjs). Pure checks, called by scripts/check-dist.mjs on every page and tested by
// test/style.test.mjs.
//
// THE RULE, for every element of the page with a text of its own, at every width the media queries of
// the CSS tell apart from 320 px up (widthsOf):
//   1. IT BREAKS, OR SCROLLS IN A FRAME: the white-space it inherits wraps, and a word longer than its
//      line breaks and counts so in its column's minimum (`overflow-wrap: anywhere`, or `word-break:
//      break-all | break-word`; `overflow-wrap: break-word` leaves the word's width as the minimum of
//      a track) — or an element around it is a frame that scrolls across by itself (`overflow-x: auto |
//      scroll`), where it may stay whole. A short text the site writes (SHORT characters or fewer, no
//      blank) needs neither: it is narrower than any screen;
//   2. NO TRACK TAKES ITS WIDTH: from the text (or its frame) up to <body>, each item of a row of flex
//      has a minimum width of its own (`min-width` other than `auto` and the content's keywords) or is
//      a scroll container; each item of a grid has one of those, or every column of its grid has a
//      minimum that is no content's (`minmax(0, 1fr)`, a length). An element of `display: contents` has
//      no box: its children are the items of its nearest ancestor that has one. A text under `display:
//      none` shows nothing, and is left;
//   3. A BLOCK OF CODE OR A TABLE OF THE MANUAL SCROLLS IN A FRAME inside the text of the manual;
//   4. NOTHING IS WIDER BY ITSELF: no `width` nor `min-width` in px over 320 px less the margins of a
//      page (WIDEST), outside a frame that clips or scrolls.
// A long text is what a member writes: the simulator's Chimera, a sheet of words without a space, and
// its manual, are what the rule is played on.

import { cascadeOf, readingsOf, splitTop, widthsOf } from './cascade.mjs';
import { descendants, nameOf, pathOf, treeOf } from './html.mjs';

/** The attribute of a text of the manual on a product page (src/components/ManualSection.astro). */
export const MANUAL_TEXT = 'data-manual-text';
const FRAMED = new Set(['pre', 'table']);
/** The length up to which a word the page shows cannot fill a 320 px screen. */
export const SHORT = 12;
/** The widest an element may be set to, in px: 320 less 20 px on each side. */
export const WIDEST = 280;

const INHERITED_WRAP = ['white-space', 'text-wrap', 'text-wrap-mode', 'white-space-collapse'];
const WIDE = /^(inherit|unset|revert|revert-layer)$/i;
const short = (text) => (text.length > 48 ? `${text.slice(0, 45)}…` : text);

/**
 * The problems of a page with its CSS (THE RULE, above).
 * @param {string} html a page of dist/
 * @param {string} css the site's stylesheets and the page's own styles
 * @param {string} where the page, for the messages
 * @returns {{ problems: string[], texts: number, widths: number[] }} `texts`: the elements read
 */
export function reflowCheck(html, css, where) {
  const nodes = descendants(treeOf(html)).filter((n) => pathOf(n).some((p) => p.tag === 'body'));
  const manualAt = (path) => path.findLastIndex((n) => MANUAL_TEXT in n.attrs);
  const carriers = nodes.filter((n) => n.text);
  const widths = widthsOf(css);
  const cascade = cascadeOf(css);
  const inherited = (path, properties, view) => {
    for (const n of [...path].reverse()) {
      const w = cascade(n, properties, view);
      if (w && !WIDE.test(w.value)) return /^initial$/i.test(w.value) ? null : w;
    }
    return null;
  };
  const overflowX = (n, view) => {
    const w = cascade(n, ['overflow', 'overflow-x'], view);
    return !w || WIDE.test(w.value) ? 'visible' : w.value.split(/\s+/)[0].toLowerCase();
  };
  const scrolls = (n, view) => /^(auto|scroll)$/.test(overflowX(n, view));
  const contained = (n, view) => /^(auto|scroll|hidden|clip)$/.test(overflowX(n, view));
  const displayOf = (n, view) => (cascade(n, ['display'], view)?.value ?? '').toLowerCase();

  const found = new Map();
  const paths = new Map(nodes.map((n) => [n, pathOf(n)]));

  // Read once for the widths the same rules apply at, and said of each; 320 px, where a length is
  // judged too, is read by itself. What is in a container is read apart, at each width it may have.
  const readings = readingsOf(css)
    .flatMap(({ inside, views }) => [views.filter((v) => v.width === 320), views.filter((v) => v.width !== 320)].filter((part) => part.length).map((part) => ({ inside, views: part })))
    .sort((a, b) => a.views[0].width - b.views[0].width);
  for (const { inside, views } of readings) {
    const [view] = views;
    const { width } = view;
    const own = (n) => cascade.inside(n) === inside;
    const say = (text) => found.set(text, [...(found.get(text) ?? []), ...views.map((v) => v.width)]);
    for (const node of carriers.filter(own)) {
      const path = paths.get(node);
      if (path.some((n) => displayOf(n, view) === 'none')) continue;
      const body = path.findIndex((n) => n.tag === 'body');
      const what = `« ${short(node.text)} » (${nameOf(node)})`;
      // 1. It breaks, or scrolls in a frame.
      const frame = path.findLastIndex((n, i) => i > body && scrolls(n, view));
      const word = Math.max(...node.text.split(/\s+/).map((w) => w.length));
      const wrap = inherited(path, INHERITED_WRAP, view);
      const wrapValue = wrap?.value.toLowerCase() ?? (path.some((n) => n.tag === 'pre') ? 'pre' : 'normal');
      const nowrap = /\b(nowrap|pre)\b(?!-)/.test(wrapValue);
      if (frame < 0 && (nowrap ? node.text.length : word) > SHORT) {
        const breaks = inherited(path, ['overflow-wrap', 'word-wrap'], view)?.value.toLowerCase() ?? 'normal';
        const inWord = inherited(path, ['word-break'], view)?.value.toLowerCase() ?? 'normal';
        if (nowrap) say(`${where}: ${what} never wraps (white-space: ${wrapValue}) and no frame that scrolls holds it: it widens the page`);
        else if (breaks !== 'anywhere' && !/^(break-all|break-word)$/.test(inWord)) {
          say(`${where}: ${what} does not break inside a word (overflow-wrap: ${breaks}, word-break: ${inWord}; expected overflow-wrap: anywhere) and no frame that scrolls holds it: a word longer than its column widens the page`);
        }
      }
      // 2. No track takes its width, from it (or its frame) up to <body>.
      const boxed = (n) => displayOf(n, view) !== 'contents';
      for (let i = frame >= 0 ? frame : path.length - 1; i > body; i--) {
        const item = path[i];
        if (!boxed(item)) continue;
        let up = i - 1;
        while (up > body && !boxed(path[up])) up--;
        const parent = path[up];
        const display = displayOf(parent, view);
        const min = (cascade(item, ['min-width'], view)?.value ?? 'auto').toLowerCase();
        if (!/^(auto|initial|unset|revert|revert-layer|inherit|min-content|max-content|fit-content)/.test(min) || contained(item, view)) continue;
        if (/^(inline-)?flex\b/.test(display)) {
          const flow = cascade(parent, ['flex-direction', 'flex-flow'], view);
          if (flow && /\bcolumn\b/i.test(flow.value)) continue;
          if (Math.max(...descendants(item).concat(item).flatMap((n) => n.text.split(/\s+/)).map((w) => w.length)) <= SHORT) continue;
          say(`${where}: ${nameOf(item)}, holding ${what}, is an item of the row of flex ${nameOf(parent)} with min-width ${min}: its content's width is its minimum (min-width: 0)`);
        } else if (/^(inline-)?grid\b/.test(display)) {
          const tracks = cascade(parent, ['grid-template-columns', 'grid-template', 'grid'], view);
          const columns = tracks ? columnsOf(tracks) : null;
          if (columns !== null && fixedMinimum(columns, width)) continue;
          say(`${where}: ${nameOf(item)}, holding ${what}, is an item of the grid ${nameOf(parent)}, which has ${tracks ? `\`${tracks.property}: ${tracks.value}\`` : 'no columns'}, a column whose minimum is its content's (minmax(0, 1fr), or min-width: 0)`);
        }
      }
    }
    for (const node of nodes.filter(own)) {
      const path = paths.get(node);
      // 3. A block of code or a table of the manual scrolls in a frame.
      const from = manualAt(path);
      if (from >= 0 && FRAMED.has(node.tag) && !path.some((n, i) => i > from && scrolls(n, view))) {
        say(`${where}: ${nameOf(node)}, a ${node.tag === 'pre' ? 'block of code' : 'table'} of the manual, scrolls in no frame of its own (overflow-x: auto on it or around it, inside the text of the manual)`);
      }
      // 4. Nothing is wider by itself.
      if (width > 320 || path.slice(0, -1).some((n) => n.tag !== 'html' && n.tag !== 'body' && contained(n, view))) continue;
      for (const property of ['width', 'min-width']) {
        const px = (cascade(node, [property], view)?.value ?? '').match(/^([\d.]+)(px|rem)$/);
        if (px && parseFloat(px[1]) * (px[2] === 'rem' ? 16 : 1) > WIDEST) say(`${where}: ${nameOf(node)} is set to ${property}: ${px[0]}, wider than the column of a 320 px screen (${WIDEST} px)`);
      }
    }
  }
  const problems = [...found].map(([text, at]) => `${text} — at ${new Set(at).size === widths.length ? 'every width read' : `${[...new Set(at)].sort((a, b) => a - b).join(', ')} px`}`);
  return { problems, texts: carriers.length, widths };
}

/** The column tracks a grid declaration gives, as written (null when it gives none of its own). */
function columnsOf({ property, value }) {
  const v = value.trim();
  if (/^none$/i.test(v)) return null;
  if (property === 'grid-template-columns') return v;
  if (!v.includes('/')) return null;
  const columns = v.slice(v.lastIndexOf('/') + 1).trim();
  return /\bauto-flow\b/.test(columns) ? null : columns;
}

/** Whether every track of `columns` has a minimum that is no content's — a length, a percentage, minmax(<length>, …) —, and that holds in a 320 px screen when it is read at that width. */
export function fixedMinimum(columns, width = Infinity) {
  const tracks = [];
  const expand = (text) => {
    for (const token of splitTop(text, ' ')) {
      if (/^\[.*\]$/.test(token)) continue;
      const repeat = token.match(/^repeat\((.*)\)$/i);
      if (repeat) {
        const [, ...rest] = splitTop(repeat[1], ',');
        expand(rest.join(','));
      } else tracks.push(token);
    }
  };
  expand(columns);
  const fixed = (t) => {
    const px = t.match(/^([\d.]+)px$/i);
    if (px) return width > 320 || parseFloat(px[1]) <= WIDEST;
    return /^(0|[-+]?(\d+\.?\d*|\.\d+)(r?em|%|vw|vh|vmin|vmax|ch|ex|cm|mm|in|pt|pc))$/i.test(t) || (/^(calc|min)\(/i.test(t) && !/(auto|content|fr)/i.test(t));
  };
  return (
    tracks.length > 0 &&
    tracks.every((t) => {
      const minmax = t.match(/^minmax\((.*)\)$/i);
      return fixed(minmax ? splitTop(minmax[1], ',')[0] : t);
    })
  );
}
