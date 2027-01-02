// What one clicks on the home page, read from the page and its CSS (page-style.mjs): how far each link goes.
// Which ones there are, and where they lead, is check-page.mjs's. Pure checks, called by scripts/check-dist.mjs
// and tested by test/style.test.mjs.
//
// WHAT ONE CLICKS (areaProblems): a link laid over the box of a product covers its image, all of it and
// nothing else; the link of a label covers it whole; nothing lies over them. The link of the plate is its
// button, the rectangle one sees and no more: nothing reaches out of it, nothing lies over it. And the
// button changes under the pointer on it alone, not on the rest of the plate, nor on the box beside it.

import { cssRules } from './cascade.mjs';
import { descendants, nameOf, pathOf, treeOf } from './html.mjs';
import { STATES, reader, readingsFor } from './page-style.mjs';

/** The properties that make an element the one what is inside it is placed in, and their values that do. */
const HOLDING = [
  ['position', /^(relative|absolute|fixed|sticky)$/i],
  ...['transform', 'translate', 'rotate', 'scale', 'perspective', 'filter', 'backdrop-filter'].map((p) => [p, /^(?!none$)/i]),
  ['contain', /layout|paint|strict|content/i],
  ['container-type', /size/i],
  ['container', /\/.*size/i],
  ['will-change', /transform|translate|rotate|scale|perspective|filter|position|contain/i],
];

/** What, on the frame of a box, would make it larger than its image. */
const WIDENING = ['width', 'min-width', 'height', 'min-height', 'flex', 'flex-grow', 'flex-basis', 'align-self', 'padding', 'border'];
/** What would take a part of a button out of the rectangle of the button, and the values that do not. */
const STRAYING = [
  ['position', /^static$/i],
  ['float', /^none$/i],
  ...['transform', 'translate', 'rotate', 'scale'].map((p) => [p, /^none$/i]),
  ...['margin', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'margin-block', 'margin-inline'].map((p) => [p, /^[^-]*$/]),
  ...['width', 'min-width', 'height', 'min-height'].map((p) => [p, /^(auto|0(px)?)$/i]),
];

/** What the CSS says of a page in one view and some states of the reader: `value`, and what follows from it. */
function lookOf({ cascade, resolved }, view, states) {
  const value = (n, property, pseudo = null) => {
    const d = cascade(n, [property], view, states, pseudo);
    return d ? resolved(n, d.value, view, states) : '';
  };
  const holds = (n) => HOLDING.some(([property, re]) => value(n, property) !== '' && re.test(value(n, property)));
  const untouched = (path) => /^none$/i.test(path.map((n) => value(n, 'pointer-events')).findLast(Boolean) ?? '');
  /** Whether a link, or the `pseudo` stretched from it, is not there to be clicked. */
  const lost = (link, pseudo = null) => {
    const path = pathOf(link);
    const own = (property) => value(link, property, pseudo);
    return untouched(path) || /^none$/i.test(own('pointer-events')) || [...path.map((n) => value(n, 'display')), own('display')].some((d) => /^none$/i.test(d)) || /^(hidden|collapse)$/i.test(own('visibility')) || own('clip-path') !== '';
  };
  /** The level of an element among those of `from`: the first z-index on the way down to it. */
  const level = (from, path, last = '') => Number([...path.slice(path.indexOf(from) + 1).map((n) => value(n, 'z-index')), last].find((z) => z !== '' && !/^auto$/i.test(z)) ?? 0);
  /** What lies over the link in its area: higher, or as high, placed, and after it; each with the way down to it from what holds both. */
  const over = (link, area, order, pseudo = null) => {
    const path = pathOf(link);
    return descendants(area)
      .filter((x) => !path.includes(x) && !pathOf(x).includes(link))
      .map((n) => {
        const to = pathOf(n);
        const common = to.findLast((x) => path.includes(x));
        return { n, to, common, branch: to.slice(to.indexOf(common) + 1) };
      })
      .filter(({ n, to, common, branch }) => {
        const [its, ours] = [level(common, to), level(common, path, value(link, 'z-index', pseudo))];
        return !untouched(to) && (its > ours || (its === ours && branch.some(holds) && order.get(n) > order.get(link)) || ours < 0);
      });
  };
  return { value, holds, lost, over };
}

/**
 * The problems of what one clicks (WHAT ONE CLICKS, above), at every width the CSS tells apart, at rest
 * and under the pointer. The areas: the box of each link [data-box-link], in its frame; each label
 * [data-label] that holds a link, by the `::after` stretched from it. The link of a plate [data-plate] is
 * buttonProblems's. Which ones have a link, and where it leads, is check-page.mjs's (wayProblems).
 * @returns {string[]}
 */
export function areaProblems(html, css, where) {
  const read = reader(css, new Map());
  const nodes = descendants(treeOf(html));
  const order = new Map(nodes.map((n, i) => [n, i]));
  const linksIn = (name) => nodes.filter((n) => n.tag === 'a' && 'href' in n.attrs).flatMap((link) => pathOf(link).filter((n) => name in n.attrs).slice(-1).map((area) => ({ link, area })));
  const areas = [
    ...nodes.filter((n) => 'data-box-link' in n.attrs).map((link) => ({ link, pseudo: null, area: link.parent, name: `the box of ${link.parent.children.find((n) => 'data-box' in n.attrs)?.attrs['data-slug']}` })),
    ...linksIn('data-label').map(({ link, area }) => ({ link, pseudo: 'after', area, name: `the label of ${area.attrs['data-label']}` })),
  ];
  const found = new Set();
  for (const [view, own] of readingsFor(css, [...new Set(areas.map(({ area }) => area))], read.cascade, { whole: true })) {
    for (const states of [STATES['at rest'], STATES['under the pointer']]) {
      const { value, holds, lost, over } = lookOf(read, view, states);
      for (const { link, pseudo, area, name } of areas.filter((a) => own.includes(a.area))) {
        const say = (text) => found.add(`${where}: the link of ${name} does not cover it: ${text}`);
        const own = (property) => value(link, property, pseudo);
        const path = pathOf(link);
        if (pseudo && !/^(""|'')$/.test(own('content'))) {
          say(`nothing is stretched from it (::${pseudo})`);
          continue;
        }
        const zero = /^0(px|%)?$/;
        if (!/^absolute$/i.test(own('position')) || !zero.test(own('inset')) || ['top', 'right', 'bottom', 'left', 'margin', 'width', 'height', 'max-width', 'max-height'].some((p) => own(p) !== '' && !zero.test(own(p)))) say(`position: ${own('position') || 'none'}, inset: ${own('inset') || 'none'}, expected absolute, 0`);
        const holder = (pseudo ? path : path.slice(0, -1)).findLast(holds);
        if (holder !== area) say(`it is laid in ${holder ? nameOf(holder) : 'the page'}, expected ${nameOf(area)}`);
        if (lost(link, pseudo)) say('it is hidden, clipped, or lets the click through');
        if (pseudo) {
          const moved = HOLDING.slice(1, 5).map(([p]) => p).find((p) => own(p) !== '' && !/^none$/i.test(own(p)));
          if (moved) say(`it is moved by ${moved}: ${own(moved)}`);
        } else {
          const [box, ...others] = area.children.filter((n) => n !== link);
          if (!box || others.length || !('data-box' in box.attrs)) say(`its frame ${nameOf(area)} holds something else than one box`);
          else if (['translate', 'transform'].some((p) => value(box, p) !== own(p))) say(`it is lowered by ${own('translate') || 'nothing'}, the box by ${value(box, 'translate') || 'nothing'}`);
          const wider = WIDENING.find((p) => !/^(|auto|none|0(px)?|0 1 auto|0 0 auto|flex-end)$/i.test(value(area, p)));
          if (wider) say(`its frame has ${wider}: ${value(area, wider)}, which may make it larger than the box`);
        }
        for (const { n } of over(link, area, order, pseudo)) say(`${nameOf(n)} lies over it`);
      }
    }
  }
  return [...found, ...linksIn('data-plate').flatMap(({ link, area }) => buttonProblems(link, area, { css, read, order }, where))];
}

/**
 * The problems of the link of a plate, its button: it is where the page lays it, and what it holds stays
 * in it, nothing generated from it; nothing laid over the plate covers it but the pegs [data-peg], in the
 * corners; and with the pointer on anything else of the plate, or of what holds the plate and the box
 * beside it, it looks as it does at rest.
 */
function buttonProblems(link, plate, { css, read, order }, where) {
  const found = new Set();
  const parts = [link, ...descendants(link)];
  const level = pathOf(plate).findLast((n) => descendants(n).some((x) => 'data-box-link' in x.attrs)) ?? plate;
  const beside = [level, ...descendants(level)].filter((n) => !parts.includes(n));
  // What the pointer may change: what the CSS says of it under the pointer, or by a variable.
  const rules = cssRules(css);
  const changing = [...new Set(rules.flatMap((r) => r.declarations.filter((d) => !d.property.startsWith('--') && (/var\(/.test(d.value) || r.selectors.some((s) => /:hover/.test(s)))).map((d) => d.property)))];
  const views = readingsFor(css, [link], read.cascade, { whole: true }).map(([view]) => view);
  const faces = parts.flatMap((n) => [null, 'before', 'after'].map((pseudo) => [n, pseudo]));
  const looks = ({ value }) => faces.flatMap(([n, pseudo]) => changing.map((p) => value(n, p, pseudo)));
  for (const view of views) {
    for (const states of [STATES['at rest'], STATES['under the pointer']]) {
      const { value, lost, over } = lookOf(read, view, states);
      const say = (text) => found.add(`${where}: the link of the plate is not its button alone: ${text}`);
      if (/^(absolute|fixed)$/i.test(value(link, 'position'))) say(`it is laid over the plate (position: ${value(link, 'position')})`);
      for (const n of parts) {
        for (const pseudo of ['before', 'after']) if (!/^(|none|normal)$/i.test(value(n, 'content', pseudo))) say(`${nameOf(n)}::${pseudo} is generated from it, and may reach out of it`);
        const stray = n !== link && STRAYING.find(([p, plain]) => value(n, p) !== '' && !plain.test(value(n, p)));
        if (stray) say(`${nameOf(n)}, in it, may reach out of it (${stray[0]}: ${value(n, stray[0])})`);
      }
      if (lost(link)) found.add(`${where}: the button of the plate is hidden, clipped, or lets the click through`);
      for (const { n, branch } of over(link, plate, order)) if (!('data-peg' in n.attrs) && branch.some((x) => /^(absolute|fixed)$/i.test(value(x, 'position')))) found.add(`${where}: ${nameOf(n)} lies over the button of the plate`);
    }
  }
  const atRest = views.map((view) => looks(lookOf(read, view, STATES['at rest'])));
  const lighting = beside.filter((pointed) => {
    const under = reader(css, new Map(), { pointed });
    return views.some((view, i) => looks(lookOf(under, view, STATES['under the pointer'])).some((v, k) => v !== atRest[i][k]));
  });
  if (lighting.length) found.add(`${where}: the button of the plate changes with the pointer elsewhere than on it: on ${lighting.map(nameOf).join(', ')}`);
  return [...found];
}
