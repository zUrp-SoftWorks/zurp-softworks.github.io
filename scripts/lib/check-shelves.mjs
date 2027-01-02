// The boxes and the shelves they stand on, read from a page and its CSS (page-style.mjs): a property of each,
// no measure of the drawing. Pure checks, called by scripts/check-dist.mjs and tested by test/style.test.mjs.
//
// WHOLE IMAGES (wholeImageProblems): no rule crops, stretches or clips the box of a product, the sign,
// the sticker nor the carton of the low shelf.
// THE PLACE OF THE BOXES (reservedProblems): the box of a product has its size before its image comes, so
// that nothing on the page moves when it does: a width that owes nothing to the image, and the
// proportions of its file in its attributes `width` and `height`.
// THE DECORATION (stillProblems): nothing of the low shelf changes under the pointer: it is not to be
// clicked, and does not look so.
// STANDING BOXES (standingProblems): each box is lowered by the transparent margin its image leaves
// under it, measured on its file, and by nothing else: it stands on the shelf by what one sees of it.
// THE ROWS (rowProblems): at every width the CSS tells apart, each row of the catalog has its panel,
// its shelf and its edge, and the last one is full: products, « More software », free places.

import { cascadeOf, cssRules, splitTop } from './cascade.mjs';
import { descendants, nameOf, pathOf, treeOf } from './html.mjs';
import { lengthOf, reader, readingsFor } from './page-style.mjs';

/** The images shown whole. */
const WHOLE = ['data-box', 'data-sign', 'data-sticker', 'data-carton'];

/** The problems of the images of WHOLE: shown whole, in their own proportions. @returns {string[]} */
export function wholeImageProblems(html, css, where) {
  const cascade = cascadeOf(css);
  const found = new Set();
  const nodes = descendants(treeOf(html)).filter((n) => WHOLE.some((name) => name in n.attrs));
  for (const [view, own] of readingsFor(css, nodes, cascade)) {
    for (const node of own) {
      const value = (property) => cascade(node, [property], view)?.value ?? null;
      if (!/^auto$/i.test(value('height') ?? '')) found.add(`${where}: ${nameOf(node)} is set to height: ${value('height')}: stretched, or cropped`);
      for (const [property, ok] of [['object-fit', /^(contain|fill)$/i], ['aspect-ratio', /^auto$/i], ['clip-path', /^none$/i]]) if (value(property) !== null && !ok.test(value(property))) found.add(`${where}: ${nameOf(node)} has ${property}: ${value(property)}: it is not shown whole, in its proportions`);
      if (value('max-height') !== null && !/^auto$/i.test(value('width') ?? '') && !/^none$/i.test(value('max-height'))) found.add(`${where}: ${nameOf(node)} has a max-height and width: ${value('width')}: stretched`);
    }
  }
  return [...found];
}

/**
 * The problems of the boxes whose place is not kept until their image comes: at every width, the width
 * of each is a length — `auto`, a keyword or a percentage is 0 until then: its frame is as large as it —,
 * and its height follows from its attributes `width` and `height`, in the proportions of its file. As the
 * width is computed, so is the bound of the height, `--box-height`: a box is no higher.
 * @param {(slug: string) => { width: number, height: number } | undefined} sizeOf the size of the image of a product, measured on its file
 * @returns {string[]}
 */
export function reservedProblems(html, css, where, sizeOf) {
  const { cascade, resolved } = reader(css, new Map());
  const found = new Set();
  for (const node of descendants(treeOf(html)).filter((n) => 'data-box' in n.attrs)) {
    const say = (text) => found.add(`${where}: the place of the box of ${node.attrs['data-slug']} is not kept until its image comes: ${text}`);
    const file = sizeOf(node.attrs['data-slug']);
    const [w, h] = ['width', 'height'].map((name) => (/^[1-9]\d*$/.test(node.attrs[name] ?? '') ? Number(node.attrs[name]) : NaN));
    // The attributes are whole pixels: 1 px of rounding.
    if (!file || !(Math.abs(h - (w * file.height) / file.width) <= 1)) say(`its attributes are width="${node.attrs.width ?? ''}" height="${node.attrs.height ?? ''}", its image is ${file ? `${file.width} × ${file.height}` : 'unknown'}`);
    for (const [view] of readingsFor(css, [node], cascade, { every: true })) {
      const { width } = view;
      const written = (property) => {
        const d = cascade(node, [property], view);
        return d ? resolved(node, d.value, view, []) : 'auto';
      };
      const px = (text) => {
        const [, name, inside] = text.match(/^(min|max|clamp)\((.*)\)$/i) ?? [];
        if (name) {
          const values = splitTop(inside, ',').map(px);
          if (!/^clamp$/i.test(name)) return Math[name.toLowerCase()](...values);
          const [low, own, high] = values;
          return values.length === 3 ? Math.max(low, Math.min(own, high)) : NaN;
        }
        return lengthOf(text.replace(/([\d.]+)vw\b/gi, (all, n) => `${(n * width) / 100}px`), NaN);
      };
      const own = px(written('width'));
      if (!(own > 0)) say(`width: ${written('width')}, expected a length in px or vw`);
      const bound = px(resolved(node, 'var(--box-height)', view, []));
      if (file && (own * file.height) / file.width > bound + 1) found.add(`${where}: the box of ${node.attrs['data-slug']} is ${Math.round((own * file.height) / file.width)} px high, over its --box-height: ${bound} px, at ${width} px`);
    }
  }
  return [...found];
}

/** The problems of the low shelf ([data-home="low"]) that reacts to the pointer: a property of it, or of what it holds, that changes under it. @returns {string[]} */
export function stillProblems(html, css, where) {
  const cascade = cascadeOf(css);
  const states = ['hover', 'active'];
  const properties = [...new Set(cssRules(css).filter((r) => r.selectors.some((s) => /:(hover|active)\b/.test(s))).flatMap((r) => r.declarations.map((d) => d.property)))];
  const found = new Set();
  const nodes = descendants(treeOf(html)).filter((n) => pathOf(n).some((p) => p.attrs['data-home'] === 'low'));
  for (const [view, own] of readingsFor(css, nodes, cascade)) {
    for (const node of own) {
      for (const pseudo of [null, 'before', 'after']) {
        for (const property of properties) {
          const [rest, under] = [[], states].map((s) => cascade(node, [property], view, s, pseudo)?.value);
          if (rest !== under) found.add(`${where}: ${nameOf(node)}, of the low shelf, reacts to the pointer (${property}: ${under})`);
        }
      }
    }
  }
  return [...found];
}

/** How far, in percent of its height, a box may stand from the shelf: under 2 px on the largest the site shows. */
const FOOT_TOLERANCE = 0.3;

/**
 * The problems of the boxes that do not stand on their shelf: each is lowered (`translate`) by the
 * transparent margin its image leaves under it, no more — an image without one is not moved —, and no
 * other property moves it.
 * @param {(slug: string) => number | undefined} footOf the foot of the image of a product, measured on its file (src/lib/box-foot.mjs)
 * @returns {string[]}
 */
export function standingProblems(html, css, where, footOf) {
  const { cascade, resolved } = reader(css, new Map());
  const found = new Set();
  const nodes = descendants(treeOf(html)).filter((n) => 'data-box' in n.attrs);
  for (const [view, own] of readingsFor(css, nodes, cascade)) {
    for (const node of own) {
      const want = (footOf(node.attrs['data-slug']) ?? 0) * 100;
      const d = cascade(node, ['translate'], view);
      const value = d ? resolved(node, d.value, view, []) : 'none';
      const got = /^none$/i.test(value) ? 0 : Number(value.match(/^0(?:px|%)?\s+(-?[\d.]+)%$/)?.[1] ?? NaN);
      if (!(Math.abs(got - want) <= FOOT_TOLERANCE)) found.add(`${where}: the box of ${node.attrs['data-slug']} is lowered by translate: ${value}, its image leaves ${want.toFixed(2)}% under it: ${got < want ? 'it floats over the shelf' : 'it does not stand where it is seen'}`);
      for (const property of ['transform', 'top', 'bottom', 'margin', 'margin-bottom']) {
        const moved = cascade(node, [property], view);
        if (moved && !/^(none|auto|0(px)?)$/i.test(moved.value)) found.add(`${where}: the box of ${node.attrs['data-slug']} is moved by ${property}: ${moved.value}`);
      }
    }
  }
  return [...found];
}

/**
 * The problems of the rows of the catalog ([data-rows], `--places` to a row), at every width: the first
 * place of a row, and it alone, shows the furniture of the row ([data-depth], [data-edge]); the row
 * that ends the catalog is full.
 * @returns {string[]}
 */
export function rowProblems(html, css, where) {
  const { cascade, resolved } = reader(css, new Map());
  const found = new Set();
  const lists = descendants(treeOf(html)).filter((n) => 'data-rows' in n.attrs);
  for (const [view, own] of readingsFor(css, lists, cascade, { every: true, whole: true })) {
    const { width } = view;
    const shown = (n) => !pathOf(n).some((p) => /^none$/i.test(cascade(p, ['display'], view)?.value ?? ''));
    for (const list of own) {
      const places = Number(resolved(list, 'var(--places)', view, []));
      const slots = list.children.filter(shown);
      if (!(places >= 1)) found.add(`${where}: ${nameOf(list)} does not say how many places a row has (--places), at ${width} px`);
      if (list === lists.at(-1) && slots.length % places !== 0) found.add(`${where}: the last row holds ${slots.length % places} place(s) of ${places}, at ${width} px`);
      slots.forEach((slot, i) => {
        for (const part of ['data-depth', 'data-edge']) {
          const n = descendants(slot).filter((x) => part in x.attrs && shown(x)).length;
          const want = i % places === 0 ? 1 : 0;
          if (n !== want) found.add(`${where}: the place ${i + 1} of ${nameOf(list)} shows ${n} [${part}], expected ${want}: ${want ? 'its row has none' : 'its row has one already'}, at ${width} px`);
        }
      });
    }
  }
  return [...found];
}
